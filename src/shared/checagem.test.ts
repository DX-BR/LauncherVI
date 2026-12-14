import { describe, expect, it } from 'vitest'
import {
  avaliarPc,
  comGpuAlta,
  contarRuins,
  lerPagingFiles,
  lerPlanoEnergia,
  overlaysAbertos,
  paginacaoFixaMb,
  temGpuAlta,
  tipoPaginacao,
  unidadesPaginacao,
  type ItemChecagem,
  type LeituraPc
} from './checagem'

describe('lerPagingFiles', () => {
  it('lê o "?:\\pagefile.sys" (todos os discos, gerenciada pelo Windows)', () => {
    const a = lerPagingFiles(['?:\\pagefile.sys'])
    expect(a).toEqual([{ caminho: '?:\\pagefile.sys', minMb: null, maxMb: null }])
    expect(tipoPaginacao(a)).toBe('sistema')
    expect(unidadesPaginacao(a, 'C:')).toEqual(['C:'])
  })

  it('lê vários discos gerenciados ("0 0"), como neste PC em 14/12/2026', () => {
    const a = lerPagingFiles(['c:\\pagefile.sys 0 0', 'd:\\pagefile.sys 0 0'])
    expect(a.map((x) => x.caminho)).toEqual(['c:\\pagefile.sys', 'd:\\pagefile.sys'])
    expect(tipoPaginacao(a)).toBe('sistema')
    expect(unidadesPaginacao(a, 'C:')).toEqual(['C:', 'D:'])
  })

  it('separa o caminho com espaço dos tamanhos', () => {
    const a = lerPagingFiles(['E:\\Minha Pasta\\pagefile.sys 4096 16384', ''])
    expect(a).toEqual([{ caminho: 'E:\\Minha Pasta\\pagefile.sys', minMb: 4096, maxMb: 16384 }])
    expect(tipoPaginacao(a)).toBe('fixa')
    expect(paginacaoFixaMb(a)).toBe(16384)
  })

  it('soma os tamanhos fixos de vários discos', () => {
    const a = lerPagingFiles(['C:\\pagefile.sys 1024 8192', 'D:\\pagefile.sys 2048 8192'])
    expect(tipoPaginacao(a)).toBe('fixa')
    expect(paginacaoFixaMb(a)).toBe(16384)
    expect(unidadesPaginacao(a, 'C:')).toEqual([])
  })

  it('sem nenhuma entrada, a paginação está desligada', () => {
    expect(tipoPaginacao(lerPagingFiles([]))).toBe('nenhuma')
    expect(tipoPaginacao(lerPagingFiles(['  ']))).toBe('nenhuma')
  })

  it('caminho sem tamanhos é gerenciado pelo Windows naquele disco', () => {
    const a = lerPagingFiles(['D:\\pagefile.sys'])
    expect(tipoPaginacao(a)).toBe('sistema')
    expect(unidadesPaginacao(a, 'C:')).toEqual(['D:'])
  })
})

