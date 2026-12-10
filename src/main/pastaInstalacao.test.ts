import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { validarPastaInstalacao } from './pastaInstalacao'

const env = {
  ProgramFiles: 'C:\\Program Files',
  'ProgramFiles(x86)': 'C:\\Program Files (x86)',
  SystemRoot: 'C:\\Windows'
}

describe('validarPastaInstalacao', () => {
  let temp: string | null = null
  afterEach(async () => {
    if (temp) await rm(temp, { recursive: true, force: true })
    temp = null
  })

  it('aceita uma pasta gravável, criando-a, e não deixa o arquivo de teste', async () => {
    temp = await mkdtemp(join(tmpdir(), 'lvi-inst-'))
    const pasta = join(temp, 'Jogos', 'LauncherVI')
    expect(await validarPastaInstalacao(pasta, env)).toBe(pasta)
    expect(await readdir(pasta)).toEqual([])
  })

  it('recusa Program Files, Windows e a raiz do disco', async () => {
    await expect(validarPastaInstalacao('C:\\Program Files\\LauncherVI', env)).rejects.toThrow(
      /Program Files/
    )
    await expect(validarPastaInstalacao('c:\\program files (x86)\\x', env)).rejects.toThrow(
      /administrador/
    )
    await expect(validarPastaInstalacao('C:\\Windows\\Temp\\x', env)).rejects.toThrow(/Windows/)
    await expect(validarPastaInstalacao('D:\\', env)).rejects.toThrow(/raiz/)
  })

  it('recusa caminho relativo ou de rede', async () => {
    await expect(validarPastaInstalacao('apps', env)).rejects.toThrow(/disco/)
    await expect(validarPastaInstalacao('\\\\servidor\\jogos', env)).rejects.toThrow(/disco/)
  })

  it('não confunde pastas com o mesmo começo de nome', async () => {
    temp = await mkdtemp(join(tmpdir(), 'lvi-inst-'))
    const pasta = join(temp, 'x')
    await expect(
      validarPastaInstalacao(pasta, { ProgramFiles: join(temp, 'x-programas') })
    ).resolves.toBe(pasta)
  })
})
