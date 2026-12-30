import type { Projeto } from '@shared/catalog'
import type {
  AssetGh,
  FonteHash,
  InfoAsset,
  ListaVersoes,
  ReleaseGh,
  ResumoProjeto
} from '@shared/releases'
import type { ClienteGitHub, ResultadoReleases } from './github/cliente'
import {
  urlDownloadEspelho,
  urlDownloadGitHub,
  urlDownloadServidor,
  type BuscaHashes
} from './github/espelho'
import { hashDaApi, hashParaAsset } from './github/hashes'
import { nomeDoZipDasPartes } from './github/partes'
import { escolherRelease } from './github/selecao'

type HashConhecido = { sha256: string; fonteHash: FonteHash }

const fixada = (projeto: Projeto, tag: string): boolean => tag in (projeto.hashes ?? {})

/**
 * SHA-256 do catálogo ou, numa versão que o catálogo não tem, o do arquivo de hashes do autor
 * (`ReleaseGh.hashes`). Versão que está no catálogo só vale com o hash de lá.
 */
function hashConhecido(
  projeto: Projeto,
  release: ReleaseGh,
  nome: string,
  doCatalogo: Projeto['hashes'] = projeto.hashes
): HashConhecido | null {
  const catalogo = doCatalogo?.[release.tag]?.[nome]
  if (catalogo) return { sha256: catalogo, fonteHash: 'catalogo' }
  const autor = fixada(projeto, release.tag) ? undefined : release.hashes?.[nome]
  return autor ? { sha256: autor, fonteHash: 'arquivo' } : null
}

/** Hash do zip inteiro de uma variante em partes. */
const hashDoZip = (projeto: Projeto, release: ReleaseGh, nomeZip: string): HashConhecido | null =>
  hashConhecido(projeto, release, nomeZip, projeto.hashesZip)

/**
 * Hashes do autor: só das versões com pacote para alguma variante e mais novas que a última do
 * catálogo. As antigas que ficaram de fora do catálogo continuam de fora.
 */
function buscaHashes(projeto: Projeto): BuscaHashes | undefined {
  if (!projeto.checksum) return undefined
  const pacotes = projeto.variantes.map((v) => new RegExp((v.asset ?? v.partes)!))
  return {
    arquivo: new RegExp(projeto.checksum.arquivo),
    escolher: (releases) => {
      const ultima = Math.max(
        0,
        ...releases.filter((r) => fixada(projeto, r.tag)).map((r) => Date.parse(r.publicadoEm))
      )
      return releases.filter(
        (r) =>
          !fixada(projeto, r.tag) &&
          Date.parse(r.publicadoEm) > ultima &&
          r.assets.some((a) => pacotes.some((re) => re.test(a.nome)))
      )
    }
  }
}

/** Tira da release os pacotes sem hash; num zip em partes, ou todas as partes têm hash ou nenhuma fica. */
function soComHash(projeto: Projeto, release: ReleaseGh): ReleaseGh {
  const fora = new Set<string>()
  const semHash = (a: AssetGh): boolean => !hashConhecido(projeto, release, a.nome)
  const casam = (re: string | undefined): AssetGh[] =>
    re ? release.assets.filter((a) => new RegExp(re).test(a.nome)) : []
  for (const v of projeto.variantes) {
    for (const a of [...casam(v.asset), ...casam(v.assetAtualizacao)]) {
      if (semHash(a)) fora.add(a.nome)
    }
    const partes = casam(v.partes)
    if (
      partes.some((a) => semHash(a) || !hashDoZip(projeto, release, nomeDoZipDasPartes(a.nome)))
    ) {
      for (const a of partes) fora.add(a.nome)
    }
  }
  return { ...release, assets: release.assets.filter((a) => !fora.has(a.nome)) }
}

/**
 * Releases do projeto. Com `fonte` (só existe num Gitea, que não publica hash na API), só valem as
 * versões com SHA-256: o fixado no catálogo ou, se o projeto publica um arquivo de hashes
 * (`checksum`), o do autor nas versões mais novas. Sem nenhum dos dois, a versão não aparece.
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
  const hashes = buscaHashes(projeto)
  const r = await cliente.listarReleasesDaFonte(projeto.repo, projeto.fonte, {
    forcar,
    ...(hashes && { hashes })
  })
  const pacotes = projeto.variantes.map((v) => new RegExp((v.asset ?? v.partes)!))
  return {
    ...r,
    releases: r.releases
      .map((x) => soComHash(projeto, x))
      .filter((x) => x.assets.some((a) => pacotes.some((re) => re.test(a.nome))))
  }
}

/**
 * O mesmo pacote republicado sem mudança (o Suspect solta versões só do launcher e repete o motor)
 * conta uma vez, na release mais antiga que o tem: senão a tela ofereceria uma atualização de
 * centenas de MB para instalar o que já está instalado. A cópia de uma versão de teste não esconde a
 * estável. Só pelo SHA-256 da API: sem ele não há como saber.
 */
function semRepetidos(projeto: Projeto, releases: ReleaseGh[]): ReleaseGh[] {
  const regexes = projeto.variantes.flatMap((v) => (v.asset ? [new RegExp(v.asset)] : []))
  const vistos = new Map<string, boolean>() // nome e hash → já saiu numa estável
  const fora = new Map<string, Set<string>>()
  for (const r of [...releases].sort((a, b) => a.publicadoEm.localeCompare(b.publicadoEm))) {
    for (const a of r.assets) {
      const hash = hashDaApi(a)
      if (!hash || !regexes.some((re) => re.test(a.nome))) continue
      const chave = `${a.nome}|${hash}`
      const antes = vistos.get(chave)
      if (antes === true || (antes === false && r.preRelease))
        fora.set(r.tag, (fora.get(r.tag) ?? new Set()).add(a.nome))
      else vistos.set(chave, !r.preRelease)
    }
  }
  return releases.map((r) => {
    const nomes = fora.get(r.tag)
    return nomes ? { ...r, assets: r.assets.filter((a) => !nomes.has(a.nome)) } : r
  })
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
  } else releases = semRepetidos(projeto, releases)

  // Endereço no GitHub de um asset: quando a lista veio do espelho, o `url` dele aponta para lá.
  const urlGitHub = (release: ReleaseGh, asset: AssetGh): string =>
    r.espelho ? urlDownloadGitHub(projeto.repo, release.tag, asset.nome) : asset.url

  const hashDoAsset = async (
    release: ReleaseGh,
    asset: AssetGh
  ): Promise<Pick<InfoAsset, 'sha256' | 'fonteHash'>> => {
    // Projeto de servidor Gitea: o hash do catálogo ou, em versão nova, o do arquivo do autor.
    const conhecido = hashConhecido(projeto, release, asset.nome)
    if (conhecido) return conhecido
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

  // Variante em partes: o hash de cada parte e o do zip inteiro precisam existir antes de a versão
  // ser oferecida.
  const temHash = (release: ReleaseGh, asset: AssetGh): boolean =>
    Boolean(hashConhecido(projeto, release, asset.nome) ?? hashDaApi(asset))
  const temHashZip = (release: ReleaseGh, nomeZip: string): boolean =>
    Boolean(hashDoZip(projeto, release, nomeZip))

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
      // `temHashZip` já garantiu que existe.
      ...hashDoZip(projeto, release, nomeZip)!,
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
  const versoes = semRepetidos(projeto, r.releases)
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
