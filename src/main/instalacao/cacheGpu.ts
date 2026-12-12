// Caches de shaders que os ports deixam fora da pasta deles: o do DirectX 12 do Windows
// (%LOCALAPPDATA%\D3DSCache) e o do driver da NVIDIA (%LOCALAPPDATA%\NVIDIA\DXCache).
// De qual programa é cada cache e quanto ocupa, e a limpeza do que sobrou de versões apagadas.
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readdir,
  readFile,
  rename,
  rm,
  unlink,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { dentroDe } from './cache'
import { medirPasta } from './pastas'

/** Banco de cada subpasta do D3DSCache com a tabela `app_id` (caminho do exe dono do cache). */
export const INDICE_D3D = 'F4EB2D6C-ED2B-4BDD-AD9D-F913287E6768.dxcache'
/** Arquivos da NVIDIA até este tamanho são o índice, que tem o nome do exe; os maiores são os dados. */
const LIMITE_INDICE_NVIDIA = 4 * 1024 * 1024

/** Uma subpasta do D3DSCache: o cache de um programa (o Windows separa pelo caminho do exe). */
export interface CacheD3D {
  pasta: string
  /** Caminho completo do exe dono; null se não deu para ler o banco. */
  exe: string | null
  bytes: number
}

/** Os arquivos `.nvph` de um programa no cache da NVIDIA (o driver separa pelo nome do exe). */
export interface CacheNvidia {
  /** Os 8 últimos dígitos hex do nome dos arquivos, iguais para o mesmo programa. */
  id: string
  /** Nome do exe (sem caminho, em minúsculas); null se nenhum índice pôde ser lido. */
  exe: string | null
  arquivos: string[]
  bytes: number
}

export function pastaD3DSCache(localAppData = process.env['LOCALAPPDATA'] ?? ''): string {
  return join(localAppData, 'D3DSCache')
}

export function pastaCacheNvidia(localAppData = process.env['LOCALAPPDATA'] ?? ''): string {
  return join(localAppData, 'NVIDIA', 'DXCache')
}

async function listar(pasta: string): Promise<string[]> {
  try {
    return await readdir(pasta)
  } catch {
    return []
  }
}

/**
 * Caminho do exe dono de uma subpasta do D3DSCache. Lê uma cópia do banco (com o `-wal`, onde
 * pode estar o que ainda não foi gravado no principal), para não mexer no que o Windows usa.
 */
export async function exeDoCacheD3D(subpasta: string): Promise<string | null> {
  const temp = await mkdtemp(join(tmpdir(), 'launchervi-d3d-'))
  try {
    const copia = join(temp, INDICE_D3D)
    await copyFile(join(subpasta, INDICE_D3D), copia)
    await copyFile(join(subpasta, `${INDICE_D3D}-wal`), `${copia}-wal`).catch(() => undefined)
    const db = new DatabaseSync(copia)
    try {
      const linha = db.prepare('SELECT exe_path FROM app_id LIMIT 1').get() as
        { exe_path?: unknown } | undefined
      return typeof linha?.exe_path === 'string' && linha.exe_path ? linha.exe_path : null
    } finally {
      db.close()
    }
  } catch {
    return null
  } finally {
    await rm(temp, { recursive: true, force: true })
  }
}

/** As subpastas do D3DSCache, com o exe dono e o tamanho de cada uma. */
export async function lerD3DSCache(base = pastaD3DSCache()): Promise<CacheD3D[]> {
  const caches: CacheD3D[] = []
  for (const nome of await listar(base)) {
    const pasta = join(base, nome)
    const info = await lstat(pasta).catch(() => null)
    if (!info?.isDirectory()) continue
    const [exe, medida] = await Promise.all([exeDoCacheD3D(pasta), medirPasta(pasta)])
    caches.push({ pasta, exe, bytes: medida?.bytes ?? 0 })
  }
  return caches
}

/** Primeiro nome de exe que aparece no começo de um arquivo de índice da NVIDIA. */
async function exeDoIndiceNvidia(arquivo: string, tamanho: number): Promise<string | null> {
  let h
  try {
    h = await open(arquivo, 'r')
    const buf = Buffer.alloc(tamanho)
    await h.read(buf, 0, tamanho, 0)
    const m = /[\w\-. ]{1,80}?\.exe/i.exec(buf.toString('latin1'))
    return m ? m[0].trim().toLowerCase() : null
  } catch {
    return null // em uso pelo driver (jogo aberto) ou sem permissão
  } finally {
    await h?.close()
  }
}

/** Os programas no cache da NVIDIA, com os arquivos e o tamanho de cada um. */
export async function lerCacheNvidia(base = pastaCacheNvidia()): Promise<CacheNvidia[]> {
  const porId = new Map<string, CacheNvidia>()
  for (const nome of await listar(base)) {
    const m = /^[0-9a-f]{8}([0-9a-f]{8})\.nvph$/i.exec(nome)
    if (!m) continue
    const arquivo = join(base, nome)
    const info = await lstat(arquivo).catch(() => null)
    if (!info?.isFile()) continue
    const id = m[1]!.toLowerCase()
    const c = porId.get(id) ?? { id, exe: null, arquivos: [], bytes: 0 }
    porId.set(id, c)
    c.arquivos.push(arquivo)
    c.bytes += info.size
    if (!c.exe && info.size > 0 && info.size <= LIMITE_INDICE_NVIDIA) {
      c.exe = await exeDoIndiceNvidia(arquivo, info.size)
    }
  }
  return [...porId.values()]
}

