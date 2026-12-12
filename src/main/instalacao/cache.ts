import { lstat, readdir, realpath, rmdir, unlink } from 'node:fs/promises'
import { basename, isAbsolute, join, normalize, parse, relative, sep } from 'node:path'
import type { InfoCache, InfoCacheGpu, InfoPastaCache, ResultadoLimparCache } from '@shared/cache'
import type { Instalacao } from '@shared/instalacoes'
import type { Adapter, PastaCache } from '../adaptadores/tipos'
import { ehPasta, medirPasta, type Medida } from './pastas'

/** Por quanto tempo uma medição vale antes de medir de novo. */
export const VALIDADE_MEDICAO_MS = 5 * 60 * 1000

export interface OpcoesMedidor {
  validadeMs?: number
  /** Caches de shaders fora da instalação (D3DSCache e placa de vídeo); sem isso, não mede. */
  gpu?: (inst: Instalacao) => Promise<InfoCacheGpu | null>
  agora?: () => number
  medir?: (caminho: string) => Promise<Medida | null>
}

interface Guardado {
  /** Muda quando a instalação muda (atualizar, trocar de versão, reinstalar). */
  chave: string
  em: number
  info: Promise<InfoCache>
}

const chaveDe = (inst: Instalacao): string =>
  JSON.stringify([inst.pasta, inst.tag, inst.varianteId, inst.anterior?.pasta ?? null])

/**
 * Mede as pastas de cache de um projeto e a versão anterior, guardando o resultado por alguns
 * minutos. Medições simultâneas do mesmo projeto usam a mesma. Uma instalação diferente da medida
 * (atualizou, trocou de versão) mede de novo; depois de limpar ou desinstalar, `invalidar`.
 */
export class MedidorCache {
  private readonly guardados = new Map<string, Guardado>()
  private readonly validadeMs: number
  private readonly agora: () => number
  private readonly medir: (caminho: string) => Promise<Medida | null>
  private readonly gpu: OpcoesMedidor['gpu']

  constructor(op: OpcoesMedidor = {}) {
    this.validadeMs = op.validadeMs ?? VALIDADE_MEDICAO_MS
    this.agora = op.agora ?? Date.now
    this.medir = op.medir ?? medirPasta
    this.gpu = op.gpu
  }

  info(
    inst: Instalacao,
    ad: Pick<Adapter, 'pastasCache' | 'cacheFicaAoDesinstalar'>,
    opcoes: { forcar?: boolean } = {}
  ): Promise<InfoCache> {
    const chave = chaveDe(inst)
    const g = this.guardados.get(inst.projetoId)
    if (!opcoes.forcar && g && g.chave === chave && this.agora() - g.em < this.validadeMs)
      return g.info
    const info = this.medirTudo(inst, ad)
    this.guardados.set(inst.projetoId, { chave, em: this.agora(), info })
    // Falhou: não guarda o erro.
    info.catch(() => {
      if (this.guardados.get(inst.projetoId)?.info === info) this.guardados.delete(inst.projetoId)
    })
    return info
  }

  invalidar(projetoId: string): void {
    this.guardados.delete(projetoId)
  }

  /** Depois de limpar um cache que pode ser de mais de um projeto (placa de vídeo). */
  invalidarTodos(): void {
    this.guardados.clear()
  }

