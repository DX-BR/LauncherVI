import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Espelho } from '@shared/catalog'
import { ClienteGitHub } from './cliente'
import {
  ClienteEspelho,
  ErroEspelho,
  POR_PAGINA,
  urlDownloadEspelho,
  urlDownloadGitHub
} from './espelho'

const ESPELHO: Espelho = { tipo: 'gitea', url: 'https://git.exemplo.org', repo: 'larpcity/larp' }
const REPO = 'larpcity/larp'
const SHA = 'a'.repeat(64)

// Formato real da API do Gitea (git.larpcity.xyz, 10/12/2026).
const releaseGitea = (tag: string, nomes: string[], extra: object = {}) => ({
  tag_name: tag,
  name: `LarpCity ${tag}`,
  draft: false,
  prerelease: false,
  published_at: '2026-12-10T10:00:00Z',
  created_at: '2026-12-10T10:00:00Z',
  body: 'Notas',
  html_url: `https://git.exemplo.org/larpcity/larp/releases/tag/${tag}`,
  assets: nomes.map((n) => ({
    name: n,
    size: 1000,
    browser_download_url: `https://git.exemplo.org/larpcity/larp/releases/download/${tag}/${n}`
  })),
  ...extra
})

const releaseGitHub = (tag: string, nome: string, digest: string | null, tamanho = 1000) => ({
  tag_name: tag,
  name: tag,
  draft: false,
  prerelease: false,
  published_at: '2026-12-09T01:00:00Z',
  created_at: '2026-12-09T01:00:00Z',
  body: '',
  html_url: `https://github.com/${REPO}/releases/tag/${tag}`,
  assets: [
    {
      name: nome,
      size: tamanho,
      browser_download_url: `https://github.com/${REPO}/releases/download/${tag}/${nome}`,
      digest
    }
  ]
})

function json(corpo: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(corpo), { status, headers })
}

let pasta: string
let agora: number
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'lvi-espelho-'))
  agora = Date.parse('2026-12-10T12:00:00Z')
})
afterEach(() => rm(pasta, { recursive: true, force: true }))

