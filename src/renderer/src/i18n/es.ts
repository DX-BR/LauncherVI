// Textos de la interfaz en español (las claves vienen de pt.ts).
import type { TextosChecagem } from '@shared/checagem'
import type { TextosCompat } from '@shared/compat'
import type { Chave } from './pt'

export const es: Record<Chave, string> = {
  'nav.projetos': 'Proyectos',
  'nav.downloads': 'Descargas',
  'nav.mods': 'Mods',
  'nav.servidores': 'Servidores',
  'nav.configuracoes': 'Configuración',

  'acao.instalar': 'Instalar',
  'acao.atualizarPara': 'Actualizar a {tag}',
  'acao.cancelar': 'Cancelar',
  'acao.voltar': 'Volver',

  'inicio.titulo': 'Proyectos',
  'inicio.subtitulo': 'Instala, actualiza y juega los proyectos de larp en un solo lugar.',
  'inicio.semPastaJogo':
    'Aún no se eligió la carpeta del juego: es la misma para todos los proyectos.',

  'cartao.instalada': 'Instalada',
  'cartao.maisNova': 'Más reciente',
  'cartao.naoInstalado': 'no instalado',
  'cartao.semConsulta': 'no se pudo consultar',
  'cartao.espelho': 'espejo',
  'cartao.experimental': 'experimental',
  'cartao.experimentalDica':
    'Proyecto experimental, para testers: espera errores que las versiones normales no tienen.',
  'cartao.detalhes': 'Detalles',
  'cartao.emAndamento': 'En curso…',
  'cartao.escolherVersao': 'Elegir versión',
  'cartao.resolver': 'Ver qué falta',
  'cartao.pastaSumiu': 'La carpeta de instalación ya no existe.',
  'cartao.precisaConfigurar': 'Hay que configurarlo antes de jugar.',
  'cartao.precisaPastaJogo': 'Elige la carpeta del juego para jugar.',

  'compat.ok': 'Compatible con tu PC',
  'compat.aviso': 'Atención',
  'compat.incompativel': 'No está hecho para tu PC',
  'compat.desconhecido': 'Compatibilidad desconocida',

  'req.titulo': 'Requisitos',
  'req.vram': '{gb} GB+ de VRAM',
  'req.ram': '{gb} GB de RAM recomendados',
  'req.avx2': 'Procesador con AVX2',

  'links.repo': 'Repositorio',
  'links.releases': 'Releases',
  'links.discussoes': 'Discusiones',
  'links.comunidade': 'Comunidad',

  'projeto.semPastaJogo': 'La carpeta del juego no está elegida (o no es válida).',
  'projeto.escolherPasta': 'Elegir la carpeta del juego',

  'instalacao.titulo': 'Instalación',
  'instalacao.instaladoEm': 'instalado el {data}',
  'instalacao.atualizadoEm': 'actualizado el {data}',
  'instalacao.versaoNoDisco':
    'El launcher del proyecto se actualizó solo: la carpeta está en {tag}.',
  'instalacao.anterior': 'Versión anterior ({tag}) guardada en',
  'instalacao.pastaAusente':
    'La carpeta de instalación ya no existe. Usa Reparar para descargarla de nuevo, o desinstala.',
  'instalacao.reparar': 'Reparar',
  'instalacao.repararDica':
    'Descarga otra vez la versión instalada y la extrae encima, conservando las partidas guardadas',
  'instalacao.repararConfirma':
    'Reparar descarga {tag} otra vez y la extrae encima de la carpeta, rehaciendo los pasos de instalación. Las partidas guardadas y la configuración se conservan (y antes se hace una copia de seguridad).',
  'instalacao.abrirPasta': 'Abrir carpeta',
  'instalacao.desinstalar': 'Desinstalar',
  'instalacao.desinstalarConfirma': '¿Desinstalar {tag}? Se borrará la carpeta del proyecto.',
  'instalacao.apagarSaves':
    'Borrar también las partidas guardadas (incluidas las copias de seguridad)',
  'instalacao.savesVoltam':
    'Las partidas guardadas van a la copia de seguridad y vuelven solas si instalas el proyecto de nuevo.',
  'instalacao.apagarCache': 'Borrar también la caché fuera de la instalación ({tamanho})',
  'instalacao.cacheFica':
    'La caché en {pasta} se queda en el disco: otra instalación también la usa.',
  'instalacao.cacheApagado': 'Caché fuera de la instalación borrada ({tamanho} liberados).',
  'instalacao.desinstalado': 'Desinstalado.',
  'instalacao.desinstaladoBackup': 'Desinstalado. Partidas guardadas conservadas en {pasta}.',

  'jogo.jogar': 'Jugar',
  'jogo.jogando': 'Jugando…',
  'jogo.iniciando': 'Iniciando…',
  'jogo.rodando': 'En ejecución',
  'jogo.rodandoDesde': 'En ejecución desde las {hora} ({oque})',
  'jogo.encerradoOk': '{oque} se cerró a las {hora} con normalidad.',
  'jogo.encerradoSemCodigo': '{oque} se cerró a las {hora} (sin código de salida).',
  'jogo.encerradoCodigo': '{oque} se cerró a las {hora} con el código {codigo} ({hex}).',
  'jogo.saidaCompleta': 'Salida completa:',
  'jogo.modoLauncher': 'Launcher del proyecto',
  'jogo.modoDireto': 'Directo (sin el launcher)',
  'jogo.useConfigurar': 'Usa “Configurar” antes de jugar.',
  'jogo.configurar': 'Configurar',
  'jogo.configurarDica':
    'Abre el configure.cmd del proyecto en una terminal, con la carpeta del juego ya indicada',
  'jogo.terminalAberto': 'Terminal abierta…',
  'jogo.nvidiaDica': 'Ejecuta nv-profile como administrador (Windows pide permiso)',
  'jogo.aguardandoAdmin': 'Esperando al administrador…',
  'jogo.ajusteNvidia': 'Ajuste NVIDIA (shader heap {mb} MB)',
  'jogo.abrirLogs': 'Abrir carpeta de logs',
  'jogo.zipLogs': 'Crear zip de los logs',
  'jogo.gerandoZip': 'Creando zip…',
  'jogo.atalho': 'Acceso directo en el escritorio',
  'jogo.atalhoDica':
    'Crea en el escritorio un acceso directo que abre LauncherVI e inicia este proyecto',
  'jogo.fechar': 'Cerrar juego',
  'jogo.fechando': 'Cerrando…',
  'jogo.fecharDica':
    'Cierra desde el juego, con Alt+F4 o con este botón, nunca desde el Administrador de tareas: si se cierra a la fuerza, el juego no guarda la caché y la próxima partida puede abrir en Modo Seguro.',
  'jogo.naoFechou': 'El juego no se cerró en 10 segundos ({abertos}).',
  'jogo.semJanela': 'El juego todavía no tiene ventana para recibir el pedido ({abertos}).',
  'jogo.forcarExplica':
    'Forzar termina solo los procesos que LauncherVI abrió en esta partida. El juego no guarda la caché al salir y la próxima partida puede abrir en Modo Seguro.',
  'jogo.jogarSemMods': 'Jugar sin mods',
  'jogo.jogarSemModsDica':
    'Solo en esta partida, con LARP_NO_MODS=1: los mods se quedan en la carpeta, pero el juego no los carga.',
  'jogo.forcar': 'Forzar',
  'crash.ajuda': 'Qué hacer ahora',
  'crash.voltarExplica':
    'La partida se cerró pocos días después de cambiar de versión. Puedes volver a la {tag}, que funcionaba, y quedarte en ella: la actualización a la {atual} deja de ofrecerse.',
  'crash.voltarGuardada':
    'La carpeta de la {tag} quedó guardada: el cambio es inmediato, con copia de seguridad de las partidas, y el progreso de esta versión va con ella.',
  'crash.voltarBaixar':
    'La {tag} se descargará de nuevo, con copia de seguridad de las partidas antes.',
  'crash.voltar': 'Volver a la {tag}',
  'crash.voltando': 'Volviendo…',
  'crash.voltou': 'Ahora está en la {tag}. La actualización a la {pulada} ya no se ofrecerá.',
  'crash.baixandoVolta': 'Descargando la {tag}…',
  'crash.memoriaExplica':
    'Se cerró por falta de memoria o con la tarjeta gráfica dejando de responder. El preset Rendimiento aligera el juego, y la revisión del PC comprueba el archivo de paginación y otros ajustes de Windows.',
  'crash.presetDesempenho': 'Usar el preset Rendimiento',
  'crash.checarPc': 'Revisar el PC',
  'crash.semModsExplica':
    'Hay mods en la carpeta mods. Para saber si fue uno de ellos, juega una vez sin ellos: si no se cierra, desactiva los mods uno por uno.',
  'crash.semMods': 'Intentar de nuevo sin mods',
  'instalacao.pulada':
    'La actualización a la {tag} no se ofrece porque se cerró con errores y volviste de versión.',
  'instalacao.oferecerDeNovo': 'Ofrecer de nuevo',
  'jogo.forcando': 'Terminando…',

  'shaders.titulo': 'Shaders',
  'shaders.prontos': 'listos.',
  'shaders.parcial':
    'versión nueva: la próxima partida va a recompilar (prepáralos antes para jugar sin esperar).',
  'shaders.frio': 'la 1.ª partida va a compilar (de 10 a 30 minutos).',
  'shaders.frioPartida':
    'la 1.ª partida va a compilar (de 10 a 30 minutos). La preparación solo sirve desde la 2.ª: monta lo que anotaron las partidas.',
  'shaders.peloLauncher': 'El launcher del proyecto prepara los shaders solo antes de jugar.',
  'shaders.oferta':
    'Versión nueva instalada. ¿Preparar los shaders ahora, para que la próxima partida no se quede compilando?',
  'shaders.prepararAgora': 'Preparar ahora',
  'shaders.agoraNao': 'Ahora no',
  'shaders.preparar': 'Preparar shaders',
  'shaders.parar': 'Detener',
  'shaders.dica': 'Compila los shaders y pipelines antes de jugar, sin abrir el juego.',
  'shaders.dicaJanela':
    'Abre el juego detenido en el menú, monta los pipelines de las partidas anteriores y se cierra solo.',
  'shaders.threads': 'Hilos de la preparación',
  'shaders.threadsPadrao': 'Predeterminado del proyecto',
  'shaders.threadsMaximo': 'Máximo',
  'shaders.antes': 'Preparar solo antes de jugar cuando cambie la versión',
  'shaders.antesDica':
    'Al hacer clic en Jugar después de actualizar o cambiar de versión, primero prepara los shaders y luego abre el juego.',
  'shaders.naoFechou': 'La ventana de la preparación no se cerró en 10 segundos ({abertos}).',
  'shaders.forcarExplica':
    'Forzar termina solo los procesos de la preparación. Lo que ya se grabó queda; la próxima partida monta el resto.',
  'shaders.preparando': 'Preparando shaders',
  'shaders.contagem': '{feitos} de {total}',
  'shaders.janelaAbre':
    'La ventana del juego queda en el menú y se cierra sola al terminar. No la cierres desde el Administrador de tareas.',
  'shaders.preparandoAntes': 'Preparando shaders…',

  'versoes.titulo': 'Versiones',
  'versoes.deTeste': 'Versiones de prueba',
  'versoes.verificar': 'Consultar ahora',
  'versoes.consultando': 'Consultando…',
  'versoes.variante': 'Variante',
  'versoes.versao': 'Versión',
  'versoes.recomendada': 'recomendada para tu PC',
  'versoes.instalada': 'instalada',
  'versoes.maisNova': 'más reciente',
  'versoes.nenhuma': 'No hay ninguna versión publicada para esta variante.',
  'versoes.soEmTeste':
    'Solo existe como versión de prueba. Activa “Versiones de prueba” para verla.',
  'versoes.carregandoDetalhes': 'Cargando los paquetes de esta versión…',
  'versoes.runtimes': 'Runtimes (D3D12 y SDL3 siempre incluidos)',
  'versoes.estaInstalada': 'Esta es la versión instalada.',
  'versoes.instalarVersao': 'Instalar {tag}',
  'versoes.copiarDe':
    'Copiar partidas guardadas, controles y la carpeta del juego del {projeto} instalado (su carpeta solo se lee)',
  'versoes.trocarPara': 'Cambiar a {tag}',
  'versoes.operacaoEmAndamento': 'Este proyecto ya tiene una operación en curso.',
  'versoes.confirmaAvancar': '¿Cambiar de {de} a {para}?',
  'versoes.confirmaVoltar':
    '¿Volver de {de} a {para}? La versión anterior va a una carpeta nueva, llevando las partidas guardadas; {de} se conserva como respaldo.',
  'versoes.confirmaVariante':
    '¿Cambiar de {de} a {para} ({tag})? La otra variante va a una carpeta nueva, llevando las partidas guardadas; la actual se conserva como respaldo.',
  'versoes.confirmaBackup': 'Antes se hace una copia de seguridad de las partidas guardadas.',
  'versoes.consultadoEm': 'Consultado el {data}',
  'versoes.dadosSalvos': '(datos guardados)',
  'versoes.doEspelho': 'en el espejo {servidor} (GitHub no respondió)',

  'versao.teste': 'prueba',
  'versao.completo': 'Completo',
  'versao.atualizacao': 'Actualización',
  'versao.semHash': 'sin hash',
  'versao.hashApi': 'SHA-256 (API de GitHub): {hash}',
  'versao.hashArquivo': 'SHA-256 (archivo de hashes): {hash}',
  'versao.hashCatalogo': 'SHA-256 (verificado por el catálogo de LauncherVI): {hash}',
  'versao.notas': 'Notas de la versión',

  'backups.titulo': 'Copias de seguridad de las partidas',
  'backups.explicacao':
    'Se hacen antes de jugar (si las partidas cambiaron), actualizar, reparar, cambiar de versión, copiar partidas y desinstalar (hasta 10 por proyecto). La caché y los logs quedan fuera.',
  'backups.nenhum': 'Todavía no hay copias de seguridad.',
  'backups.fazerAgora': 'Hacer copia ahora',
  'backups.fazendo': 'Copiando…',
  'backups.feito': 'Copia de seguridad guardada en {pasta}.',
  'backups.abrir': 'Abrir',
  'backups.abrirTodos': 'Abrir carpeta de copias de seguridad',
  'backups.manual': 'hecha por ti',

  'saves.titulo': 'Partidas guardadas',
  'saves.nenhum': 'Todavía no hay partidas guardadas.',
  'saves.semTitulo': '(sin título)',
  'saves.slot': 'Ranura {n}',
  'saves.copiarDe': 'Copiar de otro…',
  'saves.abrirPasta': 'Abrir carpeta',
  'saves.copiarExplica':
    'Todos los proyectos vienen del mismo juego, así que las partidas de uno sirven en otro. Solo se copia la carpeta saves; la configuración de {projeto} se queda.',
  'saves.procurando': 'Buscando partidas…',
  'saves.semFontes': 'No hay otro proyecto ni launcher con partidas en este PC.',
  'saves.resumoFonte': '{n} partidas, la más reciente: {missao} ({data})',
  'saves.usarEstes': 'Usar estas',
  'saves.confirma':
    'Las partidas de {projeto} se cambiarán por las de {origem} ({n}). Las actuales van antes a una copia de seguridad.',
  'saves.trocar': 'Cambiar partidas',
  'saves.trocando': 'Copiando…',
  'saves.outrasOrigens':
    'También puedes importar un .zip u otra carpeta (p. ej. la de DropItLikeItsHot abierto con larp-launcher fuera de LauncherVI).',
  'saves.prontos': 'Partidas listas…',
  'saves.prontosExplica':
    'Elige desde dónde empieza {projeto}. Las partidas actuales van antes a una copia de seguridad, y el archivo se descarga del GitHub de su autor y se comprueba antes de entrar.',
  'saves.doZero': 'Empezar desde cero',
  'saves.doZeroExplica':
    'quita las partidas de la campaña (el juego abre en el prólogo); el perfil y los ajustes del juego se quedan.',
  'saves.prontoInfo': '({pct}% · {mb} MB · de {autor}, {licenca})',
  'saves.usarEste': 'Usar esta',
  'saves.confirmaPronto':
    'Las partidas de {projeto} se cambiarán por "{origem}". Las actuales van antes a una copia de seguridad.',
  'saves.confirmaZero':
    'Las partidas de la campaña de {projeto} se quitarán y la próxima sesión empieza en el prólogo. Van antes a una copia de seguridad.',
  'saves.baixando': 'Descargando…',
  'saves.zeradoComBackup':
    '{n} partidas quitadas; la historia empieza desde cero. Copia en {pasta}.',
  'saves.zeradoNada': 'No había partidas de la campaña; la historia ya empieza desde cero.',
  'saves.importarZip': 'Importar .zip…',
  'saves.outraPasta': 'Otra carpeta…',
  'saves.copiados': '{n} partidas copiadas de {origem}.',
  'saves.copiadosComBackup':
    '{n} partidas copiadas de {origem}. Las anteriores están en la copia {pasta}.',

  'servidores.titulo': 'Servidores',
  'servidores.subtitulo': 'Juega con otras personas en los servidores de AmericasM.',
  'servidores.contagem': '{n} servidores · {jogadores} jugando',
  'servidores.semAmericasM': 'AmericasM no está instalado',
  'servidores.semAmericasMDica':
    'Es un programa aparte, que aporta el multijugador. LauncherVI no lo descarga: el botón abre su página en el navegador. Después de instalarlo, haz clic en Actualizar lista.',
  'servidores.baixar': 'Descargar AmericasM',
  'servidores.buscar': 'Buscar por nombre, etiqueta o idioma…',
  'servidores.atualizar': 'Actualizar lista',
  'servidores.carregando': 'Consultando…',
  'servidores.erroRede':
    'No se pudieron consultar los servidores. Revisa la conexión e inténtalo de nuevo.',
  'servidores.erroResposta':
    'AmericasM respondió algo inesperado. Inténtalo de nuevo en un momento.',
  'servidores.listaAntiga': 'Esta es la última lista recibida.',
  'servidores.jogoAberto': 'Cierra el juego para entrar en un servidor.',
  'servidores.abrindo': 'Abriendo {servidor} en AmericasM…',
  'servidores.jogadores': '{n} de {vagas} jugadores',
  'servidores.whitelist': 'whitelist',
  'servidores.whitelistDica': 'Solo entran los jugadores aprobados por el servidor.',
  'servidores.cheio': 'lleno',
  'servidores.entrar': 'Entrar',
  'servidores.entrarEm': 'Entrar en {servidor}',
  'servidores.nenhum': 'No hay servidores en línea ahora.',
  'servidores.nenhumComBusca': 'Ningún servidor con esta búsqueda.',
  'servidores.observacao':
    'Entrar abre AmericasM, que inicia el juego con su propia configuración: los proyectos instalados aquí no se usan.',

  'mods.titulo': 'Mods',
  'mods.verificar': 'Buscar actualizaciones',
  'mods.abrirPasta': 'Abrir carpeta mods',
  'mods.carregando': 'Consultando los mods…',
  'mods.instalar': 'Instalar',
  'mods.instalando': 'Descargando…',
  'mods.atualizarPara': 'Actualizar a {tag}',
  'mods.reinstalar': 'Instalar de nuevo',
  'mods.ligar': 'Activar',
  'mods.desligar': 'Desactivar',
  'mods.remover': 'Quitar',
  'mods.removerConfirma':
    '¿Quitar {mod}? Solo se borran los archivos que instaló LauncherVI; los logs y archivos que creó el mod se quedan en la carpeta.',
  'mods.ligado': 'activado',
  'mods.desligado': 'desactivado',
  'mods.versao': 'versión {tag}',
  'mods.requer': 'Necesita {mods}.',
  'mods.incompativel': 'No funciona junto con {mods}.',
  'mods.licenca': 'Licencia {licenca}',
  'mods.editados': 'Ajustes que cambiaste: {arquivos}.',
  'mods.faltando': 'Faltan archivos: {arquivos}. Instala de nuevo para reponerlos.',
  'mods.mantidos': 'Se mantuvieron tus ajustes: {arquivos}.',
  'mods.jogoAberto': 'Cierra el juego para cambiar los mods.',
  'mods.abaCatalogo': 'Catálogo',
  'mods.modsDo': 'Mods de {projeto}',
  'mods.adicionar': 'Añadir mods',
  'mods.abrirProjeto': 'Abrir proyecto',
  'mods.resumoPort':
    '{n} instalado(s) por LauncherVI ({ligados} activado(s)) y {manuais} archivo(s) puesto(s) a mano.',
  'mods.instaladosPeloLauncher': 'Instalados por LauncherVI',
  'mods.nenhumInstaladoPort': 'Ningún mod instalado por LauncherVI en {projeto}.',
  'mods.verCatalogoPara': 'Ver mods para {projeto}',
  'mods.postosAMao': 'Puestos a mano',
  'mods.postosAMaoDica':
    'Archivos que tú (o el launcher del proyecto) pusiste en la carpeta. LauncherVI no los toca: para quitar uno, abre la carpeta mods.',
  'mods.nenhumManual': 'Ningún archivo puesto a mano.',
  'mods.desligadoPeloLauncher': 'desactivado por el launcher del proyecto',
  'mods.subtitulo':
    'Elige el mod y el proyecto donde instalarlo. Todo viene de las releases de cada autor, con el SHA-256 comprobado, y los archivos que pusiste a mano nunca se reemplazan. Cada proyecto tiene su propia carpeta mods.',
  'mods.buscar': 'Buscar mod…',
  'mods.maisNoPortwatch': 'Más mods en PortWatch.',
  'mods.categoria': 'Categoría',
  'mods.todas': 'Todos',
  'mods.cat.hooks': 'Hooks',
  'mods.cat.menus': 'Menús',
  'mods.cat.jogabilidade': 'Jugabilidad',
  'mods.cat.diversao': 'Diversión',
  'mods.cat.graficos': 'Gráficos',
  'mods.cat.correcoes': 'Correcciones',
  'mods.projeto': 'Proyecto',
  'mods.todosProjetos': 'Todos los proyectos',
  'mods.funcionaEm': 'Funciona en:',
  'mods.semTeste': 'sin probar',
  'mods.semTesteDica': 'Nadie ha probado este mod en este proyecto todavía.',
  'mods.avisoSemTeste':
    'Nadie ha probado {mod} en {projeto} todavía. Si el juego no abre o se cierra, desactiva o quita el mod aquí.',
  'mods.instalarEm': 'Instalar en',
  'mods.nenhumDestino': 'Ninguno de los proyectos instalados acepta este mod.',
  'mods.instaleUmProjeto': 'Instala uno de estos proyectos para usarlo: {projetos}.',
  'mods.nenhumProjeto':
    'Ningún proyecto instalado acepta mods todavía. Instala un proyecto (LarpCity, VODKA, Clancy, AURA…) y vuelve aquí.',
  'mods.nenhumMod': 'Ningún mod con estos filtros.',
  'mods.gerenciar': 'Gestionar mods',
  'mods.resumo': 'Instalados: {mods}.',
  'mods.resumoNenhum': 'Ningún mod instalado por LauncherVI.',
  'mods.resumoManuais': 'Y {n} archivo(s) puesto(s) a mano.',
  'mods.operacao': 'Espera a que termine la descarga o instalación del proyecto.',
  'mods.manuaisCompartilhada':
    'En {pasta}, que el núcleo también carga en todos sus proyectos: {arquivos}.',

  'cache.titulo': 'Caché y espacio en disco',
  'cache.explicacao':
    'Shaders y pipelines que el juego guarda para abrir más rápido. Limpiar arregla una caché dañada; el juego la vuelve a crear en la siguiente partida.',
  'cache.total': 'Total: {tamanho}',
  'cache.medindo': 'Midiendo…',
  'cache.medirDeNovo': 'Medir de nuevo',
  'cache.medidoEm': 'medido a las {hora}',
  'cache.arquivo': '1 archivo',
  'cache.arquivos': '{n} archivos',
  'cache.naoExiste': 'aún no existe (el juego la crea en la primera partida)',
  'cache.fora': 'fuera de la instalación',
  'cache.foraDica':
    'Está fuera de la carpeta de instalación y se queda en el disco al desinstalar.',
  'cache.compartilhado': 'compartida',
  'cache.compartilhadoDica':
    'También la usa otro programa (el launcher propio del proyecto o el larp original).',
  'cache.abrir': 'Abrir carpeta',
  'cache.limpar': 'Limpiar',
  'cache.limpando': 'Limpiando…',
  'cache.confirma':
    '¿Limpiar {rotulo} ({tamanho})? La siguiente partida tardará más en abrir, porque los shaders se vuelven a compilar. Las partidas guardadas no se borran.',
  'cache.confirmaCompartilhado':
    'Esta carpeta también se usa fuera de LauncherVI: la siguiente partida allí también tardará más.',
  'cache.limpo': '{tamanho} liberados.',
  'cache.nadaALimpar': 'No había nada que limpiar.',
  'cache.anterior': 'Versión {tag} guardada como respaldo: {tamanho}',
  'cache.anteriorDica': 'Se queda en el disco para que puedas volver sin descargarla de nuevo.',
  'cache.bloqueadoJogo': 'Cierra el juego para limpiar la caché.',
  'cache.bloqueadoOperacao': 'Espera a que termine la operación en curso.',
  'cache.gpu.directx': 'Caché de DirectX (Windows)',
  'cache.gpu.directxDica':
    'Shaders que Windows compila para las versiones instaladas de este proyecto. Cada versión instalada en una carpeta nueva empieza una caché nueva; la de las versiones borradas se elimina sola.',
  'cache.gpu.placa': 'Caché de la tarjeta gráfica ({fabricante})',
  'cache.gpu.placaDica':
    'Shaders que el driver de la tarjeta gráfica guarda para este proyecto. Sigue siendo válida tras actualizar.',
  'cache.gpu.sistema': 'sistema',
  'cache.gpu.sistemaDica':
    'Guardada en una carpeta de Windows o del driver de video, fuera de LauncherVI, y no se suma al total de arriba.',
  'cache.gpu.compartilhadoCom': 'compartida con {projetos}',
  'cache.gpu.confirma':
    '¿Borrar {rotulo} de este proyecto ({tamanho})? El juego volverá a compilar sus shaders y puede trabarse más en las primeras partidas.',
  'cache.gpu.directxNaFrase': 'la caché de DirectX (Windows)',
  'cache.gpu.placaNaFrase': 'la caché de la tarjeta gráfica ({fabricante})',
  'cache.gpu.confirmaCompartilhado':
    'Esta caché también la usan {projetos}: también volverán a compilar sus shaders.',
  'cache.gpu.compartilhadoDica':
    'El driver no separa esta caché por proyecto: estos proyectos usan un exe con el mismo nombre (NVIDIA) o también la cambiaron al jugar (AMD e Intel).',
  'cache.rotulo.shaders': 'Shaders y pipelines',
  'cache.rotulo.larp': 'Caché del larp',
  'cache.rotulo.bandaid': 'Caché del Bandaid',
  'cache.rotulo.vodka': 'Caché del VODKA',
  'cache.rotulo.vodkaContinued': 'Caché del Vodka Continued',
  'cache.rotulo.tequila': 'Caché del Tequila',
  'cache.rotulo.entreVersoes': 'compartido entre versiones',
  'cache.rotulo.escolhidaNoJogo': 'carpeta elegida en el juego',
  'armazenamento.titulo': 'Almacenamiento',
  'armazenamento.explicacao':
    'Dónde se fue el espacio del disco: cada proyecto instalado (instalación, caché y versión anterior guardada) y las carpetas del propio launcher.',
  'armazenamento.nenhum': 'No hay proyectos instalados.',
  'armazenamento.partes': 'instalación {instalacao} · caché {cache}',
  'armazenamento.anterior': '{tag} guardada {tamanho}',
  'armazenamento.limparCache': 'Limpiar caché',
  'armazenamento.apagarAnterior': 'Borrar {tag}',
  'armazenamento.apagar': 'Borrar',
  'armazenamento.apagando': 'Borrando…',
  'armazenamento.downloads': 'Descargas incompletas o abandonadas',
  'armazenamento.downloadsDica':
    'Archivos a medio descargar (.part) o restos en downloads\\ sin ninguna descarga en curso. Una descarga borrada empieza desde cero.',
  'armazenamento.downloadsEmUso': '+ {tamanho} de descargas en curso o en pausa (se conservan)',
  'armazenamento.cacheApi': 'Caché de la API de GitHub',
  'armazenamento.cacheApiDica':
    'Listas de versiones y hashes guardados para abrir más rápido y funcionar sin internet. Es pequeña y se rehace sola.',
  'armazenamento.backups': 'Copias de seguridad de las partidas',
  'armazenamento.backupsQuantidade': '{n} copias',
  'armazenamento.umBackup': '1 copia',
  'armazenamento.backupsDica':
    'Las 10 copias más recientes de cada proyecto. Puedes verlas y abrirlas en la página del proyecto.',
  'armazenamento.confirmaCache':
    '¿Limpiar la caché de {projeto} ({tamanho})? La siguiente partida tardará más en abrir, porque los shaders se vuelven a compilar. Las partidas guardadas no se borran.',
  'armazenamento.confirmaAnterior':
    '¿Borrar la versión {tag} de {projeto} ({tamanho})? Antes se hace una copia de seguridad de sus partidas guardadas, pero después ya no podrás volver a ella sin descargarla de nuevo.',
  'armazenamento.confirmaDownloads':
    '¿Borrar las descargas incompletas o abandonadas ({tamanho})? Si instalas esa versión de nuevo, la descarga empieza desde cero.',
  'armazenamento.abrirPasta': 'Abrir la carpeta del launcher',
  'armazenamento.cachesGpu': 'Caché de shaders de Windows y de la tarjeta gráfica',
  'armazenamento.cachesGpuDica':
    'Shaders que los juegos guardan fuera de LauncherVI. El tamaño de cada proyecto aparece en su página.',
  'armazenamento.cachesGpuPartes': 'DirectX {directx} · tarjeta gráfica {placa}',
  'armazenamento.cachesGpuSobra':
    '{tamanho} de versiones ya eliminadas (estaban en uso; se borran al próximo inicio)',

  'downloads.titulo': 'Descargas',
  'downloads.explicacao':
    'Instalaciones, actualizaciones y reparaciones de esta sesión, una por proyecto. Una descarga en pausa sigue donde se quedó, incluso después de cerrar el launcher.',
  'downloads.vazio': 'No hay descargas en esta sesión.',

  'download.deTotal': '{feito} de {total}',
  'download.tentativa': 'intento {n} de 3',
  'download.pausar': 'Pausar',
  'download.retomar': 'Reanudar',
  'download.concluido': '{operacao} de {tag}: finalizó con éxito.',
  'download.cancelado': '{operacao} de {tag}: se canceló.',
  'download.falhou': '{operacao} de {tag}: falló ({erro})',
  'download.falhouCurto': 'La última operación falló. Mira los detalles.',

  'fase.baixando': 'Descargando',
  'fase.pausado': 'En pausa',
  'fase.verificando': 'Comprobando SHA-256',
  'fase.extraindo': 'Extrayendo',
  'fase.copiando': 'Copiando',
  'fase.instalando': 'Instalando',
  'fase.concluido': 'Terminado',
  'fase.erro': 'Falló',
  'fase.cancelado': 'Cancelado',

  'operacao.instalar': 'Instalación',
  'operacao.atualizar': 'Actualización',
  'operacao.trocar': 'Cambio de versión',
  'operacao.reparar': 'Reparación',

  'pastaJogo.titulo': 'Carpeta del juego',
  'pastaJogo.explicacao':
    'La carpeta de tu copia del juego, con game_scarlett_master.exe y los archivos .rpf. Es la misma para todos los proyectos.',
  'pastaJogo.naoEscolhida': 'Todavía no se eligió.',
  'pastaJogo.naoSalva': 'Esta carpeta no se guardó.',
  'pastaJogo.escolher': 'Elegir carpeta…',
  'pastaJogo.trocar': 'Cambiar carpeta…',
  'pastaJogo.conferindo': 'Comprobando los archivos del juego (SHA-256)…',
  'pastaJogo.conferidos': 'Archivos del juego comprobados: coinciden con la versión {versao}.',
  'pastaJogo.diferentes':
    'Distinto de la versión {versao}: {lista}. Es otra versión del juego o el dump está dañado; si el juego no abre o se cierra, copia esos archivos (o la carpeta entera) de nuevo.',
  'pastaJogo.faltando':
    'Faltan: {lista}. El dump está incompleto: copia de nuevo la carpeta entera del juego.',
  'pastaJogo.ilegiveis': 'No se pudo leer ahora (¿en uso?): {lista}.',
  'pastaJogo.conferirDeNovo': 'Comprobar de nuevo',
  'pastaJogo.erroConferir': 'No se pudieron comprobar los archivos del juego: {erro}',
  'projeto.jogoDiferente':
    'Los archivos de la carpeta del juego no coinciden con la versión {versao}: el juego puede no abrir o cerrarse.',
  'projeto.verPastaJogo': 'Ver la carpeta del juego',
  'pastaJogo.usarSugerida': 'Usar la subcarpeta sugerida',

  'pc.titulo': 'Tu PC',
  'pc.simulado': 'simulado',
  'pc.detectando': 'Detectando tarjeta gráfica y procesador…',
  'pc.gpu': 'Tarjeta gráfica',
  'pc.outras': 'Otras',
  'pc.cpu': 'Procesador',
  'pc.memoria': 'Memoria',
  'pc.vramDesconhecida': 'VRAM desconocida',
  'pc.naoIdentificada': 'no identificada',
  'pc.desconhecido': 'desconocido',
  'pc.semAvx2': 'sin AVX2',

  'guia.titulo': 'Primera ejecución',
  'guia.subtitulo':
    'Vamos a encontrar la carpeta del juego y elegir un proyecto para tu PC. Puedes saltarlo y hacerlo después.',
  'guia.pastaTitulo': '1. Carpeta del juego',
  'guia.procurando': 'Buscando game_scarlett_master.exe en los discos… (hasta 25 s)',
  'guia.nadaAchado': 'No encontré el juego en los discos. Elige la carpeta a mano.',
  'guia.buscaCompleta': 'Búsqueda terminada ({n} carpetas leídas).',
  'guia.buscaParcial':
    'Se acabó el tiempo de búsqueda tras {n} carpetas: pueden haber quedado fuera carpetas muy profundas o discos lentos.',
  'guia.emUso': 'en uso',
  'guia.usarEsta': 'Usar esta',
  'guia.escolherOutra': 'Elegir otra carpeta…',
  'guia.procurar': 'Buscar en los discos',
  'guia.procurarDeNovo': 'Buscar de nuevo',
  'guia.sugeridoTitulo': '2. Proyecto sugerido para tu PC',
  'guia.semSugestao':
    'Ningún proyecto del catálogo es compatible con esta tarjeta gráfica. Mira la lista de proyectos para ver los detalles.',
  'guia.buscandoVersao': 'Buscando la versión más reciente…',
  'guia.jaInstalado': 'Ya instalado: abrir',
  'guia.verProjeto': 'Ver el proyecto',
  'guia.outrosProjetos': 'Los demás proyectos están en la pantalla Proyectos.',
  'guia.concluir': 'Terminar',
  'guia.pular': 'Saltar',
  'guia.reabrir': 'Puedes abrir esta guía de nuevo en Configuración.',
  'guia.explicacaoConfig':
    'Busca la carpeta del juego en los discos y sugiere un proyecto para tu PC.',
  'guia.abrir': 'Abrir la guía',

  'checagem.titulo': 'Revisar el PC',
  'checagem.explicacao':
    'Revisa los ajustes de Windows que más cierran o traban los proyectos. Solo lee: nada cambia hasta que hagas clic en Corregir.',
  'checagem.lendo': 'Revisando el PC…',
  'checagem.deNovo': 'Revisar de nuevo',
  'checagem.feitaEm': 'Revisado a las {hora}.',
  'checagem.ruins': '{n} mal',
  'checagem.avisos': '{n} aviso(s)',
  'checagem.tudoOk': 'Nada que corregir.',
  'checagem.estado.ok': 'OK',
  'checagem.estado.aviso': 'Atención',
  'checagem.estado.ruim': 'Mal',
  'checagem.estado.info': 'Info',
  'checagem.corrigir': 'Corregir',
  'checagem.semAdmin': 'sin administrador',
  'checagem.admin': 'pide administrador',
  'checagem.reinicio': 'vale después de reiniciar Windows',
  'checagem.corrigirAdmin': 'Corregir los {n} como administrador',
  'checagem.corrigirAdminNota':
    'Una sola solicitud de administrador de Windows (UAC) para los elementos marcados "pide administrador". Valen después de reiniciar.',
  'checagem.erro': 'No se pudo revisar el PC: {erro}',
  'checagem.atalhoUm': 'El PC tiene 1 elemento que puede cerrar o trabar el juego.',
  'checagem.atalhoVarios': 'El PC tiene {n} elementos que pueden cerrar o trabar el juego.',
  'checagem.abrir': 'Revisar el PC',
  'checagem.paginacao': 'Archivo de paginación ahora: {estado}',

  'config.titulo': 'Configuración',
  'config.pastaInstalacao': 'Carpeta de instalación',
  'config.pastaInstalacaoExplicacao':
    'Dónde se instalan los proyectos (una subcarpeta por proyecto). Vale para las instalaciones nuevas; las que ya existen se quedan donde están. Fuera de Archivos de programa.',
  'config.padrao': 'predeterminada',
  'config.trocarPasta': 'Cambiar carpeta…',
  'config.voltarPadrao': 'Volver a la predeterminada',
  'config.pastaSalva': 'Carpeta de instalación guardada.',
  'config.preferencias': 'Preferencias',
  'config.idioma': 'Idioma',
  'config.idiomaSistema': 'El mismo de Windows',
  'config.idiomaNota':
    'Cambia los textos de la interfaz. Los mensajes de los proyectos y los diagnósticos siguen en portugués.',
  'config.testeTodos': 'Mostrar versiones de prueba en todos los proyectos',
  'config.testeTodosNota':
    'Cambiar esto reinicia la elección de cada proyecto; después cada uno puede cambiar la suya en su página.',
  'config.aparencia': 'Apariencia',
  'config.fundo': 'Imagen de fondo',
  'config.fundoExplicacao':
    'El fondo predeterminado es una foto de Miami al atardecer. Puedes usar una imagen tuya (PNG, JPG o WebP, hasta 15 MB), como una captura del juego.',
  'config.fundoProprio': 'Usando tu propia imagen.',
  'config.fundoPadrao': 'Usando el fondo predeterminado.',
  'config.escolherFundo': 'Elegir imagen…',
  'config.fundoPadraoVoltar': 'Volver al predeterminado',
  'config.fundoSalvo': 'Fondo cambiado.',
  'config.creditos':
    'Fotos: Unsplash (Zoshua Colah, Denys Kostyuchenko, Santiago Avila Caro, kilarov, Marcelo Cidrack, Andre Benz, Ryan Spencer, Marcos Rivas, Nik Iurev).',
  'inicio.destaque': 'Destacado',
  'inicio.todos': 'Todos los proyectos',
  'inicio.instalados': '{n} instalados',
  'notif.pronto': '{operacao} de {tag}: finalizó.',
  'notif.falhou': '{operacao} de {tag}: falló.',
  'notif.jogoErro': 'El juego se cerró con un error.',
  'notif.agora': 'ahora',
  'notif.fechar': 'Descartar',
  'nav.marca': 'Launcher',
  'nav.online': '{n} en línea',
  'nav.jogando': '{n} jugando',
  'nav.onlineNinguem': 'Nadie jugando ahora',
  'config.contador': 'Mostrar cuántos están en línea',
  'config.contadorNota':
    'El launcher avisa a un servidor que está abierto, con un código anónimo y el proyecto en ejecución (sin nombre ni datos del PC). Desactivado, no envía nada.',
  'config.discord': 'Mostrar la partida en Discord',
  'config.discordNota':
    'Con Discord abierto, tu perfil muestra el proyecto y la versión que están corriendo, con el tiempo de juego. Sin Discord abierto, no hace nada.',
  'config.backupAntes': 'Copia de seguridad de las partidas antes de jugar',
  'config.backupAntesNota':
    'Solo si las partidas cambiaron desde la última copia. Cuenta en el límite de 10 copias por proyecto.',
  'config.leve': 'Launcher liviano durante la partida',
  'config.leveNota':
    'Con el juego abierto y el launcher sin foco, usa prioridad baja y el modo de eficiencia de Windows, detiene las animaciones y pospone la búsqueda de actualizaciones. Minimizado, devuelve memoria al sistema. Vuelve a la normalidad cuando abres la ventana o el juego se cierra.',
  'visual.titulo': 'Diseño de los proyectos',
  'visual.explicacao':
    'Cómo muestra los proyectos la pantalla de inicio. También puedes cambiarlo allí.',
  'visual.grade': 'Cuadrícula de tarjetas',
  'visual.gradeNota': 'Una al lado de otra, con la portada arriba.',
  'visual.lista': 'Lista de tarjetas',
  'visual.listaNota': 'Una debajo de otra, con la portada al lado.',
  'config.sobre': 'Acerca de',
  'config.aviso':
    'LauncherVI no distribuye archivos del juego: descarga los proyectos de las releases de GitHub de cada autor (todos GPL-3.0).',
  'atual.titulo': 'Actualizaciones de LauncherVI',
  'atual.versao': 'Versión instalada: {versao}',
  'atual.desativado': 'Solo un LauncherVI instalado con el instalador se actualiza solo.',
  'atual.ocioso': 'Todavía no buscó actualizaciones en esta sesión.',
  'atual.verificando': 'Buscando una versión nueva…',
  'atual.atualizado': 'Tienes la versión más reciente.',
  'atual.baixando': 'Descargando la versión {versao}… {progresso}%',
  'atual.pronta':
    'La versión {versao} se descargó. Se instala al reiniciar o cuando cierres el launcher.',
  'atual.verificadoEm': 'Última comprobación: {quando}',
  'atual.verificar': 'Buscar ahora',
  'atual.reiniciar': 'Reiniciar y actualizar',
  'atual.faixa': 'LauncherVI {versao} está listo para instalarse.',
  'atual.explicacao':
    'El launcher busca versiones nuevas al abrirse y cada 6 horas, las descarga en segundo plano y las instala al reiniciar. Los proyectos instalados, las partidas guardadas y la configuración se quedan donde están.',
  'configJogo.abaProjeto': 'Proyecto',
  'configJogo.abaConfig': 'Configuración del juego',
  'configJogo.titulo': 'Configuración del juego',
  'configJogo.naoExiste':
    'El settings.ini todavía no existe: juega una vez para que el proyecto lo cree y vuelve aquí.',
  'configJogo.presets': 'Presets',
  'configJogo.presetsExplica':
    'Cambia de una vez la calidad gráfica, el detalle de las texturas y el modo del escalador. Muestra lo que cambia antes de aplicar.',
  'configJogo.preset.desempenho': 'Rendimiento',
  'configJogo.preset.equilibrado': 'Equilibrado',
  'configJogo.preset.qualidade': 'Calidad',
  'configJogo.sugerido': 'sugerido para tu PC',
  'configJogo.presetNada': 'El preset {preset} no cambia nada: el archivo ya está así.',
  'configJogo.presetMuda': 'El preset {preset} cambia estas opciones ({n}):',
  'configJogo.presetBackup':
    'Antes de aplicar, LauncherVI guarda una copia del settings.ini para poder deshacer.',
  'configJogo.aplicar': 'Aplicar',
  'configJogo.presetAplicado': 'Preset {preset} aplicado.',
  'configJogo.backupPreset': 'Preset {preset} aplicado el {quando}.',
  'configJogo.backup': 'Copia del settings.ini guardada el {quando}.',
  'configJogo.desfazer': 'Deshacer',
  'configJogo.desfazerJogando': 'Cierra el juego para deshacer.',
  'configJogo.desfeito': 'El settings.ini volvió a como estaba antes del preset.',
  'configJogo.jogando':
    'El juego está abierto: los cambios se guardan y se escriben cuando se cierre.',
  'configJogo.pendentes': 'Cambios guardados: {n}.',
  'configJogo.descartar': 'Descartar',
  'configJogo.adiado': 'Guardado: va al settings.ini cuando el juego se cierre.',
  'configJogo.gravado': '{opcao}: guardado.',
  'configJogo.buscar': 'Buscar opción',
  'configJogo.nadaAchado': 'Ninguna opción con ese nombre.',
  'configJogo.semSecao': 'Sin sección',
  'configJogo.reinicio': 'en la próxima partida',
  'configJogo.guardado': 'guardado',
  'configJogo.variavel': 'La variable {variavel} tiene prioridad sobre este valor.',
  'configJogo.padraoVale': 'El predeterminado vale {valor}.',
  'configJogo.foraDaLista': '{valor} (fuera de la lista)',
  'configJogo.padrao': 'predeterminado (default)',
  'configJogo.voltarPadrao': 'Predeterminado',
  'configJogo.voltarPadraoDica': 'Volver al predeterminado (default): el juego usa su propio valor.'
}

