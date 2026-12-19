import { createHash, randomBytes } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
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

  describe('pacote que não é zip (exe solto)', () => {
    const exe = Buffer.concat([Buffer.from('MZ'), randomBytes(80_000)])
    const shaExe = createHash('sha256').update(exe).digest('hex')

    function alvoExe(url: string, sha256: string | null = shaExe): AlvoDownload {
      return {
        projetoId: 'minixs',
        varianteId: 'padrao',
        tag: 'v2.1.1',
        asset: { nome: 'MiniXS.exe', tamanho: exe.length, url, sha256, fonteHash: 'api' },
        pastaDownload: join(pasta, 'downloads', 'minixs', 'v2.1.1'),
        destino: join(pasta, 'apps', 'minixs', 'v2.1.1')
      }
    }

    it('confere o hash e copia o arquivo para a pasta da instalação', async () => {
      servidor = await servidorArquivo(exe)
      const estados: EstadoDownload[] = []
      const g = novo(estados)
      const a = alvoExe(servidor.url)
      await g.iniciar(a)
      const fim = await g.aguardar('minixs')
      expect(fim).toMatchObject({ fase: 'concluido', pasta: a.destino })
      expect(fim.avisos).toBeUndefined()
      expect(await readdir(a.destino)).toEqual(['MiniXS.exe'])
      expect(await readFile(join(a.destino, 'MiniXS.exe')).then((b) => b.equals(exe))).toBe(true)
      expect(await readdir(a.pastaDownload)).toEqual([])
      const fases = [...new Set(estados.map((e) => e.fase))]
      expect(fases).toEqual(['baixando', 'verificando', 'extraindo', 'concluido'])
    })

    it('recusa e apaga o arquivo quando o SHA-256 não confere', async () => {
      servidor = await servidorArquivo(exe)
      const g = novo()
      const a = alvoExe(servidor.url, '0'.repeat(64))
      await g.iniciar(a)
      const fim = await g.aguardar('minixs')
      expect(fim.erro).toMatch(/não confere com o SHA-256/)
      expect(await existe(a.destino)).toBe(false)
      expect(await readdir(a.pastaDownload)).toEqual([])
    })

    it('sem hash publicado conclui com aviso de que não foi conferido', async () => {
      servidor = await servidorArquivo(exe)
      const g = novo()
      await g.iniciar(alvoExe(servidor.url, null))
      const fim = await g.aguardar('minixs')
      expect(fim.fase).toBe('concluido')
      expect(fim.avisos).toEqual([expect.stringMatching(/não pôde ser conferido/)])
    })

    it('passa a pasta com o exe para o passo final', async () => {
      servidor = await servidorArquivo(exe)
      const g = novo()
      const a = alvoExe(servidor.url)
      let visto: string[] = []
      a.finalizar = async (extraida) => {
        visto = await readdir(extraida)
        return a.destino
      }
      await g.iniciar(a)
      const fim = await g.aguardar('minixs')
      expect(fim.fase).toBe('concluido')
      expect(visto).toEqual(['MiniXS.exe'])
      expect(await existe(join(pasta, 'apps', 'minixs', '.v2.1.1.parcial'))).toBe(false)
    })

    it('recusa sem espaço para a cópia', async () => {
      servidor = await servidorArquivo(exe)
      let chamadas = 0
      // Há espaço para o download, mas não para a cópia.
      const g = new GerenciadorDownloads({
        espacoLivre: () => Promise.resolve(chamadas++ === 0 ? null : 1000)
      })
      const a = alvoExe(servidor.url)
      await g.iniciar(a)
      const fim = await g.aguardar('minixs')
      expect(fim.erro).toMatch(/Espaço insuficiente.*instalação precisa/)
      expect(await existe(a.destino)).toBe(false)
    })
  })
})