describe('ClienteEspelho', () => {
  const fetchFalso = vi.fn<typeof fetch>()
  beforeEach(() => {
    fetchFalso.mockReset()
  })
  const novo = () =>
    new ClienteEspelho({
      pastaCache: join(pasta, 'espelho'),
      fetch: fetchFalso,
      agora: () => agora
    })

  it('junta as páginas pelo X-Total-Count, tira rascunhos e repetidas, sem digest', async () => {
    const pagina = (de: number, n: number) =>
      Array.from({ length: n }, (_, i) => releaseGitea(`v1.0.${de + i}`, ['a.zip']))
    fetchFalso.mockImplementation(async (url) => {
      const n = Number(/page=(\d+)/.exec(String(url))![1])
      const corpo =
        n === 3
          ? [
              ...pagina(20, POR_PAGINA - 2),
              releaseGitea('v1.0.19', ['a.zip']), // repetida (publicaram outra no meio)
              releaseGitea('v9', [], { draft: true })
            ]
          : pagina((n - 1) * POR_PAGINA, POR_PAGINA)
      return json(corpo, 200, { 'x-total-count': String(3 * POR_PAGINA) })
    })

    const r = await novo().listarReleases(ESPELHO)
    expect(r.origem).toBe('rede')
    expect(fetchFalso).toHaveBeenCalledTimes(3)
    expect(String(fetchFalso.mock.calls[0]![0])).toBe(
      `https://git.exemplo.org/api/v1/repos/larpcity/larp/releases?limit=${POR_PAGINA}&page=1`
    )
    expect(r.releases).toHaveLength(3 * POR_PAGINA - 2)
    expect(new Set(r.releases.map((x) => x.tag)).size).toBe(r.releases.length)
    expect(r.releases[0]).toMatchObject({
      tag: 'v1.0.0',
      assets: [{ nome: 'a.zip', tamanho: 1000, digest: null }]
    })
  })

  it('para numa página só quando ela vem incompleta', async () => {
    fetchFalso.mockResolvedValueOnce(json([releaseGitea('v1', ['a.zip'])], 200))
    const r = await novo().listarReleases(ESPELHO)
    expect(r.releases).toHaveLength(1)
    expect(fetchFalso).toHaveBeenCalledTimes(1)
  })

  it('descarta asset com endereço fora do espelho e não guarda o digest', async () => {
    const rel = releaseGitea('v1', ['ok.zip'])
    rel.assets.push({ name: 'fora.zip', size: 1, browser_download_url: 'https://outro.site/x.zip' })
    fetchFalso.mockResolvedValueOnce(json([rel], 200, { 'x-total-count': '1' }))
    const r = await novo().listarReleases(ESPELHO)
    expect(r.releases[0]!.assets.map((a) => a.nome)).toEqual(['ok.zip'])
  })

  it('usa o cache dentro da validade e, sem rede, o cache antigo com aviso', async () => {
    fetchFalso.mockResolvedValueOnce(json([releaseGitea('v1', ['a.zip'])], 200))
    const c = novo()
    await c.listarReleases(ESPELHO)
    expect((await c.listarReleases(ESPELHO)).origem).toBe('cache')

    agora += 60 * 60 * 1000
    fetchFalso.mockRejectedValueOnce(new Error('offline'))
    const r = await c.listarReleases(ESPELHO)
    expect(r.origem).toBe('cache-offline')
    expect(r.aviso).toMatch(/Sem conexão com o espelho git\.exemplo\.org/)
  })

  it('sem rede e sem cache, falha', async () => {
    fetchFalso.mockResolvedValueOnce(json({}, 502))
    await expect(novo().listarReleases(ESPELHO)).rejects.toThrow(ErroEspelho)
  })

  it('monta os endereços de download do espelho e do GitHub', () => {
    expect(urlDownloadEspelho(ESPELHO, 'v1.3.0', 'a b.zip')).toBe(
      'https://git.exemplo.org/larpcity/larp/releases/download/v1.3.0/a%20b.zip'
    )
    expect(urlDownloadGitHub(REPO, 'v1.3.0', 'a.zip')).toBe(
      'https://github.com/larpcity/larp/releases/download/v1.3.0/a.zip'
    )
  })
})

