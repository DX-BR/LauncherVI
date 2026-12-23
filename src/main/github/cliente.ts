import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { z } from 'zod'
import type { Espelho, FonteProjeto } from '@shared/catalog'
import type { OrigemDados, ReleaseGh } from '@shared/releases'
import { servidorEspelho, type BuscaHashes, type ClienteEspelho } from './espelho'
import { lerArquivoHashes } from './hashes'
import { releasesPelasPaginas, tamanhoPeloServidor } from './paginas'

const API = 'https://api.github.com'
/**
 * Dentro deste prazo o cache é usado sem consultar a API (limite de 60 consultas/h por IP sem token, e
 * o app consulta todos os projetos ao abrir). O botão "Verificar" (`forcar`) ignora o prazo.
 */
export const VALIDADE_CACHE_MS = 30 * 60 * 1000
/** Bloqueio sem `x-ratelimit-reset`: quanto esperar antes de tentar a API de novo. */
const BLOQUEIO_PADRAO_MS = 10 * 60 * 1000
/** Bloqueio mais longo aceito (a cota do GitHub volta em até 1 hora). */
const BLOQUEIO_MAXIMO_MS = 60 * 60 * 1000
export const LIMITE_ARQUIVO_HASH = 64 * 1024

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

const arquivoLimiteSchema = z.object({ ate: z.string() })

const motivoLimite = (ate: number): string =>
  `Limite de consultas ao GitHub atingido; libera às ${horario(ate)}.`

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
  /** Servidor do espelho quando as releases vieram dele. */
  espelho?: string
}

