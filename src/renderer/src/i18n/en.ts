// Interface texts in English (keys come from pt.ts).
import type { TextosChecagem } from '@shared/checagem'
import type { TextosCompat } from '@shared/compat'
import type { Chave } from './pt'

export const en: Record<Chave, string> = {
  'nav.projetos': 'Projects',
  'nav.downloads': 'Downloads',
  'nav.mods': 'Mods',
  'nav.servidores': 'Servers',
  'nav.configuracoes': 'Settings',

  'acao.instalar': 'Install',
  'acao.atualizarPara': 'Update to {tag}',
  'acao.cancelar': 'Cancel',
  'acao.voltar': 'Back',

  'inicio.titulo': 'Projects',
  'inicio.subtitulo': 'Install, update and play the larp projects in one place.',
  'inicio.semPastaJogo': 'The game folder has not been chosen yet: it is shared by all projects.',

  'cartao.instalada': 'Installed',
  'cartao.maisNova': 'Latest',
  'cartao.naoInstalado': 'not installed',
  'cartao.semConsulta': 'could not check',
  'cartao.espelho': 'mirror',
  'cartao.experimental': 'experimental',
  'cartao.experimentalDica':
    'Experimental project, for testers: expect bugs the regular builds do not have.',
  'cartao.detalhes': 'Details',
  'cartao.emAndamento': 'In progress…',
  'cartao.escolherVersao': 'Choose version',
  'cartao.resolver': 'See what is missing',
  'cartao.pastaSumiu': 'The install folder is gone.',
  'cartao.precisaConfigurar': 'Needs to be configured before playing.',
  'cartao.precisaPastaJogo': 'Choose the game folder to play.',

  'compat.ok': 'Compatible with your PC',
  'compat.aviso': 'Heads up',
  'compat.incompativel': 'Not made for your PC',
  'compat.desconhecido': 'Compatibility unknown',

  'req.titulo': 'Requirements',
  'req.vram': '{gb} GB+ VRAM',
  'req.ram': '{gb} GB RAM recommended',
  'req.avx2': 'CPU with AVX2',

  'links.repo': 'Repository',
  'links.releases': 'Releases',
  'links.discussoes': 'Discussions',
  'links.comunidade': 'Community',

  'projeto.semPastaJogo': 'The game folder is not chosen (or is not valid).',
  'projeto.escolherPasta': 'Choose the game folder',

  'instalacao.titulo': 'Installation',
  'instalacao.instaladoEm': 'installed on {data}',
  'instalacao.atualizadoEm': 'updated on {data}',
  'instalacao.versaoNoDisco': 'The project launcher updated itself: the folder is on {tag}.',
  'instalacao.anterior': 'Previous version ({tag}) kept in',
  'instalacao.pastaAusente':
    'The install folder no longer exists. Use Repair to download it again, or uninstall.',
  'instalacao.reparar': 'Repair',
  'instalacao.repararDica':
    'Downloads the installed version again and extracts it over, keeping saves',
  'instalacao.repararConfirma':
    'Repair downloads {tag} again and extracts it over the folder, redoing the install steps. Saves and settings stay (and are backed up first).',
  'instalacao.abrirPasta': 'Open folder',
  'instalacao.desinstalar': 'Uninstall',
  'instalacao.desinstalarConfirma': 'Uninstall {tag}? The project folder will be deleted.',
  'instalacao.apagarSaves': 'Also delete the saves (including backups)',
  'instalacao.savesVoltam':
    'Saves go to the backup and come back automatically if you install the project again.',
  'instalacao.apagarCache': 'Also delete the cache outside the installation ({tamanho})',
  'instalacao.cacheFica': 'The cache in {pasta} stays on disk: another installation also uses it.',
  'instalacao.cacheApagado': 'Cache outside the installation deleted ({tamanho} freed).',
  'instalacao.desinstalado': 'Uninstalled.',
  'instalacao.desinstaladoBackup': 'Uninstalled. Saves kept in {pasta}.',

  'jogo.jogar': 'Play',
  'jogo.jogando': 'Playing…',
  'jogo.iniciando': 'Starting…',
  'jogo.rodando': 'Running',
  'jogo.rodandoDesde': 'Running since {hora} ({oque})',
  'jogo.encerradoOk': '{oque} closed at {hora} normally.',
  'jogo.encerradoSemCodigo': '{oque} closed at {hora} (no exit code).',
  'jogo.encerradoCodigo': '{oque} closed at {hora} with code {codigo} ({hex}).',
  'jogo.saidaCompleta': 'Full output:',
  'jogo.modoLauncher': 'Project launcher',
  'jogo.modoDireto': 'Direct (no launcher)',
  'jogo.useConfigurar': 'Use “Configure” before playing.',
  'jogo.configurar': 'Configure',
  'jogo.configurarDica': 'Opens the project configure.cmd in a terminal, with the game folder set',
  'jogo.terminalAberto': 'Terminal open…',
  'jogo.nvidiaDica': 'Runs nv-profile as administrator (Windows asks for permission)',
  'jogo.aguardandoAdmin': 'Waiting for administrator…',
  'jogo.ajusteNvidia': 'NVIDIA fix (shader heap {mb} MB)',
  'jogo.abrirLogs': 'Open logs folder',
  'jogo.zipLogs': 'Create logs zip',
  'jogo.gerandoZip': 'Creating zip…',
  'jogo.atalho': 'Desktop shortcut',
  'jogo.atalhoDica': 'Creates a desktop shortcut that opens LauncherVI and starts this project',
  'jogo.fechar': 'Close game',
  'jogo.fechando': 'Closing…',
  'jogo.fecharDica':
    'Close from the game, with Alt+F4 or with this button, never from Task Manager: when killed, the game does not save its cache and the next session may start in Safe Mode.',
  'jogo.naoFechou': 'The game did not close within 10 seconds ({abertos}).',
  'jogo.semJanela': 'The game has no window yet to receive the request ({abertos}).',
  'jogo.forcarExplica':
    'Forcing ends only the processes LauncherVI started in this session. The game does not save its cache on exit and the next session may start in Safe Mode.',
  'jogo.jogarSemMods': 'Play without mods',
  'jogo.jogarSemModsDica':
    'This session only, with LARP_NO_MODS=1: the mods stay in the folder, but the game does not load them.',
  'jogo.forcar': 'Force',
  'crash.ajuda': 'What to do now',
  'crash.voltarExplica':
    'The game crashed a few days after switching versions. You can go back to {tag}, which worked, and stay on it: the update to {atual} will no longer be offered.',
  'crash.voltarGuardada':
    "The {tag} folder was kept: the switch is instant, with a save backup, and this version's progress comes along.",
  'crash.voltarBaixar': '{tag} will be downloaded again, with a save backup first.',
  'crash.voltar': 'Go back to {tag}',
  'crash.voltando': 'Going back…',
  'crash.voltou': 'Now on {tag}. The update to {pulada} will no longer be offered.',
  'crash.baixandoVolta': 'Downloading {tag}…',
  'crash.memoriaExplica':
    'It crashed from running out of memory or with the graphics card no longer responding. The Performance preset makes the game lighter, and the PC check looks at the page file and other Windows settings.',
  'crash.presetDesempenho': 'Use the Performance preset',
  'crash.checarPc': 'Check the PC',
  'crash.semModsExplica':
    'There are mods in the mods folder. To find out whether one of them caused it, play once without them: if it does not crash, turn the mods off one by one.',
  'crash.semMods': 'Try again without mods',
  'instalacao.pulada':
    'The update to {tag} is not being offered because it crashed and you went back a version.',
  'instalacao.oferecerDeNovo': 'Offer again',
  'jogo.forcando': 'Ending…',

  'shaders.titulo': 'Shaders',
  'shaders.prontos': 'ready.',
  'shaders.parcial':
    'new version: the next session will recompile (prepare first to play without waiting).',
  'shaders.frio': 'the 1st session will compile (10 to 30 minutes).',
  'shaders.frioPartida':
    'the 1st session will compile (10 to 30 minutes). Preparing only helps from the 2nd on: it builds what earlier sessions recorded.',
  'shaders.peloLauncher': "The project's own launcher prepares shaders before playing.",
  'shaders.oferta':
    'New version installed. Prepare shaders now so the next session does not sit compiling?',
  'shaders.prepararAgora': 'Prepare now',
  'shaders.agoraNao': 'Not now',
  'shaders.preparar': 'Prepare shaders',
  'shaders.parar': 'Stop',
  'shaders.dica': 'Compiles shaders and pipelines before playing, without opening the game.',
  'shaders.dicaJanela':
    'Opens the game held at the menu, builds the pipelines from earlier sessions and closes by itself.',
  'shaders.threads': 'Preparation threads',
  'shaders.threadsPadrao': 'Project default',
  'shaders.threadsMaximo': 'Maximum',
  'shaders.antes': 'Prepare automatically before playing when the version changes',
  'shaders.antesDica':
    'When you click Play after updating or changing version, shaders are prepared first and then the game opens.',
  'shaders.naoFechou': 'The preparation window did not close in 10 seconds ({abertos}).',
  'shaders.forcarExplica':
    'Force ends only the preparation processes. What was already saved stays; the next session builds the rest.',
  'shaders.preparando': 'Preparing shaders',
  'shaders.contagem': '{feitos} of {total}',
  'shaders.janelaAbre':
    'The game window stays at the menu and closes by itself when done. Do not close it from Task Manager.',
  'shaders.preparandoAntes': 'Preparing shaders…',

  'versoes.titulo': 'Versions',
  'versoes.deTeste': 'Test versions',
  'versoes.verificar': 'Check now',
  'versoes.consultando': 'Checking…',
  'versoes.variante': 'Variant',
  'versoes.versao': 'Version',
  'versoes.recomendada': 'recommended for your PC',
  'versoes.instalada': 'installed',
  'versoes.maisNova': 'latest',
  'versoes.nenhuma': 'No version published for this variant.',
  'versoes.soEmTeste': 'Only available as a test version. Turn on “Test versions” to see it.',
  'versoes.carregandoDetalhes': 'Loading the packages of this version…',
  'versoes.runtimes': 'Runtimes (D3D12 and SDL3 always included)',
  'versoes.estaInstalada': 'This is the installed version.',
  'versoes.instalarVersao': 'Install {tag}',
  'versoes.copiarDe':
    'Copy saves, controls and the game folder from the installed {projeto} (its folder is only read)',
  'versoes.trocarPara': 'Switch to {tag}',
  'versoes.operacaoEmAndamento': 'This project already has an operation in progress.',
  'versoes.confirmaAvancar': 'Switch from {de} to {para}?',
  'versoes.confirmaVoltar':
    'Go back from {de} to {para}? The older version goes into a new folder, taking the saves; {de} is kept as a fallback.',
  'versoes.confirmaVariante':
    'Switch from {de} to {para} ({tag})? The other variant goes into a new folder, taking the saves; the current one is kept as a fallback.',
  'versoes.confirmaBackup': 'Saves are backed up first.',
  'versoes.consultadoEm': 'Checked on {data}',
  'versoes.dadosSalvos': '(saved data)',
  'versoes.doEspelho': 'on the mirror {servidor} (GitHub did not respond)',

  'versao.teste': 'test',
  'versao.completo': 'Full',
  'versao.atualizacao': 'Update',
  'versao.semHash': 'no hash',
  'versao.hashApi': 'SHA-256 (GitHub API): {hash}',
  'versao.hashArquivo': 'SHA-256 (hashes file): {hash}',
  'versao.hashCatalogo': 'SHA-256 (verified by the LauncherVI catalog): {hash}',
  'versao.notas': 'Release notes',

  'backups.titulo': 'Save backups',
  'backups.explicacao':
    'Made before playing (when the saves changed), updating, repairing, switching versions, copying saves and uninstalling (up to 10 per project). Caches and logs are left out.',
  'backups.nenhum': 'No backups yet.',
  'backups.fazerAgora': 'Back up now',
  'backups.fazendo': 'Copying…',
  'backups.feito': 'Backup saved to {pasta}.',
  'backups.abrir': 'Open',
  'backups.abrirTodos': 'Open backups folder',
  'backups.manual': 'made by you',

  'saves.titulo': 'Saves',
  'saves.nenhum': 'No saves yet.',
  'saves.semTitulo': '(untitled)',
  'saves.slot': 'Slot {n}',
  'saves.copiarDe': 'Copy from another…',
  'saves.abrirPasta': 'Open folder',
  'saves.copiarExplica':
    'All projects come from the same game, so saves from one work in another. Only the saves folder is copied; the settings of {projeto} stay.',
  'saves.procurando': 'Looking for saves…',
  'saves.semFontes': 'No other project or launcher with saves on this PC.',
  'saves.resumoFonte': '{n} saves, latest: {missao} ({data})',
  'saves.usarEstes': 'Use these',
  'saves.confirma':
    'The saves of {projeto} will be replaced by the ones from {origem} ({n}). The current ones go to a backup first.',
  'saves.trocar': 'Replace saves',
  'saves.trocando': 'Copying…',
  'saves.outrasOrigens':
    'You can also import a .zip or another folder (e.g. DropItLikeItsHot run by larp-launcher outside LauncherVI).',
  'saves.prontos': 'Ready-made saves…',
  'saves.prontosExplica':
    'Choose where {projeto} starts. The current saves go to a backup first, and the file is downloaded from the GitHub of whoever made it and checked before it goes in.',
  'saves.doZero': 'Start from scratch',
  'saves.doZeroExplica':
    'removes the campaign saves (the game opens on the prologue); the profile and game settings stay.',
  'saves.prontoInfo': '({pct}% · {mb} MB · by {autor}, {licenca})',
  'saves.usarEste': 'Use this',
  'saves.confirmaPronto':
    'The saves of {projeto} will be replaced by "{origem}". The current ones go to a backup first.',
  'saves.confirmaZero':
    'The campaign saves of {projeto} will be removed and the next session starts on the prologue. They go to a backup first.',
  'saves.baixando': 'Downloading…',
  'saves.zeradoComBackup': '{n} saves removed; the story starts from scratch. Backup in {pasta}.',
  'saves.zeradoNada': 'There were no campaign saves; the story already starts from scratch.',
  'saves.importarZip': 'Import .zip…',
  'saves.outraPasta': 'Other folder…',
  'saves.copiados': '{n} saves copied from {origem}.',
  'saves.copiadosComBackup':
    '{n} saves copied from {origem}. The previous ones are in the backup {pasta}.',

  'servidores.titulo': 'Servers',
  'servidores.subtitulo': 'Play with other people on AmericasM servers.',
  'servidores.contagem': '{n} servers · {jogadores} playing',
  'servidores.semAmericasM': 'AmericasM is not installed',
  'servidores.semAmericasMDica':
    'It is a separate program that provides multiplayer. LauncherVI does not download it: the button opens its page in your browser. Once it is installed, click Refresh list.',
  'servidores.baixar': 'Get AmericasM',
  'servidores.buscar': 'Search by name, tag or language…',
  'servidores.atualizar': 'Refresh list',
  'servidores.carregando': 'Checking…',
  'servidores.erroRede': 'Could not reach the server list. Check your connection and try again.',
  'servidores.erroResposta': 'AmericasM sent an unexpected reply. Try again in a moment.',
  'servidores.listaAntiga': 'This is the last list received.',
  'servidores.jogoAberto': 'Close the game to join a server.',
  'servidores.abrindo': 'Opening {servidor} in AmericasM…',
  'servidores.jogadores': '{n} of {vagas} players',
  'servidores.whitelist': 'whitelist',
  'servidores.whitelistDica': 'Only players approved by the server can join.',
  'servidores.cheio': 'full',
  'servidores.entrar': 'Join',
  'servidores.entrarEm': 'Join {servidor}',
  'servidores.nenhum': 'No servers online right now.',
  'servidores.nenhumComBusca': 'No servers match this search.',
  'servidores.observacao':
    'Join opens AmericasM, which starts the game with its own settings: the projects installed here are not used.',

  'mods.titulo': 'Mods',
  'mods.verificar': 'Check for updates',
  'mods.abrirPasta': 'Open mods folder',
  'mods.carregando': 'Checking the mods…',
  'mods.instalar': 'Install',
  'mods.instalando': 'Downloading…',
  'mods.atualizarPara': 'Update to {tag}',
  'mods.reinstalar': 'Install again',
  'mods.ligar': 'Turn on',
  'mods.desligar': 'Turn off',
  'mods.remover': 'Remove',
  'mods.removerConfirma':
    'Remove {mod}? Only the files LauncherVI installed are deleted; logs and files the mod created stay in the folder.',
  'mods.ligado': 'on',
  'mods.desligado': 'off',
  'mods.versao': 'version {tag}',
  'mods.requer': 'Needs {mods}.',
  'mods.incompativel': 'Does not work together with {mods}.',
  'mods.licenca': '{licenca} license',
  'mods.editados': 'Settings you changed: {arquivos}.',
  'mods.faltando': 'Missing files: {arquivos}. Install again to restore them.',
  'mods.mantidos': 'Your settings were kept: {arquivos}.',
  'mods.jogoAberto': 'Close the game to change the mods.',
  'mods.abaCatalogo': 'Catalog',
  'mods.modsDo': '{projeto} mods',
  'mods.adicionar': 'Add mods',
  'mods.abrirProjeto': 'Open project',
  'mods.resumoPort':
    '{n} installed by LauncherVI ({ligados} on) and {manuais} file(s) put there by hand.',
  'mods.instaladosPeloLauncher': 'Installed by LauncherVI',
  'mods.nenhumInstaladoPort': 'No mods installed by LauncherVI on {projeto}.',
  'mods.verCatalogoPara': 'See mods for {projeto}',
  'mods.postosAMao': 'Put there by hand',
  'mods.postosAMaoDica':
    "Files you (or the project's launcher) put in the folder. LauncherVI leaves them alone: to remove one, open the mods folder.",
  'mods.nenhumManual': 'No files put there by hand.',
  'mods.desligadoPeloLauncher': "turned off by the project's launcher",
  'mods.subtitulo':
    "Pick a mod and the project to install it in. Everything comes from each author's releases with the SHA-256 checked, and files you put there by hand are never replaced. Each project has its own mods folder.",
  'mods.buscar': 'Search mods…',
  'mods.maisNoPortwatch': 'More mods on PortWatch.',
  'mods.categoria': 'Category',
  'mods.todas': 'All',
  'mods.cat.hooks': 'Hooks',
  'mods.cat.menus': 'Menus',
  'mods.cat.jogabilidade': 'Gameplay',
  'mods.cat.diversao': 'Fun',
  'mods.cat.graficos': 'Graphics',
  'mods.cat.correcoes': 'Fixes',
  'mods.projeto': 'Project',
  'mods.todosProjetos': 'All projects',
  'mods.funcionaEm': 'Works on:',
  'mods.semTeste': 'untested',
  'mods.semTesteDica': 'Nobody has checked this mod on this project yet.',
  'mods.avisoSemTeste':
    "Nobody has checked {mod} on {projeto} yet. If the game doesn't start or crashes, turn the mod off or remove it here.",
  'mods.instalarEm': 'Install in',
  'mods.nenhumDestino': 'None of the installed projects takes this mod.',
  'mods.instaleUmProjeto': 'Install one of these projects to use it: {projetos}.',
  'mods.nenhumProjeto':
    'No installed project takes mods yet. Install a project (LarpCity, VODKA, Clancy, AURA…) and come back.',
  'mods.nenhumMod': 'No mods match these filters.',
  'mods.gerenciar': 'Manage mods',
  'mods.resumo': 'Installed: {mods}.',
  'mods.resumoNenhum': 'No mods installed by LauncherVI.',
  'mods.resumoManuais': 'Plus {n} file(s) put there by hand.',
  'mods.operacao': "Wait for the project's download or install to finish.",
  'mods.manuaisCompartilhada':
    'In {pasta}, which the core also loads for all its projects: {arquivos}.',

  'cache.titulo': 'Cache and disk space',
  'cache.explicacao':
    'Shaders and pipelines the game keeps to start faster. Clearing fixes a corrupted cache; the game rebuilds it on the next run.',
  'cache.total': 'Total: {tamanho}',
  'cache.medindo': 'Measuring…',
  'cache.medirDeNovo': 'Measure again',
  'cache.medidoEm': 'measured at {hora}',
  'cache.arquivo': '1 file',
  'cache.arquivos': '{n} files',
  'cache.naoExiste': 'does not exist yet (the game creates it on the first run)',
  'cache.fora': 'outside the install',
  'cache.foraDica': 'Lives outside the install folder and stays on disk after uninstalling.',
  'cache.compartilhado': 'shared',
  'cache.compartilhadoDica':
    "Also used by another program (the project's own launcher or the original larp).",
  'cache.abrir': 'Open folder',
  'cache.limpar': 'Clear',
  'cache.limpando': 'Clearing…',
  'cache.confirma':
    'Clear {rotulo} ({tamanho})? The next run will take longer to start, because the shaders are recompiled. Saves are not deleted.',
  'cache.confirmaCompartilhado':
    'This folder is also used outside LauncherVI: the next run there will take longer too.',
  'cache.limpo': '{tamanho} freed.',
  'cache.nadaALimpar': 'There was nothing to clear.',
  'cache.anterior': 'Version {tag} kept as a fallback: {tamanho}',
  'cache.anteriorDica': 'Stays on disk so you can go back without downloading again.',
  'cache.bloqueadoJogo': 'Close the game to clear the cache.',
  'cache.bloqueadoOperacao': 'Wait for the current operation to finish.',
  'cache.gpu.directx': 'DirectX cache (Windows)',
  'cache.gpu.directxDica':
    "Shaders Windows compiles for this project's installed versions. Each version installed in a new folder starts a fresh cache; the cache of deleted versions is removed automatically.",
  'cache.gpu.placa': 'Graphics card cache ({fabricante})',
  'cache.gpu.placaDica':
    'Shaders the graphics card driver keeps for this project. It stays valid after updating.',
  'cache.gpu.sistema': 'system',
  'cache.gpu.sistemaDica':
    'Stored in a Windows or graphics driver folder, outside LauncherVI, and not counted in the total above.',
  'cache.gpu.compartilhadoCom': 'shared with {projetos}',
  'cache.gpu.confirma':
    'Delete {rotulo} for this project ({tamanho})? The game will recompile its shaders and may stutter more in the first sessions.',
  'cache.gpu.directxNaFrase': 'the DirectX cache (Windows)',
  'cache.gpu.placaNaFrase': 'the graphics card cache ({fabricante})',
  'cache.gpu.confirmaCompartilhado':
    'This cache is also used by {projetos}: they will recompile their shaders too.',
  'cache.gpu.compartilhadoDica':
    'The driver does not separate this cache by project: these projects use an exe with the same name (NVIDIA) or also changed it while playing (AMD and Intel).',
  'cache.rotulo.shaders': 'Shaders and pipelines',
  'cache.rotulo.larp': 'larp cache',
  'cache.rotulo.bandaid': 'Bandaid cache',
  'cache.rotulo.vodka': 'VODKA cache',
  'cache.rotulo.vodkaContinued': 'Vodka Continued cache',
  'cache.rotulo.tequila': 'Tequila cache',
  'cache.rotulo.entreVersoes': 'shared between versions',
  'cache.rotulo.escolhidaNoJogo': 'folder chosen in the game',
  'armazenamento.titulo': 'Storage',
  'armazenamento.explicacao':
    "Where your disk space went: each installed project (install, cache and kept previous version) and the launcher's own folders.",
  'armazenamento.nenhum': 'No projects installed.',
  'armazenamento.partes': 'install {instalacao} · cache {cache}',
  'armazenamento.anterior': '{tag} kept {tamanho}',
  'armazenamento.limparCache': 'Clear cache',
  'armazenamento.apagarAnterior': 'Delete {tag}',
  'armazenamento.apagar': 'Delete',
  'armazenamento.apagando': 'Deleting…',
  'armazenamento.downloads': 'Incomplete or abandoned downloads',
  'armazenamento.downloadsDica':
    'Half-downloaded files (.part) or leftovers in downloads\\ with no download in progress. A deleted download starts over from scratch.',
  'armazenamento.downloadsEmUso': '+ {tamanho} from downloads in progress or paused (kept)',
  'armazenamento.cacheApi': 'GitHub API cache',
  'armazenamento.cacheApiDica':
    'Version lists and hashes kept to open faster and work offline. It is small and rebuilt automatically.',
  'armazenamento.backups': 'Save backups',
  'armazenamento.backupsQuantidade': '{n} backups',
  'armazenamento.umBackup': '1 backup',
  'armazenamento.backupsDica':
    "The 10 newest backups of each project. See and open each one on the project's page.",
  'armazenamento.confirmaCache':
    'Clear the cache of {projeto} ({tamanho})? The next run will take longer to start, because the shaders are recompiled. Saves are not deleted.',
  'armazenamento.confirmaAnterior':
    'Delete version {tag} of {projeto} ({tamanho})? Its saves go to a backup first, but after this you can no longer go back to it without downloading it again.',
  'armazenamento.confirmaDownloads':
    'Delete the incomplete or abandoned downloads ({tamanho})? If you install that version again, the download starts over from scratch.',
  'armazenamento.abrirPasta': 'Open the launcher folder',
  'armazenamento.cachesGpu': 'Windows and graphics card shader cache',
  'armazenamento.cachesGpuDica':
    "Shaders the games keep outside LauncherVI. Each project's size is shown on its page.",
  'armazenamento.cachesGpuPartes': 'DirectX {directx} · graphics card {placa}',
  'armazenamento.cachesGpuSobra':
    '{tamanho} from versions already removed (were in use; removed on next start)',

  'downloads.titulo': 'Downloads',
  'downloads.explicacao':
    'Installs, updates and repairs from this session, one per project. A paused download resumes where it stopped, even after closing the launcher.',
  'downloads.vazio': 'No downloads in this session.',

  'download.deTotal': '{feito} of {total}',
  'download.tentativa': 'attempt {n} of 3',
  'download.pausar': 'Pause',
  'download.retomar': 'Resume',
  'download.concluido': '{operacao} of {tag} finished.',
  'download.cancelado': '{operacao} of {tag} canceled.',
  'download.falhou': '{operacao} of {tag} failed: {erro}',
  'download.falhouCurto': 'The last operation failed. See the details.',

  'fase.baixando': 'Downloading',
  'fase.pausado': 'Paused',
  'fase.verificando': 'Checking SHA-256',
  'fase.extraindo': 'Extracting',
  'fase.copiando': 'Copying',
  'fase.instalando': 'Installing',
  'fase.concluido': 'Done',
  'fase.erro': 'Failed',
  'fase.cancelado': 'Canceled',

  'operacao.instalar': 'Install',
  'operacao.atualizar': 'Update',
  'operacao.trocar': 'Version switch',
  'operacao.reparar': 'Repair',

  'pastaJogo.titulo': 'Game folder',
  'pastaJogo.explicacao':
    'The folder of your copy of the game, with game_scarlett_master.exe and the .rpf files. Shared by all projects.',
  'pastaJogo.naoEscolhida': 'Not chosen yet.',
  'pastaJogo.naoSalva': 'This folder was not saved.',
  'pastaJogo.escolher': 'Choose folder…',
  'pastaJogo.trocar': 'Change folder…',
  'pastaJogo.conferindo': 'Checking the game files (SHA-256)…',
  'pastaJogo.conferidos': 'Game files checked: they match version {versao}.',
  'pastaJogo.diferentes':
    'Different from version {versao}: {lista}. It is another game version or a corrupted dump; if the game does not start or crashes, copy these files (or the whole folder) again.',
  'pastaJogo.faltando':
    'Missing: {lista}. The dump is incomplete: copy the whole game folder again.',
  'pastaJogo.ilegiveis': 'Could not read right now (in use?): {lista}.',
  'pastaJogo.conferirDeNovo': 'Check again',
  'pastaJogo.erroConferir': 'Could not check the game files: {erro}',
  'projeto.jogoDiferente':
    'The game folder files do not match version {versao}: the game may not start or may crash.',
  'projeto.verPastaJogo': 'See the game folder',
  'pastaJogo.usarSugerida': 'Use the suggested subfolder',

  'pc.titulo': 'Your PC',
  'pc.simulado': 'simulated',
  'pc.detectando': 'Detecting graphics card and processor…',
  'pc.gpu': 'Graphics card',
  'pc.outras': 'Others',
  'pc.cpu': 'Processor',
  'pc.memoria': 'Memory',
  'pc.vramDesconhecida': 'VRAM unknown',
  'pc.naoIdentificada': 'not identified',
  'pc.desconhecido': 'unknown',
  'pc.semAvx2': 'no AVX2',

  'guia.titulo': 'First run',
  'guia.subtitulo':
    "Let's find the game folder and pick a project for your PC. You can skip this and do it later.",
  'guia.pastaTitulo': '1. Game folder',
  'guia.procurando': 'Looking for game_scarlett_master.exe on your drives… (up to 25 s)',
  'guia.nadaAchado': "Couldn't find the game on your drives. Choose the folder yourself.",
  'guia.buscaCompleta': 'Search finished ({n} folders read).',
  'guia.buscaParcial':
    'The search ran out of time after {n} folders: very deep folders or slow drives may have been left out.',
  'guia.emUso': 'in use',
  'guia.usarEsta': 'Use this one',
  'guia.escolherOutra': 'Choose another folder…',
  'guia.procurar': 'Search the drives',
  'guia.procurarDeNovo': 'Search again',
  'guia.sugeridoTitulo': '2. Suggested project for your PC',
  'guia.semSugestao':
    'No project in the catalog is compatible with this graphics card. See the project list for details.',
  'guia.buscandoVersao': 'Looking up the latest version…',
  'guia.jaInstalado': 'Already installed: open',
  'guia.verProjeto': 'See the project',
  'guia.outrosProjetos': 'The other projects are on the Projects screen.',
  'guia.concluir': 'Done',
  'guia.pular': 'Skip',
  'guia.reabrir': 'You can open this guide again in Settings.',
  'guia.explicacaoConfig':
    'Searches your drives for the game folder and suggests a project for your PC.',
  'guia.abrir': 'Open the guide',

  'checagem.titulo': 'Check the PC',
  'checagem.explicacao':
    'Checks the Windows settings that most often crash or stutter the projects. Read-only: nothing changes until you click Fix.',
  'checagem.lendo': 'Checking the PC…',
  'checagem.deNovo': 'Check again',
  'checagem.feitaEm': 'Checked at {hora}.',
  'checagem.ruins': '{n} bad',
  'checagem.avisos': '{n} warning(s)',
  'checagem.tudoOk': 'Nothing to fix.',
  'checagem.estado.ok': 'OK',
  'checagem.estado.aviso': 'Warning',
  'checagem.estado.ruim': 'Bad',
  'checagem.estado.info': 'Info',
  'checagem.corrigir': 'Fix',
  'checagem.semAdmin': 'no administrator',
  'checagem.admin': 'needs administrator',
  'checagem.reinicio': 'takes effect after restarting Windows',
  'checagem.corrigirAdmin': 'Fix the {n} as administrator',
  'checagem.corrigirAdminNota':
    'A single Windows administrator prompt (UAC) for the items marked "needs administrator". They take effect after a restart.',
  'checagem.erro': 'Could not check the PC: {erro}',
  'checagem.atalhoUm': 'The PC has 1 item that can crash or stutter the game.',
  'checagem.atalhoVarios': 'The PC has {n} items that can crash or stutter the game.',
  'checagem.abrir': 'Check the PC',
  'checagem.paginacao': 'Page file now: {estado}',

  'config.titulo': 'Settings',
  'config.pastaInstalacao': 'Install folder',
  'config.pastaInstalacaoExplicacao':
    'Where projects are installed (one subfolder per project). Applies to new installs; existing ones stay where they are. Outside Program Files.',
  'config.padrao': 'default',
  'config.trocarPasta': 'Change folder…',
  'config.voltarPadrao': 'Back to default',
  'config.pastaSalva': 'Install folder saved.',
  'config.preferencias': 'Preferences',
  'config.idioma': 'Language',
  'config.idiomaSistema': 'Same as Windows',
  'config.idiomaNota':
    'Changes the interface texts. Messages from the projects and diagnostics stay in Portuguese.',
  'config.testeTodos': 'Show test versions in all projects',
  'config.testeTodosNota':
    'Changing this resets the choice of each project; afterwards each one can still change its own on its page.',
  'config.aparencia': 'Appearance',
  'config.fundo': 'Background image',
  'config.fundoExplicacao':
    'The default background is a photo of Miami at sunset. You can use your own image instead (PNG, JPG or WebP, up to 15 MB), like a game screenshot.',
  'config.fundoProprio': 'Using your own image.',
  'config.fundoPadrao': 'Using the default background.',
  'config.escolherFundo': 'Choose image…',
  'config.fundoPadraoVoltar': 'Back to default',
  'config.fundoSalvo': 'Background changed.',
  'config.creditos':
    'Photos: Unsplash (Zoshua Colah, Denys Kostyuchenko, Santiago Avila Caro, kilarov, Marcelo Cidrack, Andre Benz, Ryan Spencer, Marcos Rivas, Nik Iurev).',
  'inicio.destaque': 'Featured',
  'inicio.todos': 'All projects',
  'inicio.instalados': '{n} installed',
  'notif.pronto': '{operacao} of {tag} finished.',
  'notif.falhou': '{operacao} of {tag} failed.',
  'notif.jogoErro': 'The game closed with an error.',
  'notif.agora': 'now',
  'notif.fechar': 'Dismiss',
  'nav.marca': 'Launcher',
  'nav.online': '{n} online',
  'nav.jogando': '{n} playing',
  'nav.onlineNinguem': 'Nobody playing right now',
  'config.contador': 'Show how many are online',
  'config.contadorNota':
    'The launcher tells a server it is open, with an anonymous code and the project running (no name or PC data). When off, it sends nothing.',
  'config.discord': 'Show the session on Discord',
  'config.discordNota':
    'With Discord open, your profile shows the project and version running, with the play time. Without Discord open, it does nothing.',
  'config.backupAntes': 'Back up the saves before each session',
  'config.backupAntesNota':
    'Only when the saves changed since the last backup. Counts toward the limit of 10 backups per project.',
  'config.leve': 'Lightweight launcher while playing',
  'config.leveNota':
    'With the game open and the launcher out of focus, it uses low priority and the Windows efficiency mode, stops animations and postpones update checks. When minimized, it gives memory back to the system. It goes back to normal when you open the window or the game closes.',
  'visual.titulo': 'Projects layout',
  'visual.explicacao': 'How the home screen shows the projects. You can also switch it there.',
  'visual.grade': 'Card grid',
  'visual.gradeNota': 'Side by side, cover on top.',
  'visual.lista': 'Card list',
  'visual.listaNota': 'One below the other, cover on the side.',
  'config.sobre': 'About',
  'config.aviso':
    'LauncherVI does not distribute game files: it downloads the projects from each author’s GitHub releases (all GPL-3.0).',
  'atual.titulo': 'LauncherVI updates',
  'atual.versao': 'Installed version: {versao}',
  'atual.desativado': 'Only a LauncherVI installed by the setup updates itself.',
  'atual.ocioso': 'Has not checked for updates in this session yet.',
  'atual.verificando': 'Checking for a new version…',
  'atual.atualizado': 'You are on the latest version.',
  'atual.baixando': 'Downloading version {versao}… {progresso}%',
  'atual.pronta':
    'Version {versao} has been downloaded. It is installed on restart or when you close the launcher.',
  'atual.verificadoEm': 'Last check: {quando}',
  'atual.verificar': 'Check now',
  'atual.reiniciar': 'Restart and update',
  'atual.faixa': 'LauncherVI {versao} is ready to install.',
  'atual.explicacao':
    'The launcher checks for new versions on startup and every 6 hours, downloads them in the background and installs on restart. Installed projects, saves and settings stay where they are.',
  'configJogo.abaProjeto': 'Project',
  'configJogo.abaConfig': 'Game settings',
  'configJogo.titulo': 'Game settings',
  'configJogo.naoExiste':
    "settings.ini doesn't exist yet: play once so the project creates it, then come back here.",
  'configJogo.presets': 'Presets',
  'configJogo.presetsExplica':
    'Changes graphics quality, texture detail and upscaler mode at once. Shows what changes before applying.',
  'configJogo.preset.desempenho': 'Performance',
  'configJogo.preset.equilibrado': 'Balanced',
  'configJogo.preset.qualidade': 'Quality',
  'configJogo.sugerido': 'suggested for your PC',
  'configJogo.presetNada': 'The {preset} preset changes nothing: the file is already like that.',
  'configJogo.presetMuda': 'The {preset} preset changes these options ({n}):',
  'configJogo.presetBackup':
    'Before applying, LauncherVI keeps a copy of settings.ini so you can undo.',
  'configJogo.aplicar': 'Apply',
  'configJogo.presetAplicado': '{preset} preset applied.',
  'configJogo.backupPreset': '{preset} preset applied on {quando}.',
  'configJogo.backup': 'Copy of settings.ini kept on {quando}.',
  'configJogo.desfazer': 'Undo',
  'configJogo.desfazerJogando': 'Close the game to undo.',
  'configJogo.desfeito': 'settings.ini is back to what it was before the preset.',
  'configJogo.jogando': 'The game is open: changes are kept and written when it closes.',
  'configJogo.pendentes': 'Kept changes: {n}.',
  'configJogo.descartar': 'Discard',
  'configJogo.adiado': 'Kept: goes into settings.ini when the game closes.',
  'configJogo.gravado': '{opcao}: saved.',
  'configJogo.buscar': 'Search option',
  'configJogo.nadaAchado': 'No option with that name.',
  'configJogo.semSecao': 'No section',
  'configJogo.reinicio': 'next session',
  'configJogo.guardado': 'kept',
  'configJogo.variavel': 'The {variavel} variable overrides this value.',
  'configJogo.padraoVale': 'The default means {valor}.',
  'configJogo.foraDaLista': '{valor} (not in the list)',
  'configJogo.padrao': 'default',
  'configJogo.voltarPadrao': 'Default',
  'configJogo.voltarPadraoDica': 'Back to default: the game uses its own value.'
}

