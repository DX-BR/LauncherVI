// Contrato entre o processo main e o renderer.
// O renderer só acessa o sistema por esta API, exposta pelo preload em `window.launcher`.
import type { Projeto } from './catalog'
import type { EstadoDownload } from './downloads'
import type { EscolhaPastaJogo, InfoHardware, ResultadoPastaJogo } from './hardware'
import type {
  InfoInstalacao,
  OpcoesDesinstalar,
  OpcoesInstalar,
  ResultadoDesinstalar
} from './instalacoes'
import type { OpcoesJogar, RecursosJogo, ResultadoAcao, SessaoJogo } from './jogo'
import type { ResumoProjeto } from './releases'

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
  /** GPU, CPU e RAM do PC (detectados uma vez por sessão). */
  getHardware(): Promise<InfoHardware>
  /** Pasta do jogo salva, revalidada agora; null se ainda não foi escolhida. */
  getGameFolder(): Promise<ResultadoPastaJogo | null>
  /** Abre o seletor de pasta; salva a pasta se ela for válida. */
  chooseGameFolder(): Promise<EscolhaPastaJogo>
  /** Valida e salva uma pasta (ex.: a subpasta sugerida). */
  useGameFolder(pasta: string): Promise<ResultadoPastaJogo>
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
  /** Remove a instalação; os saves vão para o backup, a não ser que `apagarSaves`. */
  uninstallProject(projetoId: string, opcoes: OpcoesDesinstalar): Promise<ResultadoDesinstalar>
  /** Abre no Explorer a pasta da instalação. */
  openInstallFolder(projetoId: string): Promise<void>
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
}

/** Nomes dos canais IPC, para main e preload usarem os mesmos valores. */
export const IpcChannels = {
  getAppInfo: 'app:get-info',
  listProjects: 'catalog:list',
  getReleases: 'releases:get',
  setPreRelease: 'releases:set-pre-release',
  getHardware: 'hardware:get',
  getGameFolder: 'game-folder:get',
  chooseGameFolder: 'game-folder:choose',
  useGameFolder: 'game-folder:use',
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
  zipLogs: 'play:zip-logs'
} as const