/** Caches do D3DSCache cujo exe fica dentro de uma das pastas (ex.: `apps\<projeto>`). */
export function cachesD3DDentroDe(caches: CacheD3D[], pastas: string[]): CacheD3D[] {
  return caches.filter((c) => c.exe !== null && pastas.some((p) => dentroDe(c.exe!, p)))
}

/** Caches da NVIDIA dos exes com esses nomes (sem caminho; maiúsculas não importam). */
export function cachesNvidiaDosExes(caches: CacheNvidia[], exes: string[]): CacheNvidia[] {
  const nomes = new Set(exes.map((e) => basename(e).toLowerCase()))
  return caches.filter((c) => c.exe !== null && nomes.has(c.exe))
}

// ---- limpar (PLANO_CACHEGPU, etapa 2) ----

export interface ResultadoLimpezaGpu {
  /** Pastas do D3DSCache ou arquivos da NVIDIA apagados. */
  apagados: string[]
  bytes: number
  /** O que ficou porque estava em uso (jogo ou driver com o arquivo aberto). */
  emUso: string[]
}

/**
 * Apaga as subpastas do D3DSCache cujo exe ficava dentro de uma das `pastas` (ex.:
 * `apps\<projeto>`) e não existe mais: o cache de uma versão que já saiu do disco nunca mais é
 * usado (o Windows separa pelo caminho completo do exe).
 */
export async function apagarCachesD3DOrfaos(
  pastas: string[],
  base = pastaD3DSCache()
): Promise<ResultadoLimpezaGpu> {
  const r: ResultadoLimpezaGpu = { apagados: [], bytes: 0, emUso: [] }
  if (pastas.length === 0) return r
  for (const c of cachesD3DDentroDe(await lerD3DSCache(base), pastas)) {
    if (!dentroDe(c.pasta, base) || (await existeArquivo(c.exe!))) continue
    try {
      await rm(c.pasta, { recursive: true, force: true })
      r.apagados.push(c.pasta)
      r.bytes += c.bytes
    } catch {
      r.emUso.push(c.pasta)
    }
  }
  return r
}

/** Apaga os arquivos dos caches da placa dados (só dentro de `base`); os em uso ficam. */
export async function apagarCachesNvidia(
  caches: CacheNvidia[],
  base: string | string[] = pastaCacheNvidia()
): Promise<ResultadoLimpezaGpu> {
  const r: ResultadoLimpezaGpu = { apagados: [], bytes: 0, emUso: [] }
  const bases = Array.isArray(base) ? base : [base]
  for (const arquivo of caches.flatMap((c) => c.arquivos)) {
    if (!bases.some((b) => dentroDe(arquivo, b))) continue
    try {
      const tamanho = (await lstat(arquivo)).size
      await unlink(arquivo)
      r.apagados.push(arquivo)
      r.bytes += tamanho
    } catch {
      r.emUso.push(arquivo)
    }
  }
  return r
}