export const TEXTOS_COMPAT_EN: TextosCompat = {
  ou: 'or',
  semGpu: 'Could not identify the graphics card.',
  fabricante: (placas, sua) => `Made for ${placas} cards; yours is ${sua}.`,
  // A descrição vem do catálogo, em português ("uma GeForce RTX").
  modelo: (descricao, sua) => `Needs ${descricao.replace(/^uma? /, 'a ')}; yours is ${sua}.`,
  avx2: 'Needs a processor with AVX2.',
  vram: (pede, tem) => `Asks for ${pede} of VRAM; your card has ${tem}.`,
  ram: (rec, tem) => `Recommends ${rec} of RAM; the PC has ${tem} (increase the page file).`
}

const umaCasa = (n: number): number => Math.round(n * 10) / 10

export const TEXTOS_CHECAGEM_EN: TextosChecagem = {
  gb: (n) => `${umaCasa(n)} GB`,
  data: (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en', { dateStyle: 'medium' }),
  lista: (itens) =>
    itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} and ${itens.at(-1)}`,
  reiniciar: 'Fixed: restart Windows for it to take effect.',
  paginacao: {
    titulo: 'Page file',
    nenhuma: (l) =>
      `Off: without it the game closes when memory runs out (os error 1455). Memory limit now: ${l}.`,
    fixaPouca: (t, l, r) =>
      `Fixed size (${t}). The memory limit stays at ${l}, below the recommended ${r}: the game may close when memory runs out (os error 1455).`,
    fixa: (t, l) => `Fixed size (${t}); memory limit of ${l}.`,
    semEspaco: (l) =>
      `Managed by Windows, but its drive has only ${l} free: with no room to grow, the game may close when memory runs out (os error 1455). Free up space on that drive.`,
    sistema: (l) => `Managed by Windows; memory limit now: ${l}.`,
    correcao: 'Let Windows manage the page file size on all drives.'
  },
  hags: {
    titulo: 'Hardware-accelerated GPU scheduling (HAGS)',
    ligado: 'On.',
    desligado: 'Off.',
    padrao: 'Windows default (decided by the card and driver).',
    correcao: 'Turn HAGS on.'
  },
  gpuExe: {
    titulo: 'Graphics card used by the projects',
    umaPlaca: 'Only one graphics card in the PC: nothing to choose.',
    semProjetos: 'No project installed yet.',
    ok: (n) => `All ${n} project programs use the high-performance card.`,
    faltam: (n, total) =>
      `${n} of ${total} project programs may run on the integrated card, where the game crashes (0x887A0004).`,
    correcao:
      'Set the installed projects and the game to use the high-performance card (as in Windows Settings > Display > Graphics).'
  },
  gameBar: {
    titulo: 'Xbox Game Bar recording',
    gravando: 'On: Game Bar stays ready to record the game, which costs GPU and disk.',
    ok: 'Off.',
    correcao: 'Turn off Game Bar game recording.'
  },
  energia: {
    titulo: 'Power plan',
    alto: (n) => `${n}.`,
    equilibrado: (n) => `${n}: the processor may stay at low clocks while playing.`,
    economia: (n) => `${n}: the processor and the card are held back.`,
    outro: (n) => `${n} (custom plan).`,
    desconhecido: 'Could not read the active plan.',
    correcao: 'Switch to the Windows High performance plan.'
  },
  overlays: {
    titulo: 'Overlays and controller remappers',
    nenhum: 'None running.',
    abertos: (l) =>
      `Running: ${l}. They hook into the game and can freeze or crash it; close them before playing.`
  },
  driver: {
    titulo: 'Graphics driver',
    desconhecido: 'Could not read the driver.',
    semData: (n, v) => `${n} · version ${v}.`,
    velho: (n, d) =>
      `${n}: driver from ${d}, over 6 months old. Update it with the card's app (NVIDIA App, AMD Adrenalin or Intel Graphics).`,
    ok: (n, d) => `${n}: driver from ${d}.`
  },
  disco: {
    titulo: (u, usos) => `Drive ${u} (${usos})`,
    uso: { jogo: 'game', projetos: 'projects' },
    ssd: 'SSD',
    hd: 'HDD: the game loads slowly and stutters while moving around the map. Prefer an SSD',
    tipoDesconhecido: 'Type not identified',
    livre: (g) => `${g} free.`,
    pouco: (g) => `only ${g} free: updates and the shader cache need room.`,
    quase: (g) => `almost full (${g} free): free up space before installing or updating.`
  },
  smt: {
    titulo: 'SMT / Hyper-Threading',
    ligado: (n, t) => `${n} cores and ${t} threads.`,
    desligado: (n) =>
      `${n} cores and ${n} threads: SMT/Hyper-Threading is off or the processor lacks it. If it has it, turn it on in the BIOS.`,
    desconhecido: 'Could not read the processor.'
  },
  ram: {
    titulo: 'RAM speed',
    abaixo: (c, p) =>
      `At ${c} MT/s, below the ${p} MT/s the module supports. Turn on XMP (Intel) or EXPO (AMD) in the BIOS.`,
    ok: (c) =>
      `At ${c} MT/s. If the module is faster, turn on XMP (Intel) or EXPO (AMD) in the BIOS.`,
    desconhecido: 'Could not read the speed.'
  },
  rebar: {
    titulo: 'Resizable BAR',
    detalhe:
      'Cannot be checked from here. If the motherboard and the card support it, turn on "Above 4G Decoding" and "Re-Size BAR Support" in the BIOS.'
  }
}
