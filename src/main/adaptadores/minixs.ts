import { homedir } from 'node:os'
import { join } from 'node:path'
import { existe } from '../instalacao/pastas'
import { FIM_PRELOAD_LARP, porCimaComCompleto, threadsPreload } from './comum'
import type { Adapter, ContextoAdaptador } from './tipos'
import { pathComUmCurl } from './vodka'

const EXE = 'MiniXS.exe'

/**
 * Saves, cache e logs do MiniXS fora da instalação e fora das pastas padrão dele
 * (%LOCALAPPDATA%\larp e %LOCALAPPDATA%\victory, usadas também pelo MiniXS-Launcher e por outros
 * forks): decisão do PLANO_MINIXS, como no Bandaid.
 */
export const pastaDadosMinixs = (): string =>
  join(
    process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'),
    'LauncherVI',
    'dados',
    'minixs'
  )

/**
 * Ambiente com que o MiniXS roda (jogo e ferramentas). `LARP_DATA_DIR` tem os saves
 * (`<TitleId>\saves` e `storage`) e `LARP_CACHE_DIR` os shaders e pipelines, em dados\minixs\. O
 * `VICTORY_HOME` é a pasta da instalação: os logs das partidas vão para `logs\` dentro dela, o único
 * lugar além de `<pasta acima>\logs` em que o `zip-logs` dele procura (ele supõe o `bin\larp.exe`).
 */
export function ambienteMinixs(pasta: string): Record<string, string> {
  const dados = pastaDadosMinixs()
  return {
    LARP_DATA_DIR: join(dados, 'data'),
    LARP_CACHE_DIR: join(dados, 'cache'),
    VICTORY_HOME: pasta
  }
}

/**
 * Roda um `get-*` do MiniXS.exe (baixa e confere um SDK; o que já está certo é pulado). Devolve a
 * mensagem de erro, ou null se deu certo.
 */
async function baixarSdk(
  ctx: ContextoAdaptador,
  pasta: string,
  args: string[],
  texto: string
): Promise<string | null> {
  ctx.etapa(texto)
  try {
    const r = await ctx.executar(join(pasta, EXE), args, {
      cwd: pasta,
      rotulo: `minixs-${args[0]}`,
      timeoutMs: 20 * 60_000,
      // Os scripts dele usam o curl.exe do PATH: só o do Windows (veja `pathComUmCurl`).
      env: { ...ambienteMinixs(pasta), PATH: pathComUmCurl(process.env['PATH'] ?? '') }
    })
    if (r.codigo === 0) return null
    return `saída ${r.codigo ?? 'tempo esgotado'}${r.final ? `: ${r.final.trim().split(/\r?\n/).slice(-2).join(' ')}` : ''} (log: ${r.log})`
  } catch (e) {
    return e instanceof Error ? e.message : String(e)
  }
}

/**
 * Depois de instalar ou trocar o exe: o Agility SDK em `D3D12\` (obrigatório) e o DLSS (NVIDIA) ou o
 * FSR (AMD) em `dlss\` / `fsr\`, as pastas ao lado do exe onde o MiniXS procura primeiro.
 */
async function prepararRuntimes(ctx: ContextoAdaptador, pasta: string): Promise<void> {
  const erro = await baixarSdk(
    ctx,
    pasta,
    ['get-d3d12'],
    'Baixando o Agility SDK do DirectX 12 (nuget.org)'
  )
  if (erro || !(await existe(join(pasta, 'D3D12', 'D3D12Core.dll')))) {
    throw new Error(
      `Não deu para baixar o Agility SDK do DirectX 12, sem o qual o MiniXS não abre${erro ? ` (${erro})` : ''}.`
    )
  }
  if (ctx.gpu === 'nvidia') {
    const e = await baixarSdk(
      ctx,
      pasta,
      ['get-dlss', '--dir', join(pasta, 'dlss')],
      'Baixando o DLSS (NVIDIA Streamline)'
    )
    if (e) ctx.avisar(`O DLSS não foi baixado (${e}). O jogo abre, mas sem DLSS.`)
  } else if (ctx.gpu === 'amd') {
    const e = await baixarSdk(
      ctx,
      pasta,
      ['get-fsr', '--dir', join(pasta, 'fsr')],
      'Baixando o FSR (AMD FidelityFX)'
    )
    if (e) ctx.avisar(`O FSR não foi baixado (${e}). O jogo abre, mas sem FSR.`)
  }
}

/**
 * MiniXS: a release é só o `MiniXS.exe` (com os shaders embutidos). Atualizar troca o exe por cima,
 * mantendo `D3D12\`, `dlss\`, `fsr\`, `controls.ini` e `logs\`. Saves e cache ficam em dados\minixs\.
 */
export const minixs: Adapter = {
  preservar: ['controls.ini'],
  planejarAtualizacao: porCimaComCompleto('troca só o MiniXS.exe na mesma pasta'),
  install: prepararRuntimes,
  // Também numa pasta nova (voltar de versão): lá ainda não há D3D12\ nem dlss\ / fsr\.
  update: (ctx, { pasta }) => prepararRuntimes(ctx, pasta),
  configure: async () => undefined,

  consoles: ['series-x', 'series-s'],
  precisaPastaJogo: () => true,
  launch: (pasta, op) => ({
    arquivo: join(pasta, EXE),
    args: [
      'play',
      ...(op.pastaJogo ? [join(op.pastaJogo, 'game_scarlett_master.exe')] : []),
      ...(op.console === 'series-s' ? ['--series-s'] : [])
    ],
    cwd: pasta,
    env: ambienteMinixs(pasta),
    descricao: op.console === 'series-s' ? 'MiniXS.exe play --series-s' : 'MiniXS.exe play',
    codigoDoJogo: true
  }),
  // `nv-profile` já inclui o MiniXS.exe no perfil da NVIDIA, sem precisar de `--exe`.
  ferramenta: { exe: EXE, nvProfile: true, zipLogs: true, ambiente: ambienteMinixs },
  // `play --preload` liga o LARP_PRELOAD=1: abre o jogo parado no menu, monta os pipelines anotados
  // pelas partidas anteriores e sai.
  preparo: {
    exe: EXE,
    precisaPartida: true,
    abreJanela: true,
    precisaPastaJogo: true,
    comando: (pasta, op) => ({
      arquivo: join(pasta, EXE),
      args: [
        'play',
        ...(op.pastaJogo ? [join(op.pastaJogo, 'game_scarlett_master.exe')] : []),
        '--preload',
        ...(op.console === 'series-s' ? ['--series-s'] : [])
      ],
      cwd: pasta,
      env: { ...ambienteMinixs(pasta), ...threadsPreload(op) },
      descricao: 'MiniXS.exe play --preload',
      codigoDoJogo: true
    }),
    fim: FIM_PRELOAD_LARP
  },
  pastasLogs: (pasta) => [join(pasta, 'logs')],

  uninstall: async () => undefined,
  dataPaths: () => ['controls.ini'],
  settingsJogo: async () => join(pastaDadosMinixs(), 'data', '7952987A', 'settings.ini'),
  pastasCache: async () => [
    { caminho: join(pastaDadosMinixs(), 'cache'), rotulo: 'Shaders e pipelines', externa: true }
  ],
  savesExternos: async () => [
    { caminho: join(pastaDadosMinixs(), 'data'), nome: 'minixs-data', doLauncher: true }
  ],
  pastaDados: async () => join(pastaDadosMinixs(), 'data')
}