export interface OpcoesCliente {
  pastaCache: string
  /** Cliente do espelho, consultado quando o GitHub falha e o projeto tem `espelho`. */
  espelho?: ClienteEspelho
  fetch?: typeof fetch
  token?: string
  /**
   * Endereço do `releases.php` do servidor do launcher: a mesma lista da API, consultada pelo
   * servidor com token e guardada para todos. Usado quando a API falha, antes do espelho.
   */
  intermediario?: string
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

/**
 * Releases do espelho com o que só o GitHub tem: o SHA-256 (`digest`) de cada asset de mesma tag,
 * nome e tamanho, e a data de publicação (o espelho pode ter importado com outra data). Asset sem
 * par no GitHub fica sem hash.
 */
export function completarComGitHub(espelho: ReleaseGh[], github: ReleaseGh[]): ReleaseGh[] {
  const porTag = new Map(github.map((r) => [r.tag, r]))
  return espelho.map((r) => {
    const gh = porTag.get(r.tag)
    return {
      ...r,
      ...(gh && { publicadoEm: gh.publicadoEm }),
      assets: r.assets.map((a) => ({
        ...a,
        digest: gh?.assets.find((x) => x.nome === a.nome && x.tamanho === a.tamanho)?.digest ?? null
      }))
    }
  })
}

function horario(epochMs: number): string {
  return new Date(epochMs).toLocaleTimeString('pt-BR', {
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
  /** Até quando a API está no limite (epoch ms); `undefined` = ainda não lido do disco. */
  private bloqueadoAte: number | null | undefined

  constructor(private readonly opcoes: OpcoesCliente) {
    this.fetch = opcoes.fetch ?? globalThis.fetch
    this.agora = opcoes.agora ?? Date.now
    this.token = opcoes.token
  }

  /**
   * Releases do repo. Se o GitHub falhar (sem conexão, erro do servidor ou limite de consultas) e
   * houver `espelho`, usa a lista do espelho com os hashes e datas do cache do GitHub; senão, o
   * cache do GitHub.
   */
  listarReleases(
    repo: string,
    { forcar = false, espelho }: { forcar?: boolean; espelho?: Espelho } = {}
  ): Promise<ResultadoReleases> {
    const chave = repo.toLowerCase()
    const pendente = this.emAndamento.get(chave)
    if (pendente) return pendente
    const p = this.buscar(repo, forcar, espelho).finally(() => this.emAndamento.delete(chave))
    this.emAndamento.set(chave, p)
    return p
  }

  /**
   * Releases de um projeto que só existe num servidor Gitea (`fonte`): consulta direta, sem passar
   * pelo GitHub, com o cache em disco do cliente do espelho. Servidor fora do ar: o cache, se houver.
   * Com `hashes`, as releases pedidas vêm com o SHA-256 publicado pelo autor.
   */
  async listarReleasesDaFonte(
    repo: string,
    fonte: FonteProjeto,
    { forcar = false, hashes }: { forcar?: boolean; hashes?: BuscaHashes } = {}
  ): Promise<ResultadoReleases> {
    if (!this.opcoes.espelho) throw new ErroGitHub('Sem cliente para o servidor Gitea.')
    const servidor = servidorEspelho({ ...fonte, repo })
    try {
      const r = await this.opcoes.espelho.listarReleases(
        { ...fonte, repo },
        { forcar, ...(hashes && { hashes }) }
      )
      return {
        releases: r.releases,
        origem: r.origem,
        buscadoEm: r.buscadoEm,
        ...(r.aviso && { aviso: `${r.aviso} Mostrando dados salvos de ${servidor}.` })
      }
    } catch (e) {
      throw new ErroGitHub(`Não deu para consultar ${servidor}: ${(e as Error).message}`)
    }
  }

  /** SHA-256 de um asset lido do arquivo de hashes publicado na release (guardado em cache). */
  async hashesDoArquivo(repo: string, url: string): Promise<Map<string, string>> {
    const cache = await this.lerCache(repo)
    const salvo = cache?.hashes[url]
    if (salvo) return new Map(Object.entries(salvo))

    const resp = await this.fetch(url, {
      headers: { 'User-Agent': 'LauncherVI' },
      signal: AbortSignal.timeout(20_000)
    })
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

  private async buscar(
    repo: string,
    forcar: boolean,
    espelho: Espelho | undefined
  ): Promise<ResultadoReleases> {
    const cache = await this.lerCache(repo)
    if (cache && !forcar && this.agora() - Date.parse(cache.buscadoEm) < VALIDADE_CACHE_MS) {
      return { releases: cache.releases, origem: 'cache', buscadoEm: cache.buscadoEm }
    }

    // Cota esgotada: nem pergunta à API até ela voltar (cada tentativa só atrasaria a tela).
    const bloqueio = await this.lerBloqueio()
    if (bloqueio !== null && this.agora() < bloqueio) {
      return this.tentarEspelho(repo, cache, motivoLimite(bloqueio), espelho, forcar)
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
      const motivo = `Sem conexão com o GitHub (${(e as Error).message}).`
      // Sem conexão com a API, as páginas do github.com também não respondem.
      return this.tentarEspelho(repo, cache, motivo, espelho, forcar, false)
    }

    const buscadoEm = new Date(this.agora()).toISOString()

    if (resp.status === 304 && cache) {
      cache.buscadoEm = buscadoEm
      await this.salvarCache(repo, cache)
      return { releases: cache.releases, origem: 'rede', buscadoEm }
    }

    if (!resp.ok) {
      const restante = resp.headers.get('x-ratelimit-remaining')
      let motivo = `O GitHub respondeu HTTP ${resp.status}.`
      const limite = resp.status === 429 || (resp.status === 403 && restante === '0')
      if (limite) {
        const reset = Number(resp.headers.get('x-ratelimit-reset')) * 1000
        motivo = motivoLimite(await this.anotarBloqueio(reset))
      } else if (resp.status === 404) {
        motivo = `Repositório ${repo} não encontrado no GitHub.`
      } else if (resp.status === 451) {
        motivo = `O GitHub bloqueou o repositório ${repo} por motivo legal (DMCA).`
      }
      // Repo que sumiu ou foi bloqueado: só o espelho do projeto ainda pode ter as versões (o
      // intermediário e as páginas consultam o mesmo GitHub).
      if (espelho && (resp.status === 404 || resp.status === 451))
        return this.tentarEspelho(repo, cache, motivo, espelho, forcar, false, false)
      if (limite || resp.status >= 500)
        return this.tentarEspelho(repo, cache, motivo, espelho, forcar)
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

  /**
   * O GitHub falhou: tenta o intermediário do servidor do launcher, depois o espelho; se os dois
   * falharem, o cache do GitHub ou as páginas do github.com.
   */
  private async tentarEspelho(
    repo: string,
    cache: ArquivoCache | null,
    motivo: string,
    espelho: Espelho | undefined,
    forcar: boolean,
    paginas = true,
    intermediario = true
  ): Promise<ResultadoReleases> {
    const doIntermediario = intermediario ? await this.tentarIntermediario(repo, cache) : null
    if (doIntermediario) return doIntermediario
    if (!espelho || !this.opcoes.espelho)
      return this.usarCacheOuPaginas(repo, cache, motivo, paginas)
    const servidor = servidorEspelho(espelho)
    let falhaEspelho: string
    try {
      const r = await this.opcoes.espelho.listarReleases(espelho, { forcar })
      // Espelho fora do ar com cache antigo: o cache do GitHub, se houver, vale mais.
      if (r.origem !== 'cache-offline' || !cache) {
        return {
          releases: completarComGitHub(r.releases, cache?.releases ?? []),
          origem: r.origem,
          buscadoEm: r.buscadoEm,
          espelho: servidor,
          aviso:
            r.origem === 'cache-offline'
              ? `${motivo} ${r.aviso ?? ''} Mostrando dados salvos do espelho ${servidor}.`
              : `${motivo} Lista de versões do espelho ${servidor}.`
        }
      }
      falhaEspelho = r.aviso ?? `O espelho ${servidor} não respondeu.`
    } catch (e) {
      falhaEspelho = (e as Error).message
    }
    return this.usarCacheOuPaginas(repo, cache, `${motivo} ${falhaEspelho}`, paginas)
  }

  /**
   * A lista pelo `releases.php` do servidor do launcher (mesmo formato da API). Vai para o cache
   * (sem ETag) como se viesse da API. `null` = sem intermediário, sem resposta dele ou resposta
   * mais velha que o cache.
   */
  private async tentarIntermediario(
    repo: string,
    cache: ArquivoCache | null
  ): Promise<ResultadoReleases | null> {
    const base = this.opcoes.intermediario
    if (!base) return null
    try {
      const resp = await this.fetch(`${base}?repo=${encodeURIComponent(repo)}`, {
        headers: { 'User-Agent': 'LauncherVI' },
        signal: AbortSignal.timeout(20_000)
      })
      // Sem o cabeçalho, a resposta não veio do releases.php (ex.: página de erro da hospedagem).
      if (!resp.ok || resp.headers.get('x-launchervi-releases') !== '1') return null
      const corpo = z.array(releaseApiSchema).safeParse(await resp.json())
      if (!corpo.success) return null
      const doServidor = Date.parse(resp.headers.get('x-buscado-em') ?? '')
      const buscadoEm = new Date(
        Number.isFinite(doServidor) ? doServidor : this.agora()
      ).toISOString()
      if (cache && Date.parse(cache.buscadoEm) > Date.parse(buscadoEm)) return null
      const releases = corpo.data.filter((r) => !r.draft).map(converterRelease)
      await this.salvarCache(repo, {
        versao: 1,
        repo,
        etag: null,
        buscadoEm,
        releases,
        hashes: cache?.hashes ?? {}
      })
      return { releases, origem: 'rede', buscadoEm }
    } catch {
      return null
    }
  }

  /**
   * Sem API e sem espelho: o cache; sem cache, a lista montada pelas páginas do github.com (não
   * gastam a cota). Essa lista não vai para o cache: a da API, quando vier, é mais completa.
   */
  private async usarCacheOuPaginas(
    repo: string,
    cache: ArquivoCache | null,
    motivo: string,
    paginas: boolean
  ): Promise<ResultadoReleases> {
    if (cache || !paginas) return this.usarCacheOuFalhar(cache, motivo)
    let releases: ReleaseGh[]
    try {
      releases = await releasesPelasPaginas(this.fetch, repo)
    } catch {
      throw new ErroGitHub(motivo)
    }
    if (releases.length === 0) throw new ErroGitHub(motivo)
    return {
      releases,
      origem: 'rede',
      buscadoEm: new Date(this.agora()).toISOString(),
      aviso: `${motivo} Mostrando as versões mais recentes pela página do GitHub (sem as notas).`
    }
  }

  /** Tamanho exato de um asset que veio das páginas do github.com (lá ele não aparece). */
  tamanhoDoAsset(url: string): Promise<number> {
    return tamanhoPeloServidor(this.fetch, url)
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

  /** Hora em que a cota da API volta (epoch ms), ou `null` se não está bloqueada. */
  private async lerBloqueio(): Promise<number | null> {
    if (this.bloqueadoAte === undefined) {
      try {
        const dados = arquivoLimiteSchema.safeParse(
          JSON.parse(await readFile(this.arquivoLimite(), 'utf8'))
        )
        const ate = dados.success ? Date.parse(dados.data.ate) : NaN
        this.bloqueadoAte = Number.isFinite(ate) ? ate : null
      } catch {
        this.bloqueadoAte = null
      }
    }
    return this.bloqueadoAte
  }

  /** Guarda até quando não consultar a API (vale entre aberturas do app). Devolve essa hora. */
  private async anotarBloqueio(resetMs: number): Promise<number> {
    const agora = this.agora()
    const alvo = resetMs > agora ? resetMs : agora + BLOQUEIO_PADRAO_MS
    const ate = Math.min(alvo, agora + BLOQUEIO_MAXIMO_MS)
    this.bloqueadoAte = ate
    try {
      await mkdir(this.opcoes.pastaCache, { recursive: true })
      await writeFile(this.arquivoLimite(), JSON.stringify({ ate: new Date(ate).toISOString() }))
    } catch {
      // Sem disco: o bloqueio vale só até fechar o app.
    }
    return ate
  }

  private arquivoLimite(): string {
    return join(this.opcoes.pastaCache, 'limite.json')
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