  private async medirTudo(
    inst: Instalacao,
    ad: Pick<Adapter, 'pastasCache' | 'cacheFicaAoDesinstalar'>
  ): Promise<InfoCache> {
    const declaradas = await ad.pastasCache(inst.pasta)
    const daInstalacao = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
    const pastas: InfoPastaCache[] = []
    for (const p of declaradas) {
      const m = await this.medir(p.caminho)
      const fica = p.externa && !!(await ad.cacheFicaAoDesinstalar?.(p, daInstalacao))
      pastas.push({
        caminho: p.caminho,
        rotulo: p.rotulo,
        externa: p.externa,
        ...(p.compartilhada && { compartilhada: true }),
        ...(fica && { ficaAoDesinstalar: true }),
        bytes: m?.bytes ?? 0,
        arquivos: m?.arquivos ?? 0,
        existe: m !== null
      })
    }
    // As pastas de cache de dentro da instalação aparecem à parte: saem da conta dela.
    const instalacao = (await this.medir(inst.pasta))?.bytes ?? 0
    const cacheDentro = pastas
      .filter((p) => dentroDe(p.caminho, inst.pasta))
      .reduce((s, p) => s + p.bytes, 0)
    const info: InfoCache = {
      projetoId: inst.projetoId,
      pastas,
      instalacaoBytes: Math.max(0, instalacao - cacheDentro),
      totalBytes: pastas.reduce((s, p) => s + p.bytes, 0),
      medidoEm: new Date(this.agora()).toISOString()
    }
    if (inst.anterior) {
      const m = await this.medir(inst.anterior.pasta)
      if (m) info.anterior = { tag: inst.anterior.tag, pasta: inst.anterior.pasta, bytes: m.bytes }
    }
    const gpu = await this.gpu?.(inst).catch(() => null)
    if (gpu) info.gpu = gpu
    return info
  }
}

// ---- limpar ----

export class ErroCache extends Error {}

/** Onde a limpeza pode mexer. */
export interface LimitesCache {
  /** Pasta da instalação atual: as pastas de cache internas ficam dentro dela. */
  instalacao: string
  /** Nunca são limpas nem podem estar dentro da pasta limpa (pasta do launcher, perfil do usuário...). */
  protegidas: string[]
  /** Além disso, a pasta limpa não pode ficar dentro delas (pasta do jogo, backups, versão anterior). */
  foraDe: string[]
}

/** Caminho para comparar: normalizado, sem barra no fim e sem diferença de maiúsculas (Windows). */
const comparavel = (p: string): string => {
  const n = normalize(p)
  const semBarra = n === parse(n).root ? n : n.replace(/[\\/]+$/, '')
  return semBarra.toLowerCase()
}
const igual = (a: string, b: string): boolean => comparavel(a) === comparavel(b)
/** `filho` fica dentro de `pai` (e não é a própria). */
export const dentroDe = (filho: string, pai: string): boolean => {
  const p = comparavel(pai)
  return comparavel(filho).startsWith(p.endsWith(sep) ? p : p + sep)
}

/**
 * Confere se uma pasta de cache declarada pode ser limpa. Devolve o motivo da recusa, ou null.
 * Só olha o texto do caminho; links e junções são conferidos por `limparPastasCache`.
 */
export function motivoRecusa(pasta: PastaCache, limites: LimitesCache): string | null {
  const c = pasta.caminho
  if (!isAbsolute(c)) return `O caminho do cache não é absoluto: ${c}`
  if (c.split(/[\\/]/).includes('..')) return `O caminho do cache tem "..": ${c}`
  if (igual(c, parse(normalize(c)).root)) return `O cache aponta para a raiz do disco (${c}).`
  const inst = limites.instalacao
  const protegidas = [inst, join(inst, 'data'), ...limites.protegidas, ...limites.foraDe]
  for (const p of protegidas.filter(Boolean)) {
    if (igual(c, p) || dentroDe(p, c)) return `O cache (${c}) é ou contém ${p}.`
  }
  for (const p of limites.foraDe.filter(Boolean)) {
    if (dentroDe(c, p)) return `O cache (${c}) fica dentro de ${p}.`
  }
  if (!pasta.externa && !dentroDe(c, inst))
    return `O cache (${c}) não fica dentro da instalação (${inst}).`
  // A pasta externa pode vir de uma configuração do usuário: só com "cache" no nome.
  if (pasta.externa && !/cache/i.test(basename(normalize(c))))
    return `A pasta ${c} não tem "cache" no nome; por segurança, o launcher não a limpa.`
  return null
}

/** Caminho real (links e junções resolvidos); o próprio caminho se não existir. */
const real = (p: string): Promise<string> => realpath(p).catch(() => p)

interface Esvaziamento {
  bytes: number
  arquivos: number
  /** Relativos à pasta limpa. */
  emUso: string[]
}

/** Arquivos apagados ao mesmo tempo dentro de uma pasta. */
const LOTE = 32

/**
 * Apaga o conteúdo de uma pasta, arquivo por arquivo, mantendo a pasta. Links e junções de dentro
 * saem sem que o destino deles seja tocado. O que não dá para apagar (em uso) fica e é listado.
 */