export const TEXTOS_COMPAT_ES: TextosCompat = {
  ou: 'o',
  semGpu: 'No se pudo identificar la tarjeta gráfica.',
  fabricante: (placas, sua) => `Hecho para tarjetas ${placas}; la tuya es ${sua}.`,
  // La descripción viene del catálogo, en portugués ("uma GeForce RTX").
  modelo: (descricao, sua) => `Necesita ${descricao.replace(/^uma? /, 'una ')}; la tuya es ${sua}.`,
  avx2: 'Necesita un procesador con AVX2.',
  vram: (pede, tem) => `Pide ${pede} de VRAM; tu tarjeta tiene ${tem}.`,
  ram: (rec, tem) =>
    `Recomienda ${rec} de RAM; el PC tiene ${tem} (aumenta el archivo de paginación).`
}

const umaCasa = (n: number): number => Math.round(n * 10) / 10

export const TEXTOS_CHECAGEM_ES: TextosChecagem = {
  gb: (n) => `${String(umaCasa(n)).replace('.', ',')} GB`,
  data: (iso) => iso.split('-').reverse().join('/'),
  lista: (itens) =>
    itens.length <= 1 ? (itens[0] ?? '') : `${itens.slice(0, -1).join(', ')} y ${itens.at(-1)}`,
  reiniciar: 'Corregido: reinicia Windows para que tenga efecto.',
  paginacao: {
    titulo: 'Archivo de paginación',
    nenhuma: (l) =>
      `Desactivado: sin él el juego se cierra cuando falta memoria (os error 1455). Límite de memoria ahora: ${l}.`,
    fixaPouca: (t, l, r) =>
      `Tamaño fijo (${t}). El límite de memoria queda en ${l}, por debajo de los ${r} recomendados: el juego puede cerrarse por falta de memoria (os error 1455).`,
    fixa: (t, l) => `Tamaño fijo (${t}); límite de memoria de ${l}.`,
    semEspaco: (l) =>
      `Administrado por Windows, pero su disco tiene solo ${l} libres: sin espacio para crecer, el juego puede cerrarse por falta de memoria (os error 1455). Libera espacio en ese disco.`,
    sistema: (l) => `Administrado por Windows; límite de memoria ahora: ${l}.`,
    correcao: 'Dejar que Windows administre el tamaño de la paginación en todos los discos.'
  },
  hags: {
    titulo: 'Programación de GPU acelerada por hardware (HAGS)',
    ligado: 'Activada.',
    desligado: 'Desactivada.',
    padrao: 'Predeterminado de Windows (lo deciden la tarjeta y el controlador).',
    correcao: 'Activar HAGS.'
  },
  gpuExe: {
    titulo: 'Tarjeta gráfica usada por los proyectos',
    umaPlaca: 'Solo hay una tarjeta gráfica en el PC: no hay nada que elegir.',
    semProjetos: 'Todavía no hay proyectos instalados.',
    ok: (n) => `Los ${n} programas de los proyectos usan la tarjeta de alto rendimiento.`,
    faltam: (n, total) =>
      `${n} de ${total} programas de los proyectos pueden ejecutarse en la tarjeta integrada, donde el juego falla (0x887A0004).`,
    correcao:
      'Marcar los proyectos instalados y el juego para usar la tarjeta de alto rendimiento (como en Configuración > Pantalla > Gráficos de Windows).'
  },
  gameBar: {
    titulo: 'Grabación de la Xbox Game Bar',
    gravando:
      'Activada: la Game Bar queda lista para grabar el juego, lo que pesa en la tarjeta y el disco.',
    ok: 'Desactivada.',
    correcao: 'Desactivar la grabación de juegos de la Game Bar.'
  },
  energia: {
    titulo: 'Plan de energía',
    alto: (n) => `${n}.`,
    equilibrado: (n) => `${n}: el procesador puede quedarse en frecuencia baja durante el juego.`,
    economia: (n) => `${n}: el procesador y la tarjeta quedan limitados.`,
    outro: (n) => `${n} (plan personalizado).`,
    desconhecido: 'No se pudo leer el plan activo.',
    correcao: 'Activar el plan Alto rendimiento de Windows.'
  },
  overlays: {
    titulo: 'Superposiciones y remapeadores de mando',
    nenhum: 'Ninguno abierto.',
    abertos: (l) =>
      `Abiertos: ${l}. Se inyectan en el juego y pueden trabarlo o cerrarlo; ciérralos antes de jugar.`
  },
  driver: {
    titulo: 'Controlador de la tarjeta gráfica',
    desconhecido: 'No se pudo leer el controlador.',
    semData: (n, v) => `${n} · versión ${v}.`,
    velho: (n, d) =>
      `${n}: controlador del ${d}, con más de 6 meses. Actualízalo con la app de la tarjeta (NVIDIA App, AMD Adrenalin o Intel Graphics).`,
    ok: (n, d) => `${n}: controlador del ${d}.`
  },
  disco: {
    titulo: (u, usos) => `Disco ${u} (${usos})`,
    uso: { jogo: 'juego', projetos: 'proyectos' },
    ssd: 'SSD',
    hd: 'HDD: el juego carga lento y se traba al moverse por el mapa. Mejor un SSD',
    tipoDesconhecido: 'Tipo no identificado',
    livre: (g) => `${g} libres.`,
    pouco: (g) => `solo ${g} libres: las actualizaciones y la caché de shaders necesitan espacio.`,
    quase: (g) => `casi lleno (${g} libres): libera espacio antes de instalar o actualizar.`
  },
  smt: {
    titulo: 'SMT / Hyper-Threading',
    ligado: (n, t) => `${n} núcleos y ${t} hilos.`,
    desligado: (n) =>
      `${n} núcleos y ${n} hilos: el SMT/Hyper-Threading está desactivado o el procesador no lo tiene. Si lo tiene, actívalo en la BIOS.`,
    desconhecido: 'No se pudo leer el procesador.'
  },
  ram: {
    titulo: 'Velocidad de la RAM',
    abaixo: (c, p) =>
      `A ${c} MT/s, por debajo de los ${p} MT/s que admite el módulo. Activa XMP (Intel) o EXPO (AMD) en la BIOS.`,
    ok: (c) =>
      `A ${c} MT/s. Si el módulo es más rápido, activa XMP (Intel) o EXPO (AMD) en la BIOS.`,
    desconhecido: 'No se pudo leer la velocidad.'
  },
  rebar: {
    titulo: 'Resizable BAR',
    detalhe:
      'No se puede comprobar desde aquí. Si la placa base y la tarjeta lo admiten, activa "Above 4G Decoding" y "Re-Size BAR Support" en la BIOS.'
  }
}
