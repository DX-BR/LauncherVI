// Textos de la interfaz en español (las claves vienen de pt.ts).
import type { TextosCompat } from '@shared/compat'
import type { Chave } from './pt'

export const es: Record<Chave, string> = {
  'nav.projetos': 'Proyectos',
  'nav.downloads': 'Descargas',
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
    'La caché en {pasta} se queda en el disco: también se usa fuera de LauncherVI.',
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
  'jogo.forcar': 'Forzar',
  'jogo.forcando': 'Terminando…',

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
  'versao.notas': 'Notas de la versión',

  'backups.titulo': 'Copias de seguridad de las partidas',
  'backups.explicacao':
    'Se hacen antes de actualizar, reparar, cambiar de versión y desinstalar (hasta 10 por proyecto). La caché y los logs quedan fuera.',
  'backups.savesFora':
    'Este proyecto guarda las partidas fuera de la carpeta de instalación, así que no entran en la copia de seguridad.',
  'backups.nenhum': 'Todavía no hay copias de seguridad.',
  'backups.fazerAgora': 'Hacer copia ahora',
  'backups.fazendo': 'Copiando…',
  'backups.feito': 'Copia de seguridad guardada en {pasta}.',
  'backups.abrir': 'Abrir',
  'backups.abrirTodos': 'Abrir carpeta de copias de seguridad',
  'backups.manual': 'hecha por ti',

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
    'El launcher busca versiones nuevas al abrirse y cada 6 horas, las descarga en segundo plano y las instala al reiniciar. Los proyectos instalados, las partidas guardadas y la configuración se quedan donde están.'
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
