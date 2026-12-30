import { describe, expect, it, vi } from 'vitest'
import type { Projeto } from '@shared/catalog'
import type { ReleaseGh } from '@shared/releases'
import { carregarCatalogo } from './catalog'
import type { ClienteGitHub } from './github/cliente'
import { RELEASES_LARPCITY, asset, release } from './github/fixtures'
import type { BuscaHashes } from './github/espelho'
import { listarVersoes, resumirProjeto } from './releases'

/**
 * O LarpCity e o Neo saíram do GitHub (DMCA) e hoje são `fonte` no catálogo. Os testes do GitHub com
 * espelho usam os dois como eram antes.
 */
const projeto = (id: string): Projeto => {
  const p = carregarCatalogo().projetos.find((x) => x.id === id)!
  if (id !== 'larpcity' && id !== 'larpcity-neo') return p
  return {
    ...p,
    fonte: undefined,
    hashes: undefined,
    espelho: { tipo: 'gitea', url: 'https://git.larpcity.xyz', repo: p.repo },
    checksum: { arquivo: '^(?:SHA256SUMS|sha256(?:-amd)?)\\.txt$' }
  }
}

function clienteFalso(releases: ReleaseGh[], hashes = new Map<string, string>(), espelho?: string) {
  return {
    listarReleases: vi.fn().mockResolvedValue({
      releases,
      origem: 'rede',
      buscadoEm: '2026-12-09T20:00:00.000Z',
      ...(espelho && { espelho, aviso: 'GitHub fora.' })
    }),
    hashesDoArquivo: vi.fn().mockResolvedValue(hashes)
  } as unknown as ClienteGitHub & { hashesDoArquivo: ReturnType<typeof vi.fn> }
}

