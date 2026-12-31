// Testes ponta a ponta (etapa 10): o app de verdade (out/, gerado pelo electron-vite build),
// aberto pelo Playwright, conversando com o ServidorFalso no lugar do GitHub.
// Cada teste usa pastas temporárias próprias: nada encosta no %APPDATA%/%LOCALAPPDATA% real.
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import {
  _electron as electron,
  expect,
  test as base,
  type ElectronApplication,
  type Page
} from '@playwright/test'
import { cartao, HW_RTX_3060 } from './comum'
import { ServidorFalso } from './servidor-falso'

const RAIZ = resolve(__dirname, '..')

interface Ambiente {
  servidor: ServidorFalso
  /** Faz o papel do %LOCALAPPDATA% (apps, downloads, backups, state.json). */
  local: string
  pastaJogo: string
  abrir: () => Promise<{ app: ElectronApplication; janela: Page }>
}

const test = base.extend<{ amb: Ambiente }>({
  // eslint-disable-next-line no-empty-pattern
  amb: async ({}, usar) => {
    const raiz = mkdtempSync(join(tmpdir(), 'launchervi-e2e-'))
    const local = join(raiz, 'local')
    const roaming = join(raiz, 'roaming')
    const dados = join(roaming, 'LauncherVI')
    const pastaJogo = join(raiz, 'jogo')
    for (const p of [local, dados, pastaJogo]) mkdirSync(p, { recursive: true })
    // Pasta do jogo mínima: o executável basta para ser aceita (sem .rpf ela vira aviso).
    writeFileSync(join(pastaJogo, 'game_scarlett_master.exe'), 'falso')
    writeFileSync(join(dados, 'preferencias.json'), JSON.stringify({ pastaJogo, idioma: 'pt-BR' }))

    const servidor = new ServidorFalso()
    await servidor.iniciar()
    const abertos: ElectronApplication[] = []

    await usar({
      servidor,
      local,
      pastaJogo,
      abrir: async () => {
        const app = await electron.launch({
          args: ['.'],
          cwd: RAIZ,
          env: {
            ...process.env,
            LOCALAPPDATA: local,
            APPDATA: roaming,
            LAUNCHERVI_E2E_SERVIDOR: servidor.endereco,
            LAUNCHERVI_E2E_DADOS: dados,
            LAUNCHERVI_SIMULAR_HW: JSON.stringify(HW_RTX_3060),
            LAUNCHERVI_GITHUB_TOKEN: '',
            ELECTRON_RENDERER_URL: ''
          }
        })
        abertos.push(app)
        const janela = await app.firstWindow()
        await janela.waitForLoadState('domcontentloaded')
        return { app, janela }
      }
    })

    for (const app of abertos) await app.close().catch(() => undefined)
    await servidor.parar()
    rmSync(raiz, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 })
  }
})

/** Pacote do Clancy: extrai direto, a versão real vem do arquivo VERSION. */
const pacoteClancy = (versao: string) => ({
  nome: `Clancy-${versao}.zip`,
  arquivos: [
    { nome: 'Clancy Launcher.exe', dados: 'falso' },
    { nome: 'VERSION', dados: `${versao}\n` },
    { nome: 'data/leia-me.txt', dados: 'pasta de saves', deflate: true }
  ]
})

test('lista os projetos do catálogo com as versões vindas da API', async ({ amb }) => {
  amb.servidor.publicar('ka1qux/clancy-larp', {
    tag: 'v1.6.2',
    publicadoEm: '2026-12-01T10:00:00Z',
    pacotes: [pacoteClancy('1.6.2')]
  })
  const { janela } = await amb.abrir()

  const catalogo = JSON.parse(readFileSync(join(RAIZ, 'catalog', 'projects.json'), 'utf8')) as {
    projetos: { nome: string; oculto?: string }[]
  }
  const visiveis = catalogo.projetos.filter((p) => !p.oculto)
  await expect(janela.locator('article.cartao-projeto')).toHaveCount(visiveis.length)
  for (const p of visiveis) await expect(cartao(janela, p.nome)).toHaveCount(1)

  const clancy = cartao(janela, 'Clancy')
  await expect(clancy).toContainText('v1.6.2')
  await expect(clancy.getByRole('button', { name: 'Instalar', exact: true })).toBeEnabled()
  // Repo sem releases: o cartão mostra o traço, sem erro.
  await expect(cartao(janela, 'Tequila')).not.toContainText('não deu para consultar')
  expect(amb.servidor.pedidos).toContain('/api.github.com/repos/ka1qux/clancy-larp/releases')
})

