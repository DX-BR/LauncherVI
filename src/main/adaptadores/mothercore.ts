import { join } from 'node:path'
import { cacheNaInstalacao, logsDaPasta, nada, porCimaComCompleto } from './comum'
import type { Adapter } from './tipos'

/**
 * Mothercore: camada de compatibilidade nativa em Rust (traduz o D3D12.X direto para DXIL, sem
 * emulação de CPU). O pacote é só o `mothercore.exe` (um .exe solto no release, não um zip): ele
 * traz o launcher embutido (abre ao dar dois cliques), escolhe a pasta do jogo e baixa sozinho o
 * Agility SDK, o FSR e o DLSS ao lado dele. Tudo do usuário fica ao lado do exe: `launcher.ini`,
 * `options.ini`, `controls.ini`, `data\` (saves e `crashes.log`) e `cache\`. Como o release só traz
 * o exe, atualizar é trocar o exe por cima e nada disso é tocado.
 */
export const mothercore: Adapter = {
  preservar: ['launcher.ini', 'options.ini', 'controls.ini', 'settings.ini'],
  planejarAtualizacao: porCimaComCompleto(
    'só o mothercore.exe é trocado, por cima (configurações, saves e cache ficam ao lado dele)'
  ),
  install: nada,
  update: nada,
  configure: nada,

  // O launcher embutido pergunta a pasta do jogo e o console sozinho.
  consoles: [],
  precisaPastaJogo: () => false,
  // Sem as variáveis o núcleo usa %LOCALAPPDATA%\mothercore\{data,cache}; o launcher embutido as
  // aponta para ao lado do exe, e o LauncherVI faz o mesmo para o que ele mostra e apaga bater.
  launch: (pasta) => ({
    arquivo: join(pasta, 'mothercore.exe'),
    args: [],
    cwd: pasta,
    env: { MOTHERCORE_DATA_DIR: join(pasta, 'data'), MOTHERCORE_CACHE_DIR: join(pasta, 'cache') },
    descricao: 'mothercore.exe',
    codigoDoJogo: false
  }),
  pastasLogs: (pasta) => logsDaPasta(pasta),

  uninstall: nada,
  dataPaths: () => ['data', 'launcher.ini', 'options.ini', 'controls.ini', 'settings.ini'],
  pastasCache: cacheNaInstalacao
}
