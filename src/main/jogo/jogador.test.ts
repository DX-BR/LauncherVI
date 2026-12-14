import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projeto } from '@shared/catalog'
import type { InfoHardware } from '@shared/hardware'
import type { Instalacao } from '@shared/instalacoes'
import type { OpcoesJogar, SessaoJogo } from '@shared/jogo'
import { adaptadorDe } from '../adaptadores'
import type { ComandoJogo } from '../adaptadores/tipos'
import { carregarCatalogo } from '../catalog'
import type { Executor } from '../instalacao/processos'
import type { AcaoProcessos, ProcessoPartida } from './fechar'
import { Jogador, type OpcoesJogador } from './jogador'
import { scriptTerminal, ultimasLinhas } from './processo'

const projeto = (id: string): Projeto => {
  const p = carregarCatalogo().projetos.find((x) => x.id === id)
  if (!p) throw new Error(id)
  return p
}

const hw = (fabricante: 'nvidia' | 'amd', vramGb: number): InfoHardware => {
  const gpu = { nome: 'GPU', fabricante, vramGb, driver: null }
  return { gpus: [gpu], gpuPrincipal: gpu, avx2: true, cpu: null, ramGb: 32, simulado: true }
}

let base: string
let pastaInst: string
let pastaJogo: string
const localAppDataReal = process.env['LOCALAPPDATA']

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'lvi-jogo-'))
  // O configure do DropItLikeItsHot grava em %LOCALAPPDATA%\larp-launcher.
  process.env['LOCALAPPDATA'] = join(base, 'local')
  pastaInst = join(base, 'apps', 'x')
  pastaJogo = join(base, 'Jogo')
  await mkdir(pastaInst, { recursive: true })
})
afterEach(async () => {
  process.env['LOCALAPPDATA'] = localAppDataReal
  await rm(base, { recursive: true, force: true })
})

function montar(
  id: string,
  extra: Partial<OpcoesJogador> = {}
): {
  jogador: Jogador
  sessoes: SessaoJogo[]
  comandos: ComandoJogo[]
  sair: (codigo: number | null) => void
  salvas: Record<string, OpcoesJogar>
} {
  const sessoes: SessaoJogo[] = []
  const comandos: ComandoJogo[] = []
  const salvas: Record<string, OpcoesJogar> = {}
  let sair: (c: number | null) => void = () => undefined
  const inst: Instalacao = {
    projetoId: id,
    varianteId: 'x',
    tag: 'v1',
    pasta: pastaInst,
    instaladoEm: '2026-12-09T00:00:00Z'
  }
  const executar: Executor = async () => ({ codigo: 0, log: join(base, 'x.log'), final: '' })
  const jogador = new Jogador({
    pastaLocal: base,
    adaptador: (p) => adaptadorDe(p.adaptador),
    instalacao: async () => inst,
    emOperacao: () => false,
    pastaJogo: async () => pastaJogo,
    hardware: async () => hw('nvidia', 8),
    opcoesSalvas: async (p) => salvas[p] ?? {},
    salvarOpcoes: async (p, op) => {
      salvas[p] = op
    },
    processosNaPasta: async () => [],
    executar,
    notificar: (s) => sessoes.push(s),
    intervaloJogoMs: 1,
    iniciar: async (c, log) => {
      comandos.push(c)
      await writeFile(log, '> cmd x\n  (em y)\n\nsaída do jogo\nexit 1\n')
      return { pid: 1, fim: new Promise((r) => (sair = r)) }
    },
    ...extra
  })
  return { jogador, sessoes, comandos, sair: (c) => sair(c), salvas }
}

const esperar = (cond: () => boolean): Promise<void> => vi.waitFor(() => expect(cond()).toBe(true))

