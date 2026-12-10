// Auto-update do próprio LauncherVI (electron-updater, releases do GitHub deste repo).

export type FaseAtualizacao =
  /** Rodando fora do app instalado (dev ou pasta win-unpacked): não há o que atualizar. */
  | 'desativado'
  | 'ocioso'
  | 'verificando'
  | 'atualizado'
  | 'baixando'
  /** Baixada e conferida: instala ao reiniciar (ou sozinha ao fechar o launcher). */
  | 'pronta'
  | 'erro'

export interface EstadoAtualizacao {
  fase: FaseAtualizacao
  /** Versão em execução. */
  versaoAtual: string
  /** Versão nova encontrada (baixando ou pronta). */
  versaoNova?: string
  /** 0 a 100 durante o download. */
  progresso?: number
  /** Quando a última verificação terminou (ISO). */
  verificadoEm?: string
  /** Mensagem da última falha. */
  erro?: string
}
