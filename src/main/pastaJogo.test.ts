import { mkdir, mkdtemp, rm, truncate, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ARQUIVO_TTDB, EXE_JOGO, TAMANHO_TTDB, validarPastaJogo } from './pastaJogo'

let raiz: string

async function criar(caminho: string, tamanho = 0): Promise<void> {
  await mkdir(dirname(caminho), { recursive: true })
  await writeFile(caminho, '')
  if (tamanho) await truncate(caminho, tamanho)
}

/** Monta uma pasta de jogo falsa (só nomes e tamanhos, sem conteúdo real). */
async function jogoFalso(pasta: string, { ttdb = TAMANHO_TTDB as number | null, rpf = true } = {}) {
  await criar(join(pasta, EXE_JOGO))
  if (rpf) await criar(join(pasta, 'common.rpf'))
  if (ttdb !== null) await criar(join(pasta, ARQUIVO_TTDB), ttdb)
}

beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'launchervi-jogo-'))
})
afterEach(() => rm(raiz, { recursive: true, force: true }))

describe('validarPastaJogo', () => {
  it('aceita uma pasta completa sem avisos', async () => {
    await jogoFalso(raiz)
    expect(await validarPastaJogo(raiz)).toEqual({
      pasta: raiz,
      valida: true,
      erros: [],
      avisos: []
    })
  })

  it('recusa pasta sem o executável do jogo', async () => {
    await criar(join(raiz, 'outra-coisa.exe'))
    const r = await validarPastaJogo(raiz)
    expect(r.valida).toBe(false)
    expect(r.erros).toEqual([
      `Não achei o ${EXE_JOGO} nesta pasta. Escolha a pasta do jogo que tem esse arquivo e os arquivos .rpf.`
    ])
    expect(r.sugestao).toBeUndefined()
  })

  it('quando o jogo está numa subpasta, recusa e sugere a subpasta', async () => {
    const sub = join(raiz, 'Jogo')
    await jogoFalso(sub)
    const r = await validarPastaJogo(raiz)
    expect(r.valida).toBe(false)
    expect(r.sugestao).toBe(sub)
    expect(r.erros[0]).toContain(`está em "${sub}"`)
  })

  it('recusa pasta que não existe e arquivo no lugar de pasta', async () => {
    expect((await validarPastaJogo(join(raiz, 'nao-existe'))).erros).toEqual([
      'A pasta não existe ou não pode ser lida.'
    ])
    await criar(join(raiz, 'arquivo.txt'))
    expect((await validarPastaJogo(join(raiz, 'arquivo.txt'))).erros).toEqual([
      'Isto é um arquivo, não uma pasta.'
    ])
  })

  it('aceita, mas avisa, cópia sem o banco de texturas (pasta graphics)', async () => {
    await jogoFalso(raiz, { ttdb: null })
    const r = await validarPastaJogo(raiz)
    expect(r.valida).toBe(true)
    expect(r.avisos).toHaveLength(1)
    expect(r.avisos[0]).toMatch(
      /^Falta o arquivo .*ttdb_graphics\.ttpf.*fechar depois da tela de título/
    )
  })

  it('avisa quando o banco de texturas tem tamanho errado', async () => {
    await jogoFalso(raiz, { ttdb: 1000 })
    const r = await validarPastaJogo(raiz)
    expect(r.valida).toBe(true)
    expect(r.avisos[0]).toMatch(/tem 1\.000 bytes, mas deveria ter 34\.411\.776/)
  })

  it('avisa quando não há arquivos .rpf', async () => {
    await jogoFalso(raiz, { rpf: false })
    expect((await validarPastaJogo(raiz)).avisos).toEqual([
      'Não há arquivos .rpf nesta pasta: a cópia do jogo pode estar incompleta.'
    ])
  })
})
