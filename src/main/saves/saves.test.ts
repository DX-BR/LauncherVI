import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { criarZip } from '../download/fixtures'
import { arquivoSave, gravarSave } from './fixtures'
import {
  acharPastaSaves,
  lerCabecalho,
  listarSaves,
  raizDoManifesto,
  raizMaisRasa
} from './lerSaves'
import { savesEscolhidos, substituirSaves } from './saves'

let raiz: string
beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'lvi-saves-'))
})
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

const D1 = new Date('2026-12-09T03:37:13Z')
const D2 = new Date('2026-12-11T17:02:00Z')
const D3 = new Date('2026-12-13T21:17:00Z')

describe('lerCabecalho', () => {
  it('lê missão (UTF-16 com acento), porcentagem e data', () => {
    const c = lerCabecalho(arquivoSave('Tá nervoso? Vai pescar', 2.97, D1))
    expect(c).toEqual({
      missao: 'Tá nervoso? Vai pescar',
      porcentagem: expect.closeTo(2.97, 4),
      data: D1.getTime() / 1000
    })
  })
  it('recusa o que não começa com ASAV ou é curto demais', () => {
    const b = arquivoSave('x', 1, D1)
    b.write('XXXX', 0, 'latin1')
    expect(lerCabecalho(b)).toBeNull()
    expect(lerCabecalho(arquivoSave('x', 1, D1).subarray(0, 0x100))).toBeNull()
  })
  it('porcentagem fora de 0 a 100 e data absurda viram null', () => {
    const b = arquivoSave('x', 250, D1)
    b.writeUInt32LE(5, 0x20)
    expect(lerCabecalho(b)).toMatchObject({ porcentagem: null, data: null })
  })
  it('título sem o 0 final para na porcentagem', () => {
    const b = arquivoSave('', 1, D1)
    b.fill(0x41, 0x28, 0x158)
    expect(lerCabecalho(b)!.missao.length).toBe((0x158 - 0x28) / 2)
  })
})

describe('listarSaves', () => {
  it('lista só os slots SARC, com a versão mais nova de cada um, do mais novo ao mais velho', async () => {
    const saves = join(raiz, 'saves')
    await gravarSave(saves, 'SARC0000', 1, arquivoSave('Prólogo', 1.5, D1))
    await gravarSave(saves, 'SARC0015', 297, arquivoSave('(Salvamento automático) A', 8.91, D2))
    await gravarSave(saves, 'SARC0015', 1, arquivoSave('(Salvamento automático) B', 0.99, D3))
    await gravarSave(saves, 'Player', 4, arquivoSave('Player', 0, D3))
    await gravarSave(saves, 'SARC0002', 1, Buffer.from('lixo'))
    const lista = await listarSaves(saves)
    expect(lista.map((s) => [s.slot, s.missao, s.data])).toEqual([
      [15, '(Salvamento automático) B', D3.toISOString()],
      [0, 'Prólogo', D1.toISOString()]
    ])
  })
  it('pasta que não existe: lista vazia', async () => {
    expect(await listarSaves(join(raiz, 'nada'))).toEqual([])
  })
})

describe('achar a pasta saves', () => {
  it('raizDoManifesto sobe até a pasta saves', () => {
    expect(raizDoManifesto('a/saves/0009/guid/SARC0000~f3a9b4e1a0576c96/v1/manifest')).toBe(
      'a/saves'
    )
    expect(raizDoManifesto('saves\\0009\\guid\\SARC0000~f3a9b4e1a0576c96\\v1\\manifest')).toBe(
      'saves'
    )
    expect(raizDoManifesto('0009/guid/SARC0000~f3a9b4e1a0576c96/v1/manifest')).toBe('')
    expect(raizDoManifesto('a/b/c/SARC0000/v1/manifest')).toBeNull()
    expect(raizDoManifesto('guid/SARC0000~f3a9b4e1a0576c96/v1/manifest')).toBeNull()
  })
  it('raizMaisRasa', () => {
    expect(raizMaisRasa(['a/b/saves', 'x/saves', 'a/b/c'])).toBe('x/saves')
    expect(raizMaisRasa([])).toBeNull()
  })
  it('acha dentro de uma instalação (data\\7952987A\\saves) sem entrar no cache', async () => {
    const inst = join(raiz, 'DropItLikeItsHot')
    await gravarSave(
      join(inst, 'data', '7952987A', 'saves'),
      'SARC0000',
      1,
      arquivoSave('A', 1, D1)
    )
    await gravarSave(join(inst, 'cache', 'x', 'saves'), 'SARC0000', 1, arquivoSave('B', 1, D1))
    expect(await acharPastaSaves(inst)).toBe(join(inst, 'data', '7952987A', 'saves'))
    expect(await acharPastaSaves(join(inst, 'data', '7952987A', 'saves'))).toBe(
      join(inst, 'data', '7952987A', 'saves')
    )
    expect(await acharPastaSaves(join(raiz, 'vazia'))).toBeNull()
  })
})