describe('resumirProjeto', () => {
  it('monta uma linha por variante e marca o que só existe em teste', async () => {
    const r = await resumirProjeto(clienteFalso(RELEASES_LARPCITY), projeto('larpcity'), false)

    expect(r.incluirPreRelease).toBe(false)
    expect(r.variantes.map((v) => [v.varianteId, v.versao?.tag ?? null])).toEqual([
      ['nvidia', 'v1.3.0'],
      ['amd', 'v1.3.0'],
      ['arc', null]
    ])
    expect(r.variantes[2]?.soEmTeste).toBe(true)
    expect(r.variantes[0]?.asset).toMatchObject({
      nome: 'larp-v1.3.0-windows-FULL.zip',
      sha256: '0'.repeat(64),
      fonteHash: 'api'
    })
    expect(r.variantes[0]?.assetAtualizacao?.nome).toBe('larp-v1.3.0-windows-UPDATE.zip')
  })

  it('sem digest na API, usa o arquivo de hashes da release', async () => {
    const semDigest = release('v0.4.13', '2026-12-09T19:17:35Z', false, [])
    semDigest.assets = [asset('tequila-win64.zip', null), asset('SHA256SUMS.txt', null)]
    const cliente = clienteFalso([semDigest], new Map([['tequila-win64.zip', 'f'.repeat(64)]]))

    const r = await resumirProjeto(cliente, projeto('tequila'), false)
    expect(r.variantes[0]?.asset).toMatchObject({ sha256: 'f'.repeat(64), fonteHash: 'arquivo' })
    expect(cliente.hashesDoArquivo).toHaveBeenCalledWith(
      'recompdev/tequila',
      expect.stringMatching(/SHA256SUMS\.txt$/)
    )
  })

  it('asset sem tamanho (lista das páginas do github.com) pergunta o tamanho ao servidor', async () => {
    const r0 = release('v0.4.13', '2026-12-09T19:17:35Z', false, [])
    r0.assets = [{ ...asset('tequila-win64.zip', `sha256:${'f'.repeat(64)}`), tamanho: 0 }]
    const cliente = Object.assign(clienteFalso([r0]), {
      tamanhoDoAsset: vi.fn().mockResolvedValue(17181336)
    })
    const r = await resumirProjeto(cliente, projeto('tequila'), false)
    expect(r.variantes[0]?.asset?.tamanho).toBe(17181336)
    expect(cliente.tamanhoDoAsset).toHaveBeenCalledWith(
      expect.stringMatching(/tequila-win64\.zip$/)
    )
  })

  it('LarpCity pelo GitHub: baixa do GitHub e tem o espelho como reserva', async () => {
    const cliente = clienteFalso(RELEASES_LARPCITY)
    const r = await resumirProjeto(cliente, projeto('larpcity'), false)
    expect(cliente.listarReleases).toHaveBeenCalledWith('larpcity/larp', {
      forcar: false,
      espelho: projeto('larpcity').espelho
    })
    expect(r.espelho).toBeUndefined()
    expect(r.variantes[0]?.asset).toMatchObject({
      url: 'https://github.com/x/y/releases/download/t/larp-v1.3.0-windows-FULL.zip',
      urlReserva:
        'https://git.larpcity.xyz/larpcity/larp/releases/download/v1.3.0/larp-v1.3.0-windows-FULL.zip'
    })
  })

  it('LarpCity pelo espelho: baixa do espelho com o hash do GitHub e o GitHub como reserva', async () => {
    const rel = release('v1.3.0', '2026-12-09T01:12:27Z', false, [])
    const url = (n: string) =>
      `https://git.larpcity.xyz/larpcity/larp/releases/download/v1.3.0/${n}`
    rel.assets = [
      { ...asset('larp-v1.3.0-windows-FULL.zip'), url: url('larp-v1.3.0-windows-FULL.zip') },
      {
        ...asset('larp-v1.3.0-amd-windows-amd-FULL.zip', null),
        url: url('larp-v1.3.0-amd-windows-amd-FULL.zip')
      },
      { ...asset('SHA256SUMS.txt', null), url: url('SHA256SUMS.txt') }
    ]
    const cliente = clienteFalso(
      [rel],
      new Map([['larp-v1.3.0-amd-windows-amd-FULL.zip', 'b'.repeat(64)]]),
      'git.larpcity.xyz'
    )
    const r = await resumirProjeto(cliente, projeto('larpcity'), false)
    expect(r.espelho).toBe('git.larpcity.xyz')
    expect(r.variantes[0]?.asset).toMatchObject({
      url: url('larp-v1.3.0-windows-FULL.zip'),
      urlReserva:
        'https://github.com/larpcity/larp/releases/download/v1.3.0/larp-v1.3.0-windows-FULL.zip',
      sha256: '0'.repeat(64),
      fonteHash: 'api'
    })
    // O arquivo de hashes vem sempre do GitHub, nunca do espelho.
    expect(cliente.hashesDoArquivo).toHaveBeenCalledWith(
      'larpcity/larp',
      'https://github.com/larpcity/larp/releases/download/v1.3.0/SHA256SUMS.txt'
    )
    expect(r.variantes[1]?.asset).toMatchObject({ sha256: 'b'.repeat(64), fonteHash: 'arquivo' })
  })

  it('LarpCity pelo espelho sem hash do GitHub: sem reserva (o instalador recusa)', async () => {
    const rel = release('v1.3.0', '2026-12-09T01:12:27Z', false, [])
    rel.assets = [
      {
        ...asset('larp-v1.3.0-windows-FULL.zip', null),
        url: 'https://git.larpcity.xyz/larpcity/larp/releases/download/v1.3.0/larp-v1.3.0-windows-FULL.zip'
      }
    ]
    const r = await resumirProjeto(
      clienteFalso([rel], new Map(), 'git.larpcity.xyz'),
      projeto('larpcity'),
      false
    )
    expect(r.variantes[0]?.asset?.sha256).toBeNull()
    expect(r.variantes[0]?.asset?.urlReserva).toBeUndefined()
  })

  it('Neo sem digest: procura o hash em cada arquivo de hashes da release', async () => {
    const rel = release('neo-t5', '2026-12-09T21:10:18Z', false, [])
    rel.assets = [
      asset('larpcity-neo-t5-windows-amd-FULL.zip', null),
      asset('larpcity-neo-t5-windows-nvidia-FULL.zip', null),
      asset('sha256-amd.txt', null),
      asset('sha256.txt', null)
    ]
    const cliente = clienteFalso([rel])
    cliente.hashesDoArquivo.mockImplementation(async (_repo: string, url: string) =>
      url.endsWith('sha256-amd.txt')
        ? new Map([['larpcity-neo-t5-windows-amd-FULL.zip', 'a'.repeat(64)]])
        : new Map([['larpcity-neo-t5-windows-nvidia-FULL.zip', 'b'.repeat(64)]])
    )
    const r = await resumirProjeto(cliente, projeto('larpcity-neo'), false)
    expect(r.variantes.map((v) => [v.varianteId, v.asset?.sha256])).toEqual([
      ['nvidia', 'b'.repeat(64)],
      ['amd', 'a'.repeat(64)]
    ])
  })

  it('sem digest e sem arquivo de hashes, deixa o hash vazio', async () => {
    const semDigest = release('v1.2.4.3', '2026-12-09T05:46:49Z', false, [])
    semDigest.assets = [asset('Larp-dilih-1.2.4.3.zip', null)]

    const r = await resumirProjeto(clienteFalso([semDigest]), projeto('dilih'), false)
    expect(r.variantes[0]?.asset).toMatchObject({ sha256: null, fonteHash: null })
  })
})

