import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import { catalogoModsSchema, type CatalogoMods } from '@shared/mods'
import type { ReleaseGh } from '@shared/releases'
import { adaptadorDe } from '../adaptadores'
import { carregarCatalogo, carregarCatalogoMods, validarCatalogoMods } from '../catalog'
import { criarZip, servidorArquivo, type ServidorTeste } from '../download/fixtures'
import {
  aplicarArquivos,
  DESLIGADOS,
  escolherRelease,
  GerenciadorMods,
  ErroMods,
  ligarArquivos,
  lerManifesto,
  localComSufixo,
  MANIFESTO,
  removerArquivos,
  sincronizarLigados,
  type LocalMods
} from './mods'

const projeto = (id: string): Projeto => {
  const p = carregarCatalogo().projetos.find((x) => x.id === id)
  if (!p) throw new Error(id)
  return p
}

const sha = (b: Buffer | string): string => createHash('sha256').update(b).digest('hex')

let base: string
let mods: string
const agora = new Date('2026-12-14T12:00:00Z')

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'lvi-mods-'))
  mods = join(base, 'inst', 'mods')
})
afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

/** Monta a pasta `conteudo` de um pacote com os arquivos dados. */
async function pacote(nome: string, arquivos: Record<string, string>): Promise<string> {
  const pasta = join(base, 'pacotes', nome)
  await rm(pasta, { recursive: true, force: true })
  for (const [rel, dados] of Object.entries(arquivos)) {
    await mkdir(join(pasta, ...rel.split('/').slice(0, -1)), { recursive: true })
    await writeFile(join(pasta, ...rel.split('/')), dados)
  }
  return pasta
}

const lerSe = (caminho: string): Promise<string | null> =>
  readFile(caminho, 'utf8').catch(() => null)

// Nomes reais dos assets, coletados em 14/12/2026 nas releases mais novas de cada mod.
const ASSETS_REAIS: Record<string, { sim: string[]; nao: string[] }> = {
  vicehook: {
    sim: ['ViceHook-0.9.1-windows-x64.zip'],
    nao: ['garage-1.1.0.zip', 'ViceHook-0.9.1-windows-x64.zip.sha256']
  },
  kerosene: {
    sim: ['Kerosene-0.12.0-alpha-larp.zip'],
    nao: ['Kerosene-0.12.0-alpha-SHA256SUMS.txt', 'Kerosene-0.12.0-alpha-victory-darner.zip']
  },
  runanywhere: { sim: ['RunAnywhere-1.0.0.zip'], nao: ['RunAnywhere-1.0.0.zip.sha256'] },
  vicemetric: { sim: ['ViceMetric.asi', 'ViceMetric.ini'], nao: [] },
  // Do PortWatch (14/12/2026).
  achievements: { sim: ['SumoNoir-Achievements-3.1.1.zip'], nao: ['Achievements.dll'] },
  vibrant: { sim: ['VIbrant-v0.13.7.zip'], nao: [] },
  vicecrash: { sim: ['ViceCrash-v1.2.0-win64.zip'], nao: ['SHA256SUMS.txt'] },
  hudmeters: {
    sim: ['HudMeters-1.0.3.zip'],
    nao: ['HudMeters-1.0.3.zip.sha256', 'hud-meters-trailer.mp4']
  },
  missionreplay: {
    sim: ['MissionReplay-0.14.0.zip'],
    nao: ['MissionReplay-0.14.0.zip.sha256', 'mission-replay-menu-clip.mp4']
  },
  bodyguards: { sim: ['PersistentBodyguard-v1.0.2.zip'], nao: ['SHA256SUMS.txt'] },
  heavyweight: { sim: ['HeavyWeight-0.27.2.zip'], nao: [] },
  // Do PortWatch (18/12/2026).
  x3gps: { sim: ['x3GPS-v0.2.0.zip'], nao: [] },
  spotifyradio: {
    sim: ['vi_radio.zip'],
    nao: ['vi_radio.asi', 'vi_radio.dll', 'vi_radio.pdb', 'SHA256SUMS.txt']
  },
  localachievements: {
    sim: ['local-achievements-3.1.0.zip', 'local-interactive-4.2.0.zip'],
    nao: ['local_achievements.pak']
  },
  vicenativeels: { sim: ['ViceNativeELS.asi'], nao: [] },
  // Do PortWatch (23/12/2026).
  drivehud: { sim: ['evail-drivehud-v2.1.2.zip'], nao: [] },
  leonidamap: {
    sim: ['Leonida-Map-Tracker-1.38.zip'],
    nao: ['Leonida-Map-Tracker-reshade-test1.zip']
  },
  radiowheel: { sim: ['RadioWheel-v0.12.1.zip'], nao: ['RadioWheel-v0.12.1-with-menyoo-page.zip'] },
  carsleep: { sim: ['CarSleep.asi'], nao: ['CarSleep-v0.1.0.zip', 'SHA256SUMS.txt'] },
  viceunbound: { sim: ['ViceUnbound.asi'], nao: [] },
  dualsenseps5: {
    sim: ['dualsense-ps5.dll', 'dualsense-ps5.ini'],
    nao: ['dualsense-ps5-1.2.5.zip']
  },
  companionpets: {
    sim: ['companion-pets-k9-v1.3.0.zip'],
    nao: ['companion-pets.dll', 'companion-pets.ini']
  },
  contentfilter: { sim: ['Content-Filter-2.0.1.zip'], nao: ['NPC-Clothing-1.3.0-Easy.zip'] },
  rotatingquicksave: {
    sim: ['rotating-quicksave-v0.1.9-win64.zip'],
    nao: ['rotating-quicksave-v0.1.9-source.zip', 'quicksave_ring.dll', 'SHA256SUMS.txt']
  },
  x3vice: { sim: ['x3Vice-v0.5.0.zip'], nao: [] }
}

