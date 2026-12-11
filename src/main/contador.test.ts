import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ContaOnline } from '@shared/contador'
import { Contador } from './contador'

const ID = '0123456789abcdef0123456789abcdef'

function servidorFalso(respostas: Array<unknown | 'falha'>): {
  fetch: typeof fetch
  corpos: Array<Record<string, unknown>>
} {
  const corpos: Array<Record<string, unknown>> = []
  let i = 0
  const f = vi.fn(async (_url: unknown, init?: RequestInit) => {
    corpos.push(JSON.parse(String(init?.body)))
    const r = respostas[Math.min(i++, respostas.length - 1)]
    if (r === 'falha') throw new Error('sem rede')
    return new Response(JSON.stringify(r), { status: 200 })
  })
  return { fetch: f as unknown as typeof fetch, corpos }
}

const conta = (online: number, jogando = 0): ContaOnline => ({ online, jogando, projetos: {} })

describe('Contador', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('avisa ao ligar, a cada intervalo e manda a conta', async () => {
    const s = servidorFalso([conta(1), conta(2)])
    const notificar = vi.fn()
    const c = new Contador({ url: 'https://x/online.php', id: ID, notificar, fetch: s.fetch })
    c.ligar()
    await vi.advanceTimersByTimeAsync(0)
    expect(s.corpos[0]).toEqual({ id: ID, projeto: null, jogando: false })
    expect(notificar).toHaveBeenLastCalledWith(conta(1))
    await vi.advanceTimersByTimeAsync(30_000)
    expect(s.corpos).toHaveLength(2)
    expect(c.conta()).toEqual(conta(2))
    await c.desligar()
  })

  it('avisa na hora quando o jogo abre ou fecha', async () => {
    const s = servidorFalso([conta(1)])
    const c = new Contador({ url: 'u', id: ID, notificar: vi.fn(), fetch: s.fetch })
    c.ligar()
    c.definirJogo('larpcity')
    c.definirJogo('larpcity')
    await vi.advanceTimersByTimeAsync(0)
    expect(s.corpos).toHaveLength(2)
    expect(s.corpos[1]).toEqual({ id: ID, projeto: 'larpcity', jogando: true })
    await c.desligar()
  })

  it('manda "saí" ao desligar e avisa a tela com null', async () => {
    const s = servidorFalso([conta(1)])
    const notificar = vi.fn()
    const c = new Contador({ url: 'u', id: ID, notificar, fetch: s.fetch })
    c.ligar()
    await vi.advanceTimersByTimeAsync(0)
    await c.desligar()
    expect(s.corpos.at(-1)).toMatchObject({ sair: true })
    expect(notificar).toHaveBeenLastCalledWith(null)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(s.corpos).toHaveLength(2)
  })

  it('sem URL não manda nada', async () => {
    const s = servidorFalso([conta(1)])
    const c = new Contador({ url: '', id: ID, notificar: vi.fn(), fetch: s.fetch })
    c.ligar()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(c.ligado).toBe(false)
    expect(s.corpos).toHaveLength(0)
  })

  it('mantém a conta numa falha solta e só some depois de 3 seguidas', async () => {
    const s = servidorFalso([conta(5), 'falha', 'falha', { lixo: true }])
    const notificar = vi.fn()
    const c = new Contador({ url: 'u', id: ID, notificar, fetch: s.fetch })
    c.ligar()
    await vi.advanceTimersByTimeAsync(0)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(c.conta()).toEqual(conta(5))
    await vi.advanceTimersByTimeAsync(30_000)
    expect(c.conta()).toBeNull()
    expect(notificar).toHaveBeenLastCalledWith(null)
    await c.desligar()
  })
})
