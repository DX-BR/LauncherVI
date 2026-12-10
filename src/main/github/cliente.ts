import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import type { OrigemDados, ReleaseGh } from '@shared/releases'
import { lerArquivoHashes } from './hashes'

const API = 'https://api.github.com'
/** Dentro deste prazo o cache é usado sem consultar a API (limite de 60 consultas/h sem token). */
export const VALIDADE_CACHE_MS = 5 * 60 * 1000
const LIMITE_ARQUIVO_HASH = 64 * 1024

// Só os campos que o launcher usa; o resto da resposta é descartado.
const releaseApiSchema = z.object({
  tag_name: z.string(),
  name: z.string().nullable(),
  draft: z.boolean(),
  prerelease: z.boolean(),
  published_at: z.string().nullable(),
  created_at: z.string(),
  body: z.string().nullable(),
  html_url: z.string(),
  assets: z.array(
    z.object({
      name: z.string(),
      size: z.number(),
      browser_download_url: z.string(),
      digest: z.string().nullable().optional()
    })
  )
})

const arquivoCacheSchema = z.object({
  versao: z.literal(1),
  repo: z.string(),
  etag: z.string().nullable(),
  buscadoEm: z.string(),
  releases: z.array(z.custom<ReleaseGh>()),
  /** Arquivos de hashes já baixados: url → (nome do arquivo → sha256). */
  hashes: z.record(z.string(), z.record(z.string(), z.string()))
})
type ArquivoCache = z.infer<typeof arquivoCacheSchema>

export interface ResultadoReleases {
  releases: ReleaseGh[]
  origem: OrigemDados
  buscadoEm: string
  aviso?: string
}

export interface OpcoesCliente {
  pastaCache: string
  fetch?: typeof fetch
  token?: string
  agora?: () => number
}

export class ErroGitHub extends Error {}

function converterRelease(r: z.infer<typeof releaseApiSchema>): ReleaseGh {
  return {
    tag: r.tag_name,
    nome: r.name?.trim() || r.tag_name,
    preRelease: r.prerelease,
    publicadoEm: r.published_at ?? r.created_at,
    notas: r.body ?? '',
    url: r.html_url,
    assets: r.assets.map((a) => ({
      nome: a.name,
      tamanho: a.size,
      url: a.browser_download_url,
      digest: a.digest ?? null
    }))
  }
}

function horario(epochSeg: number): string {
  return new Date(epochSeg * 1000).toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit'
  })
}

/** Cliente da API de releases do GitHub com cache em disco e ETag. */
export class ClienteGitHub {
  private readonly fetch: typeof fetch
  private readonly agora: () => number
  private readonly emAndamento = new Map<string, Promise<ResultadoReleases>>()

  private token: string | undefined

  constructor(private readonly opcoes: OpcoesCliente) {
    this.fetch = opcoes.fetch ?? globalThis.fetch
    this.agora = opcoes.agora ?? Date.now
    this.token = opcoes.token
  }

  /** Troca o token usado nas consultas (undefined: sem token). */
  definirToken(token: string | undefined): void {
    this.token = token || undefined
  }

