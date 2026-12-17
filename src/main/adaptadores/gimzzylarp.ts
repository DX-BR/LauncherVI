import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { existe } from '../instalacao/pastas'
import { gravarGameDir, lerTexto, nada, pastaNovaComCompleto } from './comum'
import type { Adapter, ComandoJogo, ConsoleJogo, PastaCache } from './tipos'

/** `%APPDATA%\GimzzyLarp`: saves, settings e logs (sobrevivem a trocar de pasta e de versão). */
export const pastaGimzzy = (): string => join(process.env['APPDATA'] ?? '', 'GimzzyLarp')

/** Pasta onde o jogo guarda o cache de shaders: `default` = `cache\` na instalação. */
const arquivoCache = (): string => join(pastaGimzzy(), 'cache-dir.txt')

/** Primeira linha do `GimzzyLarp\CHANGES.txt` (`GIMZZY larp V5-1 (2026-12-17)`) → `V5-1`. */
export function lerVersaoChanges(texto: string): string | null {
  return /^\s*GIMZZY larp (\S+) \(/i.exec(texto.replace(/^\uFEFF/, ''))?.[1] ?? null
}

/**
 * Sem o `cache-dir.txt`, o `bin\launch.ps1` pergunta no console onde guardar o cache de shaders, e
 * uma partida sem janela ficaria parada. Se o usuário ainda não escolheu (no `GimzzyLarp.exe`:
 * Fixes > shader cache folder), vale o padrão do jogo: `cache\` na instalação.
 */
async function garantirPastaCache(): Promise<void> {
  const arquivo = arquivoCache()
  if (await existe(arquivo)) return
  await mkdir(dirname(arquivo), { recursive: true })
  await writeFile(arquivo, 'default\n')
}

function jogarDireto(pasta: string, console: ConsoleJogo): ComandoJogo {
  return {
    arquivo: join(pasta, 'bin', 'launch.ps1'),
    args: console === 'series-s' ? ['-SeriesS'] : [],
    cwd: pasta,
    descricao: `${console}`,
    codigoDoJogo: true
  }
}

/**
 * GimzzyLarp: build do larp para NVIDIA (só no git.gtahub.st). O `GimzzyLarp.exe` é o launcher; o
 * `bin\launch.ps1` joga direto. `game-dir.txt` e `options.ini` ficam na instalação; saves, settings e
 * logs em `%APPDATA%\GimzzyLarp` e o cache de shaders onde o usuário escolheu (`cache-dir.txt`).
 * Cada versão vem numa pasta nova (o README manda): o instalador leva `game-dir.txt` e `options.ini`.
 */
export const gimzzylarp: Adapter = {
  subpastaZip: 'auto',
  preservar: ['options.ini', 'game-dir.txt'],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo (os saves ficam em %APPDATA%\\GimzzyLarp)'
  ),
  install: () => garantirPastaCache(),
  update: () => garantirPastaCache(),
  async configure(ctx, pasta) {
    await gravarGameDir(ctx, pasta)
    await garantirPastaCache()
  },

  consoles: ['series-s', 'series-x'],
  modos: ['launcher', 'direto'],
  // O GimzzyLarp.exe acha o jogo sozinho; o launch.ps1 precisa do game-dir.txt.
  precisaPastaJogo: (modo) => modo === 'direto',
  launch: (pasta, op) =>
    op.modo === 'launcher'
      ? {
          arquivo: join(pasta, 'GimzzyLarp.exe'),
          args: [],
          cwd: pasta,
          descricao: 'GimzzyLarp.exe',
          codigoDoJogo: false
        }
      : jogarDireto(pasta, op.console),
  pastasLogs: () => [join(pastaGimzzy(), 'logs')],

  uninstall: nada,
  lerVersao: async (pasta) => {
    const texto = await lerTexto(join(pasta, 'CHANGES.txt'))
    return texto === null ? null : lerVersaoChanges(texto)
  },
  dataPaths: () => ['game-dir.txt', 'options.ini', join('bin', 'extra-env.txt')],
  // Os saves não estão na instalação: entram no backup, mas a pasta não é do LauncherVI.
  savesExternos: async () => [
    { caminho: join(pastaGimzzy(), 'data'), nome: 'gimzzylarp-data', doLauncher: false }
  ],
  pastaDados: async () => join(pastaGimzzy(), 'data'),
  settingsJogo: async () => join(pastaGimzzy(), 'data', '7952987A', 'settings.ini'),
  pastasCache: async (pasta): Promise<PastaCache[]> => {
    const escolhida = ((await lerTexto(arquivoCache())) ?? '').split(/\r?\n/)[0]?.trim() ?? ''
    if (escolhida && escolhida.toLowerCase() !== 'default') {
      return [
        {
          caminho: escolhida,
          rotulo: 'Shaders e pipelines (pasta escolhida no jogo)',
          externa: true,
          compartilhada: true
        }
      ]
    }
    return [{ caminho: join(pasta, 'cache'), rotulo: 'Shaders e pipelines', externa: false }]
  }
}
