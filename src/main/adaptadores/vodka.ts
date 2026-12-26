import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { COMPONENTES_VODKA, COMPONENTES_VODKA_BASE } from '@shared/instalacoes'
import { existe } from '../instalacao/pastas'
import { lerTexto, porCimaComCompleto } from './comum'
import type { Adapter, ContextoAdaptador, PastaCache, PreparoShaders } from './tipos'

/** Lista final de componentes: D3D12 e SDL3 sempre, mais os extras válidos escolhidos. */
export function componentesVodka(extras: readonly string[] = []): string[] {
  const validos = extras.filter((c): c is (typeof COMPONENTES_VODKA)[number] =>
    (COMPONENTES_VODKA as readonly string[]).includes(c)
  )
  return [...new Set([...COMPONENTES_VODKA_BASE, ...validos])]
}

/**
 * O get-runtimes.ps1 quebra quando há mais de um curl.exe no PATH (ex.: Git\mingw64\bin), porque
 * o `Get-Command curl.exe` dele devolve uma lista. Tira do PATH as pastas com outro curl.exe,
 * mantendo o do Windows (System32).
 */
export function pathComUmCurl(
  path: string,
  temCurl: (pasta: string) => boolean = (p) => existsSync(join(p, 'curl.exe'))
): string {
  const pastas = path.split(';').filter(Boolean)
  const doWindows = (p: string): boolean => /\\system32\\?$/i.test(p)
  if (!pastas.some((p) => doWindows(p) && temCurl(p))) return path
  return pastas.filter((p) => doWindows(p) || !temCurl(p)).join(';')
}

/** Roda `scripts\get-runtimes.ps1` (baixa e confere os runtimes; o que já está certo é pulado). */
async function baixarRuntimes(
  ctx: ContextoAdaptador,
  pasta: string,
  lista: string[],
  rotulo: string
): Promise<void> {
  const script = join(pasta, 'scripts', 'get-runtimes.ps1')
  if (!(await existe(script))) {
    ctx.avisar('Este pacote não traz scripts\\get-runtimes.ps1; os runtimes não foram baixados.')
    return
  }
  ctx.etapa(`Baixando os runtimes (${lista.join(', ')})`)
  try {
    const r = await ctx.executar(script, ['-Destination', pasta, '-Components', lista.join(',')], {
      cwd: pasta,
      rotulo: `${rotulo}-get-runtimes`,
      timeoutMs: 20 * 60_000,
      env: { PATH: pathComUmCurl(process.env['PATH'] ?? '') }
    })
    if (r.codigo !== 0) {
      ctx.avisar(
        `O get-runtimes.ps1 falhou (saída ${r.codigo ?? 'tempo esgotado'}); o launcher do projeto oferece instalar os runtimes ao abrir. Log: ${r.log}`
      )
    }
  } catch (e) {
    ctx.avisar(
      `Não deu para rodar o get-runtimes.ps1: ${e instanceof Error ? e.message : String(e)}`
    )
  }
}

