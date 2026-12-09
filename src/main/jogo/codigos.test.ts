import { describe, expect, it } from 'vitest'
import type { Gpu } from '@shared/hardware'
import {
  CODIGOS,
  codigoComSinal,
  codigoHex,
  diagnosticar,
  type ContextoDiagnostico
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
    expect(
      diagnosticar(1, ctx({ saida: 'no game-dir.txt: run configure.cmd first' }))?.titulo
    ).toMatch(/pasta do jogo/)
    expect(diagnosticar(1, ctx({ saida: 'outra coisa' }))).toBeNull()
  })
})
