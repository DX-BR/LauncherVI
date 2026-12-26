import { existsSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { copiarSeExistir, existe } from '../instalacao/pastas'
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

const pastaLocal = (): string => process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local')

/** Pasta do launcher até a 1.3 (launcher.ini e logs\). */
const pastaLarpLauncher = (): string => join(pastaLocal(), 'larp-launcher')

/** Pasta do launcher desde a 1.4. Na primeira vez ele copia o launcher.ini e os backups da antiga. */
const pastaDilihStable = (): string => join(pastaLocal(), 'dilih-stable', 'launcher')

/** A 1.4 trocou o nome do pacote e do launcher: `dilih-stable.exe` no lugar do `larp-launcher.exe`. */
const LAUNCHER = 'dilih-stable.exe'
const LAUNCHER_ANTIGO = 'larp-launcher.exe'

/** Instalação da 1.3 ou anterior. Atualizada pelo próprio launcher, pode ter os dois: vale o novo. */
const ehAntiga = (pasta: string): boolean =>
  existsSync(join(pasta, LAUNCHER_ANTIGO)) && !existsSync(join(pasta, LAUNCHER))

/** Tag da versão no `bin\BUILD.txt` ("dilih-stable 1.4.2, package..."); null nos testes (RC). */
export function lerVersaoBuild(texto: string): string | null {
  const v = /^dilih-stable (\d+(?:\.\d+)+), /.exec(texto)?.[1]
  return v ? `v${v}` : null
}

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
 * O launcher.ini que vale para esta instalação; null quando o launcher ainda vai criar o dele. A 1.4
 * em diante só traz as configurações e os backups da pasta antiga enquanto não tem launcher.ini: por
 * isso o LauncherVI nunca cria o novo, e muda o antigo, que ela copia. Sem nenhum dos dois, ela acha
 * o jogo pelo game-dir.txt.
 */
async function launcherIni(pasta: string): Promise<string | null> {
  const antigo = join(pastaLarpLauncher(), 'launcher.ini')
  if (ehAntiga(pasta)) return antigo
  const novo = join(pastaDilihStable(), 'launcher.ini')
  if (await existe(novo)) return novo
  return (await existe(antigo)) ? antigo : null
}

/**
 * O launcher pergunta o executável do jogo uma vez e guarda no launcher.ini. O LauncherVI já grava a
 * pasta do jogo escolhida, a não ser que lá já haja um game_scarlett_master.exe que existe (o usuário
 * pode ter escolhido outra cópia dentro do launcher dele).
 */
async function gravarGameExe(pasta: string, pastaJogo: string | null): Promise<void> {
  if (!pastaJogo) return
  const ini = await launcherIni(pasta)
  if (!ini) return
  const texto = (await lerTexto(ini)) ?? ''
  const atual = lerGameExe(texto)
  if (atual && basename(atual).toLowerCase() === EXE_JOGO && (await existe(atual))) return
  await mkdir(dirname(ini), { recursive: true })
  await writeFile(ini, definirGameExe(texto, join(pastaJogo, EXE_JOGO)))
}

/**
 * DropItLikeItsHot: cada versão numa pasta nova ao lado da anterior. O launcher dele oferece trazer
 * saves e shaders da pasta antiga; o LauncherVI já copia os saves (data\) e as teclas para que nada
 * se perca se a pasta antiga sair antes disso. O cache fica a cargo dele.
 */
export const dilih: Adapter = {
  subpastaZip: 'auto',
  migraPastaNova: true,
  // A 1.4 traz estes dois com os padrões; reparar não pode trocar os do usuário.
  preservar: ['data/7952987A/settings.ini', 'bin/bindings.ini'],
  planejarAtualizacao: pastaNovaComCompleto('cada versão do DropItLikeItsHot vai numa pasta nova'),
  install: nada,

  async update(ctx, { pasta, anterior }) {
    if (!anterior) return
    ctx.etapa('Copiando os saves da versão anterior')
    // Sempre por cima: a pasta é nova, e o data\ que a 1.4 traz só tem o settings.ini padrão.
    await copiarSeExistir(join(anterior, 'data'), join(pasta, 'data'))
    for (const f of ['controls.ini', 'game-dir.txt']) {
      if (!(await existe(join(pasta, f)))) await copiarSeExistir(join(anterior, f), join(pasta, f))
    }
    // Da 1.4 em diante: as teclas e o que o launcher baixou (VISE e MFG Unlocker), como o Atualizar
    // dele mantém. O bindings.ini da 1.3 é de outro formato e não vai.
    if (ehAntiga(pasta) || ehAntiga(anterior)) return
    await copiarSeExistir(join(anterior, 'bin', 'bindings.ini'), join(pasta, 'bin', 'bindings.ini'))
    for (const d of ['vise', 'mfg']) {
      if (!(await existe(join(pasta, 'bin', d))))
        await copiarSeExistir(join(anterior, 'bin', d), join(pasta, 'bin', d))
    }
  },

  async configure(ctx, pasta) {
    await gravarGameDir(ctx, pasta)
    await gravarGameExe(pasta, ctx.pastaJogo)
  },

  // O launcher dele escolhe o console e ajusta o shader heap da NVIDIA no primeiro Jogar.
  consoles: [],
  precisaPastaJogo: () => false,
  launch: (pasta) => {
    const exe = ehAntiga(pasta) ? LAUNCHER_ANTIGO : LAUNCHER
    return { arquivo: join(pasta, exe), args: [], cwd: pasta, descricao: exe, codigoDoJogo: false }
  },
  ferramenta: { exe: join('bin', 'larp.exe'), nvProfile: false, zipLogs: true },
  // O launcher dele roda `larp precompile --progress` antes de cada Jogar, com o ambiente que ele
  // monta (inclusive qual larp.exe, pelo processador): o LauncherVI só mostra o estado.
  preparo: {
    exe: join('bin', 'larp.exe'),
    precisaPartida: false,
    abreJanela: false,
    precisaPastaJogo: false
  },
  pastasLogs: (pasta) => [
    join(ehAntiga(pasta) ? pastaLarpLauncher() : pastaDilihStable(), 'logs'),
    join(pasta, 'logs')
  ],
  lerVersao: async (pasta) => {
    const texto = await lerTexto(join(pasta, 'bin', 'BUILD.txt'))
    return texto === null ? null : lerVersaoBuild(texto)
  },
  uninstall: nada,
  mods: modsNaInstalacao,
  // O bin\bindings.ini só tem as teclas do usuário da 1.4 em diante.
  dataPaths: (pasta) => [
    'data',
    'game-dir.txt',
    'options.ini',
    'controls.ini',
    ...(ehAntiga(pasta) ? [] : [join('bin', 'bindings.ini')])
  ],
  settingsJogo: settingsNaInstalacao,
  // O launcher dele (e o launch.ps1, até a 1.3) usa `cache\` na instalação (LARP_CACHE_DIR), não o %LOCALAPPDATA%\larp.
  pastasCache: cacheNaInstalacao
}
