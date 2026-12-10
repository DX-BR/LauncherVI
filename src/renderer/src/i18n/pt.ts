// Textos da interface em português (o idioma de referência: as chaves saem daqui).
import { TEXTOS_COMPAT_PT } from '@shared/compat'

export const pt = {
  'nav.projetos': 'Projetos',
  'nav.downloads': 'Downloads',
  'nav.configuracoes': 'Configurações',

  'acao.instalar': 'Instalar',
  'acao.atualizarPara': 'Atualizar para {tag}',
  'acao.cancelar': 'Cancelar',
  'acao.voltar': 'Voltar',

  'inicio.titulo': 'Projetos',
  'inicio.subtitulo': 'Instale, atualize e jogue os projetos larp num só lugar.',
  'inicio.semPastaJogo':
    'A pasta do jogo ainda não foi escolhida: ela vale para todos os projetos.',

  'cartao.instalada': 'Instalada',
  'cartao.maisNova': 'Mais nova',
  'cartao.naoInstalado': 'não instalado',
  'cartao.semConsulta': 'não deu para consultar',
  'cartao.detalhes': 'Detalhes',
  'cartao.emAndamento': 'Em andamento…',
  'cartao.escolherVersao': 'Escolher versão',
  'cartao.resolver': 'Ver o que falta',
  'cartao.pastaSumiu': 'A pasta da instalação sumiu.',
  'cartao.precisaConfigurar': 'Falta configurar antes de jogar.',
  'cartao.precisaPastaJogo': 'Escolha a pasta do jogo para jogar.',

  'compat.ok': 'Compatível com o seu PC',
  'compat.aviso': 'Atenção',
  'compat.incompativel': 'Não feito para o seu PC',
  'compat.desconhecido': 'Compatibilidade desconhecida',

  'req.titulo': 'Requisitos',
  'req.vram': '{gb} GB+ VRAM',
  'req.ram': '{gb} GB RAM recomendados',
  'req.avx2': 'CPU com AVX2',

  'links.repo': 'Repositório',
  'links.releases': 'Releases',
  'links.discussoes': 'Discussões',
  'links.comunidade': 'Comunidade',

  'projeto.semPastaJogo': 'A pasta do jogo não está escolhida (ou não é válida).',
  'projeto.escolherPasta': 'Escolher a pasta do jogo',

  'instalacao.titulo': 'Instalação',
  'instalacao.instaladoEm': 'instalado em {data}',
  'instalacao.atualizadoEm': 'atualizado em {data}',
  'instalacao.versaoNoDisco': 'O launcher do projeto se atualizou sozinho: a pasta está na {tag}.',
  'instalacao.anterior': 'Versão anterior ({tag}) mantida em',
  'instalacao.pastaAusente':
    'A pasta da instalação não existe mais. Use Reparar para baixar de novo, ou desinstale.',
  'instalacao.reparar': 'Reparar',
  'instalacao.repararDica': 'Baixa de novo a versão instalada e extrai por cima, mantendo os saves',
  'instalacao.repararConfirma':
    'Reparar baixa a {tag} de novo e extrai por cima, refazendo os passos de instalação. Saves e configurações ficam (e vão para o backup antes).',
  'instalacao.abrirPasta': 'Abrir pasta',
  'instalacao.desinstalar': 'Desinstalar',
  'instalacao.desinstalarConfirma': 'Desinstalar {tag}? A pasta do projeto será apagada.',
  'instalacao.apagarSaves': 'Apagar também os saves (inclusive os backups)',
  'instalacao.savesVoltam':
    'Os saves vão para o backup e voltam sozinhos se você instalar o projeto de novo.',
  'instalacao.desinstalado': 'Desinstalado.',
  'instalacao.desinstaladoBackup': 'Desinstalado. Saves guardados em {pasta}.',

  'jogo.jogar': 'Jogar',
  'jogo.jogando': 'Jogando…',
  'jogo.iniciando': 'Iniciando…',
  'jogo.rodando': 'Rodando',
  'jogo.rodandoDesde': 'Rodando desde {hora} ({oque})',
  'jogo.encerradoOk': '{oque} encerrado às {hora} normalmente.',
  'jogo.encerradoSemCodigo': '{oque} encerrado às {hora} (sem código de saída).',
  'jogo.encerradoCodigo': '{oque} encerrado às {hora} com o código {codigo} ({hex}).',
  'jogo.saidaCompleta': 'Saída completa:',
  'jogo.modoLauncher': 'Launcher do projeto',
  'jogo.modoDireto': 'Direto (sem o launcher)',
  'jogo.useConfigurar': 'Use “Configurar” antes de jogar.',
  'jogo.configurar': 'Configurar',
  'jogo.configurarDica': 'Abre o configure.cmd do projeto num terminal, já com a pasta do jogo',
  'jogo.terminalAberto': 'Terminal aberto…',
  'jogo.nvidiaDica': 'Roda nv-profile como administrador (o Windows pede permissão)',
  'jogo.aguardandoAdmin': 'Aguardando o administrador…',
  'jogo.ajusteNvidia': 'Ajuste NVIDIA (shader heap {mb} MB)',
  'jogo.abrirLogs': 'Abrir pasta de logs',
  'jogo.zipLogs': 'Gerar zip de logs',
  'jogo.gerandoZip': 'Gerando zip…',

  'versoes.titulo': 'Versões',
  'versoes.deTeste': 'Versões de teste',
  'versoes.verificar': 'Verificar agora',
  'versoes.consultando': 'Consultando…',
  'versoes.variante': 'Variante',
  'versoes.versao': 'Versão',
  'versoes.recomendada': 'recomendada para o seu PC',
  'versoes.instalada': 'instalada',
  'versoes.maisNova': 'mais nova',
  'versoes.nenhuma': 'Nenhuma versão publicada para esta variante.',
  'versoes.soEmTeste': 'Só existe em versão de teste. Ative “Versões de teste” para ver.',
  'versoes.carregandoDetalhes': 'Carregando os pacotes desta versão…',
  'versoes.runtimes': 'Runtimes (D3D12 e SDL3 sempre vão)',
  'versoes.estaInstalada': 'Esta é a versão instalada.',
  'versoes.instalarVersao': 'Instalar {tag}',
  'versoes.trocarPara': 'Trocar para {tag}',
  'versoes.operacaoEmAndamento': 'Já há uma operação deste projeto em andamento.',
  'versoes.confirmaAvancar': 'Trocar de {de} para {para}?',
  'versoes.confirmaVoltar':
    'Voltar de {de} para {para}? A versão mais antiga vai numa pasta nova, levando os saves; a {de} fica como volta.',
  'versoes.confirmaVariante':
    'Trocar de {de} para {para} ({tag})? A outra variante vai numa pasta nova, levando os saves; a atual fica como volta.',
  'versoes.confirmaBackup': 'Os saves vão para o backup antes.',
  'versoes.consultadoEm': 'Consultado em {data}',
  'versoes.dadosSalvos': '(dados salvos)',

  'versao.teste': 'teste',
  'versao.completo': 'Completo',
  'versao.atualizacao': 'Atualização',
  'versao.semHash': 'sem hash',
  'versao.hashApi': 'SHA-256 (API do GitHub): {hash}',
  'versao.hashArquivo': 'SHA-256 (arquivo de hashes): {hash}',
  'versao.notas': 'Notas da versão',

  'backups.titulo': 'Backups dos saves',
  'backups.explicacao':
    'Feitos antes de atualizar, reparar, trocar de versão e desinstalar (até 10 por projeto). Caches e logs ficam de fora.',
  'backups.savesFora':
    'Os saves deste projeto ficam fora da pasta da instalação e não entram no backup.',
  'backups.nenhum': 'Nenhum backup ainda.',
  'backups.fazerAgora': 'Fazer backup agora',
  'backups.fazendo': 'Copiando…',
  'backups.feito': 'Backup feito em {pasta}.',
  'backups.abrir': 'Abrir',
  'backups.abrirTodos': 'Abrir pasta dos backups',
  'backups.manual': 'feito por você',

  'downloads.titulo': 'Downloads',
  'downloads.explicacao':
    'Instalações, atualizações e reparos desta sessão, um por projeto. Um download pausado continua de onde parou, mesmo depois de fechar o launcher.',
  'downloads.vazio': 'Nenhum download nesta sessão.',

  'download.deTotal': '{feito} de {total}',
  'download.tentativa': 'tentativa {n} de 3',
  'download.pausar': 'Pausar',
  'download.retomar': 'Retomar',
  'download.concluido': '{operacao} de {tag} concluída.',
  'download.cancelado': '{operacao} de {tag} cancelada.',
  'download.falhou': '{operacao} de {tag} falhou: {erro}',
  'download.falhouCurto': 'A última operação falhou. Veja os detalhes.',

  'fase.baixando': 'Baixando',
  'fase.pausado': 'Pausado',
  'fase.verificando': 'Conferindo SHA-256',
  'fase.extraindo': 'Extraindo',
  'fase.instalando': 'Instalando',
  'fase.concluido': 'Pronto',
  'fase.erro': 'Falhou',
  'fase.cancelado': 'Cancelado',

  'operacao.instalar': 'Instalação',
  'operacao.atualizar': 'Atualização',
  'operacao.trocar': 'Troca de versão',
  'operacao.reparar': 'Reparação',

  'pastaJogo.titulo': 'Pasta do jogo',
  'pastaJogo.explicacao':
    'A pasta da sua cópia do jogo, com o game_scarlett_master.exe e os arquivos .rpf. Vale para todos os projetos.',
  'pastaJogo.naoEscolhida': 'Ainda não escolhida.',
  'pastaJogo.naoSalva': 'Esta pasta não foi salva.',
  'pastaJogo.escolher': 'Escolher pasta…',
  'pastaJogo.trocar': 'Trocar pasta…',
  'pastaJogo.usarSugerida': 'Usar a subpasta sugerida',

  'pc.titulo': 'Seu PC',
  'pc.simulado': 'simulado',
  'pc.detectando': 'Detectando placa de vídeo e processador…',
  'pc.gpu': 'Placa de vídeo',
  'pc.outras': 'Outras',
  'pc.cpu': 'Processador',
  'pc.memoria': 'Memória',
  'pc.vramDesconhecida': 'VRAM desconhecida',
  'pc.naoIdentificada': 'não identificada',
  'pc.desconhecido': 'desconhecido',
  'pc.semAvx2': 'sem AVX2',

  'config.titulo': 'Configurações',
  'config.pastaInstalacao': 'Pasta de instalação',
  'config.pastaInstalacaoExplicacao':
    'Onde os projetos são instalados (uma subpasta por projeto). Vale para as próximas instalações; as que já existem continuam onde estão. Fora de Program Files.',
  'config.padrao': 'padrão',
  'config.trocarPasta': 'Trocar pasta…',
  'config.voltarPadrao': 'Voltar à padrão',
  'config.pastaSalva': 'Pasta de instalação salva.',
  'config.preferencias': 'Preferências',
  'config.idioma': 'Idioma',
  'config.idiomaSistema': 'O do Windows',
  'config.idiomaNota':
    'Muda os textos da interface. Mensagens dos projetos e diagnósticos continuam em português.',
  'config.testeTodos': 'Mostrar versões de teste em todos os projetos',
  'config.testeTodosNota':
    'Mudar aqui desfaz a escolha de cada projeto; depois, cada um ainda pode mudar a sua na página dele.',
  'config.token': 'Token do GitHub (opcional)',
  'config.tokenExplicacao':
    'Sem token, o GitHub permite 60 consultas por hora. Com um token pessoal (fine-grained, sem nenhuma permissão), 5000. Ele fica guardado cifrado pelo Windows.',
  'config.semToken': 'Sem token.',
  'config.tokenSalvo': 'Token salvo.',
  'config.tokenVariavel':
    'A variável LAUNCHERVI_GITHUB_TOKEN está definida e vale mais que o token salvo.',
  'config.salvarToken': 'Conferir e salvar',
  'config.verificando': 'Conferindo…',
  'config.removerToken': 'Remover token',
  'config.tokenOk': 'Token aceito: {limite} consultas por hora ({restante} restantes agora).',
  'config.tokenRemovido': 'Token removido.',
  'config.sobre': 'Sobre',
  'config.aviso':
    'O LauncherVI não distribui arquivos do jogo: ele baixa os projetos das releases do GitHub de cada autor (todos GPL-3.0).'
} as const

export type Chave = keyof typeof pt

export const TEXTOS_COMPAT_PT_UI = TEXTOS_COMPAT_PT
