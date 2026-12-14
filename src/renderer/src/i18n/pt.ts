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
  'cartao.espelho': 'espelho',
  'cartao.experimental': 'experimental',
  'cartao.experimentalDica':
    'Projeto experimental, para testers: espere bugs que as versões normais não têm.',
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
  'instalacao.apagarCache': 'Apagar também o cache fora da instalação ({tamanho})',
  'instalacao.cacheFica':
    'O cache em {pasta} fica no disco: ele é usado também fora do LauncherVI.',
  'instalacao.cacheApagado': 'Cache fora da instalação apagado ({tamanho} liberados).',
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
  'jogo.atalho': 'Atalho na área de trabalho',
  'jogo.atalhoDica':
    'Cria na área de trabalho um atalho que abre o LauncherVI e já inicia este projeto',
  'jogo.fechar': 'Fechar jogo',
  'jogo.fechando': 'Fechando…',
  'jogo.fecharDica':
    'Feche pelo jogo, com Alt+F4 ou por este botão, nunca pelo Gerenciador de Tarefas: fechado à força, o jogo não grava o cache e a próxima partida pode abrir em Modo Seguro.',
  'jogo.naoFechou': 'O jogo não fechou em 10 segundos ({abertos}).',
  'jogo.semJanela': 'O jogo ainda não tem janela para receber o pedido ({abertos}).',
  'jogo.forcarExplica':
    'Forçar encerra só os processos que o LauncherVI abriu nesta partida. O jogo não grava o cache ao sair e a próxima partida pode abrir em Modo Seguro.',
  'jogo.forcar': 'Forçar',
  'jogo.forcando': 'Encerrando…',

  'shaders.titulo': 'Shaders',
  'shaders.prontos': 'prontos.',
  'shaders.parcial':
    'versão nova: a próxima partida vai recompilar (prepare antes para jogar sem esperar).',
  'shaders.frio': 'a 1ª partida vai compilar (de 10 a 30 minutos).',
  'shaders.frioPartida':
    'a 1ª partida vai compilar (de 10 a 30 minutos). A preparação só vale a partir da 2ª: ela monta o que as partidas anotaram.',
  'shaders.peloLauncher': 'O launcher do projeto prepara os shaders sozinho antes de jogar.',
  'shaders.oferta':
    'Versão nova instalada. Preparar os shaders agora, para a próxima partida não ficar compilando?',
  'shaders.prepararAgora': 'Preparar agora',
  'shaders.agoraNao': 'Agora não',
  'shaders.preparar': 'Preparar shaders',
  'shaders.parar': 'Parar',
  'shaders.dica': 'Compila os shaders e pipelines antes de jogar, sem abrir o jogo.',
  'shaders.dicaJanela':
    'Abre o jogo parado no menu, monta os pipelines das partidas anteriores e fecha sozinho.',
  'shaders.threads': 'Threads da preparação',
  'shaders.threadsPadrao': 'Padrão do projeto',
  'shaders.threadsMaximo': 'Máximo',
  'shaders.antes': 'Preparar sozinho antes de jogar quando a versão mudar',
  'shaders.antesDica':
    'Ao clicar em Jogar depois de atualizar ou trocar de versão, prepara os shaders primeiro e depois abre o jogo.',
  'shaders.naoFechou': 'A janela da preparação não fechou em 10 segundos ({abertos}).',
  'shaders.forcarExplica':
    'Forçar encerra só os processos da preparação. O que já foi gravado fica; a próxima partida monta o resto.',
  'shaders.preparando': 'Preparando shaders',
  'shaders.contagem': '{feitos} de {total}',
  'shaders.janelaAbre':
    'A janela do jogo fica parada no menu e fecha sozinha ao terminar. Não feche pelo Gerenciador de Tarefas.',
  'shaders.preparandoAntes': 'Preparando shaders…',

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
  'versoes.copiarDe':
    'Copiar saves, controles e a pasta do jogo do {projeto} instalado (a pasta dele só é lida)',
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
  'versoes.doEspelho': 'no espelho {servidor} (o GitHub não respondeu)',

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

  'cache.titulo': 'Cache e espaço',
  'cache.explicacao':
    'Shaders e pipelines que o jogo guarda para abrir mais rápido. Limpar resolve um cache corrompido; o jogo refaz tudo na próxima partida.',
  'cache.total': 'Total: {tamanho}',
  'cache.medindo': 'Medindo…',
  'cache.medirDeNovo': 'Medir de novo',
  'cache.medidoEm': 'medido às {hora}',
  'cache.arquivo': '1 arquivo',
  'cache.arquivos': '{n} arquivos',
  'cache.naoExiste': 'ainda não existe (o jogo cria na primeira partida)',
  'cache.fora': 'fora da instalação',
  'cache.foraDica': 'Fica fora da pasta da instalação e continua no disco depois de desinstalar.',
  'cache.compartilhado': 'compartilhado',
  'cache.compartilhadoDica':
    'Também é usado por outro programa (o launcher do próprio projeto ou o larp original).',
  'cache.abrir': 'Abrir pasta',
  'cache.limpar': 'Limpar',
  'cache.limpando': 'Limpando…',
  'cache.confirma':
    'Limpar {rotulo} ({tamanho})? A próxima partida vai demorar mais para abrir, porque os shaders são recompilados. Os saves não são apagados.',
  'cache.confirmaCompartilhado':
    'Esta pasta também é usada fora do LauncherVI: lá a próxima partida também vai demorar mais.',
  'cache.limpo': '{tamanho} liberados.',
  'cache.nadaALimpar': 'Não havia nada para limpar.',
  'cache.anterior': 'Versão {tag} guardada como volta: {tamanho}',
  'cache.anteriorDica': 'Fica no disco para voltar de versão sem baixar de novo.',
  'cache.bloqueadoJogo': 'Feche o jogo para limpar o cache.',
  'cache.bloqueadoOperacao': 'Espere a operação em andamento terminar.',
  'cache.gpu.directx': 'Cache do DirectX (Windows)',
  'cache.gpu.directxDica':
    'Shaders que o Windows compila para as versões instaladas deste projeto. Cada versão instalada numa pasta nova começa um cache do zero; o das versões apagadas sai sozinho.',
  'cache.gpu.placa': 'Cache da placa de vídeo ({fabricante})',
  'cache.gpu.placaDica':
    'Shaders que o driver da placa guarda para este projeto. Continua valendo depois de atualizar.',
  'cache.gpu.sistema': 'do sistema',
  'cache.gpu.sistemaDica':
    'Fica numa pasta do Windows ou do driver da placa, fora do LauncherVI, e não entra no total acima.',
  'cache.gpu.compartilhadoCom': 'compartilhado com {projetos}',
  'cache.gpu.confirma':
    'Apagar {rotulo} deste projeto ({tamanho})? O jogo vai recompilar os shaders e pode travar mais nas primeiras partidas.',
  'cache.gpu.directxNaFrase': 'o cache do DirectX (Windows)',
  'cache.gpu.placaNaFrase': 'o cache da placa de vídeo ({fabricante})',
  'cache.gpu.confirmaCompartilhado':
    'Este cache também é usado por {projetos}: eles também vão recompilar os shaders.',
  'cache.gpu.compartilhadoDica':
    'O driver não separa este cache por projeto: esses projetos usam um exe com o mesmo nome (NVIDIA) ou também o alteraram nas partidas deles (AMD e Intel).',
  'cache.rotulo.shaders': 'Shaders e pipelines',
  'cache.rotulo.larp': 'Cache do larp',
  'cache.rotulo.bandaid': 'Cache do Bandaid',
  'cache.rotulo.vodka': 'Cache do VODKA',
  'armazenamento.titulo': 'Armazenamento',
  'armazenamento.explicacao':
    'Para onde foi o espaço em disco: cada projeto instalado (instalação, cache e versão anterior guardada) e as pastas do próprio launcher.',
  'armazenamento.nenhum': 'Nenhum projeto instalado.',
  'armazenamento.partes': 'instalação {instalacao} · cache {cache}',
  'armazenamento.anterior': '{tag} guardada {tamanho}',
  'armazenamento.limparCache': 'Limpar cache',
  'armazenamento.apagarAnterior': 'Apagar {tag}',
  'armazenamento.apagar': 'Apagar',
  'armazenamento.apagando': 'Apagando…',
  'armazenamento.downloads': 'Downloads incompletos ou abandonados',
  'armazenamento.downloadsDica':
    'Arquivos baixados pela metade (.part) ou que sobraram em downloads\\ sem um download em andamento. Um download apagado recomeça do zero.',
  'armazenamento.downloadsEmUso': '+ {tamanho} de downloads em andamento ou pausados (ficam)',
  'armazenamento.cacheApi': 'Cache da API do GitHub',
  'armazenamento.cacheApiDica':
    'Lista de versões e hashes guardados para abrir mais rápido e funcionar sem internet. É pequeno e é refeito sozinho.',
  'armazenamento.backups': 'Backups dos saves',
  'armazenamento.backupsQuantidade': '{n} backups',
  'armazenamento.umBackup': '1 backup',
  'armazenamento.backupsDica':
    'Os 10 backups mais novos de cada projeto. Veja e abra cada um na página do projeto.',
  'armazenamento.confirmaCache':
    'Limpar o cache de {projeto} ({tamanho})? A próxima partida vai demorar mais para abrir, porque os shaders são recompilados. Os saves não são apagados.',
  'armazenamento.confirmaAnterior':
    'Apagar a versão {tag} de {projeto} ({tamanho})? Os saves dela vão antes para um backup, mas depois disso não dá mais para voltar para ela sem baixar de novo.',
  'armazenamento.confirmaDownloads':
    'Apagar os downloads incompletos ou abandonados ({tamanho})? Se você instalar essa versão de novo, o download recomeça do zero.',
  'armazenamento.abrirPasta': 'Abrir a pasta do launcher',
  'armazenamento.cachesGpu': 'Cache de shaders do Windows e da placa de vídeo',
  'armazenamento.cachesGpuDica':
    'Shaders que os jogos guardam fora do LauncherVI. O tamanho de cada projeto aparece na página dele.',
  'armazenamento.cachesGpuPartes': 'DirectX {directx} · placa de vídeo {placa}',
  'armazenamento.cachesGpuSobra':
    '{tamanho} de versões que já saíram (estavam em uso; saem na próxima abertura)',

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
  'fase.copiando': 'Copiando',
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
  'pastaJogo.conferindo': 'Conferindo os arquivos do jogo (SHA-256)…',
  'pastaJogo.conferidos': 'Arquivos do jogo conferidos: batem com a versão {versao}.',
  'pastaJogo.diferentes':
    'Diferente da versão {versao}: {lista}. É outra versão do jogo ou o dump está corrompido; se o jogo não abrir ou cair, copie esses arquivos (ou a pasta inteira) de novo.',
  'pastaJogo.faltando':
    'Faltando: {lista}. O dump está incompleto: copie a pasta inteira do jogo de novo.',
  'pastaJogo.ilegiveis': 'Não deu para ler agora (em uso?): {lista}.',
  'pastaJogo.conferirDeNovo': 'Conferir de novo',
  'pastaJogo.erroConferir': 'Não deu para conferir os arquivos do jogo: {erro}',
  'projeto.jogoDiferente':
    'Os arquivos da pasta do jogo não batem com a versão {versao}: o jogo pode não abrir ou cair.',
  'projeto.verPastaJogo': 'Ver a pasta do jogo',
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

  'checagem.titulo': 'Checar o PC',
  'checagem.explicacao':
    'Confere as configurações do Windows que mais derrubam ou travam os projetos. Só lê: nada muda sem você clicar em Corrigir.',
  'checagem.lendo': 'Checando o PC…',
  'checagem.deNovo': 'Checar de novo',
  'checagem.feitaEm': 'Checado às {hora}.',
  'checagem.ruins': '{n} ruim(ns)',
  'checagem.avisos': '{n} aviso(s)',
  'checagem.tudoOk': 'Nada a corrigir.',
  'checagem.estado.ok': 'OK',
  'checagem.estado.aviso': 'Atenção',
  'checagem.estado.ruim': 'Ruim',
  'checagem.estado.info': 'Info',
  'checagem.corrigir': 'Corrigir',
  'checagem.semAdmin': 'sem administrador',
  'checagem.admin': 'pede administrador',
  'checagem.reinicio': 'vale depois de reiniciar o Windows',
  'checagem.corrigirAdmin': 'Corrigir os {n} como administrador',
  'checagem.corrigirAdminNota':
    'Um só pedido de administrador do Windows (UAC) para os itens marcados "pede administrador". Valem depois de reiniciar.',
  'checagem.erro': 'Não deu para checar o PC: {erro}',
  'checagem.atalhoUm': 'O PC tem 1 item que pode derrubar ou travar o jogo.',
  'checagem.atalhoVarios': 'O PC tem {n} itens que podem derrubar ou travar o jogo.',
  'checagem.abrir': 'Checar o PC',
  'checagem.paginacao': 'Arquivo de paginação agora: {estado}',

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
  'config.aparencia': 'Aparência',
  'config.fundo': 'Imagem de fundo',
  'config.fundoExplicacao':
    'O fundo padrão é uma foto de Miami no pôr do sol. Você pode trocar por uma imagem sua (PNG, JPG ou WebP, até 15 MB), como um print do jogo.',
  'config.fundoProprio': 'Usando uma imagem sua.',
  'config.fundoPadrao': 'Usando o fundo padrão.',
  'config.escolherFundo': 'Escolher imagem…',
  'config.fundoPadraoVoltar': 'Voltar ao padrão',
  'config.fundoSalvo': 'Fundo trocado.',
  'config.creditos':
    'Fotos: Unsplash (Zoshua Colah, Denys Kostyuchenko, Santiago Avila Caro, kilarov, Marcelo Cidrack, Andre Benz, Ryan Spencer, Marcos Rivas, Nik Iurev).',
  'inicio.destaque': 'Em destaque',
  'inicio.todos': 'Todos os projetos',
  'inicio.instalados': '{n} instalado(s)',
  'notif.pronto': '{operacao} da {tag} concluída.',
  'notif.falhou': '{operacao} da {tag} falhou.',
  'notif.jogoErro': 'O jogo fechou com erro.',
  'notif.agora': 'agora',
  'notif.fechar': 'Fechar aviso',
  'nav.marca': 'Launcher',
  'nav.online': '{n} online',
  'nav.jogando': '{n} jogando',
  'nav.onlineNinguem': 'Ninguém jogando agora',
  'config.contador': 'Mostrar quantos estão online',
  'config.contadorNota':
    'O launcher avisa um servidor que está aberto, com um código anônimo e o projeto que está rodando (sem nome nem dados do PC). Desligado, não manda nada.',
  'config.discord': 'Mostrar a partida no Discord',
  'config.discordNota':
    'Com o Discord aberto, seu perfil mostra o projeto e a versão que estão rodando, com o tempo de jogo. Sem o Discord aberto, não faz nada.',
  'visual.titulo': 'Visual dos projetos',
  'visual.explicacao': 'Como a tela inicial mostra os projetos. Também dá para trocar por lá.',
  'visual.grade': 'Cards em grade',
  'visual.gradeNota': 'Lado a lado, com a capa em cima.',
  'visual.lista': 'Lista de cards',
  'visual.listaNota': 'Um embaixo do outro, com a capa ao lado.',
  'config.sobre': 'Sobre',
  'config.aviso':
    'O LauncherVI não distribui arquivos do jogo: ele baixa os projetos das releases do GitHub de cada autor (todos GPL-3.0).',
  'atual.titulo': 'Atualizações do LauncherVI',
  'atual.versao': 'Versão instalada: {versao}',
  'atual.desativado': 'Só o LauncherVI instalado pelo instalador se atualiza sozinho.',
  'atual.ocioso': 'Ainda não procurou atualizações nesta sessão.',
  'atual.verificando': 'Procurando versão nova…',
  'atual.atualizado': 'Você está na versão mais nova.',
  'atual.baixando': 'Baixando a versão {versao}… {progresso}%',
  'atual.pronta':
    'A versão {versao} foi baixada. Ela é instalada ao reiniciar ou quando você fechar o launcher.',
  'atual.verificadoEm': 'Última verificação: {quando}',
  'atual.verificar': 'Procurar agora',
  'atual.reiniciar': 'Reiniciar e atualizar',
  'atual.faixa': 'O LauncherVI {versao} está pronto para instalar.',
  'atual.explicacao':
    'O launcher procura versões novas ao abrir e a cada 6 horas, baixa em segundo plano e instala ao reiniciar. Os projetos instalados, os saves e as configurações continuam onde estão.'
} as const

export type Chave = keyof typeof pt

export const TEXTOS_COMPAT_PT_UI = TEXTOS_COMPAT_PT
