import { createHash } from 'node:crypto'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projeto } from '@shared/catalog'
import type { ResumoProjeto } from '@shared/releases'
import { adaptadorDe } from '../adaptadores'
import { carregarCatalogo } from '../catalog'
import {
  criarZip,
  servidorArquivo,
  type EntradaZip,
  type ServidorTeste
} from '../download/fixtures'
import { GerenciadorDownloads } from '../download/gerenciador'
import { ArmazemEstado } from './estado'
import { Instalador } from './instalador'
import { existe } from './pastas'
import type { Executor } from './processos'

const projeto = (id: string): Projeto => carregarCatalogo().projetos.find((p) => p.id === id)!

let raiz: string
let servidores: ServidorTeste[] = []
beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'lvi-inst-'))
})
afterEach(async () => {
  await Promise.all(servidores.map((s) => s.fechar()))
  servidores = []
  await rm(raiz, { recursive: true, force: true })
})

/** Releases falsas: tag → zip. As URLs parecem do GitHub e o fetch é desviado ao servidor local. */
interface Publicacao {
  tag: string
  zip: EntradaZip[]
  /** Zip de atualização (UPDATE.zip). */
  update?: EntradaZip[]
}

async function montar(p: Projeto, publicacoes: Publicacao[]) {
  const rotas = new Map<string, string>()
  const assets = new Map<string, { nome: string; tamanho: number; url: string; sha256: string }>()
  const publicar = async (tag: string, nome: string, entradas: EntradaZip[]) => {
    const zip = criarZip(entradas)
    const s = await servidorArquivo(zip)
    servidores.push(s)
    const url = `https://github.com/${p.repo}/releases/download/${tag}/${nome}`
    rotas.set(url, s.url)
    const a = {
      nome,
      tamanho: zip.length,
      url,
      sha256: createHash('sha256').update(zip).digest('hex')
    }
    assets.set(`${tag}/${nome}`, a)
    return a
  }
  const porTag = new Map<string, ResumoProjeto['variantes'][number]>()
  for (const pub of publicacoes) {
    const asset = await publicar(pub.tag, `${p.id}-${pub.tag}-FULL.zip`, pub.zip)
    const upd = pub.update && (await publicar(pub.tag, `${p.id}-${pub.tag}-UPDATE.zip`, pub.update))
    porTag.set(pub.tag, {
      varianteId: p.variantes[0]!.id,
      nome: p.variantes[0]!.nome,
      versao: {
        tag: pub.tag,
        nome: pub.tag,
        preRelease: false,
        publicadoEm: '',
        notas: '',
        url: ''
      },
      asset: { ...asset, fonteHash: 'api' },
      ...(upd && { assetAtualizacao: { ...upd, fonteHash: 'api' as const } })
    })
  }
  let atual = publicacoes[0]!.tag
  const resumir = vi.fn(async (_p: Projeto, tag?: string): Promise<ResumoProjeto> => ({
    projetoId: p.id,
    origem: 'rede',
    buscadoEm: '',
    incluirPreRelease: false,
    variantes: [porTag.get(tag ?? atual)!]
  }))

  const downloads = new GerenciadorDownloads({
    fetch: (url, init) => fetch(rotas.get(String(url)) ?? String(url), init),
    esperar: () => Promise.resolve(),
    espacoLivre: () => Promise.resolve(null)
  })
  const executados: { arquivo: string; args: string[] }[] = []
  const executar: Executor = async (arquivo, args) => {
    executados.push({ arquivo, args })
    return { codigo: 0, log: 'log', final: '' }
  }
  const instalador = new Instalador({
    pastaLocal: raiz,
    estado: new ArmazemEstado(join(raiz, 'state.json')),
    downloads,
    adaptador: (x) => adaptadorDe(x.adaptador),
    resumir,
    pastaJogo: async () => 'D:\\Jogo',
    executar,
    processosNaPasta: async () => [],
    agora: (() => {
      let n = 0
      return () => new Date(2026, 11, 9, 12, n++, 0)
    })()
  })
  const esperar = async () => {
    const fim = await downloads.aguardar(p.id)
    if (fim.fase !== 'concluido') throw new Error(`${fim.fase}: ${fim.erro}`)
    return fim
  }
  return {
    instalador,
    executados,
    esperar,
    publicarNova: (tag: string) => (atual = tag)
  }
}

const ler = (...p: string[]) => readFile(join(...p), 'utf8')

