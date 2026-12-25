import { describe, expect, it } from 'vitest'
import type { Gpu } from '@shared/hardware'
import type { Instalacao } from '@shared/instalacoes'
import {
  ajudaDepoisDoCrash,
  CODIGOS,
  codigoComSinal,
  codigoHex,
  diagnosticar,
  type ContextoDiagnostico,
  type FimPartida
} from './codigos'

const gpu = (fabricante: Gpu['fabricante'], vramGb: number, nome = 'Placa'): Gpu => ({
  nome,
  fabricante,
  vramGb,
  driver: null
})

const ctx = (extra: Partial<ContextoDiagnostico> = {}): ContextoDiagnostico => ({
  adaptador: 'larpcity',
  gpu: gpu('nvidia', 12),
  temAjusteNvidia: true,
  ...extra
})

describe('códigos de saída', () => {
  it('converte o DWORD do Windows para o número com sinal dos READMEs', () => {
    expect(codigoComSinal(0x887a0005)).toBe(-2005270523)
    expect(codigoComSinal(0xc0000005)).toBe(-1073741819)
    expect(codigoComSinal(0xc0000409)).toBe(-1073740791)
    expect(codigoComSinal(0x80000003)).toBe(-2147483645)
    expect(codigoComSinal(-2005270523)).toBe(-2005270523)
    expect(codigoComSinal(1)).toBe(1)
    expect(codigoHex(-2005270523)).toBe('0x887A0005')
    expect(codigoHex(1)).toBe('0x00000001')
  })

  it('0 e códigos desconhecidos não têm diagnóstico', () => {
    expect(diagnosticar(0, ctx())).toBeNull()
    expect(diagnosticar(12345, ctx())).toBeNull()
    expect(diagnosticar(78, ctx())).toBeNull() // 78 só significa algo no VODKA
  })

  it('-2005270523 (Device Removed): ajuste NVIDIA, Series S e stream_budget', () => {
    const d = diagnosticar(CODIGOS.deviceRemoved, ctx())
    expect(d?.titulo).toMatch(/Device Removed/)
    expect(d?.correcoes.join('\n')).toMatch(/Ajuste NVIDIA/)
    expect(d?.correcoes.join('\n')).toMatch(/Series S/)
    expect(d?.correcoes.join('\n')).toMatch(/stream_budget = 2500/)
    // AMD com 16 GB: sem ajuste NVIDIA nem Series S.
    const amd = diagnosticar(CODIGOS.deviceRemoved, ctx({ gpu: gpu('amd', 16) }))
    expect(amd?.correcoes.join('\n')).not.toMatch(/NVIDIA|Series S/)
    // Projeto cujo launcher faz o ajuste sozinho.
    const dilih = diagnosticar(
      CODIGOS.deviceRemoved,
      ctx({ adaptador: 'dilih', temAjusteNvidia: false })
    )
    expect(dilih?.correcoes.join('\n')).toMatch(/launcher do projeto/)
    expect(dilih?.correcoes.join('\n')).not.toMatch(/stream_budget/)
  })

  it('-1073741819 em AMD RX 9070 indica o canal AMD de teste e limpar o cache', () => {
    const d = diagnosticar(
      CODIGOS.accessViolation,
      ctx({ gpu: gpu('amd', 16, 'AMD Radeon RX 9070 XT') })
    )
    expect(d?.titulo).toMatch(/Access Violation/)
    expect(d?.correcoes[0]).toMatch(/9060\/9070.*cache/)
  })

  it('-1073740791 (WaterTarget): alto desempenho, Series S e stream_budget = 2000', () => {
    const d = diagnosticar(CODIGOS.stackBuffer, ctx())
    const texto = d?.correcoes.join('\n') ?? ''
    expect(texto).toMatch(/Alto desempenho/)
    expect(texto).toMatch(/stream_budget = 2000/)
    expect(diagnosticar(CODIGOS.stackBuffer, ctx({ adaptador: 'delusion' }))?.correcoes[0]).toMatch(
      /LarpGpuFixer/
    )
  })

  it('-2147483645 usa o deslocamento do crashes.log para escolher a causa', () => {
    const ttpf = diagnosticar(
      CODIGOS.breakpoint,
      ctx({ crashLog: 'assert at game_scarlett_master.exe+0x3e42541' })
    )
    expect(ttpf?.correcoes).toHaveLength(1)
    expect(ttpf?.correcoes[0]).toMatch(/ttdb_graphics\.ttpf/)
    const res = diagnosticar(CODIGOS.breakpoint, ctx({ crashLog: 'x +0x247AF2D' }))
    expect(res?.correcoes[0]).toMatch(/resolution/)
    expect(diagnosticar(CODIGOS.breakpoint, ctx())?.correcoes).toHaveLength(2)
  })

  it('78 no VODKA é GPU não suportada; saída 1 pedindo configure.cmd vira pasta do jogo', () => {
    expect(diagnosticar(78, ctx({ adaptador: 'vodka' }))?.titulo).toMatch(/não suportada/)
    expect(diagnosticar(78, ctx({ adaptador: 'vodka-continued' }))?.explicacao).toMatch(
      /Vodka Continued/
    )
    expect(
      diagnosticar(1, ctx({ saida: 'no game-dir.txt: run configure.cmd first' }))?.titulo
    ).toMatch(/pasta do jogo/)
    expect(diagnosticar(1, ctx({ saida: 'outra coisa' }))).toBeNull()
  })
})

