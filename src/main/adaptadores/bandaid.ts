import { existsSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { copiarSeExistir, existe } from '../instalacao/pastas'
import {
  definirChaveIni,
  gravarTextoWindows,
  lancarScriptLarp,
  lerTexto,
  logsDaPasta,
  nada,
  pastaNovaComCompleto,
  modsNaInstalacao
} from './comum'
import type { Adapter, ContextoAdaptador, PastaCache, SavesExternos } from './tipos'

/**
 * Saves e cache do Bandaid fora da instalação (o options.ini não aceita uma pasta dentro dela) e
 * fora do %LOCALAPPDATA%\larp que ele usa por padrão (decisão do usuário: pasta própria, sem
 * misturar com o larp original).
 */
export const pastaDadosBandaid = (): string =>
  join(
    process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'),
    'LauncherVI',
    'dados',
    'bandaid'
  )

/**
 * A linha 0.0.x (17/12/2026, refeita sobre outra base) veio depois da 1.0.7: o launcher virou
 * `Bandaid.exe`, o núcleo `bin\larp.exe`, e o options.ini tem outras chaves e valores.
 */
const LAUNCHER = 'Bandaid.exe'
const LAUNCHER_1X = 'bandaid-launcher.exe'

/** Instalação da linha 1.0.x. */
const eh1x = (pasta: string): boolean =>
  existsSync(join(pasta, LAUNCHER_1X)) && !existsSync(join(pasta, LAUNCHER))

/** Valor de `chave = valor` num .ini (sem o comentário do fim da linha); null se não houver. */
export function lerChaveIni(texto: string, chave: string): string | null {
  const re = new RegExp(`^[ \\t]*${chave}[ \\t]*=([^\\r\\n]*)$`, 'im')
  const v = re
    .exec(texto)?.[1]
    ?.replace(/[;#].*$/, '')
    .trim()
  return v === undefined ? null : v
}

/**
 * options.ini da versão nova (com as chaves e comentários dela) levando os valores que o usuário
 * tinha na antiga. Chave que sumiu na versão nova fica de fora (o launch.ps1 recusa chave
 * desconhecida); chave nova fica com o valor do pacote. Com `chaves`, só essas vão.
 */
export function mesclarOptionsIni(
  novo: string,
  antigo: string,
  chaves?: readonly string[]
): string {
  let texto = novo
  for (const linha of novo.split(/\r?\n/)) {
    const m = /^[ \t]*([A-Za-z_][\w]*)[ \t]*=/.exec(linha)
    const chave = m?.[1]
    if (!chave || (chaves && !chaves.includes(chave))) continue
    const valor = lerChaveIni(antigo, chave)
    if (valor !== null && valor !== lerChaveIni(novo, chave))
      texto = definirChaveIni(texto, chave, valor)
  }
  return texto
}

/** data_dir e cache_dir na pasta própria, quando ainda estão no padrão do Bandaid. */
async function gravarPastasDados(pasta: string): Promise<void> {
  const ini = join(pasta, 'options.ini')
  let texto = await lerTexto(ini)
  if (texto === null) return
  const original = texto
  for (const [chave, sub] of [
    ['data_dir', 'data'],
    ['cache_dir', 'cache']
  ] as const) {
    const v = lerChaveIni(texto, chave)
    if (v === null || v.toLowerCase() === 'default')
      texto = definirChaveIni(texto, chave, join(pastaDadosBandaid(), sub))
  }
  // O options.ini do pacote é UTF-8 sem BOM e com LF: grava do mesmo jeito.
  if (texto !== original) await writeFile(ini, texto)
}

/**
 * Cache que o Bandaid usa: o `cache_dir` do options.ini (o launch.ps1 lê de lá a cada partida).
 * Com `default` (ou sem a chave ou o arquivo), é um cache compartilhado com outros larp:
 * %LOCALAPPDATA%\larp-epoch3-frontier\cache-v06, ou %LOCALAPPDATA%\larp\cache na 1.0.x. O configure grava a pasta própria em dados\bandaid\cache.
 */
export async function cacheBandaid(pasta: string): Promise<PastaCache[]> {
  const v = await pastaDoIni(pasta, 'cache_dir')
  if (!v) {
    const local = process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local')
    return [
      {
        caminho: eh1x(pasta)
          ? join(local, 'larp', 'cache')
          : join(local, 'larp-epoch3-frontier', 'cache-v06'),
        rotulo: 'Cache do larp (compartilhado)',
        externa: true,
        compartilhada: true
      }
    ]
  }
  return [{ caminho: v, rotulo: 'Cache do Bandaid', externa: true }]
}

/**
 * `data_dir` ou `cache_dir` do options.ini da instalação, absoluto; null com `default` (ou sem a
 * chave ou o arquivo), quando o larp usa a pasta padrão dele em %LOCALAPPDATA%\larp.
 */
async function pastaDoIni(pasta: string, chave: 'data_dir' | 'cache_dir'): Promise<string | null> {
  const texto = await lerTexto(join(pasta, 'options.ini'))
  const v = texto === null ? null : lerChaveIni(texto, chave)?.replace(/^"(.*)"$/, '$1')
  if (!v || v.toLowerCase() === 'default') return null
  return isAbsolute(v) ? resolve(v) : resolve(pasta, v)
}

/** A pasta fica dentro de dados\bandaid\ (do LauncherVI, e não escolhida pelo usuário). */
const naPastaDoLauncher = (caminho: string): boolean => {
  const r = relative(pastaDadosBandaid(), caminho)
  return r !== '' && !r.startsWith('..') && !isAbsolute(r)
}

/** Saves em data_dir (o configure aponta para dados\bandaid\data). O padrão do larp não entra. */
export async function savesBandaid(pasta: string): Promise<SavesExternos[]> {
  const v = await pastaDoIni(pasta, 'data_dir')
  return v ? [{ caminho: v, nome: 'bandaid-data', doLauncher: naPastaDoLauncher(v) }] : []
}

/** O data_dir do options.ini (sem ele, o padrão do larp, %LOCALAPPDATA%\larp\data). */
export async function dadosBandaid(pasta: string): Promise<string> {
  return (
    (await pastaDoIni(pasta, 'data_dir')) ??
    join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'larp', 'data')
  )
}

/** settings.ini no data_dir do options.ini. */
export async function settingsBandaid(pasta: string): Promise<string> {
  return join(await dadosBandaid(pasta), '7952987A', 'settings.ini')
}

/** Só o cache em dados\bandaid\ sai ao desinstalar; o do larp e o escolhido pelo usuário ficam. */
export async function cacheBandaidFica(cache: PastaCache): Promise<string | null> {
  if (cache.compartilhada)
    return `${cache.caminho} é o cache do larp original, usado também fora do LauncherVI.`
  if (!naPastaDoLauncher(cache.caminho))
    return `${cache.caminho} foi escolhida no options.ini (cache_dir) e fica fora da pasta de dados do LauncherVI.`
  return null
}

/**
 * game-dir.txt do Bandaid: o executável do jogo (não a pasta), como o configure.cmd dele grava
 * (`Set-Content -Encoding utf8`: com BOM e CRLF). O launch.ps1 e o launcher dele leem esse.
 */
async function gravarGameExe(ctx: ContextoAdaptador, pasta: string): Promise<void> {
  if (!ctx.pastaJogo) return
  await gravarTextoWindows(
    join(pasta, 'game-dir.txt'),
    `${join(ctx.pastaJogo, 'game_scarlett_master.exe')}\n`
  )
}

/**
 * Bandaid: o zip tem uma pasta com o launcher dele, os scripts e bin\ (com o Agility SDK, DLSS e
 * FSR: nada a baixar depois). Saves e cache ficam fora da instalação, então cada versão vai numa
 * pasta nova (a anterior fica como volta) levando game-dir.txt, teclas e os valores do options.ini.
 */
export const bandaid: Adapter = {
  subpastaZip: 'auto',
  migraPastaNova: true,
  preservar: ['options.ini', 'controls.ini', 'bindings.ini', 'env.ini', 'game-dir.txt'],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova (saves e cache ficam fora; a versão anterior fica como volta)'
  ),
  install: nada,

  async update(ctx, { pasta, anterior }) {
    if (!anterior) return
    ctx.etapa('Trazendo as configurações da versão anterior')
    if (!(await existe(join(pasta, 'controls.ini'))))
      await copiarSeExistir(join(anterior, 'controls.ini'), join(pasta, 'controls.ini'))
    // O pacote da 0.0.x traz um game-dir.txt só com comentários: o que já tem a pasta vai por cima.
    const jogo = await lerTexto(join(anterior, 'game-dir.txt'))
    if (jogo?.split(/\r?\n/).some((l) => l.trim() && !l.trim().startsWith('#')))
      await copiarSeExistir(join(anterior, 'game-dir.txt'), join(pasta, 'game-dir.txt'))
    const novo = await lerTexto(join(pasta, 'options.ini'))
    const antigo = await lerTexto(join(anterior, 'options.ini'))
    // Entre a 1.0.x e a 0.0.x só vão as pastas: o launch.ps1 não abre o jogo com um valor que não conhece.
    const mesmaLinha = eh1x(pasta) === eh1x(anterior)
    if (novo !== null && antigo !== null)
      await writeFile(
        join(pasta, 'options.ini'),
        mesclarOptionsIni(novo, antigo, mesmaLinha ? undefined : ['data_dir', 'cache_dir'])
      )
    // O pacote da 0.0.x já traz estes: os do usuário vão por cima.
    if (mesmaLinha && !eh1x(pasta))
      for (const f of ['bindings.ini', 'env.ini'])
        await copiarSeExistir(join(anterior, f), join(pasta, f))
  },

  async configure(ctx, pasta) {
    await gravarGameExe(ctx, pasta)
    await gravarPastasDados(pasta)
  },

  // O launcher dele tem as páginas de imagem e controles e inicia pelo mesmo launch.ps1.
  consoles: ['series-s', 'series-x'],
  modos: ['launcher', 'direto'],
  precisaPastaJogo: (modo) => modo === 'direto',
  launch(pasta, op) {
    if (op.modo === 'direto') return lancarScriptLarp(pasta, op.console)
    const exe = eh1x(pasta) ? LAUNCHER_1X : LAUNCHER
    return { arquivo: join(pasta, exe), args: [], cwd: pasta, descricao: exe, codigoDoJogo: false }
  },
  // O núcleo da 1.0.x não tem zip-logs nem nv-profile (o ajuste da NVIDIA saiu na 1.0.7).
  pastasLogs: logsDaPasta,

  uninstall: nada,
  mods: modsNaInstalacao,
  dataPaths: (pasta) => [
    'options.ini',
    'controls.ini',
    'game-dir.txt',
    ...(eh1x(pasta) ? [] : ['bindings.ini', 'env.ini'])
  ],
  pastasCache: cacheBandaid,
  cacheFicaAoDesinstalar: cacheBandaidFica,
  savesExternos: savesBandaid,
  pastaDados: dadosBandaid,
  settingsJogo: settingsBandaid
}
