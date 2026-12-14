import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { EXE_JOGO } from './pastaJogo'
import { procurarJogo } from './procurarJogo'

let raiz: string

async function exe(...partes: string[]): Promise<string> {
  const arquivo = join(raiz, ...partes, EXE_JOGO)
  await mkdir(dirname(arquivo), { recursive: true })
  await writeFile(arquivo, '')
  return dirname(arquivo)
}

beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'launchervi-busca-'))
})
afterEach(() => rm(raiz, { recursive: true, force: true }))

describe('procurarJogo', () => {
  it('acha as pastas com o executável, as mais rasas primeiro', async () => {
    const funda = await exe('Jogos', 'dumps', 'GTA VI 1.0.2.1')
    const rasa = await exe('XboxGames')
    const r = await procurarJogo({ raizes: [raiz] })
    expect(r.achadas).toEqual([rasa, funda])
    expect(r.tempoEsgotado).toBe(false)
  })

  it('respeita a profundidade máxima', async () => {
    await exe('a', 'b', 'c')
    expect((await procurarJogo({ raizes: [raiz], profundidadeMax: 2 })).achadas).toEqual([])
    expect((await procurarJogo({ raizes: [raiz], profundidadeMax: 3 })).achadas).toHaveLength(1)
  })

  it('pula pastas do sistema e pastas ocultas', async () => {
    await exe('Windows', 'jogo')
    await exe('$Recycle.Bin', 'jogo')
    await exe('.cache', 'jogo')
    await exe('AppData', 'jogo')
    expect((await procurarJogo({ raizes: [raiz] })).achadas).toEqual([])
  })

  it('para no limite de achados', async () => {
    for (let i = 0; i < 4; i++) await exe(`copia${i}`)
    expect((await procurarJogo({ raizes: [raiz], maxAchados: 2 })).achadas).toHaveLength(2)
  })

  it('para quando o tempo acaba e avisa', async () => {
    await exe('a', 'b')
    let t = 0
    // Cada consulta ao relógio avança 1 s; o limite de 2,5 s acaba antes de chegar em a\b.
    const r = await procurarJogo({
      raizes: [raiz],
      tempoMaxMs: 2500,
      paralelo: 1,
      agora: () => (t += 1000)
    })
    expect(r.tempoEsgotado).toBe(true)
    expect(r.achadas).toEqual([])
  })

  it('ignora raiz que não existe', async () => {
    const r = await procurarJogo({ raizes: [join(raiz, 'nao-existe')] })
    expect(r).toEqual({ achadas: [], pastasLidas: 0, tempoEsgotado: false })
  })
})
