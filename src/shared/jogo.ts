// Jogar, configurar e ferramentas de cada projeto instalado, trocados entre main e renderer.

export type ConsoleJogo = 'series-s' | 'series-x'

/** VODKA: o vodka-launcher.exe (padrão) ou o vodka.exe direto. */
export type ModoJogo = 'launcher' | 'direto'

export interface OpcoesJogar {
  console?: ConsoleJogo
  modo?: ModoJogo
  /** Só nesta partida: `LARP_NO_MODS=1` (não fica salvo). */
  semMods?: boolean
}

/** O que a tela oferece para o projeto instalado. */
export interface RecursosJogo {
  /** Consoles para escolher (vazio: o launcher do projeto escolhe). */
  consoles: ConsoleJogo[]
  /** Modos para escolher (vazio: só um jeito de iniciar). */
  modos: ModoJogo[]
  /** Configuração no terminal (configure.cmd): null quando o projeto não precisa. */
  configurar: { pendente: string | null } | null
  /** Ajuste do shader heap da NVIDIA: null quando não se aplica (GPU, projeto). */
  ajusteNvidia: { mb: number } | null
  /** O projeto gera um zip de logs para relatar problemas. */
  zipLogs: boolean
  /** Sem a pasta do jogo escolhida não dá para jogar (o projeto não pergunta sozinho). */
  precisaPastaJogo: boolean
  /** "Jogar sem mods": o projeto aceita e há mods na pasta. */
  semMods: boolean
}

export interface Diagnostico {
  titulo: string
  explicacao: string
  correcoes: string[]
}

/** O que oferecer no aviso depois de um crash (PLANO_RECURSOS etapa 8). */
export interface AjudaCrash {
  /** A versão mudou há poucos dias: voltar para a de antes (`baixar`: a pasta dela não ficou). */
  voltar?: { tag: string; baixar: boolean }
  /** Caiu por falta de memória ou com a placa parando de responder: preset Desempenho e checagem. */
  memoria?: boolean
  /** Caiu com mods na pasta: "Tentar de novo sem mods". */
  semMods?: boolean
}

export type FaseJogo = 'rodando' | 'encerrado' | 'falhou'

export interface SessaoJogo {
  projetoId: string
  /** O que foi iniciado (ex.: "series-s.cmd", "larp-launcher.exe"). */
  descricao: string
  fase: FaseJogo
  iniciadoEm: string
  encerradoEm?: string
  /** Código de saída com sinal (como os READMEs mostram); null se não houver. */
  codigo?: number | null
  /** O mesmo código em hexadecimal (0x887A0005). */
  codigoHex?: string
  /** Explicação do código, quando ele é conhecido. */
  diagnostico?: Diagnostico
  /** Últimas linhas da saída, para quando não há diagnóstico. */
  final?: string
  /** Arquivo com a saída do processo. */
  log: string
  /** Mensagem quando o processo nem chegou a iniciar. */
  erro?: string
  /**
   * Projetos com launcher próprio: se o jogo em si está aberto. O launcher aberto sozinho (antes
   * de jogar ou depois de fechar o jogo) não conta como jogando.
   */
  noJogo?: boolean
  /** O LauncherVI encerrou a partida à força (botão "Fechar jogo" > Forçar). */
  forcado?: boolean
  /** Aviso sobre a próxima partida (ex.: vai abrir em Modo Seguro). */
  aviso?: string
  /** A partida caiu: botões de ajuda no aviso. */
  ajuda?: AjudaCrash
  /** Partida com `LARP_NO_MODS=1` ("Jogar sem mods"). */
  semMods?: boolean
}

/** Resultado do pedido para o jogo fechar (botão "Fechar jogo"). */
export interface ResultadoFechar {
  /** Os processos com janela fecharam no tempo (ou o jogo já tinha fechado). */
  fechou: boolean
  /** Processos da partida ainda abertos, quando não fechou. */
  abertos: string[]
  /** Nenhum processo da partida tinha janela para receber o pedido. */
  semJanela?: boolean
}

export interface ResultadoAcao {
  ok: boolean
  mensagem: string
  /** Arquivo ou pasta relacionado (zip gerado, log). */
  caminho?: string
}
