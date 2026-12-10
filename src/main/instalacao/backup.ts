import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { basename, join, relative, sep } from 'node:path'
import { z } from 'zod'
import { apagarPasta, copiarSeExistir, existe, vazia } from './pastas'

/** Quantos backups guardar por projeto (os mais velhos saem). */
export const MAX_BACKUPS = 10

/** `externo`: saves fora da instalação (ex.: dados\bandaid\data). */
export type PapelPasta = 'atual' | 'anterior' | 'externo'

export interface ItemBackup {
  papel: PapelPasta
  tag: string
  pasta: string
  /** Caminhos relativos dos saves e configurações (o `dataPaths` do adaptador). */
  caminhos: string[]
  /** Nome da pasta dentro do backup; sem ele, o nome da pasta copiada. */
  nome?: string
}

const manifestoSchema = z.object({
  criadoEm: z.string(),
  motivo: z.string(),
  pastas: z.array(
    z.object({ papel: z.enum(['atual', 'anterior', 'externo']), tag: z.string(), nome: z.string() })
  )
})
type Manifesto = z.infer<typeof manifestoSchema>

const MANIFESTO = 'backup.json'

/**
 * Dentro das pastas de saves, caches e logs ficam de fora: são grandes e o jogo refaz.
 * `relativo` é o caminho a partir da pasta copiada.
 */
function ficaNoBackup(relativo: string): boolean {
  const partes = relativo.split(sep).map((p) => p.toLowerCase())
  return !partes.some((p) => p.includes('cache') || p === 'logs' || p === 'crashdumps')
}

function carimbo(d: Date): string {
  const n = (x: number, t = 2): string => String(x).padStart(t, '0')
  return (
    `${d.getFullYear()}-${n(d.getMonth() + 1)}-${n(d.getDate())}_` +
    `${n(d.getHours())}${n(d.getMinutes())}${n(d.getSeconds())}`
  )
}

/**
 * Copia os saves das pastas para `base\<data>\<pasta>\` e grava um `backup.json`.
 * Devolve a pasta do backup, ou null se não havia nada para guardar.
 */
export async function fazerBackup(
  base: string,
  itens: ItemBackup[],
  motivo: string,
  agora = new Date()
): Promise<string | null> {
  let destino = join(base, carimbo(agora))
  for (let i = 2; await existe(destino); i++) destino = join(base, `${carimbo(agora)}-${i}`)
  const manifesto: Manifesto = { criadoEm: agora.toISOString(), motivo, pastas: [] }
  try {
    for (const item of itens) {
      const nome = item.nome ?? basename(item.pasta)
      let algum = false
      for (const rel of item.caminhos) {
        const de = join(item.pasta, rel)
        const copiou = await copiarSeExistir(de, join(destino, nome, rel), (o) =>
          ficaNoBackup(relative(de, o))
        )
        algum ||= copiou
      }
      if (algum) manifesto.pastas.push({ papel: item.papel, tag: item.tag, nome })
    }
    if (manifesto.pastas.length === 0) {
      await apagarPasta(destino)
      return null
    }
    await writeFile(join(destino, MANIFESTO), JSON.stringify(manifesto, null, 2))
  } catch (e) {
    await apagarPasta(destino)
    const msg = e instanceof Error ? e.message : String(e)
    throw new Error(`Não deu para fazer o backup dos saves (${msg}); nada foi alterado.`, {
      cause: e
    })
  }
  await podarBackups(base)
  return destino
}

interface BackupLido {
  pasta: string
  manifesto: Manifesto
}

/** Backups válidos do projeto, do mais novo para o mais velho. */
export async function listarBackups(base: string): Promise<BackupLido[]> {
  let nomes: string[]
  try {
    nomes = await readdir(base)
  } catch {
    return []
  }
  const lidos: BackupLido[] = []
  for (const n of nomes) {
    try {
      const m = manifestoSchema.parse(JSON.parse(await readFile(join(base, n, MANIFESTO), 'utf8')))
      lidos.push({ pasta: join(base, n), manifesto: m })
    } catch {
      // não é backup (ou está incompleto)
    }
  }
  return lidos.sort((a, b) => b.manifesto.criadoEm.localeCompare(a.manifesto.criadoEm))
}

async function podarBackups(base: string): Promise<void> {
  const todos = await listarBackups(base)
  for (const velho of todos.slice(MAX_BACKUPS))
    await rm(velho.pasta, { recursive: true, force: true })
}

/**
 * Copia o backup mais recente para dentro de `destino` (saves da pasta "atual" do backup; se ela
 * não tiver, os da "anterior"). Devolve a data do backup restaurado, ou null se não havia.
 */
export async function restaurarUltimo(base: string, destino: string): Promise<string | null> {
  const [ultimo] = await listarBackups(base)
  if (!ultimo) return null
  const pastas = ultimo.manifesto.pastas.filter((p) => p.papel !== 'externo')
  const escolhida = pastas.find((p) => p.papel === 'atual') ?? pastas[0]
  if (!escolhida) return null
  await mkdir(destino, { recursive: true })
  await copiarSeExistir(join(ultimo.pasta, escolhida.nome), destino)
  return ultimo.manifesto.criadoEm
}

/**
 * Traz de volta, do backup mais recente, os saves externos cuja pasta está vazia ou faltando (os
 * que continuam no disco ficam como estão). Devolve os caminhos restaurados.
 */
export async function restaurarExternos(
  base: string,
  externos: { nome: string; caminho: string }[]
): Promise<string[]> {
  const [ultimo] = await listarBackups(base)
  if (!ultimo) return []
  const restaurados: string[] = []
  for (const p of ultimo.manifesto.pastas) {
    const alvo = p.papel === 'externo' && externos.find((e) => e.nome === p.nome)
    if (!alvo || !(await vazia(alvo.caminho))) continue
    if (await copiarSeExistir(join(ultimo.pasta, p.nome), alvo.caminho))
      restaurados.push(alvo.caminho)
  }
  return restaurados
}
