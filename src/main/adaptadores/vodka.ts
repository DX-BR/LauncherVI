import { existsSync, readFileSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, relative, resolve } from 'node:path'
import { COMPONENTES_VODKA, COMPONENTES_VODKA_BASE } from '@shared/instalacoes'
import { existe } from '../instalacao/pastas'
import { lerTexto, porCimaComCompleto } from './comum'
import type { Adapter, ContextoAdaptador, PastaCache } from './tipos'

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
async function baixarRuntimes(ctx: ContextoAdaptador, pasta: string): Promise<void> {
  const script = join(pasta, 'scripts', 'get-runtimes.ps1')
  if (!(await existe(script))) {
    ctx.avisar('Este pacote não traz scripts\\get-runtimes.ps1; os runtimes não foram baixados.')
    return
  }
  const lista = componentesVodka(ctx.componentes)
  ctx.etapa(`Baixando os runtimes (${lista.join(', ')})`)
  try {
    const r = await ctx.executar(script, ['-Destination', pasta, '-Components', lista.join(',')], {
      cwd: pasta,
      rotulo: 'vodka-get-runtimes',
      timeoutMs: 20 * 60_000,
      env: { PATH: pathComUmCurl(process.env['PATH'] ?? '') }
    })
    if (r.codigo !== 0) {
      ctx.avisar(
        `O get-runtimes.ps1 falhou (saída ${r.codigo ?? 'tempo esgotado'}); o vodka-launcher oferece instalar os runtimes ao abrir. Log: ${r.log}`
      )
    }
  } catch (e) {
    ctx.avisar(
      `Não deu para rodar o get-runtimes.ps1: ${e instanceof Error ? e.message : String(e)}`
    )
  }
}

/**
 * O vodka-launcher guarda tudo num arquivo global, %APPDATA%\app.skuza.vodka\launcher-config.json:
 * o vodka.exe que ele roda (`paths.larpExe`), a pasta do jogo e as pastas de saves e cache (que
 * ficam em %APPDATA%\app.skuza.vodka, separadas dos outros forks). Ele ignora o LARP_DATA_DIR.
 */
export const pastaConfigVodka = (): string =>
  join(process.env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'), 'app.skuza.vodka')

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

async function configurarVodka(pastaJogo: string | null, pasta: string): Promise<void> {
  const arquivo = join(pastaConfigVodka(), 'launcher-config.json')
  const cfg = lerConfigVodka(await lerTexto(arquivo))
  if (!cfg) return
  const novo = ajustarConfigVodka(cfg, join(pasta, 'vodka.exe'), pastaJogo, (p) =>
    existsSync(join(p, 'game_scarlett_master.exe'))
  )
  await writeFile(arquivo, `${JSON.stringify(novo, null, 2)}\n`)
}

/** Saves e cache que o vodka-launcher usa; o modo direto usa os mesmos. */
export function pastasDadosVodka(): { dados: string; cache: string } {
  let cfg: ConfigVodka | null = null
  try {
    cfg = lerConfigVodka(readFileSync(join(pastaConfigVodka(), 'launcher-config.json'), 'utf8'))
  } catch {
    // sem o arquivo: os padrões do launcher
  }
  return {
    dados: cfg?.paths?.dataDir || join(pastaConfigVodka(), 'data'),
    cache: cfg?.paths?.cacheDir || join(pastaConfigVodka(), 'cache')
  }
}

/**
 * VODKA: extrai e baixa os runtimes. Atualiza por cima, como o auto-update dele (mantém
 * settings.ini e runtimes). Saves e cache ficam fora da instalação, em %APPDATA%\app.skuza.vodka
 * (ver acima); o modo direto usa as mesmas pastas, por LARP_DATA_DIR e LARP_CACHE_DIR.
 */
export const vodka: Adapter = {
  preservar: ['settings.ini', 'launcher-config.json', 'bindings.ini'],
  planejarAtualizacao: porCimaComCompleto('pacote por cima, como o auto-update do VODKA'),
  install: baixarRuntimes,
  update: (ctx, { pasta }) => baixarRuntimes(ctx, pasta),
  configure: (ctx, pasta) => configurarVodka(ctx.pastaJogo, pasta),

  // O vodka-launcher escolhe o console e ajusta o shader heap da NVIDIA ao jogar.
  consoles: ['series-s', 'series-x'],
  modos: ['launcher', 'direto'],
  precisaPastaJogo: (modo) => modo === 'direto',
  launch(pasta, op) {
    const { dados, cache } = pastasDadosVodka()
    const env = { LARP_DATA_DIR: dados, LARP_CACHE_DIR: cache }
    if (op.modo === 'launcher')
      return {
        arquivo: join(pasta, 'vodka-launcher.exe'),
        args: [],
        cwd: pasta,
        env,
        descricao: 'vodka-launcher.exe',
        codigoDoJogo: false
      }
    if (!op.pastaJogo) throw new Error('Escolha a pasta do jogo antes de usar o modo direto.')
    return {
      arquivo: join(pasta, 'vodka.exe'),
      args: [
        'run',
        join(op.pastaJogo, 'game_scarlett_master.exe'),
        '--execute',
        '--console',
        op.console
      ],
      cwd: pasta,
      env,
      descricao: `vodka.exe run --console ${op.console}`,
      codigoDoJogo: true
    }
  },
  pastasLogs: (pasta) => [join(pastaConfigVodka(), 'logs'), join(pasta, 'logs')],

  /** Se o vodka-launcher apontava para uma pasta removida, limpa o caminho (ele pergunta de novo). */
  async uninstall(_ctx, pastas) {
    const arquivo = join(pastaConfigVodka(), 'launcher-config.json')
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
  // Fora da instalação e usado tanto pelo vodka-launcher quanto pelo modo direto.
  pastasCache: async () => [
    {
      caminho: resolve(pastasDadosVodka().cache),
      rotulo: 'Cache do VODKA',
      externa: true,
      compartilhada: true
    }
  ],
  cacheFicaAoDesinstalar: (cache, pastas) => cacheVodkaFica(cache, pastas)
}

const dentroDeAlguma = (arquivo: string, pastas: string[]): boolean =>
  pastas.some((p) => {
    const r = relative(p, arquivo)
    return r !== '' && !r.startsWith('..') && !isAbsolute(r)
  })

/**
 * O cache do VODKA (global, em %APPDATA%\app.skuza.vodka) fica se o vodka-launcher estiver
 * apontando para um vodka.exe de outra instalação, fora das pastas que vão sair. Na dúvida
 * (launcher-config.json ilegível), fica também.
 */
export async function cacheVodkaFica(cache: PastaCache, pastas: string[]): Promise<string | null> {
  const texto = await lerTexto(join(pastaConfigVodka(), 'launcher-config.json'))
  if (texto === null) return null
  const cfg = lerConfigVodka(texto)
  if (!cfg)
    return `${cache.caminho} ficou: não deu para ler o launcher-config.json do vodka-launcher para saber se outra instalação usa esse cache.`
  const exe = cfg.paths?.larpExe
  if (exe && !dentroDeAlguma(resolve(exe), pastas) && existsSync(exe))
    return `${cache.caminho} ficou: o vodka-launcher está usando outra instalação (${exe}).`
  return null
}
