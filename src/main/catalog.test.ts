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
  // Coletados em 26/12/2026 (v1.2.1 a v1.5-playtest-rc12). A 1.4.0 fica de fora: só ela guardava os saves
  // em %LOCALAPPDATA%\dilih-stable, onde o backup do LauncherVI não olha.
  dilih: [
    'dilih-stable-1.5-RC12.zip',
    'dilih-stable-1.4.2.zip',
    'dilih-stable-1.4.1.zip',
    'dilih-stable-1.4.zip',
    'Larp-dilih-1.3.2.zip',
    'Larp-dilih-1.2.4.3.zip',
    'Larp-dilih-1.2.2-source.zip',
    'SHA256SUMS.txt'
  ],
  vodka: ['vodka-win64.zip', 'SHA256SUMS.txt'],
  // Coletados em 24/12/2026 (1.0.2; o vodka-win64.zip é das versões de antes da 1.0.0).
  'vodka-continued': [
    'vodka-continued-win64.zip',
    'vodka-continued-linux-x86_64.tar.gz',
    'vodka-win64.zip',
    'SHA256SUMS.txt'
  ],
  clancy: ['Clancy-1.6.2.zip', 'Clancy-1.6.2.zip.sha256'],
  // O nome do zip não muda entre versões (a 1.0.7 ainda sai como bandaid-20261208.zip).
  // A 0.0.1 é de 17/12/2026: a numeração recomeçou depois da 1.0.7.
  bandaid: ['Bandaid-0.0.4.zip', 'Bandaid-0.0.1.zip', 'bandaid-20261208.zip'],
  // Coletados em 10/12/2026 (neo-t1 a neo-t5; a t1 só tem NVIDIA).
  'larpcity-neo': [
    'larpcity-neo-t1-windows-nvidia-FULL.zip',
    'larpcity-neo-t5-windows-amd-FULL.zip',
    'larpcity-neo-t5-windows-nvidia-FULL.zip',
    'sha256-amd.txt',
    'sha256.txt'
  ],
  // Coletados em 13/12/2026 e, no git.gtahub.st, em 26/12/2026 (a StivenLarp v1.x é a versão antiga, com
  // outro núcleo).
  stivenlvdk: [
    'StivenLVDK-v4.1.9.zip',
    'StivenLVDK-v4.1.9.zip.sha256.txt',
    'StivenLVDK-update-v4.1.9.zip',
    'StivenLVDK-update-v4.1.9.zip.sha256.txt',
    'StivenLVDK-v3.7.zip',
    'StivenLVDK-update-v3.7.zip',
    'StivenLVDK-v2.0.zip',
    'StivenLVDK-update-v2.0.zip',
    'StivenLarp-v1.6.zip',
    'StivenLarp-update-v1.6.zip'
  ],
  // Coletados em 20/12/2026 (tequila v0.5.1; mothercore v0.3.6.2 e v0.4.0-beta: só exes soltos).
  tequila: ['tequila-win64.zip', 'SHA256SUMS.txt'],
  mothercore: ['mothercore.exe', 'mothercore-launcher.exe'],
  // Coletados em 27/12/2026 (v0.1 a v0.1.4).
  pinga: [
    'PINGA-0.1.5.6.zip',
    'PINGA-0.1.5.5.zip',
    'PINGA-0.1.4.zip',
    'PINGA-0.1.zip',
    'PINGA-0.1-native-source.zip'
  ],
  // Coletados em 30/12/2026 (v1.6.1 e v1.5.1). O `Coroq-windows-x64.zip` é o mesmo pacote repetido.
  coroq: [
    'Coroq-1.6.1-windows-x64.zip',
    'Coroq-1.5.1-windows-x64.zip',
    'Coroq-windows-x64.zip',
    'CoroqSetup.exe',
    'launcher-update-1.5.0-to-1.6.1.zip',
    'SHA256SUMS.txt',
    'changelog.json'
  ],
  // Coletados em 17/12/2026 (v0.6.0 a v0.6.3; no gtahub.st o zip da v0.6.3 vem em 3 partes .001-.003).
  // Os da v0.7.0 à v0.9.0, em 26/12/2026: o `dropin` só tem os arquivos que mudaram.
  'larp-more-better': [
    'LarpMoreBetter-0.9.0-Moonshot.zip',
    'LarpMoreBetter-0.8.1.zip',
    'LarpMoreBetter-0.8.1-dropin-from-0.8.0.zip',
    'LarpMoreBetter-0.8.1.SHA256SUMS.txt',
    'LarpMoreBetter-0.8.0.zip',
    'LarpMoreBetter-0.8.0.zip.001',
    'LarpMoreBetter-0.7.0-hotfix2.zip',
    'LarpMoreBetter-0.7.0-hotfix2-dropin.zip',
    'LarpMoreBetter-0.7.0-experimental.zip',
    'enable-large-pages.ps1',
    'SHA256SUMS.txt',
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
  // Coletados em 19/12/2026 na API do Gitea (v2.6.0: as 4 partes do zip e os avulsos; o launcher, as
  // dependências e o catálogo de motores saem em releases à parte).
  victorybogdy: [
    'victory-bogdy-v2.6.0-windows-x64-x86-64-v3.zip.001',
    'victory-bogdy-v2.6.0-windows-x64-x86-64-v3.zip.002',
    'victory-bogdy-v2.6.0-windows-x64-x86-64-v3.zip.003',
    'victory-bogdy-v2.6.0-windows-x64-x86-64-v3.zip.004',
    'victory-amd.exe',
    'SHA256SUMS.txt',
    'build-info.json',
    'LICENSE',
    'NOTICE.md',
    'SDL3.dll',
    'amd_fidelityfx_upscaler_dx12.dll',
    'VIctoryBogdyLauncher_2.1.0_x64-setup.exe',
    'engine-catalog.json'
  ],
  // Coletados em 26/12/2026 (v1.0.0 a v2.3.0) e 30/12/2026 (v2.4.0 a v3.2.0). Só o motor da 2.1 em
  // diante serve: a 1.2.0 precisa do pacote Runtime à parte e a 2.0.x não abre com qualquer
  // configuração. Da 3.0 em diante o motor é o `Suspect-Classic`; o Native é outro programa.
  victorysuspect: [
    'Suspect-Classic-3.1.0.zip',
    'Suspect-Classic-3.0.0.zip',
    'Suspect-Native-3.2.0.exe',
    'Suspect-Native-3.2.0-source.zip',
    'Suspect-Launcher.exe',
    'Suspect-v3.2.0-source.zip',
    'Suspect-v3.2.0-licenses.zip',
    'VIctory-Suspect-Engine-2.4.0.zip',
    'VIctory-Suspect-Engine-2.3.0.zip',
    'VIctory-Suspect-Engine-2.2.1.zip',
    'VIctory-Suspect-Engine-2.1.0.zip',
    'VIctory-Suspect-Engine-2.0.1.zip',
    'VIctory-Suspect-Engine-2.0.0.zip',
    'VIctory-Suspect-Engine-1.2.0.zip',
    'VIctory-Suspect-Runtime-1.2.0.zip',
    'VIctory-Suspect-v1.2.0.zip',
    'VIctory-Suspect-v2.3.0-source.zip',
    'VIctory-Suspect-v2.3.0-licenses.zip',
    'VIctory-Suspect-Launcher-1.2.0-source.zip',
    'VIctory-Suspect-Launcher.exe',
    'BogdyMenu-1.0.0-suspect-source.zip',
    'README.txt',
    'SHA256SUMS.txt',
    'stable.json',
    'stable.json.sig'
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
  dilih: {
    padrao: {
      completo: [
        'dilih-stable-1.5-RC12.zip',
        'dilih-stable-1.4.2.zip',
        'dilih-stable-1.4.1.zip',
        'Larp-dilih-1.3.2.zip',
        'Larp-dilih-1.2.4.3.zip'
      ]
    }
  },
  vodka: { padrao: { completo: ['vodka-win64.zip'] } },
  'vodka-continued': { padrao: { completo: ['vodka-continued-win64.zip'] } },
  clancy: { padrao: { completo: ['Clancy-1.6.2.zip'] } },
  bandaid: {
    padrao: { completo: ['Bandaid-0.0.4.zip', 'Bandaid-0.0.1.zip', 'bandaid-20261208.zip'] }
  },
  'larpcity-neo': {
    nvidia: {
      completo: [
        'larpcity-neo-t1-windows-nvidia-FULL.zip',
        'larpcity-neo-t5-windows-nvidia-FULL.zip'
      ]
    },
    amd: { completo: ['larpcity-neo-t5-windows-amd-FULL.zip'] }
  },
  stivenlvdk: {
    padrao: { completo: ['StivenLVDK-v4.1.9.zip', 'StivenLVDK-v3.7.zip', 'StivenLVDK-v2.0.zip'] }
  },
  tequila: { padrao: { completo: ['tequila-win64.zip'] } },
  mothercore: { padrao: { completo: ['mothercore.exe'] } },
  pinga: {
    padrao: {
      completo: ['PINGA-0.1.5.6.zip', 'PINGA-0.1.5.5.zip', 'PINGA-0.1.4.zip', 'PINGA-0.1.zip']
    }
  },
  coroq: {
    padrao: { completo: ['Coroq-1.6.1-windows-x64.zip', 'Coroq-1.5.1-windows-x64.zip'] }
  },
  'larp-more-better': {
    padrao: {
      completo: [
        'LarpMoreBetter-0.9.0-Moonshot.zip',
        'LarpMoreBetter-0.8.1.zip',
        'LarpMoreBetter-0.8.0.zip',
        'LarpMoreBetter-0.7.0-hotfix2.zip',
        'LarpMoreBetter-0.7.0-experimental.zip',
        'larp-more-better-v0.6.3-universal.zip'
      ]
    }
  },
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
  victorybogdy: {
    padrao: {
      completo: [1, 2, 3, 4].map((n) => `victory-bogdy-v2.6.0-windows-x64-x86-64-v3.zip.00${n}`)
    }
  },
  victorysuspect: {
    padrao: {
      completo: [
        'Suspect-Classic-3.1.0.zip',
        'Suspect-Classic-3.0.0.zip',
        'VIctory-Suspect-Engine-2.4.0.zip',
        'VIctory-Suspect-Engine-2.3.0.zip',
        'VIctory-Suspect-Engine-2.2.1.zip',
        'VIctory-Suspect-Engine-2.1.0.zip'
      ]
    }
  },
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

  it('é válido e tem os 19 projetos', () => {
    expect(catalogo.projetos.map((p) => p.id)).toEqual([
      'larpcity',
      'delusion',
      'dilih',
      'vodka',
      'vodka-continued',
      'clancy',
      'bandaid',
      'larpcity-neo',
      'stivenlvdk',
      'aura',
      'larp-more-better',
      'gimzzylarp',
      'kelvaroq',
      'victorybogdy',
      'victorysuspect',
      'tequila',
      'mothercore',
      'pinga',
      'coroq'
    ])
    expect(catalogo.projetos.filter((p) => p.experimental).map((p) => p.id)).toEqual([
      'larpcity-neo',
      'aura',
      'gimzzylarp',
      'kelvaroq',
      'victorybogdy',
      'victorysuspect',
      'mothercore',
      'pinga',
      'coroq'
    ])
  })

  it('VIctory Suspect: aceita as versões seguintes do motor, nunca as de antes da 2.1', () => {
    const { asset } = catalogo.projetos.find((p) => p.id === 'victorysuspect')!.variantes[0]!
    const zip = (v: string): string => `VIctory-Suspect-Engine-${v}.zip`
    const classic = (v: string): string => `Suspect-Classic-${v}.zip`
    const aceitas = [
      ...['2.1.0', '2.3.1', '2.10.0'].map(zip),
      ...['3.0.0', '3.10.1', '10.0.0'].map(classic)
    ]
    const recusadas = [
      ...['1.2.0', '1.10.0', '2.0.0', '2.0.10', '2.3.0-source'].map(zip),
      ...['2.0.0', '3.1.0-source'].map(classic),
      'Suspect-Native-3.2.0.zip'
    ]
    expect(casam(asset!, [...aceitas, ...recusadas])).toEqual(aceitas)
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
          expect(
            casam(((v as { asset?: string }).asset ?? (v as { partes?: string }).partes)!, nomes)
          ).toEqual(esperado!.completo)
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

  it('aceita o espelho Gitea do larp-more-better e recusa espelho com caminho ou sem https', () => {
    const comEspelho = (c: { projetos: Record<string, unknown>[] }) =>
      c.projetos.find((p) => p['id'] === 'larp-more-better')!
    expect(comEspelho(base())['espelho']).toEqual({
      tipo: 'gitea',
      url: 'https://git.gtahub.st',
      repo: 'larp-more-better/larp-more-better'
    })
    for (const url of [
      'https://git.larpcity.xyz/',
      'https://git.larpcity.xyz/x',
      'http://git.larpcity.xyz'
    ]) {
      const c = base()
      comEspelho(c)['espelho'] = { tipo: 'gitea', url, repo: 'larpcity/larp' }
      expect(() => validarCatalogo(c), url).toThrow(/Catálogo inválido/)
    }
  })

  it('variante precisa de asset ou de partes, só um dos dois', () => {
    const variante = (c: { projetos: Record<string, unknown>[] }) =>
      (c.projetos[0]!['variantes'] as Record<string, unknown>[])[0]!

    const partes = base()
    delete variante(partes)['asset']
    variante(partes)['partes'] = '\\.zip\\.\\d{3}$'
    expect(() => validarCatalogo(partes)).not.toThrow()

    const ambos = base()
    variante(ambos)['partes'] = '\\.zip\\.\\d{3}$'
    expect(() => validarCatalogo(ambos)).toThrow(/asset.*partes/)

    const nenhum = base()
    delete variante(nenhum)['asset']
    expect(() => validarCatalogo(nenhum)).toThrow(/asset.*partes/)

    const hashZipRuim = base()
    hashZipRuim.projetos[0]!['hashesZip'] = { v1: { 'a.zip': 'ABC' } }
    expect(() => validarCatalogo(hashZipRuim)).toThrow(/SHA-256/)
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