describe('lerPlanoEnergia', () => {
  it('lê GUID e nome no Windows em português', () => {
    expect(
      lerPlanoEnergia(
        'GUID do Esquema de Energia: 381b4222-f694-41f0-9685-ff5bb260df2e  (Equilibrado)'
      )
    ).toEqual({ guid: '381b4222-f694-41f0-9685-ff5bb260df2e', nome: 'Equilibrado' })
  })
  it('lê em inglês e sem nome', () => {
    expect(
      lerPlanoEnergia('Power Scheme GUID: 8C5E7FDA-E8BF-4A96-9A85-A6E23A8C635C  (High performance)')
    ).toEqual({ guid: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', nome: 'High performance' })
    expect(lerPlanoEnergia('x 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c').nome).toBeNull()
    expect(lerPlanoEnergia('')).toEqual({ guid: null, nome: null })
  })
})

describe('preferência de GPU', () => {
  it('reconhece GpuPreference=2 entre outras opções', () => {
    expect(temGpuAlta('GpuPreference=2;')).toBe(true)
    expect(temGpuAlta('SwapEffectUpgradeEnable=1;GpuPreference=2;')).toBe(true)
    expect(temGpuAlta('GpuPreference=1;')).toBe(false)
    expect(temGpuAlta('AppStatus=0;')).toBe(false)
    expect(temGpuAlta(undefined)).toBe(false)
  })
  it('troca ou acrescenta sem perder as outras opções', () => {
    expect(comGpuAlta(undefined)).toBe('GpuPreference=2;')
    expect(comGpuAlta('GpuPreference=1;')).toBe('GpuPreference=2;')
    expect(comGpuAlta('SwapEffectUpgradeEnable=1;GpuPreference=0;')).toBe(
      'SwapEffectUpgradeEnable=1;GpuPreference=2;'
    )
    expect(comGpuAlta('AppStatus=0;')).toBe('AppStatus=0;GpuPreference=2;')
    expect(comGpuAlta('AppStatus=0')).toBe('AppStatus=0;GpuPreference=2;')
  })
})

describe('overlaysAbertos', () => {
  it('acha pelo nome do processo, sem repetir', () => {
    expect(
      overlaysAbertos(['explorer', 'RTSS', 'reWASD', 'reWASDEngine', 'MSIAfterburner'])
    ).toEqual(['MSI Afterburner', 'RivaTuner Statistics Server', 'reWASD'])
    expect(overlaysAbertos(['chrome', 'Discord'])).toEqual([])
  })
})

function leitura(extra: Partial<LeituraPc> = {}): LeituraPc {
  return {
    feitaEm: '2026-12-14T12:00:00.000Z',
    ramGb: 32,
    paginacao: {
      arquivos: lerPagingFiles(['?:\\pagefile.sys']),
      limiteGb: 40,
      livreGb: 200
    },
    hags: 2,
    placas: 1,
    exes: { total: 4, semPreferencia: [] },
    gameBarGravando: false,
    energia: { guid: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', nome: 'Alto desempenho' },
    nucleos: 6,
    threads: 12,
    overlays: [],
    driver: { nome: 'NVIDIA GeForce RTX 3060', versao: '32.0.16.2140', data: '2026-11-20' },
    discos: [{ unidade: 'D:', usos: ['jogo', 'projetos'], tipo: 'ssd', livreGb: 300 }],
    ram: { mts: 3200, configuradaMts: 3200 },
    reiniciar: [],
    ...extra
  }
}

const AGORA = new Date('2026-12-14T12:00:00Z')
const item = (itens: ItemChecagem[], id: string): ItemChecagem => itens.find((i) => i.id === id)!

describe('avaliarPc', () => {
  it('PC bem configurado: nada ruim nem aviso', () => {
    const itens = avaliarPc(leitura(), undefined, AGORA)
    expect(itens.filter((i) => i.estado === 'ruim' || i.estado === 'aviso')).toEqual([])
    expect(item(itens, 'disco:D:').titulo).toBe('Disco D: (jogo e projetos)')
    expect(item(itens, 'paginacao').detalhe).toContain('40 GB')
  })

  it('paginação desligada é ruim e oferece a correção com administrador e reinício', () => {
    const itens = avaliarPc(
      leitura({ paginacao: { arquivos: [], limiteGb: 16, livreGb: null } }),
      undefined,
      AGORA
    )
    const p = item(itens, 'paginacao')
    expect(p.estado).toBe('ruim')
    expect(p.correcao).toMatchObject({ id: 'paginacao', admin: true, reinicio: true })
    expect(contarRuins(itens)).toBe(1)
  })

  it('paginação fixa: ruim abaixo de 36 GB de limite, ok acima', () => {
    const fixa = lerPagingFiles(['C:\\pagefile.sys 4096 4096'])
    expect(
      item(
        avaliarPc(
          leitura({ ramGb: 16, paginacao: { arquivos: fixa, limiteGb: 20, livreGb: null } })
        ),
        'paginacao'
      ).estado
    ).toBe('ruim')
    const grande = lerPagingFiles(['C:\\pagefile.sys 16384 32768'])
    expect(
      item(
        avaliarPc(leitura({ paginacao: { arquivos: grande, limiteGb: 48, livreGb: null } })),
        'paginacao'
      ).estado
    ).toBe('ok')
  })

  it('paginação gerenciada com pouco espaço livre é aviso, sem correção automática', () => {
    const p = item(
      avaliarPc(
        leitura({
          paginacao: { arquivos: lerPagingFiles(['?:\\pagefile.sys']), limiteGb: 30, livreGb: 12 }
        })
      ),
      'paginacao'
    )
    expect(p.estado).toBe('aviso')
    expect(p.correcao).toBeUndefined()
    expect(p.detalhe).toContain('12 GB')
  })

  it('disco: HD é aviso, pouco espaço é aviso e quase cheio é ruim', () => {
    const d = (disco: LeituraPc['discos'][number]) =>
      item(avaliarPc(leitura({ discos: [disco] })), `disco:${disco.unidade}`).estado
    expect(d({ unidade: 'E:', usos: ['jogo'], tipo: 'hd', livreGb: 500 })).toBe('aviso')
    expect(d({ unidade: 'E:', usos: ['jogo'], tipo: 'ssd', livreGb: 15 })).toBe('aviso')
    expect(d({ unidade: 'E:', usos: ['jogo'], tipo: 'hd', livreGb: 3 })).toBe('ruim')
    expect(d({ unidade: 'E:', usos: ['jogo'], tipo: null, livreGb: 100 })).toBe('info')
  })

  it('HAGS desligado ou no padrão oferece ligar (admin + reinício)', () => {
    expect(item(avaliarPc(leitura({ hags: 1 })), 'hags')).toMatchObject({
      estado: 'aviso',
      correcao: { id: 'hags', admin: true, reinicio: true }
    })
    expect(item(avaliarPc(leitura({ hags: null })), 'hags').estado).toBe('info')
  })

  it('GPU dos exes só importa com duas placas', () => {
    const semPref = { total: 3, semPreferencia: ['C:\\a\\bin\\larp.exe'] }
    expect(item(avaliarPc(leitura({ exes: semPref })), 'gpuExe').estado).toBe('ok')
    const notebook = item(avaliarPc(leitura({ placas: 2, exes: semPref })), 'gpuExe')
    expect(notebook).toMatchObject({ estado: 'aviso', correcao: { id: 'gpuExe', admin: false } })
    expect(notebook.detalhe).toContain('1 de 3')
    expect(
      item(avaliarPc(leitura({ placas: 2, exes: { total: 0, semPreferencia: [] } })), 'gpuExe')
        .estado
    ).toBe('info')
  })

  it('plano de energia pelo GUID', () => {
    const plano = (guid: string) =>
      item(avaliarPc(leitura({ energia: { guid, nome: 'x' } })), 'energia')
    expect(plano('381b4222-f694-41f0-9685-ff5bb260df2e')).toMatchObject({
      estado: 'aviso',
      correcao: { id: 'energia', admin: false, reinicio: false }
    })
    expect(plano('a1841308-3541-4fab-bc81-f71556f20b4a').estado).toBe('ruim')
    expect(plano('e9a42b02-d5df-448d-aa00-03f14749eb61').estado).toBe('ok')
    expect(plano('11111111-2222-3333-4444-555555555555').estado).toBe('info')
  })

  it('Game Bar, overlays, driver, SMT e RAM', () => {
    const itens = avaliarPc(
      leitura({
        gameBarGravando: true,
        overlays: ['MSI Afterburner', 'reWASD'],
        driver: { nome: 'AMD Radeon RX 7600', versao: '1', data: '2026-01-10' },
        nucleos: 4,
        threads: 4,
        ram: { mts: 3600, configuradaMts: 2133 }
      }),
      undefined,
      AGORA
    )
    expect(item(itens, 'gameBar').correcao?.id).toBe('gameBar')
    expect(item(itens, 'overlays')).toMatchObject({ estado: 'aviso' })
    expect(item(itens, 'overlays').detalhe).toContain('MSI Afterburner e reWASD')
    expect(item(itens, 'driver').estado).toBe('aviso')
    expect(item(itens, 'driver').detalhe).toContain('10/01/2026')
    expect(item(itens, 'smt').estado).toBe('info')
    expect(item(itens, 'ram').estado).toBe('aviso')
    expect(item(itens, 'rebar').estado).toBe('info')
  })

  it('marca o que já foi corrigido e espera reiniciar', () => {
    const itens = avaliarPc(leitura({ reiniciar: ['hags'] }))
    expect(item(itens, 'hags').reiniciar).toBe(true)
    expect(item(itens, 'paginacao').reiniciar).toBeUndefined()
  })
})
