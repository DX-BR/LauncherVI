import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { criarExecutor } from './processos'

describe.runIf(process.platform === 'win32')('executor de .ps1', () => {
  let pasta: string
  beforeAll(async () => {
    pasta = await mkdtemp(join(tmpdir(), "lvi-ps 'x"))
  })
  afterAll(() => rm(pasta, { recursive: true, force: true }))

  const rodar = async (corpo: string, args: string[]) => {
    const script = join(pasta, 's.ps1')
    await writeFile(script, corpo)
    return criarExecutor(join(pasta, 'logs'))(script, args, {
      cwd: pasta,
      rotulo: 'teste',
      timeoutMs: 60_000
    })
  }

  it('lista vira array e caminho com aspas e espaço chega inteiro', async () => {
    const r = await rodar(
      'param([string]$Destino, [string[]]$Lista)\nWrite-Host "$($Lista.Count)|$Destino"',
      ['-Destino', pasta, '-Lista', 'A,B']
    )
    expect(r.codigo).toBe(0)
    expect(r.final).toContain(`2|${pasta}`)
    expect(await readFile(r.log, 'utf8')).toContain('saída: 0')
  }, 60_000)

  it('throw dá saída 1 e exit N é respeitado', async () => {
    expect((await rodar("$ErrorActionPreference = 'Stop'\nthrow 'falhou'", [])).codigo).toBe(1)
    expect((await rodar('exit 7', [])).codigo).toBe(7)
  }, 60_000)
})
