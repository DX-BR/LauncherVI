import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  LINK_POWERSHELL,
  LINK_VCREDIST,
  localizarPwsh,
  temVcRedistX64,
  textoProblemas,
  verificarSistema
} from './requisitos'

const ENV = {
  ProgramW6432: 'C:\\Program Files',
  ProgramFiles: 'C:\\Program Files',
  LOCALAPPDATA: 'C:\\Users\\Eu\\AppData\\Local',
  SystemRoot: 'C:\\Windows',
  PATH: 'C:\\Windows\\System32;D:\\Ferramentas'
}
const PWSH_PADRAO = join('C:\\Program Files', 'PowerShell', '7', 'pwsh.exe')
const PWSH_ALIAS = join(ENV.LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'pwsh.exe')
const PWSH_PATH = join('D:\\Ferramentas', 'pwsh.exe')

const existem = (...caminhos: string[]) => {
  const conjunto = new Set(caminhos.map((c) => c.toLowerCase()))
  return async (c: string): Promise<boolean> => conjunto.has(c.toLowerCase())
}

describe('localizarPwsh', () => {
  it('acha o da instalação padrão e confere que é a versão 7 ou maior', async () => {
    const rodar = vi.fn().mockResolvedValue('7\r\n')
    const r = await localizarPwsh({ ambiente: ENV, existe: existem(PWSH_PADRAO), rodar })
    expect(r).toBe(PWSH_PADRAO)
    expect(rodar).toHaveBeenCalledWith(PWSH_PADRAO, expect.arrayContaining(['-NoProfile']))
  })

  it('acha o alias do winget/Store e o que está no PATH', async () => {
    const rodar = vi.fn().mockResolvedValue('7')
    expect(await localizarPwsh({ ambiente: ENV, existe: existem(PWSH_ALIAS), rodar })).toBe(
      PWSH_ALIAS
    )
    expect(await localizarPwsh({ ambiente: ENV, existe: existem(PWSH_PATH), rodar })).toBe(
      PWSH_PATH
    )
  })

  it('versão abaixo de 7, alias quebrado ou nada instalado: null', async () => {
    const velho = vi.fn().mockResolvedValue('6')
    expect(await localizarPwsh({ ambiente: ENV, existe: existem(PWSH_PADRAO), rodar: velho })).toBe(
      null
    )
    const quebrado = vi.fn().mockRejectedValue(new Error('não é um aplicativo válido'))
    expect(
      await localizarPwsh({ ambiente: ENV, existe: existem(PWSH_ALIAS), rodar: quebrado })
    ).toBe(null)
    expect(await localizarPwsh({ ambiente: ENV, existe: existem(), rodar: velho })).toBe(null)
  })

  it('o alias quebrado não impede de usar o seguinte', async () => {
    const rodar = vi.fn(async (arquivo: string) => {
      if (arquivo === PWSH_ALIAS) throw new Error('alias')
      return '7'
    })
    const r = await localizarPwsh({
      ambiente: ENV,
      existe: existem(PWSH_ALIAS, PWSH_PATH),
      rodar
    })
    expect(r).toBe(PWSH_PATH)
  })
})

describe('temVcRedistX64', () => {
  const DLLS = ['vcruntime140.dll', 'vcruntime140_1.dll', 'msvcp140.dll'].map((d) =>
    join('C:\\Windows', 'System32', d)
  )

  it('pelo registro (Installed = 0x1)', async () => {
    const rodar = vi
      .fn()
      .mockResolvedValue('HKEY_LOCAL_MACHINE\\...\\x64\r\n    Installed    REG_DWORD    0x1\r\n')
    expect(await temVcRedistX64({ ambiente: ENV, existe: existem(), rodar })).toBe(true)
  })

  it('sem a chave, vale se as três DLLs do runtime estiverem em System32', async () => {
    const rodar = vi.fn().mockRejectedValue(new Error('não encontrado'))
    expect(await temVcRedistX64({ ambiente: ENV, existe: existem(...DLLS), rodar })).toBe(true)
    expect(await temVcRedistX64({ ambiente: ENV, existe: existem(...DLLS.slice(1)), rodar })).toBe(
      false
    )
  })

  it('chave com Installed = 0 e sem DLLs: não tem', async () => {
    const rodar = vi.fn().mockResolvedValue('    Installed    REG_DWORD    0x0\r\n')
    expect(await temVcRedistX64({ ambiente: ENV, existe: existem(), rodar })).toBe(false)
  })
})

describe('verificarSistema', () => {
  it('sem requisitos não consulta nada', async () => {
    const rodar = vi.fn()
    const r = await verificarSistema([], { ambiente: ENV, existe: existem(), rodar })
    expect(r).toEqual({ pwsh: null, problemas: [] })
    expect(rodar).not.toHaveBeenCalled()
  })

  it('falta tudo: um problema por requisito, cada um com o link', async () => {
    const rodar = vi.fn().mockRejectedValue(new Error('x'))
    const r = await verificarSistema(['pwsh', 'vcredist'], {
      ambiente: ENV,
      existe: existem(),
      rodar
    })
    expect(r.pwsh).toBeNull()
    expect(r.problemas.map((p) => p.requisito)).toEqual(['pwsh', 'vcredist'])
    expect(r.problemas[0]!.mensagem).toContain(LINK_POWERSHELL)
    expect(r.problemas[1]!.mensagem).toContain(LINK_VCREDIST)
    const texto = textoProblemas('VIctory Bogdy', r.problemas)
    expect(texto).toContain('VIctory Bogdy não pode ser aberto')
    expect(texto).toContain(LINK_VCREDIST)
  })

  it('tudo certo: devolve o caminho do pwsh e nenhum problema', async () => {
    const rodar = vi.fn(async (arquivo: string) =>
      arquivo === 'reg.exe' ? 'Installed    REG_DWORD    0x1' : '7'
    )
    const r = await verificarSistema(['pwsh', 'vcredist'], {
      ambiente: ENV,
      existe: existem(PWSH_PADRAO),
      rodar
    })
    expect(r).toEqual({ pwsh: PWSH_PADRAO, problemas: [] })
  })
})
