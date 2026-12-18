import { describe, expect, it } from 'vitest'
import { carregarCatalogo, validarCatalogo } from './catalog'
import catalogoEmbutido from '../../catalog/projects.json'

// Nomes reais de assets das releases, coletados em 09/12/2026.
// Servem para garantir que as regex do catálogo pegam o arquivo certo e só ele.
const ASSETS_REAIS: Record<string, string[]> = {
  larpcity: [
    'larp-v1.3.0-windows-FULL.zip',
    'larp-v1.3.0-windows-UPDATE.zip',
    'larp-v1.3.0-amd-windows-amd-FULL.zip',
    'larp-v1.3.0-amd-windows-amd-UPDATE.zip',
    'larp-v1.3.0-linux-linux-FULL.zip',
    'larp-v1.3.0-linux-linux-UPDATE.zip',
    'larp-v1.3.1-arc-rc.2-windows-arc-FULL.zip',
    'larp-v1.3.1-arc-rc.2-windows-arc-UPDATE.zip',
    'larp-v1.3.1-rc.3-test1-windows-nvidia-UPDATE.zip',
    'SHA256SUMS.txt'
  ],
  delusion: [
    'DelusionFix.zip',
    'DelusionFix8GB.zip',
    'LarpGpuFixer.exe',
    'Delusion.zip',
    'Delusion.zip.sha256'
  ],
  dilih: ['Larp-dilih-1.2.4.3.zip'],
  vodka: ['vodka-win64.zip', 'SHA256SUMS.txt'],
  clancy: ['Clancy-1.6.2.zip', 'Clancy-1.6.2.zip.sha256'],
  // O nome do zip não muda entre versões (a 1.0.7 ainda sai como bandaid-20261208.zip).
  bandaid: ['bandaid-20261208.zip'],
  // Coletados em 10/12/2026 (neo-t1 a neo-t5; a t1 só tem NVIDIA).
  'larpcity-neo': [
    'larpcity-neo-t1-windows-nvidia-FULL.zip',
    'larpcity-neo-t5-windows-amd-FULL.zip',
    'larpcity-neo-t5-windows-nvidia-FULL.zip',
    'sha256-amd.txt',
    'sha256.txt'
  ],
  // Coletados em 10/12/2026: todas as releases (estáveis, rc e test) trazem só estes dois.
  minixs: ['MiniXS.exe', 'MiniXS.exe.sha256'],
  // Coletados em 13/12/2026 (a StivenLarp v1.x é a versão antiga, com outro núcleo).
  stivenlvdk: [
    'StivenLVDK-v3.7.zip',
    'StivenLVDK-update-v3.7.zip',
    'StivenLVDK-v2.0.zip',
    'StivenLVDK-update-v2.0.zip',
    'StivenLarp-v1.6.zip',
    'StivenLarp-update-v1.6.zip'
  ],
  'vodka-rdna': ['vodka-rdna-win64.zip', 'SHA256SUMS.txt'],
  // Coletados em 17/12/2026 (v0.6.0 a v0.6.3; no gtahub.st o zip da v0.6.3 vem em 3 partes .001-.003).
  'larp-more-better': [
    'larp-more-better-v0.6.3-universal.zip',
    'larp-more-better-v0.6.3-universal.zip.001',
    'larp-more-better-v0.6.3-universal.zip.002',
    'larp-more-better-v0.6.3-SHA256SUMS.txt',
    'larp-more-better-v0.6.2-source-a712fff.zip',
    'larp-more-better-v0.6.2-launcher-source-ea31960.zip',
    'larp-more-better-v0.6.0-shaders-universal.zip.001'
  ],
  // Coletados em 17/12/2026 (V4.8, V5, V5.1, V5.2 e V5-1).
  gimzzylarp: [
    'GimzzyLarpV5-1.zip',
    'GimzzyLarpV5.zip',
    'GimzzyLarpV5.1.zip',
    'GimzzyLarpV4.8.zip'
  ],
  // Coletados em 18/12/2026 (v0.3.1-test.46: o zip e o instalador .exe, que não pode casar).
  kelvaroq: ['Kelvaroq-0.3.1-test.46-windows-x64.zip', 'KelvaroqSetup-0.3.1-test.46.exe'],
  // Coletados em 13/12/2026 (v0.1.0 e v0.1.1).
  // Coletados em 13/12/2026: cada placa sai numa release própria (v1.1.0, v1.1.0-amd, v1.1.0-rx580).
  aura: [
    'AURA-v1.1.0-NVIDIA-windows.zip',
    'AURA-v1.1.0-AMD-windows.zip',
    'AURA-RX580-v1.1.0-windows.zip',
    'AURA-v1.0.3-windows-FULL.zip',
    'AURA-v1.0.3-windows-UPDATE.zip',
    'AURA-v1.0.3-amd-EXPERIMENTAL-windows.zip',
    'AURA-v1.0.3-amd-EXPERIMENTAL-UPDATE.zip',
    'AURA-RX580-v1.0.2-EXPERIMENTAL-windows.zip',
    'AURA-my-setup-windows.zip',
    'SHA256SUMS.txt',
    'amd-SHA256SUMS.txt',
    'rx580-SHA256SUMS.txt',
    'my-setup-SHA256SUMS.txt'
  ],
  // As releases antigas (larp-amd-fix-*) tinham outro formato (larp.exe e launch.ps1 soltos).
  'larp-amd': [
    'larp-amd-4.7.3.zip',
    'larp-amd-4.6.zip',
    'larp-amd-fix-4.5.1.zip',
    'larp-amd-fix-4.3-test1.zip',
    'larp.exe',
    'launch.ps1',
    'options.ini'
  ]
}

