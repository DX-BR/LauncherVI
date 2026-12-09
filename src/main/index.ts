import { isAbsolute, join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, net, shell } from 'electron'
import { IpcChannels, type AppInfo } from '@shared/api'
import type { Projeto } from '@shared/catalog'
import type { EscolhaPastaJogo, InfoHardware } from '@shared/hardware'
import { carregarCatalogo } from './catalog'
import { ClienteGitHub } from './github/cliente'
import { detectarHardware } from './hardware/detectar'
import { validarPastaJogo } from './pastaJogo'
import { ArmazemPreferencias } from './preferencias'
import { resumirProjeto } from './releases'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 900,
    minHeight: 600,
    show: false,
    title: 'LauncherVI',
    autoHideMenuBar: true,
    backgroundColor: '#14161a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  win.once('ready-to-show', () => win.show())

  // Links externos abrem no navegador padrão, nunca dentro do app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  win.webContents.on('will-navigate', (event, url) => {
    if (url !== win.webContents.getURL()) event.preventDefault()
  })

  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (!app.isPackaged && devUrl) {
    void win.loadURL(devUrl)
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function registerIpc(): void {
  ipcMain.handle(IpcChannels.getAppInfo, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }))
  ipcMain.handle(IpcChannels.listProjects, () => carregarCatalogo().projetos)

  const cliente = new ClienteGitHub({
    pastaCache: join(pastaLocal(), 'cache', 'github'),
    fetch: (url, init) => net.fetch(String(url), init),
    // Token opcional (a tela de configurações chega na etapa 8).
    ...(process.env['LAUNCHERVI_GITHUB_TOKEN'] && {
      token: process.env['LAUNCHERVI_GITHUB_TOKEN']
    })
  })
  const prefs = new ArmazemPreferencias(join(app.getPath('userData'), 'preferencias.json'))

  const projetoPorId = (id: unknown): Projeto => {
    const p = carregarCatalogo().projetos.find((x) => x.id === id)
    if (!p) throw new Error(`Projeto desconhecido: ${String(id)}`)
    return p
  }

  ipcMain.handle(IpcChannels.getReleases, async (_e, id: unknown, opcoes: unknown) => {
    const projeto = projetoPorId(id)
    const forcar =
      typeof opcoes === 'object' && opcoes !== null && 'forcar' in opcoes && opcoes.forcar === true
    return resumirProjeto(cliente, projeto, await prefs.incluirPreRelease(projeto.id), { forcar })
  })

  ipcMain.handle(IpcChannels.setPreRelease, async (_e, id: unknown, ativo: unknown) => {
    const projeto = projetoPorId(id)
    if (typeof ativo !== 'boolean') throw new Error('Valor inválido para versões de teste.')
    await prefs.definirPreRelease(projeto.id, ativo)
    return resumirProjeto(cliente, projeto, ativo)
  })

  // Detecção leva alguns segundos (PowerShell): começa já e fica guardada.
  let hardware: Promise<InfoHardware> | null = null
  const obterHardware = (): Promise<InfoHardware> => (hardware ??= detectarHardware())
  void obterHardware()
  ipcMain.handle(IpcChannels.getHardware, obterHardware)

  ipcMain.handle(IpcChannels.getGameFolder, async () => {
    const pasta = await prefs.pastaJogo()
    return pasta ? validarPastaJogo(pasta) : null
  })

  const usarPasta = async (pasta: string) => {
    const resultado = await validarPastaJogo(pasta)
    if (resultado.valida) await prefs.definirPastaJogo(pasta)
    return resultado
  }

  ipcMain.handle(IpcChannels.chooseGameFolder, async (e): Promise<EscolhaPastaJogo> => {
    const janela = BrowserWindow.fromWebContents(e.sender)
    const atual = await prefs.pastaJogo()
    const opcoes: Electron.OpenDialogOptions = {
      title: 'Escolha a pasta do jogo (com o game_scarlett_master.exe)',
      properties: ['openDirectory'],
      ...(atual && { defaultPath: atual })
    }
    const r = janela
      ? await dialog.showOpenDialog(janela, opcoes)
      : await dialog.showOpenDialog(opcoes)
    const pasta = r.filePaths[0]
    if (r.canceled || !pasta) return { cancelado: true }
    return { cancelado: false, resultado: await usarPasta(pasta) }
  })

  ipcMain.handle(IpcChannels.useGameFolder, async (_e, pasta: unknown) => {
    if (typeof pasta !== 'string' || !isAbsolute(pasta))
      throw new Error('Caminho de pasta inválido.')
    return usarPasta(pasta)
  })
}

/** Pasta local (não sincronizada) do launcher: %LOCALAPPDATA%\LauncherVI. */
function pastaLocal(): string {
  const base = process.env['LOCALAPPDATA'] ?? app.getPath('userData')
  return join(base, 'LauncherVI')
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.dx.launchervi')
    registerIpc()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit()
  })
}
