import { createHash } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { SavePronto } from '@shared/savesProntos'
import { criarZip, servidorArquivo, type ServidorTeste } from '../download/fixtures'
import { validarSavesProntos, carregarSavesProntos } from '../catalog'
import { arquivoSave } from './fixtures'
import { listarSaves } from './lerSaves'
import { baixarSavePronto } from './savesProntos'

let raiz: string
let servidor: ServidorTeste | undefined
beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'lvi-prontos-'))
})
afterEach(async () => {
  await servidor?.fechar()
  servidor = undefined
  await rm(raiz, { recursive: true, force: true })
})

const SLOT =
  'saves/0009000000000001/00000000-0000-0000-0000-00007952987a/SARC0003~f3a9b4e1a0576c96/v1'
const zip = criarZip([
  { nome: `${SLOT}/0`, dados: arquivoSave('Coffee Break', 34.7, new Date('2026-12-01T10:00:00Z')) },
  { nome: `${SLOT}/1`, dados: Buffer.alloc(296) },
  { nome: `${SLOT}/manifest`, dados: 'SARC0003Save Game Data' }
])
const sha = createHash('sha256').update(zip).digest('hex')

const pronto = (url: string, sha256 = sha): SavePronto => ({
  id: 'cap2',
  nome: 'Capítulo 2',
  descricao: 'teste',
  porcentagem: 34.7,
  url,
  sha256,
  tamanho: zip.length,
  autor: { nome: 'Alguém', repo: 'alguem/repo', licenca: 'MIT' }
})

describe('baixarSavePronto', () => {
  it('baixa, confere o SHA-256 e devolve a pasta saves extraída', async () => {
    servidor = await servidorArquivo(zip)
    const pasta = await baixarSavePronto(pronto(servidor.url), join(raiz, 'tmp'))
    expect((await listarSaves(pasta)).map((s) => s.missao)).toEqual(['Coffee Break'])
  })

  it('recusa um arquivo com outro SHA-256', async () => {
    servidor = await servidorArquivo(zip)
    await expect(
      baixarSavePronto(pronto(servidor.url, '0'.repeat(64)), join(raiz, 'tmp'))
    ).rejects.toThrow(/diferente do esperado/)
  })
})

describe('catálogo de saves prontos', () => {
  it('o embutido é válido e cada arquivo vem de um commit fixo', () => {
    const c = carregarSavesProntos()
    expect(c.saves.length).toBeGreaterThan(5)
    for (const s of c.saves) expect(s.url).toMatch(/\/[0-9a-f]{40}\//)
  })

  it('recusa arquivo fora de um commit fixo, SHA-256 inválido e id repetido', () => {
    const base = carregarSavesProntos().saves[0]!
    const cat = (saves: unknown[]): unknown => ({ versao: 1, saves })
    expect(() =>
      validarSavesProntos(cat([{ ...base, url: base.url.replace(/[0-9a-f]{40}/, 'main') }]))
    ).toThrow(/commit/)
    expect(() => validarSavesProntos(cat([{ ...base, sha256: 'ABC' }]))).toThrow(/SHA-256/)
    expect(() => validarSavesProntos(cat([base, base]))).toThrow(/repetido/)
  })
})
