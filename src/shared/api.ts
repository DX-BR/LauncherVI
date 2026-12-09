// Contrato entre o processo main e o renderer.
// O renderer só acessa o sistema por esta API, exposta pelo preload em `window.launcher`.
import type { Projeto } from './catalog'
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
}

/** Nomes dos canais IPC, para main e preload usarem os mesmos valores. */
export const IpcChannels = {
  getAppInfo: 'app:get-info',
  listProjects: 'catalog:list',
  getReleases: 'releases:get',
  setPreRelease: 'releases:set-pre-release'
} as const
