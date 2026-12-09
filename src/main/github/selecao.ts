import type { Variante } from '@shared/catalog'
import type { AssetGh, ReleaseGh } from '@shared/releases'

export interface Escolha {
  release: ReleaseGh
  asset: AssetGh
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
  incluirPreRelease: boolean
): Escolha | null {
  const reAsset = new RegExp(variante.asset)
  const reAtualizacao = variante.assetAtualizacao ? new RegExp(variante.assetAtualizacao) : null

  for (const release of [...releases].sort(porData)) {
    if (release.preRelease && !incluirPreRelease) continue
    const asset = release.assets.find((a) => reAsset.test(a.nome))
    if (!asset) continue
    const assetAtualizacao = reAtualizacao
      ? release.assets.find((a) => reAtualizacao.test(a.nome))
      : undefined
    return { release, asset, ...(assetAtualizacao && { assetAtualizacao }) }
  }
  return null
}
