import { existsSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join } from 'node:path'
import { caminhoExe, FIM_PRELOAD_LARP, nada, pastaNovaComCompleto } from './comum'
import type { Adapter, ComandoJogo, ConsoleJogo, PastaCache, ProgressoArquivo } from './tipos'

/** O motor: `suspect-classic.exe` da 3.0 em diante, `victory-suspect.exe` nas 2.x. */
const EXES = ['suspect-classic.exe', 'victory-suspect.exe'] as const
export const exeSuspect = (pasta: string): string =>
  EXES.find((nome) => existsSync(join(pasta, nome))) ?? EXES[0]
const JOGO = 'game_scarlett_master.exe'

/** Primeira linha útil de uma nota do launcher deles que guarda um caminho; null se não houver. */
function lerNota(arquivo: string): string | null {
  try {
    return readFileSync(arquivo, 'utf8')
      .replace(/^\uFEFF/, '')
      .trim()
  } catch {
    return null
  }
}

const locais = (): { nova: string; antiga: string } => {
  const local = process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local')
  return { nova: join(local, 'Suspect'), antiga: join(local, 'VIctorySuspect') }
}

/**
 * Pasta de dados do Suspect, a mesma do launcher deles (fora da instalação): `%LOCALAPPDATA%\Suspect`
 * desde a 3.0, `VIctorySuspect` antes. Só o launcher deles renomeia a antiga; aqui vale a regra dele
 * (launcher/src-tauri/src/home/place.rs), senão os saves se dividiriam entre as duas: a antiga
 * continua em uso enquanto tiver dados e a nova não tiver sido assumida por um launcher 3.x
 * (`launcher\home.lock`). `home.txt` aponta a pasta que o usuário escolheu lá; se o disco dela não
 * estiver ligado, nada é criado em outro lugar.
 */
export function pastaVictorySuspect(): string {
  const { nova, antiga } = locais()
  const escolhida = lerNota(join(nova, 'home.txt'))
  if (escolhida && isAbsolute(escolhida)) return escolhida
  if (!existsSync(antiga)) return nova
  if (!existsSync(nova)) return antiga
  const temDados = (dir: string): boolean =>
    ['versions', 'data', 'native'].some((p) => existsSync(join(dir, p)))
  const assumida = existsSync(join(nova, 'launcher', 'home.lock')) && temDados(nova)
  return temDados(antiga) && !assumida ? antiga : nova
}

/** Saves (`7952987A\saves`) e o `suspect.toml` do menu F10. */
const dadosVictorySuspect = (): string => join(pastaVictorySuspect(), 'data')
const logsVictorySuspect = (): string => join(pastaVictorySuspect(), 'logs')
/** Andamento dos shaders: um JSON que o motor regrava inteiro. */
const arquivoProgresso = (): string => join(logsVictorySuspect(), 'first-build.json')

/**
 * Cache dos motores 2.x e 3.x: `suspect-cache-2`, ao lado do `suspect-cache` (dos 1.x). O launcher
 * deles deixa mudar o lugar e anota o `suspect-cache` escolhido no `cache-folder.txt`; a anotação só vale
 * se a pasta tiver esse nome e a de cima existir. Sem a mesma regra aqui, quem usa os dois refaria
 * todos os shaders. Síncrono porque o `launch` também é.
 */
export function pastaCacheVictorySuspect(): string {
  const padrao = join(pastaVictorySuspect(), 'suspect-cache-2')
  const escolhida = lerNota(join(pastaVictorySuspect(), 'cache-folder.txt'))
  if (escolhida === null) return padrao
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
    arquivo: caminhoExe(exeSuspect, pasta),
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
    descricao: exeSuspect(pasta),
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
 * VIctory Suspect (DKSus17/Suspect, GPL-3.0): motor para NVIDIA derivado do larp-more-better. Desde
 * a 3.0 o projeto se chama só Suspect e este motor, Suspect Classic; o outro, Suspect Native, é um
 * programa à parte que não entra aqui. O pacote é só o motor, com raiz plana; o launcher deles é um
 * `.exe` avulso que abre apenas os motores da pasta dele, então o LauncherVI roda o motor direto, com
 * as mesmas pastas que o launcher deles usa (`pastaVictorySuspect`). Tudo do usuário fica fora da
 * instalação: cada versão vai para uma pasta nova sem perder nada.
 */
export const victorysuspect: Adapter = {
  preservar: [],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo (saves e cache ficam na pasta do Suspect em %LOCALAPPDATA%)'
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
    exe: exeSuspect,
    nvProfile: true,
    // O motor pede 2048 MB em qualquer placa; `--heap-only` não mexe no cache de disco do driver.
    shaderHeap: { mb: 2048, args: ['--heap-only', '--elevated'] },
    zipLogs: true,
    logsNaSaida: true,
    ambiente
  },
  // O motor acha os shaders do jogo sozinho e monta tudo atrás da tela de carregamento dele.
  preparo: {
    exe: exeSuspect,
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
        descricao: `${exeSuspect(pasta)} com SUSPECT_PRELOAD=1`
      }
    },
    arquivoDeProgresso: { caminho: arquivoProgresso, ler: lerProgressoSuspect },
    fim: FIM_PRELOAD_LARP
  },
  pastasLogs: () => [logsVictorySuspect()],
  // O exe fica na raiz da instalação, e o motor carrega a `mods` ao lado dele, além da pasta do
  // launcher deles (engine/apps/suspect/src/mods.rs): as 2.x só a antiga, as 3.x as duas. Com o
  // `ViceHook.dll` nela, é ele quem abre os `.asi`.
  mods: {
    pasta: (pasta) => join(pasta, 'mods'),
    extras: () => [join(locais().nova, 'mods'), join(locais().antiga, 'mods')],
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
