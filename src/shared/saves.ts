// Saves do jogo trocados entre main e renderer (PLANO_RECURSOS etapa 9).

/** Um slot de save, lido do cabeçalho sem gravar nada. */
export interface InfoSave {
  /** Número do contêiner (SARC0000 = 0). */
  slot: number
  /** Título que o jogo mostra (missão), no idioma em que o save foi feito. */
  missao: string
  /** Porcentagem do jogo; null se o cabeçalho não tem. */
  porcentagem: number | null
  /** Quando o save foi feito (ISO). */
  data: string
}

export interface SavesProjeto {
  /** Pasta `saves` do projeto; null quando ele não está instalado. */
  pasta: string | null
  saves: InfoSave[]
}

/** De onde dá para copiar saves para um projeto. */
export interface FonteSaves {
  /** `projeto:<id>`, `launcher:<id>` ou `escolhida:<n>` (pasta ou .zip escolhidos agora). */
  id: string
  tipo: 'projeto' | 'launcher' | 'escolhida'
  /** Nome do projeto ou do launcher; na escolhida, o nome do arquivo ou da pasta. */
  rotulo: string
  pasta: string
  saves: InfoSave[]
}

export interface ResultadoCopiaSaves {
  /** Backup dos saves do destino feito antes (null: ele não tinha nada). */
  backup: string | null
  copiados: number
}
