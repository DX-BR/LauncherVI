import type { Projeto } from '@shared/catalog'
import type { AssetGh, InfoAsset, ListaVersoes, ReleaseGh, ResumoProjeto } from '@shared/releases'
import type { ClienteGitHub } from './github/cliente'
import { hashDaApi, hashParaAsset } from './github/hashes'
import { escolherRelease } from './github/selecao'

/** Monta o que a tela mostra de cada variante: release escolhida, asset e hash. */
export async function resumirProjeto(
  cliente: ClienteGitHub,
  projeto: Projeto,
  incluirPreRelease: boolean,
  { forcar = false, tag }: { forcar?: boolean; tag?: string } = {}
): Promise<ResumoProjeto> {
  const r = await cliente.listarReleases(projeto.repo, { forcar })
  let releases = r.releases
  if (tag !== undefined) {
    // Versão específica: só a release com essa tag, seja estável ou de teste.
    releases = releases.filter((x) => x.tag === tag)
    if (releases.length === 0) throw new Error(`A versão ${tag} não existe em ${projeto.repo}.`)
    incluirPreRelease = true
  }

  const infoAsset = async (release: ReleaseGh, asset: AssetGh): Promise<InfoAsset> => {
    const base = { nome: asset.nome, tamanho: asset.tamanho, url: asset.url }
    const daApi = hashDaApi(asset)
    if (daApi) return { ...base, sha256: daApi, fonteHash: 'api' }

    // Sem digest na API: tenta o arquivo de hashes publicado na mesma release.
    const re = projeto.checksum ? new RegExp(projeto.checksum.arquivo) : null
    const arquivo = re ? release.assets.find((a) => re.test(a.nome)) : undefined
    if (arquivo) {
      try {
        const sha = hashParaAsset(
          await cliente.hashesDoArquivo(projeto.repo, arquivo.url),
          asset.nome
        )
        if (sha) return { ...base, sha256: sha, fonteHash: 'arquivo' }
      } catch {
        // sem hash; a etapa de download decide o que fazer
      }
    }
    return { ...base, sha256: null, fonteHash: null }
  }

  const variantes = await Promise.all(
    projeto.variantes.map(async (v) => {
      const escolha = escolherRelease(releases, v, incluirPreRelease)
      if (!escolha) {
        const soEmTeste = !incluirPreRelease && escolherRelease(releases, v, true) !== null
        return { varianteId: v.id, nome: v.nome, ...(soEmTeste && { soEmTeste }) }
      }
      const { release, asset, assetAtualizacao } = escolha
      return {
        varianteId: v.id,
        nome: v.nome,
        versao: {
          tag: release.tag,
          nome: release.nome,
          preRelease: release.preRelease,
          publicadoEm: release.publicadoEm,
          notas: release.notas,
          url: release.url
        },
        asset: await infoAsset(release, asset),
        ...(assetAtualizacao && { assetAtualizacao: await infoAsset(release, assetAtualizacao) })
      }
    })
  )

  return {
    projetoId: projeto.id,
    origem: r.origem,
    buscadoEm: r.buscadoEm,
    ...(r.aviso && { aviso: r.aviso }),
    incluirPreRelease,
    variantes
  }
}

/** Todas as releases do projeto que têm pacote completo de alguma variante (mais novas primeiro). */
export async function listarVersoes(
  cliente: ClienteGitHub,
  projeto: Projeto,
  { forcar = false }: { forcar?: boolean } = {}
): Promise<ListaVersoes> {
  const r = await cliente.listarReleases(projeto.repo, { forcar })
  const variantes = projeto.variantes.map((v) => ({ id: v.id, re: new RegExp(v.asset) }))
  const versoes = [...r.releases]
    .sort((a, b) => b.publicadoEm.localeCompare(a.publicadoEm))
    .map((rel) => ({
      tag: rel.tag,
      nome: rel.nome,
      preRelease: rel.preRelease,
      publicadoEm: rel.publicadoEm,
      url: rel.url,
      variantes: variantes.filter((v) => rel.assets.some((a) => v.re.test(a.nome))).map((v) => v.id)
    }))
    .filter((v) => v.variantes.length > 0)
  return {
    projetoId: projeto.id,
    origem: r.origem,
    buscadoEm: r.buscadoEm,
    ...(r.aviso && { aviso: r.aviso }),
    versoes
  }
}
