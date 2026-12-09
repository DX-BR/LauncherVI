import type { AssetGh } from '@shared/releases'

/** Extrai o SHA-256 do campo `digest` da API ("sha256:<hex>"). */
export function hashDaApi(asset: AssetGh): string | null {
  const m = /^sha256:([0-9a-f]{64})$/i.exec(asset.digest ?? '')
  return m ? m[1]!.toLowerCase() : null
}

/**
 * Lê um arquivo de hashes no formato do `sha256sum` ("<hash>  <arquivo>", com ou sem `*`).
 * Aceita maiúsculas, CRLF e texto depois do nome. Uma linha só com o hash vira a chave "".
 */
export function lerArquivoHashes(texto: string): Map<string, string> {
  const hashes = new Map<string, string>()
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^\s*([0-9a-fA-F]{64})(?:\s+\*?(.+?))?\s*$/.exec(linha)
    if (!m) continue
    hashes.set(m[2] ?? '', m[1]!.toLowerCase())
  }
  return hashes
}

/** Procura o hash de um asset num arquivo de hashes já lido. */
export function hashParaAsset(hashes: Map<string, string>, nomeAsset: string): string | null {
  const exato = hashes.get(nomeAsset)
  if (exato) return exato
  if (hashes.size === 1 && hashes.has('')) return hashes.get('')!
  return null
}
