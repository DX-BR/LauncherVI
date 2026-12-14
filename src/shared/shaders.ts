// Preparar shaders (PLANO_RECURSOS etapa 6, A4 do relatório): o estado do cache de cada projeto e o
// andamento de uma preparação, trocados entre main e renderer.

/**
 * Estado do cache de shaders e pipelines, lido sem rodar nada:
 * - `frio`: nenhuma partida deixou a lista de pipelines (a 1ª partida compila tudo);
 * - `parcial`: há lista, mas o núcleo do projeto mudou depois dela (versão nova: a próxima partida
 *   recompila, a não ser que prepare antes);
 * - `quente`: a lista é desta versão do núcleo ("Shaders prontos").
 */
export type EstadoShaders = 'frio' | 'parcial' | 'quente'

/** Threads da preparação: o que o projeto escolhe sozinho ou todas as do processador. */
export type ThreadsShaders = 'padrao' | 'maximo'
export const THREADS_SHADERS = ['padrao', 'maximo'] as const satisfies readonly ThreadsShaders[]

/**
 * Como o projeto prepara os shaders:
 * - `preparar`: o LauncherVI roda o comando do projeto;
 * - `launcher`: o launcher do próprio projeto prepara antes de cada Jogar (só mostra o estado).
 */
export type ModoPreparo = 'preparar' | 'launcher'

export interface InfoShaders {
  modo: ModoPreparo
  /** null: o projeto ainda não tem cache nem núcleo para comparar (ex.: pasta sumiu). */
  estado: EstadoShaders | null
  /** A preparação só monta o que partidas anteriores anotaram (larp): antes da 1ª não serve. */
  precisaPartida: boolean
  /** A preparação abre a janela do jogo (parada no menu), que fecha sozinha ao terminar. */
  abreJanela: boolean
  /** O projeto já foi jogado pelo LauncherVI ou já tem a lista de pipelines. */
  jaJogado: boolean
  threads: ThreadsShaders
  /** Preparar sozinho antes de Jogar quando o núcleo mudou (desligado por padrão). */
  prepararAntes: boolean
  /**
   * Oferecer "Preparar shaders agora?": versão nova (estado parcial) de um projeto já jogado, e o
   * usuário ainda não dispensou a oferta para este núcleo.
   */
  oferecer: boolean
  /** Andamento da preparação em curso ou a última desta execução do launcher. */
  andamento: AndamentoShaders | null
}

export type FaseShaders = 'rodando' | 'concluido' | 'parado' | 'falhou'

export interface AndamentoShaders {
  projetoId: string
  fase: FaseShaders
  iniciadoEm: string
  encerradoEm?: string
  /** O que está fazendo agora (ex.: "Procurando shaders", "Montando pipelines"). */
  etapa?: string
  /** Contagem da etapa, quando o projeto informa. */
  feitos?: number
  total?: number
  /** Arquivo com a saída do processo (em %LOCALAPPDATA%\LauncherVI\logs). */
  log: string
  /** Erro ou explicação do fim (vem do main, em português). */
  mensagem?: string
  /** Últimas linhas da saída quando falhou. */
  final?: string
}

/** Opções de preparação que o usuário muda na tela (as ausentes ficam como estão). */
export interface OpcoesShaders {
  threads?: ThreadsShaders
  prepararAntes?: boolean
  /** Dispensa a oferta "Preparar shaders agora?" até o núcleo mudar de novo. */
  dispensarOferta?: boolean
}