  /**
   * Confere um token na API (`/rate_limit`, que não gasta consulta) e devolve o limite por hora.
   * Recusa token inválido ou revogado.
   */
  async verificarToken(token: string): Promise<{ limite: number; restante: number }> {
    let resp: Response
    try {
      resp = await this.fetch(`${API}/rate_limit`, {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'LauncherVI',
          Authorization: `Bearer ${token}`
        }
      })
    } catch (e) {
      throw new ErroGitHub(`Sem conexão com o GitHub (${(e as Error).message}).`)
    }
    if (resp.status === 401)
      throw new ErroGitHub('O GitHub recusou o token (inválido ou revogado).')
    if (!resp.ok) throw new ErroGitHub(`O GitHub respondeu HTTP ${resp.status}.`)
    const corpo = z
      .object({ rate: z.object({ limit: z.number(), remaining: z.number() }) })
      .safeParse(await resp.json())
    if (!corpo.success) throw new ErroGitHub('Resposta inesperada da API do GitHub.')
    return { limite: corpo.data.rate.limit, restante: corpo.data.rate.remaining }
  }

  /** Releases do repo (mais novas primeiro). Usa o cache se a rede falhar. */
  listarReleases(repo: string, { forcar = false } = {}): Promise<ResultadoReleases> {
    const chave = repo.toLowerCase()
    const pendente = this.emAndamento.get(chave)
    if (pendente) return pendente
    const p = this.buscar(repo, forcar).finally(() => this.emAndamento.delete(chave))
    this.emAndamento.set(chave, p)
    return p
  }

  /** SHA-256 de um asset lido do arquivo de hashes publicado na release (guardado em cache). */
  async hashesDoArquivo(repo: string, url: string): Promise<Map<string, string>> {
    const cache = await this.lerCache(repo)
    const salvo = cache?.hashes[url]
    if (salvo) return new Map(Object.entries(salvo))

    const resp = await this.fetch(url, { headers: { 'User-Agent': 'LauncherVI' } })
    if (!resp.ok) throw new ErroGitHub(`Falha ao baixar o arquivo de hashes (HTTP ${resp.status}).`)
    const texto = await resp.text()
    if (texto.length > LIMITE_ARQUIVO_HASH) throw new ErroGitHub('Arquivo de hashes grande demais.')
    const hashes = lerArquivoHashes(texto)
    if (cache) {
      cache.hashes[url] = Object.fromEntries(hashes)
      await this.salvarCache(repo, cache)
    }
    return hashes
  }

  private async buscar(repo: string, forcar: boolean): Promise<ResultadoReleases> {
    const cache = await this.lerCache(repo)
    if (cache && !forcar && this.agora() - Date.parse(cache.buscadoEm) < VALIDADE_CACHE_MS) {
      return { releases: cache.releases, origem: 'cache', buscadoEm: cache.buscadoEm }
    }

    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'LauncherVI'
    }
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`
    if (cache?.etag) headers['If-None-Match'] = cache.etag

    let resp: Response
    try {
      resp = await this.fetch(`${API}/repos/${repo}/releases?per_page=100`, { headers })
    } catch (e) {
      return this.usarCacheOuFalhar(cache, `Sem conexão com o GitHub (${(e as Error).message}).`)
    }

    const buscadoEm = new Date(this.agora()).toISOString()

    if (resp.status === 304 && cache) {
      cache.buscadoEm = buscadoEm
      await this.salvarCache(repo, cache)
      return { releases: cache.releases, origem: 'rede', buscadoEm }
    }

    if (!resp.ok) {
      const restante = resp.headers.get('x-ratelimit-remaining')
      const reset = Number(resp.headers.get('x-ratelimit-reset'))
      let motivo = `O GitHub respondeu HTTP ${resp.status}.`
      if ((resp.status === 403 || resp.status === 429) && restante === '0') {
        motivo = `Limite de consultas ao GitHub atingido${reset ? `; libera às ${horario(reset)}` : ''}.`
      } else if (resp.status === 404) {
        motivo = `Repositório ${repo} não encontrado no GitHub.`
      }
      return this.usarCacheOuFalhar(cache, motivo)
    }

    const corpo = z.array(releaseApiSchema).safeParse(await resp.json())
    if (!corpo.success)
      return this.usarCacheOuFalhar(cache, 'Resposta inesperada da API do GitHub.')

    const releases = corpo.data.filter((r) => !r.draft).map(converterRelease)
    const novo: ArquivoCache = {
      versao: 1,
      repo,
      etag: resp.headers.get('etag'),
      buscadoEm,
      releases,
      hashes: cache?.hashes ?? {}
    }
    await this.salvarCache(repo, novo)
    return { releases, origem: 'rede', buscadoEm }
  }

  private usarCacheOuFalhar(cache: ArquivoCache | null, motivo: string): ResultadoReleases {
    if (!cache) throw new ErroGitHub(motivo)
    return {
      releases: cache.releases,
      origem: 'cache-offline',
      buscadoEm: cache.buscadoEm,
      aviso: `${motivo} Mostrando dados salvos.`
    }
  }

  private arquivo(repo: string): string {
    return join(this.opcoes.pastaCache, `${repo.toLowerCase().replace('/', '__')}.json`)
  }

  private async lerCache(repo: string): Promise<ArquivoCache | null> {
    try {
      const dados = arquivoCacheSchema.safeParse(
        JSON.parse(await readFile(this.arquivo(repo), 'utf8'))
      )
      return dados.success ? dados.data : null
    } catch {
      return null
    }
  }

  private async salvarCache(repo: string, cache: ArquivoCache): Promise<void> {
    await mkdir(this.opcoes.pastaCache, { recursive: true })
    const destino = this.arquivo(repo)
    const temp = `${destino}.${randomUUID()}.tmp`
    await writeFile(temp, JSON.stringify(cache))
    await rename(temp, destino)
  }
}