export async function esvaziarPasta(
  raiz: string,
  remover: (arquivo: string) => Promise<void> = unlink
): Promise<Esvaziamento> {
  const r: Esvaziamento = { bytes: 0, arquivos: 0, emUso: [] }
  const apagarArquivo = async (p: string): Promise<void> => {
    let tamanho: number
    try {
      tamanho = (await lstat(p)).size
    } catch {
      return // já saiu
    }
    try {
      await remover(p)
      r.bytes += tamanho
      r.arquivos++
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== 'ENOENT') r.emUso.push(relative(raiz, p))
    }
  }
  const percorrer = async (pasta: string): Promise<void> => {
    let entradas
    try {
      entradas = await readdir(pasta, { withFileTypes: true })
    } catch {
      if (pasta !== raiz) r.emUso.push(relative(raiz, pasta) + sep)
      return
    }
    const arquivos: string[] = []
    for (const e of entradas) {
      const p = join(pasta, e.name)
      if (e.isSymbolicLink()) {
        // Só o link sai (junção de pasta: rmdir; link de arquivo: unlink).
        await unlink(p)
          .catch(() => rmdir(p))
          .catch(() => r.emUso.push(relative(raiz, p)))
      } else if (e.isDirectory()) {
        await percorrer(p)
        await rmdir(p).catch(() => undefined) // sobrou arquivo em uso: a pasta fica
      } else arquivos.push(p)
    }
    for (let i = 0; i < arquivos.length; i += LOTE)
      await Promise.all(arquivos.slice(i, i + LOTE).map(apagarArquivo))
  }
  await percorrer(raiz)
  return r
}

export interface PedidoLimpeza {
  declaradas: PastaCache[]
  /** Só estas (precisam estar entre as declaradas); ausente: todas. */
  caminhos?: string[]
  limites: LimitesCache
  remover?: (arquivo: string) => Promise<void>
}

/**
 * Limpa as pastas de cache escolhidas: confere todas antes de apagar qualquer coisa (inclusive o
 * caminho real, se a pasta for um link ou junção) e apaga só o conteúdo, mantendo as pastas.
 */
export async function limparPastasCache(pedido: PedidoLimpeza): Promise<ResultadoLimparCache> {
  const { declaradas, caminhos, limites } = pedido
  let escolhidas = declaradas
  if (caminhos) {
    if (!caminhos.length) throw new ErroCache('Nenhuma pasta de cache foi escolhida.')
    escolhidas = caminhos.map((c) => {
      const d = declaradas.find((x) => igual(x.caminho, c))
      if (!d) throw new ErroCache(`${c} não é uma pasta de cache deste projeto.`)
      return d
    })
  }
  const limitesReais: LimitesCache = {
    instalacao: await real(limites.instalacao),
    protegidas: await Promise.all(limites.protegidas.map(real)),
    foraDe: await Promise.all(limites.foraDe.map(real))
  }
  const aLimpar: PastaCache[] = []
  for (const p of escolhidas) {
    const motivo =
      motivoRecusa(p, limites) ??
      motivoRecusa({ ...p, caminho: await real(p.caminho) }, limitesReais)
    if (motivo) throw new ErroCache(motivo)
    if (await ehPasta(p.caminho)) aLimpar.push(p)
  }

  const resultado: ResultadoLimparCache = { liberadoBytes: 0, pastas: [], avisos: [] }
  for (const p of aLimpar) {
    const e = await esvaziarPasta(p.caminho, pedido.remover)
    resultado.liberadoBytes += e.bytes
    resultado.pastas.push({
      caminho: p.caminho,
      rotulo: p.rotulo,
      liberadoBytes: e.bytes,
      arquivos: e.arquivos
    })
    if (e.emUso.length) {
      const exemplos = e.emUso.slice(0, 3).join(', ') + (e.emUso.length > 3 ? ', …' : '')
      resultado.avisos.push(
        `${p.rotulo}: ${e.emUso.length} ${e.emUso.length === 1 ? 'item em uso ficou' : 'itens em uso ficaram'} (${exemplos}). Feche o programa que os usa e limpe de novo.`
      )
    }
  }
  return resultado
}
