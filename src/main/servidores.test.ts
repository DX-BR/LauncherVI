import { describe, expect, it, vi } from 'vitest'
import { filtrarServidores, servidorCheio } from '@shared/servidores'
import { lerServidores, limparTexto, linkEntrar, Servidores, URL_SERVIDORES } from './servidores'

const id = (n: number): string => `cta:${n.toString(16).padStart(32, '0')}`

/** Um servidor como a API manda (só os campos usados e alguns a mais). */
const item = (n: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  server_id: id(n),
  name: `Servidor ${n}`,
  players: 0,
  max_players: 64,
  tags: ['rp'],
  whitelisted: false,
  server_version: '6.4.2',
  ...extra
})

const responder = (dados: unknown, status = 200): typeof fetch =>
  vi.fn(() => Promise.resolve(new Response(JSON.stringify(dados), { status })))

const criar = (op: Partial<ConstructorParameters<typeof Servidores>[0]> = {}) => {
  const abrir = vi.fn(() => Promise.resolve())
  const servidores = new Servidores({
    fetch: responder([item(1)]),
    instalado: () => Promise.resolve(true),
    jogando: () => false,
    abrir,
    ...op
  })
  return { servidores, abrir }
}

describe('lerServidores', () => {
  it('lê os campos e põe os mais cheios na frente', () => {
    const lista = lerServidores([
      item(1),
      item(2, { players: 6, description: 'Roleplay sério', whitelisted: true })
    ])
    expect(lista?.map((s) => s.nome)).toEqual(['Servidor 2', 'Servidor 1'])
    expect(lista?.[0]).toEqual({
      id: id(2),
      nome: 'Servidor 2',
      descricao: 'Roleplay sério',
      tags: ['rp'],
      jogadores: 6,
      vagas: 64,
      whitelist: true
    })
  })

  it('deixa de fora id inválido, repetido e sem nome, sem perder o resto', () => {
    const lista = lerServidores([
      item(1, { server_id: 'cta:../../x' }),
      item(2, { server_id: `${id(2)}&x=1` }),
      item(3, { name: ' \u202e ' }),
      item(4),
      item(4, { name: 'Repetido' }),
      null,
      'texto'
    ])
    expect(lista?.map((s) => s.nome)).toEqual(['Servidor 4'])
  })

  it('aguenta campos de tipo errado', () => {
    const [s] = lerServidores([
      item(1, { players: -3, max_players: '64', tags: 'rp', description: 7, whitelisted: 'sim' })
    ])!
    expect(s).toMatchObject({ jogadores: 0, vagas: 0, tags: [], descricao: '', whitelist: false })
  })

  it('devolve null quando a resposta não é uma lista', () => {
    expect(lerServidores({ erro: 'x' })).toBeNull()
  })
})

describe('limparTexto', () => {
  it('tira controle e direção, junta espaços e corta', () => {
    expect(limparTexto('a\u0000b\n\n c\u202ed\u200b', 80)).toBe('a b cd')
    expect(limparTexto('🌴'.repeat(5), 3)).toBe('🌴🌴🌴…')
  })
})

describe('linkEntrar', () => {
  it('só aceita o id completo', () => {
    expect(linkEntrar(id(10))).toBe(`americasm://connect/${id(10)}`)
    for (const ruim of [
      undefined,
      '',
      'cta:1',
      `${id(1)}\n`,
      `${id(1)}" --x`,
      id(10).toUpperCase()
    ])
      expect(() => linkEntrar(ruim)).toThrow('Servidor inválido.')
  })
})

describe('filtrarServidores', () => {
  const lista = lerServidores([
    item(1, { name: '[PT-BR] São Paulo RP' }),
    item(2, { name: 'Drift', tags: ['freeroam'], players: 64 })
  ])!

  it('exige todas as palavras, sem ligar para acento e maiúscula', () => {
    expect(filtrarServidores(lista, 'sao RP').map((s) => s.id)).toEqual([id(1)])
    expect(filtrarServidores(lista, 'freeroam rp')).toEqual([])
    expect(filtrarServidores(lista, '  ')).toHaveLength(2)
  })

  it('sabe quando o servidor está cheio', () => {
    expect(lista.map(servidorCheio)).toEqual([true, false])
  })
})

describe('Servidores', () => {
  it('guarda a lista por um minuto e consulta de novo quando pedem', async () => {
    let agora = 0
    const buscar = responder([item(1)])
    const { servidores } = criar({ fetch: buscar, agora: () => agora })
    await servidores.listar()
    agora = 59_000
    expect((await servidores.listar()).servidores).toHaveLength(1)
    expect(buscar).toHaveBeenCalledTimes(1)
    expect(vi.mocked(buscar).mock.calls[0]?.[0]).toBe(URL_SERVIDORES)
    await servidores.listar({ forcar: true })
    agora = 200_000
    await servidores.listar()
    expect(buscar).toHaveBeenCalledTimes(3)
  })

  it('sem conexão ou com resposta estranha, mantém a última lista e diz o motivo', async () => {
    const buscar = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify([item(1)])))
      .mockRejectedValueOnce(new TypeError('net::ERR_INTERNET_DISCONNECTED'))
      .mockResolvedValueOnce(new Response('<html>', { status: 200 }))
      .mockResolvedValueOnce(new Response('[]', { status: 503 }))
    const { servidores } = criar({ fetch: buscar })
    expect((await servidores.listar()).erro).toBeNull()
    for (const erro of ['rede', 'resposta', 'resposta']) {
      const r = await servidores.listar({ forcar: true })
      expect(r.erro).toBe(erro)
      expect(r.servidores).toHaveLength(1)
    }
  })

  it('recusa uma resposta grande demais', async () => {
    const { servidores } = criar({ fetch: responder([item(1, { x: 'a'.repeat(5 << 20) })]) })
    expect(await servidores.listar()).toMatchObject({ servidores: [], erro: 'resposta' })
  })

  it('entrar abre o link, menos com o jogo aberto ou sem o AmericasM', async () => {
    const pronto = criar()
    await pronto.servidores.entrar(id(1))
    expect(pronto.abrir).toHaveBeenCalledExactlyOnceWith(`americasm://connect/${id(1)}`)

    const jogando = criar({ jogando: () => true })
    await expect(jogando.servidores.entrar(id(1))).rejects.toThrow('Feche o jogo')
    expect(jogando.abrir).not.toHaveBeenCalled()

    const falta = criar({ instalado: () => Promise.resolve(false) })
    await expect(falta.servidores.entrar(id(1))).rejects.toThrow('não está instalado')
    expect(falta.abrir).not.toHaveBeenCalled()
  })
})