describe('catalog/mods.json', () => {
  it('é válido, cada projeto existe e o adaptador dele tem a pasta mods', () => {
    const c = carregarCatalogoMods()
    expect(c.mods.map((m) => m.id).sort()).toEqual(Object.keys(ASSETS_REAIS).sort())
    for (const m of c.mods) {
      for (const id of m.projetos) {
        expect(adaptadorDe(projeto(id).adaptador).mods, `${m.id} em ${id}`).toBeDefined()
      }
    }
    // O Kelvaroq não tem pasta mods própria.
    expect(adaptadorDe(projeto('kelvaroq').adaptador).mods).toBeUndefined()
    // VODKA e Clancy entraram em 14/12/2026 (a página Mods); o VODKA lê o mods_off de antes da 1.19.0.
    for (const nome of ['vodka', 'vodka-continued'] as const) {
      expect(adaptadorDe(nome).mods?.desligadosComSufixo?.('C:\\v')).toBe(join('C:\\v', 'mods_off'))
      expect(adaptadorDe(nome).mods?.desligados).toBeUndefined()
    }
    // O tequila-launcher (v0.6.0) continua com a pasta mods_off.
    expect(adaptadorDe('tequila').mods?.desligados?.('C:\\t')).toBe(join('C:\\t', 'mods_off'))
    expect(adaptadorDe('tequila').mods?.desligadosComSufixo).toBeUndefined()
    expect(adaptadorDe(projeto('clancy').adaptador).mods?.variavelSemMods).toBe('CLANCY_NO_MODS')
  })

  it('a regex de cada mod pega os assets certos da release e só eles', () => {
    for (const m of carregarCatalogoMods().mods) {
      const re = new RegExp(m.assets)
      for (const n of ASSETS_REAIS[m.id]!.sim) expect(re.test(n), `${m.id}: ${n}`).toBe(true)
      for (const n of ASSETS_REAIS[m.id]!.nao) expect(re.test(n), `${m.id}: ${n}`).toBe(false)
    }
  })

  it('recusa id repetido, mod desconhecido e incompatibilidade de um lado só', () => {
    const mod = {
      id: 'a',
      nome: 'A',
      descricao: 'x',
      categoria: 'menus',
      repo: 'x/a',
      licenca: 'MIT',
      assets: '^a\\.zip$',
      projetos: ['larpcity'],
      links: { repo: 'https://github.com/x/a', releases: 'https://github.com/x/a/releases' }
    }
    expect(() => validarCatalogoMods({ versao: 1, mods: [mod, mod] })).toThrow(/id repetido/)
    expect(() => validarCatalogoMods({ versao: 1, mods: [{ ...mod, requer: ['nada'] }] })).toThrow(
      /mod desconhecido: nada/
    )
    expect(() =>
      validarCatalogoMods({
        versao: 1,
        mods: [
          { ...mod, incompativel: ['b'] },
          { ...mod, id: 'b' }
        ]
      })
    ).toThrow(/b também precisa listar a/)
    expect(() =>
      validarCatalogoMods({ versao: 1, mods: [{ ...mod, subpasta: '../fora' }] })
    ).toThrow()
    expect(() =>
      validarCatalogoMods({ versao: 1, mods: [{ ...mod, naoTestado: ['clancy'] }] })
    ).toThrow(/clancy não está em "projetos"/)
    expect(() =>
      validarCatalogoMods({ versao: 1, mods: [{ ...mod, categoria: 'outra' }] })
    ).toThrow()
    // A imagem só do repositório do próprio autor.
    expect(() =>
      validarCatalogoMods({ versao: 1, mods: [{ ...mod, imagem: 'https://i.imgur.com/abc.png' }] })
    ).toThrow(/repositório do autor/)
    expect(
      validarCatalogoMods({
        versao: 1,
        mods: [{ ...mod, imagem: 'https://raw.githubusercontent.com/X/a/main/capa.png' }]
      }).mods[0]?.imagem
    ).toBeDefined()
  })
})

