import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { juntarPartes } from './juntar'

let pasta: string
beforeEach(async () => {
  pasta = await mkdtemp(join(tmpdir(), 'lvi-juntar-'))
})
afterEach(() => rm(pasta, { recursive: true, force: true }))

async function partes(conteudos: string[]): Promise<string[]> {
  const caminhos = conteudos.map((_, i) => join(pasta, `p.00${i + 1}`))
  await Promise.all(conteudos.map((c, i) => writeFile(caminhos[i]!, c)))
  return caminhos
}

describe('juntarPartes', () => {
  it('junta na ordem dada e informa o progresso até o total', async () => {
    const destino = join(pasta, 'inteiro.zip')
    const feitos: number[] = []
    await juntarPartes(await partes(['AAA', 'BB', 'C']), destino, {
      onProgresso: (f) => feitos.push(f)
    })
    expect(await readFile(destino, 'utf8')).toBe('AAABBC')
    expect(feitos.at(-1)).toBe(6)
    expect((await readdir(pasta)).sort()).toEqual(['inteiro.zip', 'p.001', 'p.002', 'p.003'])
  })

  it('parte faltando: falha e não deixa arquivo parcial nem o destino', async () => {
    const caminhos = await partes(['AAA', 'BB'])
    await rm(caminhos[1]!)
    const destino = join(pasta, 'inteiro.zip')
    await expect(juntarPartes(caminhos, destino)).rejects.toThrow()
    expect((await readdir(pasta)).sort()).toEqual(['p.001'])
  })

  it('cancelar no meio da junção apaga o parcial', async () => {
    const caminhos = await partes(['A'.repeat(3_000_000), 'B'.repeat(3_000_000)])
    const destino = join(pasta, 'inteiro.zip')
    const ctl = new AbortController()
    await expect(
      juntarPartes(caminhos, destino, { signal: ctl.signal, onProgresso: () => ctl.abort() })
    ).rejects.toThrow()
    expect((await readdir(pasta)).sort()).toEqual(['p.001', 'p.002'])
  })
})
