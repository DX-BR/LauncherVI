import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { FIM_PRELOAD_LARP, nada, pastaNovaComCompleto } from './comum'
import type { Adapter, ComandoJogo, ConsoleJogo, PastaCache, ProgressoArquivo } from './tipos'

const EXE = 'victory-suspect.exe'
const JOGO = 'game_scarlett_master.exe'

/** `%LOCALAPPDATA%\VIctorySuspect`: a mesma pasta do launcher deles (fora da instalação). */
export const pastaVictorySuspect = (): string =>
  join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'VIctorySuspect')

/** Saves (`7952987A\saves`) e o `suspect.toml` do menu F10. */
const dadosVictorySuspect = (): string => join(pastaVictorySuspect(), 'data')
const logsVictorySuspect = (): string => join(pastaVictorySuspect(), 'logs')
/** Andamento dos shaders: um JSON que o motor regrava inteiro. */
const arquivoProgresso = (): string => join(logsVictorySuspect(), 'first-build.json')

/**
 * Cache dos motores 2.x: `suspect-cache-2`, ao lado do `suspect-cache` (dos 1.x). O launcher deles
 * deixa mudar o lugar e anota o `suspect-cache` escolhido no `cache-folder.txt`; a anotação só vale
 * se a pasta tiver esse nome e a de cima existir. Sem a mesma regra aqui, quem usa os dois refaria
 * todos os shaders. Síncrono porque o `launch` também é.
 */
export function pastaCacheVictorySuspect(): string {
  const padrao = join(pastaVictorySuspect(), 'suspect-cache-2')
  let escolhida: string
  try {
    escolhida = readFileSync(join(pastaVictorySuspect(), 'cache-folder.txt'), 'utf8')
      .replace(/^\uFEFF/, '')
      .trim()
  } catch {
    return padrao
  }
  const vale =
    isAbsolute(escolhida) &&
    basename(escolhida) === 'suspect-cache' &&
    existsSync(dirname(escolhida))
  return vale ? join(dirname(escolhida), 'suspect-cache-2') : padrao
}

/** Pastas sempre definidas: uma `data\` ou `cache\` ao lado do exe mudaria o destino. */
const ambiente = (): Record<string, string> => ({
  SUSPECT_DATA_DIR: dadosVictorySuspect(),
  SUSPECT_CACHE_DIR: pastaCacheVictorySuspect()
})

function rodarMotor(pasta: string, console: ConsoleJogo, pastaJogo: string | null): ComandoJogo {
  if (!pastaJogo) throw new Error('A pasta do jogo não foi escolhida.')
  return {
    arquivo: join(pasta, EXE),
    args: [
      'run',
      join(pastaJogo, JOGO),
      '--execute',
      '--console',
      console,
      '--config',
      join(dadosVictorySuspect(), 'suspect.toml'),
      '--progress-file',
      arquivoProgresso(),
      '--'
    ],
    cwd: pasta,
    env: {
      ...ambiente(),
      // Sem elas, capturas e relatórios ficariam na instalação, que muda a cada versão.
      SUSPECT_SCREENSHOTS: join(pastaVictorySuspect(), 'screenshots'),
      SUSPECT_BUG_REPORTS: join(pastaVictorySuspect(), 'reports')
    },
    descricao: EXE,
    codigoDoJogo: true
  }
}

/**
 * Lê o JSON do `--progress-file`: `{"phase":"prewarm","done":3,"total":9,...,"step":1,"steps":2}`.
 * Null quando não diz nada do andamento (ou veio cortado).
 */
