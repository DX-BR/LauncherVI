import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { projetoSchema, type Projeto } from '@shared/catalog'
import { carregarCatalogo } from '../catalog'
import { ClienteGitHub } from './cliente'
import { ClienteEspelho, POR_PAGINA, prefixoDownloadEspelho } from './espelho'
import { BASE_VICTORYBOGDY, RELEASES_VICTORYBOGDY } from './fixtures-victorybogdy'
import { listarVersoes, resumirProjeto } from '../releases'

const FONTE = { tipo: 'gitea', url: 'https://git.victorybogdy.com' } as const
const REPO = 'victory-bogdy/victory-bogdy'
const ZIP = 'victory-bogdy-v2.6.0-windows-x64-x86-64-v3.zip'
const hex = (c: string): string => c.repeat(64)

const giteaJson = RELEASES_VICTORYBOGDY.map(([tag, publicadoEm, assets]) => ({
  tag_name: tag,
  name: tag,
  draft: false,
  prerelease: false,
  published_at: publicadoEm,
  created_at: publicadoEm,
  body: '',
  html_url: `${BASE_VICTORYBOGDY}/releases/tag/${tag}`,
  assets: assets.map(([name, size]) => ({
    name,
    size,
    browser_download_url: `${BASE_VICTORYBOGDY}/releases/download/${tag}/${name}`
  }))
}))

/** Servidor falso paginado como o Gitea: `limit` e `page`, com X-Total-Count. */
const fetchGitea = vi.fn<typeof fetch>(async (url) => {
  const u = new URL(String(url))
  const limite = Number(u.searchParams.get('limit'))
  const pagina = Number(u.searchParams.get('page'))
  const corpo = giteaJson.slice((pagina - 1) * limite, pagina * limite)
  return new Response(JSON.stringify(corpo), {
    headers: { 'x-total-count': String(giteaJson.length) }
  })
})

let pasta: string
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'lvi-vb-'))
  fetchGitea.mockClear()
})
afterEach(() => rm(pasta, { recursive: true, force: true }))

/** Projeto de servidor Gitea com zip em partes, só com a v2.6.0 fixada (como será no catálogo). */
function projeto(fixadas: string[] = ['v2.6.0']): Projeto {
  const base = carregarCatalogo().projetos.find((p) => p.id === 'gimzzylarp')!
  const partes = [1, 2, 3, 4].map((n) => `${ZIP}.00${n}`)
  return projetoSchema.parse({
    ...base,
    id: 'victorybogdy',
    repo: REPO,
    fonte: FONTE,
    variantes: [{ id: 'amd', nome: 'AMD', partes: '\\.zip\\.\\d{3}$' }],
    hashes: Object.fromEntries(
      fixadas.map((t) => [t, Object.fromEntries(partes.map((p, i) => [p, hex(String(i + 1))]))])
    ),
    hashesZip: Object.fromEntries(fixadas.map((t) => [t, { [ZIP]: hex('e') }]))
  })
}

function clienteReal(): ClienteGitHub {
  const espelho = new ClienteEspelho({ pastaCache: join(pasta, 'espelho'), fetch: fetchGitea })
  return new ClienteGitHub({ pastaCache: join(pasta, 'cache'), espelho })
}

describe('git.victorybogdy.com como fonte Gitea', () => {
  it('o servidor passa na validação do esquema e os downloads saem dele', () => {
    expect(projeto().fonte).toEqual(FONTE)
    expect(prefixoDownloadEspelho({ ...FONTE, repo: REPO })).toBe(
      `${BASE_VICTORYBOGDY}/releases/download/`
    )
    // Endereço com caminho ou barra no fim continua recusado.
    for (const url of [
      'https://git.victorybogdy.com/',
      'https://git.victorybogdy.com/victory-bogdy'
    ]) {
      expect(() => projetoSchema.parse({ ...projeto(), fonte: { tipo: 'gitea', url } })).toThrow()
    }
  })

  it('lê as 12 releases reais (2 páginas) e as `v*` vêm junto das `launcher-*`, deps e catálogo', async () => {
    const r = await clienteReal().listarReleasesDaFonte(REPO, FONTE)
    expect(fetchGitea).toHaveBeenCalledTimes(2)
    expect(POR_PAGINA).toBe(10)
    const tags = r.releases.map((x) => x.tag)
    expect(tags).toHaveLength(12)
    expect(tags).toEqual(
      expect.arrayContaining(['v2.6.0', 'deps-v1', 'engine-catalog', 'launcher-v2.1.0'])
    )
    const v26 = r.releases.find((x) => x.tag === 'v2.6.0')!
    expect(v26.assets.map((a) => a.nome)).toContain(`${ZIP}.004`)
  })

  it('só a tag fixada é oferecida, com as 4 partes em ordem e o zip inteiro', async () => {
    const r = await resumirProjeto(clienteReal(), projeto(), false)
    const v = r.variantes[0]!
    expect(v.versao?.tag).toBe('v2.6.0')
    expect(v.asset).toMatchObject({ nome: ZIP, sha256: hex('e'), tamanho: 50331648 * 3 + 8112530 })
    expect(v.asset?.partes?.map((p) => p.nome)).toEqual([1, 2, 3, 4].map((n) => `${ZIP}.00${n}`))
    expect(
      v.asset?.partes?.every((p) =>
        p.url.startsWith(`${BASE_VICTORYBOGDY}/releases/download/v2.6.0/`)
      )
    ).toBe(true)
    // Nenhuma release de outro tipo vira versão, mesmo sendo mais nova (v2.7.0, launcher-v2.1.0).
    const versoes = await listarVersoes(clienteReal(), projeto())
    expect(versoes.versoes.map((x) => x.tag)).toEqual(['v2.6.0'])
  })

  it('fixar também uma tag que não é do motor não faz o launcher virar versão do jogo', async () => {
    // `launcher-v2.1.0` tem hash no catálogo por engano, mas não tem as partes do zip.
    const r = await resumirProjeto(clienteReal(), projeto(['v2.6.0', 'launcher-v2.1.0']), false)
    expect(r.variantes[0]?.versao?.tag).toBe('v2.6.0')
  })

  it('sem nenhuma tag fixada com partes completas, a variante fica sem versão', async () => {
    const r = await resumirProjeto(clienteReal(), projeto(['deps-v1']), false)
    expect(r.variantes[0]?.versao).toBeUndefined()
  })

  it('a entrada do catálogo oferece a v2.6.0 com os hashes fixados, ignorando v2.7.0 e os launchers', async () => {
    const real = carregarCatalogo().projetos.find((p) => p.id === 'victorybogdy')!
    const r = await resumirProjeto(clienteReal(), real, false)
    const v = r.variantes[0]!
    expect(v.versao?.tag).toBe('v2.6.0')
    expect(v.asset).toMatchObject({
      nome: ZIP,
      sha256: '39dfd057279f78d2184d2d18f9f8643fd68af7bb7513c41a2aa6b3a80ac99b2a',
      tamanho: 50331648 * 3 + 8112530
    })
    expect(v.asset?.partes?.map((p) => p.sha256)).toEqual([
      '7c7281e356b7f9adf650bb97e54a73532d3e550efffafbdc6bb8edea59c6f439',
      'c5e176f6cdf445b3f887f49c668c95d3a21f1ec971692df1fbee9935085bc3f3',
      '3e85ae0330a722b6fea7ed5c76f3b1a39d25e6a884d835bd71f41d3aa0dcad3a',
      '95e29b764c0b726de646ea9789f9cad6c1473dfd282a99f05b89072f9d90001f'
    ])
  })
})