test('instala, atualiza e desinstala o Clancy sem perder os saves', async ({ amb }) => {
  amb.servidor.publicar('ka1qux/clancy-larp', {
    tag: 'v1.0.0',
    publicadoEm: '2026-11-01T10:00:00Z',
    pacotes: [pacoteClancy('1.0.0')]
  })
  const { janela } = await amb.abrir()
  const clancy = cartao(janela, 'Clancy')

  await clancy.getByRole('button', { name: 'Instalar', exact: true }).click()
  await expect(clancy.getByRole('button', { name: 'Jogar' })).toBeVisible({ timeout: 30_000 })
  await expect(clancy).toContainText('v1.0.0')

  const estado = () =>
    JSON.parse(readFileSync(join(amb.local, 'LauncherVI', 'state.json'), 'utf8')) as {
      projetos: Record<string, { pasta: string; tag: string }>
    }
  const pasta = estado().projetos['clancy']!.pasta
  expect(existsSync(join(pasta, 'Clancy Launcher.exe'))).toBe(true)
  // O launcher já gravou a pasta do jogo onde o Clancy Launcher lê.
  expect(readFileSync(join(pasta, 'launcher.ini'), 'utf8')).toContain(amb.pastaJogo)
  writeFileSync(join(pasta, 'data', 'save.dat'), 'progresso do jogador')

  // Sai uma versão nova: "Verificar agora" na página do projeto acha, e atualiza por cima.
  amb.servidor.publicar('ka1qux/clancy-larp', {
    tag: 'v1.1.0',
    publicadoEm: '2026-12-01T10:00:00Z',
    pacotes: [pacoteClancy('1.1.0')]
  })
  await clancy.getByRole('button', { name: 'Detalhes' }).click()
  await janela.getByRole('button', { name: 'Verificar agora' }).click()
  const instalacao = janela.locator('section.instalacao')
  await instalacao.getByRole('button', { name: 'Atualizar para v1.1.0' }).click()
  await expect(instalacao.locator('.linha-instalacao strong')).toHaveText('v1.1.0', {
    timeout: 30_000
  })
  expect(readFileSync(join(pasta, 'VERSION'), 'utf8').trim()).toBe('1.1.0')
  expect(readFileSync(join(pasta, 'data', 'save.dat'), 'utf8')).toBe('progresso do jogador')

  // Desinstala mantendo os saves: a pasta some e o backup fica.
  await instalacao.getByRole('button', { name: 'Desinstalar' }).click()
  await instalacao.locator('.confirmacao').getByRole('button', { name: 'Desinstalar' }).click()
  await expect(janela.locator('section.instalacao')).toHaveCount(0, { timeout: 30_000 })
  expect(existsSync(pasta)).toBe(false)
  expect(estado().projetos['clancy']).toBeUndefined()
  const backups = join(amb.local, 'LauncherVI', 'backups', 'clancy')
  // backups\clancy\<data>\<nome da pasta da instalação>\data\save.dat (um backup antes de
  // atualizar e outro ao desinstalar).
  const salvos = readdirSync(backups, { recursive: true }).filter((f) =>
    /(^|[\\/])data[\\/]save\.dat$/.test(String(f))
  )
  expect(salvos.length).toBeGreaterThanOrEqual(2)
})

