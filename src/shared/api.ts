// Contrato entre o processo main e o renderer.
// O renderer só acessa o sistema por esta API, exposta pelo preload em `window.launcher`.
import type { EstadoAtualizacao } from './atualizacao'
import type {
  InfoArmazenamento,
  InfoCache,
  ResultadoLiberar,
  ResultadoLimparCache,
  TipoCacheGpu
} from './cache'
import type { Projeto } from './catalog'
import type { IdCorrecao, LeituraPc, ResultadoCorrecao } from './checagem'
import type { ConferenciaJogo } from './conferenciaJogo'
import type { Configuracoes, Idioma, VisualProjetos } from './configuracoes'
import type { ContaOnline } from './contador'
import type { EstadoDownload } from './downloads'
import type { BuscaPastaJogo, EscolhaPastaJogo, InfoHardware, ResultadoPastaJogo } from './hardware'
import type {
  InfoBackup,
  InfoInstalacao,
  OpcoesDesinstalar,
  OpcoesInstalar,
  ResultadoDesinstalar,
  ResultadoVoltarVersao
} from './instalacoes'
import type { OpcoesJogar, RecursosJogo, ResultadoAcao, ResultadoFechar, SessaoJogo } from './jogo'
import type { ListaVersoes, ResumoProjeto } from './releases'
import type { FonteSaves, ResultadoCopiaSaves, SavesProjeto } from './saves'
import type { SavePronto } from './savesProntos'
import type { ListaServidores } from './servidores'
import type { AndamentoShaders, InfoShaders, OpcoesShaders } from './shaders'
import type { InfoMods, ResultadoMod, VisaoMods } from './mods'
import type { InfoConfigJogo, MudancaJogo, PresetJogo, ResultadoConfigJogo } from './settingsJogo'

export interface AppInfo {
  name: string
  version: string
  platform: NodeJS.Platform
  arch: string
  electron: string
  chrome: string
  node: string
}

