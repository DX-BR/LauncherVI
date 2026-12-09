import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannels, type LauncherApi } from '@shared/api'
import type { EstadoDownload } from '@shared/downloads'
import type { SessaoJogo } from '@shared/jogo'

const api: LauncherApi = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannels.getAppInfo),
  listProjects: () => ipcRenderer.invoke(IpcChannels.listProjects),
  getReleases: (projetoId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.getReleases, projetoId, opcoes),
  setPreRelease: (projetoId, ativo) =>
    ipcRenderer.invoke(IpcChannels.setPreRelease, projetoId, ativo),
  getHardware: () => ipcRenderer.invoke(IpcChannels.getHardware),
  getGameFolder: () => ipcRenderer.invoke(IpcChannels.getGameFolder),
  chooseGameFolder: () => ipcRenderer.invoke(IpcChannels.chooseGameFolder),
  useGameFolder: (pasta) => ipcRenderer.invoke(IpcChannels.useGameFolder, pasta),
  listInstalls: () => ipcRenderer.invoke(IpcChannels.listInstalls),
  installProject: (projetoId, varianteId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.installProject, projetoId, varianteId, opcoes),
  updateProject: (projetoId) => ipcRenderer.invoke(IpcChannels.updateProject, projetoId),
  uninstallProject: (projetoId, opcoes) =>
    ipcRenderer.invoke(IpcChannels.uninstallProject, projetoId, opcoes),
  openInstallFolder: (projetoId) => ipcRenderer.invoke(IpcChannels.openInstallFolder, projetoId),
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
  zipLogs: (projetoId) => ipcRenderer.invoke(IpcChannels.zipLogs, projetoId)
}

contextBridge.exposeInMainWorld('launcher', api)
