import type { AssetGh } from '@shared/releases'

/** Número da parte no fim do nome (`.zip.001` → 1); null se o nome não termina em `.NNN`. */
function numeroDaParte(nome: string): number | null {
  const m = /\.(\d{3})$/.exec(nome)
  return m ? Number(m[1]) : null
}

/** Nome do zip inteiro, tirando o `.NNN` do nome de uma parte (`x.zip.001` → `x.zip`). */
export function nomeDoZipDasPartes(nomeParte: string): string {
  return nomeParte.replace(/\.\d{3}$/, '')
}

/**
 * Pega as partes de um zip dividido entre os assets da release, em ordem numérica. Devolve null
 * (a versão não é oferecida) se não houver parte nenhuma, se algum nome não terminar em `.NNN`,
 * se as partes não forem do mesmo zip, se a numeração repetir, não começar em 001 ou tiver buraco.
 */
export function selecionarPartes(assets: AssetGh[], re: RegExp): AssetGh[] | null {
  const achadas = assets.filter((a) => re.test(a.nome))
  if (achadas.length === 0) return null
  const comNumero = achadas.map((a) => ({ a, n: numeroDaParte(a.nome) }))
  if (comNumero.some((x) => x.n === null)) return null
  comNumero.sort((x, y) => x.n! - y.n!)
  const zip = nomeDoZipDasPartes(comNumero[0]!.a.nome)
  const completa = comNumero.every((x, i) => x.n === i + 1 && nomeDoZipDasPartes(x.a.nome) === zip)
  return completa ? comNumero.map((x) => x.a) : null
}