export interface LauncherApi {
  getAppInfo(): Promise<AppInfo>
  /** Projetos do catálogo embutido, já validados. */
  listProjects(): Promise<Projeto[]>
  /** Versão mais nova de cada variante do projeto. `forcar` ignora o cache recente. */
  getReleases(projetoId: string, opcoes?: { forcar?: boolean }): Promise<ResumoProjeto>
  /** Liga/desliga versões de teste no projeto e devolve o resumo atualizado. */
  setPreRelease(projetoId: string, ativo: boolean): Promise<ResumoProjeto>
  /** Todas as versões publicadas do projeto (estáveis e de teste) e as variantes de cada uma. */
  listVersions(projetoId: string, opcoes?: { forcar?: boolean }): Promise<ListaVersoes>
  /** Pacotes, hashes e notas de uma versão específica. */
  getRelease(projetoId: string, tag: string): Promise<ResumoProjeto>
  /** GPU, CPU e RAM do PC (detectados uma vez por sessão). */
  getHardware(): Promise<InfoHardware>
  /**
   * Checagem do PC (paginação, HAGS, plano de energia...), só leitura. Roda uma vez ao abrir o
   * launcher; `forcar` lê de novo.
   */
  checkPc(opcoes?: { forcar?: boolean }): Promise<LeituraPc>
  /** Aplica as correções pedidas (as de administrador num só pedido do UAC) e lê de novo. */
  fixPc(ids: IdCorrecao[]): Promise<ResultadoCorrecao>
  /** Pasta do jogo salva, revalidada agora; null se ainda não foi escolhida. */
  getGameFolder(): Promise<ResultadoPastaJogo | null>
  /**
   * Confere pelo SHA-256 os arquivos da raiz da pasta do jogo salva contra a versão 1.0.2.1 (só relê
   * os que mudaram). null sem pasta válida.
   */
  checkGameFiles(): Promise<ConferenciaJogo | null>
  /** Abre o seletor de pasta; salva a pasta se ela for válida. */
  chooseGameFolder(): Promise<EscolhaPastaJogo>
  /** Valida e salva uma pasta (ex.: a subpasta sugerida). */
  useGameFolder(pasta: string): Promise<ResultadoPastaJogo>
  /** Procura o executável do jogo nos discos (com limite de profundidade e de tempo); só lê. */
  findGameFolders(): Promise<BuscaPastaJogo>
  /** Marca a primeira execução guiada como concluída (ou pendente de novo, com false). */
  setGuideDone(feito: boolean): Promise<Configuracoes>
  /** Instalações registradas (state.json). */
  listInstalls(): Promise<InfoInstalacao[]>
  /**
   * Baixa, confere, extrai e prepara a variante (pelo adaptador do projeto). O andamento chega
   * por `onDownloadUpdate`. Sem `tag`, instala a versão mais nova do canal escolhido.
   */
  installProject(
    projetoId: string,
    varianteId: string,
    opcoes?: OpcoesInstalar
  ): Promise<EstadoDownload>
  /** Atualiza para a versão mais nova (faz backup dos saves antes). */
  updateProject(projetoId: string): Promise<EstadoDownload>
  /**
   * Troca a instalação para outra versão ou variante (backup dos saves antes). Voltar de versão e
   * trocar de variante usam uma pasta nova; a atual fica como volta.
   */
  changeVersion(projetoId: string, varianteId: string, tag: string): Promise<EstadoDownload>
  /** Baixa de novo a versão instalada e extrai por cima, mantendo saves e configurações. */
  repairProject(projetoId: string): Promise<EstadoDownload>
  /**
   * Aviso de crash: volta para a versão de antes da última troca e deixa de oferecer a que caiu.
   * Com a pasta dela guardada, troca na hora; senão, baixa de novo.
   */
  rollbackVersion(projetoId: string): Promise<ResultadoVoltarVersao>
  /** Volta a oferecer a atualização para a versão pulada depois de um crash. */
  unskipVersion(projetoId: string): Promise<void>
  /** Backups dos saves do projeto, do mais novo para o mais velho. */
  listBackups(projetoId: string): Promise<InfoBackup[]>
  /** Faz um backup dos saves agora; devolve a pasta dele. */
  backupNow(projetoId: string): Promise<string>
  /** Abre no Explorer a pasta de um backup (sem `nome`: a pasta com todos os do projeto). */
  openBackupFolder(projetoId: string, nome?: string): Promise<void>
  /** Saves do projeto (missão, porcentagem e data), lidos sem gravar. */
  listSaves(projetoId: string): Promise<SavesProjeto>
  /** Outros projetos instalados e launchers conhecidos que têm saves para copiar. */
  listSaveSources(projetoId: string): Promise<FonteSaves[]>
  /** Abre o seletor de um .zip ou de uma pasta com saves; null se cancelado. */
  chooseSaveSource(tipo: 'zip' | 'pasta'): Promise<FonteSaves | null>
  /** Troca os saves do projeto pelos da fonte (backup dos atuais antes). */
  copySaves(projetoId: string, fonteId: string): Promise<ResultadoCopiaSaves>
  /** Abre no Explorer a pasta de saves do projeto. */
  openSavesFolder(projetoId: string): Promise<void>
  /** Saves prontos do catálogo (capítulos e porcentagens da história). */
  listReadySaves(): Promise<SavePronto[]>
  /** Baixa um save pronto e troca os saves do projeto por ele (backup dos atuais antes). */
  useReadySave(projetoId: string, saveId: string): Promise<ResultadoCopiaSaves>
  /** Começa a história do zero: backup e remoção dos slots da campanha. */
  startSavesFromZero(projetoId: string): Promise<ResultadoCopiaSaves>
  /**
   * Mods do catálogo para o projeto, com o que está instalado e a versão mais nova; null se o
   * projeto não aceita mods ou não está instalado. `forcar` consulta as releases de novo.
   */
  getMods(projetoId: string, opcoes?: { forcar?: boolean }): Promise<InfoMods | null>
  /** A página Mods: o catálogo de mods e cada projeto instalado que aceita mods. */
  getModsOverview(opcoes?: { forcar?: boolean }): Promise<VisaoMods>
  /** Instala o mod (ou atualiza para a versão mais nova), conferindo o SHA-256 da release. */
  installMod(projetoId: string, modId: string): Promise<ResultadoMod>
  /** Liga ou desliga o mod (os .dll/.asi vão para uma pasta que o núcleo não lê). */
  setModEnabled(projetoId: string, modId: string, ligado: boolean): Promise<ResultadoMod>
  /** Apaga os arquivos que o LauncherVI instalou para o mod. */
  removeMod(projetoId: string, modId: string): Promise<ResultadoMod>
  /** Abre no Explorer a pasta mods do projeto (cria se não existir). */
  openModsFolder(projetoId: string): Promise<void>
  /** Remove a instalação; os saves vão para o backup, a não ser que `apagarSaves`. */
  uninstallProject(projetoId: string, opcoes: OpcoesDesinstalar): Promise<ResultadoDesinstalar>
  /** Abre no Explorer a pasta da instalação. */
  openInstallFolder(projetoId: string): Promise<void>
  /**
   * Tamanho das pastas de cache do projeto e da versão anterior guardada. A medição vale alguns
   * minutos; `forcar` mede de novo.
   */
  getCacheInfo(projetoId: string, opcoes?: { forcar?: boolean }): Promise<InfoCache>
  /**
   * Apaga o conteúdo das pastas de cache do projeto (todas, ou só `caminhos`, que vêm do
   * `getCacheInfo`); as pastas ficam. Recusado com o jogo aberto ou com operação em andamento.
   */
  clearCache(projetoId: string, caminhos?: string[]): Promise<ResultadoLimparCache>
  /**
   * Apaga o cache de shaders do sistema do projeto: o do DirectX das versões instaladas, ou o da
   * placa de vídeo dos exes dele (inclusive o compartilhado com outro projeto). Recusado com o
   * jogo (deste projeto ou de quem compartilha) aberto ou com operação em andamento.
   */
  clearGpuCache(projetoId: string, tipo: TipoCacheGpu): Promise<ResultadoLiberar>
  /** Abre no Explorer uma das pastas de cache do projeto (o caminho vem do `getCacheInfo`). */
  openCacheFolder(projetoId: string, caminho: string): Promise<void>
  /** Espaço do próprio launcher: downloads abandonados, cache da API e backups. */
  getStorageInfo(): Promise<InfoArmazenamento>
  /** Apaga de `downloads\` o que não pertence a um download em andamento ou pausado. */
  deleteAbandonedDownloads(): Promise<ResultadoLiberar>
  /**
   * Apaga a versão anterior guardada como volta (com backup dos saves dela antes). Depois disso,
   * voltar para ela exige baixar de novo.
   */
  deletePreviousVersion(projetoId: string): Promise<ResultadoLiberar>
  /** Abre no Explorer a pasta de dados do launcher (%LOCALAPPDATA%\LauncherVI). */
  openLauncherFolder(): Promise<void>
  pauseDownload(id: string): Promise<EstadoDownload>
  resumeDownload(id: string): Promise<EstadoDownload>
  /** Para o download e apaga o que já foi baixado. */
  cancelDownload(id: string): Promise<EstadoDownload>
  listDownloads(): Promise<EstadoDownload[]>
  /** Recebe cada mudança de estado dos downloads; devolve a função que cancela a inscrição. */
  onDownloadUpdate(callback: (estado: EstadoDownload) => void): () => void
  /** O que dá para fazer com o projeto instalado (consoles, configurar, ajuste NVIDIA, logs). */
  getPlayInfo(projetoId: string): Promise<{ recursos: RecursosJogo; padrao: OpcoesJogar }>
  /** Inicia o jogo; o andamento (rodando, encerrado, código de saída) chega por `onPlayUpdate`. */
  play(projetoId: string, opcoes: OpcoesJogar): Promise<SessaoJogo>
  /** Sessões de jogo desta execução do launcher (a última de cada projeto). */
  listPlaySessions(): Promise<SessaoJogo[]>
  onPlayUpdate(callback: (sessao: SessaoJogo) => void): () => void
  /** Abre o configure.cmd do projeto num terminal; resolve quando a janela fecha. */
  configureProject(projetoId: string): Promise<RecursosJogo>
  /** Ajusta o shader heap da NVIDIA (pede administrador). */
  nvidiaShaderHeap(projetoId: string): Promise<ResultadoAcao>
  openLogsFolder(projetoId: string): Promise<void>
  /** Gera o zip de logs e o mostra no Explorer. */
  zipLogs(projetoId: string): Promise<ResultadoAcao>
  /** Pede para o jogo da partida em andamento fechar e espera até ~10 s (não força). */
  closeGame(projetoId: string): Promise<ResultadoFechar>
  /** Encerra à força a árvore de processos que o LauncherVI abriu na partida. */
  forceCloseGame(projetoId: string): Promise<ResultadoAcao>
  /** Estado dos shaders e opções de preparação; null se o projeto não prepara shaders. */
  getShaders(projetoId: string): Promise<InfoShaders | null>
  /**
   * Prepara os shaders do projeto (não roda com o jogo aberto nem durante instalação). O andamento
   * chega por `onShadersUpdate`.
   */
  prepareShaders(projetoId: string): Promise<AndamentoShaders>
  /** Para a preparação: pede para a janela do jogo fechar (até ~10 s) ou encerra o tradutor. */
  stopShaders(projetoId: string): Promise<ResultadoFechar>
  /** Encerra à força a preparação que não fechou com o pedido. */
  forceStopShaders(projetoId: string): Promise<ResultadoAcao>
  setShaderOptions(projetoId: string, opcoes: OpcoesShaders): Promise<InfoShaders | null>
  onShadersUpdate(callback: (andamento: AndamentoShaders) => void): () => void
  /** settings.ini do jogo; null se o projeto configura pelo launcher próprio ou não está instalado. */
  getGameSettings(projetoId: string): Promise<InfoConfigJogo | null>
  /**
   * Grava só as linhas alteradas; com o jogo aberto, guarda e grava quando ele fechar. `preset`:
   * faz backup antes, para desfazer.
   */
  setGameSettings(
    projetoId: string,
    mudancas: MudancaJogo[],
    preset?: PresetJogo
  ): Promise<ResultadoConfigJogo>
  /** Volta o settings.ini do backup feito antes do último preset. */
  undoGameSettingsPreset(projetoId: string): Promise<ResultadoConfigJogo>
  /** Descarta as mudanças guardadas enquanto o jogo está aberto. */
  discardGameSettings(projetoId: string): Promise<InfoConfigJogo | null>
  /** O settings.ini do projeto mudou (mudanças guardadas gravadas quando o jogo fechou). */
  onGameSettingsUpdate(callback: (projetoId: string) => void): () => void
  /** Projeto pedido pelo jump list ou atalho (`--jogar=<id>`) ainda não atendido; limpa o pedido. */
  takeShortcutPlay(): Promise<string | null>
  /** Avisa quando chega um pedido novo do jump list ou atalho (pegue com `takeShortcutPlay`). */
  onShortcutPlay(callback: () => void): () => void
  /** Cria na área de trabalho um atalho que abre o launcher e joga o projeto. */
  createDesktopShortcut(projetoId: string): Promise<ResultadoAcao>
  getSettings(): Promise<Configuracoes>
  /** null: segue o idioma do sistema. */
  setLanguage(idioma: Idioma | null): Promise<Configuracoes>
  /** Visual da lista de projetos na tela inicial. */
  setProjectsView(visual: VisualProjetos): Promise<Configuracoes>
  /** Versões de teste em todos os projetos (desfaz as escolhas por projeto). */
  setPreReleaseAll(ativo: boolean): Promise<Configuracoes>
  /** Liga/desliga o contador de jogadores online (desligado, o launcher não manda nada). */
  setOnlineCounter(ativo: boolean): Promise<Configuracoes>
  /** Liga/desliga a partida no Discord (Rich Presence). */
  setDiscord(ativo: boolean): Promise<Configuracoes>
  /** Liga/desliga o backup dos saves antes de cada Jogar (só quando eles mudaram). */
  setBackupBeforePlay(ativo: boolean): Promise<Configuracoes>
  /** Liga/desliga o launcher leve durante a partida. */
  setLightMode(ativo: boolean): Promise<Configuracoes>
  /** O launcher está leve agora (jogo aberto e janela sem foco). */
  getLightMode(): Promise<boolean>
  /** Avisa quando o launcher entra ou sai do modo leve; devolve a função que cancela. */
  onLightMode(callback: (leve: boolean) => void): () => void
  /** Última conta do contador; null se desligado ou sem resposta do servidor. */
  getOnlineCount(): Promise<ContaOnline | null>
  /** Recebe cada conta nova; devolve a função que cancela a inscrição. */
  onOnlineUpdate(callback: (conta: ContaOnline | null) => void): () => void
  /** Servidores multiplayer do AmericasM. Guarda a lista por um minuto; `forcar` consulta de novo. */
  getServers(opcoes?: { forcar?: boolean }): Promise<ListaServidores>
  /** Abre o AmericasM instalado para entrar no servidor. */
  joinServer(servidorId: string): Promise<void>
  /** Abre o seletor da pasta de instalação; recusa pastas inválidas com a explicação. */
  chooseInstallFolder(): Promise<{ cancelado: boolean; configuracoes: Configuracoes }>
  /** Volta a pasta de instalação para a padrão. */
  resetInstallFolder(): Promise<Configuracoes>
  /** Imagem de fundo escolhida pelo usuário, como data URL (null: fundo padrão). */
  getBackground(): Promise<string | null>
  /** Abre o seletor de imagem e a guarda como fundo (copiada para a pasta do app). */
  chooseBackground(): Promise<{ cancelado: boolean; configuracoes: Configuracoes }>
  /** Volta ao fundo padrão. */
  clearBackground(): Promise<Configuracoes>
  /** Estado do auto-update do próprio launcher. */
  getLauncherUpdate(): Promise<EstadoAtualizacao>
  /** Procura uma versão nova do launcher agora (baixa sozinha se houver). */
  checkLauncherUpdate(): Promise<EstadoAtualizacao>
  /** Fecha, instala a versão baixada e abre o launcher de novo. */
  installLauncherUpdate(): Promise<void>
  onLauncherUpdate(callback: (estado: EstadoAtualizacao) => void): () => void
}