describe('pacote republicado sem mudança (Suspect)', () => {
  const rel = (
    tag: string,
    dia: number,
    arquivos: Record<string, string>,
    pre = false
  ): ReleaseGh => ({
    ...release(tag, `2026-12-${dia}T00:00:00Z`, pre, []),
    assets: Object.entries(arquivos).map(([n, h]) => asset(n, `sha256:${h.repeat(64)}`))
  })
  const C310 = { 'Suspect-Classic-3.1.0.zip': 'a' }
  const releases = [
    rel('v3.2.0', 29, C310),
    rel('v3.1.1', 28, C310),
    rel('v3.1.0', 27, C310),
    rel('v2.4.0', 26, { 'VIctory-Suspect-Engine-2.4.0.zip': 'b' })
  ]
  const suspect = projeto('victorysuspect')

  it('conta uma vez, na release mais antiga: quem tem a 3.1.0 não recebe atualização', async () => {
    const r = await resumirProjeto(clienteFalso(releases), suspect, false)
    expect(r.variantes[0]?.versao?.tag).toBe('v3.1.0')
    const lista = await listarVersoes(clienteFalso(releases), suspect)
    expect(lista.versoes.map((v) => v.tag)).toEqual(['v3.1.0', 'v2.4.0'])
  })

  it('a versão pedida pela tag continua existindo (reparar)', async () => {
    const r = await resumirProjeto(clienteFalso(releases), suspect, false, { tag: 'v3.2.0' })
    expect(r.variantes[0]).toMatchObject({
      versao: { tag: 'v3.2.0' },
      asset: { nome: 'Suspect-Classic-3.1.0.zip' }
    })
  })

  it('mesmo nome com outro conteúdo é versão nova, e a de teste não esconde a estável', async () => {
    const refeito = [rel('v3.2.0', 29, { 'Suspect-Classic-3.1.0.zip': 'c' }), ...releases.slice(2)]
    expect(
      (await resumirProjeto(clienteFalso(refeito), suspect, false)).variantes[0]?.versao?.tag
    ).toBe('v3.2.0')
    const promovido = [rel('v3.2.0', 29, C310), rel('v3.2.0-beta', 28, C310, true), releases[3]!]
    expect(
      (await resumirProjeto(clienteFalso(promovido), suspect, false)).variantes[0]?.versao?.tag
    ).toBe('v3.2.0')
  })
})

