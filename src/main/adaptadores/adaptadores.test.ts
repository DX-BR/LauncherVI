import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { Instalacao } from '@shared/instalacoes'
import type { InfoAsset } from '@shared/releases'
import { definirChaveIni, serieDaVersao } from './comum'
import { adaptadorDe } from './index'
import type { VersaoNova } from './tipos'
import { lerChaveIni, mesclarOptionsIni } from './bandaid'
import { lerGameDirClancy } from './clancy'
import { definirGameExe, lerGameExe } from './dilih'
import { lerTagBuild } from './larpAmd'
import { lerVersaoJson } from './larpMoreBetter'
import { lerVersaoChanges, pastaGimzzy } from './gimzzylarp'
import { lerVersaoNotas, pastaKelvaroq } from './kelvaroq'
import { lerScriptAura, SAVES_AURA } from './aura'
import {
  ajustarConfigVodka,
  componentesVodka,
  pastaConfigVodka,
  pastaConfigVodkaRdna,
  pathComUmCurl
} from './vodka'

const asset = (nome: string): InfoAsset => ({
  nome,
  tamanho: 1,
  url: `https://github.com/x/y/releases/download/t/${nome}`,
  sha256: null,
  fonteHash: null
})

const inst = (tag: string): Instalacao => ({
  projetoId: 'larpcity',
  varianteId: 'nvidia',
  tag,
  pasta: 'C:\\apps\\larpcity\\' + tag,
  instaladoEm: '2026-12-09T00:00:00.000Z'
})

const nova = (tag: string, comUpdate = true): VersaoNova => ({
  varianteId: 'nvidia',
  nome: 'Windows NVIDIA',
  versao: { tag, nome: tag, preRelease: false, publicadoEm: '', notas: '', url: '' },
  asset: asset(`larp-${tag}-windows-FULL.zip`),
  ...(comUpdate && { assetAtualizacao: asset(`larp-${tag}-windows-UPDATE.zip`) })
})

describe('LarpCity: plano de atualização', () => {
  const ad = adaptadorDe('larpcity')

  it('mesma série: UPDATE.zip por cima', () => {
    const p = ad.planejarAtualizacao(inst('v1.3.0'), nova('v1.3.1-rc.3'))
    expect(p.modo).toBe('por-cima')
    expect(p.asset.nome).toMatch(/UPDATE/)
  })
  it('série nova: FULL numa pasta nova', () => {
    const p = ad.planejarAtualizacao(inst('v1.2.6-rc.2'), nova('v1.3.0'))
    expect(p.modo).toBe('pasta-nova')
    expect(p.asset.nome).toMatch(/FULL/)
  })
  it('sem UPDATE.zip: FULL numa pasta nova', () => {
    expect(ad.planejarAtualizacao(inst('v1.3.0'), nova('v1.3.1', false)).modo).toBe('pasta-nova')
  })
})

describe('outros adaptadores', () => {
  it('modo de atualização de cada projeto', () => {
    const modo = (id: Parameters<typeof adaptadorDe>[0]) =>
      adaptadorDe(id).planejarAtualizacao(inst('v1'), nova('v2')).modo
    expect(modo('delusion')).toBe('por-cima')
    expect(modo('vodka')).toBe('por-cima')
    expect(modo('clancy')).toBe('por-cima')
    expect(modo('dilih')).toBe('pasta-nova')
    expect(modo('neo')).toBe('pasta-nova')
    expect(modo('minixs')).toBe('por-cima')
    expect(modo('vodka-rdna')).toBe('por-cima')
    expect(modo('larp-amd')).toBe('por-cima')
    expect(modo('stivenlvdk')).toBe('por-cima')
    expect(modo('aura')).toBe('pasta-nova')
    expect(modo('larp-more-better')).toBe('pasta-nova')
    expect(modo('gimzzylarp')).toBe('pasta-nova')
  })
  it('VODKA usa as pastas de saves do vodka-launcher (%APPDATA%\\app.skuza.vodka)', () => {
    const c = adaptadorDe('vodka').launch(join('apps', 'vodka'), {
      console: 'series-s',
      modo: 'launcher',
      pastaJogo: null
    })
    expect(c.env?.['LARP_DATA_DIR']).toBe(join(pastaConfigVodka(), 'data'))
    expect(c.env?.['LARP_CACHE_DIR']).toBe(join(pastaConfigVodka(), 'cache'))
  })
  it('launcher-config.json do VODKA: larpExe desta instalação, gameDir só se inválido', () => {
    const cfg = {
      paths: { gameDir: 'D:\\Velho', larpExe: 'C:\\Downloads\\vodka.exe', dataDir: 'X' },
      launch: { console: 'series-s' }
    }
    const novo = ajustarConfigVodka(cfg, 'C:\\apps\\vodka.exe', 'D:\\Jogo', () => false)
    expect(novo).toEqual({
      paths: { gameDir: 'D:\\Jogo', larpExe: 'C:\\apps\\vodka.exe', dataDir: 'X' },
      launch: { console: 'series-s' }
    })
    expect(ajustarConfigVodka(cfg, 'e', 'D:\\Jogo', () => true).paths?.gameDir).toBe('D:\\Velho')
  })
  it('launcher.ini do Clancy: game_dir vazio é null', () => {
    expect(lerGameDirClancy('; x\r\ngame_dir = \r\nconsole = series-s\r\n')).toBeNull()
    expect(lerGameDirClancy('game_dir = D:\\Jogo\r\n')).toBe('D:\\Jogo')
    expect(lerGameDirClancy('console = x\r\n')).toBeNull()
  })
  it('launcher.ini do larp-launcher: game_exe com as barras dobradas', () => {
    expect(lerGameExe('a=1\ngame_exe=D:\\\\Jogo\\\\g.exe\n')).toBe('D:\\Jogo\\g.exe')
    expect(lerGameExe('a=1\n')).toBeNull()
    expect(definirGameExe('a=1\ngame_exe=x\nb=2\n', 'D:\\J\\g.exe')).toBe(
      'a=1\ngame_exe=D:\\\\J\\\\g.exe\nb=2\n'
    )
    expect(definirGameExe('a=1', 'D:\\g.exe')).toBe('a=1\ngame_exe=D:\\\\g.exe\n')
    expect(definirGameExe('', 'D:\\g.exe')).toBe('game_exe=D:\\\\g.exe\n')
  })
  it('get-runtimes do VODKA roda sem o curl.exe do Git no PATH', () => {
    const tem = (p: string): boolean => /System32|mingw64/i.test(p)
    expect(pathComUmCurl('C:\\Git\\mingw64\\bin;C:\\Windows\\system32;C:\\Node', tem)).toBe(
      'C:\\Windows\\system32;C:\\Node'
    )
    // Sem o curl do Windows, não mexe.
    expect(pathComUmCurl('C:\\Git\\mingw64\\bin;C:\\Node', tem)).toBe(
      'C:\\Git\\mingw64\\bin;C:\\Node'
    )
  })
  it('componentes do VODKA: base sempre, extras válidos sem repetir', () => {
    expect(componentesVodka(['DLSS', 'D3D12', 'xpto', 'DLSS'])).toEqual(['D3D12', 'SDL3', 'DLSS'])
  })
})