describe('aplicarArquivos', () => {
  const vh = { id: 'vicehook', nome: 'ViceHook' }

  it('instala, registra o hash de cada arquivo e mantém a subpasta', async () => {
    const c = await pacote('a', { 'Mod.asi': 'asi', 'Mod/dados.txt': 'd' })
    const r = await aplicarArquivos(mods, vh, c, 'v1', agora)
    expect(r.registro).toEqual({
      tag: 'v1',
      instaladoEm: agora.toISOString(),
      ligado: true,
      arquivos: { 'Mod.asi': sha('asi'), 'Mod/dados.txt': sha('d') }
    })
    expect(await lerSe(join(mods, 'Mod', 'dados.txt'))).toBe('d')
    expect((await lerManifesto(mods)).mods['vicehook']?.tag).toBe('v1')
  })

  it('nunca sobrescreve um arquivo posto à mão nem o de outro mod: recusa antes de gravar', async () => {
    await mkdir(mods, { recursive: true })
    await writeFile(join(mods, 'ViceHook.dll'), 'do usuário')
    const c = await pacote('a', { 'ViceHook.dll': 'novo', 'ViceMenu.asi': 'menu' })
    await expect(aplicarArquivos(mods, vh, c, 'v1', agora)).rejects.toThrow(
      /ViceHook\.dll.*Nada foi alterado/
    )
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBe('do usuário')
    expect(await lerSe(join(mods, 'ViceMenu.asi'))).toBeNull()
    expect(await lerSe(join(mods, MANIFESTO))).toBeNull()

    // Um arquivo desligado à mão com o mesmo nome também conta.
    await rm(join(mods, 'ViceHook.dll'))
    await mkdir(join(mods, DESLIGADOS), { recursive: true })
    await writeFile(join(mods, DESLIGADOS, 'ViceHook.dll'), 'x')
    await expect(aplicarArquivos(mods, vh, c, 'v1', agora)).rejects.toThrow(ErroMods)
    await rm(join(mods, DESLIGADOS), { recursive: true })

    // O mesmo arquivo de outro mod do LauncherVI.
    await aplicarArquivos(mods, { id: 'kerosene', nome: 'Kerosene' }, c, 'k1', agora)
    await expect(aplicarArquivos(mods, vh, c, 'v1', agora)).rejects.toThrow(
      /ViceHook\.dll \(do kerosene\)/
    )
  })

  it('atualiza: troca o .dll, mantém a configuração que o usuário mudou e apaga o que saiu', async () => {
    const v1 = await pacote('v1', {
      'Mod.asi': 'asi 1',
      'Mod.ini': 'padrao 1',
      'Velho.txt': 'velho',
      'Mod/a.txt': 'a1'
    })
    await aplicarArquivos(mods, vh, v1, 'v1', agora)
    await writeFile(join(mods, 'Mod.ini'), 'meu ajuste')
    const v2 = await pacote('v2', { 'Mod.asi': 'asi 2', 'Mod.ini': 'padrao 2', 'Mod/b.txt': 'b2' })
    const r = await aplicarArquivos(mods, vh, v2, 'v2', agora)
    expect(r.mantidos).toEqual(['Mod.ini'])
    expect(await lerSe(join(mods, 'Mod.asi'))).toBe('asi 2')
    expect(await lerSe(join(mods, 'Mod.ini'))).toBe('meu ajuste')
    expect(await lerSe(join(mods, 'Velho.txt'))).toBeNull()
    expect(await lerSe(join(mods, 'Mod', 'a.txt'))).toBeNull()
    expect(await lerSe(join(mods, 'Mod', 'b.txt'))).toBe('b2')
    expect(r.registro.arquivos).toEqual({
      'Mod.asi': sha('asi 2'),
      'Mod.ini': sha('padrao 2'),
      'Mod/b.txt': sha('b2')
    })
  })

  it('o arquivo que saiu do pacote e foi mudado pelo usuário fica', async () => {
    await aplicarArquivos(mods, vh, await pacote('v1', { 'a.asi': '1', 'x.ini': 'x' }), 'v1', agora)
    await writeFile(join(mods, 'x.ini'), 'meu')
    await aplicarArquivos(mods, vh, await pacote('v2', { 'a.asi': '2' }), 'v2', agora)
    expect(await lerSe(join(mods, 'x.ini'))).toBe('meu')
  })
})