describe('ClienteGitHub com espelho', () => {
  const fetchFalso = vi.fn<typeof fetch>()
  beforeEach(() => {
    fetchFalso.mockReset()
  })
  const novo = () =>
    new ClienteGitHub({
      pastaCache: join(pasta, 'github'),
      fetch: fetchFalso,
      agora: () => agora,
      espelho: new ClienteEspelho({
        pastaCache: join(pasta, 'espelho'),
        fetch: fetchFalso,
        agora: () => agora
      })
    })
  const ehGitHub = (url: unknown) => String(url).startsWith('https://api.github.com/')

  /** Responde ao GitHub com `gh` e ao espelho com `releases`. */
  function rotear(gh: () => Promise<Response>, espelho: unknown[] = []) {
    fetchFalso.mockImplementation((url) =>
      ehGitHub(url) ? gh() : Promise.resolve(json(espelho, 200, { 'x-total-count': '1' }))
    )
  }

  it('GitHub no ar: não consulta o espelho', async () => {
    rotear(() => Promise.resolve(json([releaseGitHub('v1', 'a.zip', `sha256:${SHA}`)])))
    const r = await novo().listarReleases(REPO, { espelho: ESPELHO })
    expect(r.espelho).toBeUndefined()
    expect(fetchFalso).toHaveBeenCalledTimes(1)
  })

  it('sem conexão com o GitHub: lista do espelho com hash e data do cache do GitHub', async () => {
    const c = novo()
    rotear(() =>
      Promise.resolve(
        json([
          releaseGitHub('v1', 'a.zip', `sha256:${SHA}`),
          releaseGitHub('v2', 'b.zip', `sha256:${SHA}`, 999)
        ])
      )
    )
    await c.listarReleases(REPO)

    agora += 60 * 60 * 1000
    rotear(
      () => Promise.reject(new Error('ENOTFOUND')),
      [
        releaseGitea('v3', ['c.zip']),
        releaseGitea('v2', ['b.zip']), // tamanho diferente do GitHub: sem hash
        releaseGitea('v1', ['a.zip'])
      ]
    )
    const r = await c.listarReleases(REPO, { espelho: ESPELHO })
    expect(r.espelho).toBe('git.exemplo.org')
    expect(r.origem).toBe('rede')
    expect(r.aviso).toMatch(/Sem conexão com o GitHub.*espelho git\.exemplo\.org/)
    const porTag = Object.fromEntries(r.releases.map((x) => [x.tag, x]))
    expect(porTag['v1']!.assets[0]!.digest).toBe(`sha256:${SHA}`)
    expect(porTag['v1']!.publicadoEm).toBe('2026-12-09T01:00:00Z')
    expect(porTag['v1']!.assets[0]!.url).toMatch(/^https:\/\/git\.exemplo\.org\//)
    expect(porTag['v2']!.assets[0]!.digest).toBeNull()
    expect(porTag['v3']!.assets[0]!.digest).toBeNull()
  })

  it('limite de consultas, erro 5xx e repositório removido ou bloqueado também usam o espelho', async () => {
    rotear(
      () =>
        Promise.resolve(json({}, 403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '0' })),
      [releaseGitea('v1', ['a.zip'])]
    )
    expect((await novo().listarReleases(REPO, { espelho: ESPELHO, forcar: true })).espelho).toBe(
      'git.exemplo.org'
    )

    // Sem x-ratelimit-reset útil, a API fica bloqueada por 10 minutos.
    agora += 10 * 60_000 + 1
    rotear(() => Promise.resolve(json({}, 503)), [releaseGitea('v1', ['a.zip'])])
    const r = await novo().listarReleases(REPO, { espelho: ESPELHO, forcar: true })
    expect(r.aviso).toMatch(/HTTP 503/)
    expect(r.espelho).toBe('git.exemplo.org')

    for (const [status, motivo] of [
      [404, /não encontrado/],
      [451, /DMCA/]
    ] as const) {
      rotear(() => Promise.resolve(json({}, status)), [releaseGitea('v1', ['a.zip'])])
      const sumiu = await novo().listarReleases(REPO, { espelho: ESPELHO, forcar: true })
      expect(sumiu.espelho).toBe('git.exemplo.org')
      expect(sumiu.aviso).toMatch(motivo)
      // Sem espelho, continua sendo erro.
      await expect(novo().listarReleases(REPO, { forcar: true })).rejects.toThrow(motivo)
    }
  })

  it('sem espelho no projeto, só o GitHub', async () => {
    rotear(() => Promise.reject(new Error('offline')))
    await expect(novo().listarReleases(REPO)).rejects.toThrow(/Sem conexão com o GitHub/)
    expect(fetchFalso).toHaveBeenCalledTimes(1)
  })

  it('GitHub e espelho fora: usa o cache do GitHub e cita os dois', async () => {
    const c = novo()
    rotear(() => Promise.resolve(json([releaseGitHub('v1', 'a.zip', `sha256:${SHA}`)])))
    await c.listarReleases(REPO)
    agora += 60 * 60 * 1000
    fetchFalso.mockImplementation(() => Promise.reject(new Error('offline')))
    const r = await c.listarReleases(REPO, { espelho: ESPELHO })
    expect(r.origem).toBe('cache-offline')
    expect(r.espelho).toBeUndefined()
    expect(r.aviso).toMatch(/GitHub.*espelho git\.exemplo\.org.*dados salvos/)
  })
})

