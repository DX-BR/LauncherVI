import { appendFileSync, existsSync, mkdirSync, rmSync, statSync } from 'node:fs'
import { copyFile, readFile, rm, stat } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, resolve } from 'node:path'
import { app, BrowserWindow, dialog, ipcMain, net, shell } from 'electron'
import { autoUpdater, type Logger } from 'electron-updater'
import { IpcChannels, type AppInfo } from '@shared/api'
import type { Projeto } from '@shared/catalog'
import {
  IDIOMAS,
  VISUAIS_PROJETOS,
  type Configuracoes,
  type VisualProjetos
} from '@shared/configuracoes'
import type { BuscaPastaJogo, EscolhaPastaJogo, InfoHardware } from '@shared/hardware'
import {
  ARG_JOGAR,
  idiomaDoLocal,
  nomeAtalho,
  progressoBarra,
  projetoDoArgumento,
  tarefasJogar
} from './barraTarefas'
import { carregarCatalogo, carregarCatalogoMods, carregarSavesProntos } from './catalog'
import { GerenciadorMods } from './mods/mods'
import { ChecagemPc, exesDaPasta, type PastaUsada } from './checagem/checagem'
import { CORRECOES, type IdCorrecao } from '@shared/checagem'
import { DISCORD_CLIENT_ID, PresencaDiscord } from './discord'
import { Contador, URL_CONTADOR, URL_RELEASES } from './contador'
import { ObservacoesPlaca, pastaD3DSCache, pastasCachePlaca } from './instalacao/cacheGpu'
import { comOsMesmosDados, type OpcoesInstalar } from '@shared/instalacoes'
import { adaptadorDe } from './adaptadores'
import { Atualizador } from './atualizador'
import { ModoLeve, criarPrioridadeWindows, sistemaWindows } from './modoLeve'
import { downloadAtivo } from '@shared/downloads'
import { GerenciadorDownloads } from './download/gerenciador'
import { ClienteGitHub } from './github/cliente'
import { ClienteEspelho } from './github/espelho'
import { detectarHardware } from './hardware/detectar'
import { ArmazemEstado } from './instalacao/estado'
import { MedidorCache } from './instalacao/cache'
import { Instalador } from './instalacao/instalador'
import { ehPasta } from './instalacao/pastas'
import { criarExecutor, processosNaPasta } from './instalacao/processos'
import { Jogador } from './jogo/jogador'
import { PreparadorShaders } from './jogo/shaders'
import { ConfigJogo } from './jogo/configJogo'
import { PRESETS_JOGO, type MudancaJogo, type PresetJogo } from '@shared/settingsJogo'
import { THREADS_SHADERS, type OpcoesShaders, type ThreadsShaders } from '@shared/shaders'
import type { OpcoesJogar, SessaoJogo } from '@shared/jogo'
import { validarPastaJogo } from './pastaJogo'
import { procurarJogo } from './procurarJogo'
import { ConferidorJogo } from './conferenciaJogo'
import { ArmazemPreferencias } from './preferencias'
import type { FonteSaves } from '@shared/saves'
import { listarSaves, savesEmDados } from './saves/lerSaves'
import { dadosOutrosLaunchers, fontesOutrosLaunchers, savesEscolhidos } from './saves/saves'
import { baixarSavePronto } from './saves/savesProntos'
import { Servidores } from './servidores'
import { validarPastaInstalacao } from './pastaInstalacao'
import { listarVersoes, resumirProjeto } from './releases'

