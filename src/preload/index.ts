import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannels, type LauncherApi } from '@shared/api'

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
  useGameFolder: (pasta) => ipcRenderer.invoke(IpcChannels.useGameFolder, pasta)
}

contextBridge.exposeInMainWorld('launcher', api)