describe('Jogador', () => {
  describe('jogar sem mods', () => {
    const scriptLarp = async (): Promise<void> => {
      await mkdir(join(pastaInst, 'bin'), { recursive: true })
      await writeFile(
        join(pastaInst, 'bin', 'launch.ps1'),
        '$p = Start-Process -FilePath $exe -NoNewWindow -PassThru -RedirectStandardOutput $log\r\nexit $p.ExitCode'
      )
    }

    it('LarpCity: LARP_NO_MODS=1 entra pelo intermediário, com a saída de sempre', async () => {
      await scriptLarp()
      const { jogador, sessoes, comandos, sair } = montar('larpcity', {
        temMods: async () => true
      })
      expect((await jogador.recursos(projeto('larpcity'))).semMods).toBe(true)
      const s = await jogador.jogar(projeto('larpcity'), { console: 'series-s', semMods: true })
      expect(s.semMods).toBe(true)
      const c = comandos[0]!
      expect(c.arquivo).toBe(join(base, 'tmp', 'jogar-sem-mods.ps1'))
      expect(c.args).toEqual(['-SeriesS'])
      expect(c.env).toEqual({
        LVI_SCRIPT: join(pastaInst, 'bin', 'launch.ps1'),
        LVI_INJETAR: 'LARP_NO_MODS=1',
        LVI_MANTER_SAIDA: '1'
      })
      expect(c.descricao).toBe('series-s.cmd sem mods')
      expect(await readFile(c.arquivo, 'utf8')).toContain('LVI_MANTER_SAIDA')
      // Caiu numa partida sem mods: não oferece tentar sem mods de novo.
      sair(1)
      await esperar(() => sessoes.at(-1)?.fase === 'encerrado')
      expect(sessoes.at(-1)?.ajuda?.semMods).toBeUndefined()
    })

    it('crash com mods na pasta oferece tentar de novo sem mods; sem mods, não', async () => {
      await scriptLarp()
      let temMods = true
      const { jogador, sessoes, sair } = montar('larpcity', { temMods: async () => temMods })
      await jogador.jogar(projeto('larpcity'))
      sair(1)
      await esperar(() => sessoes.at(-1)?.fase === 'encerrado')
      expect(sessoes.at(-1)?.ajuda).toEqual({ semMods: true })

      temMods = false
      await jogador.jogar(projeto('larpcity'))
      sair(1)
      await esperar(() => sessoes.filter((x) => x.fase === 'encerrado').length === 2)
      expect(sessoes.at(-1)?.ajuda).toEqual({})
      expect((await jogador.recursos(projeto('larpcity'))).semMods).toBe(false)
    })

    it('larp-amd pelo launcher: vai pelo modo direto sem trocar o modo escolhido', async () => {
      await mkdir(join(pastaInst, 'bin'), { recursive: true })
      await writeFile(join(pastaInst, 'bin', 'launch2.ps1'), 'Start-Process larp.exe')
      const { jogador, comandos, salvas } = montar('larp-amd', { temMods: async () => true })
      await jogador.jogar(projeto('larp-amd'), { modo: 'launcher', semMods: true })
      expect(comandos[0]?.env?.['LVI_SCRIPT']).toBe(join(pastaInst, 'bin', 'launch2.ps1'))
      expect(salvas['larp-amd']?.modo).toBe('launcher')
    })

    it('VODKA: vai pelo modo direto com LARP_NO_MODS=1 no vodka.exe', async () => {
      const { jogador, comandos, salvas } = montar('vodka', { temMods: async () => true })
      expect((await jogador.recursos(projeto('vodka'))).semMods).toBe(true)
      await jogador.jogar(projeto('vodka'), { modo: 'launcher', semMods: true })
      const c = comandos[0]!
      expect(c.arquivo).toBe(join(pastaInst, 'vodka.exe'))
      expect(c.env?.['LARP_NO_MODS']).toBe('1')
      expect(c.descricao).toMatch(/sem mods$/)
      expect(salvas['vodka']?.modo).toBe('launcher')
    })

    it('VODKA sem a pasta do jogo não tem como ir pelo modo direto', async () => {
      const { jogador } = montar('vodka', {
        temMods: async () => true,
        pastaJogo: async () => null
      })
      expect((await jogador.recursos(projeto('vodka'))).semMods).toBe(false)
    })

    it('sem script com Start-Process (DropItLikeItsHot) e pelo Clancy Launcher, não', async () => {
      for (const id of ['dilih', 'clancy']) {
        const { jogador } = montar(id, { temMods: async () => true })
        expect((await jogador.recursos(projeto(id))).semMods).toBe(false)
        await expect(jogador.jogar(projeto(id), { semMods: true })).rejects.toThrow(
          /não tem como iniciar sem mods/
        )
      }
      // LarpCity sem o launch.ps1 com Start-Process também não.
      const { jogador } = montar('larpcity', { temMods: async () => true })
      expect((await jogador.recursos(projeto('larpcity'))).semMods).toBe(false)
    })
  })

  it('LarpCity: grava a pasta do jogo, inicia e traduz o código de saída', async () => {
    const { jogador, sessoes, comandos, sair, salvas } = montar('larpcity')
    const s = await jogador.jogar(projeto('larpcity'), { console: 'series-x' })
    expect(s.fase).toBe('rodando')
    expect(comandos[0]?.args).toEqual([])
    expect(salvas['larpcity']).toEqual({ console: 'series-x' })
    expect(await readFile(join(pastaInst, 'game-dir.txt'), 'utf8')).toContain(pastaJogo)
    await expect(jogador.jogar(projeto('larpcity'))).rejects.toThrow(/já está rodando/)

    sair(0x887a0005)
    await esperar(() => sessoes.at(-1)?.fase === 'encerrado')
    const fim = sessoes.at(-1)
    expect(fim?.codigo).toBe(-2005270523)
    expect(fim?.codigoHex).toBe('0x887A0005')
    expect(fim?.diagnostico?.titulo).toMatch(/Device Removed/)
    expect(fim?.final).toBe('saída do jogo\nexit 1')
    // Depois de encerrar dá para jogar de novo; o console salvo vale como padrão.
    await jogador.jogar(projeto('larpcity'))
    expect(comandos[1]?.args).toEqual([])
  })

  it('crash poucos dias depois de trocar de versão: oferece voltar, preset e checagem', async () => {
    const inst: Instalacao = {
      projetoId: 'larpcity',
      varianteId: 'padrao',
      tag: 'v2',
      pasta: pastaInst,
      instaladoEm: '2026-12-01T00:00:00Z',
      trocaVersao: { tag: 'v1', varianteId: 'padrao', em: '2026-12-12T00:00:00Z' }
    }
    const { jogador, sessoes, sair } = montar('larpcity', {
      instalacao: async () => inst,
      agora: () => new Date('2026-12-14T00:00:00Z')
    })
    await jogador.jogar(projeto('larpcity'))
    sair(0x887a0005)
    await esperar(() => sessoes.at(-1)?.fase === 'encerrado')
    expect(sessoes.at(-1)?.ajuda).toEqual({ voltar: { tag: 'v1', baixar: true }, memoria: true })

    // Saída normal não tem ajuda.
    await jogador.jogar(projeto('larpcity'))
    sair(0)
    await esperar(() => sessoes.filter((x) => x.fase === 'encerrado').length === 2)
    expect(sessoes.at(-1)?.ajuda).toBeUndefined()
  })

  it('saída 0 não tem diagnóstico; launcher próprio não é diagnosticado', async () => {
    const a = montar('larpcity')
    await a.jogador.jogar(projeto('larpcity'))
    a.sair(0)
    await esperar(() => a.sessoes.at(-1)?.fase === 'encerrado')
    expect(a.sessoes.at(-1)?.diagnostico).toBeUndefined()

    const b = montar('clancy')
    await b.jogador.jogar(projeto('clancy'))
    b.sair(0xc0000005)
    await esperar(() => b.sessoes.at(-1)?.fase === 'encerrado')
    expect(b.sessoes.at(-1)?.codigo).toBe(-1073741819)
    expect(b.sessoes.at(-1)?.diagnostico).toBeUndefined()
  })

  it('launcher do projeto fechado com o jogo aberto: a partida segue até o jogo fechar', async () => {
    let olhadas = 0
    let jogoAberto = true
    const pedidos: [string, boolean | undefined][] = []
    const c = montar('clancy', {
      processosNaPasta: async (pasta, comJogo) => {
        pedidos.push([pasta, comJogo])
        // A checagem de antes de jogar não pede o jogo de outras pastas.
        if (!comJogo) return []
        olhadas++
        return jogoAberto ? ['game_scarlett_master.exe'] : []
      }
    })
    await c.jogador.jogar(projeto('clancy'))
    c.sair(0)
    await esperar(() => olhadas >= 3)
    expect(c.sessoes.at(-1)?.fase).toBe('rodando')
    expect(c.jogador.listar()[0]?.fase).toBe('rodando')
    await expect(c.jogador.jogar(projeto('clancy'))).rejects.toThrow(/já está rodando/)
    jogoAberto = false
    await esperar(() => c.sessoes.at(-1)?.fase === 'encerrado')
    expect(pedidos.at(-1)).toEqual([pastaInst, true])

    // O LarpCity roda o jogo direto: o fim do processo já é o fim da partida, sem olhar mais nada.
    const l = montar('larpcity', {
      processosNaPasta: async (_p, comJogo) => {
        if (comJogo) throw new Error('não devia olhar')
        return []
      }
    })
    await l.jogador.jogar(projeto('larpcity'))
    l.sair(0)
    await esperar(() => l.sessoes.at(-1)?.fase === 'encerrado')
  })

  it('launcher do projeto aberto sem o jogo não conta como jogando', async () => {
    // O que roda da instalação (e o game_scarlett_master.exe de qualquer pasta).
    let abertos: string[] = ['Clancy Launcher.exe']
    const c = montar('clancy', {
      processosNaPasta: async (_p, comJogo) => (comJogo ? abertos : [])
    })
    const s = await c.jogador.jogar(projeto('clancy'))
    expect(s.noJogo).toBe(false)
    // O núcleo carrega o jogo dentro dele (sem game_scarlett_master.exe): já é a partida.
    abertos = ['Clancy Launcher.exe', 'clancy.exe']
    await esperar(() => c.sessoes.at(-1)?.noJogo === true)
    expect(c.sessoes.at(-1)?.fase).toBe('rodando')
    // Fechou o jogo, o launcher segue aberto: a sessão continua, mas fora do jogo.
    abertos = ['clancy launcher.exe']
    await esperar(() => c.sessoes.at(-1)?.noJogo === false)
    expect(c.sessoes.at(-1)?.fase).toBe('rodando')
    // O jogo aberto de outra pasta também conta.
    abertos = ['Clancy Launcher.exe', 'game_scarlett_master.exe']
    await esperar(() => c.sessoes.at(-1)?.noJogo === true)

    // VODKA: o vodka.exe ao lado do vodka-launcher.exe é o jogo.
    let vodka: string[] = ['vodka-launcher.exe']
    const v = montar('vodka', {
      processosNaPasta: async (_p, comJogo) => (comJogo ? vodka : [])
    })
    expect((await v.jogador.jogar(projeto('vodka'))).noJogo).toBe(false)
    vodka = ['vodka-launcher.exe', 'vodka.exe']
    await esperar(() => v.sessoes.at(-1)?.noJogo === true)

    // O LarpCity roda o jogo direto: a sessão já é a partida.
    const l = montar('larpcity', {
      processosNaPasta: async (_p, comJogo) => {
        if (comJogo) throw new Error('não devia olhar')
        return []
      }
    })
    expect((await l.jogador.jogar(projeto('larpcity'))).noJogo).toBeUndefined()
  })

  it('console padrão pela VRAM: Series S até 12 GB, Series X acima', async () => {
    const pouco = montar('larpcity')
    expect((await pouco.jogador.opcoesPadrao(projeto('larpcity'))).console).toBe('series-s')
    const muito = montar('larpcity', { hardware: async () => hw('amd', 16) })
    expect((await muito.jogador.opcoesPadrao(projeto('larpcity'))).console).toBe('series-x')
  })

  it('recusa jogar sem pasta do jogo, com configuração pendente ou com o jogo aberto', async () => {
    const sem = montar('larpcity', { pastaJogo: async () => null })
    await expect(sem.jogador.jogar(projeto('larpcity'))).rejects.toThrow(/pasta do jogo/)
    // O Clancy pergunta sozinho: joga mesmo sem a pasta.
    const clancy = montar('clancy', { pastaJogo: async () => null })
    await expect(clancy.jogador.jogar(projeto('clancy'))).resolves.toMatchObject({
      fase: 'rodando'
    })

    const del = montar('delusion')
    await expect(del.jogador.jogar(projeto('delusion'))).rejects.toThrow(/configure\.cmd/)
    await mkdir(join(pastaInst, 'bin', 'D3D12'), { recursive: true })
    await writeFile(join(pastaInst, 'bin', 'D3D12', 'D3D12Core.dll'), '')
    await writeFile(join(pastaInst, 'bin', 'SDL3.dll'), '')
    await expect(del.jogador.jogar(projeto('delusion'))).resolves.toMatchObject({
      fase: 'rodando'
    })

    const aberto = montar('larpcity', { processosNaPasta: async () => ['larp.exe'] })
    await expect(aberto.jogador.jogar(projeto('larpcity'))).rejects.toThrow(/aberto \(larp\.exe\)/)
  })

  it('DropItLikeItsHot: grava o game_exe do launcher.ini quando o atual não serve', async () => {
    const ini = join(base, 'local', 'larp-launcher', 'launcher.ini')
    await mkdir(join(base, 'local', 'larp-launcher'), { recursive: true })
    await writeFile(ini, 'fps=30\ngame_exe=C:\\\\x\\\\larp-launcher.exe\npage=Game\n')
    await montar('dilih').jogador.jogar(projeto('dilih'))
    const exe = join(pastaJogo, 'game_scarlett_master.exe').replace(/\\/g, '\\\\')
    expect(await readFile(ini, 'utf8')).toBe(`fps=30\ngame_exe=${exe}\npage=Game\n`)
  })

  it('Clancy: preenche o game_dir vazio do launcher.ini mantendo o resto e o CRLF', async () => {
    const ini = join(pastaInst, 'launcher.ini')
    await writeFile(ini, '; Clancy\r\ngame_dir = \r\nconsole = series-s\r\n')
    await montar('clancy').jogador.jogar(projeto('clancy'))
    expect(await readFile(ini, 'utf8')).toBe(
      `; Clancy\r\ngame_dir = ${pastaJogo}\r\nconsole = series-s\r\n`
    )
  })

  it('VODKA: aponta o vodka-launcher para esta instalação; ao desinstalar, limpa', async () => {
    const pastaCfg = join(process.env['APPDATA'] ?? '', 'app.skuza.vodka')
    const arquivo = join(pastaCfg, 'launcher-config.json')
    await mkdir(pastaCfg, { recursive: true })
    await writeFile(arquivo, JSON.stringify({ paths: { larpExe: 'C:\\x\\vodka.exe' }, theme: 1 }))
    await montar('vodka').jogador.jogar(projeto('vodka'), { modo: 'launcher' })
    const cfg = JSON.parse(await readFile(arquivo, 'utf8'))
    expect(cfg).toEqual({
      paths: { larpExe: join(pastaInst, 'vodka.exe'), gameDir: pastaJogo },
      theme: 1
    })
    const ctx = { projeto: projeto('vodka') } as Parameters<
      ReturnType<typeof adaptadorDe>['uninstall']
    >[0]
    await adaptadorDe('vodka').uninstall(ctx, [pastaInst])
    expect(JSON.parse(await readFile(arquivo, 'utf8')).paths.larpExe).toBe('')
    await rm(pastaCfg, { recursive: true, force: true })
  })

  it('Bandaid: game-dir.txt com o executável e saves numa pasta própria', async () => {
    const ini = join(pastaInst, 'options.ini')
    await writeFile(ini, '; saves\ncache_dir = default\ndata_dir = default\nframe_rate = 60\n')
    await montar('bandaid').jogador.jogar(projeto('bandaid'), {
      modo: 'direto',
      console: 'series-s'
    })
    expect(await readFile(join(pastaInst, 'game-dir.txt'), 'utf8')).toBe(
      `\uFEFF${join(pastaJogo, 'game_scarlett_master.exe')}\r\n`
    )
    const dados = join(process.env['LOCALAPPDATA'] ?? '', 'LauncherVI', 'dados', 'bandaid')
    expect(await readFile(ini, 'utf8')).toBe(
      `; saves\ncache_dir = ${join(dados, 'cache')}\ndata_dir = ${join(dados, 'data')}\nframe_rate = 60\n`
    )
    // Uma pasta escolhida pelo usuário não é trocada.
    await writeFile(ini, 'cache_dir = E:\\c\ndata_dir = E:\\d\n')
    await adaptadorDe('bandaid').configure(
      { pastaJogo } as Parameters<ReturnType<typeof adaptadorDe>['configure']>[0],
      pastaInst
    )
    expect(await readFile(ini, 'utf8')).toBe('cache_dir = E:\\c\ndata_dir = E:\\d\n')
  })

  it('Bandaid: a atualização numa pasta nova traz as configurações da anterior', async () => {
    const antiga = join(base, 'apps', 'antiga')
    await mkdir(antiga, { recursive: true })
    await writeFile(join(antiga, 'options.ini'), 'frame_rate = 40\nvelha = 1\n')
    await writeFile(join(antiga, 'controls.ini'), 'jump = space\n')
    await writeFile(join(antiga, 'game-dir.txt'), 'X')
    await writeFile(join(pastaInst, 'options.ini'), '; nova\nframe_rate = 60\nwarm_up = used\n')
    const ctx = { etapa: () => undefined } as unknown as Parameters<
      ReturnType<typeof adaptadorDe>['update']
    >[0]
    await adaptadorDe('bandaid').update(ctx, {
      pasta: pastaInst,
      modo: 'pasta-nova',
      anterior: antiga
    })
    expect(await readFile(join(pastaInst, 'options.ini'), 'utf8')).toBe(
      '; nova\nframe_rate = 40\nwarm_up = used\n'
    )
    expect(await readFile(join(pastaInst, 'controls.ini'), 'utf8')).toBe('jump = space\n')
    expect(await readFile(join(pastaInst, 'game-dir.txt'), 'utf8')).toBe('X')
  })

  it('processo que não inicia vira sessão "falhou"', async () => {
    const { jogador, sessoes } = montar('dilih', {
      iniciar: async () => {
        throw new Error('ENOENT')
      }
    })
    const s = await jogador.jogar(projeto('dilih'))
    expect(s.fase).toBe('falhou')
    expect(s.erro).toMatch(/larp-launcher\.exe.*ENOENT/)
    expect(sessoes).toHaveLength(1)
  })

  it('recursos: ajuste NVIDIA pela VRAM, configurar só no Delusion', async () => {
    const r = await montar('larpcity').jogador.recursos(projeto('larpcity'))
    expect(r).toMatchObject({
      consoles: ['series-s', 'series-x'],
      configurar: null,
      ajusteNvidia: { mb: 2048 },
      zipLogs: true,
      precisaPastaJogo: true
    })
    const pouca = montar('clancy', { hardware: async () => hw('nvidia', 6) })
    expect((await pouca.jogador.recursos(projeto('clancy'))).ajusteNvidia).toEqual({ mb: 1024 })
    const amd = montar('clancy', { hardware: async () => hw('amd', 16) })
    expect((await amd.jogador.recursos(projeto('clancy'))).ajusteNvidia).toBeNull()
    const del = await montar('delusion').jogador.recursos(projeto('delusion'))
    expect(del.configurar?.pendente).toMatch(/SDL3/)
    const vodka = await montar('vodka').jogador.recursos(projeto('vodka'))
    expect(vodka).toMatchObject({ modos: ['launcher', 'direto'], zipLogs: false })
  })

  it('MiniXS: joga com play e as pastas próprias; zip-logs com o mesmo ambiente', async () => {
    const chamadas: { args: string[]; env?: Record<string, string> }[] = []
    // Como o zip-logs de verdade: grava na pasta acima do exe, fora da instalação.
    const zip = join(pastaInst, '..', 'larp-logs-1.zip')
    const { jogador, comandos } = montar('minixs', {
      executar: async (_a, args, op) => {
        chamadas.push({ args, ...(op.env && { env: op.env }) })
        await writeFile(zip, 'zip')
        await writeFile(join(base, 'x.log'), `Wrote ${zip}\n`)
        return { codigo: 0, log: join(base, 'x.log'), final: '' }
      }
    })
    await jogador.jogar(projeto('minixs'), { console: 'series-s' })
    const dados = join(base, 'local', 'LauncherVI', 'dados', 'minixs')
    expect(comandos[0]).toMatchObject({
      arquivo: join(pastaInst, 'MiniXS.exe'),
      args: ['play', join(pastaJogo, 'game_scarlett_master.exe'), '--series-s'],
      env: { LARP_DATA_DIR: join(dados, 'data'), VICTORY_HOME: pastaInst }
    })
    const r = await jogador.zipLogs(projeto('minixs'))
    expect(r.ok).toBe(true)
    // O zip vem para a pasta de logs da instalação.
    expect(r.caminho).toBe(join(pastaInst, 'logs', 'larp-logs-1.zip'))
    expect(await readFile(r.caminho!, 'utf8')).toBe('zip')
    expect(await readdir(join(pastaInst, '..'))).toEqual(['x'])
    expect(chamadas[0]).toEqual({ args: ['zip-logs'], env: comandos[0]!.env })
  })

  it('configurar abre o configure.cmd com -GameDir', async () => {
    let conteudo = ''
    const { jogador } = montar('delusion', {
      terminal: async (_s, c) => {
        conteudo = c
      }
    })
    await jogador.configurar(projeto('delusion'))
    expect(conteudo).toContain(`call "${join(pastaInst, 'configure.cmd')}" -GameDir "${pastaJogo}"`)
  })

  it('ajuste NVIDIA: recusa do UAC e sucesso', async () => {
    const chamadas: string[][] = []
    const recusa = montar('larpcity', {
      elevado: async (_e, args) => {
        chamadas.push(args)
        return { codigo: 1223, recusado: true }
      }
    })
    expect((await recusa.jogador.ajusteNvidia(projeto('larpcity'))).ok).toBe(false)
    expect(chamadas[0]).toEqual(['nv-profile', '--mb', '2048'])
    const ok = montar('larpcity', { elevado: async () => ({ codigo: 0, recusado: false }) })
    const r = await ok.jogador.ajusteNvidia(projeto('larpcity'))
    expect(r).toMatchObject({ ok: true })
    expect(r.mensagem).toMatch(/2048 MB/)
  })
})