describe('savesEscolhidos', () => {
  it('extrai um .zip e acha a pasta saves dentro dele', async () => {
    const conteudo = arquivoSave('Do zip', 12, D2)
    const base = 'backup/7952987A/saves/0009000000000001/guid/SARC0003~f3a9b4e1a0576c96/v1/'
    const zip = join(raiz, 'meus saves.zip')
    await writeFile(
      zip,
      criarZip([
        { nome: `${base}0`, dados: conteudo },
        { nome: `${base}manifest`, dados: 'm' },
        { nome: 'backup/7952987A/settings.ini', dados: 'x' }
      ])
    )
    const tmp = join(raiz, 'tmp')
    const pasta = await savesEscolhidos(zip, tmp)
    expect(pasta).toBe(join(tmp, 'backup', '7952987A', 'saves'))
    expect((await listarSaves(pasta)).map((s) => s.missao)).toEqual(['Do zip'])
  })
  it('recusa .zip ou pasta sem saves', async () => {
    const zip = join(raiz, 'vazio.zip')
    await writeFile(zip, criarZip([{ nome: 'leia.txt', dados: 'oi' }]))
    await expect(savesEscolhidos(zip, join(raiz, 'tmp'))).rejects.toThrow(/Não achei saves/)
    await mkdir(join(raiz, 'pasta'))
    await expect(savesEscolhidos(join(raiz, 'pasta'), join(raiz, 'tmp'))).rejects.toThrow(
      /Não achei saves/
    )
  })
})

describe('substituirSaves', () => {
  it('troca a pasta inteira e não deixa sobras', async () => {
    const origem = join(raiz, 'a', 'saves')
    const destino = join(raiz, 'b', 'saves')
    await gravarSave(origem, 'SARC0001', 1, arquivoSave('Novo', 5, D3))
    await gravarSave(destino, 'SARC0009', 1, arquivoSave('Velho', 50, D1))
    await writeFile(join(raiz, 'b', 'settings.ini'), 'fica')
    await substituirSaves(origem, destino)
    expect((await listarSaves(destino)).map((s) => s.missao)).toEqual(['Novo'])
    expect(await readdir(join(raiz, 'b'))).toEqual(['saves', 'settings.ini'])
    expect(await readFile(join(raiz, 'b', 'settings.ini'), 'utf8')).toBe('fica')
    // A origem continua igual.
    expect((await listarSaves(origem)).map((s) => s.missao)).toEqual(['Novo'])
  })
  it('cria o destino quando ele não existe', async () => {
    const origem = join(raiz, 'a', 'saves')
    await gravarSave(origem, 'SARC0001', 1, arquivoSave('Novo', 5, D3))
    await substituirSaves(origem, join(raiz, 'c', 'data', 'saves'))
    expect(await listarSaves(join(raiz, 'c', 'data', 'saves'))).toHaveLength(1)
  })
  it('recusa origem e destino iguais ou um dentro do outro', async () => {
    const p = join(raiz, 'saves')
    await expect(substituirSaves(p, p.toUpperCase())).rejects.toThrow(/mesma pasta/)
    await expect(substituirSaves(p, join(p, 'x'))).rejects.toThrow(/mesma pasta/)
  })
})
