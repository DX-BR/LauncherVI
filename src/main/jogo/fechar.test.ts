import { spawn, type ChildProcess } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { lerProcessosPartida, processosPartida, type AlvoPartida } from './fechar'

describe('lerProcessosPartida', () => {
  it('aceita lista, objeto sozinho e saída vazia', () => {
    expect(lerProcessosPartida('')).toEqual([])
    expect(lerProcessosPartida('[]')).toEqual([])
    expect(lerProcessosPartida('{"pid":5,"nome":"larp.exe","janela":true}')).toEqual([
      { pid: 5, nome: 'larp.exe', janela: true }
    ])
    expect(lerProcessosPartida('[{"pid":1,"nome":"cmd.exe","janela":false},{"pid":"x"}]')).toEqual([
      { pid: 1, nome: 'cmd.exe', janela: false }
    ])
  })
})

/**
 * Processos reais: um cmd.exe (a raiz, como o que o LauncherVI inicia) abre um PowerShell com uma
 * janela invisível e fora da tela. Uma janela fecha com o WM_CLOSE; a outra cancela o fechamento.
 */
describe.runIf(process.platform === 'win32')('processosPartida (Windows)', () => {
  let base: string
  const filhos: ChildProcess[] = []

  beforeAll(async () => {
    base = await mkdtemp(join(tmpdir(), 'lvi-fechar-'))
  })
  afterAll(async () => {
    for (const f of filhos)
      if (f.exitCode === null) spawn('taskkill', ['/T', '/F', '/PID', String(f.pid)])
    await rm(base, { recursive: true, force: true }).catch(() => undefined)
  })

  async function abrirJanela(ignora: boolean): Promise<AlvoPartida> {
    const script = join(base, `janela-${ignora ? 'ignora' : 'fecha'}.ps1`)
    await writeFile(
      script,
      [
        'Add-Type -AssemblyName System.Windows.Forms, System.Drawing',
        '$f = New-Object Windows.Forms.Form',
        "$f.Text = 'LauncherVI teste'",
        // Sem ShowInTaskbar = $false: a janela ganharia uma dona e deixaria de ser a principal.
        '$f.Opacity = 0',
        "$f.StartPosition = 'Manual'",
        '$f.Location = New-Object Drawing.Point(-3000, -3000)',
        ignora ? '$f.Add_FormClosing({ $_.Cancel = $true })' : '',
        '[Windows.Forms.Application]::Run($f)'
      ].join('\r\n')
    )
    const desde = new Date()
    const raiz = spawn(
      'cmd.exe',
      ['/d', '/c', 'powershell.exe', '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script],
      { windowsHide: true, stdio: 'ignore' }
    )
    filhos.push(raiz)
    const alvo: AlvoPartida = { raiz: raiz.pid, desde, pasta: join(base, 'instalacao') }
    await vi.waitFor(
      async () => {
        const ps = await processosPartida('listar', alvo)
        expect(ps.some((p) => p.nome.toLowerCase() === 'powershell.exe' && p.janela)).toBe(true)
      },
      { timeout: 20_000, interval: 500 }
    )
    return alvo
  }

  it('fecha com o WM_CLOSE (a raiz sai junto)', async () => {
    const alvo = await abrirJanela(false)
    const antes = await processosPartida('fechar', alvo)
    expect(antes.map((p) => p.nome.toLowerCase())).toEqual(
      expect.arrayContaining(['cmd.exe', 'powershell.exe'])
    )
    await vi.waitFor(async () => expect(await processosPartida('listar', alvo)).toEqual([]), {
      timeout: 10_000,
      interval: 500
    })
  }, 40_000)

  it('ignora o WM_CLOSE e só sai quando forçado', async () => {
    const alvo = await abrirJanela(true)
    await processosPartida('fechar', alvo)
    await new Promise((r) => setTimeout(r, 2000))
    expect((await processosPartida('listar', alvo)).length).toBeGreaterThan(0)
    await processosPartida('forcar', alvo)
    await vi.waitFor(async () => expect(await processosPartida('listar', alvo)).toEqual([]), {
      timeout: 10_000,
      interval: 500
    })
  }, 40_000)

  it('processo que já saiu: nada a fechar', async () => {
    const desde = new Date()
    const p = spawn('cmd.exe', ['/d', '/c', 'exit 0'], { windowsHide: true, stdio: 'ignore' })
    await new Promise((r) => p.once('exit', r))
    const alvo: AlvoPartida = { raiz: p.pid, desde, pasta: join(base, 'instalacao') }
    expect(await processosPartida('fechar', alvo)).toEqual([])
    expect(await processosPartida('forcar', alvo)).toEqual([])
  }, 20_000)
})
