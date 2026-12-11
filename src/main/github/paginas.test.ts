import { describe, expect, it, vi } from 'vitest'
import {
  decodificarHtml,
  lerArquivosDaRelease,
  lerPaginaReleases,
  releasesPelasPaginas,
  tamanhoPeloServidor
} from './paginas'

const REPO = 'larpcity/larp'
const SHA_A = 'a'.repeat(64)
const SHA_B = 'b'.repeat(64)

// Trechos no formato da página real (github.com/<repo>/releases, dezembro de 2026).
function secao(tag: string, titulo: string, data: string, teste = false): string {
  return `
      <section id="release-${tag}" aria-labelledby="hd-1" data-release-anchor="release-${tag}">
    <h2 class="sr-only" id="hd-1">${titulo}</h2>
        <span class="tmp-mr-3 f1 text-bold d-inline"><a href="/${REPO}/releases/tag/${encodeURIComponent(tag)}" class="Link--primary Link">${titulo}</a></span>
      ${teste ? '<span class="Label Label--warning Label--large">Pre-release</span>' : '<a href="/larpcity/larp/releases/latest"><span class="Label Label--success">Latest</span></a>'}
      <relative-time class="no-wrap" prefix="" datetime="${data}">
      </relative-time>
      <div class="markdown-body"><h2>Notas</h2></div>
      <include-fragment loading="lazy" src="https://github.com/${REPO}/releases/expanded_assets/${tag}"></include-fragment>
    </section>`
}

const paginaLista = `<html><body><section class="Root">menu</section>
${secao('v1.3.1', 'LarpCity v1.3.1 - NVIDIA &amp; AMD', '2026-12-11T20:04:54Z')}
${secao('v1.3.1-rc.4', 'LarpCity v1.3.1-rc.4 [Test]', '2026-12-10T17:51:48Z', true)}
<section id="release-quebrada"><h2 class="sr-only">sem link nem data</h2></section>
</body></html>`

function linhaAsset(tag: string, nome: string, sha?: string): string {
  return `
          <a href="/${REPO}/releases/download/${tag}/${encodeURIComponent(nome)}" rel="nofollow" class="wb-break-all">
            <span class="text-bold">${nome}</span>
          </a>
    ${sha ? `<span class="Truncate-text">sha256:${sha}</span>` : ''}
          <span class="color-fg-muted">16.4 MB</span>`
}

const paginaArquivos = (tag: string): string =>
  linhaAsset(tag, 'larp-win64.zip', SHA_A) +
  linhaAsset(tag, 'leia me.txt') +
  linhaAsset(tag, 'SHA256SUMS.txt', SHA_B) +
  `<a href="/${REPO}/archive/refs/tags/${tag}.zip">Source code</a>`

describe('páginas do github.com', () => {
  it('decodifica as entidades do HTML', () => {
    expect(decodificarHtml('a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39; &#x2014;')).toBe(
      'a & b <c> "d" \'e\' —'
    )
  })

  it('lê tag, nome, data e "Pre-release" de cada release da lista', () => {
    expect(lerPaginaReleases(paginaLista, REPO)).toEqual([
      {
        tag: 'v1.3.1',
        nome: 'LarpCity v1.3.1 - NVIDIA & AMD',
        preRelease: false,
        publicadoEm: '2026-12-11T20:04:54.000Z',
        notas: '',
        url: 'https://github.com/larpcity/larp/releases/tag/v1.3.1'
      },
      expect.objectContaining({ tag: 'v1.3.1-rc.4', preRelease: true })
    ])
  })

  it('página sem releases reconhecíveis dá lista vazia', () => {
    expect(lerPaginaReleases('<html>Rate limit</html>', REPO)).toEqual([])
  })

  it('lê os arquivos com o SHA-256 de cada um, sem o código-fonte', () => {
    expect(lerArquivosDaRelease(paginaArquivos('v1.3.1'), REPO)).toEqual([
      {
        nome: 'larp-win64.zip',
        tamanho: 0,
        url: 'https://github.com/larpcity/larp/releases/download/v1.3.1/larp-win64.zip',
        digest: `sha256:${SHA_A}`
      },
      {
        nome: 'leia me.txt',
        tamanho: 0,
        url: 'https://github.com/larpcity/larp/releases/download/v1.3.1/leia%20me.txt',
        digest: null
      },
      expect.objectContaining({ nome: 'SHA256SUMS.txt', digest: `sha256:${SHA_B}` })
    ])
  })

  it('monta as releases com os arquivos; release cuja página falha fica de fora', async () => {
    const buscar = vi.fn<typeof fetch>((entrada) => {
      const url = String(entrada)
      if (url.endsWith('/releases')) return Promise.resolve(new Response(paginaLista))
      if (url.endsWith('/v1.3.1')) return Promise.resolve(new Response(paginaArquivos('v1.3.1')))
      return Promise.resolve(new Response('erro', { status: 500 }))
    })
    const r = await releasesPelasPaginas(buscar, REPO)
    expect(r.map((x) => x.tag)).toEqual(['v1.3.1'])
    expect(r[0]!.assets).toHaveLength(3)
    expect(String(buscar.mock.calls[1]![0])).toBe(
      'https://github.com/larpcity/larp/releases/expanded_assets/v1.3.1'
    )
  })

  it('tamanho exato pelo HEAD; sem content-length dá erro', async () => {
    const buscar = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(null, { headers: { 'content-length': '17181336' } }))
      .mockResolvedValueOnce(new Response(null))
    const url = 'https://github.com/larpcity/larp/releases/download/v1.3.1/larp-win64.zip'
    await expect(tamanhoPeloServidor(buscar, url)).resolves.toBe(17181336)
    expect(buscar.mock.calls[0]![1]).toMatchObject({ method: 'HEAD' })
    await expect(tamanhoPeloServidor(buscar, url)).rejects.toThrow(/tamanho/)
  })
})
