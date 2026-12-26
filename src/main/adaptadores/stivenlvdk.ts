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

/**
 * Uma pasta de cache por núcleo; o `bin\launch.ps1` escolhe pela placa (as duas últimas desde a
 * 4.1). As que não existem não aparecem.
 */
const CACHES = [
  ['cache', 'Shaders e pipelines (NVIDIA)'],
  ['cache-amd', 'Shaders e pipelines (AMD)'],
  ['cache-amd5', 'Shaders e pipelines (RX 5000)'],
  ['cache-gtx16', 'Shaders e pipelines (GTX 16)']
] as const

/** O que o usuário escolhe no launcher deles ou escreve à mão; o pacote não traz nenhum destes. */
const DO_USUARIO = ['bindings.ini', 'desenvolvedor.ini', join('bin', 'launcher.json')]

/** Configurações do jogo que o pacote traz com os padrões do StivenLVDK. */
const CONFIG_JOGO = ['data/7952987A/settings.ini', 'data/7952987A/menu_style.ini']

/**
 * StivenLVDK: um núcleo para cada placa (NVIDIA RTX, GTX 16, AMD e RX 5000) num pacote só, com
 * launcher próprio em português (`StivenLVDK Launcher.exe`), que escolhe o núcleo pela placa. Tudo
 * fica na instalação: saves em data\, um cache por núcleo, logs em logs\. Atualiza por cima com o pacote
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
  dataPaths: () => ['data', 'game-dir.txt', 'options.ini', 'controls.ini', ...DO_USUARIO],
  settingsJogo: settingsNaInstalacao,
  pastasCache: async (pasta) =>
    CACHES.map(([nome, rotulo]) => ({ caminho: join(pasta, nome), rotulo, externa: false }))
}
