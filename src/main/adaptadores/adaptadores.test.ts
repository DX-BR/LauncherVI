import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import type { Instalacao } from '@shared/instalacoes'
import type { InfoAsset } from '@shared/releases'
import { caminhoExe, definirChaveIni, serieDaVersao } from './comum'
import { adaptadorDe } from './index'
import type { VersaoNova } from './tipos'
import { lerChaveIni, mesclarOptionsIni } from './bandaid'
import { lerGameDirClancy } from './clancy'
import { definirGameExe, lerGameExe, lerVersaoBuild } from './dilih'
import { lerVersaoJson } from './larpMoreBetter'
import { lerVersaoChanges, pastaGimzzy } from './gimzzylarp'
import { lerVersaoNotas, pastaKelvaroq } from './kelvaroq'
import { lerScriptAura, SAVES_AURA } from './aura'
import {
  ajustarConfigVodka,
  componentesVodka,
  pastaConfigVodka,
  pastaConfigTequila,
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
  it('v1.4-rc.1: FULL, porque os shaders dela não servem para as seguintes', () => {
    expect(ad.planejarAtualizacao(inst('v1.4-rc.1'), nova('v1.4-rc.4')).modo).toBe('pasta-nova')
    expect(ad.planejarAtualizacao(inst('v1.4-rc.2'), nova('v1.4-rc.4')).modo).toBe('por-cima')
    expect(ad.planejarAtualizacao(inst('v1.4-rc.10'), nova('v1.4')).modo).toBe('por-cima')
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
    expect(modo('vodka-continued')).toBe('por-cima')
    expect(modo('clancy')).toBe('por-cima')
    expect(modo('dilih')).toBe('pasta-nova')
    expect(modo('neo')).toBe('pasta-nova')
    expect(modo('stivenlvdk')).toBe('por-cima')
    expect(modo('aura')).toBe('pasta-nova')
    expect(modo('larp-more-better')).toBe('pasta-nova')
    expect(modo('gimzzylarp')).toBe('pasta-nova')
    expect(modo('tequila')).toBe('por-cima')
    expect(modo('mothercore')).toBe('por-cima')
    expect(modo('pinga')).toBe('pasta-nova')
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
      join(pasta, 'dilih-stable.exe')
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

  it('Vodka Continued: executáveis próprios, com os saves e o cache do VODKA', async () => {
    const [cont, original] = [adaptadorDe('vodka-continued'), adaptadorDe('vodka')]
    const l = cont.launch(pasta, op('series-s'))
    expect(l.arquivo).toBe(join(pasta, 'vodka-continued-launcher.exe'))
    expect(l.env).toEqual(original.launch(pasta, op('series-s')).env)
    expect(cont.launch(pasta, op('series-s', 'direto')).arquivo).toBe(
      join(pasta, 'vodka-continued.exe')
    )
    expect(cont.preparo?.exe).toBe('vodka-continued.exe')
    expect((await cont.pastasCache(pasta))[0]?.caminho).toBe(
      (await original.pastasCache(pasta))[0]?.caminho
    )
    expect(await cont.pastaDados?.(pasta)).toBe(await original.pastaDados?.(pasta))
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
  it('modo launcher abre o Bandaid.exe; direto roda o bin\\launch.ps1', () => {
    const ad = adaptadorDe('bandaid')
    const l = ad.launch(pasta, { console: 'series-s', modo: 'launcher', pastaJogo: null })
    expect(l).toMatchObject({ arquivo: join(pasta, 'Bandaid.exe'), codigoDoJogo: false })
    const d = ad.launch(pasta, { console: 'series-x', modo: 'direto', pastaJogo: 'D:\\J' })
    expect(d).toMatchObject({ arquivo: join(pasta, 'bin', 'launch.ps1'), args: [] })
    expect(ad.precisaPastaJogo('direto')).toBe(true)
    expect(ad.precisaPastaJogo('launcher')).toBe(false)
    expect(ad.ferramenta).toBeUndefined()
    expect(ad.subpastaZip).toBe('auto')
  })
  it('instalação da 1.0.x: launcher e cache padrão antigos', async () => {
    const raiz = await mkdtemp(join(tmpdir(), 'bandaid-'))
    vi.stubEnv('LOCALAPPDATA', join(raiz, 'Local'))
    try {
      await writeFile(join(raiz, 'bandaid-launcher.exe'), '')
      const ad = adaptadorDe('bandaid')
      expect(
        ad.launch(raiz, { console: 'series-s', modo: 'launcher', pastaJogo: null }).arquivo
      ).toBe(join(raiz, 'bandaid-launcher.exe'))
      expect((await ad.pastasCache(raiz))[0]?.caminho).toBe(join(raiz, 'Local', 'larp', 'cache'))
    } finally {
      vi.unstubAllEnvs()
      await rm(raiz, { recursive: true, force: true })
    }
  })
  it('da 1.0.x para a 0.0.x só vão as pastas; dentro da 0.0.x, opções e teclas', async () => {
    const raiz = await mkdtemp(join(tmpdir(), 'bandaid-'))
    const ler = (...p: string[]) => readFile(join(raiz, ...p), 'utf8')
    const gravar = async (p: string, arquivos: Record<string, string>) => {
      await mkdir(join(raiz, p), { recursive: true })
      for (const [n, texto] of Object.entries(arquivos)) await writeFile(join(raiz, p, n), texto)
    }
    const pacote = {
      'Bandaid.exe': '',
      'options.ini': 'upscaler = default\ndata_dir = default\n',
      'bindings.ini': 'padrão',
      'env.ini': 'padrão',
      'game-dir.txt': '# a pasta do jogo\n'
    }
    try {
      const ad = adaptadorDe('bandaid')
      const ctx = { etapa: vi.fn() } as unknown as Parameters<typeof ad.update>[0]
      const atualizar = (de: string, para: string) =>
        ad.update(ctx, { pasta: join(raiz, para), modo: 'pasta-nova', anterior: join(raiz, de) })
      await gravar('1x', {
        'bandaid-launcher.exe': '',
        'options.ini': 'upscaler = valor-antigo\ndata_dir = D:\\S\n',
        'bindings.ini': 'da 1.x',
        'game-dir.txt': 'D:\\J\\g.exe\n'
      })
      await gravar('a', pacote)
      await atualizar('1x', 'a')
      expect(await ler('a', 'options.ini')).toBe('upscaler = default\ndata_dir = D:\\S\n')
      expect(await ler('a', 'bindings.ini')).toBe('padrão')
      expect(await ler('a', 'game-dir.txt')).toBe('D:\\J\\g.exe\n')
      expect(ad.dataPaths(join(raiz, '1x'))).not.toContain('bindings.ini')
      expect(ad.dataPaths(join(raiz, 'a'))).toContain('bindings.ini')

      await gravar('a', {
        'options.ini': 'upscaler = dlss\ndata_dir = D:\\S\n',
        'bindings.ini': 'minhas',
        'env.ini': 'LARP_X=1'
      })
      await gravar('b', pacote)
      await atualizar('a', 'b')
      expect(await ler('b', 'options.ini')).toBe('upscaler = dlss\ndata_dir = D:\\S\n')
      expect(await ler('b', 'bindings.ini')).toBe('minhas')
      expect(await ler('b', 'env.ini')).toBe('LARP_X=1')
    } finally {
      await rm(raiz, { recursive: true, force: true })
    }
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

describe('DropItLikeItsHot', () => {
  const ad = adaptadorDe('dilih')
  /** Pasta temporária como %LOCALAPPDATA%: nada do usuário é lido nem gravado. */
  const isolado = async (
    corpo: (raiz: string, gravar: (rel: string, texto: string) => Promise<void>) => Promise<void>
  ): Promise<void> => {
    const raiz = await mkdtemp(join(tmpdir(), 'dilih-'))
    vi.stubEnv('LOCALAPPDATA', join(raiz, 'Local'))
    try {
      await corpo(raiz, async (rel, texto) => {
        await mkdir(dirname(join(raiz, rel)), { recursive: true })
        await writeFile(join(raiz, rel), texto)
      })
    } finally {
      vi.unstubAllEnvs()
      await rm(raiz, { recursive: true, force: true })
    }
  }
  const ctx = (pastaJogo: string | null) =>
    ({ etapa: vi.fn(), pastaJogo }) as unknown as Parameters<typeof ad.update>[0]
  const antigoIni = join('Local', 'larp-launcher', 'launcher.ini')
  const novoIni = join('Local', 'dilih-stable', 'launcher', 'launcher.ini')

  it('abre o launcher que o pacote traz e lê a pasta de logs dele', () =>
    isolado(async (raiz, gravar) => {
      const op = { console: 'series-x', modo: 'launcher', pastaJogo: null } as const
      await gravar(join('v1.3.2', 'larp-launcher.exe'), '')
      await gravar(join('v1.4.2', 'dilih-stable.exe'), '')
      expect(ad.launch(join(raiz, 'v1.3.2'), op).descricao).toBe('larp-launcher.exe')
      expect(ad.launch(join(raiz, 'v1.4.2'), op).descricao).toBe('dilih-stable.exe')
      // A 1.3 atualizada pelo próprio launcher fica com os dois.
      await gravar(join('misto', 'larp-launcher.exe'), '')
      await gravar(join('misto', 'dilih-stable.exe'), '')
      expect(ad.launch(join(raiz, 'misto'), op).descricao).toBe('dilih-stable.exe')
      expect(ad.dataPaths(join(raiz, 'v1.4.2'))).toContain(join('bin', 'bindings.ini'))
      expect(ad.dataPaths(join(raiz, 'v1.3.2'))).not.toContain(join('bin', 'bindings.ini'))
      expect(ad.pastasLogs(join(raiz, 'v1.3.2'))[0]).toBe(
        join(raiz, 'Local', 'larp-launcher', 'logs')
      )
      expect(ad.pastasLogs(join(raiz, 'v1.4.2'))[0]).toBe(
        join(raiz, 'Local', 'dilih-stable', 'launcher', 'logs')
      )
    }))

  it('1.3 → 1.4: os saves vão mesmo com o settings.ini que o pacote traz em data\\', () =>
    isolado(async (raiz, gravar) => {
      const dados = join('data', '7952987A')
      await gravar(join('v1.3.2', 'larp-launcher.exe'), '')
      await gravar(join('v1.3.2', dados, 'saves', 'a.sav'), 'meu save')
      await gravar(join('v1.3.2', dados, 'settings.ini'), 'meu')
      await gravar(join('v1.3.2', 'bin', 'bindings.ini'), 'formato da 1.3')
      await gravar(join('v1.4.2', 'dilih-stable.exe'), '')
      await gravar(join('v1.4.2', dados, 'settings.ini'), 'padrão')
      await gravar(join('v1.4.2', 'bin', 'bindings.ini'), 'padrão')
      const pasta = join(raiz, 'v1.4.2')
      await ad.update(ctx(null), { pasta, modo: 'pasta-nova', anterior: join(raiz, 'v1.3.2') })
      expect(await readFile(join(pasta, dados, 'saves', 'a.sav'), 'utf8')).toBe('meu save')
      expect(await readFile(join(pasta, dados, 'settings.ini'), 'utf8')).toBe('meu')
      expect(await readFile(join(pasta, 'bin', 'bindings.ini'), 'utf8')).toBe('padrão')
    }))

  it('1.4 → seguinte: leva também as teclas e o VISE que o launcher baixou', () =>
    isolado(async (raiz, gravar) => {
      await gravar(join('a', 'dilih-stable.exe'), '')
      await gravar(join('a', 'bin', 'bindings.ini'), 'minhas')
      await gravar(join('a', 'bin', 'vise', 'vise.ini'), 'meu')
      await gravar(join('b', 'dilih-stable.exe'), '')
      await gravar(join('b', 'bin', 'bindings.ini'), 'padrão')
      const pasta = join(raiz, 'b')
      await ad.update(ctx(null), { pasta, modo: 'pasta-nova', anterior: join(raiz, 'a') })
      expect(await readFile(join(pasta, 'bin', 'bindings.ini'), 'utf8')).toBe('minhas')
      expect(await readFile(join(pasta, 'bin', 'vise', 'vise.ini'), 'utf8')).toBe('meu')
    }))

  it('nunca cria o launcher.ini da 1.4: muda o antigo, que ela copia, ou deixa o game-dir.txt', () =>
    isolado(async (raiz, gravar) => {
      await gravar(join('v1.4.2', 'dilih-stable.exe'), '')
      const pasta = join(raiz, 'v1.4.2')
      const ler = (rel: string) => readFile(join(raiz, rel), 'utf8').catch(() => null)
      await ad.configure(ctx('D:\\J'), pasta)
      expect(await ler(novoIni)).toBeNull()
      expect(await ler(antigoIni)).toBeNull()
      expect(await ler(join('v1.4.2', 'game-dir.txt'))).toContain('D:\\J')

      await gravar(antigoIni, 'textures=high\n')
      await ad.configure(ctx('D:\\J'), pasta)
      expect(await ler(novoIni)).toBeNull()
      expect(await ler(antigoIni)).toContain('game_exe=D:\\\\J\\\\game_scarlett_master.exe')

      await gravar(novoIni, 'a=1\n')
      await ad.configure(ctx('D:\\K'), pasta)
      expect(await ler(novoIni)).toContain('game_exe=D:\\\\K\\\\')
      expect(await ler(antigoIni)).toContain('game_exe=D:\\\\J\\\\')
    }))

  it('versão do BUILD.txt; de teste não vira tag', () => {
    expect(lerVersaoBuild('dilih-stable 1.4.2, package dilih-stable-1.4.2-dc8e93a60\n')).toBe(
      'v1.4.2'
    )
    expect(lerVersaoBuild('dilih-stable 1.5 RC12, package x\n')).toBeNull()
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
          caminho: join(raiz, 'Local', 'larp-epoch3-frontier', 'cache-v06'),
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

describe('Tequila', () => {
  const ad = adaptadorDe('tequila')
  const pasta = join('apps', 'tequila')

  it('usa o launcher e a pasta própria (%APPDATA%\\app.tequila.launcher)', async () => {
    const c = ad.launch(pasta, { console: 'series-s', modo: 'launcher', pastaJogo: null })
    expect(c.arquivo).toBe(join(pasta, 'tequila-launcher.exe'))
    expect(c.env).toEqual({
      LARP_DATA_DIR: join(pastaConfigTequila(), 'data'),
      LARP_CACHE_DIR: join(pastaConfigTequila(), 'cache')
    })
    expect(pastaConfigTequila()).not.toBe(pastaConfigVodka())
    const [cache] = await ad.pastasCache(pasta)
    expect(cache).toMatchObject({ rotulo: 'Cache do Tequila', externa: true })
    expect(ad.pastasLogs(pasta)[0]).toBe(join(pastaConfigTequila(), 'logs'))
    expect(ad.preparo?.exe).toBe('tequila.exe')
  })

  it('modo direto roda o tequila.exe com o FSR em fsr\\', () => {
    const c = ad.launch(pasta, { console: 'series-x', modo: 'direto', pastaJogo: 'D:\\Jogo' })
    expect(c.arquivo).toBe(join(pasta, 'tequila.exe'))
    expect(c.args.slice(0, 2)).toEqual(['run', join('D:\\Jogo', 'game_scarlett_master.exe')])
    expect(c.env?.['LARP_FSR_PATH']).toBe(join(pasta, 'fsr'))
  })

  it('baixa o D3D12, o SDL3 e o FSR (os shaders já vêm no pacote)', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-teq-'))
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
          avisar: () => undefined
        },
        dir
      )
      expect(executar).toHaveBeenCalledWith(
        join(dir, 'scripts', 'get-runtimes.ps1'),
        ['-Destination', dir, '-Components', 'D3D12,SDL3,FSR'],
        expect.objectContaining({ rotulo: 'tequila-get-runtimes' })
      )
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })
})

describe('Mothercore', () => {
  const ad = adaptadorDe('mothercore')
  const pasta = join('C:\\apps', 'mothercore')

  it('abre o mothercore.exe (launcher embutido) e guarda tudo ao lado dele', async () => {
    const c = ad.launch(pasta, { console: 'series-x', modo: 'launcher', pastaJogo: null })
    expect(c.arquivo).toBe(join(pasta, 'mothercore.exe'))
    expect(c.codigoDoJogo).toBe(false)
    expect(c.env).toEqual({
      MOTHERCORE_DATA_DIR: join(pasta, 'data'),
      MOTHERCORE_CACHE_DIR: join(pasta, 'cache')
    })
    expect(ad.consoles).toEqual([])
    expect(ad.precisaPastaJogo('launcher')).toBe(false)
    expect(ad.dataPaths(pasta)).toContain('launcher.ini')
    expect(await ad.pastasCache(pasta)).toEqual([
      { caminho: join(pasta, 'cache'), rotulo: 'Shaders e pipelines', externa: false }
    ])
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

  it('um cache por núcleo na instalação', async () => {
    expect((await ad.pastasCache(pasta)).map((c) => c.caminho)).toEqual([
      join(pasta, 'cache'),
      join(pasta, 'cache-amd'),
      join(pasta, 'cache-amd5'),
      join(pasta, 'cache-gtx16')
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

  it('abre sempre o launcher próprio (não há mais bin\\launch.ps1)', () => {
    expect(
      ad.launch(pasta, { console: 'series-x', modo: 'direto', pastaJogo: 'D:\\J' })
    ).toMatchObject({ arquivo: join(pasta, 'larp-launcher.exe'), args: [], codigoDoJogo: false })
    expect(ad.modos).toBeUndefined()
    expect(ad.consoles).toEqual([])
    expect(ad.preparo).toBeUndefined()
    expect(ad.ferramenta).toBeUndefined()
    expect(ad.settingsJogo).toBeUndefined()
    expect(ad.precisaPastaJogo('launcher')).toBe(false)
  })

  it('da 0.9 em diante atualiza por cima (as texturas convertidas ficam); antes, pasta nova', () => {
    const modo = (de: string, para: string) => ad.planejarAtualizacao(inst(de), nova(para)).modo
    expect(modo('v0.6.3', 'v0.9.0')).toBe('pasta-nova')
    expect(modo('v0.8.1', 'v0.9.0')).toBe('pasta-nova')
    expect(modo('v0.9.0', 'v0.9.1')).toBe('por-cima')
    expect(modo('v0.9.0', 'v0.10.0')).toBe('por-cima')
    expect(modo('v0.9.0', 'v1.0.0')).toBe('por-cima')
    expect(modo('v0.9.0', 'v0.8.1')).toBe('pasta-nova')
  })

  it('leva saves e configurações para a pasta nova, sem o cache nem os packs', () => {
    expect(ad.subpastaZip).toBe('auto')
    expect(ad.dataPaths(pasta)).toEqual([
      'data',
      'lmb.toml',
      'game-dir.txt',
      'options.ini',
      'bindings.ini',
      'env.ini'
    ])
    expect(ad.preservar).toContain('lmb.toml')
    expect(ad.migraPastaNova).toBeUndefined()
  })

  it('lê a versão da instalação, sempre com v', async () => {
    expect(lerVersaoJson('{"version": "v0.6.3"}')).toBe('v0.6.3')
    expect(lerVersaoJson('{"version": "0.8.1"}')).toBe('v0.8.1')
    expect(lerVersaoJson('{"version": ""}')).toBeNull()
    expect(lerVersaoJson('não é json')).toBeNull()
    const raiz = await mkdtemp(join(tmpdir(), 'lmb-'))
    try {
      expect(await ad.lerVersao!(raiz)).toBeNull()
      await mkdir(join(raiz, 'bin'))
      await writeFile(join(raiz, 'bin', 'version.json'), '{"version":"0.8.1"}')
      expect(await ad.lerVersao!(raiz)).toBe('v0.8.1')
      await writeFile(join(raiz, 'release-manifest.json'), '{"version":"0.9.0"}')
      expect(await ad.lerVersao!(raiz)).toBe('v0.9.0')
      // Atualizado pelo launcher dele: a tag registrada ainda é a antiga.
      const i = { ...inst('v0.8.1'), pasta: raiz }
      expect(ad.planejarAtualizacao(i, nova('v0.9.1')).modo).toBe('por-cima')
    } finally {
      await rm(raiz, { recursive: true, force: true })
    }
  })

  it('caches: um por época em larp-more-better, o da 0.6 e os da instalação', async () => {
    const raiz = await mkdtemp(join(tmpdir(), 'lmb-'))
    vi.stubEnv('LOCALAPPDATA', join(raiz, 'Local'))
    try {
      const p = join(raiz, 'inst')
      for (const d of [
        join(raiz, 'Local', 'larp-more-better', 'cache-v090-1'),
        join(raiz, 'Local', 'larp-more-better', 'outra'),
        join(p, 'cache-v07'),
        join(p, 'packs')
      ])
        await mkdir(d, { recursive: true })
      expect((await ad.pastasCache(p)).map((c) => [c.caminho, c.externa])).toEqual([
        [join(raiz, 'Local', 'larp-more-better', 'cache-v090-1'), true],
        [join(raiz, 'Local', 'larp-epoch3-frontier', 'cache-v06'), true],
        [join(p, 'cache-v07'), false]
      ])
    } finally {
      vi.unstubAllEnvs()
      await rm(raiz, { recursive: true, force: true })
    }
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

describe('Coroq', () => {
  const ad = adaptadorDe('coroq')

  /** APPDATA e LOCALAPPDATA num temporário: nada do usuário é lido. */
  async function isolado(fn: (pasta: string, dir: string) => Promise<void>): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-coroq-'))
    vi.stubEnv('APPDATA', join(dir, 'roaming'))
    vi.stubEnv('LOCALAPPDATA', join(dir, 'local'))
    try {
      const pasta = join(dir, 'apps', 'v1.6.1')
      await mkdir(pasta, { recursive: true })
      await fn(pasta, dir)
    } finally {
      vi.unstubAllEnvs()
      await rm(dir, { recursive: true, force: true })
    }
  }

  it('cada versão vai para uma pasta nova e o launcher próprio é aberto', () => {
    expect(ad.planejarAtualizacao(inst('v1.5.1'), nova('v1.6.1')).modo).toBe('pasta-nova')
    expect(ad.consoles).toEqual([])
    expect(ad.mods).toBeUndefined()
    const c = ad.launch('C:\\apps\\coroq', {
      console: 'series-x',
      modo: 'launcher',
      pastaJogo: null
    })
    expect(c).toMatchObject({ arquivo: join('C:\\apps\\coroq', 'Coroq.exe'), codigoDoJogo: false })
  })

  it('lê a versão do próprio pacote (o launcher deles se atualiza sozinho)', async () => {
    await isolado(async (pasta) => {
      expect(await ad.lerVersao!(pasta)).toBeNull()
      await writeFile(join(pasta, 'RELEASE_NOTES.md'), '# Coroq 1.6.1\n\nStable channel\n')
      expect(await ad.lerVersao!(pasta)).toBe('v1.6.1')
      // Um não é confundido com o outro.
      expect(await adaptadorDe('kelvaroq').lerVersao!(pasta)).toBeNull()
    })
  })

  it('saves, cache e logs ficam em %APPDATA% e %LOCALAPPDATA%\\Coroq', async () => {
    await isolado(async (pasta, dir) => {
      const local = join(dir, 'local', 'Coroq')
      expect(ad.pastasLogs(pasta)).toEqual([join(dir, 'roaming', 'Coroq')])
      expect(await ad.pastaDados!(pasta)).toBe(join(local, 'data'))
      expect(await ad.savesExternos!(pasta)).toEqual([
        { caminho: join(local, 'data'), nome: 'coroq-data', doLauncher: false }
      ])
      expect(await ad.pastasCache(pasta)).toMatchObject([
        { caminho: join(local, 'cache'), externa: true, compartilhada: true }
      ])
    })
  })

  it('modo portátil: tudo sai da instalação, e saves e configurações vão para a versão nova', async () => {
    await isolado(async (pasta) => {
      const local = join('portable', 'Local', 'Coroq')
      await mkdir(join(pasta, local), { recursive: true })
      expect(ad.pastasLogs(pasta)).toEqual([join(pasta, 'portable', 'Roaming', 'Coroq')])
      expect(await ad.pastaDados!(pasta)).toBe(join(pasta, local, 'data'))
      expect(await ad.savesExternos!(pasta)).toEqual([])
      expect(await ad.pastasCache(pasta)).toMatchObject([
        { caminho: join(pasta, local, 'cache'), externa: false }
      ])
      expect(ad.dataPaths(pasta)).toEqual([
        join('portable', 'Roaming', 'Coroq'),
        join(local, 'data'),
        join(local, 'mods'),
        join('portable', 'Screenshots')
      ])
    })
  })
})

import { saidaDaPreparacao } from './victorybogdy'

describe('VIctory Bogdy', () => {
  const ad = adaptadorDe('victorybogdy')
  const pasta = join('C:\\apps', 'victorybogdy', 'v2.6.0')
  const PWSH = 'C:\\Program Files\\PowerShell\\7\\pwsh.exe'

  it('cada versão vai para uma pasta nova; PowerShell 7 e Visual C++ são requisitos', () => {
    expect(ad.planejarAtualizacao(inst('v2.5.0'), nova('v2.6.0')).modo).toBe('pasta-nova')
    expect(ad.subpastaZip).toBeUndefined()
    expect(ad.preservar).toEqual(['game-folder.txt'])
    expect(ad.requisitosSistema).toEqual(['pwsh', 'vcredist'])
    expect(ad.modos).toBeUndefined()
    expect(ad.consoles).toEqual(['series-x', 'series-s'])
    expect(ad.precisaPastaJogo('launcher')).toBe(true)
  })

  it('joga com pwsh -File scripts\\PLAY_AMD.ps1 -GameDirectory, sem launcher', () => {
    const c = ad.launch(pasta, {
      console: 'series-s',
      modo: 'launcher',
      pastaJogo: 'D:\\Jogos\\Game',
      pwsh: PWSH
    })
    expect(c.arquivo).toBe(PWSH)
    expect(c.args).toEqual([
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      join(pasta, 'scripts', 'PLAY_AMD.ps1'),
      '-GameDirectory',
      'D:\\Jogos\\Game',
      '-Console',
      'series-s'
    ])
    expect(c.cwd).toBe(pasta)
    expect(c.codigoDoJogo).toBe(true)
    expect(() =>
      ad.launch(pasta, { console: 'series-x', modo: 'launcher', pastaJogo: null })
    ).toThrow(/pasta do jogo/)
  })

  it('prepara os shaders pelo PREPARE_AMD.ps1, sem partida antes e sem abrir janela', () => {
    const p = ad.preparo!
    expect(p).toMatchObject({
      exe: 'victory-amd.exe',
      precisaPartida: false,
      abreJanela: false,
      precisaPastaJogo: true
    })
    const c = p.comando!(pasta, {
      console: 'series-x',
      pastaJogo: 'D:\\Jogos\\Game',
      threads: 'padrao',
      nucleos: 8,
      pwsh: PWSH
    })
    expect(c.arquivo).toBe(PWSH)
    expect(c.args.slice(-3)).toEqual([
      join(pasta, 'scripts', 'PREPARE_AMD.ps1'),
      '-GameDirectory',
      'D:\\Jogos\\Game'
    ])
    expect(c.injetar).toBeUndefined()
  })

  it('configure grava o game-folder.txt: uma linha, sem BOM e sem quebra no fim', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-vb-'))
    try {
      const ctx = (pastaJogo: string | null) =>
        ({ pastaJogo }) as Parameters<typeof ad.configure>[0]
      await ad.configure(ctx(null), dir)
      expect(existsSync(join(dir, 'game-folder.txt'))).toBe(false)
      await ad.configure(ctx('D:\\Jogos (x)\\Game & Co'), dir)
      const bytes = await readFile(join(dir, 'game-folder.txt'))
      expect(bytes.toString('utf8')).toBe('D:\\Jogos (x)\\Game & Co')
      expect(bytes[0]).not.toBe(0xef)
    } finally {
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('saves, cache e logs ficam em %LOCALAPPDATA%\\VIctoryBogdy, fora da instalação', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-vb-'))
    const antes = process.env['LOCALAPPDATA']
    process.env['LOCALAPPDATA'] = dir
    try {
      const raiz = join(dir, 'VIctoryBogdy')
      expect(ad.pastasLogs(pasta)).toEqual([join(raiz, 'amd-preload-v1', 'logs')])
      expect(await ad.savesExternos!(pasta)).toEqual([
        { caminho: join(raiz, 'data'), nome: 'victorybogdy-data', doLauncher: false }
      ])
      expect(await ad.pastaDados!(pasta)).toBe(join(raiz, 'data'))
      expect(await ad.pastasCache(pasta)).toEqual([
        {
          caminho: join(raiz, 'bogdy-cache'),
          rotulo: 'Shaders e pipelines (bogdy-cache)',
          externa: true,
          compartilhada: true
        }
      ])

      // Pasta de cache que o launcher deles anotou: só vale se se chamar bogdy-cache e a de cima existir.
      await mkdir(join(dir, 'D'), { recursive: true })
      const nota = join(raiz, 'launcher-cache-dir.txt')
      await mkdir(raiz, { recursive: true })
      await writeFile(nota, `${join(dir, 'D', 'bogdy-cache')}\r\n`)
      expect((await ad.pastasCache(pasta))[0]!.caminho).toBe(join(dir, 'D', 'bogdy-cache'))
      await writeFile(nota, `${join(dir, 'D', 'outro')}\n`)
      expect((await ad.pastasCache(pasta))[0]!.caminho).toBe(join(raiz, 'bogdy-cache'))
      await writeFile(nota, `${join(dir, 'Z', 'bogdy-cache')}\n`)
      expect((await ad.pastasCache(pasta))[0]!.caminho).toBe(join(raiz, 'bogdy-cache'))
    } finally {
      process.env['LOCALAPPDATA'] = antes
      await rm(dir, { recursive: true, force: true })
    }
  })

  it('acha o stdout.log da preparação mais novo desde o início', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-vb-'))
    const antes = process.env['LOCALAPPDATA']
    process.env['LOCALAPPDATA'] = dir
    try {
      const logs = join(dir, 'VIctoryBogdy', 'amd-preload-v1', 'logs')
      const desde = new Date()
      expect(await saidaDaPreparacao(desde)).toBeNull() // pasta ainda não existe
      await mkdir(logs, { recursive: true })
      const velho = join(logs, '20261219-100000-prepare.log.stdout.log')
      await writeFile(velho, 'x')
      const { utimes } = await import('node:fs/promises')
      const ontem = new Date(desde.getTime() - 3_600_000)
      await utimes(velho, ontem, ontem)
      await writeFile(join(logs, '20261219-173153-runtime.log.stdout.log'), 'partida')
      expect(await saidaDaPreparacao(desde)).toBeNull()
      const novo = join(logs, '20261219-173153-prepare.log.stdout.log')
      await writeFile(novo, 'PROGRESS 1/2')
      expect(await saidaDaPreparacao(desde)).toBe(novo)
    } finally {
      process.env['LOCALAPPDATA'] = antes
      await rm(dir, { recursive: true, force: true })
    }
  })
})

import {
  exeSuspect,
  lerProgressoSuspect,
  pastaCacheVictorySuspect,
  pastaVictorySuspect
} from './victorysuspect'

describe('VIctory Suspect', () => {
  const ad = adaptadorDe('victorysuspect')
  const pasta = join('C:\\apps', 'victorysuspect', 'v2.3.0')
  const JOGO = 'D:\\Jogos\\Game'

  /** LOCALAPPDATA num temporário: nada do usuário é lido. */
  async function isolado(fn: (raiz: string, dir: string) => Promise<void>): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-vs-'))
    vi.stubEnv('LOCALAPPDATA', dir)
    try {
      await fn(join(dir, 'Suspect'), dir)
    } finally {
      vi.unstubAllEnvs()
      await rm(dir, { recursive: true, force: true })
    }
  }

  it('cada versão vai para uma pasta nova; só o Visual C++ é requisito', () => {
    expect(ad.planejarAtualizacao(inst('v2.2.1'), nova('v2.3.0')).modo).toBe('pasta-nova')
    expect(ad.subpastaZip).toBeUndefined()
    expect(ad.requisitosSistema).toEqual(['vcredist'])
    expect(ad.modos).toBeUndefined()
    expect(ad.precisaPastaJogo('launcher')).toBe(true)
  })

  it('abre o motor direto, com as pastas do launcher deles', async () => {
    await isolado(async (raiz) => {
      const c = ad.launch(pasta, { console: 'series-s', modo: 'launcher', pastaJogo: JOGO })
      expect(c.arquivo).toBe(join(pasta, 'suspect-classic.exe'))
      expect(c.args).toEqual([
        'run',
        join(JOGO, 'game_scarlett_master.exe'),
        '--execute',
        '--console',
        'series-s',
        '--config',
        join(raiz, 'data', 'suspect.toml'),
        '--progress-file',
        join(raiz, 'logs', 'first-build.json'),
        '--'
      ])
      expect(c.env).toEqual({
        SUSPECT_DATA_DIR: join(raiz, 'data'),
        SUSPECT_CACHE_DIR: join(raiz, 'suspect-cache-2'),
        SUSPECT_SCREENSHOTS: join(raiz, 'screenshots'),
        SUSPECT_BUG_REPORTS: join(raiz, 'reports')
      })
      expect(c.codigoDoJogo).toBe(true)
      expect(() =>
        ad.launch(pasta, { console: 'series-x', modo: 'launcher', pastaJogo: null })
      ).toThrow(/pasta do jogo/)
    })
  })

  it('prepara com o comando da partida, sem mods e sem a pergunta do shader heap', async () => {
    await isolado(async () => {
      const op = { console: 'series-x', pastaJogo: JOGO, nucleos: 8 } as const
      const jogo = ad.launch(pasta, { ...op, modo: 'launcher' })
      const c = ad.preparo!.comando!(pasta, { ...op, threads: 'padrao' })
      expect(c.args).toEqual(jogo.args)
      expect(c.env).toEqual({
        ...jogo.env,
        SUSPECT_PRELOAD: '1',
        SUSPECT_NO_MODS: '1',
        SUSPECT_SKIP_NV_PROFILE_PROMPT: '1'
      })
      expect(
        ad.preparo!.comando!(pasta, { ...op, threads: 'maximo' }).env?.['SUSPECT_PRELOAD_THREADS']
      ).toBe('max')
    })
  })

  it('abre o motor com o nome que a versão instalada tem', async () => {
    await isolado(async (_raiz, dir) => {
      const op = { console: 'series-x', modo: 'launcher', pastaJogo: JOGO } as const
      const [v2, v3] = [join(dir, 'v2.4.0'), join(dir, 'v3.1.0')]
      for (const [p, exe] of [
        [v2, 'victory-suspect.exe'],
        [v3, 'suspect-classic.exe']
      ] as const) {
        await mkdir(p, { recursive: true })
        await writeFile(join(p, exe), '')
        expect(exeSuspect(p)).toBe(exe)
        expect(ad.launch(p, op).arquivo).toBe(join(p, exe))
        expect(caminhoExe(ad.ferramenta!.exe, p)).toBe(join(p, exe))
        expect(caminhoExe(ad.preparo!.exe, p)).toBe(join(p, exe))
      }
    })
  })

  it('usa a pasta de dados que o launcher deles usaria, sem mexer em nenhuma', async () => {
    await isolado(async (nova, dir) => {
      const antiga = join(dir, 'VIctorySuspect')
      expect(pastaVictorySuspect()).toBe(nova)
      // Só a antiga (quem jogava na 2.x): continua nela, com os saves que já existem.
      await mkdir(join(antiga, 'data'), { recursive: true })
      expect(pastaVictorySuspect()).toBe(antiga)
      // A nova, vazia ou com dados de outra origem, não esconde os saves da antiga.
      await mkdir(join(nova, 'data'), { recursive: true })
      expect(pastaVictorySuspect()).toBe(antiga)
      // Assumida por um launcher 3.x.
      await mkdir(join(nova, 'launcher'), { recursive: true })
      await writeFile(join(nova, 'launcher', 'home.lock'), '')
      expect(pastaVictorySuspect()).toBe(nova)
      // Antiga sem dados.
      await rm(join(nova, 'launcher'), { recursive: true })
      await rm(join(antiga, 'data'), { recursive: true })
      expect(pastaVictorySuspect()).toBe(nova)
      // Pasta escolhida no launcher deles; caminho relativo não vale.
      await writeFile(join(nova, 'home.txt'), `\uFEFF${join(dir, 'Outra')}\r\n`)
      expect(pastaVictorySuspect()).toBe(join(dir, 'Outra'))
      await writeFile(join(nova, 'home.txt'), 'Outra')
      expect(pastaVictorySuspect()).toBe(nova)
    })
  })

  it('saves, cache e logs ficam em %LOCALAPPDATA%\\Suspect', async () => {
    await isolado(async (raiz) => {
      expect(ad.pastasLogs(pasta)).toEqual([join(raiz, 'logs')])
      expect(await ad.pastaDados!(pasta)).toBe(join(raiz, 'data'))
      expect(await ad.savesExternos!(pasta)).toEqual([
        { caminho: join(raiz, 'data'), nome: 'victorysuspect-data', doLauncher: false }
      ])
      expect(await ad.pastasCache(pasta)).toMatchObject([
        { caminho: join(raiz, 'suspect-cache-2'), externa: true, compartilhada: true }
      ])
    })
  })

  it('mods ao lado do exe; os da pasta do launcher deles também carregam', async () => {
    await isolado(async (raiz, dir) => {
      expect(ad.mods?.pasta(pasta)).toBe(join(pasta, 'mods'))
      expect(ad.mods?.extras?.()).toEqual([join(raiz, 'mods'), join(dir, 'VIctorySuspect', 'mods')])
      expect(ad.mods?.variavelSemMods).toBe('SUSPECT_NO_MODS')
      expect(ad.mods?.desligados).toBeUndefined()
    })
  })

  it('cache escolhido no launcher deles: vale a pasta ao lado do suspect-cache', async () => {
    await isolado(async (raiz, dir) => {
      const padrao = join(raiz, 'suspect-cache-2')
      const nota = join(raiz, 'cache-folder.txt')
      await mkdir(join(dir, 'D'), { recursive: true })
      await mkdir(raiz, { recursive: true })
      await writeFile(nota, `${join(dir, 'D', 'suspect-cache')}\r\n`)
      expect(pastaCacheVictorySuspect()).toBe(join(dir, 'D', 'suspect-cache-2'))
      for (const ruim of [
        join(dir, 'D', 'outro'),
        join(dir, 'Z', 'suspect-cache'),
        'suspect-cache',
        ''
      ]) {
        await writeFile(nota, ruim)
        expect(pastaCacheVictorySuspect()).toBe(padrao)
      }
    })
  })

  it('lê o andamento do JSON do motor', () => {
    const ler = (o: object) => lerProgressoSuspect(JSON.stringify(o))
    expect(ler({ phase: 'prewarm', done: 3, total: 9, step: 1, steps: 2 })).toEqual({
      etapa: 'Preparando shaders (1 de 2)',
      feitos: 3,
      total: 9
    })
    expect(ler({ phase: 'loading_cache', done: 4, total: 9 })).toEqual({
      etapa: 'Lendo o cache',
      feitos: 4,
      total: 9
    })
    expect(ler({ phase: 'preload_done', done: 9, total: 9 })).toEqual({ etapa: 'Gravando o cache' })
    expect(ler({ phase: 'starting', done: 0, total: 0 })).toBeNull()
    expect(lerProgressoSuspect('{"phase":"pre')).toBeNull()
    expect(lerProgressoSuspect('null')).toBeNull()
  })
})

import { lerJogoPinga } from './pinga'

describe('PINGA', () => {
  const ad = adaptadorDe('pinga')

  /** LOCALAPPDATA e ProgramData num temporário: nada do usuário é lido. */
  async function isolado(fn: (dir: string) => Promise<void>): Promise<void> {
    const dir = await mkdtemp(join(tmpdir(), 'lvi-pinga-'))
    vi.stubEnv('LOCALAPPDATA', join(dir, 'local'))
    vi.stubEnv('ProgramData', join(dir, 'programdata'))
    try {
      await fn(dir)
    } finally {
      vi.unstubAllEnvs()
      await rm(dir, { recursive: true, force: true })
    }
  }
  const ctx = (pastaJogo: string | null, avisos: string[] = []) =>
    ({ pastaJogo, avisar: (t: string) => avisos.push(t) }) as unknown as Parameters<
      typeof ad.configure
    >[0]

  it('abre pelo PINGA.exe, sem gerenciador de mods', () => {
    const c = ad.launch('X', { console: 'series-s', modo: 'launcher', pastaJogo: null })
    expect(c).toMatchObject({ arquivo: join('X', 'PINGA.exe'), args: [], codigoDoJogo: false })
    expect(ad.mods).toBeUndefined()
  })

  it('saves em %LOCALAPPDATA%\\PINGA; logs e caches na instalação', async () => {
    await isolado(async (dir) => {
      const dados = join(dir, 'local', 'PINGA', 'data')
      expect(await ad.pastaDados!('X')).toBe(dados)
      expect(await ad.savesExternos!('X')).toEqual([
        { caminho: dados, nome: 'pinga-data', doLauncher: false }
      ])
      expect(ad.pastasLogs('X')).toEqual([join('X', 'PINGA', 'logs')])
      expect((await ad.pastasCache('X')).map((c) => c.caminho)).toEqual([
        join('X', 'PINGA', 'cache-radv'),
        join('X', 'PINGA', 'cache')
      ])
    })
  })

  it('grava a pasta do jogo no pinga.ini sem BOM e sem mexer no resto', async () => {
    await isolado(async (dir) => {
      const ini = join(dir, 'PINGA', 'pinga.ini')
      await ad.configure(ctx(null), dir)
      await expect(readFile(ini)).rejects.toThrow()
      await ad.configure(ctx('D:\\Jogos\\Meu = Jogo'), dir)
      expect(await readFile(ini, 'utf8')).toBe('game = D:\\Jogos\\Meu = Jogo\r\n')
      await writeFile(ini, 'game = C:\\a\r\ndriver = on\r\ndriver_tried = yes\r\n')
      await ad.configure(ctx('D:\\b'), dir)
      expect(await readFile(ini, 'utf8')).toBe(
        'game = D:\\b\r\ndriver = on\r\ndriver_tried = yes\r\n'
      )
    })
  })

  it('versão nova: leva a pasta do jogo, e o driver próprio é testado de novo', async () => {
    await isolado(async (dir) => {
      const [anterior, pasta] = [join(dir, 'v1'), join(dir, 'v2')]
      await mkdir(join(anterior, 'PINGA'), { recursive: true })
      await writeFile(
        join(anterior, 'PINGA', 'pinga.ini'),
        'game = D:\\Jogo\r\ndriver = on\r\ndriver_tried = yes\r\n'
      )
      await ad.update(ctx(null), { pasta, modo: 'pasta-nova', anterior })
      expect(await readFile(join(pasta, 'PINGA', 'pinga.ini'), 'utf8')).toBe('game = D:\\Jogo\r\n')
      expect(lerJogoPinga('game = \r\ndriver = off\r\n')).toBeNull()
      expect(lerJogoPinga('')).toBeNull()
    })
  })

  it('desinstalar avisa do Resizable BAR só se o PINGA já mexeu nele', async () => {
    await isolado(async (dir) => {
      const avisos: string[] = []
      await ad.uninstall(ctx(null, avisos), [])
      expect(avisos).toEqual([])
      const registros = join(dir, 'programdata', 'PINGA', 'registry-backup')
      await mkdir(registros, { recursive: true })
      await writeFile(join(registros, 'card-before-1.txt'), 'x')
      await ad.uninstall(ctx(null, avisos), [])
      expect(avisos).toHaveLength(1)
      expect(avisos[0]).toContain('Resizable BAR')
    })
  })
})
