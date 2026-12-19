import type { Variante } from '@shared/catalog'
import type { AssetGh, ReleaseGh } from '@shared/releases'
import { nomeDoZipDasPartes, selecionarPartes } from './partes'

export interface Escolha {
  release: ReleaseGh
  /** O pacote; numa variante em partes, a primeira parte (use `partes`). */
  asset: AssetGh
  /** Variante em partes: todas, em ordem numérica. */
  partes?: AssetGh[]
  assetAtualizacao?: AssetGh
}

const porData = (a: ReleaseGh, b: ReleaseGh): number => b.publicadoEm.localeCompare(a.publicadoEm)

/**
 * Escolhe a release mais nova que tenha o pacote completo da variante.
 * Olha várias releases porque alguns projetos publicam cada GPU numa release separada
 * ou soltam releases só com o pacote de atualização.
 */
export function escolherRelease(
  releases: ReleaseGh[],
  variante: Variante,
  incluirPreRelease: boolean,
  /** Variante em partes: a versão só vale se cada parte e o zip inteiro tiverem hash. */
  temHash?: (release: ReleaseGh, asset: AssetGh) => boolean,
  temHashZip?: (release: ReleaseGh, nomeZip: string) => boolean
): Escolha | null {
  const reAsset = variante.asset ? new RegExp(variante.asset) : null
  const reAssetPartes = variante.partes ? new RegExp(variante.partes) : null
  const reAtualizacao = variante.assetAtualizacao ? new RegExp(variante.assetAtualizacao) : null

  for (const release of [...releases].sort(porData)) {
    if (release.preRelease && !incluirPreRelease) continue
    let asset: AssetGh | undefined
    let partes: AssetGh[] | null = null
    if (reAssetPartes) {
      // Parte faltando, numeração com buraco ou sem hash: a release não é oferecida.
      partes = selecionarPartes(release.assets, reAssetPartes)
      if (!partes) continue
      const nomeZip = nomeDoZipDasPartes(partes[0]!.nome)
      if (!temHash || !temHashZip) continue
      if (!partes.every((p) => temHash(release, p)) || !temHashZip(release, nomeZip)) continue
      asset = partes[0]
    } else {
      asset = release.assets.find((a) => reAsset!.test(a.nome))
    }
    if (!asset) continue
    const assetAtualizacao = reAtualizacao
      ? release.assets.find((a) => reAtualizacao.test(a.nome))
      : undefined
    return {
      release,
      asset,
      ...(partes && { partes }),
      ...(assetAtualizacao && { assetAtualizacao })
    }
  }
  return null
}
