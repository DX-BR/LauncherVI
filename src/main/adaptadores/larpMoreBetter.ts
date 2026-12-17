import { join } from 'node:path'
import {
  FIM_PRELOAD_LARP,
  gravarGameDir,
  lerTexto,
  logsDaPasta,
  modsNaInstalacao,
  nada,
  pastaNovaComCompleto,
  settingsNaInstalacao,
  threadsPreload
} from './comum'
import type { Adapter, ComandoJogo, ConsoleJogo } from './tipos'

/** Perfis do `bin\launch.ps1` que o `series-x.cmd` e o `series-s.cmd` escolhem. */
const PERFIL: Record<ConsoleJogo, string> = { 'series-x': 'XSX', 'series-s': 'Series S' }

/** Versão do `bin\version.json` (`{"version": "v0.6.3"}`); null se não der para ler. */
export function lerVersaoJson(texto: string): string | null {
  try {
    const v = (JSON.parse(texto) as { version?: unknown }).version
    return typeof v === 'string' && v.trim() ? v.trim() : null
  } catch {
    return null
  }
}

function jogarDireto(pasta: string, console: ConsoleJogo): ComandoJogo {
  return {
    arquivo: join(pasta, 'bin', 'launch.ps1'),
    args: ['-Profile', PERFIL[console]],
    cwd: pasta,
    descricao: `${console}.cmd`,
    codigoDoJogo: true
  }
}

/**
 * larp-more-better: o pacote do larp (layout do LarpCity, pasta raiz `larp-more-better-vX-universal\`
 * no zip) com Desktop Launcher próprio (`larp-launcher.exe`). Pacote único, sem UPDATE.zip: o README
 * manda extrair numa pasta nova e copiar `data\`, `game-dir.txt`, `options.ini`, `bindings.ini` e
 * `env.ini`, o que o instalador faz com os `dataPaths`. Não leva o cache: o do v0.6 fica em
 * `%LOCALAPPDATA%\larp-epoch3-frontier\cache-v06`, compartilhado entre as versões.
 */
export const larpMoreBetter: Adapter = {
  subpastaZip: 'auto',
  preservar: ['options.ini', 'bindings.ini', 'env.ini', 'game-dir.txt'],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo (o README manda extrair numa pasta limpa)'
  ),
  install: nada,
  update: nada,
  configure: gravarGameDir,

  consoles: ['series-s', 'series-x'],
  modos: ['launcher', 'direto'],
  // O Desktop Launcher pergunta a pasta do jogo; o launch.ps1 precisa do game-dir.txt.
  precisaPastaJogo: (modo) => modo === 'direto',
  launch: (pasta, op) =>
    op.modo === 'launcher'
      ? {
          arquivo: join(pasta, 'larp-launcher.exe'),
          args: [],
          cwd: pasta,
          descricao: 'larp-launcher.exe',
          codigoDoJogo: false
        }
      : jogarDireto(pasta, op.console),
  ferramenta: { exe: join('bin', 'larp.exe'), nvProfile: true, zipLogs: true },
  preparo: {
    exe: join('bin', 'larp.exe'),
    precisaPartida: true,
    abreJanela: true,
    precisaPastaJogo: true,
    comando: (pasta, op) => ({
      ...jogarDireto(pasta, op.console),
      descricao: 'launch.ps1 com LARP_PRELOAD=1',
      injetar: { LARP_PRELOAD: '1', ...threadsPreload(op) }
    }),
    fim: FIM_PRELOAD_LARP
  },
  pastasLogs: logsDaPasta,

  uninstall: nada,
  mods: modsNaInstalacao,
  lerVersao: async (pasta) => {
    const texto = await lerTexto(join(pasta, 'bin', 'version.json'))
    return texto === null ? null : lerVersaoJson(texto)
  },
  dataPaths: () => ['data', 'game-dir.txt', 'options.ini', 'bindings.ini', 'env.ini'],
  settingsJogo: settingsNaInstalacao,
  // O launch.ps1 usa o cache compartilhado em %LOCALAPPDATA% (ou `cache-v06\` na instalação, se não
  // puder gravar lá), e respeita um LARP_CACHE_DIR definido antes.
  pastasCache: async (pasta) => {
    const local = process.env['LOCALAPPDATA']
    return [
      ...(local
        ? [
            {
              caminho: join(local, 'larp-epoch3-frontier', 'cache-v06'),
              rotulo: 'Shaders e pipelines (compartilhado entre versões)',
              externa: true,
              compartilhada: true
            }
          ]
        : []),
      { caminho: join(pasta, 'cache-v06'), rotulo: 'Shaders e pipelines', externa: false }
    ]
  }
}