describe('projeto de servidor Gitea (GimzzyLarp)', () => {
  const HASH = 'ce74f2604b66a9a4b82d074be79ddeebd46d893f1fabc76954fe1bf1594b18a4'
  const gitea = (nome: string, tag: string, data: string): ReleaseGh => ({
    ...release(tag, data, false, []),
    assets: [
      {
        ...asset(nome, null),
        url: `https://git.gtahub.st/gimzzy/GimzzyLarp/releases/download/${tag}/${nome}`
      }
    ]
  })
  const clienteGitea = (releases: ReleaseGh[]) =>
    ({
      listarReleasesDaFonte: vi.fn().mockResolvedValue({
        releases,
        origem: 'rede',
        buscadoEm: '2026-12-17T20:00:00.000Z'
      }),
      listarReleases: vi.fn()
    }) as unknown as ClienteGitHub & {
      listarReleasesDaFonte: ReturnType<typeof vi.fn>
      listarReleases: ReturnType<typeof vi.fn>
    }

  it('consulta o servidor Gitea, não o GitHub, e só oferece versões com hash no catálogo', async () => {
    const cliente = clienteGitea([
      gitea('GimzzyLarpV5-2.zip', 'V5-2', '2026-12-18T10:00:00Z'),
      gitea('GimzzyLarpV5-1.zip', 'V5-1', '2026-12-17T14:05:15Z'),
      gitea('GimzzyLarpV5.zip', 'V5', '2026-12-16T22:33:53Z')
    ])
    const r = await resumirProjeto(cliente, projeto('gimzzylarp'), false)

    expect(cliente.listarReleases).not.toHaveBeenCalled()
    expect(cliente.listarReleasesDaFonte).toHaveBeenCalledWith(
      'gimzzy/GimzzyLarp',
      { tipo: 'gitea', url: 'https://git.gtahub.st' },
      { forcar: false }
    )
    // V5-2 (mais nova) e V5 não têm hash no catálogo: a V5-1 é a mais nova oferecida.
    expect(r.variantes[0]?.versao?.tag).toBe('V5-1')
    expect(r.variantes[0]?.asset).toMatchObject({
      nome: 'GimzzyLarpV5-1.zip',
      sha256: HASH,
      fonteHash: 'catalogo',
      url: 'https://git.gtahub.st/gimzzy/GimzzyLarp/releases/download/V5-1/GimzzyLarpV5-1.zip'
    })
    expect(r.variantes[0]?.asset?.urlReserva).toBeUndefined()
  })

  it('o hash vale por tag e nome: mesmo nome em outra tag fica sem hash e fora da lista', async () => {
    const cliente = clienteGitea([gitea('GimzzyLarpV5.zip', 'V5.2', '2026-12-17T01:04:38Z')])
    const r = await resumirProjeto(cliente, projeto('gimzzylarp'), false)
    expect(r.variantes[0]?.versao).toBeUndefined()
  })
})

