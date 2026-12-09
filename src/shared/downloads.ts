// Tipos da fila de downloads trocados entre main e renderer.

export type FaseDownload =
  'baixando' | 'pausado' | 'verificando' | 'extraindo' | 'concluido' | 'erro' | 'cancelado'

export interface EstadoDownload {
  /** Um download por projeto: o id é o do projeto. */
  id: string
  projetoId: string
  varianteId: string
  tag: string
  arquivo: string
  fase: FaseDownload
  /** Bytes já baixados (ou processados, na verificação e na extração). */
  feito: number
  /** Total da fase atual em bytes. */
  total: number
  /** Velocidade do download em bytes/s (só na fase "baixando"). */
  velocidade?: number
  /** Tentativa atual (1 a 3) quando a conexão falhou e o download foi retomado. */
  tentativa?: number
  /** Pasta onde o pacote foi extraído (fase "concluido"). */
  pasta?: string
  /** Mensagem de erro (fase "erro"). */
  erro?: string
  /** Avisos que não impedem a conclusão (ex.: release sem hash publicado). */
  aviso?: string
}

/** Fases em que o download ainda está ativo (ou pausado, à espera de retomada). */
export function downloadAtivo(fase: FaseDownload): boolean {
  return fase !== 'concluido' && fase !== 'erro' && fase !== 'cancelado'
}
