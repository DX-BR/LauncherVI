import { spawn } from 'node:child_process'
import { appendFile, mkdir, mkdtemp, readFile, rm, utimes, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import type { AndamentoShaders } from '@shared/shaders'
import { adaptadorDe } from '../adaptadores'
import { carregarCatalogo } from '../catalog'
import type { AcaoProcessos, ProcessoPartida } from './fechar'
import type { ComandoProcesso } from './processo'
import {
  comandoComInjecao,
  estadoCache,
  LISTA_PIPELINES,
  lerProgresso,
  PreparadorShaders,
  SCRIPT_INJETAR,
  type OpcoesPreparador,
  type PrefsShaders
} from './shaders'

const projeto = (id: string): Projeto => {
  const p = carregarCatalogo().projetos.find((x) => x.id === id)
  if (!p) throw new Error(id)
  return p
}

let base: string
let pastaInst: string
const localAppDataReal = process.env['LOCALAPPDATA']
const appDataReal = process.env['APPDATA']

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'lvi-shaders-'))
  process.env['LOCALAPPDATA'] = join(base, 'local')
  process.env['APPDATA'] = join(base, 'roaming')
  pastaInst = join(base, 'apps', 'x')
  await mkdir(join(pastaInst, 'bin'), { recursive: true })
})
afterEach(async () => {
  process.env['LOCALAPPDATA'] = localAppDataReal
  process.env['APPDATA'] = appDataReal
  await rm(base, { recursive: true, force: true })
})

/**
 * Núcleo e lista de pipelines com as datas dadas (segundos a partir de uma hora atrás). O núcleo é
 * criado agora, então a data de criação dele é a de agora.
 */
async function montarCache(exe: string, nucleoS: number, listaS: number | null): Promise<void> {
  await writeFile(exe, 'núcleo')
  const t0 = Date.now() / 1000 - 3600
  await utimes(exe, t0 + nucleoS, t0 + nucleoS)
  if (listaS === null) return
  const lista = join(pastaInst, 'cache', LISTA_PIPELINES)
  await mkdir(join(lista, '..'), { recursive: true })
  await writeFile(lista, 'lista')
  await utimes(lista, t0 + listaS, t0 + listaS)
}

describe('lerProgresso', () => {
  it('lê os formatos dos projetos', () => {
    expect(lerProgresso('PROGRESS 1089/25985')).toEqual({
      etapa: 'Preparando shaders',
      feitos: 1089,
      total: 25985
    })
    expect(lerProgresso('progress 120/4000 pipelines 35')).toEqual({
      etapa: 'Montando pipelines',
      feitos: 120,
      total: 4000
    })
    expect(lerProgresso('progress 3/90 shaders ?')?.etapa).toBe('Traduzindo shaders')
    expect(
      lerProgresso(
        'containers   scanning for shaders (files scanned: 12, unique shaders: 29, processed: 28)'
      )
    ).toEqual({ etapa: 'Procurando shaders', feitos: 28, total: 29 })
    expect(lerProgresso('programs     120 translated of 4000 (99 IR instructions)')).toEqual({
      etapa: 'Traduzindo shaders',
      feitos: 120,
      total: 4000
    })
    const listado = lerProgresso(
      "2026-12-14T13:29:18Z  INFO larp_gpu::pipeline::make: pipelines: those of the title's creations in earlier runs are queued listed=4100 queued=4000 quad_mask_variants=0"
    )
    expect(listado?.total).toBe(4000)
    expect(listado?.feitos).toBeUndefined()
    expect(lerProgresso('INFO pipelines: preload done, leaving made=4000')?.etapa).toBe(
      'Gravando o cache'
    )
    expect(lerProgresso('INFO larp_gpu::host: host device: D3D12 device made')).toBeNull()
  })
})