describe('hashes publicados pelo autor (projeto com fonte)', () => {
  const HASHES = 'SHA256SUMS.txt'
  let arquivo: () => Response
  let lidos: number
  let nomes: string[]
  const fetchFalso = vi.fn<typeof fetch>(async (url) => {
    if (!String(url).endsWith(HASHES)) return json([releaseGitea('v2', nomes)])
    lidos++
    return arquivo()
  })
  const consultar = (forcar = false) =>
    new ClienteEspelho({ pastaCache: pasta, fetch: fetchFalso, agora: () => agora }).listarReleases(
      ESPELHO,
      { forcar, hashes: { arquivo: /^SHA256SUMS\.txt$/, escolher: (r) => r } }
    )
  const esperarCache = () => (agora += 31 * 60_000)
  beforeEach(() => {
    lidos = 0
    nomes = ['a.zip', HASHES]
    arquivo = () => new Response(`${SHA}  a.zip\n`)
  })

  it('lê uma vez, guarda no cache e aproveita sem rede', async () => {
    expect((await consultar()).releases[0]?.hashes).toEqual({ 'a.zip': SHA })
    esperarCache()
    expect((await consultar()).releases[0]?.hashes).toEqual({ 'a.zip': SHA })
    expect(lidos).toBe(1)
    esperarCache()
    fetchFalso.mockRejectedValueOnce(new Error('sem rede'))
    const r = await consultar()
    expect(r.origem).toBe('cache-offline')
    expect(r.releases[0]?.hashes).toEqual({ 'a.zip': SHA })
  })

  it('aceita o arquivo de hashes num branch do próprio repositório (Coroq), e só ele', async () => {
    const rel = releaseGitea('v2', ['a.zip'])
    const raw = (repo: string, nome: string) => ({
      name: nome,
      size: 0,
      browser_download_url: `https://git.exemplo.org/${repo}/raw/branch/downloads/v2/${nome}`
    })
    const consultarCom = async (extras: ReturnType<typeof raw>[]) => {
      await rm(pasta, { recursive: true, force: true })
      fetchFalso.mockResolvedValueOnce(json([{ ...rel, assets: [...rel.assets, ...extras] }]))
      return (await consultar()).releases[0]!
    }
    const proprio = await consultarCom([raw(ESPELHO.repo, HASHES), raw(ESPELHO.repo, 'b.zip')])
    expect(proprio.assets.map((x) => x.nome)).toEqual(['a.zip', HASHES])
    expect(proprio.hashes).toEqual({ 'a.zip': SHA })
    const alheio = await consultarCom([raw('outro/repo', HASHES)])
    expect(alheio.assets.map((x) => x.nome)).toEqual(['a.zip'])
    expect(alheio.hashes).toBeUndefined()
  })

  it('falha no arquivo não derruba a lista e é tentada de novo na consulta seguinte', async () => {
    arquivo = () => new Response('', { status: 500 })
    const r = await consultar()
    expect(r.releases).toHaveLength(1)
    expect(r.releases[0]?.hashes).toBeUndefined()
    esperarCache()
    arquivo = () => new Response(`${SHA}  a.zip\n`)
    expect((await consultar()).releases[0]?.hashes).toEqual({ 'a.zip': SHA })
  })

  it('lê de novo com forcar ou quando os arquivos mudam; se falhar, mantém o que tinha', async () => {
    await consultar()
    arquivo = () => new Response(`${'c'.repeat(64)}  a.zip\n`)
    expect((await consultar(true)).releases[0]?.hashes).toEqual({ 'a.zip': 'c'.repeat(64) })
    arquivo = () => new Response('', { status: 500 })
    expect((await consultar(true)).releases[0]?.hashes).toEqual({ 'a.zip': 'c'.repeat(64) })
    // Outro arquivo na release: os hashes antigos não servem mais.
    nomes = ['a.zip', 'b.zip', HASHES]
    esperarCache()
    expect((await consultar()).releases[0]?.hashes).toBeUndefined()
  })
})
