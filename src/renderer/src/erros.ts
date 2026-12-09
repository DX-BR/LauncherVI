/** Tira o prefixo que o Electron põe nos erros de IPC ("Error invoking remote method '...': Error: "). */
export function mensagemErro(e: unknown): string {
  const texto = e instanceof Error ? e.message : String(e)
  return texto.replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '')
}
