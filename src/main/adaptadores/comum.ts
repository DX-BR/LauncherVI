import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Instalacao } from '@shared/instalacoes'
import type {
  ComandoJogo,
  ConsoleJogo,
  ContextoAdaptador,
  ExeNucleo,
  OpcoesPreparo,
  PastaCache,
  PlanoAtualizacao,
  ModsProjeto,
  PreparoShaders,
  VersaoNova
} from './tipos'

const BOM = '\uFEFF'

/** Lê um texto tirando o BOM; null se o arquivo não existe. */
export async function lerTexto(arquivo: string): Promise<string | null> {
  try {
    return (await readFile(arquivo, 'utf8')).replace(/^\uFEFF/, '')
  } catch {
    return null
  }
}

/** Grava como o `Set-Content -Encoding utf8` do Windows PowerShell: UTF-8 com BOM e CRLF. */
export async function gravarTextoWindows(arquivo: string, texto: string): Promise<void> {
  await writeFile(arquivo, BOM + texto.replace(/\r?\n/g, '\r\n'))
}

/** `game-dir.txt` do larp (LarpCity, DropItLikeItsHot): uma linha com a pasta do jogo. */
export async function gravarGameDir(ctx: ContextoAdaptador, pasta: string): Promise<void> {
  if (!ctx.pastaJogo) return
  await gravarTextoWindows(join(pasta, 'game-dir.txt'), `${ctx.pastaJogo}\n`)
}

/**
 * Troca o valor de `chave = valor` num .ini mantendo o resto (linhas e comentários);
 * se a chave não existe, vai no fim.
 */
export function definirChaveIni(texto: string, chave: string, valor: string): string {
  const linhas = texto.split(/\r?\n/)
  const re = new RegExp(`^\\s*${chave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*=`, 'i')
  const i = linhas.findIndex((l) => re.test(l))
  if (i >= 0) linhas[i] = `${chave} = ${valor}`
  else {
    if (linhas.length && linhas[linhas.length - 1] === '') linhas.pop()
    linhas.push(`${chave} = ${valor}`, '')
  }
  return linhas.join('\n')
}

/** Versão "maior.menor" de uma tag (v1.3.1-amd-rc.3 → "1.3"); null se não der para ler. */
export function serieDaVersao(tag: string): string | null {
  const m = /^v?(\d+)\.(\d+)/.exec(tag)
  return m ? `${m[1]}.${m[2]}` : null
}

export const porCimaComCompleto =
  (motivo: string) =>
  (_inst: Instalacao, nova: VersaoNova): PlanoAtualizacao => ({
    modo: 'por-cima',
    asset: nova.asset,
    motivo
  })

export const pastaNovaComCompleto =
  (motivo: string) =>
  (_inst: Instalacao, nova: VersaoNova): PlanoAtualizacao => ({
    modo: 'pasta-nova',
    asset: nova.asset,
    motivo
  })

/** Caminho completo de um programa do pacote. */
export const caminhoExe = (exe: ExeNucleo, pasta: string): string =>
  join(pasta, typeof exe === 'string' ? exe : exe(pasta))

export const nada = async (): Promise<void> => undefined

/**
 * LarpCity e Delusion: o `series-s.cmd`/`series-x.cmd` só chama o `bin\launch.ps1` (e um `pause`).
 * O LauncherVI roda o script direto, sem janela: ele espera o jogo e sai com o código do larp.exe.
 */
export function lancarScriptLarp(pasta: string, console: ConsoleJogo): ComandoJogo {
  return {
    arquivo: join(pasta, 'bin', 'launch.ps1'),
    args: console === 'series-s' ? ['-SeriesS'] : [],
    cwd: pasta,
    descricao: `${console}.cmd`,
    codigoDoJogo: true
  }
}

/** Linha que o larp escreve ao fim do `LARP_PRELOAD=1`, logo antes de sair (pipeline/make.rs). */
export const FIM_PRELOAD_LARP = /pipelines: preload done, leaving/

/** `LARP_PRELOAD_THREADS` para "Máximo" (todas as threads lógicas, de 2 a 32). */
export const threadsPreload = (op: OpcoesPreparo): Record<string, string> =>
  op.threads === 'maximo' ? { LARP_PRELOAD_THREADS: 'max' } : {}

/**
 * LarpCity e Neo: o `LARP_PRELOAD=1` do larp abre o jogo parado no menu, monta os pipelines que as
 * partidas anteriores anotaram, grava e sai antes de qualquer entrada. O `bin\launch.ps1` apaga as
 * `LARP_*` que recebe, então elas entram depois disso (`injetar`): o resto do ambiente (cache, data,
 * frame rate, user.env) fica igual ao da partida, o que mantém a chave do cache.
 */
export const preloadLarp: PreparoShaders = {
  exe: join('bin', 'larp.exe'),
  precisaPartida: true,
  abreJanela: true,
  precisaPastaJogo: true,
  comando: (pasta, op) => ({
    ...lancarScriptLarp(pasta, op.console),
    descricao: 'launch.ps1 com LARP_PRELOAD=1',
    injetar: { LARP_PRELOAD: '1', ...threadsPreload(op) }
  }),
  fim: FIM_PRELOAD_LARP
}

/**
 * `cache\` na instalação: o `bin\launch.ps1` do LarpCity, Neo, Delusion e DropItLikeItsHot define
 * `LARP_CACHE_DIR` como essa pasta (fixo, sem opção no options.ini); o Clancy Launcher usa a mesma.
 * Tem dstorage\, images\, pipelines\ e shaders\; os saves ficam em data\.
 */
export const cacheNaInstalacao = async (pasta: string): Promise<PastaCache[]> => [
  { caminho: join(pasta, 'cache'), rotulo: 'Shaders e pipelines', externa: false }
]

/** Pasta de logs na instalação (logs\play.log dos scripts e os zips do zip-logs). */
/** settings.ini do larp com o LARP_DATA_DIR em `data\` na instalação (title id 7952987A). */
export const settingsNaInstalacao = async (pasta: string): Promise<string> =>
  join(pasta, 'data', '7952987A', 'settings.ini')

export const logsDaPasta = (pasta: string): string[] => [join(pasta, 'logs')]

/**
 * `mods\` na instalação: o larp carrega a `mods` ao lado da pasta do núcleo (`bin\larp.exe`,
 * `engine\aura.exe`, `bin\vodka.exe` → `<instalação>\mods`), além da `mods` ao lado do exe e da
 * `%LOCALAPPDATA%\larp\mods` (apps/larp/src/mods.rs).
 */
export const modsNaInstalacao: ModsProjeto = {
  pasta: (pasta) => join(pasta, 'mods'),
  extras: () => pastaLocalDoNucleo('larp')
}

/** `%LOCALAPPDATA%\<núcleo>\mods`, que o núcleo também carrega. */
export function pastaLocalDoNucleo(nucleo: string): string[] {
  const local = process.env['LOCALAPPDATA']
  return local ? [join(local, nucleo, 'mods')] : []
}
