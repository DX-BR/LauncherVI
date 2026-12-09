// Contrato entre o processo main e o renderer.
// O renderer só acessa o sistema por esta API, exposta pelo preload em `window.launcher`.
import type { Projeto } from './catalog'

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
}

/** Nomes dos canais IPC, para main e preload usarem os mesmos valores. */
export const IpcChannels = {
  getAppInfo: 'app:get-info',
  listProjects: 'catalog:list'
} as const
