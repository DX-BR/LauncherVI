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

  it('no limite, não consulta a API até a cota voltar, nem depois de reabrir o app', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi], { etag: '"abc"' }))
    await novoCliente().listarReleases(REPO)
    agora += VALIDADE_CACHE_MS + 1
    const reset = String(Math.floor(agora / 1000) + 1800)
    fetchFalso.mockResolvedValueOnce(
      resposta(
        403,
        { message: 'rate limit' },
        { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset }
      )
    )
    const r = await novoCliente().listarReleases(REPO)
    expect(r.origem).toBe('cache-offline')
    expect(r.aviso).toMatch(/Limite de consultas.*libera às/)
    expect(fetchFalso).toHaveBeenCalledTimes(2)

    // Outro cliente (app reaberto), mesmo com "forcar": usa o cache sem ir à rede.
    agora += 60_000
    const bloqueado = await novoCliente().listarReleases(REPO, { forcar: true })
    expect(bloqueado.origem).toBe('cache-offline')
    expect(bloqueado.aviso).toMatch(/libera às/)
    expect(fetchFalso).toHaveBeenCalledTimes(2)

    // Cota de volta: consulta de novo.
    agora = Number(reset) * 1000 + 1
    fetchFalso.mockResolvedValueOnce(resposta(304, null))
    expect((await novoCliente().listarReleases(REPO, { forcar: true })).origem).toBe('rede')
    expect(fetchFalso).toHaveBeenCalledTimes(3)
  })

  it('bloqueio sem x-ratelimit-reset dura 10 minutos e nunca passa de 1 hora', async () => {
    // Sem cache, cada bloqueio também tenta as páginas do github.com (aqui sem resposta).
    const consultasApi = () =>
      fetchFalso.mock.calls.filter(([u]) => String(u).startsWith('https://api.github.com/')).length
    fetchFalso.mockResolvedValueOnce(resposta(429, { message: 'slow down' }))
    await expect(novoCliente().listarReleases(REPO)).rejects.toThrow(/Limite de consultas/)
    agora += 9 * 60_000
    await expect(novoCliente().listarReleases(REPO)).rejects.toThrow(/Limite de consultas/)
    expect(consultasApi()).toBe(1)
    agora += 2 * 60_000
    const reset = String(Math.floor(agora / 1000) + 5 * 3600)
    fetchFalso.mockResolvedValueOnce(
      resposta(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset })
    )
    await expect(novoCliente().listarReleases(REPO)).rejects.toThrow(/Limite/)
    agora += 60 * 60_000 + 1
    fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi]))
    expect((await novoCliente().listarReleases(REPO)).origem).toBe('rede')
    expect(consultasApi()).toBe(3)
  })

  it('no limite e sem cache, monta a lista pelas páginas do github.com sem salvar', async () => {
    const reset = String(Math.floor(agora / 1000) + 1800)
    fetchFalso.mockImplementation((entrada) => {
      const url = String(entrada)
      if (url.startsWith('https://api.github.com/'))
        return Promise.resolve(
          resposta(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': reset })
        )
      if (url.endsWith('/releases'))
        return Promise.resolve(
          new Response(
            `<section id="release-v1"><h2 class="sr-only">Versão 1</h2>
             <a href="/${REPO}/releases/tag/v1">v1</a><relative-time datetime="2026-12-01T00:00:00Z">
             </section>`
          )
        )
      return Promise.resolve(
        new Response(
          `<a href="/${REPO}/releases/download/v1/vodka-win64.zip">x</a> sha256:${'c'.repeat(64)}`
        )
      )
    })
    const r = await novoCliente().listarReleases(REPO)
    expect(r.origem).toBe('rede')
    expect(r.aviso).toMatch(/Limite de consultas.*página do GitHub/)
    expect(r.releases).toEqual([
      expect.objectContaining({
        tag: 'v1',
        nome: 'Versão 1',
        assets: [expect.objectContaining({ nome: 'vodka-win64.zip', tamanho: 0 })]
      })
    ])
    expect((await readdir(pasta)).filter((n) => n !== 'limite.json')).toEqual([])
  })

  it('no limite, sem cache e sem as páginas, dá o erro do limite', async () => {
    fetchFalso.mockResolvedValueOnce(resposta(429, {}))
    fetchFalso.mockRejectedValueOnce(new TypeError('fetch failed'))
    await expect(novoCliente().listarReleases(REPO)).rejects.toThrow(/Limite de consultas/)
  })

  describe('intermediário (releases.php)', () => {
    const INTER = 'https://servidor.exemplo/LauncherVI/releases.php'
    const comIntermediario = () =>
      new ClienteGitHub({
        pastaCache: pasta,
        fetch: fetchFalso,
        agora: () => agora,
        intermediario: INTER
      })
    const limite = () =>
      resposta(403, {}, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '0' })
    const doServidor = (buscadoEm: string, extra: Record<string, string> = {}) =>
      resposta(200, [releaseApi, rascunho], {
        'x-launchervi-releases': '1',
        'x-buscado-em': buscadoEm,
        ...extra
      })

    it('no limite, usa o intermediário e guarda no cache', async () => {
      fetchFalso.mockResolvedValueOnce(limite())
      fetchFalso.mockResolvedValueOnce(doServidor('2026-12-09T19:59:00Z'))
      const r = await comIntermediario().listarReleases(REPO)
      expect(r).toMatchObject({ origem: 'rede', buscadoEm: '2026-12-09T19:59:00.000Z' })
      expect(r.aviso).toBeUndefined()
      expect(r.releases.map((x) => x.tag)).toEqual(['v0.4.13'])
      expect(String(fetchFalso.mock.calls[1]![0])).toBe(`${INTER}?repo=skuza-oss%2Fvodka`)

      // Guardado: dentro da validade nem consulta.
      expect((await comIntermediario().listarReleases(REPO)).origem).toBe('cache')
      expect(fetchFalso).toHaveBeenCalledTimes(2)
    })

    it('durante o bloqueio vai direto ao intermediário', async () => {
      fetchFalso.mockResolvedValueOnce(limite())
      fetchFalso.mockResolvedValueOnce(doServidor('2026-12-09T19:59:00Z'))
      await comIntermediario().listarReleases(REPO)
      fetchFalso.mockResolvedValueOnce(doServidor('2026-12-09T20:01:00Z'))
      const r = await comIntermediario().listarReleases(REPO, { forcar: true })
      expect(r.origem).toBe('rede')
      expect(fetchFalso.mock.calls.map(([u]) => String(u).split('?')[0])).toEqual([
        'https://api.github.com/repos/skuza-oss/vodka/releases',
        INTER,
        INTER
      ])
    })

    it('resposta sem o cabeçalho do releases.php é ignorada', async () => {
      fetchFalso.mockResolvedValueOnce(resposta(503, {}))
      fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi]))
      fetchFalso.mockResolvedValue(new Response('fora', { status: 500 }))
      await expect(comIntermediario().listarReleases(REPO)).rejects.toThrow(/HTTP 503/)
    })

    it('resposta do intermediário mais velha que o cache não substitui o cache', async () => {
      fetchFalso.mockResolvedValueOnce(resposta(200, [releaseApi], { etag: '"abc"' }))
      await comIntermediario().listarReleases(REPO)
      agora += VALIDADE_CACHE_MS + 1
      fetchFalso.mockResolvedValueOnce(resposta(503, {}))
      fetchFalso.mockResolvedValueOnce(doServidor('2026-12-01T00:00:00Z'))
      const r = await comIntermediario().listarReleases(REPO)
      expect(r.origem).toBe('cache-offline')
      expect(r.aviso).toMatch(/HTTP 503/)
    })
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