describe('ligar, desligar e remover', () => {
  const vh = { id: 'vicehook', nome: 'ViceHook' }

  it('desligar move só os .dll/.asi do topo para a subpasta que o larp não lê', async () => {
    const c = await pacote('a', { 'ViceHook.dll': 'h', 'ViceMenu.asi': 'm', 'Mod/x.dll': 'x' })
    await aplicarArquivos(mods, vh, c, 'v1', agora)
    await ligarArquivos(mods, vh, false)
    expect((await readdir(mods)).sort()).toEqual([DESLIGADOS, MANIFESTO, 'Mod'].sort())
    expect((await readdir(join(mods, DESLIGADOS))).sort()).toEqual(['ViceHook.dll', 'ViceMenu.asi'])
    expect(await lerSe(join(mods, 'Mod', 'x.dll'))).toBe('x')
    expect((await lerManifesto(mods)).mods['vicehook']?.ligado).toBe(false)

    // Atualizar um mod desligado mantém desligado.
    const r = await aplicarArquivos(
      mods,
      vh,
      await pacote('b', { 'ViceHook.dll': 'h2', 'ViceMenu.asi': 'm2', 'Mod/x.dll': 'x' }),
      'v2',
      agora
    )
    expect(r.registro.ligado).toBe(false)
    expect(await lerSe(join(mods, DESLIGADOS, 'ViceHook.dll'))).toBe('h2')
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBeNull()

    await ligarArquivos(mods, vh, true)
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBe('h2')
    expect((await readdir(mods)).includes(DESLIGADOS)).toBe(false)
  })

  it('não liga por cima de um arquivo de mesmo nome posto à mão', async () => {
    await aplicarArquivos(mods, vh, await pacote('a', { 'ViceHook.dll': 'h' }), 'v1', agora)
    await ligarArquivos(mods, vh, false)
    await writeFile(join(mods, 'ViceHook.dll'), 'do usuário')
    await expect(ligarArquivos(mods, vh, true)).rejects.toThrow(/Já existe outro ViceHook\.dll/)
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBe('do usuário')
    expect(await lerSe(join(mods, DESLIGADOS, 'ViceHook.dll'))).toBe('h')
  })

  it('remover apaga só os arquivos do mod; logs e arquivos de outros ficam', async () => {
    await aplicarArquivos(
      mods,
      vh,
      await pacote('a', { 'ViceHook.dll': 'h', 'Kit/a.txt': 'a', 'Vazia/b.txt': 'b' }),
      'v1',
      agora
    )
    await writeFile(join(mods, 'ViceHook.log'), 'log')
    await writeFile(join(mods, 'Kit', 'criado.txt'), 'pelo mod')
    await writeFile(join(mods, 'Outro.asi'), 'à mão')
    await removerArquivos(mods, vh)
    expect((await readdir(mods)).sort()).toEqual(
      ['Kit', MANIFESTO, 'Outro.asi', 'ViceHook.log'].sort()
    )
    expect(await readdir(join(mods, 'Kit'))).toEqual(['criado.txt'])
    expect((await lerManifesto(mods)).mods).toEqual({})
  })
})