function createWindow(): void {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 1000,
    minHeight: 640,
    show: false,
    title: 'LauncherVI',
    autoHideMenuBar: true,
    backgroundColor: '#0e0818',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  win.once('ready-to-show', () => win.show())

  // Launcher leve durante a partida: depende do foco e de a janela estar minimizada.
  const janela = (): void =>
    modoLeve?.definirJanela({ focada: win.isFocused(), minimizada: win.isMinimized() })
  for (const evento of ['focus', 'blur', 'minimize', 'restore', 'show', 'hide'] as const)
    win.on(evento as 'focus', janela)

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

const ID_APP = 'com.dx.launchervi'

/** Projeto pedido pelo jump list ou por um atalho (`--jogar=<id>`), até a tela pegá-lo. */
let pedidoJogar: string | null = projetoDoArgumento(process.argv)

/** Partida no Discord (criada no registerIpc); ao fechar, limpa a presença. */
let presenca: PresencaDiscord | null = null

/** Contador de online (criado no registerIpc); ao fechar, manda "saí" antes de sair. */
let contador: Contador | null = null
/** Launcher leve enquanto o jogo roda (criado no registerIpc; a janela avisa foco e minimizar). */
let modoLeve: ModoLeve | null = null
/** Configurações do jogo: as mudanças guardadas com o jogo aberto são gravadas ao sair. */
let configJogoAberta: ConfigJogo | null = null

async function registerIpc(): Promise<void> {
  ipcMain.handle(IpcChannels.getAppInfo, (): AppInfo => ({
    name: app.getName(),
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node
  }))
  ipcMain.handle(IpcChannels.listProjects, async () => {
    const projetos = carregarCatalogo().projetos
    if (!projetos.some((p) => p.oculto)) return projetos
    // Projeto oculto some da loja, mas continua para quem já o instalou.
    const instalados = new Set((await instalador.listar(projetos)).map((i) => i.projetoId))
    return projetos.filter((p) => !p.oculto || instalados.has(p.id))
  })

  const prefs = new ArmazemPreferencias(join(app.getPath('userData'), 'preferencias.json'))
  // Só para desenvolvimento e CI: um token na variável sobe o limite de 60 consultas/h da API.
  const tokenDaVariavel = process.env['LAUNCHERVI_GITHUB_TOKEN'] || undefined
  const cliente = new ClienteGitHub({
    pastaCache: join(pastaLocal(), 'cache', 'github'),
    fetch: buscarNaRede,
    espelho: new ClienteEspelho({
      pastaCache: join(pastaLocal(), 'cache', 'espelho'),
      fetch: buscarNaRede
    }),
    ...(URL_RELEASES && { intermediario: URL_RELEASES }),
    ...(tokenDaVariavel && { token: tokenDaVariavel })
  })
  const pastaAppsPadrao = join(pastaLocal(), 'apps')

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

  const conferidor = new ConferidorJogo({
    arquivoCache: join(pastaLocal(), 'conferencia-jogo.json')
  })
  ipcMain.handle(IpcChannels.checkGameFiles, async () => {
    const pasta = await prefs.pastaJogo()
    if (!pasta || !(await validarPastaJogo(pasta)).valida) return null
    return conferidor.conferir(pasta)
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

  // Primeira execução guiada: uma busca por vez (um segundo pedido espera a mesma).
  let busca: Promise<BuscaPastaJogo> | null = null
  ipcMain.handle(IpcChannels.findGameFolders, () => {
    busca ??= (async () => {
      const r = await procurarJogo()
      const pastas = await Promise.all(r.achadas.map((p) => validarPastaJogo(p)))
      pastas.sort((a, b) => Number(b.valida) - Number(a.valida))
      return { pastas, pastasLidas: r.pastasLidas, tempoEsgotado: r.tempoEsgotado }
    })().finally(() => (busca = null))
    return busca
  })

  // ---- barra de tarefas: progresso no ícone (vermelho quando algo falhou e ninguém viu) ----
  const falhasNaoVistas = new Set<string>()
  const atualizarBarra = (): void => {
    const p = progressoBarra(downloads.listar(), falhasNaoVistas.size)
    for (const w of BrowserWindow.getAllWindows()) w.setProgressBar(p.valor, { mode: p.modo })
  }
  app.on('browser-window-focus', () => {
    if (!falhasNaoVistas.size) return
    falhasNaoVistas.clear()
    atualizarBarra()
  })

  const downloads: GerenciadorDownloads = new GerenciadorDownloads({
    fetch: buscarNaRede,
    notificar: (estado) => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.downloadUpdate, estado)
      }
      if (estado.fase === 'erro' && !BrowserWindow.getFocusedWindow())
        falhasNaoVistas.add(estado.id)
      else if (estado.fase !== 'erro') falhasNaoVistas.delete(estado.id)
      atualizarBarra()
      if (estado.fase === 'concluido') void atualizarJumpList()
    }
  })
  // ---- auto-update do próprio launcher ----
  const atualizador = new Atualizador({
    updater: autoUpdater,
    versaoAtual: app.getVersion(),
    // Só no app instalado pelo NSIS (com o desinstalador ao lado); no dev e na pasta win-unpacked, não.
    ativo:
      app.isPackaged &&
      existsSync(join(process.resourcesPath, 'app-update.yml')) &&
      existsSync(join(dirname(process.execPath), 'Uninstall LauncherVI.exe')),
    notificar: (estado) => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.launcherUpdate, estado)
      }
    },
    impedimento: () =>
      downloads.listar().some((d) => downloadAtivo(d.fase))
        ? 'Há downloads ou instalações em andamento. Espere terminarem para reiniciar o launcher.'
        : null
  })
  autoUpdater.logger = criarLog(join(pastaLocal(), 'logs', 'atualizacao.log'))
  atualizador.iniciar()
  ipcMain.handle(IpcChannels.getLauncherUpdate, () => atualizador.obter())
  ipcMain.handle(IpcChannels.checkLauncherUpdate, () => atualizador.verificar())
  ipcMain.handle(IpcChannels.installLauncherUpdate, () => atualizador.reiniciar())

  const idDownload = (id: unknown): string => {
    if (typeof id !== 'string') throw new Error('Download inválido.')
    return id
  }

  const logLauncher = criarLog(join(pastaLocal(), 'logs', 'launcher.log'))
  const instalador: Instalador = new Instalador({
    pastaLocal: pastaLocal(),
    pastaInstalacao: async () => (await prefs.pastaInstalacao()) ?? pastaAppsPadrao,
    estado: new ArmazemEstado(join(pastaLocal(), 'state.json')),
    downloads,
    adaptador: (p) => adaptadorDe(p.adaptador),
    projetos: () => carregarCatalogo().projetos,
    resumir: async (p, tag) =>
      resumirProjeto(cliente, p, await prefs.incluirPreRelease(p.id), tag ? { tag } : {}),
    pastaJogo: async () => {
      const pasta = await prefs.pastaJogo()
      return pasta && (await validarPastaJogo(pasta)).valida ? pasta : null
    },
    gpu: async () => (await obterHardware()).gpuPrincipal?.fabricante ?? null,
    executar: criarExecutor(join(pastaLocal(), 'logs')),
    processosNaPasta,
    jogoAberto: (id): boolean =>
      comOsMesmosDados(id).some(
        (x) =>
          jogador.listar().some((s) => s.projetoId === x && s.fase === 'rodando') ||
          preparador.preparando(x)
      ),
    registrar: (linha) => logLauncher.info(linha),
    cachesGpu: {
      d3d: pastaD3DSCache(),
      placa: pastasCachePlaca(),
      observacoes: new ObservacoesPlaca(join(pastaLocal(), 'cache-placa.json'))
    }
  })
  // Cache do DirectX de versões que já não existem (de antes desta limpeza existir, ou que ficou
  // em uso): uma passada ao abrir, sem atrasar a janela.
  void instalador.limparCachesGpuOrfaos(carregarCatalogo().projetos.map((p) => p.id))

  const medidorCache = new MedidorCache({ gpu: (inst) => instalador.cacheGpu(inst) })

  // ---- checagem do PC: só leitura ao abrir; as correções só com o clique do usuário ----
  const pastaJogoValida = async (): Promise<string | null> => {
    const pasta = await prefs.pastaJogo()
    return pasta && (await validarPastaJogo(pasta)).valida ? pasta : null
  }
  const pastasInstaladas = async (): Promise<string[]> =>
    (await instalador.listar(carregarCatalogo().projetos))
      .filter((i) => !i.pastaAusente)
      .map((i) => i.pasta)
  const checagem = new ChecagemPc({
    hardware: obterHardware,
    pastas: async () => {
      const jogo = await pastaJogoValida()
      const lista: PastaUsada[] = jogo ? [{ caminho: jogo, uso: 'jogo' }] : []
      lista.push({
        caminho: (await prefs.pastaInstalacao()) ?? pastaAppsPadrao,
        uso: 'projetos'
      })
      for (const p of await pastasInstaladas()) lista.push({ caminho: p, uso: 'projetos' })
      return lista
    },
    exes: async () => {
      const jogo = await pastaJogoValida()
      const exes = (await Promise.all((await pastasInstaladas()).map((p) => exesDaPasta(p)))).flat()
      if (jogo) exes.push(join(jogo, 'game_scarlett_master.exe'))
      return exes
    },
    registrar: (linha) => logLauncher.info(linha)
  })
  void checagem.ler().catch((e: unknown) => logLauncher.error(`checagem do PC: ${String(e)}`))
  ipcMain.handle(IpcChannels.checkPc, (_e, opcoes: unknown) =>
    checagem.ler(
      typeof opcoes === 'object' && opcoes !== null && 'forcar' in opcoes && opcoes.forcar === true
    )
  )
  ipcMain.handle(IpcChannels.fixPc, (_e, ids: unknown) => {
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      !ids.every((i) => (CORRECOES as readonly unknown[]).includes(i))
    )
      throw new Error('Correção desconhecida.')
    return checagem.corrigir([...new Set(ids as IdCorrecao[])])
  })

  // ---- contador de jogadores online ----
  contador = new Contador({
    url: URL_CONTADOR,
    id: await prefs.idContador(),
    fetch: buscarNaRede,
    notificar: (conta) => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.onlineUpdate, conta)
      }
    }
  })
  if (await prefs.contadorOnline()) contador.ligar()
  ipcMain.handle(IpcChannels.getOnlineCount, () => contador?.conta() ?? null)

  const jogador: Jogador = new Jogador({
    temMods: (p) => gerenciadorMods.temMods(p),
    pastaLocal: pastaLocal(),
    adaptador: (p) => adaptadorDe(p.adaptador),
    instalacao: (id) => instalador.obter(id),
    emOperacao: (id) => instalador.emOperacao(id),
    preparando: (id): boolean => preparador.preparando(id),
    pastaJogo: async () => {
      const pasta = await prefs.pastaJogo()
      return pasta && (await validarPastaJogo(pasta)).valida ? pasta : null
    },
    hardware: obterHardware,
    opcoesSalvas: (id) => prefs.opcoesJogo(id),
    salvarOpcoes: (id, op) => prefs.definirOpcoesJogo(id, op),
    processosNaPasta,
    executar: criarExecutor(join(pastaLocal(), 'logs')),
    devagar: () => modoLeve?.leve ?? false,
    notificar: (sessao) => {
      // A partida mexe no cache: a próxima medição não pode vir de antes dela.
      medidorCache.invalidar(sessao.projetoId)
      // Fim da partida: anota os grupos do cache da placa (AMD/Intel) que ela alterou.
      if (sessao.fase !== 'rodando' && sessao.encerradoEm)
        void instalador
          .observarPartida(
            sessao.projetoId,
            Date.parse(sessao.iniciadoEm),
            Date.parse(sessao.encerradoEm)
          )
          .then(() => medidorCache.invalidar(sessao.projetoId))
      // Só o launcher do projeto aberto, sem o jogo, não conta como jogando.
      // Fim da partida: grava as configurações do jogo guardadas enquanto ele estava aberto.
      if (sessao.fase !== 'rodando') void configJogo.aoFecharJogo(sessao.projetoId)
      const jogando = jogador.listar().find((s) => s.fase === 'rodando' && s.noJogo !== false)
      contador?.definirJogo(jogando?.projetoId ?? null)
      void atualizarPresenca(jogando ?? null)
      modoLeve?.definirJogando(!!jogando)
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.playUpdate, sessao)
      }
    }
  })
  // ---- launcher leve durante a partida (prioridade, EcoQoS, animações, buscas, memória) ----
  const logLeve = criarLog(join(pastaLocal(), 'logs', 'modo-leve.log'))
  modoLeve = new ModoLeve({
    processos: () =>
      app.getAppMetrics().map((m) => ({ pid: m.pid, principal: m.pid === process.pid })),
    prioridade: criarPrioridadeWindows(),
    sistema: sistemaWindows,
    aoMudar: (leve) => {
      atualizador.pausar(leve)
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IpcChannels.lightMode, leve)
    },
    medir: () => {
      const m = app.getAppMetrics()
      return {
        cpu: m.reduce((t, x) => t + x.cpu.percentCPUUsage, 0),
        ramMb: m.reduce((t, x) => t + x.memory.workingSetSize, 0) / 1024
      }
    },
    registrar: (linha) => logLeve.info(linha)
  })
  modoLeve.definirAtivo(await prefs.launcherLeve())
  ipcMain.handle(IpcChannels.getLightMode, () => modoLeve?.leve ?? false)
  // ---- preparar shaders (estado do cache, preparação com progresso, Parar) ----
  const preparador: PreparadorShaders = new PreparadorShaders({
    pastaLocal: pastaLocal(),
    adaptador: (p) => adaptadorDe(p.adaptador),
    instalacao: (id) => instalador.obter(id),
    emOperacao: (id) => instalador.emOperacao(id),
    jogando: (id): boolean =>
      jogador.listar().some((s) => s.projetoId === id && s.fase === 'rodando'),
    processosNaPasta,
    pastaJogo: pastaJogoValida,
    console: async (p) => (await jogador.opcoesPadrao(p)).console ?? 'series-s',
    jogado: async (id) => !!(await prefs.ultimaPartida())[id],
    prefs: (id) => prefs.shaders(id),
    salvarPrefs: (id, p) => prefs.definirShaders(id, p),
    notificar: (andamento) => {
      // A preparação mexe no cache: a próxima medição não pode vir de antes dela.
      medidorCache.invalidar(andamento.projetoId)
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.shadersUpdate, andamento)
      }
    }
  })
  ipcMain.handle(IpcChannels.getShaders, (_e, id: unknown) => preparador.info(projetoPorId(id)))
  ipcMain.handle(IpcChannels.prepareShaders, (_e, id: unknown) =>
    preparador.preparar(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.stopShaders, (_e, id: unknown) => preparador.parar(projetoPorId(id)))
  ipcMain.handle(IpcChannels.forceStopShaders, (_e, id: unknown) =>
    preparador.forcarParada(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.setShaderOptions, (_e, id: unknown, opcoes: unknown) =>
    preparador.definirOpcoes(projetoPorId(id), lerOpcoesShaders(opcoes))
  )

  // ---- configurações do jogo (settings.ini) ----
  const configJogo: ConfigJogo = new ConfigJogo({
    pastaLocal: pastaLocal(),
    adaptador: (p) => adaptadorDe(p.adaptador),
    instalacao: (id) => instalador.obter(id),
    jogando: (id): boolean =>
      jogador.listar().some((s) => s.projetoId === id && s.fase === 'rodando'),
    notificar: (id) => {
      for (const w of BrowserWindow.getAllWindows()) {
        w.webContents.send(IpcChannels.gameSettingsUpdate, id)
      }
    },
    registrar: (linha) => logLauncher.info(linha)
  })
  configJogoAberta = configJogo
  ipcMain.handle(IpcChannels.getGameSettings, (_e, id: unknown) =>
    configJogo.info(projetoPorId(id))
  )
  ipcMain.handle(
    IpcChannels.setGameSettings,
    (_e, id: unknown, mudancas: unknown, preset: unknown) =>
      configJogo.gravar(projetoPorId(id), lerMudancasJogo(mudancas), lerPresetJogo(preset))
  )
  ipcMain.handle(IpcChannels.undoGameSettingsPreset, (_e, id: unknown) =>
    configJogo.desfazer(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.discardGameSettings, (_e, id: unknown) =>
    configJogo.descartarPendentes(projetoPorId(id))
  )

  // ---- Discord: "<projeto> <versão>" com cronômetro desde que o jogo abriu ----
  presenca = new PresencaDiscord({
    clientId: DISCORD_CLIENT_ID,
    registrar: (linha) => logLauncher.info(linha)
  })
  presenca.ligar(await prefs.discord())
  /** Quando cada partida passou a contar como jogando (chave: projeto + início da sessão). */
  let inicioJogando: { chave: string; quando: number } | null = null
  async function atualizarPresenca(s: SessaoJogo | null): Promise<void> {
    if (!s) {
      inicioJogando = null
      presenca?.definir(null)
      return
    }
    const chave = `${s.projetoId} ${s.iniciadoEm}`
    if (inicioJogando?.chave !== chave) inicioJogando = { chave, quando: Date.now() }
    const quando = inicioJogando.quando
    const projeto = carregarCatalogo().projetos.find((p) => p.id === s.projetoId)
    const inst = await instalador.obter(s.projetoId).catch(() => null)
    // A partida pode ter mudado enquanto lia a instalação.
    if (inicioJogando?.chave !== chave) return
    presenca?.definir({
      projeto: projeto?.nome ?? s.projetoId,
      versao: inst?.tag ?? '',
      inicio: quando
    })
  }

  ipcMain.handle(IpcChannels.getPlayInfo, async (_e, id: unknown) => {
    const projeto = projetoPorId(id)
    return {
      recursos: await jogador.recursos(projeto),
      padrao: await jogador.opcoesPadrao(projeto)
    }
  })
  ipcMain.handle(IpcChannels.play, async (_e, id: unknown, opcoes: unknown) => {
    const projeto = projetoPorId(id)
    // "Preparar sozinho antes de jogar" ligado e versão nova: prepara antes (falha não impede).
    await preparador.prepararAntesDeJogar(projeto)
    // Backup dos saves, se mudaram desde o último (etapa 9.3). Falha não impede de jogar.
    const jaRodando = jogador
      .listar()
      .some((s) => s.projetoId === projeto.id && s.fase === 'rodando')
    if (!jaRodando && (await prefs.backupAntesDeJogar()))
      await instalador
        .backupAntesDeJogar(projeto)
        .then((b) => b && logLauncher.info(`backup antes de jogar ${projeto.id}: ${b}`))
        .catch((e: unknown) =>
          logLauncher.info(
            `backup antes de jogar ${projeto.id}: ${e instanceof Error ? e.message : String(e)}`
          )
        )
    const sessao = await jogador.jogar(projeto, lerOpcoesJogar(opcoes))
    if (sessao.fase === 'rodando')
      void prefs
        .registrarPartida(projeto.id, sessao.iniciadoEm)
        .then(atualizarJumpList)
        .catch(() => undefined)
    return sessao
  })

  // ---- jump list e atalhos: "Jogar <projeto>" abre o launcher com --jogar=<id> ----
  const argumentosJogar = (id: string): string[] =>
    app.isPackaged ? [`${ARG_JOGAR}${id}`] : [app.getAppPath(), `${ARG_JOGAR}${id}`]
  const linhaArgs = (args: string[]): string =>
    args.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '')}"` : a)).join(' ')
  async function atualizarJumpList(): Promise<void> {
    if (process.platform !== 'win32') return
    try {
      const projetos = carregarCatalogo().projetos
      const ids = new Set((await instalador.listar(projetos)).map((i) => i.projetoId))
      const idioma = (await prefs.idioma()) ?? idiomaDoLocal(app.getLocale())
      const tarefas = tarefasJogar(
        projetos.filter((p) => ids.has(p.id)),
        await prefs.ultimaPartida(),
        idioma
      )
      app.setUserTasks(
        tarefas.map((t) => ({
          program: process.execPath,
          arguments: linhaArgs(argumentosJogar(t.projetoId)),
          iconPath: process.execPath,
          iconIndex: 0,
          title: t.titulo,
          description: t.descricao
        }))
      )
    } catch (e) {
      logLauncher.info(`jump list: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
  void atualizarJumpList()
  ipcMain.handle(IpcChannels.takeShortcutPlay, () => {
    const id = pedidoJogar
    pedidoJogar = null
    return id && carregarCatalogo().projetos.some((p) => p.id === id) ? id : null
  })
  ipcMain.handle(IpcChannels.createDesktopShortcut, (_e, id: unknown) => {
    const projeto = projetoPorId(id)
    const caminho = join(app.getPath('desktop'), nomeAtalho(projeto.nome))
    const ok = shell.writeShortcutLink(caminho, 'create', {
      target: process.execPath,
      args: linhaArgs(argumentosJogar(projeto.id)),
      description: `Jogar ${projeto.nome} pelo LauncherVI`,
      icon: process.execPath,
      iconIndex: 0,
      appUserModelId: ID_APP
    })
    return ok
      ? { ok: true, mensagem: 'Atalho criado na área de trabalho.', caminho }
      : { ok: false, mensagem: 'Não deu para criar o atalho na área de trabalho.' }
  })
  ipcMain.handle(IpcChannels.listPlaySessions, () => jogador.listar())

  // ---- servidores multiplayer (AmericasM) ----
  const servidores = new Servidores({
    fetch: buscarNaRede,
    // Rejeita quando nenhum programa está registrado para o protocolo.
    instalado: () =>
      app.getApplicationInfoForProtocol('americasm://').then(
        (info) => existsSync(info.path),
        () => false
      ),
    abrir: (link) => shell.openExternal(link),
    jogando: () => jogador.listar().some((s) => s.fase === 'rodando')
  })
  ipcMain.handle(IpcChannels.getServers, (_e, opcoes: unknown) => {
    const forcar =
      typeof opcoes === 'object' && opcoes !== null && 'forcar' in opcoes && opcoes.forcar === true
    return servidores.listar({ forcar })
  })
  ipcMain.handle(IpcChannels.joinServer, (_e, id: unknown) => servidores.entrar(id))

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
  ipcMain.handle(IpcChannels.closeGame, (_e, id: unknown) => jogador.fecharJogo(projetoPorId(id)))
  ipcMain.handle(IpcChannels.forceCloseGame, (_e, id: unknown) =>
    jogador.forcarFechar(projetoPorId(id))
  )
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
    const marcada = (chave: string): boolean =>
      typeof opcoes === 'object' &&
      opcoes !== null &&
      (opcoes as Record<string, unknown>)[chave] === true
    const projeto = projetoPorId(id)
    return instalador
      .desinstalar(projeto, {
        apagarSaves: marcada('apagarSaves'),
        apagarCache: marcada('apagarCache')
      })
      .finally(() => {
        medidorCache.invalidar(projeto.id)
        void atualizarJumpList()
      })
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

  // ---- versões, reparo e backups ----
  ipcMain.handle(IpcChannels.listVersions, (_e, id: unknown, opcoes: unknown) => {
    const forcar =
      typeof opcoes === 'object' && opcoes !== null && 'forcar' in opcoes && opcoes.forcar === true
    return listarVersoes(cliente, projetoPorId(id), { forcar })
  })
  ipcMain.handle(IpcChannels.getRelease, (_e, id: unknown, tag: unknown) => {
    if (typeof tag !== 'string' || !tag) throw new Error('Versão inválida.')
    return resumirProjeto(cliente, projetoPorId(id), true, { tag })
  })
  ipcMain.handle(
    IpcChannels.changeVersion,
    (_e, id: unknown, varianteId: unknown, tag: unknown) => {
      if (typeof varianteId !== 'string') throw new Error('Variante inválida.')
      if (typeof tag !== 'string' || !tag) throw new Error('Versão inválida.')
      return instalador.trocarVersao(projetoPorId(id), varianteId, tag)
    }
  )
  ipcMain.handle(IpcChannels.repairProject, (_e, id: unknown) =>
    instalador.reparar(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.rollbackVersion, (_e, id: unknown) =>
    instalador.voltarVersao(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.unskipVersion, (_e, id: unknown) =>
    instalador.naoPularVersao(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.listBackups, (_e, id: unknown) =>
    instalador.backups(projetoPorId(id).id)
  )
  ipcMain.handle(IpcChannels.backupNow, (_e, id: unknown) =>
    instalador.backupAgora(projetoPorId(id))
  )
  ipcMain.handle(IpcChannels.openBackupFolder, async (_e, id: unknown, nome: unknown) => {
    const lista = await instalador.backups(projetoPorId(id).id)
    if (lista.length === 0) throw new Error('Este projeto ainda não tem backups.')
    // Só pastas da lista: o renderer não escolhe caminhos.
    const alvo =
      typeof nome === 'string'
        ? lista.find((b) => b.nome === nome)?.pasta
        : dirname(lista[0]!.pasta)
    if (!alvo) throw new Error('Backup não encontrado.')
    const erro = await shell.openPath(alvo)
    if (erro) throw new Error(erro)
  })

  // ---- mods da pasta mods do larp (etapa 12) ----
  const jogandoProjeto = (id: string): boolean =>
    jogador.listar().some((s) => s.projetoId === id && s.fase === 'rodando')
  const gerenciadorMods: GerenciadorMods = new GerenciadorMods({
    pastaLocal: pastaLocal(),
    catalogo: carregarCatalogoMods,
    adaptador: (p) => adaptadorDe(p.adaptador),
    instalacao: (id) => instalador.obter(id),
    ocupado: (id) =>
      jogandoProjeto(id)
        ? 'Feche o jogo antes de mexer nos mods.'
        : instalador.emOperacao(id)
          ? 'Espere a operação em andamento (download ou instalação) terminar.'
          : preparador.preparando(id)
            ? 'Espere a preparação dos shaders terminar.'
            : null,
    releases: async (repo, forcar) => {
      const r = await cliente.listarReleases(repo, { forcar })
      return { releases: r.releases, ...(r.aviso && { aviso: r.aviso }) }
    },
    tamanhoDoAsset: (url) => cliente.tamanhoDoAsset(url),
    semMods: (p) => jogador.aceitaSemMods(p),
    projetos: () => carregarCatalogo().projetos,
    fetch: buscarNaRede,
    registrar: (linha) => logLauncher.info(linha)
  })
  ipcMain.handle(IpcChannels.getMods, (_e, id: unknown, opcoes: unknown) => {
    const forcar =
      typeof opcoes === 'object' && opcoes !== null && 'forcar' in opcoes && opcoes.forcar === true
    return gerenciadorMods.info(projetoPorId(id), { forcar })
  })
  ipcMain.handle(IpcChannels.getModsOverview, (_e, opcoes: unknown) => {
    const forcar =
      typeof opcoes === 'object' && opcoes !== null && 'forcar' in opcoes && opcoes.forcar === true
    return gerenciadorMods.visao({ forcar })
  })
  ipcMain.handle(IpcChannels.installMod, (_e, id: unknown, modId: unknown) =>
    gerenciadorMods.instalar(projetoPorId(id), modId)
  )
  ipcMain.handle(IpcChannels.setModEnabled, (_e, id: unknown, modId: unknown, ligado: unknown) => {
    if (typeof ligado !== 'boolean') throw new Error('Valor inválido para ligar o mod.')
    return gerenciadorMods.ligar(projetoPorId(id), modId, ligado)
  })
  ipcMain.handle(IpcChannels.removeMod, (_e, id: unknown, modId: unknown) =>
    gerenciadorMods.remover(projetoPorId(id), modId)
  )
  ipcMain.handle(IpcChannels.openModsFolder, async (_e, id: unknown) => {
    const erro = await shell.openPath(await gerenciadorMods.pastaParaAbrir(projetoPorId(id)))
    if (erro) throw new Error(erro)
  })

  // ---- saves entre projetos (etapa 9) ----
  ipcMain.handle(IpcChannels.listSaves, (_e, id: unknown) => instalador.saves(projetoPorId(id)))
  ipcMain.handle(IpcChannels.openSavesFolder, async (_e, id: unknown) => {
    const pasta = await instalador.pastaSaves(projetoPorId(id))
    if (!pasta) throw new Error('Este projeto não está instalado.')
    if (!(await ehPasta(pasta)))
      throw new Error(`A pasta ${pasta} ainda não existe (o jogo cria no primeiro save).`)
    const erro = await shell.openPath(pasta)
    if (erro) throw new Error(erro)
  })
  /** .zip ou pasta escolhidos pelo usuário (um por vez; o .zip fica extraído em tmp\saves). */
  let escolhida: { id: string; pasta: string; rotulo: string } | null = null
  const tmpSaves = join(pastaLocal(), 'tmp', 'saves')
  const limparEscolhida = async (): Promise<void> => {
    escolhida = null
    await rm(tmpSaves, { recursive: true, force: true }).catch(() => undefined)
  }
  ipcMain.handle(IpcChannels.listSaveSources, async (_e, id: unknown) => {
    const destino = projetoPorId(id)
    const fontes: FonteSaves[] = []
    const vistas: string[] = []
    const projetos = carregarCatalogo().projetos
    const propria = await instalador.pastaSaves(destino)
    for (const p of projetos) {
      const pasta = await instalador.pastaSaves(p)
      if (!pasta) continue
      vistas.push(pasta)
      // O VODKA e o Vodka Continued dividem os saves: um não é origem para o outro.
      if (p.id === destino.id || (propria && resolve(pasta) === resolve(propria))) continue
      const saves = await listarSaves(pasta)
      if (saves.length)
        fontes.push({ id: `projeto:${p.id}`, tipo: 'projeto', rotulo: p.nome, pasta, saves })
    }
    // Pastas iguais à de um projeto (o VODKA usa a do vodka-launcher) não repetem.
    fontes.push(...(await fontesOutrosLaunchers(vistas)))
    return fontes
  })
  ipcMain.handle(IpcChannels.chooseSaveSource, async (e, tipo: unknown) => {
    if (tipo !== 'zip' && tipo !== 'pasta') throw new Error('Tipo inválido.')
    const janela = BrowserWindow.fromWebContents(e.sender)
    const opcoes: Electron.OpenDialogOptions =
      tipo === 'zip'
        ? {
            title: 'Escolha o .zip com os saves',
            properties: ['openFile'],
            filters: [{ name: 'Zip', extensions: ['zip'] }]
          }
        : {
            title: 'Escolha a pasta com os saves (a instalação de um projeto ou a pasta saves)',
            properties: ['openDirectory']
          }
    const r = janela
      ? await dialog.showOpenDialog(janela, opcoes)
      : await dialog.showOpenDialog(opcoes)
    const caminho = r.filePaths[0]
    if (r.canceled || !caminho) return null
    await limparEscolhida()
    const pasta = await savesEscolhidos(caminho, tmpSaves)
    const id = `escolhida:${Date.now()}`
    escolhida = { id, pasta, rotulo: basename(caminho) }
    const fonte: FonteSaves = {
      id,
      tipo: 'escolhida',
      rotulo: escolhida.rotulo,
      pasta,
      saves: await listarSaves(pasta)
    }
    return fonte
  })
  ipcMain.handle(IpcChannels.copySaves, async (_e, id: unknown, fonteId: unknown) => {
    const destino = projetoPorId(id)
    if (typeof fonteId !== 'string') throw new Error('Origem dos saves inválida.')
    // Só origens que o main conhece: o renderer não escolhe caminhos.
    let origem: { pasta: string; rotulo: string } | null = null
    const [tipo, chave = ''] = fonteId.split(/:(.*)/s)
    if (tipo === 'projeto') {
      const p = projetoPorId(chave)
      if (p.id === destino.id) throw new Error('A origem e o destino são o mesmo projeto.')
      const pasta = await instalador.pastaSaves(p)
      if (pasta) origem = { pasta, rotulo: p.nome }
    } else if (tipo === 'launcher') {
      const l = dadosOutrosLaunchers().find((x) => x.id === chave)
      if (l) origem = { pasta: savesEmDados(l.dados), rotulo: l.rotulo }
    } else if (tipo === 'escolhida' && escolhida?.id === fonteId) origem = escolhida
    if (!origem) throw new Error('Origem dos saves desconhecida; escolha de novo.')
    const r = await instalador.copiarSaves(destino, origem.pasta, origem.rotulo)
    if (tipo === 'escolhida') await limparEscolhida()
    return r
  })
  ipcMain.handle(IpcChannels.listReadySaves, () => carregarSavesProntos().saves)
  ipcMain.handle(IpcChannels.useReadySave, async (_e, id: unknown, saveId: unknown) => {
    const destino = projetoPorId(id)
    const s = carregarSavesProntos().saves.find((x) => x.id === saveId)
    if (!s) throw new Error('Save pronto desconhecido.')
    const tmp = join(pastaLocal(), 'tmp', 'save-pronto')
    try {
      const pasta = await baixarSavePronto(s, tmp)
      return await instalador.copiarSaves(destino, pasta, s.nome, { manterConfiguracoes: true })
    } finally {
      await rm(tmp, { recursive: true, force: true }).catch(() => undefined)
    }
  })
  ipcMain.handle(IpcChannels.startSavesFromZero, (_e, id: unknown) =>
    instalador.zerarSaves(projetoPorId(id))
  )

  // ---- cache e espaço ----
  ipcMain.handle(IpcChannels.clearCache, async (_e, id: unknown, caminhos: unknown) => {
    const projeto = projetoPorId(id)
    if (
      caminhos !== undefined &&
      (!Array.isArray(caminhos) || !caminhos.every((c) => typeof c === 'string'))
    )
      throw new Error('Pastas de cache inválidas.')
    return (
      instalador
        .limparCache(projeto, caminhos as string[] | undefined)
        // O VODKA e o Vodka Continued dividem a mesma pasta de cache.
        .finally(() => medidorCache.invalidarTodos())
    )
  })
  ipcMain.handle(IpcChannels.clearGpuCache, async (_e, id: unknown, tipo: unknown) => {
    const projeto = projetoPorId(id)
    if (tipo !== 'directx' && tipo !== 'placa') throw new Error('Cache inválido.')
    return instalador.limparCacheGpu(projeto, tipo).finally(() => medidorCache.invalidarTodos())
  })
  ipcMain.handle(IpcChannels.openCacheFolder, async (_e, id: unknown, caminho: unknown) => {
    const projeto = projetoPorId(id)
    const inst = await instalador.obter(projeto.id)
    if (!inst) throw new Error('Este projeto não está instalado.')
    const declaradas = await adaptadorDe(projeto.adaptador).pastasCache(inst.pasta)
    const pasta =
      typeof caminho === 'string'
        ? declaradas.find((p) => p.caminho.toLowerCase() === caminho.toLowerCase())
        : undefined
    if (!pasta) throw new Error('Pasta de cache desconhecida.')
    if (!(await ehPasta(pasta.caminho)))
      throw new Error(
        `A pasta ${pasta.caminho} ainda não existe (o jogo cria na primeira partida).`
      )
    const erro = await shell.openPath(pasta.caminho)
    if (erro) throw new Error(erro)
  })
  ipcMain.handle(IpcChannels.getCacheInfo, async (_e, id: unknown, opcoes: unknown) => {
    const projeto = projetoPorId(id)
    const forcar =
      typeof opcoes === 'object' && opcoes !== null && 'forcar' in opcoes && opcoes.forcar === true
    const inst = await instalador.obter(projeto.id)
    if (!inst) throw new Error('Este projeto não está instalado.')
    const ad = adaptadorDe(projeto.adaptador)
    return medidorCache.info(
      inst,
      {
        pastasCache: (pasta) => ad.pastasCache(pasta),
        cacheFicaAoDesinstalar: (cache, pastas) =>
          instalador.motivoCacheFica(projeto.id, ad, cache, pastas)
      },
      { forcar }
    )
  })
  ipcMain.handle(IpcChannels.getStorageInfo, () =>
    instalador.armazenamento(carregarCatalogo().projetos.map((p) => p.id))
  )
  ipcMain.handle(IpcChannels.deleteAbandonedDownloads, () =>
    instalador.apagarDownloadsAbandonados()
  )
  ipcMain.handle(IpcChannels.deletePreviousVersion, (_e, id: unknown) => {
    const projeto = projetoPorId(id)
    return instalador
      .apagarVersaoAnterior(projeto)
      .finally(() => medidorCache.invalidar(projeto.id))
  })
  ipcMain.handle(IpcChannels.openLauncherFolder, async () => {
    const erro = await shell.openPath(pastaLocal())
    if (erro) throw new Error(erro)
  })

  // ---- configurações ----
  const configuracoes = async (): Promise<Configuracoes> => {
    const dados = await prefs.obter()
    return {
      idioma: dados.idioma ?? null,
      visualProjetos: dados.visualProjetos ?? 'grade',
      pastaInstalacao: dados.pastaInstalacao ?? pastaAppsPadrao,
      pastaInstalacaoPadrao: !dados.pastaInstalacao,
      preReleasePadrao: dados.preReleasePadrao,
      temFundo: !!dados.fundo,
      contadorOnline: dados.contadorOnline ?? true,
      contadorDisponivel: !!URL_CONTADOR,
      discord: dados.discord ?? true,
      discordDisponivel: !!DISCORD_CLIENT_ID,
      backupAntesDeJogar: dados.backupAntesDeJogar ?? true,
      launcherLeve: dados.launcherLeve ?? true,
      guiaPendente: !dados.guiaVisto
    }
  }
  ipcMain.handle(IpcChannels.getSettings, configuracoes)
  ipcMain.handle(IpcChannels.setLanguage, async (_e, idioma: unknown) => {
    if (idioma !== null && !IDIOMAS.includes(idioma as (typeof IDIOMAS)[number]))
      throw new Error('Idioma inválido.')
    await prefs.definirIdioma(idioma as (typeof IDIOMAS)[number] | null)
    void atualizarJumpList()
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.setProjectsView, async (_e, visual: unknown) => {
    if (!VISUAIS_PROJETOS.includes(visual as VisualProjetos)) throw new Error('Visual inválido.')
    await prefs.definirVisualProjetos(visual as VisualProjetos)
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.setPreReleaseAll, async (_e, ativo: unknown) => {
    if (typeof ativo !== 'boolean') throw new Error('Valor inválido para versões de teste.')
    await prefs.definirPreReleasePadrao(ativo)
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.setOnlineCounter, async (_e, ativo: unknown) => {
    if (typeof ativo !== 'boolean') throw new Error('Valor inválido para o contador online.')
    await prefs.definirContadorOnline(ativo)
    if (ativo) contador?.ligar()
    else await contador?.desligar()
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.setDiscord, async (_e, ativo: unknown) => {
    if (typeof ativo !== 'boolean') throw new Error('Valor inválido para o Discord.')
    await prefs.definirDiscord(ativo)
    presenca?.ligar(ativo)
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.setBackupBeforePlay, async (_e, ativo: unknown) => {
    if (typeof ativo !== 'boolean') throw new Error('Valor inválido para o backup antes de jogar.')
    await prefs.definirBackupAntesDeJogar(ativo)
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.setLightMode, async (_e, ativo: unknown) => {
    if (typeof ativo !== 'boolean') throw new Error('Valor inválido para o launcher leve.')
    await prefs.definirLauncherLeve(ativo)
    modoLeve?.definirAtivo(ativo)
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.setGuideDone, async (_e, feito: unknown) => {
    if (typeof feito !== 'boolean') throw new Error('Valor inválido para a primeira execução.')
    await prefs.definirGuiaVisto(feito)
    return configuracoes()
  })
  ipcMain.handle(IpcChannels.chooseInstallFolder, async (e) => {
    const janela = BrowserWindow.fromWebContents(e.sender)
    const opcoes: Electron.OpenDialogOptions = {
      title: 'Escolha a pasta onde os projetos serão instalados',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: (await prefs.pastaInstalacao()) ?? pastaAppsPadrao
    }
    const r = janela
      ? await dialog.showOpenDialog(janela, opcoes)
      : await dialog.showOpenDialog(opcoes)
    const pasta = r.filePaths[0]
    if (r.canceled || !pasta) return { cancelado: true, configuracoes: await configuracoes() }
    const normal = await validarPastaInstalacao(pasta)
    await prefs.definirPastaInstalacao(normal === pastaAppsPadrao ? null : normal)
    return { cancelado: false, configuracoes: await configuracoes() }
  })
  ipcMain.handle(IpcChannels.resetInstallFolder, async () => {
    await prefs.definirPastaInstalacao(null)
    return configuracoes()
  })
  // ---- imagem de fundo ----
  const TIPOS_IMAGEM: Record<string, string> = {
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp'
  }
  const LIMITE_FUNDO = 15 * 1024 * 1024
  ipcMain.handle(IpcChannels.getBackground, async () => {
    const arquivo = await prefs.fundo()
    const tipo = arquivo && TIPOS_IMAGEM[extname(arquivo).toLowerCase()]
    if (!arquivo || !tipo) return null
    try {
      return `data:${tipo};base64,${(await readFile(arquivo)).toString('base64')}`
    } catch {
      return null // apagada por fora: volta ao fundo padrão
    }
  })
  ipcMain.handle(IpcChannels.chooseBackground, async (e) => {
    const janela = BrowserWindow.fromWebContents(e.sender)
    const opcoes: Electron.OpenDialogOptions = {
      title: 'Escolha uma imagem de fundo',
      properties: ['openFile'],
      filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]
    }
    const r = janela
      ? await dialog.showOpenDialog(janela, opcoes)
      : await dialog.showOpenDialog(opcoes)
    const origem = r.filePaths[0]
    if (r.canceled || !origem) return { cancelado: true, configuracoes: await configuracoes() }
    const ext = extname(origem).toLowerCase()
    if (!TIPOS_IMAGEM[ext]) throw new Error('Use uma imagem PNG, JPG ou WebP.')
    if ((await stat(origem)).size > LIMITE_FUNDO)
      throw new Error('Imagem grande demais (máximo de 15 MB).')
    const anterior = await prefs.fundo()
    const destino = join(app.getPath('userData'), `fundo-${Date.now()}${ext}`)
    await copyFile(origem, destino)
    await prefs.definirFundo(destino)
    if (anterior && anterior !== destino) await rm(anterior, { force: true })
    return { cancelado: false, configuracoes: await configuracoes() }
  })
  ipcMain.handle(IpcChannels.clearBackground, async () => {
    const anterior = await prefs.fundo()
    await prefs.definirFundo(null)
    if (anterior) await rm(anterior, { force: true })
    return configuracoes()
  })
}

/** Valida as opções de instalação vindas do renderer. */
function lerOpcoesInstalar(opcoes: unknown): OpcoesInstalar {
  if (typeof opcoes !== 'object' || opcoes === null) return {}
  const r: OpcoesInstalar = {}
  if ('tag' in opcoes && typeof opcoes.tag === 'string' && opcoes.tag) r.tag = opcoes.tag
  if ('componentes' in opcoes && Array.isArray(opcoes.componentes)) {
    r.componentes = opcoes.componentes.filter((c): c is string => typeof c === 'string')
  }
  if ('copiarDe' in opcoes && typeof opcoes.copiarDe === 'string' && opcoes.copiarDe)
    r.copiarDe = opcoes.copiarDe
  return r
}

/** Valida console, modo e "sem mods" vindos do renderer. */
function lerOpcoesJogar(opcoes: unknown): OpcoesJogar {
  if (typeof opcoes !== 'object' || opcoes === null) return {}
  const r: OpcoesJogar = {}
  if ('console' in opcoes && (opcoes.console === 'series-s' || opcoes.console === 'series-x'))
    r.console = opcoes.console
  if ('modo' in opcoes && (opcoes.modo === 'launcher' || opcoes.modo === 'direto'))
    r.modo = opcoes.modo
  if ('semMods' in opcoes && opcoes.semMods === true) r.semMods = true
  return r
}

/** Valida as mudanças do settings.ini vindas do renderer (a classe confere chave e valor). */
function lerMudancasJogo(mudancas: unknown): MudancaJogo[] {
  if (!Array.isArray(mudancas)) return []
  const r: MudancaJogo[] = []
  for (const m of mudancas as unknown[]) {
    if (typeof m !== 'object' || m === null) continue
    const { secao, chave, valor } = m as Record<string, unknown>
    if (typeof chave !== 'string' || typeof valor !== 'string') continue
    if (secao !== null && typeof secao !== 'string') continue
    r.push({ secao, chave, valor })
  }
  return r
}

const lerPresetJogo = (preset: unknown): PresetJogo | null =>
  (PRESETS_JOGO as readonly unknown[]).includes(preset) ? (preset as PresetJogo) : null

/** Valida as opções de preparação de shaders vindas do renderer. */
function lerOpcoesShaders(opcoes: unknown): OpcoesShaders {
  if (typeof opcoes !== 'object' || opcoes === null) return {}
  const r: OpcoesShaders = {}
  if ('threads' in opcoes && (THREADS_SHADERS as readonly unknown[]).includes(opcoes.threads))
    r.threads = opcoes.threads as ThreadsShaders
  if ('prepararAntes' in opcoes && typeof opcoes.prepararAntes === 'boolean')
    r.prepararAntes = opcoes.prepararAntes
  if ('dispensarOferta' in opcoes && opcoes.dispensarOferta === true) r.dispensarOferta = true
  return r
}

/** Log em %LOCALAPPDATA%\\LauncherVI\\logs (sem crescer demais): o do electron-updater e o do launcher. */
function criarLog(arquivo: string): Logger {
  const escrever =
    (nivel: string) =>
    (msg?: unknown): void => {
      try {
        mkdirSync(dirname(arquivo), { recursive: true })
        if (existsSync(arquivo) && statSync(arquivo).size > 1024 * 1024) rmSync(arquivo)
        appendFileSync(arquivo, `${new Date().toISOString()} [${nivel}] ${String(msg)}\n`)
      } catch {
        // log é só ajuda: nunca derruba a operação
      }
    }
  return { info: escrever('info'), warn: escrever('aviso'), error: escrever('erro') }
}

/**
 * Busca na rede pelo Electron. Para testar o espelho, `LAUNCHERVI_SIMULAR_GITHUB=fora` faz toda
 * consulta ao GitHub falhar como sem conexão e `LAUNCHERVI_SIMULAR_GITHUB=limite` faz a API
 * responder como no limite de consultas (os downloads de github.com continuam).
 */
function buscarNaRede(url: string | URL | Request, init?: RequestInit): Promise<Response> {
  const endereco = String(url instanceof Request ? url.url : url)
  const simular = process.env['LAUNCHERVI_SIMULAR_GITHUB']
  const host = new URL(endereco).host
  if (simular === 'fora' && /(^|\.)github(usercontent)?\.com$/.test(host)) {
    return Promise.reject(new Error('GitHub bloqueado (LAUNCHERVI_SIMULAR_GITHUB=fora)'))
  }
  const e2e = enderecoE2E(endereco)
  if (e2e) return net.fetch(e2e, init)
  if (simular === 'limite' && host === 'api.github.com') {
    return Promise.resolve(
      new Response('{"message":"API rate limit exceeded"}', {
        status: 403,
        headers: { 'x-ratelimit-remaining': '0' }
      })
    )
  }
  return net.fetch(endereco, init)
}

/**
 * Teste ponta a ponta (etapa 10, `e2e/`): fora do app empacotado, `LAUNCHERVI_E2E_SERVIDOR` com um
 * endereço local (`http://127.0.0.1:<porta>`) faz as consultas ao GitHub e ao espelho irem para
 * esse servidor, que imita a API e os downloads (`<servidor>/<host>/<caminho>`). As regras de
 * endereço e de hash continuam as mesmas: só o transporte muda.
 */
const HOSTS_E2E = new Set(['api.github.com', 'github.com', 'git.larpcity.xyz', 'americasm.tech'])
const servidorE2E = ((): URL | null => {
  const valor = process.env['LAUNCHERVI_E2E_SERVIDOR']
  if (!valor || app.isPackaged) return null
  const url = new URL(valor)
  if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname))
    throw new Error('LAUNCHERVI_E2E_SERVIDOR aceita só um endereço http local.')
  return url
})()

function enderecoE2E(endereco: string): string | null {
  if (!servidorE2E) return null
  const url = new URL(endereco)
  if (url.protocol !== 'https:' || !HOSTS_E2E.has(url.host)) return null
  return `${servidorE2E.origin}/${url.host}${url.pathname}${url.search}`
}

/** Pasta local (não sincronizada) do launcher: %LOCALAPPDATA%\LauncherVI. */
function pastaLocal(): string {
  const base = process.env['LOCALAPPDATA'] ?? app.getPath('userData')
  return join(base, 'LauncherVI')
}

// Teste ponta a ponta: preferências numa pasta própria (a trava de instância única também é por pasta).
if (servidorE2E && process.env['LAUNCHERVI_E2E_DADOS']) {
  app.setPath('userData', process.env['LAUNCHERVI_E2E_DADOS'])
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', (_e, argv) => {
    const id = projetoDoArgumento(argv)
    if (id) {
      pedidoJogar = id
      for (const w of BrowserWindow.getAllWindows()) w.webContents.send(IpcChannels.shortcutPlay)
    }
    const [win] = BrowserWindow.getAllWindows()
    if (win) {
      if (win.isMinimized()) win.restore()
      win.focus()
    }
  })

  void app.whenReady().then(async () => {
    app.setAppUserModelId(ID_APP)
    await registerIpc()
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })

  app.on('window-all-closed', () => {
    if (process.platform === 'darwin') return
    presenca?.fechar()
    modoLeve?.fechar()
    // Mudanças do settings.ini guardadas com o jogo aberto: grava antes de sair.
    const pendentes = configJogoAberta?.gravarTodosPendentes() ?? Promise.resolve()
    // Manda "saí" ao contador (no máximo 1,5 s) para sair da conta na hora.
    const saida = Promise.all([contador?.desligar(), pendentes])
    void Promise.race([saida, new Promise((r) => setTimeout(r, 1500))]).finally(() => app.quit())
  })
}
