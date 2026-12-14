import { join } from 'node:path'
import {
  gravarGameDir,
  logsDaPasta,
  modsNaInstalacao,
  nada,
  porCimaComCompleto,
  settingsNaInstalacao
} from './comum'
import type { Adapter } from './tipos'

/** Configurações do jogo que o pacote traz com os padrões do StivenLVDK. */
const CONFIG_JOGO = ['data/7952987A/settings.ini', 'data/7952987A/menu_style.ini']

/**
 * StivenLVDK: VODKA (NVIDIA) e larp (AMD) num pacote só, com launcher próprio em português
 * (`StivenLVDK Launcher.exe`), que escolhe o núcleo pela placa. Tudo fica na instalação: saves em
 * data\, cache em cache\ (VODKA) e cache-amd\ (larp), logs em logs\. Atualiza por cima com o pacote
 * completo: o zip de update dele só vale vindo da versão anterior (em ordem). O pacote traz o
 * settings.ini e o menu_style.ini padrão, que não podem passar por cima dos do usuário.
 */
export const stivenlvdk: Adapter = {
  // A pasta raiz do zip (StivenLVDK\).
  subpastaZip: 'auto',
  preservar: ['options.ini', 'controls.ini', 'game-dir.txt', ...CONFIG_JOGO],
  planejarAtualizacao: porCimaComCompleto(
    'pacote completo por cima, mantendo saves e configurações'
  ),
  install: nada,
  update: nada,
  configure: gravarGameDir,

  consoles: ['series-s', 'series-x'],
  modos: ['launcher', 'direto'],
  // O launcher pergunta a pasta do jogo; o launch.ps1 precisa do game-dir.txt.
  precisaPastaJogo: (modo) => modo === 'direto',
  launch: (pasta, op) =>
    op.modo === 'launcher'
      ? {
          arquivo: join(pasta, 'StivenLVDK Launcher.exe'),
          args: [],
          cwd: pasta,
          descricao: 'StivenLVDK Launcher.exe',
          codigoDoJogo: false
        }
      : {
          // Como o series-x.cmd / series-s.cmd: MFG Super Motion na NVIDIA; na AMD o script
          // troca sozinho para o núcleo do larp.
          arquivo: join(pasta, 'bin', 'launch.ps1'),
          args: [...(op.console === 'series-s' ? ['-SeriesS'] : []), '-Sm86'],
          cwd: pasta,
          descricao: `${op.console}.cmd`,
          codigoDoJogo: true
        },
  pastasLogs: logsDaPasta,

  uninstall: nada,
  mods: modsNaInstalacao,
  dataPaths: () => ['data', 'game-dir.txt', 'options.ini', 'controls.ini'],
  settingsJogo: settingsNaInstalacao,
  pastasCache: async (pasta) => [
    { caminho: join(pasta, 'cache'), rotulo: 'Shaders e pipelines (NVIDIA)', externa: false },
    { caminho: join(pasta, 'cache-amd'), rotulo: 'Shaders e pipelines (AMD)', externa: false }
  ]
}
