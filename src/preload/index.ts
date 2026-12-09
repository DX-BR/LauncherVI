import { contextBridge, ipcRenderer } from 'electron'
import { IpcChannels, type LauncherApi } from '@shared/api'

const api: LauncherApi = {
  getAppInfo: () => ipcRenderer.invoke(IpcChannels.getAppInfo)
}

contextBridge.exposeInMainWorld('launcher', api)
