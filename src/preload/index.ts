import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannels, type LauncherApi } from '@shared/api'
import type { EstadoAtualizacao } from '@shared/atualizacao'
import type { EstadoDownload } from '@shared/downloads'
import type { ContaOnline } from '@shared/contador'
import type { SessaoJogo } from '@shared/jogo'
import type { AndamentoShaders } from '@shared/shaders'

const api: LauncherApi = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannels.getAppInfo),
  listProjects: () => ipcRenderer.invoke(IpcChannels.listProjects),
  getReleases: (projetoId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.getReleases, projetoId, opcoes),
  setPreRelease: (projetoId, ativo) =>
    ipcRenderer.invoke(IpcChannels.setPreRelease, projetoId, ativo),
  getHardware: () => ipcRenderer.invoke(IpcChannels.getHardware),
  checkPc: (opcoes) => ipcRenderer.invoke(IpcChannels.checkPc, opcoes),
  fixPc: (ids) => ipcRenderer.invoke(IpcChannels.fixPc, ids),
  getGameFolder: () => ipcRenderer.invoke(IpcChannels.getGameFolder),
  checkGameFiles: () => ipcRenderer.invoke(IpcChannels.checkGameFiles),
  chooseGameFolder: () => ipcRenderer.invoke(IpcChannels.chooseGameFolder),
  useGameFolder: (pasta) => ipcRenderer.invoke(IpcChannels.useGameFolder, pasta),
  findGameFolders: () => ipcRenderer.invoke(IpcChannels.findGameFolders),
  setGuideDone: (feito) => ipcRenderer.invoke(IpcChannels.setGuideDone, feito),
  listInstalls: () => ipcRenderer.invoke(IpcChannels.listInstalls),
  installProject: (projetoId, varianteId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.installProject, projetoId, varianteId, opcoes),
  updateProject: (projetoId) => ipcRenderer.invoke(IpcChannels.updateProject, projetoId),
  uninstallProject: (projetoId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.uninstallProject, projetoId, opcoes),
  openInstallFolder: (projetoId) => ipcRenderer.invoke(IpcChannels.openInstallFolder, projetoId),
  getCacheInfo: (projetoId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.getCacheInfo, projetoId, opcoes),
  clearCache: (projetoId, caminhos) =>
    ipcRenderer.invoke(IpcChannels.clearCache, projetoId, caminhos),
  clearGpuCache: (projetoId, tipo) =>
    ipcRenderer.invoke(IpcChannels.clearGpuCache, projetoId, tipo),
  openCacheFolder: (projetoId, caminho) =>
    ipcRenderer.invoke(IpcChannels.openCacheFolder, projetoId, caminho),
  getStorageInfo: () => ipcRenderer.invoke(IpcChannels.getStorageInfo),
  deleteAbandonedDownloads: () => ipcRenderer.invoke(IpcChannels.deleteAbandonedDownloads),
  deletePreviousVersion: (projetoId) =>
    ipcRenderer.invoke(IpcChannels.deletePreviousVersion, projetoId),
  openLauncherFolder: () => ipcRenderer.invoke(IpcChannels.openLauncherFolder),
  pauseDownload: (id) => ipcRenderer.invoke(IpcChannels.pauseDownload, id),
  resumeDownload: (id) => ipcRenderer.invoke(IpcChannels.resumeDownload, id),
  cancelDownload: (id) => ipcRenderer.invoke(IpcChannels.cancelDownload, id),
  listDownloads: () => ipcRenderer.invoke(IpcChannels.listDownloads),
  onDownloadUpdate: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, estado: EstadoDownload): void =>
      callback(estado)
    ipcRenderer.on(IpcChannels.downloadUpdate, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.downloadUpdate, ouvinte)
  },
  getPlayInfo: (projetoId) => ipcRenderer.invoke(IpcChannels.getPlayInfo, projetoId),
  play: (projetoId, opcoes) => ipcRenderer.invoke(IpcChannels.play, projetoId, opcoes),
  listPlaySessions: () => ipcRenderer.invoke(IpcChannels.listPlaySessions),
  onPlayUpdate: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, sessao: SessaoJogo): void => callback(sessao)
    ipcRenderer.on(IpcChannels.playUpdate, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.playUpdate, ouvinte)
  },
  configureProject: (projetoId) => ipcRenderer.invoke(IpcChannels.configureProject, projetoId),
  nvidiaShaderHeap: (projetoId) => ipcRenderer.invoke(IpcChannels.nvidiaShaderHeap, projetoId),
  openLogsFolder: (projetoId) => ipcRenderer.invoke(IpcChannels.openLogsFolder, projetoId),
  zipLogs: (projetoId) => ipcRenderer.invoke(IpcChannels.zipLogs, projetoId),
  closeGame: (projetoId) => ipcRenderer.invoke(IpcChannels.closeGame, projetoId),
  forceCloseGame: (projetoId) => ipcRenderer.invoke(IpcChannels.forceCloseGame, projetoId),
  getShaders: (projetoId) => ipcRenderer.invoke(IpcChannels.getShaders, projetoId),
  prepareShaders: (projetoId) => ipcRenderer.invoke(IpcChannels.prepareShaders, projetoId),
  stopShaders: (projetoId) => ipcRenderer.invoke(IpcChannels.stopShaders, projetoId),
  forceStopShaders: (projetoId) => ipcRenderer.invoke(IpcChannels.forceStopShaders, projetoId),
  setShaderOptions: (projetoId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.setShaderOptions, projetoId, opcoes),
  onShadersUpdate: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, a: AndamentoShaders): void => callback(a)
    ipcRenderer.on(IpcChannels.shadersUpdate, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.shadersUpdate, ouvinte)
  },
  getGameSettings: (projetoId) => ipcRenderer.invoke(IpcChannels.getGameSettings, projetoId),
  setGameSettings: (projetoId, mudancas, preset) =>
    ipcRenderer.invoke(IpcChannels.setGameSettings, projetoId, mudancas, preset),
  undoGameSettingsPreset: (projetoId) =>
    ipcRenderer.invoke(IpcChannels.undoGameSettingsPreset, projetoId),
  discardGameSettings: (projetoId) =>
    ipcRenderer.invoke(IpcChannels.discardGameSettings, projetoId),
  onGameSettingsUpdate: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, id: string): void => callback(id)
    ipcRenderer.on(IpcChannels.gameSettingsUpdate, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.gameSettingsUpdate, ouvinte)
  },
  takeShortcutPlay: () => ipcRenderer.invoke(IpcChannels.takeShortcutPlay),
  onShortcutPlay: (callback) => {
    const ouvinte = (): void => callback()
    ipcRenderer.on(IpcChannels.shortcutPlay, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.shortcutPlay, ouvinte)
  },
  createDesktopShortcut: (projetoId) =>
    ipcRenderer.invoke(IpcChannels.createDesktopShortcut, projetoId),
  listVersions: (projetoId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.listVersions, projetoId, opcoes),
  getRelease: (projetoId, tag) => ipcRenderer.invoke(IpcChannels.getRelease, projetoId, tag),
  changeVersion: (projetoId, varianteId, tag) =>
    ipcRenderer.invoke(IpcChannels.changeVersion, projetoId, varianteId, tag),
  repairProject: (projetoId) => ipcRenderer.invoke(IpcChannels.repairProject, projetoId),
  rollbackVersion: (projetoId) => ipcRenderer.invoke(IpcChannels.rollbackVersion, projetoId),
  unskipVersion: (projetoId) => ipcRenderer.invoke(IpcChannels.unskipVersion, projetoId),
  listBackups: (projetoId) => ipcRenderer.invoke(IpcChannels.listBackups, projetoId),
  backupNow: (projetoId) => ipcRenderer.invoke(IpcChannels.backupNow, projetoId),
  openBackupFolder: (projetoId, nome) =>
    ipcRenderer.invoke(IpcChannels.openBackupFolder, projetoId, nome),
  listSaves: (projetoId) => ipcRenderer.invoke(IpcChannels.listSaves, projetoId),
  listSaveSources: (projetoId) => ipcRenderer.invoke(IpcChannels.listSaveSources, projetoId),
  chooseSaveSource: (tipo) => ipcRenderer.invoke(IpcChannels.chooseSaveSource, tipo),
  copySaves: (projetoId, fonteId) => ipcRenderer.invoke(IpcChannels.copySaves, projetoId, fonteId),
  openSavesFolder: (projetoId) => ipcRenderer.invoke(IpcChannels.openSavesFolder, projetoId),
  listReadySaves: () => ipcRenderer.invoke(IpcChannels.listReadySaves),
  useReadySave: (projetoId, saveId) =>
    ipcRenderer.invoke(IpcChannels.useReadySave, projetoId, saveId),
  startSavesFromZero: (projetoId) => ipcRenderer.invoke(IpcChannels.startSavesFromZero, projetoId),
  getMods: (projetoId, opcoes) => ipcRenderer.invoke(IpcChannels.getMods, projetoId, opcoes),
  getModsOverview: (opcoes) => ipcRenderer.invoke(IpcChannels.getModsOverview, opcoes),
  installMod: (projetoId, modId) => ipcRenderer.invoke(IpcChannels.installMod, projetoId, modId),
  setModEnabled: (projetoId, modId, ligado) =>
    ipcRenderer.invoke(IpcChannels.setModEnabled, projetoId, modId, ligado),
  removeMod: (projetoId, modId) => ipcRenderer.invoke(IpcChannels.removeMod, projetoId, modId),
  openModsFolder: (projetoId) => ipcRenderer.invoke(IpcChannels.openModsFolder, projetoId),
  getSettings: () => ipcRenderer.invoke(IpcChannels.getSettings),
  setLanguage: (idioma) => ipcRenderer.invoke(IpcChannels.setLanguage, idioma),
  setProjectsView: (visual) => ipcRenderer.invoke(IpcChannels.setProjectsView, visual),
  setPreReleaseAll: (ativo) => ipcRenderer.invoke(IpcChannels.setPreReleaseAll, ativo),
  setOnlineCounter: (ativo) => ipcRenderer.invoke(IpcChannels.setOnlineCounter, ativo),
  setDiscord: (ativo) => ipcRenderer.invoke(IpcChannels.setDiscord, ativo),
  setBackupBeforePlay: (ativo) => ipcRenderer.invoke(IpcChannels.setBackupBeforePlay, ativo),
  setLightMode: (ativo) => ipcRenderer.invoke(IpcChannels.setLightMode, ativo),
  getLightMode: () => ipcRenderer.invoke(IpcChannels.getLightMode),
  onLightMode: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, leve: boolean): void => callback(leve)
    ipcRenderer.on(IpcChannels.lightMode, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.lightMode, ouvinte)
  },
  getOnlineCount: () => ipcRenderer.invoke(IpcChannels.getOnlineCount),
  getServers: (opcoes) => ipcRenderer.invoke(IpcChannels.getServers, opcoes),
  joinServer: (servidorId) => ipcRenderer.invoke(IpcChannels.joinServer, servidorId),
  onOnlineUpdate: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, conta: ContaOnline | null): void =>
      callback(conta)
    ipcRenderer.on(IpcChannels.onlineUpdate, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.onlineUpdate, ouvinte)
  },
  chooseInstallFolder: () => ipcRenderer.invoke(IpcChannels.chooseInstallFolder),
  resetInstallFolder: () => ipcRenderer.invoke(IpcChannels.resetInstallFolder),
  getBackground: () => ipcRenderer.invoke(IpcChannels.getBackground),
  chooseBackground: () => ipcRenderer.invoke(IpcChannels.chooseBackground),
  clearBackground: () => ipcRenderer.invoke(IpcChannels.clearBackground),
  getLauncherUpdate: () => ipcRenderer.invoke(IpcChannels.getLauncherUpdate),
  checkLauncherUpdate: () => ipcRenderer.invoke(IpcChannels.checkLauncherUpdate),
  installLauncherUpdate: () => ipcRenderer.invoke(IpcChannels.installLauncherUpdate),
  onLauncherUpdate: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, estado: EstadoAtualizacao): void =>
      callback(estado)
    ipcRenderer.on(IpcChannels.launcherUpdate, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.launcherUpdate, ouvinte)
  }
}

contextBridge.exposeInMainWorld('launcher', api)
