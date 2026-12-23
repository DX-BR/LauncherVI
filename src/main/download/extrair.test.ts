import { mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { removerZoneIdentifier } from './arquivos'
import { caminhoSeguro, ErroZip, extrairZip } from './extrair'
import { criarZip } from './fixtures'

let pasta: string
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'lvi-zip-'))
})
afterEach(async () => {
  await rm(pasta, { recursive: true, force: true })
})

async function zipEm(nome: string, buf: Buffer): Promise<string> {
  const p = join(pasta, nome)
  await writeFile(p, buf)
  return p
}

describe('caminhoSeguro', () => {
  it('aceita caminhos relativos normais', () => {
    expect(caminhoSeguro('bin/larp.exe')).toBe('bin/larp.exe')
    expect(caminhoSeguro('pasta/')).toBe('pasta/')
    expect(caminhoSeguro('a\\b.txt')).toBe('a/b.txt')
    expect(caminhoSeguro('./a//b')).toBe('a/b')
  })

  it.each([
    '../fora.txt',
    'a/../../fora.txt',
    '..\\fora.txt',
    '/etc/passwd',
    '\\Windows\\x.dll',
    'C:/Windows/x.dll',
    'C:x.dll',
    'larp.exe:Zone.Identifier',
    '',
    './'
  ])('recusa %j', (nome) => {
    expect(() => caminhoSeguro(nome)).toThrow(ErroZip)
  })
})

describe('extrairZip', () => {
  it('extrai arquivos guardados e comprimidos, com subpastas', async () => {
    const grande = 'x'.repeat(100_000)
    const zip = await zipEm(
      'ok.zip',
      criarZip([
        { nome: 'bin/' },
        { nome: 'bin/larp.exe', dados: 'MZ...' },
        { nome: 'series-s.cmd', dados: '@echo off', deflate: true },
        { nome: 'data/cache/grande.bin', dados: grande, deflate: true }
      ])
    )
    const destino = join(pasta, 'saida')
    const progresso: number[] = []
    const r = await extrairZip(zip, destino, { onProgresso: (f) => progresso.push(f) })
    expect(r).toEqual({ arquivos: 3, bytes: 5 + 9 + 100_000 })
    expect(await readFile(join(destino, 'bin', 'larp.exe'), 'utf8')).toBe('MZ...')
    expect(await readFile(join(destino, 'series-s.cmd'), 'utf8')).toBe('@echo off')
    expect(await readFile(join(destino, 'data', 'cache', 'grande.bin'), 'utf8')).toBe(grande)
    expect(progresso.at(-1)).toBe(r.bytes)
  })

  it('subpasta auto/<pasta>: pula a raiz com a versão no nome e extrai só a pasta', async () => {
    const zip = await zipEm(
      'raiz.zip',
      criarZip([
        { nome: 'Mod-1.38/README.md', dados: 'a' },
        { nome: 'Mod-1.38/mods/Mod.asi', dados: 'b' },
        { nome: 'Mod-1.38/mods/dados/x.json', dados: 'c' }
      ])
    )
    const destino = join(pasta, 'saida')
    expect((await extrairZip(zip, destino, { subpasta: 'auto/mods' })).arquivos).toBe(2)
    expect(await readFile(join(destino, 'Mod.asi'), 'utf8')).toBe('b')
    expect(await readFile(join(destino, 'dados', 'x.json'), 'utf8')).toBe('c')
    await expect(extrairZip(zip, destino, { subpasta: 'auto/nada' })).rejects.toThrow(/não tem/)
  })

  it('recusa zip-slip sem gravar nenhum arquivo', async () => {
    const zip = await zipEm(
      'mal.zip',
      criarZip([
        { nome: 'ok.txt', dados: 'a' },
        { nome: '../fora.txt', dados: 'b' }
      ])
    )
    const destino = join(pasta, 'saida')
    await expect(extrairZip(zip, destino)).rejects.toThrow(/caminho inseguro/)
    await expect(stat(destino)).rejects.toThrow()
    await expect(stat(join(pasta, 'fora.txt'))).rejects.toThrow()
  })

  it.each(['/abs.txt', 'C:/abs.txt', 'a.exe:Zone.Identifier', '..\\fora.txt'])(
    'recusa a entrada %j',
    async (nome) => {
      const zip = await zipEm('mal.zip', criarZip([{ nome, dados: 'x' }]))
      await expect(extrairZip(zip, join(pasta, 'saida'))).rejects.toThrow(/caminho inseguro/)
    }
  )

  it('recusa arquivo com CRC errado', async () => {
    const zip = await zipEm(
      'crc.zip',
      criarZip([{ nome: 'a.txt', dados: 'conteudo', deflate: true, crcFalso: 1234 }])
    )
    await expect(extrairZip(zip, join(pasta, 'saida'))).rejects.toThrow(/corrompido/)
  })

  it('recusa zip truncado', async () => {
    const inteiro = criarZip([{ nome: 'a.txt', dados: 'y'.repeat(5000) }])
    const zip = await zipEm('trunc.zip', inteiro.subarray(0, 3000))
    await expect(extrairZip(zip, join(pasta, 'saida'))).rejects.toThrow(ErroZip)
  })

  it('recusa arquivo que não é zip', async () => {
    const zip = await zipEm('nao.zip', Buffer.from('<html>erro</html>'))
    await expect(extrairZip(zip, join(pasta, 'saida'))).rejects.toThrow(/corrompido/)
  })

  it('para antes de gravar se antesDeExtrair recusar', async () => {
    const zip = await zipEm('ok.zip', criarZip([{ nome: 'a.txt', dados: 'abc' }]))
    const destino = join(pasta, 'saida')
    await expect(
      extrairZip(zip, destino, {
        antesDeExtrair: (total) => {
          expect(total).toBe(3)
          throw new Error('sem espaço')
        }
      })
    ).rejects.toThrow('sem espaço')
    await expect(stat(destino)).rejects.toThrow()
  })
})

describe.runIf(process.platform === 'win32')('removerZoneIdentifier', () => {
  it('tira a marca de arquivo baixado da internet', async () => {
    const arq = join(pasta, 'larp.exe')
    await writeFile(arq, 'MZ')
    await writeFile(`${arq}:Zone.Identifier`, '[ZoneTransfer]\r\nZoneId=3\r\n')
    expect((await readFile(`${arq}:Zone.Identifier`, 'utf8')).includes('ZoneId=3')).toBe(true)
    await removerZoneIdentifier(arq)
    await expect(readFile(`${arq}:Zone.Identifier`)).rejects.toThrow()
    expect(await readFile(arq, 'utf8')).toBe('MZ')
    // sem a marca: não faz nada
    await removerZoneIdentifier(arq)
    expect(await readdir(pasta)).toEqual(['larp.exe'])
  })
})
