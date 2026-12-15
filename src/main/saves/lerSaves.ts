// Lê os saves do jogo sem gravar nada (PLANO_RECURSOS etapa 9.1).
//
// Formato do cabeçalho (arquivo `0` de cada versão do contêiner), descrito pelo Ignition (MIT) e
// usado pelo `SaveProgress.cs` do Launcher do Rafa (MIT); conferido em 14/12/2026 com saves reais:
//   0x00  "ASAV"
//   0x20  uint32: data do save (segundos Unix)
//   0x28  título (missão) em UTF-16LE, terminado em 0
//   0x158 float32: porcentagem do jogo
//
// Estrutura da pasta: saves\<usuário>\<guid>\<contêiner>~<hash>\v<n>\{0,1,manifest}. Os slots são
// os contêineres SARC0000, SARC0001...; Player e SettingsProfileSettings são o perfil.
import { open, readdir, stat } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { InfoSave } from '@shared/saves'

/** Pasta do jogo dentro do LARP_DATA_DIR (TitleId). */
export const TITLE_ID = '7952987A'

const TAM_CABECALHO = 0x160
const OFF_DATA = 0x20
const OFF_TITULO = 0x28
const OFF_PORCENTAGEM = 0x158

/** Contêiner de save: `<nome>~<hash de 16 hex>`. */
const RE_CONTEINER = /^(.+)~[0-9a-f]{16}$/i
const RE_VERSAO = /^v(\d+)$/i
const RE_SLOT = /^SARC(\d+)$/i

export interface CabecalhoSave {
  missao: string
  /** null: fora de 0 a 100 (cabeçalho de outro formato). */
  porcentagem: number | null
  /** Segundos Unix; null se não parece uma data. */
  data: number | null
}

/** Lê o cabeçalho de um save (os primeiros 0x160 bytes do arquivo `0`). null: não é um save. */
export function lerCabecalho(buf: Buffer): CabecalhoSave | null {
  if (buf.length < TAM_CABECALHO || buf.toString('latin1', 0, 4) !== 'ASAV') return null
  let fim = OFF_TITULO
  while (fim + 1 < OFF_PORCENTAGEM && buf.readUInt16LE(fim) !== 0) fim += 2
  const missao = buf.toString('utf16le', OFF_TITULO, fim).trim()
  const p = buf.readFloatLE(OFF_PORCENTAGEM)
  const porcentagem = Number.isFinite(p) && p >= 0 && p <= 100 ? p : null
  const d = buf.readUInt32LE(OFF_DATA)
  // Entre 2020 e 2100: fora disso, o campo não é a data.
  const data = d >= 1_577_836_800 && d < 4_102_444_800 ? d : null
  return { missao, porcentagem, data }
}

async function lerInicio(arquivo: string): Promise<Buffer | null> {
  let h
  try {
    h = await open(arquivo, 'r')
  } catch {
    return null
  }
  try {
    const buf = Buffer.alloc(TAM_CABECALHO)
    const { bytesRead } = await h.read(buf, 0, TAM_CABECALHO, 0)
    return buf.subarray(0, bytesRead)
  } finally {
    await h.close()
  }
}