describe('fonte Gitea com servidor de arquivos próprio (fonte.downloads)', () => {
  const GIT = 'https://git.gtahub.st/gtahub/gtahub--vodka/releases/download'
  // Hoje nenhum projeto do catálogo usa `downloads`: o VODKA deixou o dele em 23/12/2026.
  const VODKA = projeto('vodka')
  const COM_SERVIDOR: Projeto = {
    ...VODKA,
    fonte: { ...VODKA.fonte!, downloads: 'https://arquivos.exemplo.com' }
  }
  const vodka = (tag: string): ReleaseGh => ({
    ...release(tag, '2026-12-22T07:04:41Z', false, []),
    assets: [{ ...asset('vodka-win64.zip', null), url: `${GIT}/${tag}/vodka-win64.zip` }]
  })
  const cliente = (releases: ReleaseGh[]) =>
    ({
      listarReleasesDaFonte: vi.fn().mockResolvedValue({
        releases,
        origem: 'rede',
        buscadoEm: '2026-12-22T22:00:00.000Z'
      })
    }) as unknown as ClienteGitHub

  it('baixa do servidor de arquivos, com o Gitea de reserva e o hash do catálogo', async () => {
    const r = await resumirProjeto(cliente([vodka('v0.9.0')]), COM_SERVIDOR, false)
    expect(r.variantes[0]?.asset).toMatchObject({
      url: 'https://arquivos.exemplo.com/v0.9.0/vodka-win64.zip',
      urlReserva: `${GIT}/v0.9.0/vodka-win64.zip`,
      sha256: 'c748557fd805ee45d5ee331cae6b08790b490f0882333018be9ce4759eaa437e',
      fonteHash: 'catalogo'
    })
  })

  it('VODKA no catálogo: baixa direto do git.gtahub.st, sem reserva', async () => {
    const r = await resumirProjeto(cliente([vodka('v0.9.2'), vodka('v0.9.0')]), VODKA, false)
    expect(r.variantes[0]?.versao?.tag).toBe('v0.9.2')
    expect(r.variantes[0]?.asset).toMatchObject({
      url: `${GIT}/v0.9.2/vodka-win64.zip`,
      sha256: '8661734d7297ecf32f295c882f81f193d0ed5b208aa2a840608133d46a92fb3c',
      fonteHash: 'catalogo'
    })
    expect(r.variantes[0]?.asset?.urlReserva).toBeUndefined()
  })

  it('versão sem hash no catálogo nem do autor não é oferecida', async () => {
    const r = await resumirProjeto(cliente([vodka('v9.9.9')]), COM_SERVIDOR, false)
    expect(r.variantes[0]?.versao).toBeUndefined()
  })

  const HASH_AUTOR = 'b'.repeat(64)
  const nova = (hashes?: Record<string, string>): ReleaseGh => ({
    ...vodka('v9.9.9'),
    publicadoEm: '2027-01-10T00:00:00Z',
    ...(hashes && { hashes })
  })

  it('versão nova com o hash publicado pelo autor aparece sem estar no catálogo', async () => {
    const c = cliente([nova({ 'vodka-win64.zip': HASH_AUTOR }), vodka('v0.9.0')])
    const r = await resumirProjeto(c, COM_SERVIDOR, false)
    expect(r.variantes[0]?.versao?.tag).toBe('v9.9.9')
    expect(r.variantes[0]?.asset).toMatchObject({
      url: 'https://arquivos.exemplo.com/v9.9.9/vodka-win64.zip',
      urlReserva: `${GIT}/v9.9.9/vodka-win64.zip`,
      sha256: HASH_AUTOR,
      fonteHash: 'arquivo'
    })
    const lista = await listarVersoes(c, COM_SERVIDOR)
    expect(lista.versoes.map((v) => v.tag)).toEqual(['v9.9.9', 'v0.9.0'])
  })

  it('sem o hash do pacote (arquivo ausente ou de outro nome), fica a versão anterior', async () => {
    for (const hashes of [undefined, { 'VODKA-Setup.exe': HASH_AUTOR }]) {
      const c = cliente([nova(hashes), vodka('v0.9.0')])
      const r = await resumirProjeto(c, COM_SERVIDOR, false)
      expect(r.variantes[0]?.versao?.tag).toBe('v0.9.0')
      expect((await listarVersoes(c, COM_SERVIDOR)).versoes.map((v) => v.tag)).toEqual(['v0.9.0'])
    }
  })

  it('numa versão do catálogo, o hash do autor não vale', async () => {
    const c = cliente([{ ...vodka('v0.9.0'), hashes: { 'vodka-win64.zip': HASH_AUTOR } }])
    const r = await resumirProjeto(c, COM_SERVIDOR, false)
    expect(r.variantes[0]?.asset?.fonteHash).toBe('catalogo')
    expect(r.variantes[0]?.asset?.sha256).not.toBe(HASH_AUTOR)
  })

  it('só pede os hashes do autor das versões mais novas que a última do catálogo', async () => {
    const c = cliente([])
    await resumirProjeto(c, COM_SERVIDOR, false)
    const { hashes } = vi.mocked(c.listarReleasesDaFonte).mock.calls[0]![2] as {
      hashes: BuscaHashes
    }
    expect(hashes.arquivo.test('SHA256SUMS.txt')).toBe(true)
    const antiga = { ...vodka('v0.0.1'), publicadoEm: '2026-12-01T00:00:00Z' }
    const semPacote = { ...nova(), tag: 'linux', assets: [asset('vodka-linux.tar.gz', null)] }
    expect(hashes.escolher([nova(), semPacote, vodka('v0.9.0'), antiga]).map((r) => r.tag)).toEqual(
      ['v9.9.9']
    )
  })
})