describe('estadoCache', () => {
  it('frio sem lista, quente com lista mais nova que o núcleo, parcial com núcleo mais novo', async () => {
    const exe = join(pastaInst, 'bin', 'larp.exe')
    const cache = join(pastaInst, 'cache')
    await montarCache(exe, 100, null)
    expect((await estadoCache(cache, exe)).estado).toBe('frio')
    // Partida depois de instalar (a criação do núcleo é agora).
    await montarCache(exe, 100, 3700)
    expect((await estadoCache(cache, exe)).estado).toBe('quente')
    // Versão nova depois da última partida, mesmo com a data de modificação antiga do pacote.
    await montarCache(exe, 100, 500)
    const r = await estadoCache(cache, exe)
    expect(r.estado).toBe('parcial')
    expect(r.temLista).toBe(true)
    // Uma preparação que terminou com este núcleo vale como pronto.
    expect((await estadoCache(cache, exe, r.assinatura ?? '')).estado).toBe('quente')
    expect((await estadoCache(cache, join(pastaInst, 'nada.exe'))).estado).toBeNull()
  })
})

describe('adaptadores', () => {
  const op = {
    console: 'series-s' as const,
    pastaJogo: 'D:\\Jogo',
    threads: 'maximo' as const,
    nucleos: 16
  }

  it('LarpCity e Neo: launch.ps1 com LARP_PRELOAD injetado depois da limpeza do script', () => {
    for (const nome of ['larpcity', 'neo'] as const) {
      const prep = adaptadorDe(nome).preparo
      expect(prep?.precisaPartida).toBe(true)
      expect(prep?.abreJanela).toBe(true)
      const c = prep?.comando?.(pastaInst, op)
      expect(c?.arquivo).toBe(join(pastaInst, 'bin', 'launch.ps1'))
      expect(c?.args).toEqual(['-SeriesS'])
      expect(c?.injetar).toEqual({ LARP_PRELOAD: '1', LARP_PRELOAD_THREADS: 'max' })
      expect(prep?.fim?.test('INFO pipelines: preload done, leaving made=10')).toBe(true)
    }
    const padrao = adaptadorDe('larpcity').preparo?.comando?.(pastaInst, {
      ...op,
      threads: 'padrao',
      console: 'series-x'
    })
    expect(padrao?.args).toEqual([])
    expect(padrao?.injetar).toEqual({ LARP_PRELOAD: '1' })
  })

  it('Delusion: larp.exe precompile com o cache da instalação, sem abrir o jogo', () => {
    const prep = adaptadorDe('delusion').preparo
    expect(prep?.abreJanela).toBe(false)
    const c = prep?.comando?.(pastaInst, op)
    expect(c?.arquivo).toBe(join(pastaInst, 'bin', 'larp.exe'))
    expect(c?.args).toEqual(['precompile'])
    expect(c?.env).toMatchObject({
      LARP_CACHE_DIR: join(pastaInst, 'cache'),
      LARP_PRELOAD_THREADS: 'max'
    })
    expect(prep?.fim?.test('precompile: 812 recorded pipelines processed')).toBe(true)
  })

  it('VODKA: o vodka-launcher prepara; o LauncherVI só mostra o estado', () => {
    const prep = adaptadorDe('vodka').preparo
    expect(prep?.exe).toBe('vodka.exe')
    expect(prep?.comando).toBeUndefined()
  })

  it('DropItLikeItsHot só mostra o estado; Clancy e Bandaid não preparam', () => {
    const dilih = adaptadorDe('dilih').preparo
    expect(dilih).toBeDefined()
    expect(dilih?.comando).toBeUndefined()
    for (const nome of ['clancy', 'bandaid', 'stivenlvdk', 'aura'] as const)
      expect(adaptadorDe(nome).preparo).toBeUndefined()
  })
})

