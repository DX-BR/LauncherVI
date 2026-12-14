import { describe, expect, it } from 'vitest'
import type { EstadoDownload, FaseDownload } from '@shared/downloads'
import {
  idiomaDoLocal,
  nomeAtalho,
  progressoBarra,
  projetoDoArgumento,
  tarefasJogar
} from './barraTarefas'

const dl = (id: string, fase: FaseDownload, feito = 0, total = 0): EstadoDownload => ({
  id,
  projetoId: id,
  varianteId: 'v',
  tag: 't',
  arquivo: 'a.zip',
  operacao: 'instalar',
  fase,
  feito,
  total
})

describe('projetoDoArgumento', () => {
  it('acha --jogar=<id> entre os argumentos do Electron', () => {
    expect(projetoDoArgumento(['C:\\LauncherVI.exe', '--jogar=larpcity'])).toBe('larpcity')
    expect(
      projetoDoArgumento(['electron.exe', 'D:\\app', '--allow-file-access', '--JOGAR=vodka'])
    ).toBe('vodka')
    expect(projetoDoArgumento(['x.exe', '--jogar=a', '--jogar=b'])).toBe('b')
    expect(projetoDoArgumento(['x.exe'])).toBeNull()
    expect(projetoDoArgumento(['x.exe', '--jogar='])).toBeNull()
    expect(projetoDoArgumento(['x.exe', '--jogar=..\\x'])).toBeNull()
  })
})

describe('progressoBarra', () => {
  it('sem nada em andamento tira a barra', () => {
    expect(progressoBarra([], 0)).toEqual({ valor: -1, modo: 'none' })
    expect(progressoBarra([dl('a', 'concluido'), dl('b', 'cancelado')], 0).modo).toBe('none')
  })

  it('soma as fases: o download vai até 80% e a instalação fecha em 100%', () => {
    expect(progressoBarra([dl('a', 'baixando', 50, 100)], 0)).toEqual({
      valor: 0.4,
      modo: 'normal'
    })
    expect(progressoBarra([dl('a', 'extraindo', 100, 100)], 0).valor).toBeCloseTo(0.95)
    expect(progressoBarra([dl('a', 'instalando')], 0).valor).toBeCloseTo(0.95)
    // Média de dois em andamento.
    expect(
      progressoBarra([dl('a', 'baixando', 0, 100), dl('b', 'baixando', 100, 100)], 0).valor
    ).toBeCloseTo(0.4)
  })

  it('todos pausados ficam em amarelo; um ativo já é normal', () => {
    expect(progressoBarra([dl('a', 'pausado', 10, 100)], 0).modo).toBe('paused')
    expect(progressoBarra([dl('a', 'pausado', 10, 100), dl('b', 'baixando', 1, 100)], 0).modo).toBe(
      'normal'
    )
  })

  it('falha não vista deixa a barra vermelha', () => {
    expect(progressoBarra([dl('a', 'erro')], 1)).toEqual({ valor: 1, modo: 'error' })
    expect(progressoBarra([dl('a', 'erro'), dl('b', 'baixando', 1, 2)], 1)).toEqual({
      valor: 0.4,
      modo: 'error'
    })
    // Já vista: some.
    expect(progressoBarra([dl('a', 'erro')], 0).modo).toBe('none')
  })
})

describe('tarefasJogar', () => {
  const instalados = [
    { id: 'larpcity', nome: 'LarpCity' },
    { id: 'vodka', nome: 'VODKA' },
    { id: 'clancy', nome: 'Clancy' }
  ]
  it('último jogado primeiro, depois os nunca jogados na ordem do catálogo', () => {
    const t = tarefasJogar(
      instalados,
      { clancy: '2026-12-10T10:00:00.000Z', vodka: '2026-12-12T10:00:00.000Z' },
      'pt-BR'
    )
    expect(t.map((x) => x.projetoId)).toEqual(['vodka', 'clancy', 'larpcity'])
    expect(t[0]).toEqual({
      projetoId: 'vodka',
      titulo: 'Jogar VODKA',
      descricao: 'Abre o LauncherVI e inicia VODKA.'
    })
    expect(tarefasJogar(instalados, {}, 'en')[0]?.titulo).toBe('Play LarpCity')
    expect(tarefasJogar([], {}, 'es')).toEqual([])
  })
})

describe('auxiliares', () => {
  it('idioma do Windows e nome do atalho', () => {
    expect(idiomaDoLocal('pt-BR')).toBe('pt-BR')
    expect(idiomaDoLocal('es-419')).toBe('es')
    expect(idiomaDoLocal('de')).toBe('en')
    expect(nomeAtalho('LarpCity: Neo')).toBe('LarpCity Neo - LauncherVI.lnk')
    expect(nomeAtalho('???')).toBe('Projeto - LauncherVI.lnk')
  })
})
