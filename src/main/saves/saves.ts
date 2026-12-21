// Copiar e importar saves entre projetos (PLANO_RECURSOS etapa 9.2). Só a pasta `saves` vai
// (slots, autosave e perfil); o settings.ini e o storage do destino ficam como estão (decidido em
// 14/12/2026). Os saves do destino são trocados inteiros, depois de um backup.
import { randomBytes } from 'node:crypto'
import { cp, mkdir, readdir, rename, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import type { FonteSaves } from '@shared/saves'
import { extrairZip } from '../download/extrair'
import {
  pastasDadosVodka,
  pastaConfigTequila,
  pastaConfigVodka,
  pastaConfigVodkaRdna
} from '../adaptadores/vodka'
import type { Adapter } from '../adaptadores/tipos'
import { apagarPasta, ehPasta } from '../instalacao/pastas'
import { acharPastaSaves, listarSaves, savesEmDados } from './lerSaves'

/** Maior .zip de saves aceito, descompactado (saves de verdade têm poucos MB). */
const MAX_ZIP = 2 * 1024 ** 3

/** Pasta `saves` de uma instalação. */
export async function pastaSavesDe(ad: Adapter, pasta: string): Promise<string> {
  return savesEmDados(ad.pastaDados ? await ad.pastaDados(pasta) : join(pasta, 'data'))
}

const localAppData = (): string =>
  process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local')

/**
 * Pastas de dados de outros launchers que já conhecemos. O larp-launcher (DropItLikeItsHot) guarda
 * os saves na pasta dele, que não dá para achar de fora: ela entra pelo "Outra pasta".
 */
export function dadosOutrosLaunchers(): { id: string; rotulo: string; dados: string }[] {
  return [
    {
      id: 'larp',
      rotulo: 'larp (pasta padrão, usada pelo MiniXS-Launcher)',
      dados: join(localAppData(), 'larp', 'data')
    },
    {
      id: 'vodka-launcher',
      rotulo: 'vodka-launcher',
      dados: resolve(pastasDadosVodka(pastaConfigVodka()).dados)
    },
    {
      id: 'vodka-launcher-rdna',
      rotulo: 'vodka-launcher (vodka-rdna)',
      dados: resolve(pastasDadosVodka(pastaConfigVodkaRdna()).dados)
    },
    {
      id: 'tequila-launcher',
      rotulo: 'tequila-launcher',
      dados: resolve(pastasDadosVodka(pastaConfigTequila()).dados)
    }
  ]
}

/** Fontes de outros launchers que existem e têm saves (sem repetir pastas de `jaListadas`). */
export async function fontesOutrosLaunchers(jaListadas: string[]): Promise<FonteSaves[]> {
  const vistas = new Set(jaListadas.map((p) => resolve(p).toLowerCase()))
  const fontes: FonteSaves[] = []
  for (const l of dadosOutrosLaunchers()) {
    const pasta = savesEmDados(l.dados)
    if (vistas.has(resolve(pasta).toLowerCase())) continue
    vistas.add(resolve(pasta).toLowerCase())
    const saves = await listarSaves(pasta)
    if (saves.length)
      fontes.push({ id: `launcher:${l.id}`, tipo: 'launcher', rotulo: l.rotulo, pasta, saves })
  }
  return fontes
}

/**
 * Pasta `saves` de um .zip ou de uma pasta escolhida pelo usuário. O .zip é extraído em
 * `tmp` (que fica para a cópia; quem chama apaga depois). Lança erro se não achar saves.
 */
export async function savesEscolhidos(caminho: string, tmp: string): Promise<string> {
  let base = caminho
  if (/\.zip$/i.test(caminho) && !(await ehPasta(caminho))) {
    await apagarPasta(tmp)
    await extrairZip(caminho, tmp, {
      antesDeExtrair: (total) => {
        if (total > MAX_ZIP)
          throw new Error('O .zip é grande demais para ser só de saves (mais de 2 GB).')
      }
    })
    base = tmp
  }
  const pasta = await acharPastaSaves(base)
  if (!pasta || (await listarSaves(pasta)).length === 0)
    throw new Error(
      `Não achei saves em ${basename(caminho)}. Escolha um .zip ou uma pasta que tenha a pasta saves do jogo (7952987A\\saves).`
    )
  return pasta
}

const dentro = (pai: string, filho: string): boolean => {
  const r = relative(resolve(pai).toLowerCase(), resolve(filho).toLowerCase())
  return r === '' || (!r.startsWith('..') && !isAbsolute(r))
}

/**
 * Troca a pasta `destino` por uma cópia de `origem`. Copia para uma pasta ao lado antes; só
 * depois troca as duas de lugar, e volta a antiga se a troca falhar.
 */
export async function substituirSaves(origem: string, destino: string): Promise<void> {
  if (dentro(origem, destino) || dentro(destino, origem))
    throw new Error('A origem e o destino dos saves são a mesma pasta.')
  const sufixo = randomBytes(4).toString('hex')
  const nova = `${destino}.novo-${sufixo}`
  const velha = `${destino}.velho-${sufixo}`
  await mkdir(dirname(destino), { recursive: true })
  try {
    await cp(origem, nova, { recursive: true, errorOnExist: false, force: true })
  } catch (e) {
    await apagarPasta(nova)
    throw e
  }
  const tinha = await ehPasta(destino)
  try {
    if (tinha) await rename(destino, velha)
    try {
      await rename(nova, destino)
    } catch (e) {
      if (tinha) await rename(velha, destino)
      throw e
    }
  } catch (e) {
    await apagarPasta(nova)
    throw e
  }
  if (tinha) await rm(velha, { recursive: true, force: true })
}

const RE_CONFIG = /^SettingsProfileSettings(~|$)/i

/**
 * Prepara `origem` (uma cópia que pode ser alterada, como a de um save pronto) para entrar no
 * lugar de `destino` mantendo as configurações do jogo de quem usa (controles, áudio, idioma):
 * tira as `SettingsProfileSettings` de `origem` e põe as de `destino`, no mesmo perfil.
 */
export async function manterConfiguracoes(origem: string, destino: string): Promise<void> {
  const nivel2 = async (base: string): Promise<string[]> => {
    const lista: string[] = []
    for (const u of await subpastas(base))
      for (const g of await subpastas(join(base, u))) lista.push(join(u, g))
    return lista
  }
  for (const perfil of await nivel2(origem))
    for (const c of await subpastas(join(origem, perfil)))
      if (RE_CONFIG.test(c)) await rm(join(origem, perfil, c), { recursive: true, force: true })
  for (const perfil of await nivel2(destino))
    for (const c of await subpastas(join(destino, perfil)))
      if (RE_CONFIG.test(c))
        await cp(join(destino, perfil, c), join(origem, perfil, c), { recursive: true })
}

async function subpastas(pasta: string): Promise<string[]> {
  try {
    return (await readdir(pasta, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  } catch {
    return []
  }
}