// Qual asset cada variante deve escolher (pacote completo e, se houver, atualização).
const ESPERADO: Record<string, Record<string, { completo: string[]; atualizacao?: string[] }>> = {
  larpcity: {
    nvidia: {
      completo: ['larp-v1.3.0-windows-FULL.zip'],
      atualizacao: [
        'larp-v1.3.0-windows-UPDATE.zip',
        'larp-v1.3.1-rc.3-test1-windows-nvidia-UPDATE.zip'
      ]
    },
    amd: {
      completo: ['larp-v1.3.0-amd-windows-amd-FULL.zip'],
      atualizacao: ['larp-v1.3.0-amd-windows-amd-UPDATE.zip']
    },
    arc: {
      completo: ['larp-v1.3.1-arc-rc.2-windows-arc-FULL.zip'],
      atualizacao: ['larp-v1.3.1-arc-rc.2-windows-arc-UPDATE.zip']
    }
  },
  delusion: {
    padrao: { completo: ['DelusionFix.zip', 'Delusion.zip'] },
    '8gb': { completo: ['DelusionFix8GB.zip'] }
  },
  dilih: { padrao: { completo: ['Larp-dilih-1.2.4.3.zip'] } },
  vodka: { padrao: { completo: ['vodka-win64.zip'] } },
  clancy: { padrao: { completo: ['Clancy-1.6.2.zip'] } },
  bandaid: { padrao: { completo: ['bandaid-20261208.zip'] } },
  'larpcity-neo': {
    nvidia: {
      completo: [
        'larpcity-neo-t1-windows-nvidia-FULL.zip',
        'larpcity-neo-t5-windows-nvidia-FULL.zip'
      ]
    },
    amd: { completo: ['larpcity-neo-t5-windows-amd-FULL.zip'] }
  },
  minixs: { padrao: { completo: ['MiniXS.exe'] } },
  stivenlvdk: { padrao: { completo: ['StivenLVDK-v3.7.zip', 'StivenLVDK-v2.0.zip'] } },
  'vodka-rdna': { padrao: { completo: ['vodka-rdna-win64.zip'] } },
  'larp-amd': { padrao: { completo: ['larp-amd-4.7.3.zip', 'larp-amd-4.6.zip'] } },
  'larp-more-better': { padrao: { completo: ['larp-more-better-v0.6.3-universal.zip'] } },
  gimzzylarp: {
    padrao: {
      completo: [
        'GimzzyLarpV5-1.zip',
        'GimzzyLarpV5.zip',
        'GimzzyLarpV5.1.zip',
        'GimzzyLarpV4.8.zip'
      ]
    }
  },
  kelvaroq: { padrao: { completo: ['Kelvaroq-0.3.1-test.46-windows-x64.zip'] } },
  aura: {
    nvidia: { completo: ['AURA-v1.1.0-NVIDIA-windows.zip', 'AURA-v1.0.3-windows-FULL.zip'] },
    amd: { completo: ['AURA-v1.1.0-AMD-windows.zip', 'AURA-v1.0.3-amd-EXPERIMENTAL-windows.zip'] },
    rx580: {
      completo: ['AURA-RX580-v1.1.0-windows.zip', 'AURA-RX580-v1.0.2-EXPERIMENTAL-windows.zip']
    }
  }
}

const casam = (regex: string, nomes: string[]): string[] =>
  nomes.filter((n) => new RegExp(regex).test(n))

