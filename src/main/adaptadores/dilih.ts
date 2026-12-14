import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, join } from 'node:path'
import { copiarSeExistir, existe, vazia } from '../instalacao/pastas'
import {
  cacheNaInstalacao,
  gravarGameDir,
  lerTexto,
  nada,
  pastaNovaComCompleto,
  settingsNaInstalacao,
  modsNaInstalacao
} from './comum'
import type { Adapter } from './tipos'

const EXE_JOGO = 'game_scarlett_master.exe'

/** Pasta de configuração do larp-launcher (launcher.ini e logs\). */
const pastaLarpLauncher = (): string =>
  join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'larp-launcher')

/** Executável do jogo no launcher.ini (`game_exe=`, com as barras dobradas); null se não houver. */
export function lerGameExe(ini: string): string | null {
  const v = /^game_exe=(.*)$/m.exec(ini)?.[1]?.trim()
  return v ? v.replace(/\\\\/g, '\\') : null
}

/** Troca (ou acrescenta) a linha `game_exe=` mantendo o resto do launcher.ini. */
export function definirGameExe(ini: string, exe: string): string {
  const linha = `game_exe=${exe.replace(/\\/g, '\\\\')}`
  if (/^game_exe=.*$/m.test(ini)) return ini.replace(/^game_exe=.*$/m, () => linha)
  return `${ini}${ini && !ini.endsWith('\n') ? '\n' : ''}${linha}\n`
}

/**
 * O larp-launcher pergunta o executável do jogo uma vez e guarda no launcher.ini. O LauncherVI já
 * grava a pasta do jogo escolhida, a não ser que lá já haja um game_scarlett_master.exe que existe
 * (o usuário pode ter escolhido outra cópia dentro do launcher dele).
 */
async function gravarGameExe(pastaJogo: string | null): Promise<void> {
  if (!pastaJogo) return
  const ini = join(pastaLarpLauncher(), 'launcher.ini')
  const texto = (await lerTexto(ini)) ?? ''
  const atual = lerGameExe(texto)
  if (atual && basename(atual).toLowerCase() === EXE_JOGO && (await existe(atual))) return
  await mkdir(pastaLarpLauncher(), { recursive: true })
  await writeFile(ini, definirGameExe(texto, join(pastaJogo, EXE_JOGO)))
}

/**
 * DropItLikeItsHot: cada versão numa pasta nova ao lado da anterior. O larp-launcher dele oferece
 * trazer saves e shaders da pasta antiga; o LauncherVI já copia os saves (data\) e o controls.ini
 * para que nada se perca se a pasta antiga sair antes disso. O cache fica a cargo dele.
 */
export const dilih: Adapter = {
  subpastaZip: 'auto',
  migraPastaNova: true,
  preservar: [],
  planejarAtualizacao: pastaNovaComCompleto('cada versão do DropItLikeItsHot vai numa pasta nova'),
  install: nada,

  async update(ctx, { pasta, anterior }) {
    if (!anterior) return
    ctx.etapa('Copiando os saves da versão anterior')
    if (await vazia(join(pasta, 'data')))
      await copiarSeExistir(join(anterior, 'data'), join(pasta, 'data'))
    for (const f of ['controls.ini', 'game-dir.txt']) {
      if (!(await existe(join(pasta, f)))) await copiarSeExistir(join(anterior, f), join(pasta, f))
    }
  },

  async configure(ctx, pasta) {
    await gravarGameDir(ctx, pasta)
    await gravarGameExe(ctx.pastaJogo)
  },

  // O larp-launcher escolhe o console e ajusta o shader heap da NVIDIA no primeiro Jogar.
  consoles: [],
  precisaPastaJogo: () => false,
  launch: (pasta) => ({
    arquivo: join(pasta, 'larp-launcher.exe'),
    args: [],
    cwd: pasta,
    descricao: 'larp-launcher.exe',
    codigoDoJogo: false
  }),
  ferramenta: { exe: join('bin', 'larp.exe'), nvProfile: false, zipLogs: true },
  // O larp-launcher roda `larp precompile --progress` antes de cada Jogar, com o ambiente que ele
  // monta (inclusive qual larp.exe, pelo processador): o LauncherVI só mostra o estado.
  preparo: {
    exe: join('bin', 'larp.exe'),
    precisaPartida: false,
    abreJanela: false,
    precisaPastaJogo: false
  },
  pastasLogs: (pasta) => [
    join(
      process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'),
      'larp-launcher',
      'logs'
    ),
    join(pasta, 'logs')
  ],
  uninstall: nada,
  mods: modsNaInstalacao,
  dataPaths: () => ['data', 'game-dir.txt', 'options.ini', 'controls.ini'],
  settingsJogo: settingsNaInstalacao,
  // O launch.ps1 e o larp-launcher usam `cache\` na instalação (LARP_CACHE_DIR), não o %LOCALAPPDATA%\larp.
  pastasCache: cacheNaInstalacao
}