describe('jogar', () => {
  const pasta = join('apps', 'x')
  const op = (console: 'series-s' | 'series-x', modo: 'launcher' | 'direto' = 'launcher') => ({
    console,
    modo,
    pastaJogo: join('D:', 'Jogo')
  })

  it('LarpCity, Delusion e Neo rodam o bin\\launch.ps1 (com -SeriesS no Series S)', () => {
    for (const id of ['larpcity', 'delusion', 'neo'] as const) {
      const s = adaptadorDe(id).launch(pasta, op('series-s'))
      expect(s).toMatchObject({
        arquivo: join(pasta, 'bin', 'launch.ps1'),
        args: ['-SeriesS'],
        descricao: 'series-s.cmd',
        codigoDoJogo: true
      })
      expect(adaptadorDe(id).launch(pasta, op('series-x')).args).toEqual([])
    }
  })

  it('DropItLikeItsHot e Clancy abrem o launcher próprio', () => {
    expect(adaptadorDe('dilih').launch(pasta, op('series-s')).arquivo).toBe(
      join(pasta, 'larp-launcher.exe')
    )
    const c = adaptadorDe('clancy').launch(pasta, op('series-s'))
    expect(c.arquivo).toBe(join(pasta, 'Clancy Launcher.exe'))
    expect(c.codigoDoJogo).toBe(false)
  })

  it('VODKA no modo direto roda o vodka.exe com o console escolhido', () => {
    const c = adaptadorDe('vodka').launch(pasta, op('series-x', 'direto'))
    expect(c.arquivo).toBe(join(pasta, 'vodka.exe'))
    expect(c.args).toEqual([
      'run',
      join('D:', 'Jogo', 'game_scarlett_master.exe'),
      '--execute',
      '--console',
      'series-x'
    ])
    expect(c.codigoDoJogo).toBe(true)
    expect(() =>
      adaptadorDe('vodka').launch(pasta, { ...op('series-s', 'direto'), pastaJogo: null })
    ).toThrow(/pasta do jogo/)
    expect(adaptadorDe('vodka').precisaPastaJogo('launcher')).toBe(false)
    expect(adaptadorDe('vodka').precisaPastaJogo('direto')).toBe(true)
  })

  it('só o Delusion tem configuração no terminal, com -GameDir', () => {
    const cfg = adaptadorDe('delusion').configuracao
    expect(cfg?.arquivo).toBe('configure.cmd')
    expect(cfg?.args('D:\\Jogo')).toEqual(['-GameDir', 'D:\\Jogo'])
    expect(cfg?.args(null)).toEqual([])
    for (const id of ['larpcity', 'dilih', 'vodka', 'clancy', 'bandaid', 'neo'] as const)
      expect(adaptadorDe(id).configuracao).toBeUndefined()
  })

  it('nv-profile --mb só onde o programa aceita; zip-logs fora do VODKA', () => {
    const nv = (id: Parameters<typeof adaptadorDe>[0]) => adaptadorDe(id).ferramenta?.nvProfile
    expect(['larpcity', 'delusion', 'clancy', 'neo'].map((i) => nv(i as 'larpcity'))).toEqual([
      true,
      true,
      true,
      true
    ])
    expect(adaptadorDe('neo').ferramenta).toEqual({
      exe: join('bin', 'larp.exe'),
      nvProfile: true,
      zipLogs: true
    })
    expect(adaptadorDe('neo').subpastaZip).toBe('LarpNeo')
    expect(nv('dilih')).toBe(false)
    expect(nv('vodka')).toBeUndefined()
    expect(adaptadorDe('dilih').ferramenta?.zipLogs).toBe(true)
    expect(adaptadorDe('vodka').ferramenta).toBeUndefined()
  })
})