/** Nomes (em minúsculas) dos .exe de uma pasta e das subpastas, até `profundidade` níveis. */
export async function exesNaPasta(pasta: string, profundidade = 3): Promise<string[]> {
  const nomes = new Set<string>()
  const visitar = async (p: string, nivel: number): Promise<void> => {
    let entradas
    try {
      entradas = await readdir(p, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entradas) {
      if (e.isFile() && /\.exe$/i.test(e.name)) nomes.add(e.name.toLowerCase())
      else if (e.isDirectory() && nivel < profundidade) await visitar(join(p, e.name), nivel + 1)
    }
  }
  await visitar(pasta, 1)
  return [...nomes]
}

async function existeArquivo(caminho: string): Promise<boolean> {
  return (await lstat(caminho).catch(() => null)) !== null
}

// ---- cache da placa de vídeo de qualquer fabricante (PLANO_CACHEGPU, etapa 5) ----

export type FabricantePlaca = 'nvidia' | 'amd' | 'intel'

export interface PastaCachePlaca {
  fabricante: FabricantePlaca
  pasta: string
}

/** Um grupo de arquivos do cache da placa: um programa (NVIDIA) ou um hash que o driver usa. */
export interface CachePlaca extends CacheNvidia {
  fabricante: FabricantePlaca
  pasta: string
}

/**
 * Pastas de cache de shaders dos drivers. NVIDIA: `NVIDIA\DXCache`. AMD: `DxCache` (DX11),
 * `DxcCache` (DX12) e `VkCache` (Vulkan), em `Local` e às vezes em `LocalLow`. Intel:
 * `LocalLow\Intel\ShaderCache` (e `Local\Intel\ShaderCache` em drivers antigos).
 */
export function pastasCachePlaca(
  local = process.env['LOCALAPPDATA'] ?? '',
  localLow = join(local, '..', 'LocalLow')
): PastaCachePlaca[] {
  return [
    { fabricante: 'nvidia', pasta: join(local, 'NVIDIA', 'DXCache') },
    ...['DxCache', 'DxcCache', 'VkCache'].flatMap((n) => [
      { fabricante: 'amd' as const, pasta: join(local, 'AMD', n) },
      { fabricante: 'amd' as const, pasta: join(localLow, 'AMD', n) }
    ]),
    { fabricante: 'intel', pasta: join(localLow, 'Intel', 'ShaderCache') },
    { fabricante: 'intel', pasta: join(local, 'Intel', 'ShaderCache') }
  ]
}

/** Grupo de um arquivo do cache da AMD ou da Intel (null: não é arquivo de cache). */
export function grupoDoArquivo(fabricante: FabricantePlaca, nome: string): string | null {
  if (fabricante === 'amd') return /^([0-9a-f]+)\..*\.parc$/i.exec(nome)?.[1]?.toLowerCase() ?? null
  if (fabricante === 'intel') return nome.toLowerCase()
  return /^[0-9a-f]{8}([0-9a-f]{8})\.nvph$/i.exec(nome)?.[1]?.toLowerCase() ?? null
}

/** Identifica um grupo entre todas as pastas (para guardar quem o usou). */
export const chaveCachePlaca = (c: Pick<CachePlaca, 'pasta' | 'id'>): string =>
  `${c.pasta.toLowerCase()}|${c.id}`

/**
 * Os grupos de todas as pastas de cache da placa. Na NVIDIA o índice tem o nome do exe; na AMD
 * e na Intel não (o nome é um hash): o dono vem de `gruposAlteradosEntre`, anotado a cada partida.
 */
export async function lerCachePlaca(pastas: PastaCachePlaca[]): Promise<CachePlaca[]> {
  const todos: CachePlaca[] = []
  for (const { fabricante, pasta } of pastas) {
    if (fabricante === 'nvidia') {
      for (const c of await lerCacheNvidia(pasta)) todos.push({ ...c, fabricante, pasta })
      continue
    }
    const porId = new Map<string, CachePlaca>()
    for (const nome of await listar(pasta)) {
      const id = grupoDoArquivo(fabricante, nome)
      const info = id ? await lstat(join(pasta, nome)).catch(() => null) : null
      if (!id || !info?.isFile()) continue
      const c = porId.get(id) ?? { fabricante, pasta, id, exe: null, arquivos: [], bytes: 0 }
      porId.set(id, c)
      c.arquivos.push(join(pasta, nome))
      c.bytes += info.size
    }
    todos.push(...porId.values())
  }
  return todos
}

/**
 * Chaves dos grupos da AMD e da Intel com arquivo alterado entre `desde` e `ate` (uma partida).
 * A NVIDIA fica de fora: lá o dono vem do nome do exe, sem chute.
 */
export async function gruposAlteradosEntre(
  pastas: PastaCachePlaca[],
  desde: number,
  ate: number
): Promise<string[]> {
  const chaves = new Set<string>()
  for (const { fabricante, pasta } of pastas) {
    if (fabricante === 'nvidia') continue
    for (const nome of await listar(pasta)) {
      const id = grupoDoArquivo(fabricante, nome)
      const info = id ? await lstat(join(pasta, nome)).catch(() => null) : null
      if (id && info && info.mtimeMs >= desde - 5_000 && info.mtimeMs <= ate + 60_000)
        chaves.add(chaveCachePlaca({ pasta, id }))
    }
  }
  return [...chaves]
}

const observacoesSchema = z.object({
  versao: z.literal(1),
  projetos: z.record(z.string(), z.array(z.string()))
})

/** Grupos do cache da placa (AMD/Intel) que cada projeto usou, anotados a cada partida. */
export class ObservacoesPlaca {
  constructor(private readonly arquivo: string) {}

  async ler(): Promise<Record<string, string[]>> {
    try {
      const d = observacoesSchema.safeParse(JSON.parse(await readFile(this.arquivo, 'utf8')))
      return d.success ? d.data.projetos : {}
    } catch {
      return {}
    }
  }

  async anotar(projetoId: string, chaves: string[]): Promise<void> {
    const projetos = await this.ler()
    const atuais = new Set(projetos[projetoId] ?? [])
    const antes = atuais.size
    for (const c of chaves) atuais.add(c)
    if (atuais.size === antes) return
    projetos[projetoId] = [...atuais].sort()
    await this.gravar(projetos)
  }

  async esquecer(projetoId: string): Promise<void> {
    const projetos = await this.ler()
    if (!(projetoId in projetos)) return
    delete projetos[projetoId]
    await this.gravar(projetos)
  }

  private async gravar(projetos: Record<string, string[]>): Promise<void> {
    await mkdir(dirname(this.arquivo), { recursive: true })
    const temp = `${this.arquivo}.${process.pid}.tmp`
    await writeFile(temp, JSON.stringify({ versao: 1, projetos }))
    await rename(temp, this.arquivo)
  }
}