/** Pasta de configuração do vodka-launcher de um fork (em %APPDATA%). */
const pastaAppData = (nome: string): string =>
  join(process.env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'), nome)

/**
 * O vodka-launcher guarda tudo num arquivo global, %APPDATA%\app.skuza.vodka\launcher-config.json:
 * o vodka.exe que ele roda (`paths.larpExe`), a pasta do jogo e as pastas de saves e cache (que
 * ficam em %APPDATA%\app.skuza.vodka, separadas dos outros forks). Ele ignora o LARP_DATA_DIR.
 */
export const pastaConfigVodka = (): string => pastaAppData('app.skuza.vodka')

/** Pasta do vodka-rdna (saiu do catálogo em 22/12/2026): só para importar os saves de quem o usava. */
export const pastaConfigVodkaRdna = (): string => pastaAppData('app.vglalala.vodka-rdna')

/** O vodka-launcher do Tequila (fork do VODKA) também tem pasta própria. */
export const pastaConfigTequila = (): string => pastaAppData('app.tequila.launcher')

interface ConfigVodka {
  paths?: { gameDir?: string; larpExe?: string; dataDir?: string; cacheDir?: string }
  [k: string]: unknown
}

function lerConfigVodka(texto: string | null): ConfigVodka | null {
  if (!texto) return null
  try {
    const j: unknown = JSON.parse(texto)
    return typeof j === 'object' && j !== null && !Array.isArray(j) ? (j as ConfigVodka) : null
  } catch {
    return null
  }
}

/**
 * Aponta o vodka-launcher para o vodka.exe desta instalação (decisão do usuário: o LauncherVI é
 * quem instala e atualiza) e preenche a pasta do jogo quando a de lá não serve. Mantém o resto.
 * Sem o arquivo (o launcher nunca abriu), não cria nada: ele acha o vodka.exe ao lado dele.
 */
export function ajustarConfigVodka(
  cfg: ConfigVodka,
  vodkaExe: string,
  pastaJogo: string | null,
  jogoValido: (pasta: string) => boolean
): ConfigVodka {
  const paths = { ...cfg.paths, larpExe: vodkaExe }
  if (pastaJogo && !(paths.gameDir && jogoValido(paths.gameDir))) paths.gameDir = pastaJogo
  return { ...cfg, paths }
}

async function configurarVodka(
  pastaConfig: string,
  pastaJogo: string | null,
  pasta: string,
  exe: string
): Promise<void> {
  const arquivo = join(pastaConfig, 'launcher-config.json')
  const cfg = lerConfigVodka(await lerTexto(arquivo))
  if (!cfg) return
  const novo = ajustarConfigVodka(cfg, join(pasta, exe), pastaJogo, (p) =>
    existsSync(join(p, 'game_scarlett_master.exe'))
  )
  await writeFile(arquivo, `${JSON.stringify(novo, null, 2)}\n`)
}

/** Saves e cache que o vodka-launcher usa; o modo direto usa os mesmos. */
export function pastasDadosVodka(pastaConfig: string = pastaConfigVodka()): {
  dados: string
  cache: string
} {
  let cfg: ConfigVodka | null = null
  try {
    cfg = lerConfigVodka(readFileSync(join(pastaConfig, 'launcher-config.json'), 'utf8'))
  } catch {
    // sem o arquivo: os padrões do launcher
  }
  return {
    dados: cfg?.paths?.dataDir || join(pastaConfig, 'data'),
    cache: cfg?.paths?.cacheDir || join(pastaConfig, 'cache')
  }
}

/** O que muda entre o VODKA e os forks dele que usam o mesmo vodka-launcher. */
interface OpcoesVodka {
  /** Nome que aparece nas mensagens e no rótulo do cache (ex.: "VODKA"). */
  nome: string
  /** Prefixo dos logs dos scripts (ex.: "vodka"). */
  rotulo: string
  /** Núcleo e launcher na raiz do pacote (padrão: vodka.exe e vodka-launcher.exe). */
  exe?: string
  launcherExe?: string
  /** Pasta do launcher-config.json, dos saves e do cache. */
  pastaConfig(): string
  /** Componentes do get-runtimes.ps1, a partir dos extras escolhidos. */
  componentes(extras: readonly string[] | undefined): string[]
  /** Variáveis a mais do modo direto (ex.: LARP_FSR_PATH). */
  ambienteDireto?(pasta: string): Record<string, string>
  /** O launcher desliga um mod movendo-o para `mods_off` (Tequila); sem isso, põe `.disabled` no nome. */
  modsOff?: boolean
  /** Mostra o estado dos shaders (o launcher dele prepara). */
  prepareShaders?: boolean
}

/**
 * Adaptador de um projeto com o layout do VODKA: extrai e baixa os runtimes. Atualiza por cima,
 * como o auto-update dele (mantém settings.ini e runtimes). Saves e cache ficam fora da
 * instalação, na pasta do vodka-launcher (ver acima); o modo direto usa as mesmas pastas, por
 * LARP_DATA_DIR e LARP_CACHE_DIR.
 */
function criarVodka(o: OpcoesVodka): Adapter {
  const exe = o.exe ?? 'vodka.exe'
  const launcherExe = o.launcherExe ?? 'vodka-launcher.exe'
  const runtimes = (ctx: ContextoAdaptador, pasta: string): Promise<void> =>
    baixarRuntimes(ctx, pasta, o.componentes(ctx.componentes), o.rotulo)
  return {
    preservar: ['settings.ini', 'launcher-config.json', 'bindings.ini'],
    planejarAtualizacao: porCimaComCompleto(`pacote por cima, como o auto-update do ${o.nome}`),
    install: runtimes,
    update: (ctx, { pasta }) => runtimes(ctx, pasta),
    configure: (ctx, pasta) => configurarVodka(o.pastaConfig(), ctx.pastaJogo, pasta, exe),

    // O vodka-launcher escolhe o console e ajusta o shader heap da NVIDIA ao jogar.
    consoles: ['series-s', 'series-x'],
    modos: ['launcher', 'direto'],
    precisaPastaJogo: (modo) => modo === 'direto',
    launch(pasta, op) {
      const { dados, cache } = pastasDadosVodka(o.pastaConfig())
      const env = { LARP_DATA_DIR: dados, LARP_CACHE_DIR: cache }
      if (op.modo === 'launcher')
        return {
          arquivo: join(pasta, launcherExe),
          args: [],
          cwd: pasta,
          env,
          descricao: launcherExe,
          codigoDoJogo: false
        }
      if (!op.pastaJogo) throw new Error('Escolha a pasta do jogo antes de usar o modo direto.')
      return {
        arquivo: join(pasta, exe),
        args: [
          'run',
          join(op.pastaJogo, 'game_scarlett_master.exe'),
          '--execute',
          '--console',
          op.console
        ],
        cwd: pasta,
        env: { ...env, ...o.ambienteDireto?.(pasta) },
        descricao: `${exe} run --console ${op.console}`,
        codigoDoJogo: true
      }
    },
    pastasLogs: (pasta) => [join(o.pastaConfig(), 'logs'), join(pasta, 'logs')],
    ...(o.prepareShaders && { preparo: preparoVodka(exe) }),

    /** Se o vodka-launcher apontava para uma pasta removida, limpa o caminho (ele pergunta de novo). */
    async uninstall(_ctx, pastas) {
      const arquivo = join(o.pastaConfig(), 'launcher-config.json')
      const cfg = lerConfigVodka(await lerTexto(arquivo))
      const exe = cfg?.paths?.larpExe
      if (!cfg || !exe) return
      if (!dentroDeAlguma(exe, pastas)) return
      await writeFile(
        arquivo,
        `${JSON.stringify({ ...cfg, paths: { ...cfg.paths, larpExe: '' } }, null, 2)}\n`
      )
    },
    dataPaths: () => ['data', 'settings.ini', 'launcher-config.json', 'bindings.ini'],
    // O núcleo carrega a `mods` ao lado dele. O LauncherVI desliga um mod do mesmo jeito que o
    // launcher do projeto, para os dois concordarem.
    mods: {
      pasta: (pasta) => join(pasta, 'mods'),
      [o.modsOff ? 'desligados' : 'desligadosComSufixo']: (pasta: string) => join(pasta, 'mods_off')
    },
    // Fora da instalação e usado tanto pelo vodka-launcher quanto pelo modo direto.
    pastasCache: async () => [
      {
        caminho: resolve(pastasDadosVodka(o.pastaConfig()).cache),
        rotulo: `Cache do ${o.nome}`,
        externa: true,
        compartilhada: true
      }
    ],
    cacheFicaAoDesinstalar: (cache, pastas) => cacheVodkaFica(cache, pastas, o.pastaConfig()),
    // Saves na pasta do vodka-launcher (a mesma no modo direto): entram no backup, mas a pasta
    // não é do LauncherVI e não sai ao desinstalar.
    savesExternos: async () => [
      {
        caminho: resolve(pastasDadosVodka(o.pastaConfig()).dados),
        nome: `${o.rotulo}-data`,
        doLauncher: false
      }
    ],
    pastaDados: async () => resolve(pastasDadosVodka(o.pastaConfig()).dados)
  }
}

/**
 * O vodka-launcher já oferece preparar os shaders (`vodka.exe prepare-shaders <pasta> --pipelines`,
 * com `PROGRESS n/m` na saída): o LauncherVI só mostra o estado do cache dele (decidido em 14/12/2026).
 */
function preparoVodka(exe: string): PreparoShaders {
  return { exe, precisaPartida: false, abreJanela: false, precisaPastaJogo: false }
}

/** VODKA: só NVIDIA RTX; os componentes extras (DLSS, Streamline, MFG...) são escolhidos na tela. */
export const vodka: Adapter = criarVodka({
  nome: 'VODKA',
  rotulo: 'vodka',
  pastaConfig: pastaConfigVodka,
  componentes: (extras) => componentesVodka(extras),
  prepareShaders: true
})

/**
 * Vodka Continued (entrou em 25/12/2026, com o VODKA original fora do ar): mesmo layout, com outros
 * nomes de executável. O launcher dele manteve o identificador do vodka-launcher, então os dois
 * dividem saves, cache e launcher-config.json; o `configure`, que roda antes de cada partida,
 * aponta o launcher para o núcleo do projeto que vai abrir.
 */
export const vodkaContinued: Adapter = criarVodka({
  nome: 'Vodka Continued',
  rotulo: 'vodka-continued',
  exe: 'vodka-continued.exe',
  launcherExe: 'vodka-continued-launcher.exe',
  pastaConfig: pastaConfigVodka,
  componentes: (extras) => componentesVodka(extras),
  prepareShaders: true
})

/**
 * Tequila: fork do VODKA só para NVIDIA RTX (desde a v0.7; antes também AMD e Intel Arc), com os
 * shaders de substituição dentro do pacote. O launcher dele guarda tudo em %APPDATA%\app.tequila.launcher.
 * Além do D3D12 e do SDL3, baixa o FSR (opção do menu F10); o resto (DLSS, XeSS...) é escolhido na aba
 * Runtimes do próprio launcher.
 */
export const tequila: Adapter = criarVodka({
  nome: 'Tequila',
  rotulo: 'tequila',
  exe: 'tequila.exe',
  launcherExe: 'tequila-launcher.exe',
  pastaConfig: pastaConfigTequila,
  componentes: () => [...COMPONENTES_VODKA_BASE, 'FSR'],
  ambienteDireto: (pasta) => ({ LARP_FSR_PATH: join(pasta, 'fsr') }),
  modsOff: true,
  prepareShaders: true
})

const dentroDeAlguma = (arquivo: string, pastas: string[]): boolean =>
  pastas.some((p) => {
    const r = relative(p, arquivo)
    return r !== '' && !r.startsWith('..') && !isAbsolute(r)
  })

/**
 * O cache do VODKA (global, em %APPDATA%\app.skuza.vodka, ou na pasta do fork) fica se o
 * vodka-launcher estiver apontando para um vodka.exe de outra instalação, fora das pastas que vão
 * sair. Na dúvida (launcher-config.json ilegível), fica também.
 */
export async function cacheVodkaFica(
  cache: PastaCache,
  pastas: string[],
  pastaConfig: string = pastaConfigVodka()
): Promise<string | null> {
  const texto = await lerTexto(join(pastaConfig, 'launcher-config.json'))
  if (texto === null) return null
  const cfg = lerConfigVodka(texto)
  if (!cfg)
    return `${cache.caminho} ficou: não deu para ler o launcher-config.json do vodka-launcher para saber se outra instalação usa esse cache.`
  const exe = cfg.paths?.larpExe
  if (exe && !dentroDeAlguma(resolve(exe), pastas) && existsSync(exe))
    return `${cache.caminho} ficou: o vodka-launcher está usando outra instalação (${exe}).`
  return null
}
