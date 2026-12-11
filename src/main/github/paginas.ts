import type { AssetGh, ReleaseGh } from '@shared/releases'

/**
 * Último recurso quando a API do GitHub não responde (limite de consultas) e não há cache: a lista
 * de releases montada pelas páginas do github.com, que não gastam a cota da API.
 *
 * - `github.com/<repo>/releases` traz as 10 releases mais novas: tag, nome, data e "Pre-release".
 * - `github.com/<repo>/releases/expanded_assets/<tag>` traz os arquivos de cada uma com o SHA-256.
 *
 * Faltam as notas (a página só tem o HTML já renderizado) e o tamanho exato dos arquivos (a página
 * mostra "16.4 MB"): fica 0 e quem for baixar pergunta ao servidor (`tamanhoDoAsset`). Depende do
 * HTML do GitHub, que pode mudar: sem nada reconhecível, devolve lista vazia e quem chama desiste.
 */

const SITE = 'https://github.com'
const TEMPO_LIMITE_MS = 20_000
const PAGINAS_EM_PARALELO = 5

/** Release como a página da lista mostra, ainda sem os arquivos. */
export type ReleaseDaPagina = Omit<ReleaseGh, 'assets'>

const ENTIDADES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' '
}

export function decodificarHtml(texto: string): string {
  return texto.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (inteira, e: string) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(n) ? String.fromCodePoint(n) : inteira
    }
    return ENTIDADES[e.toLowerCase()] ?? inteira
  })
}

const escapar = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function decodificarCaminho(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** As releases da página `github.com/<repo>/releases`, na ordem da página (mais novas primeiro). */
export function lerPaginaReleases(html: string, repo: string): ReleaseDaPagina[] {
  const linkTag = new RegExp(`href="/${escapar(repo)}/releases/tag/([^"]+)"`, 'i')
  const releases: ReleaseDaPagina[] = []
  const secoes = html.split(/<section\b[^>]*\bid="release-/i).slice(1)
  for (const bruta of secoes) {
    const secao = bruta.split(/<\/section>/i)[0]!
    const tagCodificada = linkTag.exec(secao)?.[1]
    const data = /datetime="([^"]+)"/i.exec(secao)?.[1]
    if (!tagCodificada || !data || Number.isNaN(Date.parse(data))) continue
    const tag = decodificarCaminho(decodificarHtml(tagCodificada))
    const titulo = /<h2 class="sr-only"[^>]*>([\s\S]*?)<\/h2>/i.exec(secao)?.[1]
    releases.push({
      tag,
      nome: (titulo && decodificarHtml(titulo.replace(/<[^>]+>/g, '')).trim()) || tag,
      preRelease: />\s*Pre-release\s*</i.test(secao),
      publicadoEm: new Date(data).toISOString(),
      notas: '',
      url: `${SITE}/${repo}/releases/tag/${encodeURIComponent(tag)}`
    })
  }
  return releases
}

/** Os arquivos da página `expanded_assets/<tag>`, com o SHA-256 que ela mostra (tamanho 0). */
export function lerArquivosDaRelease(html: string, repo: string): AssetGh[] {
  const links = [
    ...html.matchAll(new RegExp(`href="(/${escapar(repo)}/releases/download/[^"]+)"`, 'gi'))
  ]
  const assets: AssetGh[] = []
  links.forEach((m, i) => {
    const caminho = decodificarHtml(m[1]!)
    const nome = decodificarCaminho(caminho.slice(caminho.lastIndexOf('/') + 1))
    if (!nome || assets.some((a) => a.nome === nome)) return
    // O SHA-256 de cada arquivo aparece entre o link dele e o do próximo.
    const fim = i + 1 < links.length ? links[i + 1]!.index : html.length
    const sha = /sha256:([0-9a-f]{64})/i.exec(html.slice(m.index, fim))?.[1]
    assets.push({
      nome,
      tamanho: 0,
      url: SITE + caminho,
      digest: sha ? `sha256:${sha.toLowerCase()}` : null
    })
  })
  return assets
}

async function pagina(buscar: typeof fetch, url: string): Promise<string> {
  const resp = await buscar(url, {
    headers: { 'User-Agent': 'LauncherVI', Accept: 'text/html' },
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS)
  })
  if (!resp.ok) throw new Error(`HTTP ${resp.status} em ${url}`)
  return resp.text()
}

/**
 * As releases mais novas do repo pelas páginas do github.com, com arquivos e SHA-256. Release cuja
 * página de arquivos falhar fica de fora. Lista vazia = a página não tinha nada reconhecível.
 */
export async function releasesPelasPaginas(
  buscar: typeof fetch,
  repo: string
): Promise<ReleaseGh[]> {
  const lista = lerPaginaReleases(await pagina(buscar, `${SITE}/${repo}/releases`), repo)
  const resultado: (ReleaseGh | null)[] = new Array(lista.length).fill(null)
  for (let i = 0; i < lista.length; i += PAGINAS_EM_PARALELO) {
    await Promise.all(
      lista.slice(i, i + PAGINAS_EM_PARALELO).map(async (r, j) => {
        try {
          const html = await pagina(
            buscar,
            `${SITE}/${repo}/releases/expanded_assets/${encodeURIComponent(r.tag)}`
          )
          resultado[i + j] = { ...r, assets: lerArquivosDaRelease(html, repo) }
        } catch {
          // sem os arquivos dessa release: ela fica de fora
        }
      })
    )
  }
  return resultado.filter((r): r is ReleaseGh => r !== null)
}

/** Tamanho exato de um arquivo de release (HEAD seguindo o redirecionamento do GitHub). */
export async function tamanhoPeloServidor(buscar: typeof fetch, url: string): Promise<number> {
  const resp = await buscar(url, {
    method: 'HEAD',
    headers: { 'User-Agent': 'LauncherVI' },
    signal: AbortSignal.timeout(TEMPO_LIMITE_MS)
  })
  const tamanho = Number(resp.headers.get('content-length'))
  if (!resp.ok || !Number.isSafeInteger(tamanho) || tamanho <= 0) {
    throw new Error(`Não deu para saber o tamanho de ${url} (HTTP ${resp.status}).`)
  }
  return tamanho
}
