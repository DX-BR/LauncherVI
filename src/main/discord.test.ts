import { createServer, type Server, type Socket } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ICONE_DISCORD, lerQuadros, PresencaDiscord, quadro } from './discord'

const nomePipe = (base: string, n: number): string =>
  process.platform === 'win32' ? `\\\\?\\pipe\\${base}-${n}` : join(tmpdir(), `${base}-${n}.sock`)

/** Discord falso: guarda os quadros recebidos e responde READY ao handshake. */
function discordFalso(caminho: string): Promise<{
  servidor: Server
  recebidos: { op: number; dados: Record<string, unknown> }[]
  conexoes: Socket[]
}> {
  const recebidos: { op: number; dados: Record<string, unknown> }[] = []
  const conexoes: Socket[] = []
  const servidor = createServer((sock) => {
    conexoes.push(sock)
    let buf: Buffer = Buffer.alloc(0)
    sock.on('error', () => undefined)
    sock.on('data', (b: Buffer) => {
      const r = lerQuadros(Buffer.concat([buf, b]))
      buf = r.resto
      for (const q of r.quadros) {
        recebidos.push({ op: q.op, dados: q.dados as Record<string, unknown> })
        if (q.op === 0) sock.write(quadro(1, { cmd: 'DISPATCH', evt: 'READY', data: { v: 1 } }))
      }
    })
  })
  return new Promise((resolve) =>
    servidor.listen(caminho, () => resolve({ servidor, recebidos, conexoes }))
  )
}

const fechar = (s: Server): Promise<void> => new Promise((r) => s.close(() => r()))
const servidores: Server[] = []
afterEach(async () => {
  for (const s of servidores.splice(0)) await fechar(s)
})

describe('quadros do protocolo', () => {
  it('monta e lê quadros, inclusive partidos no meio', () => {
    const a = quadro(1, { x: 'á' })
    const b = quadro(3, { y: 2 })
    const junto = Buffer.concat([a, b])
    const parte = lerQuadros(junto.subarray(0, a.length + 5))
    expect(parte.quadros).toEqual([{ op: 1, dados: { x: 'á' } }])
    expect(parte.resto).toHaveLength(5)
    const resto = lerQuadros(Buffer.concat([parte.resto, junto.subarray(a.length + 5)]))
    expect(resto.quadros).toEqual([{ op: 3, dados: { y: 2 } }])
  })
})

describe('PresencaDiscord', () => {
  it('sem o Discord aberto não faz nada nem lança erro', async () => {
    const base = `lvi-sem-discord-${process.pid}`
    const p = new PresencaDiscord({ clientId: '123', pipe: (n) => nomePipe(base, n) })
    p.definir({ projeto: 'VODKA', versao: 'v0.4.13', inicio: 1000 })
    await new Promise((r) => setTimeout(r, 300))
    expect(p.conectado).toBe(false)
    p.fechar()
  })

  it('mostra "<projeto> <versão>" com cronômetro, responde PING e limpa ao acabar', async () => {
    const base = `lvi-discord-${process.pid}`
    // Só o pipe 2 existe: os anteriores são pulados.
    const d = await discordFalso(nomePipe(base, 2))
    servidores.push(d.servidor)
    const p = new PresencaDiscord({ clientId: '123', pid: 42, pipe: (n) => nomePipe(base, n) })
    p.definir({ projeto: 'VODKA', versao: 'v0.4.13', inicio: 1700000000000 })
    await vi.waitFor(() => expect(d.recebidos).toHaveLength(2))
    expect(d.recebidos[0]).toEqual({ op: 0, dados: { v: 1, client_id: '123' } })
    const pedido = d.recebidos[1]?.dados as { cmd: string; args: Record<string, unknown> }
    expect(pedido.cmd).toBe('SET_ACTIVITY')
    expect(pedido.args).toEqual({
      pid: 42,
      activity: {
        details: 'Port: VODKA',
        state: 'v0.4.13',
        timestamps: { start: 1700000000000 },
        assets: {
          large_image: 'cover',
          large_text: 'Grand Theft Auto VI',
          small_image: ICONE_DISCORD,
          small_text: 'Grand Theft Auto VI'
        },
        instance: false
      }
    })

    d.conexoes[0]?.write(quadro(3, { n: 1 }))
    await vi.waitFor(() => expect(d.recebidos.at(-1)).toEqual({ op: 4, dados: { n: 1 } }))
    // O mesmo pedido de novo não manda nada.
    p.definir({ projeto: 'VODKA', versao: 'v0.4.13', inicio: 1700000000000 })
    p.definir(null)
    await vi.waitFor(() => expect(d.recebidos).toHaveLength(4))
    const limpar = d.recebidos[3]?.dados as { args: Record<string, unknown> }
    expect(limpar.args).toEqual({ pid: 42 })
    await vi.waitFor(() => expect(p.conectado).toBe(false))
  })

  it('desligado em Configurações não conecta; ligar de novo mostra a partida', async () => {
    const base = `lvi-discord-desl-${process.pid}`
    const d = await discordFalso(nomePipe(base, 0))
    servidores.push(d.servidor)
    const p = new PresencaDiscord({ clientId: '9', pipe: (n) => nomePipe(base, n) })
    p.ligar(false)
    p.definir({ projeto: 'AURA', versao: 'v1', inicio: 5 })
    await new Promise((r) => setTimeout(r, 200))
    expect(d.recebidos).toEqual([])
    p.ligar(true)
    await vi.waitFor(() => expect(d.recebidos).toHaveLength(2))
    p.fechar()
    await vi.waitFor(() => expect(d.recebidos).toHaveLength(3))
  })

  it('Discord aberto depois do jogo: tenta de novo e conecta; sem Application ID não faz nada', async () => {
    const base = `lvi-discord-tarde-${process.pid}`
    const p = new PresencaDiscord({
      clientId: '7',
      pipe: (n) => nomePipe(base, n),
      tentarDeNovoMs: 50
    })
    p.definir({ projeto: 'Clancy', versao: 'v2', inicio: 1 })
    await new Promise((r) => setTimeout(r, 120))
    const d = await discordFalso(nomePipe(base, 0))
    servidores.push(d.servidor)
    await vi.waitFor(() => expect(d.recebidos).toHaveLength(2))
    p.fechar()

    const semId = new PresencaDiscord({ clientId: '', pipe: (n) => nomePipe(base, n) })
    semId.definir({ projeto: 'X', versao: 'v', inicio: 1 })
    await new Promise((r) => setTimeout(r, 200))
    expect(semId.conectado).toBe(false)
  })
})