export function lerProgressoSuspect(texto: string): ProgressoArquivo | null {
  let j: Record<string, unknown> | null
  try {
    j = JSON.parse(texto) as Record<string, unknown> | null
  } catch {
    return null
  }
  if (j?.['phase'] === 'preload_done') return { etapa: 'Gravando o cache' }
  const numero = (chave: string): number => {
    const v = j?.[chave]
    return typeof v === 'number' ? v : 0
  }
  const total = numero('total')
  const feitos = numero('done')
  if (total <= 0 || feitos > total) return null
  const etapa = j?.['phase'] === 'prewarm' ? 'Preparando shaders' : 'Lendo o cache'
  const passo = numero('step')
  const passos = numero('steps')
  return { etapa: passo && passos ? `${etapa} (${passo} de ${passos})` : etapa, feitos, total }
}

/**
 * VIctory Suspect (DKSus17/Suspect, GPL-3.0): motor para NVIDIA derivado do larp-more-better. O
 * pacote é só o motor, com raiz plana; o launcher deles é um `.exe` avulso que abre apenas os
 * motores da pasta dele, então o LauncherVI roda o `victory-suspect.exe` direto, com as mesmas
 * pastas que o launcher deles usa. Tudo do usuário fica em `%LOCALAPPDATA%\VIctorySuspect`: cada
 * versão vai para uma pasta nova sem perder nada.
 */
export const victorysuspect: Adapter = {
  preservar: [],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo (saves e cache ficam em %LOCALAPPDATA%\\VIctorySuspect)'
  ),
  install: nada,
  update: nada,
  // A pasta do jogo vai na linha de comando.
  configure: nada,

  consoles: ['series-x', 'series-s'],
  precisaPastaJogo: () => true,
  requisitosSistema: ['vcredist'],
  launch: (pasta, op) => rodarMotor(pasta, op.console, op.pastaJogo),
  ferramenta: {
    exe: EXE,
    nvProfile: true,
    // O motor pede 2048 MB em qualquer placa; `--heap-only` não mexe no cache de disco do driver.
    shaderHeap: { mb: 2048, args: ['--heap-only', '--elevated'] },
    zipLogs: true,
    logsNaSaida: true,
    ambiente
  },
  // O motor acha os shaders do jogo sozinho e monta tudo atrás da tela de carregamento dele.
  preparo: {
    exe: EXE,
    precisaPartida: false,
    abreJanela: true,
    precisaPastaJogo: true,
    comando: (pasta, op) => {
      const c = rodarMotor(pasta, op.console, op.pastaJogo)
      return {
        ...c,
        env: {
          ...c.env,
          SUSPECT_PRELOAD: '1',
          SUSPECT_NO_MODS: '1',
          // A pergunta do shader heap deixaria a preparação parada esperando um clique.
          SUSPECT_SKIP_NV_PROFILE_PROMPT: '1',
          ...(op.threads === 'maximo' && { SUSPECT_PRELOAD_THREADS: 'max' })
        },
        descricao: `${EXE} com SUSPECT_PRELOAD=1`
      }
    },
    arquivoDeProgresso: { caminho: arquivoProgresso, ler: lerProgressoSuspect },
    fim: FIM_PRELOAD_LARP
  },
  pastasLogs: () => [logsVictorySuspect()],
  // O exe fica na raiz da instalação, e o motor carrega a `mods` ao lado dele, além da pasta do
  // launcher deles (engine/apps/suspect/src/mods.rs). Com o `ViceHook.dll` nela, é ele quem abre os `.asi`.
  mods: {
    pasta: (pasta) => join(pasta, 'mods'),
    extras: () => [join(pastaVictorySuspect(), 'mods')],
    variavelSemMods: 'SUSPECT_NO_MODS'
  },

  uninstall: nada,
  dataPaths: () => [],
  // As pastas são também do launcher deles: entram no backup, mas não saem com a instalação.
  savesExternos: async () => [
    { caminho: dadosVictorySuspect(), nome: 'victorysuspect-data', doLauncher: false }
  ],
  pastaDados: async () => dadosVictorySuspect(),
  pastasCache: async (): Promise<PastaCache[]> => [
    {
      caminho: pastaCacheVictorySuspect(),
      rotulo: 'Shaders e pipelines (suspect-cache-2)',
      externa: true,
      compartilhada: true
    }
  ]
}