describe('comandoComInjecao', () => {
  it('troca o script pelo intermediário e leva as variáveis em LVI_INJETAR', () => {
    const c = comandoComInjecao(
      {
        arquivo: 'C:\\x\\bin\\launch.ps1',
        args: ['-SeriesS'],
        cwd: 'C:\\x',
        descricao: 'x',
        codigoDoJogo: true,
        injetar: { LARP_PRELOAD: '1', LARP_PRELOAD_THREADS: 'max' }
      },
      'C:\\tmp\\preparar.ps1'
    )
    expect(c).toEqual({
      arquivo: 'C:\\tmp\\preparar.ps1',
      args: ['-SeriesS'],
      cwd: 'C:\\x',
      env: {
        LVI_SCRIPT: 'C:\\x\\bin\\launch.ps1',
        LVI_INJETAR: 'LARP_PRELOAD=1\nLARP_PRELOAD_THREADS=max'
      }
    })
  })

  it.runIf(process.platform === 'win32')(
    'no PowerShell: a variável entra depois da limpeza do script, o -SeriesS chega e o código volta',
    async () => {
      // Imita o launch.ps1 do LarpCity: limpa as LARP_*, abre o núcleo com Start-Process
      // redirecionando para play.log e sai com o código dele.
      const script = join(base, 'launch.ps1')
      const wrapper = join(base, 'preparar.ps1')
      await writeFile(
        script,
        [
          'param([switch]$SeriesS)',
          "$ErrorActionPreference = 'Stop'",
          'Get-ChildItem env:LARP_* | ForEach-Object { Remove-Item "env:$($_.Name)" }',
          "$env:LARP_CACHE_DIR = 'C:\\cache'",
          `$log = '${join(base, 'play.log')}'`,
          "$p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', 'echo', 'pre=%LARP_PRELOAD%', 'cache=%LARP_CACHE_DIR%', 'outra=%LARP_OUTRA%', '&', 'exit', '7') -NoNewWindow -PassThru -RedirectStandardOutput $log -RedirectStandardError \"$log.err\"",
          '$null = $p.Handle',
          '$p.WaitForExit()',
          'Get-Content "$log.err" | Add-Content $log',
          'Remove-Item -LiteralPath "$log.err"',
          'Write-Host "series-s=$SeriesS"',
          'exit $p.ExitCode'
        ].join('\r\n')
      )
      await writeFile(wrapper, SCRIPT_INJETAR)
      await writeFile(join(base, 'play.log'), 'última partida')
      const c = comandoComInjecao(
        {
          arquivo: script,
          args: ['-SeriesS'],
          cwd: base,
          descricao: 'x',
          codigoDoJogo: true,
          injetar: { LARP_PRELOAD: '1' }
        },
        wrapper
      )
      const { saida, codigo } = await new Promise<{ saida: string; codigo: number | null }>(
        (ok) => {
          let saida = ''
          const f = spawn(
            'powershell.exe',
            [
              '-NoProfile',
              '-NonInteractive',
              '-ExecutionPolicy',
              'Bypass',
              '-File',
              c.arquivo,
              ...c.args
            ],
            {
              cwd: c.cwd,
              windowsHide: true,
              env: { ...process.env, LARP_OUTRA: 'x', ...c.env }
            }
          )
          f.stdout.on('data', (b: Buffer) => (saida += b.toString()))
          f.stderr.on('data', (b: Buffer) => (saida += b.toString()))
          f.on('close', (codigo) => ok({ saida, codigo }))
        }
      )
      expect(saida).toContain('pre=1 cache=C:\\cache outra=%LARP_OUTRA%')
      expect(saida).toContain('series-s=True')
      expect(codigo).toBe(7)
      // O play.log da última partida fica como estava.
      expect(await readFile(join(base, 'play.log'), 'utf8')).toBe('última partida')
    },
    30_000
  )

  it.runIf(process.platform === 'win32')(
    'no PowerShell, com LVI_MANTER_SAIDA (Jogar sem mods): a saída vai para o play.log do script',
    async () => {
      const script = join(base, 'launch.ps1')
      const wrapper = join(base, 'jogar.ps1')
      const log = join(base, 'play.log')
      await writeFile(
        script,
        [
          'Get-ChildItem env:LARP_* | ForEach-Object { Remove-Item "env:$($_.Name)" }',
          `$log = '${log}'`,
          "$p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', 'echo', 'nomods=%LARP_NO_MODS%', '&', 'exit', '3') -NoNewWindow -PassThru -RedirectStandardOutput $log -RedirectStandardError \"$log.err\"",
          '$null = $p.Handle',
          '$p.WaitForExit()',
          'exit $p.ExitCode'
        ].join('\r\n')
      )
      await writeFile(wrapper, SCRIPT_INJETAR)
      const c = comandoComInjecao(
        {
          arquivo: script,
          args: [],
          cwd: base,
          descricao: 'x',
          codigoDoJogo: true,
          injetar: { LARP_NO_MODS: '1' }
        },
        wrapper
      )
      const codigo = await new Promise<number | null>((ok) => {
        const f = spawn(
          'powershell.exe',
          ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', c.arquivo],
          {
            cwd: c.cwd,
            windowsHide: true,
            env: { ...process.env, ...c.env, LVI_MANTER_SAIDA: '1' }
          }
        )
        f.on('close', ok)
      })
      expect(codigo).toBe(3)
      expect(await readFile(log, 'utf8')).toContain('nomods=1')
    },
    30_000
  )
})