describe('Neo: copy-from-larp', () => {
  const rodar = async (codigo: number, final: string) => {
    const avisos: string[] = []
    const pasta = await mkdtemp(join(tmpdir(), 'lvi-neo-'))
    await mkdir(join(pasta, 'bin'))
    await writeFile(join(pasta, 'bin', 'copy-from-larp.ps1'), '#')
    const executar = vi.fn(async () => ({ codigo, log: 'log', final }))
    await adaptadorDe('neo').install(
      {
        projeto: {} as never,
        pastaJogo: null,
        executar,
        etapa: () => undefined,
        avisar: (t) => avisos.push(t),
        copiarDe: 'C:\\Larp'
      },
      pasta
    )
    await rm(pasta, { recursive: true, force: true })
    expect(executar).toHaveBeenCalledWith(
      join(pasta, 'bin', 'copy-from-larp.ps1'),
      ['-From', 'C:\\Larp', '-Yes'],
      expect.objectContaining({ cwd: pasta })
    )
    return avisos
  }

  it('saída 1 do robocopy com o fim do script é sucesso', async () => {
    expect(await rodar(1, 'Done.\nYour regular Larp folder is as it was.')).toEqual([])
    expect(await rodar(0, '')).toEqual([])
  })
  it('erro do script vira aviso', async () => {
    expect(await rodar(1, 'no bin\\larp.exe in it')).toHaveLength(1)
  })
})

describe('Bandaid', () => {
  const pasta = join('apps', 'bandaid')
  it('modo launcher abre o bandaid-launcher; direto roda o bin\\launch.ps1', () => {
    const ad = adaptadorDe('bandaid')
    const l = ad.launch(pasta, { console: 'series-s', modo: 'launcher', pastaJogo: null })
    expect(l).toMatchObject({ arquivo: join(pasta, 'bandaid-launcher.exe'), codigoDoJogo: false })
    const d = ad.launch(pasta, { console: 'series-x', modo: 'direto', pastaJogo: 'D:\\J' })
    expect(d).toMatchObject({ arquivo: join(pasta, 'bin', 'launch.ps1'), args: [] })
    expect(ad.precisaPastaJogo('direto')).toBe(true)
    expect(ad.precisaPastaJogo('launcher')).toBe(false)
    expect(ad.ferramenta).toBeUndefined()
    expect(ad.subpastaZip).toBe('auto')
  })
  it('lerChaveIni ignora comentário e linhas comentadas', () => {
    const ini = '; data_dir = x\ndata_dir = default ; padrão\nfps = 60\n'
    expect(lerChaveIni(ini, 'data_dir')).toBe('default')
    expect(lerChaveIni(ini, 'cache_dir')).toBeNull()
  })
  it('mesclarOptionsIni leva os valores do usuário para o options.ini novo', () => {
    const antigo = '; v1\nframe_rate = 40\nwave_lanes = 8\ndata_dir = D:\\S\n'
    const novo = '; v2, comentário novo\nframe_rate = 60\nwarm_up = used\ndata_dir = default\n'
    expect(mesclarOptionsIni(novo, antigo)).toBe(
      '; v2, comentário novo\nframe_rate = 40\nwarm_up = used\ndata_dir = D:\\S\n'
    )
  })
})