async function pastas(caminho: string): Promise<string[]> {
  try {
    return (await readdir(caminho, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  } catch {
    return []
  }
}

/** Lê um contêiner de slot: a versão com a data mais nova. */
async function lerSlot(pasta: string, slot: number): Promise<InfoSave | null> {
  let melhor: InfoSave | null = null
  for (const v of await pastas(pasta)) {
    if (!RE_VERSAO.test(v)) continue
    const arquivo = join(pasta, v, '0')
    const buf = await lerInicio(arquivo)
    const cab = buf && lerCabecalho(buf)
    if (!cab) continue
    let quando: string
    if (cab.data !== null) quando = new Date(cab.data * 1000).toISOString()
    else {
      try {
        quando = (await stat(arquivo)).mtime.toISOString()
      } catch {
        continue
      }
    }
    if (!melhor || quando > melhor.data)
      melhor = { slot, missao: cab.missao, porcentagem: cab.porcentagem, data: quando }
  }
  return melhor
}

/**
 * Saves de uma pasta `saves` (todos os perfis), do mais novo para o mais velho. Pasta ausente:
 * lista vazia.
 */
export async function listarSaves(pastaSaves: string): Promise<InfoSave[]> {
  const lista: InfoSave[] = []
  for (const usuario of await pastas(pastaSaves))
    for (const guid of await pastas(join(pastaSaves, usuario)))
      for (const c of await pastas(join(pastaSaves, usuario, guid))) {
        const nome = RE_CONTEINER.exec(c)?.[1]
        const slot = nome && RE_SLOT.exec(nome)
        if (!slot) continue
        const s = await lerSlot(join(pastaSaves, usuario, guid, c), Number(slot[1]))
        if (s) lista.push(s)
      }
  return lista.sort((a, b) => b.data.localeCompare(a.data))
}

/**
 * Pastas dos contêineres de slot da campanha (SARCnnnn) de uma pasta `saves`. O perfil (Player)
 * e as configurações (SettingsProfileSettings) ficam de fora.
 */
export async function conteineresDeSlot(pastaSaves: string): Promise<string[]> {
  const lista: string[] = []
  for (const usuario of await pastas(pastaSaves))
    for (const guid of await pastas(join(pastaSaves, usuario)))
      for (const c of await pastas(join(pastaSaves, usuario, guid))) {
        const nome = RE_CONTEINER.exec(c)?.[1]
        if (nome && RE_SLOT.test(nome)) lista.push(join(pastaSaves, usuario, guid, c))
      }
  return lista
}

/**
 * Raiz `saves` a partir do caminho de um `manifest` (relativo, com `/` ou `\`):
 * `<raiz>/<usuário>/<guid>/<contêiner>~<hash>/v<n>/manifest`. Devolve o caminho relativo da raiz
 * com `/` ('' = a própria base), ou null se o arquivo não está nesse lugar.
 */
export function raizDoManifesto(caminho: string): string | null {
  const partes = caminho.split(/[\\/]/).filter(Boolean)
  const n = partes.length
  if (n < 5 || partes[n - 1]!.toLowerCase() !== 'manifest') return null
  if (!RE_VERSAO.test(partes[n - 2]!) || !RE_CONTEINER.test(partes[n - 3]!)) return null
  return partes.slice(0, n - 5).join('/')
}

/** Das raízes achadas, a mais rasa (a primeira em empate). */
export function raizMaisRasa(raizes: Iterable<string>): string | null {
  let melhor: string | null = null
  for (const r of raizes) {
    const prof = r === '' ? 0 : r.split('/').length
    if (melhor === null || prof < (melhor === '' ? 0 : melhor.split('/').length)) melhor = r
  }
  return melhor
}

/** Pastas que não valem a pena percorrer atrás de saves. */
const PULAR = new Set(['cache', 'shaders', 'pipelines', 'logs', 'node_modules', '.git'])

/**
 * Acha a pasta `saves` dentro de `base` (ela mesma, uma pasta de instalação, um LARP_DATA_DIR...).
 * Percorre até 9 níveis e no máximo `limite` pastas. null: não achou.
 */
export async function acharPastaSaves(base: string, limite = 5000): Promise<string | null> {
  const raizes: string[] = []
  let visitadas = 0
  const fila: { pasta: string; nivel: number }[] = [{ pasta: base, nivel: 0 }]
  while (fila.length && visitadas < limite) {
    const { pasta, nivel } = fila.shift()!
    visitadas++
    let itens
    try {
      itens = await readdir(pasta, { withFileTypes: true })
    } catch {
      continue
    }
    for (const it of itens) {
      const caminho = join(pasta, it.name)
      if (it.isFile() && it.name.toLowerCase() === 'manifest') {
        const r = raizDoManifesto(relative(base, caminho))
        if (r !== null) raizes.push(r)
      } else if (it.isDirectory() && nivel < 9 && !PULAR.has(it.name.toLowerCase()))
        fila.push({ pasta: caminho, nivel: nivel + 1 })
    }
    // Em largura: o primeiro manifest achado é o da raiz mais rasa.
    if (raizes.length) break
  }
  const r = raizMaisRasa(raizes)
  return r === null ? null : join(base, ...r.split('/'))
}

/** Pasta do save de um TitleId (`<dados>\7952987A\saves`). */
export const savesEmDados = (dados: string): string => join(dados, TITLE_ID, 'saves')
