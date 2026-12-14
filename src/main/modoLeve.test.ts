import { constants, getPriority, setPriority } from 'node:os'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ModoLeve, criarPrioridadeWindows, type AcaoSistema } from './modoLeve'

function criar(sistema?: (acao: AcaoSistema, pids: number[]) => Promise<void>): {
  modo: ModoLeve
  prioridades: string[]
  chamadas: string[]
  avisos: boolean[]
  linhas: string[]
} {
  const prioridades: string[] = []
  const chamadas: string[] = []
  const avisos: boolean[] = []
  const linhas: string[] = []
  const modo = new ModoLeve({
    processos: () => [
      { pid: 10, principal: true },
      { pid: 20, principal: false }
    ],
    prioridade: (pid, nivel) => prioridades.push(`${pid}:${nivel}`),
    sistema:
      sistema ??
      (async (acao, pids) => {
        chamadas.push(`${acao} ${pids.join(',')}`)
      }),
    aoMudar: (leve) => avisos.push(leve),
    medir: () => ({ cpu: 1.25, ramMb: 180.4 }),
    registrar: (l) => linhas.push(l),
    esperaMs: 3000,
    medirDepoisMs: 30000
  })
  return { modo, prioridades, chamadas, avisos, linhas }
}

describe('ModoLeve', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('fica leve só depois da espera sem foco, com o jogo aberto', async () => {
    const t = criar()
    t.modo.definirJanela({ focada: false, minimizada: false })
    expect(t.modo.leve).toBe(false) // sem jogo, nada
    t.modo.definirJogando(true)
    vi.advanceTimersByTime(2999)
    expect(t.modo.leve).toBe(false)
    vi.advanceTimersByTime(1)
    await t.modo.ocioso()
    expect(t.modo.leve).toBe(true)
    expect(t.prioridades).toEqual(['10:abaixo', '20:baixa'])
    expect(t.chamadas).toEqual(['leve 10,20'])
    expect(t.avisos).toEqual([true])
    expect(t.linhas).toEqual(['leve: antes CPU 1.3% RAM 180 MB'])
    vi.advanceTimersByTime(30000)
    expect(t.linhas.at(-1)).toBe('leve: depois CPU 1.3% RAM 180 MB')
  })

  it('alt+tab rápido não deixa leve', () => {
    const t = criar()
    t.modo.definirJogando(true)
    t.modo.definirJanela({ focada: false, minimizada: false })
    vi.advanceTimersByTime(1500)
    t.modo.definirJanela({ focada: true, minimizada: false })
    vi.advanceTimersByTime(5000)
    expect(t.modo.leve).toBe(false)
    expect(t.avisos).toEqual([])
  })

  it('volta ao normal quando a janela ganha foco e de novo quando o jogo fecha', async () => {
    const t = criar()
    t.modo.definirJogando(true)
    t.modo.definirJanela({ focada: false, minimizada: false })
    vi.advanceTimersByTime(3000)
    t.modo.definirJanela({ focada: true, minimizada: false })
    await t.modo.ocioso()
    expect(t.modo.leve).toBe(false)
    expect(t.prioridades.slice(-2)).toEqual(['10:normal', '20:normal'])
    expect(t.chamadas).toEqual(['leve 10,20', 'normal 10,20'])
    expect(t.avisos).toEqual([true, false])

    t.modo.definirJanela({ focada: false, minimizada: false })
    vi.advanceTimersByTime(3000)
    expect(t.modo.leve).toBe(true)
    t.modo.definirJogando(false)
    expect(t.modo.leve).toBe(false)
    expect(t.avisos).toEqual([true, false, true, false])
    // A medida de "depois" não sai mais depois de voltar.
    const linhas = t.linhas.length
    vi.advanceTimersByTime(60000)
    expect(t.linhas.length).toBe(linhas)
  })

  it('minimizado devolve a memória uma vez por minimização', async () => {
    const t = criar()
    t.modo.definirJogando(true)
    t.modo.definirJanela({ focada: false, minimizada: true })
    vi.advanceTimersByTime(3000)
    await t.modo.ocioso()
    expect(t.chamadas).toEqual(['leve 10,20', 'aparar 10,20'])
    t.modo.definirJanela({ focada: false, minimizada: true })
    await t.modo.ocioso()
    expect(t.chamadas).toHaveLength(2)
    // Restaurada sem foco (continua leve) e minimizada de novo: apara outra vez.
    t.modo.definirJanela({ focada: false, minimizada: false })
    t.modo.definirJanela({ focada: false, minimizada: true })
    await t.modo.ocioso()
    expect(t.chamadas).toEqual(['leve 10,20', 'aparar 10,20', 'aparar 10,20'])
    expect(t.modo.leve).toBe(true)
  })

  it('já leve, minimizar apara sem esperar', async () => {
    const t = criar()
    t.modo.definirJogando(true)
    t.modo.definirJanela({ focada: false, minimizada: false })
    vi.advanceTimersByTime(3000)
    t.modo.definirJanela({ focada: false, minimizada: true })
    await t.modo.ocioso()
    expect(t.chamadas).toEqual(['leve 10,20', 'aparar 10,20'])
  })

  it('desligado em Configurações, não faz nada; desligar no meio volta ao normal', () => {
    const t = criar()
    t.modo.definirAtivo(false)
    t.modo.definirJogando(true)
    t.modo.definirJanela({ focada: false, minimizada: true })
    vi.advanceTimersByTime(10000)
    expect(t.modo.leve).toBe(false)
    t.modo.definirAtivo(true)
    vi.advanceTimersByTime(3000)
    expect(t.modo.leve).toBe(true)
    t.modo.definirAtivo(false)
    expect(t.modo.leve).toBe(false)
    expect(t.avisos).toEqual([true, false])
  })

  it('falha do Windows só vai para o log', async () => {
    const t = criar(() => Promise.reject(new Error('sem acesso')))
    t.modo.definirJogando(true)
    t.modo.definirJanela({ focada: false, minimizada: false })
    vi.advanceTimersByTime(3000)
    await t.modo.ocioso()
    expect(t.modo.leve).toBe(true)
    expect(t.linhas).toContain('leve: falhou (sem acesso)')
  })

  it('processo que já saiu não atrapalha a prioridade dos outros', () => {
    const prioridades: number[] = []
    const modo = new ModoLeve({
      processos: () => [
        { pid: 1, principal: true },
        { pid: 2, principal: false }
      ],
      prioridade: (pid) => {
        if (pid === 1) throw new Error('ESRCH')
        prioridades.push(pid)
      },
      sistema: async () => undefined,
      aoMudar: () => undefined,
      medir: () => ({ cpu: 0, ramMb: 0 }),
      registrar: () => undefined,
      esperaMs: 10
    })
    modo.definirJogando(true)
    modo.definirJanela({ focada: false, minimizada: false })
    vi.advanceTimersByTime(10)
    expect(modo.leve).toBe(true)
    expect(prioridades).toEqual([2])
  })
})

describe('criarPrioridadeWindows', () => {
  // O runner do GitHub não deixa o processo mudar de prioridade (fica em 0 ou já em 10): só local.
  it.skipIf(!!process.env['CI'])(
    'baixa a prioridade e devolve a que o processo tinha antes',
    () => {
      const prioridade = criarPrioridadeWindows()
      const antes = getPriority(process.pid)
      prioridade(process.pid, 'abaixo')
      expect(getPriority(process.pid)).toBe(constants.priority.PRIORITY_BELOW_NORMAL)
      prioridade(process.pid, 'abaixo') // de novo: não guarda a baixada como original
      prioridade(process.pid, 'normal')
      expect(getPriority(process.pid)).toBe(antes)
    }
  )

  it('não devolve uma prioridade abaixo da normal (a que o Chromium põe sem foco)', () => {
    const prioridade = criarPrioridadeWindows()
    const antes = getPriority(process.pid)
    try {
      setPriority(process.pid, constants.priority.PRIORITY_BELOW_NORMAL)
      prioridade(process.pid, 'baixa')
      prioridade(process.pid, 'normal')
      expect(getPriority(process.pid)).toBe(constants.priority.PRIORITY_NORMAL)
    } finally {
      setPriority(process.pid, antes)
    }
  })
})
