// Teste no launcher INSTALADO pelo instalador NSIS, numa máquina limpa (o runner windows-latest do
// CI, job "maquina-limpa" do .github/workflows/ci.yml), com a API real do GitHub: instala o Clancy
// (o pacote menor, ~22 MB), confere e desinstala. Usa o %APPDATA%/%LOCALAPPDATA% de verdade da
// máquina, por isso só roda no CI (CI e LAUNCHERVI_EXE definidos); fora dele é pulado.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { _electron as electron, expect, test } from '@playwright/test'
import { cartao, HW_RTX_3060 } from './comum'

const EXE = process.env['LAUNCHERVI_EXE']

test.skip(!EXE || !process.env['CI'], 'só no CI, com o launcher instalado (LAUNCHERVI_EXE)')

test('o launcher instalado baixa, instala e desinstala o Clancy pela API real', async () => {
  test.setTimeout(10 * 60_000)
  const roaming = join(process.env['APPDATA']!, 'LauncherVI')
  const local = join(process.env['LOCALAPPDATA']!, 'LauncherVI')
  // Máquina limpa: a interface em pt-BR para os textos baterem (o Windows do runner é em inglês) e o
  // guia da primeira execução já visto (sem jogo nem projeto, ele abriria por cima da lista).
  mkdirSync(roaming, { recursive: true })
  writeFileSync(
    join(roaming, 'preferencias.json'),
    JSON.stringify({ idioma: 'pt-BR', guiaVisto: true })
  )

  const app = await electron.launch({
    executablePath: EXE!,
    env: { ...process.env, LAUNCHERVI_SIMULAR_HW: JSON.stringify(HW_RTX_3060) }
  })
  try {
    const janela = await app.firstWindow()
    const clancy = cartao(janela, 'Clancy')
    const instalar = clancy.getByRole('button', { name: 'Instalar', exact: true })
    await expect(instalar).toBeEnabled({ timeout: 60_000 })
    await instalar.click()
    await expect(clancy.getByRole('button', { name: 'Jogar' })).toBeVisible({ timeout: 5 * 60_000 })

    const estado = JSON.parse(readFileSync(join(local, 'state.json'), 'utf8')) as {
      projetos: Record<string, { pasta: string; tag: string }>
    }
    const inst = estado.projetos['clancy']!
    expect(existsSync(join(inst.pasta, 'Clancy Launcher.exe'))).toBe(true)
    expect(existsSync(join(inst.pasta, 'VERSION'))).toBe(true)

    await clancy.getByRole('button', { name: 'Detalhes' }).click()
    const instalacao = janela.locator('section.instalacao')
    await instalacao.getByRole('button', { name: 'Desinstalar' }).click()
    const confirmacao = instalacao.locator('.confirmacao')
    await confirmacao.getByRole('checkbox').check()
    await confirmacao.getByRole('button', { name: 'Desinstalar' }).click()
    await expect(janela.locator('section.instalacao')).toHaveCount(0, { timeout: 60_000 })
    expect(existsSync(inst.pasta)).toBe(false)
  } finally {
    await app.close()
  }
})
