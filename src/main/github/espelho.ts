import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import type { Espelho } from '@shared/catalog'
import type { OrigemDados, ReleaseGh } from '@shared/releases'
import { LIMITE_ARQUIVO_HASH, VALIDADE_CACHE_MS } from './cliente'
import { lerArquivoHashes } from './hashes'

/**
 * Releases por página na API do Gitea. O git.larpcity.xyz leva de 10 a 30 s para montar uma
 * página de 50 releases e ~3 s para uma de 10, então as páginas são pequenas e vêm em paralelo.
 */
export const POR_PAGINA = 10
const MAX_PAGINAS = 30
const PAGINAS_EM_PARALELO = 5
const TEMPO_LIMITE_MS = 30_000
const HASHES_EM_PARALELO = 5

const releaseGiteaSchema = z.object({
  tag_name: z.string(),
  name: z.string().nullable(),
  draft: z.boolean(),
  prerelease: z.boolean(),
  published_at: z.string().nullable(),
  created_at: z.string(),
  body: z.string().nullable(),
  html_url: z.string(),
  assets: z.array(
    z.object({ name: z.string(), size: z.number(), browser_download_url: z.string() })
  )
})

const arquivoCacheSchema = z.object({
  versao: z.literal(1),
  url: z.string(),
  repo: z.string(),
  buscadoEm: z.string(),
  releases: z.array(z.custom<ReleaseGh>())
})
type ArquivoCache = z.infer<typeof arquivoCacheSchema>

export interface ResultadoEspelho {
  releases: ReleaseGh[]
  origem: OrigemDados
  buscadoEm: string
  aviso?: string
}

/** Leitura dos arquivos de hashes que o autor publica nas releases (projeto com `fonte`). */
export interface BuscaHashes {
  /** Nome do arquivo de hashes entre os assets da release. */
  arquivo: RegExp
  /** Quais releases da lista precisam dos hashes do autor. */
  escolher: (releases: ReleaseGh[]) => ReleaseGh[]
}

export interface OpcoesEspelho {
  pastaCache: string
  fetch?: typeof fetch
  agora?: () => number
}

export class ErroEspelho extends Error {}

/** Nome do servidor do espelho, para as mensagens (ex.: "git.larpcity.xyz"). */
export function servidorEspelho(espelho: Espelho): string {
  return new URL(espelho.url).host
}

/** Prefixo dos downloads de release no espelho (Gitea). */
export function prefixoDownloadEspelho(espelho: Espelho): string {
  return `${espelho.url}/${espelho.repo}/releases/download/`
}

/** Prefixo dos downloads de release no GitHub. */
export function prefixoDownloadGitHub(repo: string): string {
  return `https://github.com/${repo}/releases/download/`
}

const caminho = (tag: string, nome: string): string =>
  `${encodeURIComponent(tag)}/${encodeURIComponent(nome)}`

export function urlDownloadEspelho(espelho: Espelho, tag: string, nome: string): string {
  return prefixoDownloadEspelho(espelho) + caminho(tag, nome)
}

/** Endereço no servidor de arquivos do projeto (`fonte.downloads`). */
export function urlDownloadServidor(downloads: string, tag: string, nome: string): string {
  return `${downloads}/${caminho(tag, nome)}`
}

export function urlDownloadGitHub(repo: string, tag: string, nome: string): string {
  return prefixoDownloadGitHub(repo) + caminho(tag, nome)
}

/**
 * Lê as releases de um espelho Gitea (`GET /api/v1/repos/{repo}/releases`, paginada), com cache
 * em disco próprio. O Gitea não publica SHA-256: o `digest` sai sempre vazio, e quem usa estas
 * releases completa o hash com o que veio do GitHub ou, num projeto com `fonte`, com o catálogo e
 * os arquivos de hashes do autor (`hashes`, guardados no mesmo cache).
 */
export class ClienteEspelho {
  private readonly fetch: typeof fetch
  private readonly agora: () => number

  constructor(private readonly opcoes: OpcoesEspelho) {
    this.fetch = opcoes.fetch ?? globalThis.fetch
    this.agora = opcoes.agora ?? Date.now
  }

