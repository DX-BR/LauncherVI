import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ClienteGitHub, ErroGitHub, VALIDADE_CACHE_MS } from './cliente'

const REPO = 'skuza-oss/vodka'

const releaseApi = {
  tag_name: 'v0.4.13',
  name: 'v0.4.13 — Ultrawide',
  draft: false,
  prerelease: false,
  published_at: '2026-12-09T19:17:35Z',
  created_at: '2026-12-09T19:00:00Z',
  body: 'Notas',
  html_url: 'https://github.com/skuza-oss/vodka/releases/tag/v0.4.13',
  extra_que_a_api_manda: 123,
  assets: [
    {
      name: 'vodka-win64.zip',
      size: 16677361,
      browser_download_url:
        'https://github.com/skuza-oss/vodka/releases/download/v0.4.13/vodka-win64.zip',
      digest: `sha256:${'f'.repeat(64)}`
    }
  ]
}
const rascunho = { ...releaseApi, tag_name: 'v9', draft: true }

function resposta(status: number, corpo: unknown, headers: Record<string, string> = {}): Response {
  return new Response(status === 304 ? null : JSON.stringify(corpo), { status, headers })
}

describe('ClienteGitHub', () => {
  let pasta: string
  let agora: number
  const fetchFalso = vi.fn<typeof fetch>()
  const novoCliente = () =>
    new ClienteGitHub({ pastaCache: pasta, fetch: fetchFalso, agora: () => agora })

  beforeEach(async () => {
    pasta = await mkdtemp(join(tmpdir(), 'launchervi-teste-'))
    agora = Date.parse('2026-12-09T20:00:00Z')
    fetchFalso.mockReset()
  })
  afterEach(() => rm(pasta, { recursive: true, force: true }))

  it('busca na API, descarta rascunhos e salva o cache com o ETag', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi, rascunho], { etag: '"abc"' }))
    const r = await novoCliente().listarReleases(REPO)

    expect(r.origem).toBe('rede')
    expect(r.releases).toHaveLength(1)
    expect(r.releases[0]).toMatchObject({
      tag: 'v0.4.13',
      nome: 'v0.4.13 — Ultrawide',
      assets: [{ nome: 'vodka-win64.zip', tamanho: 16677361, digest: `sha256:${'f'.repeat(64)}` }]
    })
    const [url, init] = fetchFalso.mock.calls[0]!
    expect(url).toBe('https://api.github.com/repos/skuza-oss/vodka/releases?per_page=100')
    expect((init?.headers as Record<string, string>)['User-Agent']).toBe('LauncherVI')
    expect(await readdir(pasta)).toEqual(['skuza-oss__vodka.json'])
  })

  it('dentro da validade usa o cache sem ir à rede', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi], { etag: '"abc"' }))
    await novoCliente().listarReleases(REPO)
    agora += VALIDADE_CACHE_MS - 1000

    const r = await novoCliente().listarReleases(REPO)
    expect(r.origem).toBe('cache')
    expect(fetchFalso).toHaveBeenCalledTimes(1)
  })

  it('depois da validade manda If-None-Match e aceita 304', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi], { etag: '"abc"' }))
    await novoCliente().listarReleases(REPO)
    agora += VALIDADE_CACHE_MS + 1000
    fetchFalso.mockResolvedValueOnce(resposta(304, null))

    const r = await novoCliente().listarReleases(REPO)
    const init = fetchFalso.mock.calls[1]![1]
    expect((init?.headers as Record<string, string>)['If-None-Match']).toBe('"abc"')
    expect(r.origem).toBe('rede')
    expect(r.releases[0]?.tag).toBe('v0.4.13')
    expect(r.buscadoEm).toBe(new Date(agora).toISOString())
  })

  it('"forcar" ignora a validade do cache', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi], { etag: '"abc"' }))
    await novoCliente().listarReleases(REPO)
    fetchFalso.mockResolvedValueOnce(resposta(304, null))
    await novoCliente().listarReleases(REPO, { forcar: true })
    expect(fetchFalso).toHaveBeenCalledTimes(2)
  })

  it('sem rede, usa o cache e avisa', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi]))
    await novoCliente().listarReleases(REPO)
    fetchFalso.mockRejectedValueOnce(new TypeError('fetch failed'))

    const r = await novoCliente().listarReleases(REPO, { forcar: true })
    expect(r.origem).toBe('cache-offline')
    expect(r.releases).toHaveLength(1)
    expect(r.aviso).toMatch(/Sem conexão com o GitHub.*Mostrando dados salvos/)
  })

  it('sem rede e sem cache, dá erro claro', async () => {
    fetchFalso.mockRejectedValueOnce(new TypeError('fetch failed'))
    await expect(novoCliente().listarReleases(REPO)).rejects.toThrow(ErroGitHub)
  })

  it('explica o limite de consultas do GitHub', async () => {
    const reset = String(Math.floor(agora / 1000) + 1800)
    fetchFalso.mockResolvedValueOnce(
      resposta(
        403,
        { message: 'rate limit' },
        { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset }
      )
    )
    await expect(novoCliente().listarReleases(REPO)).rejects.toThrow(
      /Limite de consultas.*libera às/
    )
  })

  it('resposta em formato inesperado não estraga o cache', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi]))
    await novoCliente().listarReleases(REPO)
    fetchFalso.mockResolvedValueOnce(resposta(200, { message: 'não é uma lista' }))

    const r = await novoCliente().listarReleases(REPO, { forcar: true })
    expect(r.origem).toBe('cache-offline')
    expect(r.releases[0]?.tag).toBe('v0.4.13')
  })

  it('chamadas simultâneas ao mesmo repo fazem uma consulta só', async () => {
    fetchFalso.mockResolvedValue(resposta(200, [releaseApi]))
    const c = novoCliente()
    await Promise.all([c.listarReleases(REPO), c.listarReleases('SKUZA-OSS/vodka')])
    expect(fetchFalso).toHaveBeenCalledTimes(1)
  })

  it('baixa o arquivo de hashes uma vez e depois usa o cache', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi]))
    const c = novoCliente()
    await c.listarReleases(REPO)
    const url = 'https://github.com/skuza-oss/vodka/releases/download/v0.4.13/SHA256SUMS.txt'
    fetchFalso.mockResolvedValueOnce(new Response(`${'f'.repeat(64)}  vodka-win64.zip\n`))

    expect((await c.hashesDoArquivo(REPO, url)).get('vodka-win64.zip')).toBe('f'.repeat(64))
    expect((await novoCliente().hashesDoArquivo(REPO, url)).get('vodka-win64.zip')).toBe(
      'f'.repeat(64)
    )
    expect(fetchFalso).toHaveBeenCalledTimes(2)
  })
})