describe('pastas de cache', () => {
  /** LOCALAPPDATA e APPDATA num temporário: nada do usuário é lido. */
  async function isolado<T>(fn: (raiz: string) => Promise<T>): Promise<T> {
    const raiz = await mkdtemp(join(tmpdir(), 'lvi-cache-'))
    vi.stubEnv('LOCALAPPDATA', join(raiz, 'Local'))
    vi.stubEnv('APPDATA', join(raiz, 'Roaming'))
    try {
      return await fn(raiz)
    } finally {
      vi.unstubAllEnvs()
      await rm(raiz, { recursive: true, force: true })
    }
  }

  it('cache\\ na instalação: LarpCity, Neo, Delusion, DropItLikeItsHot e Clancy', async () => {
    const pasta = join(tmpdir(), 'apps', 'x', 'v1')
    for (const id of ['larpcity', 'neo', 'delusion', 'dilih', 'clancy'] as const) {
      expect(await adaptadorDe(id).pastasCache(pasta), id).toEqual([
        { caminho: join(pasta, 'cache'), rotulo: 'Shaders e pipelines', externa: false }
      ])
    }
  })

  it('Clancy: data\\ (saves) não entra', async () => {
    const pastas = await adaptadorDe('clancy').pastasCache('C:\\apps\\clancy\\v1.6.2')
    expect(pastas.map((p) => p.caminho)).not.toContain(join('C:\\apps\\clancy\\v1.6.2', 'data'))
  })

  it('Bandaid: cache_dir do options.ini', () =>
    isolado(async (raiz) => {
      const pasta = join(raiz, 'bandaid')
      await mkdir(pasta, { recursive: true })
      const meu = join(raiz, 'D', 'larp', 'cache')
      await writeFile(join(pasta, 'options.ini'), `; cache_dir = X\ncache_dir = ${meu} ; meu\n`)
      expect(await adaptadorDe('bandaid').pastasCache(pasta)).toEqual([
        { caminho: meu, rotulo: 'Cache do Bandaid', externa: true }
      ])
    }))

  it('Bandaid: cache_dir default, ausente ou sem options.ini usa o do larp (compartilhado)', () =>
    isolado(async (raiz) => {
      const pasta = join(raiz, 'bandaid')
      await mkdir(pasta, { recursive: true })
      const esperado = [
        {
          caminho: join(raiz, 'Local', 'larp', 'cache'),
          rotulo: 'Cache do larp (compartilhado)',
          externa: true,
          compartilhada: true
        }
      ]
      const ad = adaptadorDe('bandaid')
      expect(await ad.pastasCache(pasta)).toEqual(esperado)
      await writeFile(join(pasta, 'options.ini'), 'cache_dir = Default\n')
      expect(await ad.pastasCache(pasta)).toEqual(esperado)
      await writeFile(join(pasta, 'options.ini'), 'frame_rate = 60\n')
      expect(await ad.pastasCache(pasta)).toEqual(esperado)
    }))

  it('Bandaid: depois do configure, a pasta própria em dados\\bandaid\\cache', () =>
    isolado(async (raiz) => {
      const pasta = join(raiz, 'bandaid')
      await mkdir(pasta, { recursive: true })
      await writeFile(join(pasta, 'options.ini'), 'cache_dir = default\ndata_dir = default\n')
      const ad = adaptadorDe('bandaid')
      await ad.configure(
        {
          projeto: {} as never,
          pastaJogo: null,
          executar: vi.fn(),
          etapa: vi.fn(),
          avisar: vi.fn()
        },
        pasta
      )
      expect((await ad.pastasCache(pasta))[0]?.caminho).toBe(
        join(raiz, 'Local', 'LauncherVI', 'dados', 'bandaid', 'cache')
      )
    }))

  it('VODKA: sem launcher-config.json, o cache padrão em %APPDATA%\\app.skuza.vodka', () =>
    isolado(async (raiz) => {
      expect(await adaptadorDe('vodka').pastasCache(join(raiz, 'vodka'))).toEqual([
        {
          caminho: join(raiz, 'Roaming', 'app.skuza.vodka', 'cache'),
          rotulo: 'Cache do VODKA',
          externa: true,
          compartilhada: true
        }
      ])
    }))

  it('VODKA: cacheDir do launcher-config.json', () =>
    isolado(async (raiz) => {
      const cfg = join(raiz, 'Roaming', 'app.skuza.vodka')
      await mkdir(cfg, { recursive: true })
      const meu = join(raiz, 'E', 'vodka-cache')
      await writeFile(
        join(cfg, 'launcher-config.json'),
        JSON.stringify({ paths: { cacheDir: meu, dataDir: join(raiz, 'E', 'saves') } })
      )
      const [c] = await adaptadorDe('vodka').pastasCache(join(raiz, 'vodka'))
      expect(c?.caminho).toBe(meu)
      // launcher-config.json quebrado: volta ao padrão
      await writeFile(join(cfg, 'launcher-config.json'), '{ quebrado')
      const [d] = await adaptadorDe('vodka').pastasCache(join(raiz, 'vodka'))
      expect(d?.caminho).toBe(join(cfg, 'cache'))
    }))
})

describe('auxiliares', () => {
  it('serieDaVersao', () => {
    expect(serieDaVersao('v1.3.1-amd-rc.3')).toBe('1.3')
    expect(serieDaVersao('v1.2.4.3')).toBe('1.2')
    expect(serieDaVersao('nightly')).toBeNull()
  })
  it('definirChaveIni troca a linha e mantém comentários', () => {
    const ini = '; pasta\ngame_dir = \n\nframe_rate = 60\n'
    expect(definirChaveIni(ini, 'game_dir', 'D:\\GTA6')).toBe(
      '; pasta\ngame_dir = D:\\GTA6\n\nframe_rate = 60\n'
    )
    expect(definirChaveIni('a = 1\n', 'game_dir', 'X')).toBe('a = 1\ngame_dir = X\n')
  })
})

describe('comandoPowerShell', () => {
  it('listas viram array e caminhos vão entre aspas', async () => {
    const { comandoPowerShell } = await import('../instalacao/processos')
    expect(
      comandoPowerShell('C:\\a b\\get-runtimes.ps1', [
        '-Destination',
        "C:\\o'k",
        '-Components',
        'D3D12,SDL3'
      ])
    ).toBe(
      "try { & 'C:\\a b\\get-runtimes.ps1' -Destination 'C:\\o''k' -Components D3D12,SDL3; if ($LASTEXITCODE) { exit $LASTEXITCODE } } catch { $_ | Out-String | Write-Host; exit 1 }"
    )
  })
})