test('recusa um pacote cujo SHA-256 não confere, sem instalar nada', async ({ amb }) => {
  amb.servidor.publicar('RicerBoy/DropItLikeItsHot', {
    tag: 'v1.2.4.3',
    publicadoEm: '2026-12-01T10:00:00Z',
    pacotes: [
      {
        nome: 'Larp-dilih-1.2.4.3.zip',
        hashErrado: true,
        arquivos: [{ nome: 'larp-dilih-abc/larp-launcher.exe', dados: 'falso' }]
      }
    ]
  })
  const { janela } = await amb.abrir()
  const dilih = cartao(janela, 'DropItLikeItsHot')
  await dilih.getByRole('button', { name: 'Instalar', exact: true }).click()
  await expect(dilih.locator('p.erro')).toBeVisible({ timeout: 30_000 })
  await expect(dilih.locator('p.erro')).toHaveAttribute('title', /SHA-256/)
  await expect(dilih.getByRole('button', { name: 'Instalar', exact: true })).toBeVisible()

  const apps = join(amb.local, 'LauncherVI', 'apps', 'dilih')
  expect(existsSync(apps) ? readdirSync(apps) : []).toEqual([])
  const downloads = join(amb.local, 'LauncherVI', 'downloads', 'dilih')
  const sobras = existsSync(downloads) ? readdirSync(downloads, { recursive: true }) : []
  expect(sobras.filter((f) => String(f).endsWith('.zip') || String(f).endsWith('.part'))).toEqual(
    []
  )
})

test('Jogar no AURA acompanha o processo e traduz o código de erro', async ({ amb }) => {
  // O launch-aura.ps1 falso sai com o código do "Device Removed" (0x887A0006).
  amb.servidor.publicar('nogueiraaaabb/aura', {
    tag: 'v1.1.0',
    publicadoEm: '2026-12-01T10:00:00Z',
    // Um pacote por variante: a tela escolhe a da placa deste PC.
    pacotes: [
      'AURA-v1.1.0-NVIDIA-windows',
      'AURA-v1.1.0-AMD-windows',
      'AURA-RX580-v1.1.0-windows'
    ].map((nome) => ({
      nome: `${nome}.zip`,
      arquivos: [
        {
          nome: `${nome}/bin/launch-aura.ps1`,
          dados:
            'Write-Output "aura falso"\r\n$p = @{ ExitCode = -2005270523 }\r\nexit $p.ExitCode\r\n'
        },
        { nome: `${nome}/aura.cmd`, dados: 'falso' },
        { nome: `${nome}/options.ini`, dados: '[aura]\r\n' }
      ]
    }))
  })
  const { janela } = await amb.abrir()
  const aura = cartao(janela, 'AURA')
  await aura.getByRole('button', { name: 'Instalar', exact: true }).click()
  const jogar = aura.getByRole('button', { name: 'Jogar' })
  await expect(jogar).toBeEnabled({ timeout: 30_000 })
  await jogar.click()

  await aura.getByRole('button', { name: 'Detalhes' }).click()
  const diagnostico = janela.locator('.diagnostico')
  await expect(diagnostico).toBeVisible({ timeout: 30_000 })
  await expect(janela.locator('section.instalacao')).toContainText('-2005270523')
  await expect(diagnostico).toContainText(/Device Removed|removid/i)
})

