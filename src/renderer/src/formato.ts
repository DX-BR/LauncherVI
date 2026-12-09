const fmtTamanho = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })

/** Tamanho em bytes formatado (KB, MB ou GB). */
export function tamanho(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${fmtTamanho.format(bytes / 1024 ** 3)} GB`
  if (bytes >= 1024 ** 2) return `${fmtTamanho.format(bytes / 1024 ** 2)} MB`
  return `${fmtTamanho.format(bytes / 1024)} KB`
}
