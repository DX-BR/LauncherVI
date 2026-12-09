import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannels, type LauncherApi } from '@shared/api'
import type { EstadoDownload } from '@shared/downloads'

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
  startDownload: (projetoId, varianteId) =>
    ipcRenderer.invoke(IpcChannels.startDownload, projetoId, varianteId),
  pauseDownload: (id) => ipcRenderer.invoke(IpcChannels.pauseDownload, id),
  resumeDownload: (id) => ipcRenderer.invoke(IpcChannels.resumeDownload, id),
  cancelDownload: (id) => ipcRenderer.invoke(IpcChannels.cancelDownload, id),
  listDownloads: () => ipcRenderer.invoke(IpcChannels.listDownloads),
  openDownloadFolder: (id) => ipcRenderer.invoke(IpcChannels.openDownloadFolder, id),
  onDownloadUpdate: (callback) => {
    const ouvinte = (_e: Electron.IpcRendererEvent, estado: EstadoDownload): void =>
      callback(estado)
    ipcRenderer.on(IpcChannels.downloadUpdate, ouvinte)
    return () => ipcRenderer.removeListener(IpcChannels.downloadUpdate, ouvinte)
  }
}

contextBridge.exposeInMainWorld('launcher', api)