describe('logs de jogo', () => {
  it('mantém só os 10 mais novos por projeto', async () => {
    const pasta = join(base, 'logs')
    await mkdir(pasta, { recursive: true })
    for (let i = 10; i < 25; i++)
      await writeFile(join(pasta, `jogo-dilih-2026-12-01T00-00-${i}-000Z.log`), '')
    await writeFile(join(pasta, 'jogo-clancy-2026-01-01T00-00-00-000Z.log'), '')
    const { jogador } = montar('dilih')
    await jogador.jogar(projeto('dilih'))
    const nomes = (await readdir(pasta)).sort()
    expect(nomes.filter((n) => n.startsWith('jogo-dilih-'))).toHaveLength(10)
    expect(nomes).toContain('jogo-clancy-2026-01-01T00-00-00-000Z.log')
    expect(nomes).not.toContain('jogo-dilih-2026-12-01T00-00-15-000Z.log')
  })
  it('resumo da saída sem cores ANSI e com linhas cortadas', () => {
    expect(ultimasLinhas('\x1b[2mhora\x1b[0m \x1b[32mINFO\x1b[0m ok\n')).toBe('hora INFO ok')
    expect(ultimasLinhas('x'.repeat(400))).toHaveLength(301)
  })
})

describe('scriptTerminal', () => {
  it('escapa % e aspas e mantém parâmetros simples sem aspas', () => {
    const s = scriptTerminal('Configurar X & Y', 'C:\\A 100%', 'configure.cmd', [
      '-GameDir',
      'D:\\Jogo "x"'
    ])
    expect(s).toContain('title Configurar X  Y')
    expect(s).toContain('cd /d "C:\\A 100%%"')
    expect(s).toContain('call "C:\\A 100%%\\configure.cmd" -GameDir "D:\\Jogo x"')
    expect(s.split('\r\n')[0]).toBe('@echo off')
  })
})