describe('catálogo embutido', () => {
  const catalogo = carregarCatalogo()

  it('é válido e tem os 15 projetos', () => {
    expect(catalogo.projetos.map((p) => p.id)).toEqual([
      'larpcity',
      'delusion',
      'dilih',
      'vodka',
      'clancy',
      'bandaid',
      'larpcity-neo',
      'minixs',
      'stivenlvdk',
      'vodka-rdna',
      'larp-amd',
      'aura',
      'larp-more-better',
      'gimzzylarp',
      'kelvaroq'
    ])
    expect(catalogo.projetos.filter((p) => p.experimental).map((p) => p.id)).toEqual([
      'larpcity-neo',
      'vodka-rdna',
      'aura',
      'gimzzylarp',
      'kelvaroq'
    ])
  })

  it('aponta os links para o próprio repo', () => {
    for (const p of catalogo.projetos) {
      const base = p.fonte?.url ?? 'https://github.com'
      expect(p.links.repo).toBe(`${base}/${p.repo}`)
      expect(p.links.releases).toBe(`${base}/${p.repo}/releases`)
    }
  })

  for (const p of catalogoEmbutido.projetos) {
    describe(p.nome, () => {
      const nomes = ASSETS_REAIS[p.id] ?? []

      for (const v of p.variantes) {
        it(`variante ${v.id} escolhe só o asset certo`, () => {
          const esperado = ESPERADO[p.id]?.[v.id]
          expect(esperado, 'faltou o caso de teste desta variante').toBeDefined()
          expect(casam(v.asset, nomes)).toEqual(esperado!.completo)
          if ('assetAtualizacao' in v && v.assetAtualizacao) {
            expect(casam(v.assetAtualizacao, nomes)).toEqual(esperado!.atualizacao)
          }
        })
      }

      if ('checksum' in p && p.checksum) {
        it('reconhece o arquivo de hashes', () => {
          expect(casam(p.checksum.arquivo, nomes).length).toBeGreaterThan(0)
        })
      }
    })
  }
})

describe('validarCatalogo', () => {
  const base = () =>
    structuredClone(catalogoEmbutido) as { versao: number; projetos: Record<string, unknown>[] }

  it('recusa regex inválida', () => {
    const c = base()
    ;(c.projetos[0]!['variantes'] as Record<string, unknown>[])[0]!['asset'] = '([a-'
    expect(() => validarCatalogo(c)).toThrow(/expressão regular inválida/)
  })

  it('aceita o espelho Gitea do LarpCity e recusa espelho com caminho ou sem https', () => {
    expect(carregarCatalogo().projetos.find((p) => p.id === 'larpcity')?.espelho).toEqual({
      tipo: 'gitea',
      url: 'https://git.larpcity.xyz',
      repo: 'larpcity/larp'
    })
    for (const url of [
      'https://git.larpcity.xyz/',
      'https://git.larpcity.xyz/x',
      'http://git.larpcity.xyz'
    ]) {
      const c = base()
      c.projetos[0]!['espelho'] = { tipo: 'gitea', url, repo: 'larpcity/larp' }
      expect(() => validarCatalogo(c), url).toThrow(/Catálogo inválido/)
    }
  })

  it('projeto de servidor Gitea: fonte precisa de hashes SHA-256 válidos e não tem espelho', () => {
    const gimzzy = (c: { projetos: Record<string, unknown>[] }) =>
      c.projetos.find((p) => p['id'] === 'gimzzylarp')!
    expect(gimzzy(base())['fonte']).toEqual({ tipo: 'gitea', url: 'https://git.gtahub.st' })

    const semHash = base()
    delete gimzzy(semHash)['hashes']
    expect(() => validarCatalogo(semHash)).toThrow(/pelo menos uma versão com hash/)

    const hashRuim = base()
    gimzzy(hashRuim)['hashes'] = { 'V5-1': { 'GimzzyLarpV5-1.zip': 'ABC' } }
    expect(() => validarCatalogo(hashRuim)).toThrow(/SHA-256/)

    const comEspelho = base()
    gimzzy(comEspelho)['espelho'] = {
      tipo: 'gitea',
      url: 'https://git.larpcity.xyz',
      repo: 'gimzzy/GimzzyLarp'
    }
    expect(() => validarCatalogo(comEspelho)).toThrow(/não tem espelho/)

    const caminho = base()
    gimzzy(caminho)['fonte'] = { tipo: 'gitea', url: 'https://git.gtahub.st/gimzzy' }
    expect(() => validarCatalogo(caminho)).toThrow(/Catálogo inválido/)
  })

  it('recusa id de projeto repetido', () => {
    const c = base()
    c.projetos[1]!['id'] = c.projetos[0]!['id']
    expect(() => validarCatalogo(c)).toThrow(/projeto repetido/)
  })

  it('recusa repo repetido, mesmo com maiúsculas diferentes', () => {
    const c = base()
    c.projetos[1]!['repo'] = String(c.projetos[0]!['repo']).toUpperCase()
    expect(() => validarCatalogo(c)).toThrow(/repo repetido/)
  })

  it('recusa variante repetida', () => {
    const c = base()
    const vs = c.projetos[0]!['variantes'] as Record<string, unknown>[]
    vs[1]!['id'] = vs[0]!['id']
    expect(() => validarCatalogo(c)).toThrow(/variante repetida/)
  })

  it('recusa campo desconhecido e adaptador inexistente', () => {
    const c = base()
    c.projetos[0]!['extra'] = true
    c.projetos[1]!['adaptador'] = 'nao-existe'
    expect(() => validarCatalogo(c)).toThrow(/Catálogo inválido/)
  })

  it('recusa repo fora do formato dono/repositorio e link sem https', () => {
    const c = base()
    c.projetos[0]!['repo'] = 'https://github.com/larpcity/larp'
    ;(c.projetos[1]!['links'] as Record<string, unknown>)['repo'] = 'http://github.com/x/y'
    expect(() => validarCatalogo(c)).toThrow(/dono\/repositorio/)
  })
})
