import { isAbsolute, join } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, net, shell } from 'electron'
import { IpcChannels, type AppInfo } from '@shared/api'
import type { Projeto } from '@shared/catalog'
import type { EscolhaPastaJogo, InfoHardware } from '@shared/hardware'
import { carregarCatalogo } from './catalog'
import type { OpcoesInstalar } from '@shared/instalacoes'
import { adaptadorDe } from './adaptadores'
import { GerenciadorDownloads } from './download/gerenciador'
import { ClienteGitHub } from './github/cliente'
import { detectarHardware } from './hardware/detectar'
import { ArmazemEstado } from './instalacao/estado'
import { Instalador } from './instalacao/instalador'
import { criarExecutor, processosNaPasta } from './instalacao/processos'
import { Jogador } from './jogo/jogador'
import type { OpcoesJogar } from '@shared/jogo'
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

  const downloads = new GerenciadorDownloads({
    fetch: (url, init) => net.fetch(String(url), init),
    notificar: (estado) => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.downloadUpdate, estado)
      }
    }
  })
  const idDownload = (id: unknown): string => {
    if (typeof id !== 'string') throw new Error('Download inválido.')
    return id
  }

  const instalador = new Instalador({
    pastaLocal: pastaLocal(),
    estado: new ArmazemEstado(join(pastaLocal(), 'state.json')),
    downloads,
    adaptador: (p) => adaptadorDe(p.adaptador),
    resumir: async (p, tag) =>
      resumirProjeto(cliente, p, await prefs.incluirPreRelease(p.id), tag ? { tag } : {}),
    pastaJogo: async () => {
      const pasta = await prefs.pastaJogo()
      return pasta && (await validarPastaJogo(pasta)).valida ? pasta : null
    },
    executar: criarExecutor(join(pastaLocal(), 'logs')),
    processosNaPasta
  })

  const jogador = new Jogador({
    pastaLocal: pastaLocal(),
    adaptador: (p) => adaptadorDe(p.adaptador),
    instalacao: (id) => instalador.obter(id),
    emOperacao: (id) => instalador.emOperacao(id),
    pastaJogo: async () => {
      const pasta = await prefs.pastaJogo()
      return pasta && (await validarPastaJogo(pasta)).valida ? pasta : null
    },
    hardware: obterHardware,
    opcoesSalvas: (id) => prefs.opcoesJogo(id),
    salvarOpcoes: (id, op) => prefs.definirOpcoesJogo(id, op),
    processosNaPasta,
    executar: criarExecutor(join(pastaLocal(), 'logs')),
    notificar: (sessao) => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.playUpdate, sessao)
      }
    }
  })
  ipcMain.handle(IpcChannels.getPlayInfo, async (_e, id: unknown) => {
    const projeto = projetoPorId(id)
    return {
      recursos: await jogador.recursos(projeto),
      padrao: await jogador.opcoesPadrao(projeto)
    }
  })
  ipcMain.handle(IpcChannels.play, (_e, id: unknown, opcoes: unknown) =>
    jogador.jogar(projetoPorId(id), lerOpcoesJogar(opcoes))
  )
  ipcMain.handle(IpcChannels.listPlaySessions, () => jogador.listar())
  ipcMain.handle(IpcChannels.configureProject, (_e, id: unknown) =>
    jogador.configurar(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.nvidiaShaderHeap, (_e, id: unknown) =>
    jogador.ajusteNvidia(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.openLogsFolder, async (_e, id: unknown) => {
    const erro = await shell.openPath(await jogador.pastaLogs(projetoPorId(id)))
    if (erro) throw new Error(erro)
  })
  ipcMain.handle(IpcChannels.zipLogs, async (_e, id: unknown) => {
    const r = await jogador.zipLogs(projetoPorId(id))
    if (r.ok && r.caminho) shell.showItemInFolder(r.caminho)
    return r
  })

  // O renderer só diz o projeto e a variante; URL, hash e pastas são resolvidos no main.
  ipcMain.handle(IpcChannels.listInstalls, () => instalador.listar(carregarCatalogo().projetos))
  ipcMain.handle(
    IpcChannels.installProject,
    (_e, id: unknown, varianteId: unknown, opcoes: unknown) => {
      if (typeof varianteId !== 'string') throw new Error('Variante inválida.')
      return instalador.instalar(projetoPorId(id), varianteId, lerOpcoesInstalar(opcoes))
    }
  )
  ipcMain.handle(IpcChannels.updateProject, (_e, id: unknown) =>
    instalador.atualizar(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.uninstallProject, (_e, id: unknown, opcoes: unknown) => {
    const apagarSaves =
      typeof opcoes === 'object' && opcoes !== null && 'apagarSaves' in opcoes
        ? opcoes.apagarSaves === true
        : false
    return instalador.desinstalar(projetoPorId(id), { apagarSaves })
  })
  ipcMain.handle(IpcChannels.openInstallFolder, async (_e, id: unknown) => {
    const inst = (await instalador.listar(carregarCatalogo().projetos)).find(
      (i) => i.projetoId === projetoPorId(id).id
    )
    if (!inst) throw new Error('Este projeto não está instalado.')
    const erro = await shell.openPath(inst.pasta)
    if (erro) throw new Error(erro)
  })
  ipcMain.handle(IpcChannels.pauseDownload, (_e, id: unknown) => downloads.pausar(idDownload(id)))
  ipcMain.handle(IpcChannels.resumeDownload, (_e, id: unknown) => downloads.retomar(idDownload(id)))
  ipcMain.handle(IpcChannels.cancelDownload, (_e, id: unknown) =>
    downloads.cancelar(idDownload(id))
  )
  ipcMain.handle(IpcChannels.listDownloads, () => downloads.listar())
}

/** Valida as opções de instalação vindas do renderer. */
function lerOpcoesInstalar(opcoes: unknown): OpcoesInstalar {
  if (typeof opcoes !== 'object' || opcoes === null) return {}
  const r: OpcoesInstalar = {}
  if ('tag' in opcoes && typeof opcoes.tag === 'string' && opcoes.tag) r.tag = opcoes.tag
  if ('componentes' in opcoes && Array.isArray(opcoes.componentes)) {
    r.componentes = opcoes.componentes.filter((c): c is string => typeof c === 'string')
  }
  return r
}

/** Valida console e modo vindos do renderer. */
function lerOpcoesJogar(opcoes: unknown): OpcoesJogar {
  if (typeof opcoes !== 'object' || opcoes === null) return {}
  const r: OpcoesJogar = {}
  if ('console' in opcoes && (opcoes.console === 'series-s' || opcoes.console === 'series-x'))
    r.console = opcoes.console
  if ('modo' in opcoes && (opcoes.modo === 'launcher' || opcoes.modo === 'direto'))
    r.modo = opcoes.modo
  return r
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
