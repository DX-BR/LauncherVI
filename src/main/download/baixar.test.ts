import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { baixarArquivo, ErroDownload } from './baixar'
import { servidorArquivo, type ServidorTeste } from './fixtures'

const conteudo = randomBytes(200_000)
const semEspera = (): Promise<void> => Promise.resolve()

let pasta: string
let servidor: ServidorTeste | null = null

beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'lvi-baixar-'))
})
afterEach(async () => {
  await servidor?.fechar()
  servidor = null
  await rm(pasta, { recursive: true, force: true })
})

const existe = (p: string): Promise<boolean> =>
  stat(p).then(
    () => true,
    () => false
  )

describe('baixarArquivo', () => {
  it('baixa o arquivo inteiro e informa o progresso', async () => {
    servidor = await servidorArquivo(conteudo)
    const destino = join(pasta, 'a.zip')
    const progresso: number[] = []
    await baixarArquivo({
      url: servidor.url,
      destino,
      tamanho: conteudo.length,
      onProgresso: (p) => progresso.push(p.feito)
    })
    expect(await readFile(destino)).toEqual(conteudo)
    expect(await existe(`${destino}.part`)).toBe(false)
    expect(progresso.at(-1)).toBe(conteudo.length)
    expect(servidor.requisicoes[0]!.range).toBeUndefined()
  })

  it('continua de um .part existente usando Range', async () => {
    servidor = await servidorArquivo(conteudo)
    const destino = join(pasta, 'a.zip')
    await writeFile(`${destino}.part`, conteudo.subarray(0, 50_000))
    await baixarArquivo({ url: servidor.url, destino, tamanho: conteudo.length })
    expect(servidor.requisicoes.map((r) => r.range)).toEqual(['bytes=50000-'])
    expect(await readFile(destino)).toEqual(conteudo)
  })

  it('recomeça do zero quando o servidor ignora o Range', async () => {
    servidor = await servidorArquivo(conteudo, { ignorarRange: true })
    const destino = join(pasta, 'a.zip')
    await writeFile(`${destino}.part`, Buffer.alloc(50_000, 7)) // lixo
    await baixarArquivo({ url: servidor.url, destino, tamanho: conteudo.length })
    expect(await readFile(destino)).toEqual(conteudo)
  })

  it('retoma depois de uma conexão cortada', async () => {
    servidor = await servidorArquivo(conteudo, { cortarApos: { bytes: 30_000, vezes: 2 } })
    const destino = join(pasta, 'a.zip')
    await baixarArquivo({
      url: servidor.url,
      destino,
      tamanho: conteudo.length,
      esperar: semEspera
    })
    expect(await readFile(destino)).toEqual(conteudo)
    expect(servidor.requisicoes.map((r) => r.range)).toEqual([
      undefined,
      'bytes=30000-',
      'bytes=60000-'
    ])
  })

  it('tenta 3 vezes em erro de servidor e desiste', async () => {
    servidor = await servidorArquivo(conteudo, { falharPrimeiras: { vezes: 10, status: 503 } })
    const esperas: number[] = []
    await expect(
      baixarArquivo({
        url: servidor.url,
        destino: join(pasta, 'a.zip'),
        tamanho: conteudo.length,
        esperar: async (ms) => void esperas.push(ms)
      })
    ).rejects.toThrow(/3 vezes seguidas.*HTTP 503/)
    expect(servidor.requisicoes).toHaveLength(3)
    expect(esperas).toEqual([1000, 2000])
  })

  it('funciona se o servidor falhar só nas primeiras tentativas', async () => {
    servidor = await servidorArquivo(conteudo, { falharPrimeiras: { vezes: 2, status: 500 } })
    const destino = join(pasta, 'a.zip')
    await baixarArquivo({
      url: servidor.url,
      destino,
      tamanho: conteudo.length,
      esperar: semEspera
    })
    expect(await readFile(destino)).toEqual(conteudo)
  })

  it('não repete em 404', async () => {
    servidor = await servidorArquivo(conteudo, { falharPrimeiras: { vezes: 10, status: 404 } })
    await expect(
      baixarArquivo({
        url: servidor.url,
        destino: join(pasta, 'a.zip'),
        tamanho: conteudo.length,
        esperar: semEspera
      })
    ).rejects.toThrow('HTTP 404')
    expect(servidor.requisicoes).toHaveLength(1)
  })

  it('recusa e apaga um arquivo menor que o esperado', async () => {
    servidor = await servidorArquivo(conteudo)
    const destino = join(pasta, 'a.zip')
    await expect(
      baixarArquivo({
        url: servidor.url,
        destino,
        tamanho: conteudo.length + 10,
        esperar: semEspera
      })
    ).rejects.toThrow(ErroDownload)
    expect(await existe(destino)).toBe(false)
  })

  it('ao abortar (pausa) mantém o .part para retomar depois', async () => {
    servidor = await servidorArquivo(conteudo, { lento: true })
    const destino = join(pasta, 'a.zip')
    const controle = new AbortController()
    await expect(
      baixarArquivo({
        url: servidor.url,
        destino,
        tamanho: conteudo.length,
        signal: controle.signal,
        onProgresso: (p) => {
          if (p.feito >= 20_000) controle.abort(new Error('pausado'))
        }
      })
    ).rejects.toThrow('pausado')
    const parcial = (await stat(`${destino}.part`)).size
    expect(parcial).toBeGreaterThan(0)
    expect(parcial).toBeLessThan(conteudo.length)

    await baixarArquivo({ url: servidor.url, destino, tamanho: conteudo.length })
    expect(servidor.requisicoes.at(-1)!.range).toBe(`bytes=${parcial}-`)
    expect(await readFile(destino)).toEqual(conteudo)
  })
})
