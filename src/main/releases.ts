import type { Projeto } from '@shared/catalog'
import type { AssetGh, InfoAsset, ListaVersoes, ReleaseGh, ResumoProjeto } from '@shared/releases'
import type { ClienteGitHub, ResultadoReleases } from './github/cliente'
import { urlDownloadEspelho, urlDownloadGitHub, urlDownloadServidor } from './github/espelho'
import { hashDaApi, hashParaAsset } from './github/hashes'
import { nomeDoZipDasPartes } from './github/partes'
import { escolherRelease } from './github/selecao'

/**
 * Releases do projeto. Com `fonte` (só existe num Gitea, que não publica hash), só valem as
 * versões que o catálogo tem com SHA-256 fixado: uma versão nova do autor só aparece depois de
 * entrar no catálogo.
 */
async function listarDoProjeto(
  cliente: ClienteGitHub,
  projeto: Projeto,
  forcar: boolean
): Promise<ResultadoReleases> {
  if (!projeto.fonte) {
    return cliente.listarReleases(projeto.repo, {
      forcar,
      ...(projeto.espelho && { espelho: projeto.espelho })
    })
  }
  const r = await cliente.listarReleasesDaFonte(projeto.repo, projeto.fonte, { forcar })
  const fixados = projeto.hashes ?? {}
  return { ...r, releases: r.releases.filter((x) => x.tag in fixados) }
}

/** Monta o que a tela mostra de cada variante: release escolhida, asset e hash. */
export async function resumirProjeto(
  cliente: ClienteGitHub,
  projeto: Projeto,
  incluirPreRelease: boolean,
  { forcar = false, tag }: { forcar?: boolean; tag?: string } = {}
): Promise<ResumoProjeto> {
  const r = await listarDoProjeto(cliente, projeto, forcar)
  let releases = r.releases
  if (tag !== undefined) {
    // Versão específica: só a release com essa tag, seja estável ou de teste.
    releases = releases.filter((x) => x.tag === tag)
    if (releases.length === 0) throw new Error(`A versão ${tag} não existe em ${projeto.repo}.`)
    incluirPreRelease = true
  }

  // Endereço no GitHub de um asset: quando a lista veio do espelho, o `url` dele aponta para lá.
  const urlGitHub = (release: ReleaseGh, asset: AssetGh): string =>
    r.espelho ? urlDownloadGitHub(projeto.repo, release.tag, asset.nome) : asset.url

  const hashDoAsset = async (
    release: ReleaseGh,
    asset: AssetGh
  ): Promise<Pick<InfoAsset, 'sha256' | 'fonteHash'>> => {
    // Hash fixado no catálogo (projeto de servidor Gitea): vale mais que qualquer outro.
    const fixado = projeto.hashes?.[release.tag]?.[asset.nome]
    if (fixado) return { sha256: fixado, fonteHash: 'catalogo' }
    // Com a lista do espelho, o digest já veio do cache do GitHub (veja `completarComGitHub`).
    const daApi = hashDaApi(asset)
    if (daApi) return { sha256: daApi, fonteHash: 'api' }

    // Sem digest: tenta os arquivos de hashes da mesma release (o Neo tem um por GPU), sempre
    // baixados do GitHub.
    const re = projeto.checksum ? new RegExp(projeto.checksum.arquivo) : null
    for (const arquivo of re ? release.assets.filter((a) => re.test(a.nome)) : []) {
      try {
        const sha = hashParaAsset(
          await cliente.hashesDoArquivo(projeto.repo, urlGitHub(release, arquivo)),
          asset.nome
        )
        if (sha) return { sha256: sha, fonteHash: 'arquivo' }
      } catch {
        // sem hash nesse arquivo; tenta o próximo (sem nenhum, a etapa de download decide)
      }
    }
    return { sha256: null, fonteHash: null }
  }

  // Variante em partes: o hash de cada parte (catálogo ou API) e o do zip inteiro (catálogo)
  // precisam existir antes de a versão ser oferecida.
  const temHash = (release: ReleaseGh, asset: AssetGh): boolean =>
    Boolean(projeto.hashes?.[release.tag]?.[asset.nome] ?? hashDaApi(asset))
  const temHashZip = (release: ReleaseGh, nomeZip: string): boolean =>
    Boolean(projeto.hashesZip?.[release.tag]?.[nomeZip])

  const infoAsset = async (release: ReleaseGh, asset: AssetGh): Promise<InfoAsset> => {
    const hash = await hashDoAsset(release, asset)
    const gh = urlGitHub(release, asset)
    const esp = projeto.espelho
      ? r.espelho
        ? asset.url
        : urlDownloadEspelho(projeto.espelho, release.tag, asset.nome)
      : undefined
    // Lista do espelho: baixa de lá primeiro (o GitHub acabou de falhar) e do GitHub em seguida.
    // Servidor de arquivos da fonte: vem primeiro, com o Gitea de reserva (e só com hash conferido).
    const servidor =
      projeto.fonte?.downloads && hash.sha256
        ? urlDownloadServidor(projeto.fonte.downloads, release.tag, asset.nome)
        : undefined
    const [url, reserva] = servidor ? [servidor, gh] : r.espelho ? [esp!, gh] : [gh, esp]
    return {
      nome: asset.nome,
      // Tamanho 0: a lista veio das páginas do github.com, que não mostram o tamanho exato.
      tamanho: asset.tamanho || (await cliente.tamanhoDoAsset(gh)),
      url,
      // Sem hash do GitHub não há segunda opção: o espelho nunca é usado sem ele.
      ...(reserva && hash.sha256 && { urlReserva: reserva }),
      ...hash
    }
  }

  // Zip em partes: um asset só, com o nome, o hash e o tamanho do zip inteiro e as partes dentro.
  const infoZipEmPartes = async (
    release: ReleaseGh,
    partes: AssetGh[],
    nomeZip: string
  ): Promise<InfoAsset> => {
    const infos = await Promise.all(partes.map((p) => infoAsset(release, p)))
    return {
      nome: nomeZip,
      tamanho: infos.reduce((soma, p) => soma + p.tamanho, 0),
      url: infos[0]!.url,
      sha256: projeto.hashesZip![release.tag]![nomeZip]!,
      fonteHash: 'catalogo',
      partes: infos
    }
  }

  const variantes = await Promise.all(
    projeto.variantes.map(async (v) => {
      const escolha = escolherRelease(releases, v, incluirPreRelease, temHash, temHashZip)
      if (!escolha) {
        const soEmTeste =
          !incluirPreRelease && escolherRelease(releases, v, true, temHash, temHashZip) !== null
        return { varianteId: v.id, nome: v.nome, ...(soEmTeste && { soEmTeste }) }
      }
      const { release, asset, partes, assetAtualizacao } = escolha
      const nomeZip = partes ? nomeDoZipDasPartes(asset.nome) : null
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
        asset:
          partes && nomeZip
            ? await infoZipEmPartes(release, partes, nomeZip)
            : await infoAsset(release, asset),
        ...(assetAtualizacao && { assetAtualizacao: await infoAsset(release, assetAtualizacao) })
      }
    })
  )

  return {
    projetoId: projeto.id,
    origem: r.origem,
    buscadoEm: r.buscadoEm,
    ...(r.aviso && { aviso: r.aviso }),
    ...(r.espelho && { espelho: r.espelho }),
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
  const r = await listarDoProjeto(cliente, projeto, forcar)
  const variantes = projeto.variantes.map((v) => ({
    id: v.id,
    re: new RegExp((v.asset ?? v.partes)!)
  }))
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
    ...(r.espelho && { espelho: r.espelho }),
    versoes
  }
}