describe('MiniXS', () => {
  const ad = adaptadorDe('minixs')

  async function comRaiz<T>(fn: (raiz: string) => Promise<T>): Promise<T> {
    const raiz = await mkdtemp(join(tmpdir(), 'lvi-minixs-'))
    vi.stubEnv('LOCALAPPDATA', join(raiz, 'Local'))
    try {
      return await fn(raiz)
    } finally {
      vi.unstubAllEnvs()
      await rm(raiz, { recursive: true, force: true })
    }
  }

  /** Executor falso: o get-d3d12 cria D3D12\D3D12Core.dll como o de verdade. */
  function contexto(
    gpu: 'nvidia' | 'amd' | 'intel' | null,
    saida: (args: string[]) => number = () => 0
  ) {
    const chamadas: { arquivo: string; args: string[]; env?: Record<string, string> }[] = []
    const ctx = {
      projeto: {} as never,
      pastaJogo: null,
      gpu,
      etapa: vi.fn(),
      avisar: vi.fn(),
      executar: vi.fn(
        async (
          arquivo: string,
          args: string[],
          op: { cwd: string; env?: Record<string, string> }
        ) => {
          chamadas.push({ arquivo, args, ...(op.env && { env: op.env }) })
          const codigo = saida(args)
          if (codigo === 0 && args[0] === 'get-d3d12') {
            await mkdir(join(op.cwd, 'D3D12'), { recursive: true })
            await writeFile(join(op.cwd, 'D3D12', 'D3D12Core.dll'), 'dll')
          }
          return { codigo, log: 'x.log', final: codigo ? 'falhou\nlinha final' : '' }
        }
      )
    }
    return { ctx, chamadas }
  }

  it('instala o Agility SDK e o DLSS numa placa NVIDIA', () =>
    comRaiz(async (raiz) => {
      const pasta = join(raiz, 'apps', 'minixs')
      await mkdir(pasta, { recursive: true })
      const { ctx, chamadas } = contexto('nvidia')
      await ad.install(ctx, pasta)
      expect(chamadas.map((c) => c.args)).toEqual([
        ['get-d3d12'],
        ['get-dlss', '--dir', join(pasta, 'dlss')]
      ])
      expect(chamadas[0]!.arquivo).toBe(join(pasta, 'MiniXS.exe'))
      expect(chamadas[0]!.env).toMatchObject({
        LARP_DATA_DIR: join(raiz, 'Local', 'LauncherVI', 'dados', 'minixs', 'data'),
        VICTORY_HOME: pasta
      })
      expect(ctx.avisar).not.toHaveBeenCalled()
    }))

  it('placa AMD baixa o FSR; Intel ou desconhecida só o Agility SDK', () =>
    comRaiz(async (raiz) => {
      const pasta = join(raiz, 'apps', 'minixs')
      await mkdir(pasta, { recursive: true })
      const amd = contexto('amd')
      await ad.install(amd.ctx, pasta)
      expect(amd.chamadas.map((c) => c.args[0])).toEqual(['get-d3d12', 'get-fsr'])
      expect(amd.chamadas[1]!.args).toEqual(['get-fsr', '--dir', join(pasta, 'fsr')])
      for (const gpu of ['intel', null] as const) {
        const c = contexto(gpu)
        await ad.update(c.ctx, { pasta, modo: 'por-cima' })
        expect(c.chamadas.map((x) => x.args[0])).toEqual(['get-d3d12'])
      }
    }))

  it('sem o Agility SDK a instalação falha; DLSS que falha vira aviso', () =>
    comRaiz(async (raiz) => {
      const pasta = join(raiz, 'apps', 'minixs')
      await mkdir(pasta, { recursive: true })
      const semD3d = contexto('nvidia', (a) => (a[0] === 'get-d3d12' ? 1 : 0))
      await expect(ad.install(semD3d.ctx, pasta)).rejects.toThrow(/Agility SDK.*saída 1/)
      expect(semD3d.chamadas).toHaveLength(1)

      const semDlss = contexto('nvidia', (a) => (a[0] === 'get-dlss' ? 2 : 0))
      await ad.install(semDlss.ctx, pasta)
      expect(semDlss.ctx.avisar).toHaveBeenCalledWith(expect.stringMatching(/DLSS não foi baixado/))
    }))

  it('joga com play, o exe do jogo e as pastas próprias', () =>
    comRaiz(async (raiz) => {
      const pasta = join('apps', 'minixs')
      const dados = join(raiz, 'Local', 'LauncherVI', 'dados', 'minixs')
      const s = ad.launch(pasta, { console: 'series-s', modo: 'launcher', pastaJogo: 'D:\\Jogo' })
      expect(s).toEqual({
        arquivo: join(pasta, 'MiniXS.exe'),
        args: ['play', join('D:\\Jogo', 'game_scarlett_master.exe'), '--series-s'],
        cwd: pasta,
        env: {
          LARP_DATA_DIR: join(dados, 'data'),
          LARP_CACHE_DIR: join(dados, 'cache'),
          VICTORY_HOME: pasta
        },
        descricao: 'MiniXS.exe play --series-s',
        codigoDoJogo: true
      })
      const x = ad.launch(pasta, { console: 'series-x', modo: 'launcher', pastaJogo: 'D:\\Jogo' })
      expect(x.args).toEqual(['play', join('D:\\Jogo', 'game_scarlett_master.exe')])
      expect(ad.precisaPastaJogo('launcher')).toBe(true)
      expect(ad.consoles).toEqual(['series-x', 'series-s'])
      expect(ad.ferramenta?.exe).toBe('MiniXS.exe')
      expect(ad.ferramenta?.ambiente?.(pasta)).toEqual(s.env)
      expect(await ad.pastasCache(pasta)).toEqual([
        { caminho: join(dados, 'cache'), rotulo: 'Shaders e pipelines', externa: true }
      ])
      expect(await ad.savesExternos?.(pasta)).toEqual([
        { caminho: join(dados, 'data'), nome: 'minixs-data', doLauncher: true }
      ])
      expect(ad.pastasLogs(pasta)).toEqual([join(pasta, 'logs')])
    }))
})

