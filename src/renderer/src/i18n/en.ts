// Interface texts in English (keys come from pt.ts).
import type { TextosCompat } from '@shared/compat'
import type { Chave } from './pt'

export const en: Record<Chave, string> = {
  'nav.projetos': 'Projects',
  'nav.downloads': 'Downloads',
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

  'versao.teste': 'test',
  'versao.completo': 'Full',
  'versao.atualizacao': 'Update',
  'versao.semHash': 'no hash',
  'versao.hashApi': 'SHA-256 (GitHub API): {hash}',
  'versao.hashArquivo': 'SHA-256 (hashes file): {hash}',
  'versao.notas': 'Release notes',

  'backups.titulo': 'Save backups',
  'backups.explicacao':
    'Made before updating, repairing, switching versions and uninstalling (up to 10 per project). Caches and logs are left out.',
  'backups.savesFora':
    'This project keeps its saves outside the install folder, so they are not in the backup.',
  'backups.nenhum': 'No backups yet.',
  'backups.fazerAgora': 'Back up now',
  'backups.fazendo': 'Copying…',
  'backups.feito': 'Backup saved to {pasta}.',
  'backups.abrir': 'Open',
  'backups.abrirTodos': 'Open backups folder',
  'backups.manual': 'made by you',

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
  'config.token': 'GitHub token (optional)',
  'config.tokenExplicacao':
    'Without a token, GitHub allows 60 requests per hour. With a personal token (fine-grained, no permissions), 5000. It is stored encrypted by Windows.',
  'config.semToken': 'No token.',
  'config.tokenSalvo': 'Token saved.',
  'config.tokenVariavel':
    'The LAUNCHERVI_GITHUB_TOKEN variable is set and takes precedence over the saved token.',
  'config.salvarToken': 'Check and save',
  'config.verificando': 'Checking…',
  'config.removerToken': 'Remove token',
  'config.tokenOk': 'Token accepted: {limite} requests per hour ({restante} left now).',
  'config.tokenRemovido': 'Token removed.',
  'config.sobre': 'About',
  'config.aviso':
    'LauncherVI does not distribute game files: it downloads the projects from each author’s GitHub releases (all GPL-3.0).'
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