describe('ajuda depois do crash', () => {
  const agora = new Date('2026-12-14T12:00:00Z')
  const inst = (extra: Partial<Instalacao> = {}): Instalacao => ({
    projetoId: 'dilih',
    varianteId: 'padrao',
    tag: 'v2',
    pasta: 'C:\\apps\\dilih\\v2',
    instaladoEm: '2026-12-01T00:00:00Z',
    trocaVersao: { tag: 'v1', varianteId: 'padrao', em: '2026-12-12T12:00:00Z' },
    anterior: { tag: 'v1', pasta: 'C:\\apps\\dilih\\v1', varianteId: 'padrao' },
    ...extra
  })
  const fim = (extra: Partial<FimPartida> = {}): FimPartida => ({
    codigo: CODIGOS.accessViolation,
    codigoDoJogo: true,
    forcado: false,
    marcador: false,
    saida: '',
    inst: inst(),
    anteriorExiste: true,
    agora,
    ...extra
  })

  it('partida que não caiu ou foi fechada à força não tem ajuda', () => {
    expect(ajudaDepoisDoCrash(fim({ codigo: 0 }))).toBeNull()
    expect(ajudaDepoisDoCrash(fim({ codigo: null }))).toBeNull()
    expect(ajudaDepoisDoCrash(fim({ forcado: true, marcador: true }))).toBeNull()
    // Código do launcher do projeto não conta como crash.
    expect(ajudaDepoisDoCrash(fim({ codigoDoJogo: false, codigo: 1 }))).toBeNull()
  })

  it('oferece voltar até 7 dias depois da troca, pela pasta guardada ou baixando', () => {
    expect(ajudaDepoisDoCrash(fim())).toEqual({ voltar: { tag: 'v1', baixar: false } })
    expect(ajudaDepoisDoCrash(fim({ anteriorExiste: false }))?.voltar).toEqual({
      tag: 'v1',
      baixar: true
    })
    // Atualização por cima: sem pasta guardada.
    expect(ajudaDepoisDoCrash(fim({ inst: inst({ anterior: undefined }) }))?.voltar?.baixar).toBe(
      true
    )
    // Pasta guardada de outra versão ou variante não serve.
    const outra = inst({ anterior: { tag: 'v0', pasta: 'C:\\v0' } })
    expect(ajudaDepoisDoCrash(fim({ inst: outra }))?.voltar?.baixar).toBe(true)
    const variante = inst({ anterior: { tag: 'v1', pasta: 'C:\\v1', varianteId: 'amd' } })
    expect(ajudaDepoisDoCrash(fim({ inst: variante }))?.voltar?.baixar).toBe(true)
    // Caiu só pelo marcador do Modo Seguro (launcher do projeto).
    expect(
      ajudaDepoisDoCrash(fim({ codigoDoJogo: false, codigo: 0, marcador: true }))?.voltar
    ).toBeDefined()

    const velha = inst({
      trocaVersao: { tag: 'v1', varianteId: 'padrao', em: '2026-12-06T11:00:00Z' }
    })
    expect(ajudaDepoisDoCrash(fim({ inst: velha }))).toEqual({})
    expect(ajudaDepoisDoCrash(fim({ inst: inst({ trocaVersao: undefined }) }))).toEqual({})
  })

  it('falta de memória e placa parando: memoria, também pelo os error 1455', () => {
    const semTroca = inst({ trocaVersao: undefined })
    expect(ajudaDepoisDoCrash(fim({ codigo: CODIGOS.deviceRemoved, inst: semTroca }))).toEqual({
      memoria: true
    })
    expect(ajudaDepoisDoCrash(fim({ codigo: CODIGOS.deviceHung, inst: semTroca }))).toEqual({
      memoria: true
    })
    expect(
      ajudaDepoisDoCrash(
        fim({
          codigoDoJogo: false,
          codigo: 1,
          saida: 'Error: Os { code: 1455, kind: Uncategorized } (os error 1455)',
          inst: semTroca
        })
      )
    ).toEqual({ memoria: true })
    expect(
      ajudaDepoisDoCrash(fim({ crashLog: 'falhou (os error 1455)', inst: semTroca }))?.memoria
    ).toBe(true)
    expect(ajudaDepoisDoCrash(fim({ inst: semTroca }))?.memoria).toBeUndefined()
  })
})