describe('vodka-rdna', () => {
  const ad = adaptadorDe('vodka-rdna')
  const pasta = join('apps', 'vodka-rdna')

  it('usa a pasta própria do vodka-launcher (%APPDATA%\\app.vglalala.vodka-rdna)', async () => {
    const c = ad.launch(pasta, { console: 'series-s', modo: 'launcher', pastaJogo: null })
    expect(c.arquivo).toBe(join(pasta, 'vodka-launcher.exe'))
    expect(c.env).toEqual({
      LARP_DATA_DIR: join(pastaConfigVodkaRdna(), 'data'),
      LARP_CACHE_DIR: join(pastaConfigVodkaRdna(), 'cache')
    })
    expect(pastaConfigVodkaRdna()).not.toBe(pastaConfigVodka())
    const [cache] = await ad.pastasCache(pasta)
    expect(cache).toMatchObject({
      rotulo: 'Cache do vodka-rdna',
      externa: true,
      compartilhada: true
    })
    expect(ad.pastasLogs(pasta)[0]).toBe(join(pastaConfigVodkaRdna(), 'logs'))
  })

  it('modo direto aponta o FSR para fsr\\, como o play.ps1', () => {
    const c = ad.launch(pasta, { console: 'series-x', modo: 'direto', pastaJogo: 'D:\\Jogo' })
    expect(c.arquivo).toBe(join(pasta, 'vodka.exe'))
    expect(c.args).toEqual([
      'run',
      join('D:\\Jogo', 'game_scarlett_master.exe'),
      '--execute',
      '--console',
      'series-x'
    ])
    expect(c.env?.['LARP_FSR_PATH']).toBe(join(pasta, 'fsr'))
    expect(c.codigoDoJogo).toBe(true)
    // O VODKA não ganha a variável.
    const v = adaptadorDe('vodka').launch(pasta, {
      console: 'series-x',
      modo: 'direto',
      pastaJogo: 'D:\\J'
    })
    expect(v.env?.['LARP_FSR_PATH']).toBeUndefined()
  })

  it('baixa os shaders, o D3D12, o FSR e o SDL3 (nada da NVIDIA, mesmo escolhido)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-rdna-'))
    try {
      await mkdir(join(dir, 'scripts'))
      await writeFile(join(dir, 'scripts', 'get-runtimes.ps1'), '#')
      const executar = vi.fn(async () => ({ codigo: 0, log: 'log', final: '' }))
      await ad.install(
        {
          projeto: {} as never,
          pastaJogo: null,
          executar,
          etapa: () => undefined,
          avisar: () => undefined,
          componentes: ['DLSS']
        },
        dir
      )
      expect(executar).toHaveBeenCalledWith(
        join(dir, 'scripts', 'get-runtimes.ps1'),
        ['-Destination', dir, '-Components', 'Shaders,D3D12,FSR,SDL3'],
        expect.objectContaining({ rotulo: 'vodka-rdna-get-runtimes' })
      )
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('larp-amd', () => {
  const ad = adaptadorDe('larp-amd')
  const pasta = join('apps', 'larp-amd')

  it('lê a tag do BUILD.txt', () => {
    expect(
      lerTagBuild(
        'larp.exe built from github.com/iceboerg00/larp-amd, tag amd-4.7.3, commit 3b762b7 (Windows x64).'
      )
    ).toBe('amd-4.7.3')
    expect(lerTagBuild('tag amd-4.7')).toBe('amd-4.7')
    expect(lerTagBuild('sem versão')).toBeNull()
  })

  it('lerVersao pelo BUILD.txt da instalação (o launcher dele se atualiza sozinho)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-larpamd-'))
    try {
      expect(await ad.lerVersao?.(dir)).toBeNull()
      await writeFile(join(dir, 'BUILD.txt'), 'larp.exe built from x, tag amd-4.7.2, commit 1\r\n')
      expect(await ad.lerVersao?.(dir)).toBe('amd-4.7.2')
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('direto pelo launch2.ps1; launcher pelo launcher.cmd', () => {
    const s = ad.launch(pasta, { console: 'series-s', modo: 'direto', pastaJogo: 'D:\\J' })
    expect(s).toEqual({
      arquivo: join(pasta, 'bin', 'launch2.ps1'),
      args: ['-SeriesS'],
      cwd: pasta,
      descricao: 'series-s.cmd',
      codigoDoJogo: true
    })
    expect(ad.launch(pasta, { console: 'series-x', modo: 'direto', pastaJogo: null }).args).toEqual(
      []
    )
    const l = ad.launch(pasta, { console: 'series-x', modo: 'launcher', pastaJogo: null })
    expect(l.arquivo).toBe(join(pasta, 'bin', 'launcher2.ps1'))
    expect(l.args).toEqual([])
    expect(l.codigoDoJogo).toBe(false)
    expect(ad.precisaPastaJogo('direto')).toBe(true)
    expect(ad.precisaPastaJogo('launcher')).toBe(false)
  })

  it('preserva o mesmo que o update.ps1 dele', () => {
    expect(ad.preservar).toEqual([
      'options.ini',
      'launcher.ini',
      'game-dir.txt',
      'controls.ini',
      'bindings.ini'
    ])
    expect(ad.subpastaZip).toBeUndefined()
    expect(ad.ferramenta).toEqual({ exe: join('bin', 'larp.exe'), nvProfile: true, zipLogs: true })
  })
})

describe('StivenLVDK', () => {
  const ad = adaptadorDe('stivenlvdk')
  const pasta = join('apps', 'stivenlvdk')

  it('launcher próprio ou launch.ps1 com o MFG Super Motion, como os .cmd', () => {
    const l = ad.launch(pasta, { console: 'series-x', modo: 'launcher', pastaJogo: null })
    expect(l).toMatchObject({
      arquivo: join(pasta, 'StivenLVDK Launcher.exe'),
      args: [],
      codigoDoJogo: false
    })
    const s = ad.launch(pasta, { console: 'series-s', modo: 'direto', pastaJogo: 'D:\\J' })
    expect(s).toMatchObject({
      arquivo: join(pasta, 'bin', 'launch.ps1'),
      args: ['-SeriesS', '-Sm86'],
      codigoDoJogo: true
    })
    expect(
      ad.launch(pasta, { console: 'series-x', modo: 'direto', pastaJogo: 'D:\\J' }).args
    ).toEqual(['-Sm86'])
  })

  it('não troca as configurações do usuário pelas padrão do pacote', () => {
    expect(ad.preservar).toEqual(
      expect.arrayContaining([
        'options.ini',
        'game-dir.txt',
        'data/7952987A/settings.ini',
        'data/7952987A/menu_style.ini'
      ])
    )
  })

  it('dois caches na instalação (VODKA e larp)', async () => {
    expect((await ad.pastasCache(pasta)).map((c) => c.caminho)).toEqual([
      join(pasta, 'cache'),
      join(pasta, 'cache-amd')
    ])
    expect(ad.dataPaths(pasta)).toContain('data')
  })
})

describe('AURA', () => {
  const ad = adaptadorDe('aura')

  it('lê o que o launch-aura.ps1 aceita', () => {
    // NVIDIA e AMD (1.1.0): -SeriesS e exit com o código do jogo.
    expect(
      lerScriptAura('param([switch]$Intro, [switch]$SeriesS, [switch]$Leve)\nexit $p.ExitCode')
    ).toEqual({ serieS: true, saiComCodigo: true })
    // RX 580: Series S fixo e só escreve o código.
    expect(
      lerScriptAura(
        'param([switch]$SunShadow, [switch]$KeepQuality, [switch]$NoSound)\n"exit code $($p.ExitCode)"'
      )
    ).toEqual({ serieS: false, saiComCodigo: false })
  })

  it('roda o bin\\launch-aura.ps1 como o aura.cmd', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-aura-'))
    try {
      await mkdir(join(dir, 'bin'))
      await writeFile(
        join(dir, 'bin', 'launch-aura.ps1'),
        'param([switch]$Intro, [switch]$SeriesS)\r\nexit $p.ExitCode\r\n'
      )
      const c = ad.launch(dir, { console: 'series-s', modo: 'launcher', pastaJogo: 'D:\\Jogo' })
      expect(c).toMatchObject({
        arquivo: join(dir, 'bin', 'launch-aura.ps1'),
        args: ['-SeriesS'],
        cwd: dir,
        descricao: 'aura.cmd',
        codigoDoJogo: true
      })
      expect(await ad.pastasCache(dir)).toEqual([
        { caminho: join(dir, 'cache'), rotulo: 'Shaders e pipelines', externa: false }
      ])
      await mkdir(join(dir, 'engine'))
      await writeFile(join(dir, 'engine', 'aura.exe'), '')
      expect((await ad.pastasCache(dir))[0]!.caminho).toBe(join(dir, 'cache-aura'))
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('pasta nova leva só os saves, sem o cache', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-aura-'))
    try {
      const antiga = join(dir, 'v1.0.3')
      const nova_ = join(dir, 'v1.1.0')
      await mkdir(join(antiga, SAVES_AURA), { recursive: true })
      await writeFile(join(antiga, SAVES_AURA, 'save'), 'x')
      await mkdir(join(antiga, 'cache'))
      await mkdir(nova_)
      await ad.update(
        {
          projeto: {} as never,
          pastaJogo: null,
          executar: vi.fn(),
          etapa: () => undefined,
          avisar: () => undefined
        },
        { pasta: nova_, modo: 'pasta-nova', anterior: antiga }
      )
      expect(existsSync(join(nova_, SAVES_AURA, 'save'))).toBe(true)
      expect(existsSync(join(nova_, 'cache'))).toBe(false)
      expect(ad.migraPastaNova).toBe(true)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('larp-more-better', () => {
  const ad = adaptadorDe('larp-more-better')
  const pasta = join('apps', 'lmb')

  it('joga pelo perfil do series-x.cmd / series-s.cmd, direto ou pelo Desktop Launcher', () => {
    const op = (console: 'series-s' | 'series-x', modo: 'launcher' | 'direto') => ({
      console,
      modo,
      pastaJogo: join('D:', 'Jogo')
    })
    expect(ad.launch(pasta, op('series-x', 'direto'))).toMatchObject({
      arquivo: join(pasta, 'bin', 'launch.ps1'),
      args: ['-Profile', 'XSX'],
      codigoDoJogo: true
    })
    expect(ad.launch(pasta, op('series-s', 'direto')).args).toEqual(['-Profile', 'Series S'])
    expect(ad.launch(pasta, op('series-x', 'launcher'))).toMatchObject({
      arquivo: join(pasta, 'larp-launcher.exe'),
      codigoDoJogo: false
    })
    expect(ad.precisaPastaJogo('direto')).toBe(true)
    expect(ad.precisaPastaJogo('launcher')).toBe(false)
  })

  it('leva saves e configurações para a pasta nova, sem o cache', () => {
    expect(ad.subpastaZip).toBe('auto')
    expect(ad.dataPaths(pasta)).toEqual([
      'data',
      'game-dir.txt',
      'options.ini',
      'bindings.ini',
      'env.ini'
    ])
    expect(ad.migraPastaNova).toBeUndefined()
  })

  it('lê a versão do bin\\version.json', () => {
    expect(lerVersaoJson('{"version": "v0.6.3"}')).toBe('v0.6.3')
    expect(lerVersaoJson('{"version": ""}')).toBeNull()
    expect(lerVersaoJson('não é json')).toBeNull()
  })

  it('o preparo de shaders usa o mesmo perfil da partida e o LARP_PRELOAD', () => {
    const c = ad.preparo!.comando!(pasta, {
      console: 'series-x',
      pastaJogo: null,
      threads: 'maximo',
      nucleos: 16
    })
    expect(c.args).toEqual(['-Profile', 'XSX'])
    expect(c.injetar).toEqual({ LARP_PRELOAD: '1', LARP_PRELOAD_THREADS: 'max' })
  })
})

describe('GimzzyLarp', () => {
  const ad = adaptadorDe('gimzzylarp')
  const pasta = join('apps', 'gimzzy')

  it('lê a versão da primeira linha do CHANGES.txt', () => {
    expect(lerVersaoChanges('\uFEFFGIMZZY larp V5-1 (2026-12-17)\n====')).toBe('V5-1')
    expect(lerVersaoChanges('GIMZZY larp 4.8.1 (2026-12-14)')).toBe('4.8.1')
    expect(lerVersaoChanges('outra coisa')).toBeNull()
  })

  it('direto roda o bin\\launch.ps1 (-SeriesS no Series S); launcher abre o GimzzyLarp.exe', () => {
    const op = (console: 'series-s' | 'series-x', modo: 'launcher' | 'direto') => ({
      console,
      modo,
      pastaJogo: join('D:', 'Jogo')
    })
    expect(ad.launch(pasta, op('series-s', 'direto'))).toMatchObject({
      arquivo: join(pasta, 'bin', 'launch.ps1'),
      args: ['-SeriesS'],
      codigoDoJogo: true
    })
    expect(ad.launch(pasta, op('series-x', 'direto')).args).toEqual([])
    expect(ad.launch(pasta, op('series-x', 'launcher'))).toMatchObject({
      arquivo: join(pasta, 'GimzzyLarp.exe'),
      codigoDoJogo: false
    })
  })

  it('saves, settings e logs ficam em %APPDATA%\\GimzzyLarp, fora da instalação', async () => {
    vi.stubEnv('APPDATA', join('C:', 'Users', 'x', 'AppData', 'Roaming'))
    try {
      expect(pastaGimzzy()).toBe(join('C:', 'Users', 'x', 'AppData', 'Roaming', 'GimzzyLarp'))
      expect(await ad.pastaDados!(pasta)).toBe(join(pastaGimzzy(), 'data'))
      expect(await ad.settingsJogo!(pasta)).toBe(
        join(pastaGimzzy(), 'data', '7952987A', 'settings.ini')
      )
      expect(await ad.savesExternos!(pasta)).toEqual([
        { caminho: join(pastaGimzzy(), 'data'), nome: 'gimzzylarp-data', doLauncher: false }
      ])
      expect(ad.pastasLogs(pasta)).toEqual([join(pastaGimzzy(), 'logs')])
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('o cache vem do cache-dir.txt: padrão na instalação, ou a pasta que o usuário escolheu', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-gimzzy-'))
    vi.stubEnv('APPDATA', dir)
    try {
      expect(await ad.pastasCache(pasta)).toEqual([
        { caminho: join(pasta, 'cache'), rotulo: 'Shaders e pipelines', externa: false }
      ])
      await mkdir(join(dir, 'GimzzyLarp'), { recursive: true })
      await writeFile(join(dir, 'GimzzyLarp', 'cache-dir.txt'), 'default\r\n')
      expect((await ad.pastasCache(pasta))[0]!.caminho).toBe(join(pasta, 'cache'))
      await writeFile(join(dir, 'GimzzyLarp', 'cache-dir.txt'), 'E:\\GimzzyLarpCache\r\n')
      expect(await ad.pastasCache(pasta)).toEqual([
        expect.objectContaining({ caminho: 'E:\\GimzzyLarpCache', externa: true })
      ])
    } finally {
      vi.unstubAllEnvs()
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('não sobrescreve a pasta de cache que o usuário já escolheu', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-gimzzy-'))
    vi.stubEnv('APPDATA', dir)
    try {
      await mkdir(join(dir, 'GimzzyLarp'), { recursive: true })
      await writeFile(join(dir, 'GimzzyLarp', 'cache-dir.txt'), 'E:\\Cache')
      const ctx = {
        projeto: {} as never,
        pastaJogo: null,
        executar: vi.fn(),
        etapa: () => undefined,
        avisar: () => undefined
      }
      await ad.install(ctx, pasta)
      await ad.update(ctx, { pasta, modo: 'pasta-nova' })
      expect(await readFile(join(dir, 'GimzzyLarp', 'cache-dir.txt'), 'utf8')).toBe('E:\\Cache')
    } finally {
      vi.unstubAllEnvs()
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('Kelvaroq', () => {
  it('lê a tag da primeira linha do RELEASE_NOTES.md', () => {
    expect(lerVersaoNotas('# Kelvaroq 0.3.1-test.46\n## Français\n')).toBe('v0.3.1-test.46')
    expect(lerVersaoNotas('\uFEFF# Kelvaroq 1.0.0\r\n')).toBe('v1.0.0')
    expect(lerVersaoNotas('# Outra coisa 1.0')).toBeNull()
  })

  it('cada versão vai para uma pasta nova e o launcher próprio é aberto', () => {
    const ad = adaptadorDe('kelvaroq')
    const plano = ad.planejarAtualizacao(inst('v0.3.1-test.45'), nova('v0.3.1-test.46', false))
    expect(plano.modo).toBe('pasta-nova')
    expect(ad.consoles).toEqual([])
    expect(ad.precisaPastaJogo('launcher')).toBe(false)
    const cmd = ad.launch('C:\\apps\\kelvaroq', {
      console: 'series-x',
      modo: 'launcher',
      pastaJogo: null
    })
    expect(cmd.arquivo).toBe(join('C:\\apps\\kelvaroq', 'Kelvaroq.exe'))
    expect(cmd.codigoDoJogo).toBe(false)
    expect(ad.pastasLogs('C:\\apps\\kelvaroq')[0]).toBe(pastaKelvaroq())
  })
})
