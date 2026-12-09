import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { dentroDaSubpasta } from '../download/extrair'
import { fazerBackup, listarBackups, MAX_BACKUPS, restaurarUltimo } from './backup'
import { existe, mesclarPasta } from './pastas'

let raiz: string
beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'lvi-pastas-'))
})
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

async function escrever(arquivo: string, texto: string): Promise<void> {
  await mkdir(join(arquivo, '..'), { recursive: true })
  await writeFile(arquivo, texto)
}

describe('dentroDaSubpasta', () => {
  const e = (...caminhos: string[]) => caminhos.map((caminho) => ({ caminho }))

  it('auto tira a pasta raiz única', () => {
    expect(dentroDaSubpasta(e('larp-x/', 'larp-x/bin/larp.exe', 'larp-x/a.txt'), 'auto')).toEqual(
      e('bin/larp.exe', 'a.txt')
    )
  })
  it('auto não mexe quando há arquivos na raiz', () => {
    const lista = e('bin/clancy.exe', 'VERSION')
    expect(dentroDaSubpasta(lista, 'auto')).toBe(lista)
  })
  it('com nome, pega só a pasta (sem diferença de maiúsculas) e ignora o resto', () => {
    expect(dentroDaSubpasta(e('larp/bin/larp.exe', 'INSTALL-UPDATE.txt'), 'Larp')).toEqual(
      e('bin/larp.exe')
    )
  })
  it('recusa quando a pasta não existe no pacote', () => {
    expect(() => dentroDaSubpasta(e('bin/x.exe'), 'Larp')).toThrow(/Larp\//)
  })
})

describe('mesclarPasta', () => {
  it('substitui arquivos, cria novos e mantém os preservados e os do usuário', async () => {
    const origem = join(raiz, 'novo')
    const destino = join(raiz, 'inst')
    await escrever(join(origem, 'bin', 'larp.exe'), 'v2')
    await escrever(join(origem, 'options.ini'), 'padrão')
    await escrever(join(origem, 'novo.txt'), 'novo')
    await escrever(join(destino, 'bin', 'larp.exe'), 'v1')
    await escrever(join(destino, 'Options.ini'), 'do usuário')
    await escrever(join(destino, 'data', 'save.dat'), 'save')

    await mesclarPasta(origem, destino, ['options.ini'])

    expect(await readFile(join(destino, 'bin', 'larp.exe'), 'utf8')).toBe('v2')
    expect(await readFile(join(destino, 'Options.ini'), 'utf8')).toBe('do usuário')
    expect(await readFile(join(destino, 'novo.txt'), 'utf8')).toBe('novo')
    expect(await readFile(join(destino, 'data', 'save.dat'), 'utf8')).toBe('save')
  })
})

describe('backup', () => {
  it('copia os saves sem caches e logs, e restaura o mais recente', async () => {
    const inst = join(raiz, 'apps', 'v1')
    await escrever(join(inst, 'data', 'save.dat'), 'save 1')
    await escrever(join(inst, 'data', 'shadercache', 'x.bin'), 'cache')
    await escrever(join(inst, 'data', 'logs', 'a.log'), 'log')
    await escrever(join(inst, 'options.ini'), 'game_dir = D:\\Jogo')
    const base = join(raiz, 'backups')

    const b1 = await fazerBackup(
      base,
      [{ papel: 'atual', tag: 'v1', pasta: inst, caminhos: ['data', 'options.ini', 'nao-existe'] }],
      'teste',
      new Date(2026, 11, 9, 10, 0, 0)
    )
    expect(b1).toBe(join(base, '2026-12-09_100000'))
    expect(await readFile(join(b1!, 'v1', 'data', 'save.dat'), 'utf8')).toBe('save 1')
    expect(await existe(join(b1!, 'v1', 'data', 'shadercache'))).toBe(false)
    expect(await existe(join(b1!, 'v1', 'data', 'logs'))).toBe(false)

    await writeFile(join(inst, 'data', 'save.dat'), 'save 2')
    await fazerBackup(
      base,
      [{ papel: 'atual', tag: 'v1', pasta: inst, caminhos: ['data'] }],
      'teste',
      new Date(2026, 11, 9, 11, 0, 0)
    )

    const nova = join(raiz, 'apps', 'v2')
    expect(await restaurarUltimo(base, nova)).toBe(new Date(2026, 11, 9, 11, 0, 0).toISOString())
    expect(await readFile(join(nova, 'data', 'save.dat'), 'utf8')).toBe('save 2')
  })

  it('sem nada para guardar não cria backup', async () => {
    const base = join(raiz, 'backups')
    const r = await fazerBackup(
      base,
      [{ papel: 'atual', tag: 'v1', pasta: join(raiz, 'vazia'), caminhos: ['data'] }],
      'teste'
    )
    expect(r).toBeNull()
    expect(await restaurarUltimo(base, join(raiz, 'x'))).toBeNull()
  })

  it(`guarda no máximo ${MAX_BACKUPS} backups`, async () => {
    const inst = join(raiz, 'inst')
    await escrever(join(inst, 'data', 's.dat'), 's')
    const base = join(raiz, 'backups')
    for (let i = 0; i < MAX_BACKUPS + 2; i++) {
      await fazerBackup(
        base,
        [{ papel: 'atual', tag: 'v1', pasta: inst, caminhos: ['data'] }],
        'teste',
        new Date(2026, 11, 9, 10, i, 0)
      )
    }
    expect(await listarBackups(base)).toHaveLength(MAX_BACKUPS)
    expect((await readdir(base)).sort()[0]).toBe('2026-12-09_100200')
  })
})
