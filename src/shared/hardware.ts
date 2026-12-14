import type { FabricanteGpu } from './catalog'

export interface Gpu {
  nome: string
  fabricante: FabricanteGpu | 'outro'
  /** VRAM dedicada em GiB (1 casa decimal); null quando o Windows não informa. */
  vramGb: number | null
  driver: string | null
}

export interface InfoHardware {
  gpus: Gpu[]
  /** A GPU usada nas recomendações: a de maior VRAM entre as presentes. */
  gpuPrincipal: Gpu | null
  /** null quando não deu para saber. */
  avx2: boolean | null
  cpu: string | null
  ramGb: number
  /** true quando os dados vêm de LAUNCHERVI_SIMULAR_HW (testes). */
  simulado: boolean
}

export interface ResultadoPastaJogo {
  pasta: string
  valida: boolean
  erros: string[]
  avisos: string[]
  /** Subpasta onde o executável do jogo foi achado, quando o usuário escolheu a pasta de cima. */
  sugestao?: string
}

/** Pastas com o executável do jogo achadas nos discos (primeira execução guiada). */
export interface BuscaPastaJogo {
  /** Cada pasta achada, já validada (as válidas primeiro). */
  pastas: ResultadoPastaJogo[]
  pastasLidas: number
  /** O tempo da busca acabou antes de ler todos os discos. */
  tempoEsgotado: boolean
}

export type EscolhaPastaJogo =
  { cancelado: true } | { cancelado: false; resultado: ResultadoPastaJogo }
