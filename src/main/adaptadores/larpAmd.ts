import { join } from 'node:path'
import {
  cacheNaInstalacao,
  gravarGameDir,
  lerTexto,
  logsDaPasta,
  nada,
  porCimaComCompleto,
  settingsNaInstalacao,
  modsNaInstalacao
} from './comum'
import type { Adapter, ComandoJogo } from './tipos'

/** Tag que o `BUILD.txt` do larp-amd diz ter (`... tag amd-4.7.3, commit ...`); null se não houver. */
export function lerTagBuild(texto: string): string | null {
  return /\btag\s+(amd-[\w.-]+?)(?=[,\s]|$)/i.exec(texto)?.[1] ?? null
}

/**
 * O `launcher.cmd` só faz `start "" powershell ... -File bin\launcher2.ps1` e sai na hora. O
 * LauncherVI roda o script direto (o launcher, em WPF, esconde o console e mostra a própria janela),
 * para a sessão durar enquanto o launcher estiver aberto.
 */
function abrirLauncher(pasta: string): ComandoJogo {
  return {
    arquivo: join(pasta, 'bin', 'launcher2.ps1'),
    args: [],
    cwd: pasta,
    descricao: 'launcher.cmd',
    codigoDoJogo: false
  }
}

/**
 * larp-amd: o pacote do larp (layout do LarpCity, sem pasta raiz no zip) feito para AMD Radeon. O
 * script de jogo é o `bin\launch2.ps1` (espera o jogo e sai com o código do larp.exe). Atualiza por
 * cima com o pacote completo, como o `bin\update.ps1` dele, que mantém os mesmos arquivos de
 * `preservar` (data\, cache\ e logs\ não vêm no pacote). O launcher dele também se atualiza sozinho:
 * a versão real fica no `BUILD.txt`.
 */
export const larpAmd: Adapter = {
  preservar: ['options.ini', 'launcher.ini', 'game-dir.txt', 'controls.ini', 'bindings.ini'],
  planejarAtualizacao: porCimaComCompleto(
    'pacote por cima, como o "Check for updates" do larp-amd'
  ),
  install: nada,
  update: nada,
  configure: gravarGameDir,

  consoles: ['series-s', 'series-x'],
  modos: ['launcher', 'direto'],
  // O launcher pergunta a pasta do jogo; o launch2.ps1 precisa do game-dir.txt.
  precisaPastaJogo: (modo) => modo === 'direto',
  launch: (pasta, op) =>
    op.modo === 'launcher'
      ? abrirLauncher(pasta)
      : {
          arquivo: join(pasta, 'bin', 'launch2.ps1'),
          args: op.console === 'series-s' ? ['-SeriesS'] : [],
          cwd: pasta,
          descricao: `${op.console}.cmd`,
          codigoDoJogo: true
        },
  ferramenta: { exe: join('bin', 'larp.exe'), nvProfile: true, zipLogs: true },
  pastasLogs: logsDaPasta,

  uninstall: nada,
  mods: modsNaInstalacao,
  dataPaths: () => [
    'data',
    'game-dir.txt',
    'options.ini',
    'launcher.ini',
    'controls.ini',
    'bindings.ini'
  ],
  settingsJogo: settingsNaInstalacao,
  // O launch2.ps1 usa cache\ na instalação (a não ser que o launcher.ini dê um cache_dir).
  pastasCache: cacheNaInstalacao,

  async lerVersao(pasta) {
    const texto = await lerTexto(join(pasta, 'BUILD.txt'))
    return texto ? lerTagBuild(texto) : null
  }
}
