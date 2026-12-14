// Pedido de "Jogar" vindo do jump list ou de um atalho da área de trabalho (--jogar=<id>).
// O App abre a página do projeto e o PainelJogo inicia o jogo quando estiver pronto.

/** Depois disso o pedido vale como esquecido (ex.: o projeto não estava instalado). */
const VALIDADE_MS = 60_000

let pendente: { id: string; quando: number } | null = null
const ouvintes = new Set<() => void>()

export function pedirJogar(id: string): void {
  pendente = { id, quando: Date.now() }
  for (const f of ouvintes) f()
}

/** true (e limpa o pedido) se há um pedido recente para este projeto. */
export function tomarPedidoJogar(id: string): boolean {
  if (!pendente || pendente.id !== id) return false
  const valido = Date.now() - pendente.quando < VALIDADE_MS
  pendente = null
  return valido
}

/** Chama `f` a cada pedido novo; devolve a função que cancela. */
export function aoPedirJogar(f: () => void): () => void {
  ouvintes.add(f)
  return () => ouvintes.delete(f)
}