describe('mods desligados com .disabled (VODKA e Vodka Continued)', () => {
  const vh = { id: 'vicehook', nome: 'ViceHook' }
  const antiga = (): string => join(base, 'inst', 'mods_off')
  const local = (): LocalMods => localComSufixo(mods, antiga())
  const dois = { 'ViceHook.dll': 'h', 'ViceMenu.asi': 'm' }
  const soMods = async (): Promise<string[]> =>
    (await readdir(mods)).filter((n) => n !== MANIFESTO).sort()

  it('desliga pondo .disabled no nome, liga de volta e remove desligado', async () => {
    const l = local()
    await aplicarArquivos(l, vh, await pacote('a', { ...dois, 'Mod/x.txt': 'x' }), 'v1', agora)
    await ligarArquivos(l, vh, false)
    expect(await soMods()).toEqual(['Mod', 'ViceHook.dll.disabled', 'ViceMenu.asi.disabled'])
    // Atualizar desligado continua desligado.
    await aplicarArquivos(l, vh, await pacote('b', { ...dois, 'ViceHook.dll': 'h2' }), 'v2', agora)
    expect(await lerSe(join(mods, 'ViceHook.dll.disabled'))).toBe('h2')
    await ligarArquivos(l, vh, true)
    expect(await soMods()).toEqual(['ViceHook.dll', 'ViceMenu.asi'])
    await ligarArquivos(l, vh, false)
    await removerArquivos(l, vh)
    expect(await soMods()).toEqual([])
  })

  it('acompanha o que o vodka-launcher ligou ou desligou (.disabled ou .off)', async () => {
    const l = local()
    const dll = join(mods, 'ViceHook.dll')
    await aplicarArquivos(l, vh, await pacote('a', { 'ViceHook.dll': 'h' }), 'v1', agora)
    for (const sufixo of ['.disabled', '.off']) {
      await rename(dll, `${dll}${sufixo}`)
      expect((await sincronizarLigados(l)).mods['vicehook']?.ligado).toBe(false)
      expect((await lerManifesto(mods)).mods['vicehook']?.ligado).toBe(false)
      await rename(`${dll}.disabled`, dll)
      expect((await sincronizarLigados(l)).mods['vicehook']?.ligado).toBe(true)
    }
    // Sumiu: fica como estava (a tela mostra o arquivo faltando).
    await rm(dll)
    expect((await sincronizarLigados(l)).mods['vicehook']?.ligado).toBe(true)
  })

  it('traz do mods_off o que o LauncherVI desligou até a 1.18.1', async () => {
    const l = local()
    await aplicarArquivos(l, vh, await pacote('a', dois), 'v1', agora)
    await mkdir(antiga(), { recursive: true })
    for (const n of Object.keys(dois)) await rename(join(mods, n), join(antiga(), n))
    await writeFile(join(antiga(), 'Outro.asi'), 'do usuario')
    expect((await sincronizarLigados(l)).mods['vicehook']?.ligado).toBe(false)
    expect(await soMods()).toEqual(['ViceHook.dll.disabled', 'ViceMenu.asi.disabled'])
    expect(await readdir(antiga())).toEqual(['Outro.asi'])
    await ligarArquivos(l, vh, true)
    expect(await soMods()).toEqual(['ViceHook.dll', 'ViceMenu.asi'])
  })

  it('só um arquivo do mod desligado: a atualização respeita e remover leva os dois', async () => {
    const l = local()
    await aplicarArquivos(l, vh, await pacote('a', dois), 'v1', agora)
    await rename(join(mods, 'ViceMenu.asi'), join(mods, 'ViceMenu.asi.disabled'))
    expect((await sincronizarLigados(l)).mods['vicehook']?.ligado).toBe(true)
    await aplicarArquivos(l, vh, await pacote('b', { ...dois, 'ViceMenu.asi': 'm2' }), 'v2', agora)
    expect(await soMods()).toEqual(['ViceHook.dll', 'ViceMenu.asi.disabled'])
    expect(await lerSe(join(mods, 'ViceMenu.asi.disabled'))).toBe('m2')
    await removerArquivos(l, vh)
    expect(await soMods()).toEqual([])
  })

  it('não instala por cima de um arquivo desligado posto à mão', async () => {
    await mkdir(mods, { recursive: true })
    await writeFile(join(mods, 'ViceHook.dll.disabled'), 'do usuario')
    await expect(
      aplicarArquivos(local(), vh, await pacote('a', dois), 'v1', agora)
    ).rejects.toThrow(/ViceHook\.dll\.disabled/)
    expect(await soMods()).toEqual(['ViceHook.dll.disabled'])
  })
})

describe('mods_off do Tequila', () => {
  it('desliga e liga pela pasta do launcher, que fica mesmo vazia', async () => {
    const vh = { id: 'vicehook', nome: 'ViceHook' }
    const off = join(base, 'inst', 'mods_off')
    const l: LocalMods = { mods, desligados: off, desligadosProprios: false }
    await aplicarArquivos(l, vh, await pacote('a', { 'ViceHook.dll': 'h' }), 'v1', agora)
    await ligarArquivos(l, vh, false)
    expect(await readdir(off)).toEqual(['ViceHook.dll'])
    await rename(join(off, 'ViceHook.dll'), join(mods, 'ViceHook.dll'))
    expect((await sincronizarLigados(l)).mods['vicehook']?.ligado).toBe(true)
    await ligarArquivos(l, vh, false)
    await removerArquivos(l, vh)
    expect(await readdir(off)).toEqual([])
  })
})

describe('escolherRelease', () => {
  const mod = carregarCatalogoMods().mods.find((m) => m.id === 'runanywhere')!
  const rel = (tag: string, data: string, preRelease: boolean, assets: string[]): ReleaseGh => ({
    tag,
    nome: tag,
    preRelease,
    publicadoEm: data,
    notas: '',
    url: '',
    assets: assets.map((nome) => ({ nome, tamanho: 1, url: '', digest: null }))
  })

  it('a estável mais nova com o pacote; sem estável, a de teste', () => {
    const lista = [
      rel('v2.0.0-rc1', '2026-12-14T00:00:00Z', true, ['RunAnywhere-2.0.0.zip']),
      rel('v1.1.0', '2026-12-13T00:00:00Z', false, ['outro.zip']),
      rel('v1.0.0', '2026-12-12T00:00:00Z', false, ['RunAnywhere-1.0.0.zip'])
    ]
    expect(escolherRelease(mod, lista)?.release.tag).toBe('v1.0.0')
    expect(escolherRelease(mod, [lista[0]!])?.release.tag).toBe('v2.0.0-rc1')
    expect(escolherRelease(mod, [lista[1]!])).toBeNull()
  })
})