test('a foto do destaque fica na coluna dela mesmo com o texto do cartão alto', async ({ amb }) => {
  const { app, janela } = await amb.abrir()
  const destaque = janela.locator('article.cartao-projeto.destaque')
  // O guia da primeira execução pode abrir por cima: o cartão só precisa estar na página.
  await destaque.waitFor({ state: 'attached' })

  for (const [largura, altura] of [
    [1000, 640],
    [1280, 800],
    [1900, 1000]
  ] as const) {
    await app.evaluate(
      ({ BrowserWindow }, t) => BrowserWindow.getAllWindows()[0]!.setContentSize(t[0], t[1]),
      [largura, altura] as const
    )
    await expect
      .poll(async () => Math.abs((await janela.evaluate<number>('innerWidth')) - largura))
      .toBeLessThanOrEqual(2)
    for (const corpoMinimo of ['0px', '700px']) {
      await destaque.locator('.corpo-cartao').evaluate((el, minimo) => {
        el.style.minHeight = minimo
      }, corpoMinimo)
      const capa = (await destaque.locator('.capa').boundingBox())!
      const coluna = (await destaque.locator('.capa-botao').boundingBox())!
      const caso = `janela ${largura}, corpo mínimo ${corpoMinimo}`
      expect(Math.abs(capa.width - coluna.width), `largura: ${caso}`).toBeLessThan(1)
      expect(Math.abs(capa.height - coluna.height), `altura: ${caso}`).toBeLessThan(1)
    }
  }
})

test('lista os servidores do AmericasM e abre o escolhido nele', async ({ amb }) => {
  const id = (n: number) => `cta:${n.toString(16).padStart(32, '0')}`
  amb.servidor.servidoresAmericasM = [
    { server_id: id(1), name: 'Vazio RP', players: 0, max_players: 64, tags: ['rp'] },
    { server_id: id(2), name: '<b>Praia</b>', players: 3, max_players: 32, tags: ['freeroam'] },
    { server_id: id(3), name: 'Lotado', players: 16, max_players: 16, tags: [] },
    { server_id: 'cta:invalido', name: 'Inválido', players: 9, max_players: 10, tags: [] }
  ]
  const { app, janela } = await amb.abrir()
  // No lugar do Windows: diz se o AmericasM está instalado e guarda os links em vez de abri-los.
  await app.evaluate(({ app, shell }) => {
    const falso = globalThis as unknown as { instalado: boolean; links: string[] }
    falso.instalado = false
    falso.links = []
    app.getApplicationInfoForProtocol = () =>
      falso.instalado
        ? Promise.resolve({
            path: process.execPath,
            name: 'AmericasM'
          } as Electron.ApplicationInfoForProtocolReturnValue)
        : Promise.reject(new Error('sem programa'))
    shell.openExternal = (link) => {
      falso.links.push(link)
      return Promise.resolve()
    }
  })
  const links = () => app.evaluate(() => (globalThis as unknown as { links: string[] }).links)
  const consultas = () => amb.servidor.pedidos.filter((p) => p.startsWith('/americasm.tech/'))

  // Nada é consultado antes de a página abrir.
  await expect(janela.locator('article.cartao-projeto').first()).toBeAttached()
  expect(consultas()).toEqual([])
  await janela.getByRole('button', { name: 'Servidores', exact: true }).click()
  const linhas = janela.locator('.lista-servidores li')
  await expect(linhas).toHaveCount(3)
  await expect(linhas.nth(1)).toContainText('<b>Praia</b>')
  expect(consultas()).toEqual(['/americasm.tech/v1/directory'])

  // Sem o AmericasM: oferece a página dele e não deixa entrar.
  const entrar = janela.getByRole('button', { name: 'Entrar em <b>Praia</b>' })
  await expect(entrar).toBeDisabled()
  await janela.getByRole('button', { name: 'Baixar o AmericasM' }).click()
  await expect.poll(links).toEqual(['https://americasm.tech/download'])

  await app.evaluate(() => {
    ;(globalThis as unknown as { instalado: boolean }).instalado = true
  })
  await janela.getByRole('button', { name: 'Atualizar lista' }).click()
  await expect(entrar).toBeEnabled()
  await expect(janela.getByRole('button', { name: 'Entrar em Lotado' })).toBeDisabled()
  await janela.getByRole('searchbox').fill('FREEROAM')
  await expect(linhas).toHaveCount(1)
  await entrar.click()
  await expect(janela.getByRole('status')).toContainText('no AmericasM')
  expect(await links()).toEqual(['https://americasm.tech/download', `americasm://connect/${id(2)}`])
})
