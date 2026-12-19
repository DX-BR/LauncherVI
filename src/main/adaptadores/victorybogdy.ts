import { homedir } from 'node:os'
import { join } from 'node:path'
import { existe } from '../instalacao/pastas'
import { lerTexto, nada, pastaNovaComCompleto } from './comum'
import type { Adapter, ComandoJogo, ConsoleJogo, PastaCache } from './tipos'
import { readdir, stat, writeFile } from 'node:fs/promises'

/** `%LOCALAPPDATA%\VIctoryBogdy`: saves, cache de shaders e logs (fora da instalação). */
export const pastaVictoryBogdy = (): string =>
  join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'VIctoryBogdy')

/** Saves e `settings.ini` do menu F10 (`7952987A\...`): a pasta de dados do jogo. */
export const dadosVictoryBogdy = (): string => join(pastaVictoryBogdy(), 'data')

/** Logs de cada partida e da preparação (o README do pacote aponta para cá). */
export const logsVictoryBogdy = (): string => join(pastaVictoryBogdy(), 'amd-preload-v1', 'logs')

/** `launcher-cache-dir.txt`: a pasta de cache que o launcher deles escolheu (opcional). */
const arquivoCacheEscolhido = (): string => join(pastaVictoryBogdy(), 'launcher-cache-dir.txt')

/**
 * Cache de shaders e pipelines: `bogdy-cache` ao lado dos saves, ou a pasta que o launcher deles
 * anotou. Os scripts só aceitam a anotação se a pasta se chamar `bogdy-cache` e a pasta de cima
 * existir; do contrário usam a de sempre, e aqui vale a mesma regra.
 */
export async function pastaCacheVictoryBogdy(): Promise<string> {
  const padrao = join(pastaVictoryBogdy(), 'bogdy-cache')
  const escolhida = ((await lerTexto(arquivoCacheEscolhido())) ?? '').trim()
  if (!escolhida) return padrao
  const partes = escolhida.split(/[\\/]+/).filter(Boolean)
  const pai = escolhida.replace(/[\\/]+[^\\/]*[\\/]*$/, '')
  return partes.at(-1) === 'bogdy-cache' && pai && (await existe(pai)) ? escolhida : padrao
}

/**
 * O `PREPARE_AMD.ps1` manda a saída do motor (as linhas `PROGRESS n/total`) para
 * `<data>-prepare.log.stdout.log` na pasta de logs e só imprime a última linha no fim: o arquivo mais
 * novo desde o início da preparação é de onde o LauncherVI lê o progresso.
 */
export async function saidaDaPreparacao(desde: Date): Promise<string | null> {
  const pasta = logsVictoryBogdy()
  const nomes = (await readdir(pasta).catch(() => [])).filter((n) =>
    n.endsWith('-prepare.log.stdout.log')
  )
  let melhor: { caminho: string; em: number } | null = null
  for (const n of nomes) {
    const caminho = join(pasta, n)
    const em = (await stat(caminho).catch(() => null))?.mtimeMs
    // Folga de 2 s: o relógio do arquivo pode arredondar para baixo.
    if (em === undefined || em < desde.getTime() - 2000) continue
    if (!melhor || em > melhor.em) melhor = { caminho, em }
  }
  return melhor?.caminho ?? null
}

/** `-File` do pwsh sem perfil e sem a política de execução (como o `START_PACKAGE.cmd` do pacote). */
function comandoPwsh(
  pwsh: string | undefined,
  pasta: string,
  script: string,
  args: string[],
  descricao: string
): ComandoJogo {
  return {
    arquivo: pwsh ?? 'pwsh.exe',
    args: [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      join(pasta, 'scripts', script),
      ...args
    ],
    cwd: pasta,
    descricao,
    codigoDoJogo: true
  }
}

function pastaDoJogo(pastaJogo: string | null): string {
  if (!pastaJogo) throw new Error('A pasta do jogo não foi escolhida.')
  return pastaJogo
}

/**
 * `game-folder.txt` ao lado do `victory-amd.exe`: uma linha, sem BOM e sem quebra no fim, como o
 * `START_PACKAGE.cmd` grava. O `PLAY_AMD.ps1` recebe a pasta por `-GameDirectory`; o arquivo vale
 * para quem abrir o `JUGAR.cmd`/`PLAY.cmd` à mão na pasta da instalação.
 */
async function gravarPastaDoJogo(pastaJogo: string | null, pasta: string): Promise<void> {
  if (!pastaJogo) return
  await writeFile(join(pasta, 'game-folder.txt'), pastaJogo)
}

/**
 * VIctory Bogdy (git.victorybogdy.com, GPL-3.0): motor próprio para AMD Radeon (NVIDIA e Intel são
 * experimentais). O pacote tem raiz plana (`victory-amd.exe`, `scripts\`, `D3D12\`, `fsr\`, `xess\`,
 * `mods\`) e não traz launcher: o jogo abre por `pwsh -File scripts\PLAY_AMD.ps1` (PowerShell 7 e
 * Visual C++ x64 são requisitos) e os shaders se preparam com `scripts\PREPARE_AMD.ps1`.
 * Saves, cache e logs ficam em `%LOCALAPPDATA%\VIctoryBogdy`, fora da instalação: cada versão vai
 * para uma pasta nova sem perder nada.
 */
export const victorybogdy: Adapter = {
  preservar: ['game-folder.txt'],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo (saves e cache ficam em %LOCALAPPDATA%\\VIctoryBogdy)'
  ),
  install: nada,
  update: nada,
  configure: (ctx, pasta) => gravarPastaDoJogo(ctx.pastaJogo, pasta),

  consoles: ['series-x', 'series-s'] satisfies ConsoleJogo[],
  // O script precisa da pasta do jogo (`-GameDirectory`): sem ela ele pergunta no console.
  precisaPastaJogo: () => true,
  requisitosSistema: ['pwsh', 'vcredist'],
  launch: (pasta, op) =>
    comandoPwsh(
      op.pwsh,
      pasta,
      'PLAY_AMD.ps1',
      ['-GameDirectory', pastaDoJogo(op.pastaJogo), '-Console', op.console],
      'PLAY_AMD.ps1'
    ),
  // O motor varre os shaders do jogo sozinho (não precisa de partida antes) e a preparação não abre
  // janela. O cache é o `bogdy-cache` (a lista de pipelines fica em `pipelines\`).
  preparo: {
    exe: 'victory-amd.exe',
    precisaPartida: false,
    abreJanela: false,
    precisaPastaJogo: true,
    arquivoDeSaida: saidaDaPreparacao,
    comando: (pasta, op) =>
      comandoPwsh(
        op.pwsh,
        pasta,
        'PREPARE_AMD.ps1',
        ['-GameDirectory', pastaDoJogo(op.pastaJogo)],
        'PREPARE_AMD.ps1'
      )
  },
  pastasLogs: () => [logsVictoryBogdy()],

  uninstall: nada,
  dataPaths: () => ['game-folder.txt'],
  // Os saves não estão na instalação: entram no backup, mas a pasta é do jogo (e do launcher deles).
  savesExternos: async () => [
    { caminho: dadosVictoryBogdy(), nome: 'victorybogdy-data', doLauncher: false }
  ],
  pastaDados: async () => dadosVictoryBogdy(),
  pastasCache: async (): Promise<PastaCache[]> => [
    {
      caminho: await pastaCacheVictoryBogdy(),
      rotulo: 'Shaders e pipelines (bogdy-cache)',
      externa: true,
      compartilhada: true
    }
  ]
}