describe('zip em partes', () => {
  const um = Math.ceil(zip.length / 3)
  const fatias = [zip.subarray(0, um), zip.subarray(um, 2 * um), zip.subarray(2 * um)]
  const hashDe = (b: Buffer): string => createHash('sha256').update(b).digest('hex')
  const nomeParte = (i: number): string => `Clancy-1.6.2.zip.00${i + 1}`
  const servidores: ServidorTeste[] = []
  afterEach(async () => {
    await Promise.all(servidores.splice(0).map((s) => s.fechar()))
  })

  async function alvoPartes(
    servir: Buffer[] = fatias,
    ops: Parameters<typeof servidorArquivo>[1][] = []
  ): Promise<AlvoDownload> {
    for (const [i, f] of servir.entries()) servidores.push(await servidorArquivo(f, ops[i] ?? {}))
    return {
      projetoId: 'clancy',
      varianteId: 'padrao',
      tag: 'v1.6.2',
      asset: {
        nome: 'Clancy-1.6.2.zip',
        tamanho: zip.length,
        url: servidores[0]!.url,
        sha256: sha,
        fonteHash: 'catalogo',
        partes: fatias.map((f, i) => ({
          nome: nomeParte(i),
          tamanho: f.length,
          url: servidores[i]!.url,
          sha256: hashDe(f),
          fonteHash: 'catalogo'
        }))
      },
      pastaDownload: join(pasta, 'downloads', 'clancy', 'v1.6.2'),
      destino: join(pasta, 'apps', 'clancy', 'v1.6.2')
    }
  }

  it('baixa as partes, junta, confere o conjunto, extrai e apaga tudo', async () => {
    const estados: EstadoDownload[] = []
    const g = novo(estados)
    const a = await alvoPartes()
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim).toMatchObject({ fase: 'concluido', pasta: a.destino })
    expect(fim.avisos).toBeUndefined()
    expect(await readFile(join(a.destino, 'Clancy Launcher.exe'), 'utf8')).toBe('MZ')
    expect(await readdir(a.pastaDownload)).toEqual([])
    // O progresso conta o conjunto: o total do download é a soma das partes.
    const baixando = estados.filter((e) => e.fase === 'baixando')
    expect(baixando.at(-1)).toMatchObject({ total: zip.length })
    expect(Math.max(...baixando.map((e) => e.feito))).toBeLessThanOrEqual(zip.length)
  })

  it('parte corrompida: apaga só ela, não junta e não extrai', async () => {
    const ruim = Buffer.from(fatias[1]!)
    ruim[10] = ruim[10]! ^ 0xff
    const g = novo()
    const a = await alvoPartes([fatias[0]!, ruim, fatias[2]!])
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim.fase).toBe('erro')
    expect(fim.erro).toContain(nomeParte(1))
    expect(await existe(join(a.pastaDownload, nomeParte(1)))).toBe(false)
    expect(await existe(join(a.pastaDownload, nomeParte(0)))).toBe(true)
    expect(await existe(join(a.pastaDownload, 'Clancy-1.6.2.zip'))).toBe(false)
    expect(await existe(a.destino)).toBe(false)
  })

  it('retomada: parte que já está no disco não é baixada de novo', async () => {
    const g = novo()
    const a = await alvoPartes()
    await mkdir(a.pastaDownload, { recursive: true })
    await writeFile(join(a.pastaDownload, nomeParte(0)), fatias[0]!)
    await g.iniciar(a)
    expect((await g.aguardar('clancy')).fase).toBe('concluido')
    expect(servidores[0]!.requisicoes).toHaveLength(0)
    expect(servidores[1]!.requisicoes.length).toBeGreaterThan(0)
  })

  it('hash do conjunto errado: apaga o zip juntado e as partes', async () => {
    const g = novo()
    const a = await alvoPartes()
    a.asset.sha256 = 'a'.repeat(64)
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim.fase).toBe('erro')
    expect(fim.erro).toMatch(/SHA-256/)
    expect(await readdir(a.pastaDownload)).toEqual([])
    expect(await existe(a.destino)).toBe(false)
  })

  it('cancelar no meio apaga partes, .part e zip juntado', async () => {
    const g = novo()
    const a = await alvoPartes(fatias, [{}, { lento: true }])
    await g.iniciar(a)
    await new Promise((r) => setTimeout(r, 150))
    const fim = await g.cancelar('clancy')
    expect(fim.fase).toBe('cancelado')
    expect(await readdir(a.pastaDownload)).toEqual([])
  })

  it('pausar no meio e retomar continua da parte em andamento', async () => {
    const g = novo()
    const a = await alvoPartes(fatias, [{}, { lento: true }])
    await g.iniciar(a)
    await new Promise((r) => setTimeout(r, 150))
    g.pausar('clancy')
    expect((await g.aguardar('clancy')).fase).toBe('pausado')
    g.retomar('clancy')
    expect((await g.aguardar('clancy')).fase).toBe('concluido')
    expect(servidores[0]!.requisicoes).toHaveLength(1)
  })

  it('sem espaço para as partes e o zip juntado, recusa antes de baixar', async () => {
    // Cabe o zip inteiro, mas não as partes mais o zip juntado.
    const g = new GerenciadorDownloads({
      espacoLivre: () => Promise.resolve(zip.length + 64 * 1024 * 1024)
    })
    const a = await alvoPartes()
    await g.iniciar(a)
    const fim = await g.aguardar('clancy')
    expect(fim.erro).toMatch(/Espaço insuficiente.*partes/)
    expect(servidores.every((s) => s.requisicoes.length === 0)).toBe(true)
  })
})