describe('zip em partes com o hash do autor (VIctory Bogdy)', () => {
  const ZIP = 'victory-bogdy-v9.0.0-windows-x64-x86-64-v3.zip'
  const partes = ['001', '002'].map((n) => `${ZIP}.${n}`)
  const cliente = (hashes: Record<string, string>) =>
    ({
      listarReleasesDaFonte: vi.fn().mockResolvedValue({
        releases: [
          {
            ...release('v9.0.0', '2027-01-10T00:00:00Z', false, []),
            assets: partes.map((n) => asset(n, null)),
            hashes
          }
        ],
        origem: 'rede',
        buscadoEm: '2027-01-10T01:00:00.000Z'
      })
    }) as unknown as ClienteGitHub
  const todos = {
    [ZIP]: 'e'.repeat(64),
    [partes[0]!]: '1'.repeat(64),
    [partes[1]!]: '2'.repeat(64)
  }

  it('com o hash de todas as partes e do zip inteiro, a versão é oferecida', async () => {
    const r = await resumirProjeto(cliente(todos), projeto('victorybogdy'), false)
    expect(r.variantes[0]?.asset).toMatchObject({
      nome: ZIP,
      sha256: 'e'.repeat(64),
      fonteHash: 'arquivo'
    })
    expect(r.variantes[0]?.asset?.partes).toHaveLength(2)
  })

  it('faltando o hash da última parte ou do zip, a versão não aparece', async () => {
    for (const falta of [partes[1]!, ZIP]) {
      const c = cliente(Object.fromEntries(Object.entries(todos).filter(([n]) => n !== falta)))
      const r = await resumirProjeto(c, projeto('victorybogdy'), false)
      expect(r.variantes[0]?.versao).toBeUndefined()
      expect((await listarVersoes(c, projeto('victorybogdy'))).versoes).toEqual([])
    }
  })
})

describe('projeto com zip em partes', () => {
  const ZIP = 'vb-v2.6.0-windows.zip'
  const nome = (i: number) => `${ZIP}.${String(i).padStart(3, '0')}`
  const hash = (i: number) => String(i).repeat(64)
  const HASH_ZIP = 'e'.repeat(64)
  const base = projeto('larpcity')
  const montar = (
    hashes: Record<string, string>,
    hashesZip: Record<string, string> = { [ZIP]: HASH_ZIP }
  ) => ({
    ...base,
    variantes: [{ id: 'x', nome: 'X', partes: '^vb-.*\\.zip\\.\\d{3}$' }],
    hashes: { 'v2.6.0': hashes },
    hashesZip: { 'v2.6.0': hashesZip }
  })
  const rel = (): ReleaseGh => ({
    ...release('v2.6.0', '2026-12-18T00:00:00Z', false, []),
    assets: [3, 1, 2].map((i) => asset(nome(i), null))
  })
  const todos = { [nome(1)]: hash(1), [nome(2)]: hash(2), [nome(3)]: hash(3) }

  it('devolve o zip inteiro (hash e tamanho do conjunto) com as partes em ordem dentro', async () => {
    const r = await resumirProjeto(clienteFalso([rel()]), montar(todos), false)
    const v = r.variantes[0]!
    expect(v.asset).toMatchObject({
      nome: ZIP,
      sha256: HASH_ZIP,
      fonteHash: 'catalogo',
      tamanho: 3000
    })
    expect(v.asset?.partes?.map((p) => [p.nome, p.sha256, p.fonteHash])).toEqual([
      [nome(1), hash(1), 'catalogo'],
      [nome(2), hash(2), 'catalogo'],
      [nome(3), hash(3), 'catalogo']
    ])
    expect(v.asset?.url).toBe(v.asset?.partes?.[0]?.url)
  })

  it('sem hash de alguma parte, a versão não é oferecida', async () => {
    const faltando = { ...todos }
    delete faltando[nome(2)]
    const r = await resumirProjeto(clienteFalso([rel()]), montar(faltando), false)
    expect(r.variantes[0]?.versao).toBeUndefined()
  })

  it('sem hash do zip inteiro, a versão não é oferecida', async () => {
    const r = await resumirProjeto(clienteFalso([rel()]), montar(todos, {}), false)
    expect(r.variantes[0]?.versao).toBeUndefined()
  })

  it('parte faltando na release: a versão não é oferecida', async () => {
    const r = rel()
    r.assets = r.assets.filter((a) => a.nome !== nome(2))
    const res = await resumirProjeto(clienteFalso([r]), montar(todos), false)
    expect(res.variantes[0]?.versao).toBeUndefined()
  })
})