describe('PreparadorShaders', () => {
  interface Montado {
    prep: PreparadorShaders
    andamentos: AndamentoShaders[]
    comandos: ComandoProcesso[]
    linha: (l: string) => void
    sair: (codigo: number | null) => void
    prefs: Record<string, PrefsShaders>
    acoes: AcaoProcessos[]
  }

  function montar(id: string, extra: Partial<OpcoesPreparador> = {}): Montado {
    const andamentos: AndamentoShaders[] = []
    const comandos: ComandoProcesso[] = []
    const prefs: Record<string, PrefsShaders> = {}
    const acoes: AcaoProcessos[] = []
    let linha: (l: string) => void = () => undefined
    let sair: (c: number | null) => void = () => undefined
    const inst: Instalacao = {
      projetoId: id,
      varianteId: 'x',
      tag: 'v1',
      pasta: pastaInst,
      instaladoEm: '2026-12-09T00:00:00Z'
    }
    const prep = new PreparadorShaders({
      pastaLocal: base,
      adaptador: (p) => adaptadorDe(p.adaptador),
      instalacao: async () => inst,
      emOperacao: () => false,
      jogando: () => false,
      processosNaPasta: async () => [],
      pastaJogo: async () => join(base, 'Jogo'),
      console: async () => 'series-x',
      jogado: async () => true,
      prefs: async (p) => ({ ...prefs[p] }),
      salvarPrefs: async (p, v) => {
        prefs[p] = v
      },
      notificar: (a) => andamentos.push(a),
      nucleos: 8,
      esperaFimMs: 20,
      esperaFecharMs: 30,
      intervaloFecharMs: 5,
      iniciar: async (c, log, _janela, aoLer) => {
        comandos.push(c)
        await writeFile(log, '> x\n  (em y)\n\nerro do larp\n')
        linha = aoLer
        return { pid: 42, fim: new Promise((r) => (sair = r)) }
      },
      processosPartida: async (acao): Promise<ProcessoPartida[]> => {
        acoes.push(acao)
        return []
      },
      ...extra
    })
    return {
      prep,
      andamentos,
      comandos,
      linha: (l) => linha(l),
      sair: (c) => sair(c),
      prefs,
      acoes
    }
  }

  const esperar = (cond: () => boolean): Promise<void> =>
    vi.waitFor(() => expect(cond()).toBe(true))

  it('LarpCity: prepara com progresso, grava o script intermediário e marca o núcleo', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const m = montar('larpcity')
    const info = await m.prep.info(projeto('larpcity'))
    expect(info).toMatchObject({ modo: 'preparar', estado: 'parcial', oferecer: true })

    const a = await m.prep.preparar(projeto('larpcity'))
    expect(a.fase).toBe('rodando')
    expect(m.prep.preparando('larpcity')).toBe(true)
    expect(m.comandos[0]?.arquivo).toBe(join(base, 'tmp', 'preparar-shaders.ps1'))
    expect(m.comandos[0]?.env?.['LVI_INJETAR']).toBe('LARP_PRELOAD=1')
    expect(await readFile(join(base, 'tmp', 'preparar-shaders.ps1'), 'utf8')).toBe(SCRIPT_INJETAR)
    await expect(m.prep.preparar(projeto('larpcity'))).rejects.toThrow(/já está rodando/)
    expect((await m.prep.info(projeto('larpcity')))?.oferecer).toBe(false)

    m.linha('INFO pipelines: those queued listed=4100 queued=4000')
    expect(m.andamentos.at(-1)).toMatchObject({ total: 4000, etapa: 'Montando 4.000 pipelines' })
    m.linha('INFO pipelines: preload done, leaving made=4000')
    m.sair(0)
    await esperar(() => m.andamentos.at(-1)?.fase === 'concluido')
    expect(m.prep.preparando('larpcity')).toBe(false)
    expect(m.prefs['larpcity']?.preparadoCom).toMatch(/^\d+:\d+$/)
    const depois = await m.prep.info(projeto('larpcity'))
    expect(depois?.estado).toBe('quente')
    expect(depois?.andamento?.fase).toBe('concluido')
  })

  it('adaptador que pede PowerShell 7: sem ele recusa com o link; com ele passa o caminho', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const comPwsh = (p: Projeto) => {
      const ad = adaptadorDe(p.adaptador)
      return {
        ...ad,
        requisitosSistema: ['pwsh'] as const,
        preparo: {
          ...ad.preparo!,
          comando: (pasta: string, op: { pwsh?: string }) => ({
            arquivo: op.pwsh ?? 'pwsh.exe',
            args: [],
            cwd: pasta,
            descricao: 'PREPARE_AMD.ps1',
            codigoDoJogo: true
          })
        }
      }
    }
    const sem = montar('larpcity', {
      adaptador: comPwsh,
      sistema: async () => ({
        pwsh: null,
        problemas: [{ requisito: 'pwsh', mensagem: 'Falta o PowerShell 7: https://aka.ms/x' }]
      })
    })
    await expect(sem.prep.preparar(projeto('larpcity'))).rejects.toThrow(/aka\.ms\/x/)
    expect(sem.comandos).toHaveLength(0)

    const com = montar('larpcity', {
      adaptador: comPwsh,
      sistema: async () => ({ pwsh: 'C:\\PS7\\pwsh.exe', problemas: [] })
    })
    await com.prep.preparar(projeto('larpcity'))
    expect(com.comandos[0]?.arquivo).toBe('C:\\PS7\\pwsh.exe')
    com.sair(0)
  })

  it('projeto que grava a saída em arquivo: acompanha o progresso por ele', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const saida = join(base, 'preparo.stdout.log')
    const comArquivo = (p: Projeto) => {
      const ad = adaptadorDe(p.adaptador)
      return { ...ad, preparo: { ...ad.preparo!, arquivoDeSaida: async () => saida } }
    }
    const m = montar('larpcity', { adaptador: comArquivo, intervaloSaidaMs: 5 })
    await m.prep.preparar(projeto('larpcity'))
    await writeFile(saida, 'PROGRESS 10/200\r\nPROGRESS 2')
    await esperar(() => m.andamentos.at(-1)?.feitos === 10)
    expect(m.andamentos.at(-1)).toMatchObject({ feitos: 10, total: 200 })
    // Linha cortada no meio só vale quando termina.
    await appendFile(saida, '5/200\n')
    await esperar(() => m.andamentos.at(-1)?.feitos === 25)
    m.sair(0)
    await esperar(() => m.andamentos.at(-1)?.fase === 'concluido')
  })

  it('projeto que regrava um arquivo de progresso: relê, sem contar o que sobrou de antes', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const arquivo = join(base, 'progresso.json')
    await writeFile(arquivo, '7/9')
    const velho = new Date(Date.now() - 60_000)
    await utimes(arquivo, velho, velho)
    const lidos: string[] = []
    const comArquivo = (p: Projeto) => {
      const ad = adaptadorDe(p.adaptador)
      const ler = (t: string) => {
        lidos.push(t)
        const [feitos, total] = t.split('/').map(Number)
        return { etapa: 'Preparando shaders', feitos: feitos!, total: total! }
      }
      return {
        ...ad,
        preparo: { ...ad.preparo!, arquivoDeProgresso: { caminho: () => arquivo, ler } }
      }
    }
    const m = montar('larpcity', {
      adaptador: comArquivo,
      intervaloSaidaMs: 5,
      agora: () => new Date()
    })
    await m.prep.preparar(projeto('larpcity'))
    await new Promise((ok) => setTimeout(ok, 40))
    expect(lidos).toEqual([])
    await writeFile(arquivo, '10/200')
    await esperar(() => m.andamentos.at(-1)?.feitos === 10)
    await writeFile(arquivo, '25/200')
    await esperar(() => m.andamentos.at(-1)?.feitos === 25)
    m.sair(0)
    await esperar(() => m.andamentos.at(-1)?.fase === 'concluido')
  })

  it('disse que terminou e não saiu: encerra a árvore', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const m = montar('larpcity')
    await m.prep.preparar(projeto('larpcity'))
    m.linha('INFO pipelines: preload done, leaving made=4000')
    await esperar(() => m.acoes.includes('forcar'))
    m.sair(1)
    await esperar(() => m.andamentos.at(-1)?.fase === 'concluido')
  })

  it('falha mostra as últimas linhas e não marca o núcleo', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const m = montar('larpcity')
    await m.prep.preparar(projeto('larpcity'))
    m.sair(3)
    await esperar(() => m.andamentos.at(-1)?.fase === 'falhou')
    expect(m.andamentos.at(-1)?.final).toBe('erro do larp')
    expect(m.prefs['larpcity']?.preparadoCom).toBeUndefined()
  })

  it('recusa sem partida antes, com o jogo aberto e durante a instalação', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 100, null)
    await expect(montar('larpcity').prep.preparar(projeto('larpcity'))).rejects.toThrow(
      /Jogue uma vez antes/
    )
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 100, 500)
    await expect(
      montar('larpcity', {
        processosNaPasta: async () => ['game_scarlett_master.exe']
      }).prep.preparar(projeto('larpcity'))
    ).rejects.toThrow(/Feche o jogo/)
    await expect(
      montar('larpcity', { jogando: () => true }).prep.preparar(projeto('larpcity'))
    ).rejects.toThrow(/Feche o jogo/)
    await expect(
      montar('larpcity', { emOperacao: () => true }).prep.preparar(projeto('larpcity'))
    ).rejects.toThrow(/operação em andamento/)
    await expect(montar('clancy').prep.preparar(projeto('clancy'))).rejects.toThrow(
      /não prepara shaders/
    )
    expect(await montar('clancy').prep.info(projeto('clancy'))).toBeNull()
  })

  it('VODKA: estado do cache do vodka-launcher, sem preparar', async () => {
    await writeFile(join(pastaInst, 'vodka.exe'), 'x')
    const m = montar('vodka')
    expect(await m.prep.info(projeto('vodka'))).toMatchObject({
      modo: 'launcher',
      estado: 'frio',
      oferecer: false
    })
    await expect(m.prep.preparar(projeto('vodka'))).rejects.toThrow(/não prepara shaders/)
  })

  it('Parar sem janela encerra direto; com janela pede e, se não fechar, devolve para perguntar', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const semJanela = montar('larpcity')
    await semJanela.prep.preparar(projeto('larpcity'))
    expect(await semJanela.prep.parar(projeto('larpcity'))).toEqual({ fechou: true, abertos: [] })
    expect(semJanela.acoes).toEqual(['fechar', 'forcar'])
    semJanela.sair(1)
    await esperar(() => semJanela.andamentos.at(-1)?.fase === 'parado')

    const jogo: ProcessoPartida = { pid: 50, nome: 'larp.exe', janela: true }
    const comJanela = montar('larpcity', { processosPartida: async () => [jogo] })
    await comJanela.prep.preparar(projeto('larpcity'))
    expect(await comJanela.prep.parar(projeto('larpcity'))).toEqual({
      fechou: false,
      abertos: ['larp.exe']
    })
    expect((await comJanela.prep.forcarParada(projeto('larpcity'))).mensagem).toMatch(/larp.exe/)
  })

  it('opções: threads, preparar antes e dispensar a oferta até o núcleo mudar', async () => {
    const exe = join(pastaInst, 'bin', 'larp.exe')
    await montarCache(exe, 9000, 500)
    const m = montar('larpcity')
    const info = await m.prep.definirOpcoes(projeto('larpcity'), {
      threads: 'maximo',
      prepararAntes: true,
      dispensarOferta: true
    })
    expect(info).toMatchObject({ threads: 'maximo', prepararAntes: true, oferecer: false })
    await writeFile(exe, 'núcleo novo')
    expect((await m.prep.info(projeto('larpcity')))?.oferecer).toBe(true)
  })

  it('preparar antes de jogar: só com a opção ligada e o núcleo novo, e espera terminar', async () => {
    await montarCache(join(pastaInst, 'bin', 'larp.exe'), 9000, 500)
    const desligado = montar('larpcity')
    await desligado.prep.prepararAntesDeJogar(projeto('larpcity'))
    expect(desligado.comandos).toHaveLength(0)

    const m = montar('larpcity')
    m.prefs['larpcity'] = { prepararAntes: true }
    let terminou = false
    const p = m.prep.prepararAntesDeJogar(projeto('larpcity')).then(() => (terminou = true))
    await esperar(() => m.comandos.length === 1)
    expect(terminou).toBe(false)
    m.sair(0)
    await p
    expect(terminou).toBe(true)
  })
})