/** Nomes dos canais IPC, para main e preload usarem os mesmos valores. */
export const IpcChannels = {
  getAppInfo: 'app:get-info',
  listProjects: 'catalog:list',
  getReleases: 'releases:get',
  setPreRelease: 'releases:set-pre-release',
  getHardware: 'hardware:get',
  checkPc: 'pc-check:read',
  fixPc: 'pc-check:fix',
  getGameFolder: 'game-folder:get',
  checkGameFiles: 'game-folder:check-files',
  chooseGameFolder: 'game-folder:choose',
  useGameFolder: 'game-folder:use',
  findGameFolders: 'game-folder:find',
  setGuideDone: 'settings:guide-done',
  listInstalls: 'installs:list',
  installProject: 'installs:install',
  updateProject: 'installs:update',
  uninstallProject: 'installs:uninstall',
  openInstallFolder: 'installs:open-folder',
  pauseDownload: 'downloads:pause',
  resumeDownload: 'downloads:resume',
  cancelDownload: 'downloads:cancel',
  listDownloads: 'downloads:list',
  downloadUpdate: 'downloads:update',
  getPlayInfo: 'play:info',
  play: 'play:start',
  listPlaySessions: 'play:list',
  playUpdate: 'play:update',
  configureProject: 'play:configure',
  nvidiaShaderHeap: 'play:nvidia-shader-heap',
  openLogsFolder: 'play:open-logs',
  zipLogs: 'play:zip-logs',
  closeGame: 'play:close',
  forceCloseGame: 'play:force-close',
  getShaders: 'shaders:info',
  prepareShaders: 'shaders:prepare',
  stopShaders: 'shaders:stop',
  forceStopShaders: 'shaders:force-stop',
  setShaderOptions: 'shaders:options',
  shadersUpdate: 'shaders:update',
  getGameSettings: 'game-settings:get',
  setGameSettings: 'game-settings:set',
  undoGameSettingsPreset: 'game-settings:undo',
  discardGameSettings: 'game-settings:discard',
  gameSettingsUpdate: 'game-settings:update',
  takeShortcutPlay: 'play:take-shortcut',
  shortcutPlay: 'play:shortcut',
  createDesktopShortcut: 'play:desktop-shortcut',
  listVersions: 'releases:list-versions',
  getRelease: 'releases:get-one',
  changeVersion: 'installs:change-version',
  repairProject: 'installs:repair',
  rollbackVersion: 'installs:rollback',
  unskipVersion: 'installs:unskip',
  listBackups: 'backups:list',
  backupNow: 'backups:now',
  openBackupFolder: 'backups:open',
  listSaves: 'saves:list',
  listSaveSources: 'saves:sources',
  chooseSaveSource: 'saves:choose',
  copySaves: 'saves:copy',
  openSavesFolder: 'saves:open',
  listReadySaves: 'saves:ready',
  useReadySave: 'saves:use-ready',
  startSavesFromZero: 'saves:zero',
  getMods: 'mods:info',
  getModsOverview: 'mods:overview',
  installMod: 'mods:install',
  setModEnabled: 'mods:enable',
  removeMod: 'mods:remove',
  openModsFolder: 'mods:open',
  getCacheInfo: 'cache:info',
  clearCache: 'cache:clear',
  clearGpuCache: 'cache:clear-gpu',
  openCacheFolder: 'cache:open',
  getStorageInfo: 'storage:info',
  deleteAbandonedDownloads: 'storage:delete-downloads',
  deletePreviousVersion: 'storage:delete-previous',
  openLauncherFolder: 'storage:open',
  getSettings: 'settings:get',
  setOnlineCounter: 'settings:online-counter',
  setDiscord: 'settings:discord',
  setBackupBeforePlay: 'settings:backup-before-play',
  setLightMode: 'settings:light-mode',
  getLightMode: 'light-mode:get',
  lightMode: 'light-mode:update',
  getOnlineCount: 'online:get',
  onlineUpdate: 'online:update',
  getServers: 'servers:list',
  joinServer: 'servers:join',
  setLanguage: 'settings:language',
  setProjectsView: 'settings:projects-view',
  setPreReleaseAll: 'settings:pre-release-all',
  chooseInstallFolder: 'settings:choose-install-folder',
  resetInstallFolder: 'settings:reset-install-folder',
  getBackground: 'settings:background-get',
  chooseBackground: 'settings:background-choose',
  clearBackground: 'settings:background-clear',
  getLauncherUpdate: 'launcher-update:get',
  checkLauncherUpdate: 'launcher-update:check',
  installLauncherUpdate: 'launcher-update:install',
  launcherUpdate: 'launcher-update:status'
} as const
