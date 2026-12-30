// Tipos da fila de downloads trocados entre main e renderer.

export type FaseDownload =
  | 'baixando'
  | 'pausado'
  | 'verificando'
  | 'extraindo'
  | 'instalando'
  | 'concluido'
  | 'erro'
  | 'cancelado'

/**
 * Para que serve o download: instalar o projeto, atualizar para a mais nova, trocar para uma
 * versão ou variante escolhida, ou reparar (a mesma versão de novo, por cima).
 */
export type OperacaoDownload = 'instalar' | 'atualizar' | 'trocar' | 'reparar'

export interface EstadoDownload {
  /** Um download por projeto: o id é o do projeto. */
  id: string
  projetoId: string
  varianteId: string
  tag: string
  arquivo: string
  operacao: OperacaoDownload
  fase: FaseDownload
  /** Bytes já baixados (ou processados, na verificação e na extração). */
  feito: number
  /** Total da fase atual em bytes. */
  total: number
  /** Velocidade do download em bytes/s (só na fase "baixando"). */
  velocidade?: number
  /** Tentativa atual (1 a 3) quando a conexão falhou e o download foi retomado. */
  tentativa?: number
  /** O que está sendo feito na fase "instalando" (ex.: "Baixando os componentes"). */
  etapa?: string
  /** Pasta da instalação (fase "concluido"). */
  pasta?: string
  /** Mensagem de erro (fase "erro"). */
  erro?: string
  /** Avisos que não impedem a conclusão (ex.: release sem hash publicado). */
  avisos?: string[]
}

/** Fases em que o download ainda está ativo (ou pausado, à espera de retomada). */
export function downloadAtivo(fase: FaseDownload): boolean {
  return fase !== 'concluido' && fase !== 'erro' && fase !== 'cancelado'
}