describe('GerenciadorMods', () => {
  let servidores: ServidorTeste[] = []
  afterEach(async () => {
    await Promise.all(servidores.map((s) => s.fechar()))
    servidores = []
  })

  /** Release falsa servida por HTTP local; `digest` falso simula um pacote adulterado. */
  async function release(
    tag: string,
    arquivos: { nome: string; dados: Buffer; digestFalso?: boolean; semDigest?: boolean }[]
  ): Promise<ReleaseGh> {
    const assets = []
    for (const a of arquivos) {
      const s = await servidorArquivo(a.dados)
      servidores.push(s)
      assets.push({
        nome: a.nome,
        tamanho: a.dados.length,
        url: s.url,
        digest: a.semDigest ? null : `sha256:${a.digestFalso ? sha('outro') : sha(a.dados)}`
      })
    }
    return {
      tag,
      nome: tag,
      preRelease: false,
      publicadoEm: '2026-12-14T00:00:00Z',
      notas: '',
      url: '',
      assets
    }
  }

  function montar(
    releases: Record<string, ReleaseGh[]>,
    extra: { ocupado?: string; projetoId?: string; tamanho?: number } = {}
  ) {
    const pastaInst = join(base, 'inst')
    const projetoId = extra.projetoId ?? 'larpcity'
    const inst: Instalacao = {
      projetoId,
      varianteId: 'nvidia',
      tag: 'v1.3.0',
      pasta: pastaInst,
      instaladoEm: '2026-12-01T00:00:00Z'
    }
    const catalogo: CatalogoMods = catalogoModsSchema.parse(carregarCatalogoMods())
    return new GerenciadorMods({
      pastaLocal: join(base, 'local'),
      catalogo: () => catalogo,
      adaptador: (p) => adaptadorDe(p.adaptador),
      instalacao: async (id) => (id === projetoId ? inst : null),
      projetos: () => carregarCatalogo().projetos,
      ocupado: () => extra.ocupado ?? null,
      releases: async (repo) => ({ releases: releases[repo] ?? [] }),
      tamanhoDoAsset: async () => extra.tamanho ?? 0,
      semMods: async () => true,
      pastasExtras: () => [join(base, 'larp-local', 'mods')],
      agora: () => agora
    })
  }

  // Zips com a mesma estrutura dos reais (ViceHook 0.9.1, Kerosene 0.12.0-alpha, RunAnywhere 1.0.0).
  const zipViceHook = (versao: string): Buffer =>
    criarZip([
      { nome: 'bin/ViceHook.dll', dados: `hook ${versao}` },
      { nome: 'bin/ViceMenu.asi', dados: `menu ${versao}` },
      { nome: 'SDK/inc/main.h', dados: 'h' },
      { nome: 'install.bat', dados: 'bat' },
      { nome: 'README.md', dados: 'leia' }
    ])
  const zipKerosene = criarZip([
    { nome: 'install.bat', dados: 'bat' },
    { nome: 'bin/xinput1_4.dll', dados: 'loader' },
    { nome: 'sdl3/SDL3.dll', dados: 'sdl' },
    { nome: 'mods/Kerosene.asi', dados: 'k' },
    { nome: 'mods/ViceHook.dll', dados: 'hook do kerosene' },
    { nome: 'mods/Kerosene/peds.txt', dados: 'peds', deflate: true }
  ])
  const zipRunAnywhere = criarZip([
    { nome: 'LICENSE.txt', dados: 'MIT' },
    { nome: 'README.txt', dados: 'leia' },
    { nome: 'RunAnywhere.asi', dados: 'run' },
    { nome: 'RunAnywhere.ini', dados: 'Key=F6' }
  ])

  it('instala só o que vai na pasta mods, confere o SHA-256 e lista o estado', async () => {
    const g = montar({
      '0x000NULL/vicehook': [
        await release('v0.9.1', [
          { nome: 'ViceHook-0.9.1-windows-x64.zip', dados: zipViceHook('1') }
        ])
      ],
      'ACDevkit/Kerosene': [
        await release('v0.12.0-alpha', [
          { nome: 'Kerosene-0.12.0-alpha-larp.zip', dados: zipKerosene }
        ])
      ],
      'SkyJinXX/RunAnywhere': [
        await release('v1.0.0', [{ nome: 'RunAnywhere-1.0.0.zip', dados: zipRunAnywhere }])
      ],
      'ZdradaKali/ViceMetric': [
        await release('v0.2.0', [
          { nome: 'ViceMetric.asi', dados: Buffer.from('metric') },
          { nome: 'ViceMetric.ini', dados: Buffer.from('Enabled=1') }
        ])
      ]
    })
    const lc = projeto('larpcity')

    // Plugin sem o ViceHook: bloqueado.
    let info = await g.info(lc)
    expect(info?.mods.find((m) => m.id === 'runanywhere')?.bloqueio).toMatch(/Precisa do ViceHook/)
    await expect(g.instalar(lc, 'runanywhere')).rejects.toThrow(/Precisa do ViceHook/)

    expect((await g.instalar(lc, 'vicehook')).mensagem).toBe('ViceHook instalado (v0.9.1).')
    expect((await readdir(mods)).sort()).toEqual([MANIFESTO, 'ViceHook.dll', 'ViceMenu.asi'])
    await g.instalar(lc, 'runanywhere')
    await g.instalar(lc, 'vicemetric')
    expect(await lerSe(join(mods, 'RunAnywhere.ini'))).toBe('Key=F6')
    expect(await lerSe(join(mods, 'README.txt'))).toBeNull()
    expect(await lerSe(join(mods, 'ViceMetric.ini'))).toBe('Enabled=1')

    // Kerosene traz o próprio ViceHook.dll: incompatível com o ViceHook instalado.
    info = await g.info(lc)
    expect(info?.mods.find((m) => m.id === 'kerosene')?.bloqueio).toMatch(
      /Não funciona junto com ViceHook/
    )
    await expect(g.instalar(lc, 'kerosene')).rejects.toThrow(/desinstale esse mod antes/)

    // Desligar o ViceHook avisa nos plugins; um .asi posto à mão aparece como manual.
    await g.ligar(lc, 'vicehook', false)
    await writeFile(join(mods, 'Meu.asi'), 'x')
    await mkdir(join(base, 'larp-local', 'mods'), { recursive: true })
    await writeFile(join(base, 'larp-local', 'mods', 'Global.dll'), 'x')
    info = await g.info(lc)
    expect(info?.mods.find((m) => m.id === 'runanywhere')?.aviso).toMatch(
      /ViceHook instalado e ligado/
    )
    expect(info?.manuais).toEqual([
      { nome: 'Meu.asi', pasta: mods, daInstalacao: true },
      { nome: 'Global.dll', pasta: join(base, 'larp-local', 'mods'), daInstalacao: false }
    ])
    expect(info?.semMods).toBe(true)
    expect(await g.temMods(lc)).toBe(true)

    // Remover o ViceHook avisa quem precisa dele; o Kerosene passa a poder.
    expect((await g.remover(lc, 'vicehook')).mensagem).toMatch(
      /RunAnywhere, ViceMetric precisam dele/
    )
    await g.remover(lc, 'runanywhere')
    await g.remover(lc, 'vicemetric')
    await g.instalar(lc, 'kerosene')
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBe('hook do kerosene')
    expect(await lerSe(join(mods, 'Kerosene', 'peds.txt'))).toBe('peds')
    expect(await lerSe(join(base, 'inst', 'bin', 'xinput1_4.dll'))).toBeNull()
    expect(await lerSe(join(mods, 'install.bat'))).toBeNull()
  })

  it('atualiza para a versão nova e não baixa de novo a mesma', async () => {
    const releases: Record<string, ReleaseGh[]> = {
      '0x000NULL/vicehook': [
        await release('v0.9.0', [
          { nome: 'ViceHook-0.9.0-windows-x64.zip', dados: zipViceHook('0') }
        ])
      ]
    }
    const g = montar(releases)
    const lc = projeto('larpcity')
    await g.instalar(lc, 'vicehook')
    expect((await g.instalar(lc, 'vicehook')).mensagem).toMatch(/já está na versão mais nova/)
    releases['0x000NULL/vicehook'] = [
      await release('v0.9.1', [{ nome: 'ViceHook-0.9.1-windows-x64.zip', dados: zipViceHook('1') }])
    ]
    const info = await g.info(lc)
    expect(info?.mods.find((m) => m.id === 'vicehook')?.instalado?.tag).toBe('v0.9.0')
    expect(info?.mods.find((m) => m.id === 'vicehook')?.ultima?.tag).toBe('v0.9.1')
    expect((await g.instalar(lc, 'vicehook')).mensagem).toBe(
      'ViceHook atualizado de v0.9.0 para v0.9.1.'
    )
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBe('hook 1')
  })

  it('lista sem o tamanho (limite da API do GitHub): pergunta ao servidor e instala', async () => {
    const zip = zipViceHook('1')
    const r = await release('v0.9.1', [{ nome: 'ViceHook-0.9.1-windows-x64.zip', dados: zip }])
    r.assets[0]!.tamanho = 0
    const g = montar({ '0x000NULL/vicehook': [r] }, { tamanho: zip.length })
    await g.instalar(projeto('larpcity'), 'vicehook')
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBe('hook 1')
  })

  it('não instala com SHA-256 diferente nem sem SHA-256 publicado', async () => {
    const g = montar({
      '0x000NULL/vicehook': [
        await release('v0.9.1', [
          { nome: 'ViceHook-0.9.1-windows-x64.zip', dados: zipViceHook('1'), digestFalso: true }
        ])
      ],
      'SkyJinXX/RunAnywhere': [
        await release('v1.0.0', [
          { nome: 'RunAnywhere-1.0.0.zip', dados: zipRunAnywhere, semDigest: true }
        ])
      ]
    })
    const lc = projeto('larpcity')
    await expect(g.instalar(lc, 'vicehook')).rejects.toThrow(/SHA-256 .* não bate/)
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBeNull()
    // Sem o ViceHook o RunAnywhere nem chega a baixar; com ele (posto no manifesto), falta o hash.
    await aplicarArquivos(
      mods,
      { id: 'vicehook', nome: 'ViceHook' },
      await pacote('vh', { 'ViceHook.dll': 'h' }),
      'v0',
      agora
    )
    await expect(g.instalar(lc, 'runanywhere')).rejects.toThrow(/não publica o SHA-256/)
    // A pasta temporária não fica para trás.
    expect(await readdir(join(base, 'local', 'tmp', 'mods'))).toEqual([])
  })

  it('não mexe nos mods com o jogo aberto; projeto sem pasta mods não tem info', async () => {
    const g = montar({}, { ocupado: 'Feche o jogo antes de mexer nos mods.' })
    await expect(g.instalar(projeto('larpcity'), 'vicehook')).rejects.toThrow(/Feche o jogo/)
    expect(await g.info(projeto('kelvaroq'))).toBeNull()
    expect(await g.info(projeto('delusion'))).toBeNull() // não instalado
    await expect(g.instalar(projeto('larpcity'), 'nada')).rejects.toThrow(/Mod desconhecido/)
  })

  it('mod instalado que saiu do catálogo aparece entre os postos à mão', async () => {
    const lc = projeto('larpcity')
    const g = montar({})
    const pasta = (await g.info(lc))!.pasta
    const m = { id: 'saiu', nome: 'Saiu' }
    await aplicarArquivos(pasta, m, await pacote('saiu', { 'Saiu.dll': 'x' }), 'v1', agora)
    expect((await g.info(lc))!.manuais).toMatchObject([{ nome: 'Saiu.dll', daInstalacao: true }])
  })

  it('a visão da página Mods: catálogo com categoria e os projetos instalados', async () => {
    const g = montar({
      '0x000NULL/vicehook': [
        await release('v0.9.1', [
          { nome: 'ViceHook-0.9.1-windows-x64.zip', dados: zipViceHook('1') }
        ])
      ]
    })
    const v = await g.visao()
    expect(v.mods.map((m) => m.id).sort()).toEqual(Object.keys(ASSETS_REAIS).sort())
    const k = v.mods.find((m) => m.id === 'kerosene')!
    expect(k.categoria).toBe('menus')
    expect(k.projetos.find((p) => p.id === 'clancy')).toEqual({
      id: 'clancy',
      nome: 'Clancy',
      testado: false
    })
    expect(k.projetos.find((p) => p.id === 'vodka')?.testado).toBe(true)
    expect(v.mods.find((m) => m.id === 'vicehook')?.ultima?.tag).toBe('v0.9.1')
    expect(v.projetos.map((p) => p.id)).toEqual(['larpcity'])
    expect(v.projetos[0]?.info.mods.find((m) => m.id === 'kerosene')?.semTeste).toBe(false)
  })

  it('no VODKA: instala na mods, desliga com .disabled e lista o que o vodka-launcher desligou', async () => {
    const g = montar(
      {
        '0x000NULL/vicehook': [
          await release('v0.9.1', [
            { nome: 'ViceHook-0.9.1-windows-x64.zip', dados: zipViceHook('1') }
          ])
        ]
      },
      { projetoId: 'vodka' }
    )
    const vodka = projeto('vodka')
    const off = join(base, 'inst', 'mods_off')
    await mkdir(off, { recursive: true })
    await writeFile(join(off, 'UberIVHello.asi'), 'u')
    await mkdir(mods, { recursive: true })
    await writeFile(join(mods, 'vimp.asi.disabled'), 'v')
    await g.instalar(vodka, 'vicehook')
    expect(await lerSe(join(mods, 'ViceHook.dll'))).toBe('hook 1')
    await g.ligar(vodka, 'vicehook', false)
    expect((await readdir(off)).sort()).toEqual(['UberIVHello.asi'])
    expect((await readdir(mods)).sort()).toEqual([
      MANIFESTO,
      'ViceHook.dll.disabled',
      'ViceMenu.asi.disabled',
      'vimp.asi.disabled'
    ])
    const info = await g.info(vodka)
    expect(info?.mods.find((m) => m.id === 'vicehook')?.instalado).toMatchObject({
      ligado: false,
      faltando: []
    })
    expect(info?.manuais).toHaveLength(2)
    expect(info?.manuais).toContainEqual({
      nome: 'vimp.asi',
      pasta: mods,
      daInstalacao: true,
      desligado: true
    })
    expect(info?.mods.find((m) => m.id === 'runanywhere')?.semTeste).toBe(true)
    expect(info?.manuais).toContainEqual({
      nome: 'UberIVHello.asi',
      pasta: off,
      daInstalacao: true,
      desligado: true
    })
  })
})
