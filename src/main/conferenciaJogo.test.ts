import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conferenciaOk, REFERENCIA_JOGO, type ArquivoReferencia } from '@shared/conferenciaJogo'
import { ConferidorJogo } from './conferenciaJogo'

const sha = (t: string): string => createHash('sha256').update(t).digest('hex').toUpperCase()
const ref = (nome: string, conteudo: string): ArquivoReferencia => ({
  nome,
  tamanho: Buffer.byteLength(conteudo),
  sha256: sha(conteudo)
})

const REF = [
  ref('game_scarlett_master.exe', 'exe certo'),
  ref('MicrosoftGame.Config', '<Game/>'),
  ref('XCurl.dll', 'curl!')
]

let pasta = ''
let cache = ''
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'lvi-jogo-'))
  cache = join(pasta, '..', `${pasta.split(/[\\/]/).pop()}-cache.json`)
})
afterEach(async () => {
  await rm(pasta, { recursive: true, force: true })
  await rm(cache, { force: true })
})

const criar = (calcular?: (a: string) => Promise<string>) =>
  new ConferidorJogo({ arquivoCache: cache, referencia: REF, ...(calcular && { calcular }) })

describe('ConferidorJogo', () => {
  it('tudo certo, com o nome em outra caixa (MicrosoftGame.config)', async () => {
    await writeFile(join(pasta, 'game_scarlett_master.exe'), 'exe certo')
    await writeFile(join(pasta, 'MicrosoftGame.config'), '<Game/>')
    await writeFile(join(pasta, 'XCurl.dll'), 'curl!')
    const r = await criar().conferir(pasta)
    expect(r).toMatchObject({ diferentes: [], faltando: [], ilegiveis: [] })
    expect(conferenciaOk(r)).toBe(true)
  })

  it('aponta o diferente (mesmo tamanho, outro conteúdo; outro tamanho) e o que falta', async () => {
    await writeFile(join(pasta, 'game_scarlett_master.exe'), 'exe errad')
    await writeFile(join(pasta, 'MicrosoftGame.Config'), '<Game version="2"/>')
    const r = await criar().conferir(pasta)
    expect(r.diferentes).toEqual(['game_scarlett_master.exe', 'MicrosoftGame.Config'])
    expect(r.faltando).toEqual(['XCurl.dll'])
    expect(conferenciaOk(r)).toBe(false)
  })

  it('guarda o hash e só lê de novo quando o arquivo muda', async () => {
    await writeFile(join(pasta, 'game_scarlett_master.exe'), 'exe certo')
    await writeFile(join(pasta, 'MicrosoftGame.Config'), '<Game/>')
    await writeFile(join(pasta, 'XCurl.dll'), 'curl!')
    const calcular = vi.fn(async (a: string) => sha(await readFile(a, 'utf8')))
    await criar(calcular).conferir(pasta)
    expect(calcular).toHaveBeenCalledTimes(3)
    // Outro conferidor (o launcher reaberto) usa o cache gravado.
    await criar(calcular).conferir(pasta)
    expect(calcular).toHaveBeenCalledTimes(3)
    // Mesmo tamanho, outra data: confere de novo só esse.
    await writeFile(join(pasta, 'XCurl.dll'), 'curl?')
    await utimes(join(pasta, 'XCurl.dll'), new Date(2020, 0, 1), new Date(2020, 0, 1))
    const r = await criar(calcular).conferir(pasta)
    expect(calcular).toHaveBeenCalledTimes(4)
    expect(r.diferentes).toEqual(['XCurl.dll'])
  })

  it('arquivo que não dá para ler não conta como errado', async () => {
    await writeFile(join(pasta, 'game_scarlett_master.exe'), 'exe certo')
    await writeFile(join(pasta, 'MicrosoftGame.Config'), '<Game/>')
    await writeFile(join(pasta, 'XCurl.dll'), 'curl!')
    const r = await criar(async () => {
      throw new Error('EBUSY')
    }).conferir(pasta)
    expect(r.ilegiveis).toHaveLength(3)
    expect(conferenciaOk(r)).toBe(true)
  })

  it('duas conferências ao mesmo tempo leem uma vez só', async () => {
    await writeFile(join(pasta, 'game_scarlett_master.exe'), 'exe certo')
    const calcular = vi.fn(async (a: string) => sha(await readFile(a, 'utf8')))
    const c = criar(calcular)
    await Promise.all([c.conferir(pasta), c.conferir(pasta)])
    expect(calcular).toHaveBeenCalledTimes(1)
  })
})

describe('REFERENCIA_JOGO', () => {
  it('tem o exe, o MicrosoftGame.Config e 16 DLLs, sem repetir', () => {
    const nomes = REFERENCIA_JOGO.map((r) => r.nome.toLowerCase())
    expect(new Set(nomes).size).toBe(18)
    expect(nomes.filter((n) => n.endsWith('.dll'))).toHaveLength(16)
    expect(REFERENCIA_JOGO.every((r) => /^[0-9A-F]{64}$/.test(r.sha256))).toBe(true)
  })
})
