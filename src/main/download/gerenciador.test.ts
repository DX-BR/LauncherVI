import { createHash, randomBytes } from 'node:crypto'
import { mkdtemp, readdir, readFile, rm, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { EstadoDownload } from '@shared/downloads'
import { criarZip, servidorArquivo, type ServidorTeste } from './fixtures'
import { GerenciadorDownloads, type AlvoDownload } from './gerenciador'

const zip = criarZip([
  { nome: 'Clancy Launcher.exe', dados: 'MZ' },
  { nome: 'data/', dados: '' },
  { nome: 'data/dados.bin', dados: randomBytes(150_000), deflate: true }
])
const sha = createHash('sha256').update(zip).digest('hex')

let pasta: string
let servidor: ServidorTeste | null = null
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'lvi-ger-'))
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

function alvo(url: string, sha256: string | null = sha): AlvoDownload {
  return {
    projetoId: 'clancy',
    varianteId: 'padrao',
    tag: 'v1.6.2',
    asset: { nome: 'Clancy-1.6.2.zip', tamanho: zip.length, url, sha256, fonteHash: 'api' },
    pastaDownload: join(pasta, 'downloads', 'clancy', 'v1.6.2'),
    destino: join(pasta, 'apps', 'clancy', 'v1.6.2')
  }
}

function novo(estados: EstadoDownload[] = []): GerenciadorDownloads {
  return new GerenciadorDownloads({
    notificar: (e) => estados.push(e),
    esperar: () => Promise.resolve(),
    espacoLivre: () => Promise.resolve(null)
  })
}

describe('GerenciadorDownloads', () => {
  it('baixa, confere o hash e extrai; apaga o zip no fim', async () => {
    servidor = await servidorArquivo(zip)
    const estados: EstadoDownload[] = []
    const g = novo(estados)
    const a = alvo(servidor.url)
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim).toMatchObject({ fase: 'concluido', pasta: a.destino })
    expect(fim.avisos).toBeUndefined()
    expect(await readFile(join(a.destino, 'Clancy Launcher.exe'), 'utf8')).toBe('MZ')
    expect(await readdir(a.pastaDownload)).toEqual([])
    expect(await readdir(join(pasta, 'apps', 'clancy'))).toEqual(['v1.6.2'])
    const fases = [...new Set(estados.map((e) => e.fase))]
    expect(fases).toEqual(['baixando', 'verificando', 'extraindo', 'concluido'])
  })

  it('se a primeira fonte falha, continua pela reserva e confere o hash', async () => {
    servidor = await servidorArquivo(zip)
    const g = novo()
    const a = alvo('http://127.0.0.1:1/nada.zip')
    a.asset.urlReserva = servidor.url
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim.fase).toBe('concluido')
    expect(fim.avisos?.[0]).toMatch(/por 127\.0\.0\.1:1 falhou.*Continuando por 127\.0\.0\.1:\d+/)
  })

  it('sem SHA-256 a reserva não é usada', async () => {
    servidor = await servidorArquivo(zip)
    const g = novo()
    const a = alvo('http://127.0.0.1:1/nada.zip', null)
    a.asset.urlReserva = servidor.url
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim.fase).toBe('erro')
    expect(servidor.requisicoes).toHaveLength(0)
  })

  it('recusa e apaga o arquivo quando o SHA-256 não confere', async () => {
    servidor = await servidorArquivo(zip)
    const g = novo()
    const a = alvo(servidor.url, 'a'.repeat(64))
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim.fase).toBe('erro')
    expect(fim.erro).toMatch(/SHA-256/)
    expect(await readdir(a.pastaDownload)).toEqual([])
    expect(await existe(a.destino)).toBe(false)
  })

  it('recusa zip corrompido com hash certo para o arquivo, sem deixar a pasta', async () => {
    const ruim = criarZip([{ nome: 'a.txt', dados: 'abc', crcFalso: 99 }])
    servidor = await servidorArquivo(ruim)
    const g = novo()
    const a = {
      ...alvo(servidor.url, createHash('sha256').update(ruim).digest('hex')),
      asset: { ...alvo('').asset, url: servidor.url, tamanho: ruim.length }
    }
    a.asset.sha256 = createHash('sha256').update(ruim).digest('hex')
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim).toMatchObject({ fase: 'erro' })
    expect(fim.erro).toMatch(/corrompido/)
    expect(await existe(a.destino)).toBe(false)
    expect(await readdir(join(pasta, 'apps', 'clancy'))).toEqual([])
  })

  it('sem hash publicado conclui com aviso', async () => {
    servidor = await servidorArquivo(zip)
    const g = novo()
    await g.iniciar(alvo(servidor.url, null))
    const fim = await g.aguardar('clancy')
    expect(fim.fase).toBe('concluido')
    expect(fim.avisos?.[0]).toMatch(/não publica SHA-256/)
  })

  it('pausa, retoma de onde parou e conclui', async () => {
    servidor = await servidorArquivo(zip, { lento: true })
    const g = novo()
    const a = alvo(servidor.url)
    await g.iniciar(a)
    await new Promise((r) => setTimeout(r, 100))
    g.pausar('clancy')
    const pausado = await g.aguardar('clancy')
    expect(pausado.fase).toBe('pausado')
    const parcial = (await stat(join(a.pastaDownload, 'Clancy-1.6.2.zip.part'))).size
    expect(parcial).toBeGreaterThan(0)

    g.retomar('clancy')
    const fim = await g.aguardar('clancy')
    expect(fim.fase).toBe('concluido')
    expect(servidor.requisicoes.at(-1)!.range).toBe(`bytes=${parcial}-`)
  })

  it('cancelar apaga o download parcial', async () => {
    servidor = await servidorArquivo(zip, { lento: true })
    const g = novo()
    const a = alvo(servidor.url)
    await g.iniciar(a)
    await new Promise((r) => setTimeout(r, 100))
    const fim = await g.cancelar('clancy')
    expect(fim.fase).toBe('cancelado')
    expect(await readdir(a.pastaDownload)).toEqual([])
  })

  it('não deixa dois downloads do mesmo projeto nem sobrescreve versão extraída', async () => {
    servidor = await servidorArquivo(zip, { lento: true })
    const g = novo()
    const a = alvo(servidor.url)
    await g.iniciar(a)
    await expect(g.iniciar(a)).rejects.toThrow(/em andamento/)
    await g.aguardar('clancy')
    await expect(g.iniciar(a)).rejects.toThrow(/já foi extraída/)
  })

  it('recusa sem espaço em disco', async () => {
    servidor = await servidorArquivo(zip)
    const g = new GerenciadorDownloads({ espacoLivre: () => Promise.resolve(1000) })
    await g.iniciar(alvo(servidor.url))
    const fim = await g.aguardar('clancy')
    expect(fim.erro).toMatch(/Espaço insuficiente/)
    expect(servidor.requisicoes).toHaveLength(0)
  })
})