describe('Fechar jogo', () => {
  /** Processos falsos da partida: `aoFechar` decide o que cada um faz com o WM_CLOSE. */
  function sistema(
    inicial: (ProcessoPartida & { aoFechar: 'sai' | 'ignora' })[],
    aoSairTodos: () => void
  ): {
    processosPartida: OpcoesJogador['processosPartida']
    acoes: AcaoProcessos[]
    vivos: () => ProcessoPartida[]
  } {
    let vivos = [...inicial]
    const acoes: AcaoProcessos[] = []
    const tirar = (pids: number[]): void => {
      vivos = vivos.filter((p) => !pids.includes(p.pid))
      if (!vivos.length) aoSairTodos()
    }
    return {
      acoes,
      vivos: () => vivos,
      processosPartida: async (acao) => {
        acoes.push(acao)
        const antes = vivos.map(({ pid, nome, janela }) => ({ pid, nome, janela }))
        if (acao === 'fechar')
          tirar(vivos.filter((p) => p.janela && p.aoFechar === 'sai').map((p) => p.pid))
        if (acao === 'forcar') tirar(vivos.map((p) => p.pid))
        return antes
      }
    }
  }
  const rapido = { esperaFecharMs: 30, intervaloFecharMs: 5 }

  it('o jogo fecha com o pedido (WM_CLOSE) e a partida termina sem diagnóstico de força', async () => {
    const sis = sistema(
      [
        { pid: 10, nome: 'cmd.exe', janela: false, aoFechar: 'ignora' },
        { pid: 11, nome: 'larp.exe', janela: true, aoFechar: 'sai' }
      ],
      () => undefined
    )
    const m = montar('larpcity', { ...rapido, processosPartida: sis.processosPartida })
    await m.jogador.jogar(projeto('larpcity'))
    const r = await m.jogador.fecharJogo(projeto('larpcity'))
    expect(r).toEqual({ fechou: true, abertos: [] })
    expect(sis.acoes).not.toContain('forcar')
    m.sair(0)
    await esperar(() => m.sessoes.at(-1)?.fase === 'encerrado')
    expect(m.sessoes.at(-1)?.forcado).toBeUndefined()
    await expect(m.jogador.fecharJogo(projeto('larpcity'))).rejects.toThrow(/não está rodando/)
  })

  it('o jogo ignora o pedido: não força sozinho; forçar encerra a árvore e explica', async () => {
    const m0: { sair: (c: number | null) => void } = { sair: () => undefined }
    const sis = sistema([{ pid: 11, nome: 'larp.exe', janela: true, aoFechar: 'ignora' }], () =>
      m0.sair(-1)
    )
    const m = montar('larpcity', { ...rapido, processosPartida: sis.processosPartida })
    m0.sair = m.sair
    await m.jogador.jogar(projeto('larpcity'))
    const r = await m.jogador.fecharJogo(projeto('larpcity'))
    expect(r).toEqual({ fechou: false, abertos: ['larp.exe'] })
    expect(sis.vivos()).toHaveLength(1)
    expect(sis.acoes).not.toContain('forcar')

    const f = await m.jogador.forcarFechar(projeto('larpcity'))
    expect(f.ok).toBe(true)
    expect(f.mensagem).toMatch(/larp\.exe/)
    await esperar(() => m.sessoes.at(-1)?.fase === 'encerrado')
    const fim = m.sessoes.at(-1)
    expect(fim?.forcado).toBe(true)
    expect(fim?.diagnostico?.titulo).toMatch(/à força/)
  })

  it('o jogo já saiu ou ainda não tem janela', async () => {
    const vazio = sistema([], () => undefined)
    const a = montar('larpcity', { ...rapido, processosPartida: vazio.processosPartida })
    await a.jogador.jogar(projeto('larpcity'))
    expect(await a.jogador.fecharJogo(projeto('larpcity'))).toEqual({ fechou: true, abertos: [] })
    expect((await a.jogador.forcarFechar(projeto('larpcity'))).mensagem).toMatch(/já tinha fechado/)
    a.sair(0)
    await esperar(() => a.sessoes.at(-1)?.fase === 'encerrado')
    // Forçar sem nada para encerrar não marca a partida como forçada.
    expect(a.sessoes.at(-1)?.forcado).toBeUndefined()

    const semJanela = sistema(
      [{ pid: 20, nome: 'vodka-launcher.exe', janela: false, aoFechar: 'ignora' }],
      () => undefined
    )
    const b = montar('vodka', { ...rapido, processosPartida: semJanela.processosPartida })
    await b.jogador.jogar(projeto('vodka'))
    expect(await b.jogador.fecharJogo(projeto('vodka'))).toEqual({
      fechou: false,
      abertos: ['vodka-launcher.exe'],
      semJanela: true
    })
  })

  it('safe-mode.marker deixado no cache na partida vira aviso; 0xCFFFFFFF é explicado', async () => {
    const m = montar('larpcity')
    await m.jogador.jogar(projeto('larpcity'))
    await mkdir(join(pastaInst, 'cache'), { recursive: true })
    await writeFile(join(pastaInst, 'cache', 'safe-mode.marker'), '')
    m.sair(0xcfffffff)
    await esperar(() => m.sessoes.at(-1)?.fase === 'encerrado')
    const fim = m.sessoes.at(-1)
    expect(fim?.codigoHex).toBe('0xCFFFFFFF')
    expect(fim?.diagnostico?.titulo).toMatch(/travou/)
    expect(fim?.aviso).toMatch(/Modo Seguro/)
  })
})