  async listarReleases(
    espelho: Espelho,
    { forcar = false, hashes }: { forcar?: boolean; hashes?: BuscaHashes } = {}
  ): Promise<ResultadoEspelho> {
    const cache = await this.lerCache(espelho)
    if (cache && !forcar && this.agora() - Date.parse(cache.buscadoEm) < VALIDADE_CACHE_MS) {
      return { releases: cache.releases, origem: 'cache', buscadoEm: cache.buscadoEm }
    }
    let releases: ReleaseGh[]
    try {
      releases = await this.buscar(espelho, hashes?.arquivo)
    } catch (e) {
      const motivo = (e as Error).message
      if (!cache) throw new ErroEspelho(motivo)
      return {
        releases: cache.releases,
        origem: 'cache-offline',
        buscadoEm: cache.buscadoEm,
        aviso: motivo
      }
    }
    if (hashes) await this.completarHashes(releases, cache?.releases ?? [], hashes, forcar)
    const buscadoEm = new Date(this.agora()).toISOString()
    await this.salvarCache(espelho, {
      versao: 1,
      url: espelho.url,
      repo: espelho.repo,
      buscadoEm,
      releases
    })
    return { releases, origem: 'rede', buscadoEm }
  }

  private async pagina(
    espelho: Espelho,
    n: number
  ): Promise<{ releases: z.infer<typeof releaseGiteaSchema>[]; total: number | null }> {
    const servidor = servidorEspelho(espelho)
    const url = `${espelho.url}/api/v1/repos/${espelho.repo}/releases?limit=${POR_PAGINA}&page=${n}`
    let resp: Response
    try {
      resp = await this.fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'LauncherVI' },
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS)
      })
    } catch (e) {
      throw new ErroEspelho(`Sem conexão com o espelho ${servidor} (${(e as Error).message}).`)
    }
    if (!resp.ok) throw new ErroEspelho(`O espelho ${servidor} respondeu HTTP ${resp.status}.`)
    const corpo = z.array(releaseGiteaSchema).safeParse(await resp.json().catch(() => null))
    if (!corpo.success) throw new ErroEspelho(`Resposta inesperada do espelho ${servidor}.`)
    const total = Number(resp.headers.get('x-total-count'))
    return { releases: corpo.data, total: Number.isFinite(total) && total > 0 ? total : null }
  }

  private async buscar(espelho: Espelho, arquivoHashes?: RegExp): Promise<ReleaseGh[]> {
    const prefixo = prefixoDownloadEspelho(espelho)
    // O Coroq publica o arquivo de hashes como link para um branch do próprio repositório. Só ele
    // pode vir de lá: é texto lido na hora, nunca um pacote.
    const prefixoRaw = `${espelho.url}/${espelho.repo}/raw/`
    const aceito = (nome: string, url: string): boolean =>
      url.startsWith(prefixo) || (!!arquivoHashes?.test(nome) && url.startsWith(prefixoRaw))
    // A primeira página diz o total (X-Total-Count); as outras vêm em paralelo.
    const primeira = await this.pagina(espelho, 1)
    const todas = [...primeira.releases]
    if (primeira.releases.length === POR_PAGINA) {
      const paginas = primeira.total
        ? Math.min(Math.ceil(primeira.total / POR_PAGINA), MAX_PAGINAS)
        : MAX_PAGINAS
      for (let de = 2; de <= paginas; de += PAGINAS_EM_PARALELO) {
        const lote = await Promise.all(
          Array.from({ length: Math.min(PAGINAS_EM_PARALELO, paginas - de + 1) }, (_, i) =>
            this.pagina(espelho, de + i)
          )
        )
        for (const p of lote) todas.push(...p.releases)
        // Sem total no cabeçalho: para na primeira página incompleta.
        if (lote.some((p) => p.releases.length < POR_PAGINA)) break
      }
    }
    // Páginas paralelas podem repetir uma release se outra for publicada no meio da consulta.
    const vistas = new Set<string>()
    return todas
      .filter((r) => !vistas.has(r.tag_name) && vistas.add(r.tag_name))
      .filter((r) => !r.draft)
      .map((r) => ({
        tag: r.tag_name,
        nome: r.name?.trim() || r.tag_name,
        preRelease: r.prerelease,
        publicadoEm: r.published_at ?? r.created_at,
        notas: r.body ?? '',
        url: r.html_url,
        // Asset fora do espelho (link externo) não é baixado.
        assets: r.assets
          .filter((a) => aceito(a.name, a.browser_download_url))
          .map((a) => ({
            nome: a.name,
            tamanho: a.size,
            url: a.browser_download_url,
            digest: null
          }))
      }))
  }

  /**
   * Põe em cada release escolhida os hashes que o autor publicou nela. Os já lidos são aproveitados
   * enquanto os assets forem os mesmos (`forcar` lê de novo). Se a leitura falhar, a release fica
   * com os hashes de antes ou sem nenhum; a lista nunca deixa de vir por causa disso.
   */
  private async completarHashes(
    releases: ReleaseGh[],
    salvas: ReleaseGh[],
    { arquivo, escolher }: BuscaHashes,
    forcar: boolean
  ): Promise<void> {
    const assinatura = (r: ReleaseGh): string =>
      JSON.stringify(r.assets.map((a) => `${a.nome}|${a.tamanho}`).sort())
    const fila = escolher(releases)
    const completar = async (r: ReleaseGh): Promise<void> => {
      const antiga = salvas.find((x) => x.tag === r.tag)
      const lidos = antiga && assinatura(antiga) === assinatura(r) ? antiga.hashes : undefined
      if (lidos) r.hashes = lidos
      if (lidos && !forcar) return
      const arquivos = r.assets.filter((a) => arquivo.test(a.nome))
      try {
        const mapas = await Promise.all(arquivos.map((a) => this.lerHashes(a.url)))
        // Linha só com o hash, sem nome: não dá para saber de qual arquivo é.
        const pares = mapas.flatMap((m) => [...m]).filter(([nome]) => nome !== '')
        if (pares.length > 0) r.hashes = Object.fromEntries(pares)
      } catch {
        // fica com o que já tinha; tenta de novo na próxima consulta
      }
    }
    for (let i = 0; i < fila.length; i += HASHES_EM_PARALELO) {
      await Promise.all(fila.slice(i, i + HASHES_EM_PARALELO).map(completar))
    }
  }

  private async lerHashes(url: string): Promise<Map<string, string>> {
    const resp = await this.fetch(url, {
      headers: { 'User-Agent': 'LauncherVI' },
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS)
    })
    if (!resp.ok) throw new ErroEspelho(`Arquivo de hashes: HTTP ${resp.status}.`)
    const texto = await resp.text()
    if (texto.length > LIMITE_ARQUIVO_HASH)
      throw new ErroEspelho('Arquivo de hashes grande demais.')
    return lerArquivoHashes(texto)
  }

  private arquivo(espelho: Espelho): string {
    const nome = `${servidorEspelho(espelho)}__${espelho.repo.replace('/', '__')}`.toLowerCase()
    return join(this.opcoes.pastaCache, `${nome.replace(/[^a-z0-9_.-]/g, '_')}.json`)
  }

  private async lerCache(espelho: Espelho): Promise<ArquivoCache | null> {
    try {
      const dados = arquivoCacheSchema.safeParse(
        JSON.parse(await readFile(this.arquivo(espelho), 'utf8'))
      )
      if (!dados.success) return null
      // Cache de outro endereço (o catálogo mudou o espelho): não vale.
      if (dados.data.url !== espelho.url || dados.data.repo !== espelho.repo) return null
      return dados.data
    } catch {
      return null
    }
  }

  private async salvarCache(espelho: Espelho, cache: ArquivoCache): Promise<void> {
    await mkdir(this.opcoes.pastaCache, { recursive: true })
    const destino = this.arquivo(espelho)
    const temp = `${destino}.${randomUUID()}.tmp`
    await writeFile(temp, JSON.stringify(cache))
    await rename(temp, destino)
  }
}