describe('Instalador', () => {
  it('Clancy: instala, atualiza por cima mantendo data\\, desinstala com backup e restaura', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [
      {
        tag: 'v1.0.0',
        zip: [
          { nome: 'Clancy Launcher.exe', dados: 'v1' },
          { nome: 'VERSION', dados: '1.0.0' }
        ]
      },
      {
        tag: 'v1.1.0',
        zip: [
          { nome: 'Clancy Launcher.exe', dados: 'v2' },
          { nome: 'VERSION', dados: '1.1.0' }
        ]
      }
    ])

    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    const pasta = join(raiz, 'apps', 'clancy', 'v1.0.0')
    expect(await ler(pasta, 'Clancy Launcher.exe')).toBe('v1')
    await mkdir(join(pasta, 'data'), { recursive: true })
    await writeFile(join(pasta, 'data', 'save.dat'), 'meu save')

    await expect(m.instalador.atualizar(p)).rejects.toThrow(/versão mais nova/)
    m.publicarNova('v1.1.0')
    await m.instalador.atualizar(p)
    const fim = await m.esperar()
    expect(fim.operacao).toBe('atualizar')
    expect(fim.pasta).toBe(pasta)
    expect(await ler(pasta, 'Clancy Launcher.exe')).toBe('v2')
    expect(await ler(pasta, 'data', 'save.dat')).toBe('meu save')
    expect((await m.instalador.listar([p]))[0]).toMatchObject({ tag: 'v1.1.0', pasta })

    // Auto-update do próprio launcher: a versão no disco aparece.
    await writeFile(join(pasta, 'VERSION'), '1.2.0')
    expect((await m.instalador.listar([p]))[0]?.versaoNoDisco).toBe('v1.2.0')

    const r = await m.instalador.desinstalar(p, { apagarSaves: false })
    expect(await existe(pasta)).toBe(false)
    expect(r.backup).toBeDefined()
    expect(await ler(r.backup!, 'v1.0.0', 'data', 'save.dat')).toBe('meu save')
    expect(await m.instalador.listar([p])).toEqual([])

    // Reinstalar traz os saves de volta.
    await m.instalador.instalar(p, 'padrao')
    const re = await m.esperar()
    expect(await ler(re.pasta!, 'data', 'save.dat')).toBe('meu save')
    expect(re.avisos?.some((a) => /restaurados/.test(a))).toBe(true)

    await m.instalador.desinstalar(p, { apagarSaves: true })
    expect(await existe(join(raiz, 'backups', 'clancy'))).toBe(false)
  })

  it('DropItLikeItsHot: pasta nova por versão, copia os saves e guarda só a anterior', async () => {
    const p = projeto('dilih')
    const zip = (v: string): EntradaZip[] => [
      { nome: `larp-dilih-${v}/` },
      { nome: `larp-dilih-${v}/larp-launcher.exe`, dados: v }
    ]
    const m = await montar(p, [
      { tag: 'v1', zip: zip('1') },
      { tag: 'v2', zip: zip('2') },
      { tag: 'v3', zip: zip('3') }
    ])
    const apps = join(raiz, 'apps', 'dilih')

    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    expect(await ler(apps, 'v1', 'larp-launcher.exe')).toBe('1')
    expect(await ler(apps, 'v1', 'game-dir.txt')).toBe('\uFEFFD:\\Jogo\r\n')
    await mkdir(join(apps, 'v1', 'data'))
    await writeFile(join(apps, 'v1', 'data', 'save.dat'), 'save')

    m.publicarNova('v2')
    await m.instalador.atualizar(p)
    await m.esperar()
    expect(await ler(apps, 'v2', 'data', 'save.dat')).toBe('save')
    expect(await existe(join(apps, 'v1'))).toBe(true)
    expect((await m.instalador.listar([p]))[0]?.anterior).toEqual({
      tag: 'v1',
      pasta: join(apps, 'v1')
    })

    m.publicarNova('v3')
    await m.instalador.atualizar(p)
    await m.esperar()
    expect(await existe(join(apps, 'v1'))).toBe(false)
    expect(await existe(join(apps, 'v2'))).toBe(true)
    expect(await ler(apps, 'v3', 'data', 'save.dat')).toBe('save')

    await m.instalador.desinstalar(p, { apagarSaves: false })
    expect(await existe(join(apps, 'v2'))).toBe(false)
    expect(await existe(join(apps, 'v3'))).toBe(false)
  })

  it('LarpCity: UPDATE.zip por cima na mesma série, preservando options.ini', async () => {
    const p = projeto('larpcity')
    const m = await montar(p, [
      {
        tag: 'v1.3.0',
        zip: [
          { nome: 'Larp/bin/larp.exe', dados: '1.3.0' },
          { nome: 'Larp/bin/D3D12/D3D12Core.dll', dados: 'sdk' },
          { nome: 'Larp/options.ini', dados: 'frame_rate = 60' }
        ]
      },
      {
        tag: 'v1.3.1',
        zip: [{ nome: 'Larp/bin/larp.exe', dados: 'full' }],
        update: [
          { nome: 'INSTALL-UPDATE.txt', dados: 'leia' },
          { nome: 'Larp/bin/larp.exe', dados: '1.3.1' }
        ]
      }
    ])
    await m.instalador.instalar(p, 'nvidia')
    const pasta = (await m.esperar()).pasta!
    expect(pasta).toBe(join(raiz, 'apps', 'larpcity', 'v1.3.0-nvidia'))
    await writeFile(join(pasta, 'options.ini'), 'frame_rate = 40')

    m.publicarNova('v1.3.1')
    await m.instalador.atualizar(p)
    const fim = await m.esperar()
    expect(fim.arquivo).toMatch(/UPDATE/)
    expect(await ler(pasta, 'bin', 'larp.exe')).toBe('1.3.1')
    expect(await ler(pasta, 'bin', 'D3D12', 'D3D12Core.dll')).toBe('sdk')
    expect(await ler(pasta, 'options.ini')).toBe('frame_rate = 40')
    expect(await existe(join(pasta, 'INSTALL-UPDATE.txt'))).toBe(false)
  })

  it('Delusion roda o LarpGpuFixer e grava a pasta do jogo no options.ini', async () => {
    const p = projeto('delusion')
    const m = await montar(p, [
      {
        tag: 'v1.7.2',
        zip: [
          { nome: 'LarpGpuFixer.exe', dados: 'MZ' },
          { nome: 'options.ini', dados: '; pasta\r\ngame_dir = \r\nframe_rate = 60\r\n' }
        ]
      }
    ])
    await m.instalador.instalar(p, 'padrao')
    const pasta = (await m.esperar()).pasta!
    expect(m.executados).toEqual([
      { arquivo: join(pasta, 'LarpGpuFixer.exe'), args: [pasta, '--no-pause'] }
    ])
    expect(await ler(pasta, 'options.ini')).toBe(
      '\uFEFF; pasta\r\ngame_dir = D:\\Jogo\r\nframe_rate = 60\r\n'
    )
  })

  it('VODKA roda o get-runtimes com os componentes escolhidos, também na atualização', async () => {
    const p = projeto('vodka')
    const m = await montar(p, [
      { tag: 'v0.4.12', zip: [{ nome: 'scripts/get-runtimes.ps1', dados: '#' }] },
      { tag: 'v0.4.13', zip: [{ nome: 'scripts/get-runtimes.ps1', dados: '#' }] }
    ])
    await m.instalador.instalar(p, 'padrao', { componentes: ['DLSS'] })
    const pasta = (await m.esperar()).pasta!
    m.publicarNova('v0.4.13')
    await m.instalador.atualizar(p)
    await m.esperar()
    expect(m.executados).toHaveLength(2)
    for (const e of m.executados) {
      expect(e.args).toEqual(['-Destination', pasta, '-Components', 'D3D12,SDL3,DLSS'])
    }
  })

  it('recusa atualizar ou desinstalar com o jogo aberto', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    const inst = m.instalador as unknown as { op: { processosNaPasta: () => Promise<string[]> } }
    inst.op.processosNaPasta = async () => ['clancy.exe']
    await expect(m.instalador.desinstalar(p, { apagarSaves: false })).rejects.toThrow(
      /aberto \(clancy\.exe\)/
    )
    expect(await m.instalador.listar([p])).toHaveLength(1)
  })

  it('instalação que falha no adaptador não deixa pasta nem registro', async () => {
    const p = projeto('delusion')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'LarpGpuFixer.exe', dados: 'MZ' }] }])
    const inst = m.instalador as unknown as { op: { pastaJogo: () => Promise<string | null> } }
    inst.op.pastaJogo = async () => {
      throw new Error('falhou de propósito')
    }
    await m.instalador.instalar(p, 'padrao')
    await expect(m.esperar()).rejects.toThrow(/falhou de propósito/)
    expect(await existe(join(raiz, 'apps', 'delusion', 'v1-padrao'))).toBe(false)
    expect(await m.instalador.listar([p])).toEqual([])
  })
})
