import { createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdir, mkdtemp, readdir, readFile, rm, utimes, writeFile } from 'node:fs/promises'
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
import { INDICE_D3D, ObservacoesPlaca } from './cacheGpu'
import { Instalador, type OpcoesInstalador } from './instalador'
import { existe } from './pastas'
import type { Executor } from './processos'
import { arquivoSave, gravarSave } from '../saves/fixtures'
import { listarSaves } from '../saves/lerSaves'

/**
 * O LarpCity e o Neo saíram do GitHub (DMCA) e hoje são `fonte` no catálogo. Os testes do GitHub com
 * espelho usam os dois como eram antes.
 */
const projeto = (id: string): Projeto => {
  const p = carregarCatalogo().projetos.find((x) => x.id === id)!
  if (id !== 'larpcity' && id !== 'larpcity-neo') return p
  return {
    ...p,
    fonte: undefined,
    hashes: undefined,
    espelho: { tipo: 'gitea', url: 'https://git.larpcity.xyz', repo: p.repo },
    checksum: { arquivo: '^(?:SHA256SUMS|sha256(?:-amd)?)\\.txt$' }
  }
}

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
  /** Índice da variante no catálogo (padrão: a primeira). */
  variante?: number
  /** Pacote que não é zip (ex.: MiniXS.exe), publicado no lugar do zip. */
  solto?: { nome: string; dados: string }
}

async function montar(
  p: Projeto,
  publicacoes: Publicacao[],
  pastaInstalacao?: string,
  ajustar: (r: ResumoProjeto) => ResumoProjeto = (r) => r,
  cachesGpu?: Pick<NonNullable<OpcoesInstalador['cachesGpu']>, 'd3d' | 'placa' | 'observacoes'>
) {
  const rotas = new Map<string, string>()
  const assets = new Map<string, { nome: string; tamanho: number; url: string; sha256: string }>()
  const publicar = async (tag: string, nome: string, entradas: EntradaZip[] | Buffer) => {
    const zip = Buffer.isBuffer(entradas) ? entradas : criarZip(entradas)
    const s = await servidorArquivo(zip)
    servidores.push(s)
    const url = `${p.fonte?.url ?? 'https://github.com'}/${p.repo}/releases/download/${tag}/${nome}`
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
  const porTag = new Map<string, ResumoProjeto['variantes']>()
  for (const [i, pub] of publicacoes.entries()) {
    const v = p.variantes[pub.variante ?? 0]!
    const asset = pub.solto
      ? await publicar(pub.tag, pub.solto.nome, Buffer.from(pub.solto.dados))
      : await publicar(pub.tag, `${p.id}-${v.id}-${pub.tag}-FULL.zip`, pub.zip)
    const upd =
      pub.update && (await publicar(pub.tag, `${p.id}-${v.id}-${pub.tag}-UPDATE.zip`, pub.update))
    const lista = porTag.get(pub.tag) ?? []
    porTag.set(pub.tag, lista)
    lista.push({
      varianteId: v.id,
      nome: v.nome,
      versao: {
        tag: pub.tag,
        nome: pub.tag,
        preRelease: false,
        // Na ordem da lista: a primeira é a mais antiga.
        publicadoEm: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
        notas: '',
        url: ''
      },
      asset: { ...asset, fonteHash: 'api' },
      ...(upd && { assetAtualizacao: { ...upd, fonteHash: 'api' as const } })
    })
  }
  let atual = publicacoes[0]!.tag
  const resumir = vi.fn(async (_p: Projeto, tag?: string): Promise<ResumoProjeto> =>
    ajustar({
      projetoId: p.id,
      origem: 'rede',
      buscadoEm: '',
      incluirPreRelease: false,
      variantes: porTag.get(tag ?? atual) ?? []
    })
  )

  const downloads = new GerenciadorDownloads({
    fetch: (url, init) => fetch(rotas.get(String(url)) ?? String(url), init),
    esperar: () => Promise.resolve(),
    espacoLivre: () => Promise.resolve(null)
  })
  const executados: { arquivo: string; args: string[] }[] = []
  const executar: Executor = async (arquivo, args, op) => {
    executados.push({ arquivo, args })
    // Como o MiniXS.exe get-d3d12 de verdade: o Agility SDK em D3D12\ ao lado do exe.
    if (args[0] === 'get-d3d12') {
      await mkdir(join(op.cwd, 'D3D12'), { recursive: true })
      await writeFile(join(op.cwd, 'D3D12', 'D3D12Core.dll'), 'dll')
    }
    return { codigo: 0, log: 'log', final: '' }
  }
  const estado = new ArmazemEstado(join(raiz, 'state.json'))
  let jogoAberto: (id: string) => boolean = () => false
  const instalador = new Instalador({
    pastaLocal: raiz,
    ...(pastaInstalacao && { pastaInstalacao: async () => pastaInstalacao }),
    estado,
    downloads,
    adaptador: (x) => adaptadorDe(x.adaptador),
    projetos: () => carregarCatalogo().projetos,
    resumir,
    pastaJogo: async () => 'D:\\Jogo',
    executar,
    processosNaPasta: async () => [],
    ...(cachesGpu && { cachesGpu }),
    jogoAberto: (id) => jogoAberto(id),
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
    estado,
    executados,
    esperar,
    publicarNova: (tag: string) => (atual = tag),
    definirJogosAbertos: (f: (id: string) => boolean) => (jogoAberto = f)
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
    // Os mods (etapa 12 do PLANO_RECURSOS) também vão para a pasta nova.
    await mkdir(join(apps, 'v1', 'mods', 'Kit'), { recursive: true })
    await writeFile(join(apps, 'v1', 'mods', 'Mod.asi'), 'asi')
    await writeFile(join(apps, 'v1', 'mods', 'Kit', 'a.txt'), 'a')

    m.publicarNova('v2')
    await m.instalador.atualizar(p)
    await m.esperar()
    expect(await ler(apps, 'v2', 'data', 'save.dat')).toBe('save')
    expect(await ler(apps, 'v2', 'mods', 'Mod.asi')).toBe('asi')
    expect(await ler(apps, 'v2', 'mods', 'Kit', 'a.txt')).toBe('a')
    expect(await existe(join(apps, 'v1'))).toBe(true)
    expect((await m.instalador.listar([p]))[0]?.anterior).toMatchObject({
      tag: 'v1',
      pasta: join(apps, 'v1'),
      varianteId: 'padrao'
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

  it('LarpCity pelo espelho: baixa de lá e confere com o hash do GitHub', async () => {
    const p = projeto('larpcity')
    const espelho = 'https://git.larpcity.xyz/larpcity/larp/releases/download/'
    const github = 'https://github.com/larpcity/larp/releases/download/'
    const m = await montar(
      p,
      [{ tag: 'v1.3.0', zip: [{ nome: 'Larp/bin/larp.exe', dados: '1.3.0' }] }],
      undefined,
      (r) => ({
        ...r,
        espelho: 'git.larpcity.xyz',
        variantes: r.variantes.map((v) => ({
          ...v,
          // O fetch de teste só conhece a URL do GitHub: a do espelho falha e cai na reserva.
          asset: {
            ...v.asset!,
            url: v.asset!.url.replace(github, espelho),
            urlReserva: v.asset!.url
          }
        }))
      })
    )
    await m.instalador.instalar(p, 'nvidia')
    const fim = await m.esperar()
    expect(await ler(fim.pasta!, 'bin', 'larp.exe')).toBe('1.3.0')
    expect(fim.avisos?.join(' ')).toMatch(
      /por git\.larpcity\.xyz falhou.*Continuando por github\.com/
    )
  })

  it('LarpCity pelo espelho sem SHA-256 do GitHub: recusa com explicação', async () => {
    const p = projeto('larpcity')
    const m = await montar(
      p,
      [{ tag: 'v1.3.0', zip: [{ nome: 'Larp/bin/larp.exe', dados: '1.3.0' }] }],
      undefined,
      (r) => ({
        ...r,
        espelho: 'git.larpcity.xyz',
        variantes: r.variantes.map((v) => ({
          ...v,
          asset: {
            ...v.asset!,
            url: v.asset!.url.replace('https://github.com/', 'https://git.larpcity.xyz/'),
            sha256: null,
            fonteHash: null
          }
        }))
      })
    )
    await expect(m.instalador.instalar(p, 'nvidia')).rejects.toThrow(
      /espelho git\.larpcity\.xyz.*não há SHA-256 vindo do GitHub/
    )
  })

  it('GimzzyLarp: baixa do gtahub.st com o hash fixado e deixa o cache-dir.txt padrão', async () => {
    const appdata = join(raiz, 'appdata')
    vi.stubEnv('APPDATA', appdata)
    try {
      const p = projeto('gimzzylarp')
      const m = await montar(p, [
        {
          tag: 'V5-1',
          zip: [
            { nome: 'GimzzyLarpV5/GimzzyLarp.exe', dados: 'exe' },
            { nome: 'GimzzyLarpV5/bin/larp.exe', dados: 'V5-1' },
            { nome: 'GimzzyLarpV5/options.ini', dados: 'frame_rate = 60\n' }
          ]
        }
      ])
      await m.instalador.instalar(p, 'padrao')
      const fim = await m.esperar()
      const pasta = join(raiz, 'apps', 'gimzzylarp', 'V5-1')
      expect(fim.pasta).toBe(pasta)
      expect(await ler(pasta, 'bin', 'larp.exe')).toBe('V5-1')
      expect(await ler(pasta, 'game-dir.txt')).toContain('D:\\Jogo')
      expect(await readFile(join(appdata, 'GimzzyLarp', 'cache-dir.txt'), 'utf8')).toBe('default\n')
    } finally {
      vi.unstubAllEnvs()
    }
  })

  it('projeto de servidor Gitea sem SHA-256 conferido: recusa o download', async () => {
    const p = projeto('gimzzylarp')
    const m = await montar(
      p,
      [{ tag: 'V5-1', zip: [{ nome: 'GimzzyLarpV5/bin/larp.exe', dados: 'x' }] }],
      undefined,
      (r) => ({
        ...r,
        variantes: r.variantes.map((v) => ({
          ...v,
          asset: { ...v.asset!, sha256: null, fonteHash: null }
        }))
      })
    )
    await expect(m.instalador.instalar(p, 'padrao')).rejects.toThrow(/não tem SHA-256 conferido/)
  })

  it('projeto de servidor Gitea recusa download que não é do servidor do catálogo', async () => {
    const p = projeto('gimzzylarp')
    const m = await montar(
      p,
      [{ tag: 'V5-1', zip: [{ nome: 'GimzzyLarpV5/bin/larp.exe', dados: 'x' }] }],
      undefined,
      (r) => ({
        ...r,
        variantes: r.variantes.map((v) => ({
          ...v,
          asset: { ...v.asset!, url: 'https://github.com/gimzzy/GimzzyLarp/releases/download/x/y' }
        }))
      })
    )
    await expect(m.instalador.instalar(p, 'padrao')).rejects.toThrow(
      /Endereço de download inesperado/
    )
  })

  it('aceita o servidor de arquivos do catálogo (fonte.downloads), cai para o Gitea e recusa outro', async () => {
    const original = projeto('vodka')
    // Porta fechada no lugar do servidor de arquivos: o teste não sai para a internet.
    const p: Projeto = {
      ...original,
      fonte: { ...original.fonte!, downloads: 'http://127.0.0.1:1' }
    }
    const com = (url: string) =>
      montar(p, [{ tag: 'v0.9.0', zip: [{ nome: 'vodka.exe', dados: 'x' }] }], undefined, (r) => ({
        ...r,
        variantes: r.variantes.map((v) => ({
          ...v,
          asset: { ...v.asset!, url, urlReserva: v.asset!.url }
        }))
      }))
    const ruim = await com('http://127.0.0.1:10/v0.9.0/vodka-win64.zip')
    await expect(ruim.instalador.instalar(p, 'padrao')).rejects.toThrow(
      /Endereço de download inesperado/
    )
    const m = await com('http://127.0.0.1:1/v0.9.0/vodka-win64.zip')
    await m.instalador.instalar(p, 'padrao')
    const fim = await m.esperar()
    expect(fim.avisos?.join()).toMatch(/Continuando por git\.gtahub\.st.*pelo SHA-256/)
  })

  it('recusa endereço de download fora do GitHub e do espelho do catálogo', async () => {
    const p = projeto('clancy')
    const m = await montar(
      p,
      [{ tag: 'v1.6.2', zip: [{ nome: 'VERSION', dados: '1.6.2' }] }],
      undefined,
      (r) => ({
        ...r,
        variantes: r.variantes.map((v) => ({
          ...v,
          asset: {
            ...v.asset!,
            urlReserva: 'https://git.larpcity.xyz/ka1qux/clancy-larp/releases/download/x'
          }
        }))
      })
    )
    await expect(m.instalador.instalar(p, 'padrao')).rejects.toThrow(
      /Endereço de download inesperado/
    )
  })

  it('Neo: copia do LarpCity instalado pelo copy-from-larp e atualiza sempre em pasta nova', async () => {
    const p = projeto('larpcity-neo')
    const zipNeo = (tag: string, opcoes: string): EntradaZip[] => [
      { nome: 'README-NEO.txt', dados: 'fora da pasta' },
      { nome: 'LarpNeo/bin/larp.exe', dados: tag },
      { nome: 'LarpNeo/bin/copy-from-larp.ps1', dados: '#' },
      { nome: 'LarpNeo/bin/package.txt', dados: tag },
      { nome: 'LarpNeo/options.ini', dados: opcoes }
    ]
    const m = await montar(p, [
      { tag: 'neo-t4', zip: zipNeo('neo-t4', 'frame_rate = 60\nvelha = 1\n') },
      { tag: 'neo-t5', zip: zipNeo('neo-t5', 'frame_rate = 60\ngraphics_mode = default\n') }
    ])

    // Sem o LarpCity instalado, a cópia é recusada antes de baixar.
    await expect(m.instalador.instalar(p, 'nvidia', { copiarDe: 'larpcity' })).rejects.toThrow(
      /Não há instalação de larpcity/
    )
    await expect(m.instalador.instalar(p, 'nvidia', { copiarDe: 'clancy' })).rejects.toThrow(
      /não sabe copiar/
    )

    const larp = join(raiz, 'apps', 'larpcity', 'v1.3.0-nvidia')
    await mkdir(join(larp, 'bin'), { recursive: true })
    await writeFile(join(larp, 'bin', 'larp.exe'), '')
    await m.estado.salvar({
      projetoId: 'larpcity',
      varianteId: 'nvidia',
      tag: 'v1.3.0',
      pasta: larp,
      instaladoEm: '2026-12-09T00:00:00.000Z'
    })

    await m.instalador.instalar(p, 'nvidia', { copiarDe: 'larpcity' })
    const t4 = (await m.esperar()).pasta!
    expect(t4).toBe(join(raiz, 'apps', 'larpcity-neo', 'neo-t4-nvidia'))
    expect(await ler(t4, 'bin', 'larp.exe')).toBe('neo-t4')
    expect(await existe(join(t4, 'README-NEO.txt'))).toBe(false)
    expect(m.executados).toEqual([
      {
        arquivo: join(t4, 'bin', 'copy-from-larp.ps1'),
        args: ['-From', larp, '-Yes']
      }
    ])
    expect((await ler(t4, 'game-dir.txt')).trim()).toBe('D:\\Jogo')

    // Saves, cache e options.ini do usuário vão para a pasta da versão nova.
    await mkdir(join(t4, 'data', '7952987A'), { recursive: true })
    await writeFile(join(t4, 'data', '7952987A', 'save'), 'save')
    await mkdir(join(t4, 'cache', 'shaders'), { recursive: true })
    await writeFile(join(t4, 'cache', 'shaders', 'x'), 'shader')
    await writeFile(join(t4, 'options.ini'), 'frame_rate = 40\nvelha = 2\n')

    m.publicarNova('neo-t5')
    await m.instalador.atualizar(p)
    const t5 = (await m.esperar()).pasta!
    expect(t5).toBe(join(raiz, 'apps', 'larpcity-neo', 'neo-t5-nvidia'))
    expect(await ler(t5, 'bin', 'larp.exe')).toBe('neo-t5')
    expect(await ler(t5, 'data', '7952987A', 'save')).toBe('save')
    expect(await ler(t5, 'cache', 'shaders', 'x')).toBe('shader')
    expect(await existe(join(t4, 'cache'))).toBe(false) // movido
    expect(await ler(t5, 'options.ini')).toBe('frame_rate = 40\ngraphics_mode = default\n')
    expect(await ler(t4, 'bin', 'larp.exe')).toBe('neo-t4') // a anterior fica como volta
    expect(m.executados).toHaveLength(1) // o copy-from-larp só roda na primeira instalação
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

  it('Clancy: volta de versão numa pasta nova, copiando os saves e mantendo a atual como volta', async () => {
    const p = projeto('clancy')
    const zip = (v: string): EntradaZip[] => [
      { nome: 'Clancy Launcher.exe', dados: v },
      { nome: 'VERSION', dados: v }
    ]
    const m = await montar(p, [
      { tag: 'v1.0.0', zip: zip('1.0.0') },
      { tag: 'v1.1.0', zip: zip('1.1.0') }
    ])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    m.publicarNova('v1.1.0')
    await m.instalador.atualizar(p)
    await m.esperar()
    // Atualizou por cima: a pasta continua com o nome da primeira versão.
    const pasta = join(raiz, 'apps', 'clancy', 'v1.0.0')
    await mkdir(join(pasta, 'data'), { recursive: true })
    await writeFile(join(pasta, 'data', 'save.dat'), 'save da 1.1')

    await expect(m.instalador.trocarVersao(p, 'padrao', 'v1.1.0')).rejects.toThrow(/Reparar/)
    await m.instalador.trocarVersao(p, 'padrao', 'v1.0.0')
    const fim = await m.esperar()
    expect(fim.operacao).toBe('trocar')
    const nova = join(raiz, 'apps', 'clancy', 'v1.0.0-2')
    expect(fim.pasta).toBe(nova)
    expect(await ler(nova, 'VERSION')).toBe('1.0.0')
    expect(await ler(nova, 'data', 'save.dat')).toBe('save da 1.1')
    expect(await ler(pasta, 'VERSION')).toBe('1.1.0')
    expect((await m.instalador.listar([p]))[0]).toMatchObject({
      tag: 'v1.0.0',
      pasta: nova,
      anterior: { tag: 'v1.1.0', pasta }
    })
    expect((await m.instalador.backups('clancy'))[0]?.motivo).toMatch(/v1\.1\.0 para v1\.0\.0/)

    // Avançar de novo para a 1.1.0 vai por cima (como o adaptador manda).
    await m.instalador.trocarVersao(p, 'padrao', 'v1.1.0')
    expect((await m.esperar()).pasta).toBe(nova)
    expect(await ler(nova, 'VERSION')).toBe('1.1.0')
  })

  it('DropItLikeItsHot: voltar para a versão anterior substitui a pasta dela', async () => {
    const p = projeto('dilih')
    const zip = (v: string): EntradaZip[] => [
      { nome: `larp-dilih-${v}/` },
      { nome: `larp-dilih-${v}/larp-launcher.exe`, dados: v }
    ]
    const m = await montar(p, [
      { tag: 'v1', zip: zip('1') },
      { tag: 'v2', zip: zip('2') }
    ])
    const apps = join(raiz, 'apps', 'dilih')
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    m.publicarNova('v2')
    await m.instalador.atualizar(p)
    await m.esperar()
    await mkdir(join(apps, 'v2', 'data'), { recursive: true })
    await writeFile(join(apps, 'v2', 'data', 'save.dat'), 'save da v2')
    await writeFile(join(apps, 'v1', 'lixo.txt'), 'x')
    await mkdir(join(apps, 'v1', 'cache'), { recursive: true })
    await writeFile(join(apps, 'v1', 'cache', 'shaders.bin'), 'cache da v1')

    await m.instalador.trocarVersao(p, 'padrao', 'v1')
    expect((await m.esperar()).pasta).toBe(join(apps, 'v1'))
    expect(await existe(join(apps, 'v1', 'lixo.txt'))).toBe(false)
    // O cache de shaders da pasta substituída é da mesma versão: fica.
    expect(await ler(apps, 'v1', 'cache', 'shaders.bin')).toBe('cache da v1')
    expect(await existe(join(apps, 'v1.cache-guardado'))).toBe(false)
    expect(await ler(apps, 'v1', 'data', 'save.dat')).toBe('save da v2')
    expect((await m.instalador.listar([p]))[0]).toMatchObject({
      tag: 'v1',
      anterior: { tag: 'v2', pasta: join(apps, 'v2') }
    })
  })

  it('DropItLikeItsHot: voltar depois de um crash troca na hora para a pasta guardada', async () => {
    const p = projeto('dilih')
    const zip = (v: string): EntradaZip[] => [
      { nome: `larp-dilih-${v}/` },
      { nome: `larp-dilih-${v}/larp-launcher.exe`, dados: v },
      { nome: `larp-dilih-${v}/options.ini`, dados: `opcoes ${v}` }
    ]
    const m = await montar(p, [
      { tag: 'v1', zip: zip('1') },
      { tag: 'v2', zip: zip('2') }
    ])
    const apps = join(raiz, 'apps', 'dilih')
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    await expect(m.instalador.voltarVersao(p)).rejects.toThrow(/Não há versão anterior/)
    await mkdir(join(apps, 'v1', 'data'), { recursive: true })
    await writeFile(join(apps, 'v1', 'data', 'save.dat'), 'save da v1')
    m.publicarNova('v2')
    await m.instalador.atualizar(p)
    await m.esperar()
    const atualizada = (await m.instalador.listar([p]))[0]
    expect(atualizada?.trocaVersao).toMatchObject({ tag: 'v1', varianteId: 'padrao' })
    expect(atualizada?.trocaVersao?.publicadoEm).toBeTruthy()
    await writeFile(join(apps, 'v2', 'data', 'save.dat'), 'save da v2')

    const r = await m.instalador.voltarVersao(p)
    expect(r).toMatchObject({ baixando: false, tag: 'v1' })
    // Nada foi baixado: a v1 é a mesma pasta, com o progresso da v2 e o options.ini dela.
    expect(await ler(apps, 'v1', 'larp-launcher.exe')).toBe('1')
    expect(await ler(apps, 'v1', 'data', 'save.dat')).toBe('save da v2')
    expect(await ler(apps, 'v1', 'options.ini')).toBe('opcoes 1')
    const voltou = (await m.instalador.listar([p]))[0]
    expect(voltou).toMatchObject({
      tag: 'v1',
      pasta: join(apps, 'v1'),
      anterior: { tag: 'v2', pasta: join(apps, 'v2'), varianteId: 'padrao' },
      pularVersao: 'v2'
    })
    expect(voltou?.publicadoEm).toBe(atualizada?.trocaVersao?.publicadoEm)
    expect(voltou?.trocaVersao).toBeUndefined()
    const backup = (await m.instalador.backups('dilih'))[0]
    expect(backup?.motivo).toMatch(/voltar de v2 para v1/)
    expect(backup?.versoes).toEqual(['v2', 'v1'])
    await expect(m.instalador.voltarVersao(p)).rejects.toThrow(/Não há versão anterior/)

    await m.instalador.naoPularVersao(p)
    expect((await m.instalador.listar([p]))[0]?.pularVersao).toBeUndefined()
  })

  it('DropItLikeItsHot: da 1.4 de volta para a 1.3, os saves vão e as teclas de cada uma ficam', async () => {
    const p = projeto('dilih')
    const settings = join('data', '7952987A', 'settings.ini')
    const m = await montar(p, [
      {
        tag: 'v1.3.2',
        zip: [
          { nome: 'larp-dilih-a/larp-launcher.exe', dados: '1.3' },
          { nome: 'larp-dilih-a/bin/bindings.ini', dados: 'teclas da 1.3' }
        ]
      },
      {
        tag: 'v1.4.2',
        zip: [
          { nome: 'dilih-stable/dilih-stable.exe', dados: '1.4' },
          { nome: 'dilih-stable/bin/bindings.ini', dados: 'teclas da 1.4' },
          { nome: 'dilih-stable/data/7952987A/settings.ini', dados: 'padrão' }
        ]
      }
    ])
    const [v13, v14] = ['v1.3.2', 'v1.4.2'].map((v) => join(raiz, 'apps', 'dilih', v)) as [
      string,
      string
    ]
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    await mkdir(join(v13, 'data', '7952987A'), { recursive: true })
    await writeFile(join(v13, settings), 'meu')
    await writeFile(join(v13, 'data', 'save.dat'), 'save da 1.3')
    m.publicarNova('v1.4.2')
    await m.instalador.atualizar(p)
    await m.esperar()
    expect(await ler(v14, 'data', 'save.dat')).toBe('save da 1.3')
    expect(await ler(v14, settings)).toBe('meu')
    expect(await ler(v14, 'bin', 'bindings.ini')).toBe('teclas da 1.4')

    await writeFile(join(v14, 'data', 'save.dat'), 'save da 1.4')
    expect(await m.instalador.voltarVersao(p)).toMatchObject({ baixando: false, tag: 'v1.3.2' })
    expect(await ler(v13, 'data', 'save.dat')).toBe('save da 1.4')
    expect(await ler(v13, 'bin', 'bindings.ini')).toBe('teclas da 1.3')
  })

  it('larp-more-better: Atualizar leva os saves para a pasta nova, sem os packs', async () => {
    const p = projeto('larp-more-better')
    const zip = (v: string): EntradaZip[] => [{ nome: `lmb-${v}/larp-launcher.exe`, dados: v }]
    const m = await montar(p, [
      { tag: 'v0.8.1', zip: zip('0.8.1') },
      { tag: 'v0.9.0', zip: zip('0.9.0') }
    ])
    const [v8, v9] = ['v0.8.1', 'v0.9.0'].map((v) => join(raiz, 'apps', 'larp-more-better', v)) as [
      string,
      string
    ]
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    await mkdir(join(v8, 'data'), { recursive: true })
    await writeFile(join(v8, 'data', 'save.dat'), 'meu save')
    await writeFile(join(v8, 'lmb.toml'), 'minhas opções')
    await mkdir(join(v8, 'packs'))
    m.publicarNova('v0.9.0')
    await m.instalador.atualizar(p)
    await m.esperar()
    expect(await ler(v9, 'larp-launcher.exe')).toBe('0.9.0')
    expect(await ler(v9, 'data', 'save.dat')).toBe('meu save')
    expect(await ler(v9, 'lmb.toml')).toBe('minhas opções')
    expect(await existe(join(v9, 'packs'))).toBe(false)
  })

  it('Clancy: voltar depois de um crash baixa a versão de antes (atualizou por cima)', async () => {
    const p = projeto('clancy')
    const zip = (v: string): EntradaZip[] => [
      { nome: 'Clancy Launcher.exe', dados: v },
      { nome: 'VERSION', dados: v }
    ]
    const m = await montar(p, [
      { tag: 'v1.0.0', zip: zip('1.0.0') },
      { tag: 'v1.1.0', zip: zip('1.1.0') }
    ])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    m.publicarNova('v1.1.0')
    await m.instalador.atualizar(p)
    await m.esperar()
    expect((await m.instalador.listar([p]))[0]).toMatchObject({
      tag: 'v1.1.0',
      trocaVersao: { tag: 'v1.0.0' }
    })
    expect((await m.instalador.listar([p]))[0]?.anterior).toBeUndefined()

    expect(await m.instalador.voltarVersao(p)).toEqual({ baixando: true, tag: 'v1.0.0' })
    const fim = await m.esperar()
    expect(await ler(fim.pasta!, 'VERSION')).toBe('1.0.0')
    const voltou = (await m.instalador.listar([p]))[0]
    expect(voltou).toMatchObject({ tag: 'v1.0.0', pularVersao: 'v1.1.0' })
    expect(voltou?.trocaVersao).toBeUndefined()

    // Trocar de versão por vontade própria registra a volta de novo e esquece a pulada.
    await m.instalador.trocarVersao(p, 'padrao', 'v1.1.0')
    await m.esperar()
    const depois = (await m.instalador.listar([p]))[0]
    expect(depois?.pularVersao).toBeUndefined()
    expect(depois?.trocaVersao?.tag).toBe('v1.0.0')
  })

  it('Delusion: troca de variante numa pasta nova, levando saves e bibliotecas', async () => {
    const p = projeto('delusion')
    const [v0, v1] = p.variantes
    const m = await montar(p, [
      { tag: 'v1', zip: [{ nome: 'LarpGpuFixer.exe', dados: 'MZ' }] },
      { tag: 'v1', zip: [{ nome: 'LarpGpuFixer.exe', dados: 'MZ' }], variante: 1 }
    ])
    await m.instalador.instalar(p, v0!.id)
    await m.esperar()
    const antiga = join(raiz, 'apps', 'delusion', `v1-${v0!.id}`)
    await mkdir(join(antiga, 'bin', 'D3D12'), { recursive: true })
    await writeFile(join(antiga, 'bin', 'D3D12', 'D3D12Core.dll'), 'agility')
    await writeFile(join(antiga, 'bin', 'SDL3.dll'), 'sdl')
    await mkdir(join(antiga, 'bin', 'dlss'), { recursive: true })
    await writeFile(join(antiga, 'bin', 'dlss', 'nvngx_dlss.dll'), 'dlss')
    await writeFile(join(antiga, 'controls.ini'), 'meus controles')

    await m.instalador.trocarVersao(p, v1!.id, 'v1')
    const nova = join(raiz, 'apps', 'delusion', `v1-${v1!.id}`)
    expect((await m.esperar()).pasta).toBe(nova)
    expect(await ler(nova, 'controls.ini')).toBe('meus controles')
    expect(await ler(nova, 'bin', 'D3D12', 'D3D12Core.dll')).toBe('agility')
    expect(await ler(nova, 'bin', 'SDL3.dll')).toBe('sdl')
    expect(await ler(nova, 'bin', 'dlss', 'nvngx_dlss.dll')).toBe('dlss')
    expect((await m.instalador.listar([p]))[0]).toMatchObject({ varianteId: v1!.id, pasta: nova })
  })

  it('reparar baixa a mesma versão por cima, mantém os saves e recria a pasta apagada', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [
      {
        tag: 'v1',
        zip: [
          { nome: 'Clancy Launcher.exe', dados: 'original' },
          { nome: 'VERSION', dados: '1' }
        ]
      }
    ])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    const pasta = join(raiz, 'apps', 'clancy', 'v1')
    await mkdir(join(pasta, 'data'), { recursive: true })
    await writeFile(join(pasta, 'data', 'save.dat'), 'meu save')
    await writeFile(join(pasta, 'Clancy Launcher.exe'), 'corrompido')

    await m.instalador.reparar(p)
    const fim = await m.esperar()
    expect(fim.operacao).toBe('reparar')
    expect(await ler(pasta, 'Clancy Launcher.exe')).toBe('original')
    expect(await ler(pasta, 'data', 'save.dat')).toBe('meu save')
    expect(fim.avisos?.some((a) => /Backup dos saves/.test(a))).toBe(true)

    await rm(pasta, { recursive: true, force: true })
    await m.instalador.reparar(p)
    await m.esperar()
    expect(await ler(pasta, 'Clancy Launcher.exe')).toBe('original')
  })

  it('backup manual: guarda os saves e recusa quando não há nada', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    const pasta = join(raiz, 'apps', 'clancy', 'v1')
    await rm(join(pasta, 'launcher.ini')) // gravado pelo configure (pasta do jogo)
    await expect(m.instalador.backupAgora(p)).rejects.toThrow(/nada|não há/i)
    await mkdir(join(pasta, 'data'), { recursive: true })
    await writeFile(join(pasta, 'data', 'save.dat'), 'meu save')
    const backup = await m.instalador.backupAgora(p)
    expect(await ler(backup, 'v1', 'data', 'save.dat')).toBe('meu save')
    expect(await m.instalador.backups('clancy')).toEqual([
      expect.objectContaining({ pasta: backup, motivo: 'manual', versoes: ['v1'] })
    ])
  })

  it('saves: lista, copia de outra pasta com backup antes e mantém o settings.ini', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    const dados = join(raiz, 'apps', 'clancy', 'v1', 'data', '7952987A')
    expect(await m.instalador.saves(p)).toEqual({ pasta: join(dados, 'saves'), saves: [] })
    await gravarSave(
      join(dados, 'saves'),
      'SARC0000',
      1,
      arquivoSave('Velho', 40, new Date(2026, 11, 1))
    )
    await writeFile(join(dados, 'settings.ini'), 'meu ini')
    const origem = join(raiz, 'outro', 'saves')
    await gravarSave(origem, 'SARC0004', 1, arquivoSave('Novo', 3, new Date(2026, 11, 12)))

    m.definirJogosAbertos((id) => id === 'clancy')
    await expect(m.instalador.copiarSaves(p, origem, 'Outro')).rejects.toThrow(/aberto/)
    m.definirJogosAbertos(() => false)

    const r = await m.instalador.copiarSaves(p, origem, 'Outro')
    expect(r.copiados).toBe(1)
    expect((await m.instalador.saves(p)).saves.map((s) => s.missao)).toEqual(['Novo'])
    expect(await ler(dados, 'settings.ini')).toBe('meu ini')
    const [b] = await m.instalador.backups('clancy')
    expect(b).toMatchObject({ pasta: r.backup, motivo: 'antes de copiar os saves de Outro' })
    expect(
      (await listarSaves(join(r.backup!, 'v1', 'data', '7952987A', 'saves'))).map((s) => s.missao)
    ).toEqual(['Velho'])
    await expect(m.instalador.copiarSaves(p, join(raiz, 'nada'), 'Nada')).rejects.toThrow(
      /Não há saves/
    )
  })

  it('save pronto: entra no lugar dos saves e as configurações do jogo do destino ficam', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    const saves = join(raiz, 'apps', 'clancy', 'v1', 'data', '7952987A', 'saves')
    await gravarSave(saves, 'SARC0000', 1, arquivoSave('Velho', 1, new Date(2026, 11, 1)))
    await gravarSave(saves, 'SettingsProfileSettings', 1, Buffer.from('minhas'))
    const origem = join(raiz, 'pronto', 'saves')
    await gravarSave(origem, 'SARC0003', 1, arquivoSave('Pronto', 40, new Date(2026, 11, 2)))
    await gravarSave(origem, 'SettingsProfileSettings', 2, Buffer.from('do autor'))
    await gravarSave(origem, 'Player', 1, Buffer.from('perfil do autor'))

    await m.instalador.copiarSaves(p, origem, 'Pronto', { manterConfiguracoes: true })
    expect((await m.instalador.saves(p)).saves.map((s) => s.missao)).toEqual(['Pronto'])
    const perfil = join(saves, '0009000000000001', '00000000-0000-0000-0000-00007952987a')
    const conteineres = (await readdir(perfil)).map((c) => c.split('~')[0]).sort()
    expect(conteineres).toEqual(['Player', 'SARC0003', 'SettingsProfileSettings'])
    const config = (await readdir(perfil)).find((c) => c.startsWith('Settings'))!
    expect(await readdir(join(perfil, config))).toEqual(['v1'])
    expect(await ler(perfil, config, 'v1', '0')).toBe('minhas')
  })

  it('saves do zero: backup e só os slots da campanha saem', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    expect(await m.instalador.zerarSaves(p)).toEqual({ backup: null, copiados: 0 })
    const saves = join(raiz, 'apps', 'clancy', 'v1', 'data', '7952987A', 'saves')
    await gravarSave(saves, 'SARC0000', 1, arquivoSave('A', 1, new Date(2026, 11, 1)))
    await gravarSave(saves, 'SARC0015', 1, arquivoSave('B', 2, new Date(2026, 11, 2)))
    const perfil = await gravarSave(saves, 'Player', 1, Buffer.from('perfil'))

    m.definirJogosAbertos((id) => id === 'clancy')
    await expect(m.instalador.zerarSaves(p)).rejects.toThrow(/aberto/)
    m.definirJogosAbertos(() => false)

    const r = await m.instalador.zerarSaves(p)
    expect(r.copiados).toBe(2)
    expect((await m.instalador.saves(p)).saves).toEqual([])
    expect(await ler(perfil, '0')).toBe('perfil')
    const [b] = await m.instalador.backups('clancy')
    expect(b).toMatchObject({ pasta: r.backup, motivo: 'antes de começar a história do zero' })
    expect(await listarSaves(join(r.backup!, 'v1', 'data', '7952987A', 'saves'))).toHaveLength(2)
  })

  it('backup antes de jogar: só quando os saves mudaram desde o último backup', async () => {
    const p = projeto('clancy')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
    await m.instalador.instalar(p, 'padrao')
    await m.esperar()
    const saves = join(raiz, 'apps', 'clancy', 'v1', 'data', '7952987A', 'saves')
    const pasta = await gravarSave(saves, 'SARC0000', 1, arquivoSave('A', 1, new Date(2026, 11, 1)))
    const primeiro = await m.instalador.backupAntesDeJogar(p)
    expect(primeiro).not.toBeNull()
    expect(await m.instalador.backupAntesDeJogar(p)).toBeNull()
    // Cache e logs não contam como mudança.
    await mkdir(join(raiz, 'apps', 'clancy', 'v1', 'data', 'logs'), { recursive: true })
    await writeFile(join(raiz, 'apps', 'clancy', 'v1', 'data', 'logs', 'x.log'), 'log')
    expect(await m.instalador.backupAntesDeJogar(p)).toBeNull()
    await writeFile(join(pasta, '0'), arquivoSave('B', 2, new Date(2026, 11, 2)))
    const segundo = await m.instalador.backupAntesDeJogar(p)
    expect(segundo).not.toBeNull()
    expect((await m.instalador.backups('clancy')).map((x) => x.motivo)).toEqual([
      'antes de jogar',
      'antes de jogar'
    ])
    // Um backup manual sem mudança também vale como "o último".
    await writeFile(join(pasta, '0'), arquivoSave('C', 3, new Date(2026, 11, 3)))
    await m.instalador.backupAgora(p)
    expect(await m.instalador.backupAntesDeJogar(p)).toBeNull()
  })

  it('instala na pasta de instalação escolhida e a remove (vazia) ao desinstalar', async () => {
    const p = projeto('clancy')
    const outra = join(raiz, 'Jogos')
    const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }], outra)
    await m.instalador.instalar(p, 'padrao')
    expect((await m.esperar()).pasta).toBe(join(outra, 'clancy', 'v1'))
    await m.instalador.desinstalar(p, { apagarSaves: true })
    expect(await existe(join(outra, 'clancy'))).toBe(false)
    expect(await existe(outra)).toBe(true)
  })

  describe('armazenamento', () => {
    it('apaga a versão anterior com backup dos saves dela e a tira do registro', async () => {
      const p = projeto('dilih')
      const zip = (v: string): EntradaZip[] => [
        { nome: `larp-dilih-${v}/` },
        { nome: `larp-dilih-${v}/larp-launcher.exe`, dados: v.repeat(100) }
      ]
      const m = await montar(p, [
        { tag: 'v1', zip: zip('1') },
        { tag: 'v2', zip: zip('2') }
      ])
      const apps = join(raiz, 'apps', 'dilih')
      await expect(m.instalador.apagarVersaoAnterior(p)).rejects.toThrow(/não está instalado/)
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      await expect(m.instalador.apagarVersaoAnterior(p)).rejects.toThrow(/não tem versão anterior/)
      m.publicarNova('v2')
      await m.instalador.atualizar(p)
      await m.esperar()
      await mkdir(join(apps, 'v1', 'data'), { recursive: true })
      await writeFile(join(apps, 'v1', 'data', 'save.dat'), 'save antigo')
      await writeFile(join(apps, 'v2', 'data.txt'), 'atual')

      const inst = m.instalador as unknown as {
        op: { processosNaPasta: (p: string) => Promise<string[]> }
      }
      inst.op.processosNaPasta = async (pasta) => (pasta === join(apps, 'v1') ? ['larp.exe'] : [])
      await expect(m.instalador.apagarVersaoAnterior(p)).rejects.toThrow(/aberto \(larp\.exe\)/)
      expect(await existe(join(apps, 'v1'))).toBe(true)
      inst.op.processosNaPasta = async () => []

      const r = await m.instalador.apagarVersaoAnterior(p)
      expect(r.liberadoBytes).toBeGreaterThan(100)
      expect(await existe(join(apps, 'v1'))).toBe(false)
      expect(await ler(apps, 'v2', 'data.txt')).toBe('atual')
      const [info] = await m.instalador.listar([p])
      expect(info?.tag).toBe('v2')
      expect(info?.anterior).toBeUndefined()
      const [backup] = await m.instalador.backups('dilih')
      expect(backup?.motivo).toBe('antes de apagar a versão anterior v1')
      expect(await ler(backup!.pasta, 'v1', 'data', 'save.dat')).toBe('save antigo')
    })

    it('versão anterior que sumiu do disco só sai do registro', async () => {
      const p = projeto('clancy')
      const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const inst = (await m.estado.obter('clancy'))!
      await m.estado.salvar({
        ...inst,
        anterior: { tag: 'v0', pasta: join(raiz, 'apps', 'clancy', 'v0') }
      })
      expect(await m.instalador.apagarVersaoAnterior(p)).toEqual({ liberadoBytes: 0, avisos: [] })
      expect((await m.estado.obter('clancy'))?.anterior).toBeUndefined()
    })

    it('recusa apagar uma "versão anterior" que não é pasta de versão do projeto', async () => {
      const p = projeto('clancy')
      const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const inst = (await m.estado.obter('clancy'))!
      for (const pasta of [
        join(raiz, 'apps'),
        join(raiz, 'apps', 'clancy'),
        inst.pasta,
        raiz,
        'apps\\clancy\\v0'
      ]) {
        await m.estado.salvar({ ...inst, anterior: { tag: 'v0', pasta } })
        await expect(m.instalador.apagarVersaoAnterior(p)).rejects.toThrow(
          /não parece|é ou contém|inválido/
        )
      }
      expect(await existe(inst.pasta)).toBe(true)
      expect(await existe(join(raiz, 'state.json'))).toBe(true)
    })

    it('mede e apaga os downloads abandonados, mantendo os de projetos ocupados', async () => {
      const p = projeto('clancy')
      const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'VERSION', dados: '1' }] }])
      const dl = join(raiz, 'downloads')
      await mkdir(join(dl, 'clancy', 'v0'), { recursive: true })
      await writeFile(join(dl, 'clancy', 'v0', 'x.zip.part'), 'a'.repeat(300))
      await mkdir(join(dl, 'vodka', 'v9'), { recursive: true })
      await writeFile(join(dl, 'vodka', 'v9', 'y.zip.part'), 'b'.repeat(50))
      await writeFile(join(dl, 'solto.tmp'), 'c'.repeat(7))
      await mkdir(join(raiz, 'cache', 'github'), { recursive: true })
      await writeFile(join(raiz, 'cache', 'github', 'repo.json'), '{}')

      // VODKA com uma operação em andamento: o download dele fica.
      const ocupados = (m.instalador as unknown as { ocupados: Set<string> }).ocupados
      ocupados.add('vodka')
      const info = await m.instalador.armazenamento()
      expect(info.downloadsAbandonados).toEqual({ bytes: 307, arquivos: 2 })
      expect(info.downloadsEmUsoBytes).toBe(50)
      expect(info.cacheApi).toEqual({ bytes: 2, arquivos: 1 })
      expect(info.backups).toEqual({ bytes: 0, quantidade: 0 })

      const r = await m.instalador.apagarDownloadsAbandonados()
      expect(r).toEqual({ liberadoBytes: 307, avisos: [] })
      expect(await existe(join(dl, 'clancy'))).toBe(false)
      expect(await existe(join(dl, 'solto.tmp'))).toBe(false)
      expect(await ler(dl, 'vodka', 'v9', 'y.zip.part')).toBe('b'.repeat(50))
      expect(await existe(join(raiz, 'cache', 'github', 'repo.json'))).toBe(true)

      ocupados.delete('vodka')
      await m.instalador.apagarDownloadsAbandonados()
      expect(await existe(join(dl, 'vodka'))).toBe(false)

      // Backups contam no total.
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      await m.instalador.backupAgora(p)
      const depois = await m.instalador.armazenamento()
      expect(depois.backups.quantidade).toBe(1)
      expect(depois.backups.bytes).toBeGreaterThan(0)
    })
  })

  describe('cache de shaders do DirectX e da placa de vídeo', () => {
    const gpu = () => ({
      d3d: join(raiz, 'D3DSCache'),
      nvidia: join(raiz, 'NVIDIA', 'DXCache'),
      placa: [
        { fabricante: 'nvidia' as const, pasta: join(raiz, 'NVIDIA', 'DXCache') },
        { fabricante: 'amd' as const, pasta: join(raiz, 'AMD', 'DxcCache') }
      ],
      observacoes: new ObservacoesPlaca(join(raiz, 'cache-placa.json'))
    })
    async function cacheD3D(nome: string, exe: string): Promise<string> {
      const pasta = join(gpu().d3d, nome)
      await mkdir(pasta, { recursive: true })
      const db = new DatabaseSync(join(pasta, INDICE_D3D))
      db.exec('CREATE TABLE app_id (id INTEGER, exe_path TEXT)')
      db.prepare('INSERT INTO app_id VALUES (1, ?)').run(exe)
      db.close()
      await writeFile(join(pasta, 'dados.dxcache'), Buffer.alloc(2000))
      return pasta
    }
    async function cacheNvidia(id: string, exe: string): Promise<string[]> {
      await mkdir(gpu().nvidia, { recursive: true })
      const indice = join(gpu().nvidia, `ed01a9d9${id}.nvph`)
      const dados = join(gpu().nvidia, `0002a9d9${id}.nvph`)
      await writeFile(
        indice,
        Buffer.concat([Buffer.from([0, 1]), Buffer.from(exe), Buffer.alloc(8)])
      )
      await writeFile(dados, Buffer.alloc(3000))
      return [indice, dados]
    }
    const clancyV1 = [
      {
        tag: 'v1.0.0',
        zip: [
          { nome: 'Clancy Launcher.exe', dados: 'v1' },
          { nome: 'VERSION', dados: '1.0.0' }
        ]
      }
    ]

    it('apaga o cache do DirectX das versões que saíram do disco e só delas', async () => {
      const p = projeto('clancy')
      const m = await montar(p, clancyV1, undefined, undefined, gpu())
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const apps = join(raiz, 'apps', 'clancy')
      const atual = await cacheD3D('atual', join(apps, 'v1.0.0', 'Clancy Launcher.exe'))
      const velha = await cacheD3D('velha', join(apps, 'v0.9.0', 'bin', 'clancy.exe'))
      const outroProjeto = await cacheD3D('outro', join(raiz, 'apps', 'vodka', 'v1', 'vodka.exe'))
      const fora = await cacheD3D('fora', 'C:\\Programa\\Que\\Sumiu\\x.exe')

      const r = await m.instalador.limparCachesGpuOrfaos(['clancy'])
      expect(r?.apagados).toEqual([velha])
      expect(r?.bytes).toBeGreaterThan(2000)
      for (const pasta of [atual, outroProjeto, fora]) expect(await existe(pasta)).toBe(true)

      // Ao abrir o launcher, todos os projetos do catálogo.
      await m.instalador.limparCachesGpuOrfaos(['clancy', 'vodka'])
      expect(await existe(outroProjeto)).toBe(false)
      expect(await existe(fora)).toBe(true)
    })

    it('desinstalar apaga o cache do DirectX e, com "apagar o cache", o da placa de vídeo', async () => {
      const p = projeto('clancy')
      const m = await montar(p, clancyV1, undefined, undefined, gpu())
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const d3d = await cacheD3D(
        'atual',
        join(raiz, 'apps', 'clancy', 'v1.0.0', 'Clancy Launcher.exe')
      )
      const nvClancy = await cacheNvidia('11111111', 'Clancy Launcher.exe')
      const nvVodka = await cacheNvidia('22222222', 'vodka.exe')
      // Outro projeto instalado com um exe de mesmo nome divide o cache da placa: ele fica.
      const outra = join(raiz, 'apps', 'delusion', 'v1')
      await mkdir(join(outra, 'bin'), { recursive: true })
      await writeFile(join(outra, 'bin', 'VODKA.exe'), 'x')
      await m.estado.salvar({
        projetoId: 'delusion',
        varianteId: 'padrao',
        tag: 'v1',
        pasta: outra,
        instaladoEm: '2026-12-01T00:00:00Z'
      })
      await writeFile(join(raiz, 'apps', 'clancy', 'v1.0.0', 'vodka.exe'), 'x')

      const r = await m.instalador.desinstalar(p, { apagarSaves: true, apagarCache: true })
      expect(await existe(d3d)).toBe(false)
      for (const f of nvClancy) expect(await existe(f)).toBe(false)
      for (const f of nvVodka) expect(await existe(f)).toBe(true)
      expect(r.cacheApagadoBytes).toBeGreaterThanOrEqual(3000)
      expect(r.avisos.join(' ')).toMatch(/vodka\.exe ficou: .*delusion/)
    })

    it('mede o cache do DirectX e o da placa do projeto, e o resumo das Configurações', async () => {
      const p = projeto('clancy')
      const m = await montar(p, clancyV1, undefined, undefined, gpu())
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const apps = join(raiz, 'apps', 'clancy')
      await cacheD3D('atual', join(apps, 'v1.0.0', 'Clancy Launcher.exe'))
      await cacheD3D('velha-em-uso', join(apps, 'v0.9.0', 'clancy.exe'))
      await cacheD3D('chrome', 'C:\\Chrome\\chrome.exe')
      await cacheNvidia('11111111', 'Clancy Launcher.exe')
      await cacheNvidia('22222222', 'chrome.exe')

      const inst = (await m.estado.obter('clancy'))!
      const g = await m.instalador.cacheGpu(inst)
      expect(g?.directx).toMatchObject({ caminho: gpu().d3d, pastas: 1 })
      expect(g?.directx.bytes).toBeGreaterThan(2000)
      expect(g?.placa).toMatchObject({
        caminho: gpu().nvidia,
        exes: ['clancy launcher.exe'],
        compartilhadoCom: []
      })
      expect(g?.placa.bytes).toBeGreaterThanOrEqual(3000)

      const a = await m.instalador.armazenamento(['clancy', 'vodka'])
      expect(a.cachesGpu!.directxBytes).toBeGreaterThan(4000)
      expect(a.cachesGpu!.directxSobraBytes).toBeGreaterThan(2000)
      expect(a.cachesGpu!.directxSobraBytes).toBeLessThan(a.cachesGpu!.directxBytes)
      expect(a.cachesGpu!.placaBytes).toBe(g!.placa.bytes)
    })

    it('limpa, a pedido, o cache do DirectX ou o da placa do projeto', async () => {
      const p = projeto('clancy')
      const m = await montar(p, clancyV1, undefined, undefined, gpu())
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const apps = join(raiz, 'apps', 'clancy')
      const atual = await cacheD3D('atual', join(apps, 'v1.0.0', 'Clancy Launcher.exe'))
      const chrome = await cacheD3D('chrome', 'C:\\Chrome\\chrome.exe')
      const nvClancy = await cacheNvidia('11111111', 'Clancy Launcher.exe')
      const nvChrome = await cacheNvidia('22222222', 'chrome.exe')

      const d = await m.instalador.limparCacheGpu(p, 'directx')
      expect(d.liberadoBytes).toBeGreaterThan(2000)
      expect(await existe(atual)).toBe(false)
      expect(await existe(chrome)).toBe(true)
      for (const f of nvClancy) expect(await existe(f)).toBe(true)

      const n = await m.instalador.limparCacheGpu(p, 'placa')
      expect(n.liberadoBytes).toBeGreaterThanOrEqual(3000)
      for (const f of nvClancy) expect(await existe(f)).toBe(false)
      for (const f of nvChrome) expect(await existe(f)).toBe(true)
    })

    it('recusa limpar o cache da placa com o jogo de quem compartilha aberto', async () => {
      const p = projeto('clancy')
      let abertos: string[] = []
      const m = await montar(p, clancyV1, undefined, undefined, gpu())
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const nv = await cacheNvidia('11111111', 'Clancy Launcher.exe')
      const outra = join(raiz, 'apps', 'delusion', 'v1')
      await mkdir(outra, { recursive: true })
      await writeFile(join(outra, 'clancy launcher.exe'), 'x')
      await m.estado.salvar({
        projetoId: 'delusion',
        varianteId: 'padrao',
        tag: 'v1',
        pasta: outra,
        instaladoEm: '2026-12-01T00:00:00Z'
      })
      m.definirJogosAbertos((id) => abertos.includes(id))
      abertos = ['delusion']
      await expect(m.instalador.limparCacheGpu(p, 'placa')).rejects.toThrow(
        /compartilhado com delusion/
      )
      for (const f of nv) expect(await existe(f)).toBe(true)
      abertos = ['clancy']
      await expect(m.instalador.limparCacheGpu(p, 'directx')).rejects.toThrow(/Feche o jogo/)
      abertos = []
      await m.instalador.limparCacheGpu(p, 'placa')
      for (const f of nv) expect(await existe(f)).toBe(false)
    })

    it('AMD: o cache da placa é do projeto quando muda durante uma partida dele', async () => {
      const p = projeto('clancy')
      const m = await montar(p, clancyV1, undefined, undefined, gpu())
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const amd = join(raiz, 'AMD', 'DxcCache')
      await mkdir(amd, { recursive: true })
      const antigo = join(amd, 'aaaa1111.8f5fc687.7deb3888.a192641d.0.parc')
      const doJogo = [
        join(amd, 'bbbb2222.8f5fc687.7deb3888.a192641d.0.parc'),
        join(amd, 'bbbb2222.8f5fc687.a4a986a3.a192641d.1.parc')
      ]
      await writeFile(antigo, Buffer.alloc(100))
      await utimes(antigo, new Date(2026, 0, 1), new Date(2026, 0, 1))
      const inicio = Date.now()
      for (const f of doJogo) await writeFile(f, Buffer.alloc(500))
      await writeFile(join(amd, 'nao-e-cache.txt'), 'x')

      const inst = (await m.estado.obter('clancy'))!
      expect((await m.instalador.cacheGpu(inst))?.placa.bytes).toBe(0)
      await m.instalador.observarPartida('clancy', inicio, Date.now())
      const g = await m.instalador.cacheGpu(inst)
      expect(g?.placa).toMatchObject({ fabricante: 'amd', caminho: amd, bytes: 1000, exes: [] })

      // Outro projeto que alterou o mesmo grupo divide o cache.
      const outra = join(raiz, 'apps', 'delusion', 'v1')
      await mkdir(outra, { recursive: true })
      await m.estado.salvar({
        projetoId: 'delusion',
        varianteId: 'padrao',
        tag: 'v1',
        pasta: outra,
        instaladoEm: '2026-12-01T00:00:00Z'
      })
      await m.instalador.observarPartida('delusion', inicio, Date.now())
      expect((await m.instalador.cacheGpu(inst))?.placa.compartilhadoCom).toEqual(['delusion'])
      await m.estado.remover('delusion')

      await m.instalador.limparCacheGpu(p, 'placa')
      for (const f of doJogo) expect(await existe(f)).toBe(false)
      expect(await existe(antigo)).toBe(true)

      // Desinstalar esquece o que foi anotado para o projeto.
      await m.instalador.desinstalar(p, { apagarSaves: true, apagarCache: true })
      expect(await gpu().observacoes.ler()).toEqual({ delusion: expect.any(Array) })
    })

    it('sem a opção cachesGpu, não mede nada fora do launcher', async () => {
      const p = projeto('clancy')
      const m = await montar(p, clancyV1)
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      expect(await m.instalador.cacheGpu((await m.estado.obter('clancy'))!)).toBeNull()
      expect((await m.instalador.armazenamento(['clancy'])).cachesGpu).toBeUndefined()
    })

    it('sem "apagar o cache", o da placa de vídeo fica', async () => {
      const p = projeto('clancy')
      const m = await montar(p, clancyV1, undefined, undefined, gpu())
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      const nv = await cacheNvidia('11111111', 'Clancy Launcher.exe')
      await m.instalador.desinstalar(p, { apagarSaves: true })
      for (const f of nv) expect(await existe(f)).toBe(true)
    })
  })

  describe('caches e saves fora da instalação', () => {
    const env = { LOCALAPPDATA: process.env['LOCALAPPDATA'], APPDATA: process.env['APPDATA'] }
    beforeEach(() => {
      // pastaDadosBandaid() fica em raiz\LauncherVI\dados\bandaid, dentro da pasta do launcher.
      process.env['LOCALAPPDATA'] = raiz
      process.env['APPDATA'] = join(raiz, 'roaming')
    })
    afterEach(() => {
      for (const [k, v] of Object.entries(env)) {
        if (v === undefined) delete process.env[k]
        else process.env[k] = v
      }
    })

    const zipBandaid: EntradaZip[] = [
      { nome: 'bandaid/' },
      { nome: 'bandaid/bandaid-launcher.exe', dados: 'MZ' },
      { nome: 'bandaid/options.ini', dados: 'data_dir = default\ncache_dir = default\n' }
    ]
    const escrever = async (arquivo: string, dados: string) => {
      await mkdir(join(arquivo, '..'), { recursive: true })
      await writeFile(arquivo, dados)
    }

    it('Bandaid: saves externos no backup e restaurados; cache e saves apagados conforme as caixas', async () => {
      const p = projeto('bandaid')
      const m = await montar(p, [{ tag: 'v1', zip: zipBandaid }])
      const dados = join(raiz, 'LauncherVI', 'dados', 'bandaid')
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      await escrever(join(dados, 'data', 'save.dat'), 'meu save')
      await escrever(join(dados, 'cache', 'shaders', 'a.bin'), '12345')

      // Backup manual leva os saves externos (e não o cache).
      const manual = await m.instalador.backupAgora(p)
      expect(await ler(manual, 'bandaid-data', 'save.dat')).toBe('meu save')
      expect((await m.instalador.backups(p.id))[0]?.versoes).toEqual(['v1'])

      // Desinstalar com o cache marcado e os saves mantidos.
      const r1 = await m.instalador.desinstalar(p, { apagarSaves: false, apagarCache: true })
      expect(r1.cacheApagadoBytes).toBe(5)
      expect(await existe(join(dados, 'cache'))).toBe(false)
      expect(await ler(dados, 'data', 'save.dat')).toBe('meu save')
      expect(await ler(r1.backup!, 'bandaid-data', 'save.dat')).toBe('meu save')

      // Saves externos sumiram: reinstalar traz do backup.
      await rm(join(dados, 'data'), { recursive: true })
      await m.instalador.instalar(p, 'padrao')
      const re = await m.esperar()
      expect(await ler(dados, 'data', 'save.dat')).toBe('meu save')
      expect(re.avisos?.some((a) => a.includes(join(dados, 'data')))).toBe(true)

      // Saves apagados, cache desmarcado: o cache fica.
      await escrever(join(dados, 'cache', 'b.bin'), 'x')
      const r2 = await m.instalador.desinstalar(p, { apagarSaves: true, apagarCache: false })
      expect(r2.cacheApagadoBytes).toBeUndefined()
      expect(await existe(join(dados, 'data'))).toBe(false)
      expect(await existe(join(dados, 'cache', 'b.bin'))).toBe(true)
      expect(await existe(join(raiz, 'backups', 'bandaid'))).toBe(false)

      // As duas caixas: nada do Bandaid fica em dados\.
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      await escrever(join(dados, 'data', 'save.dat'), 'outro')
      await m.instalador.desinstalar(p, { apagarSaves: true, apagarCache: true })
      expect(await existe(dados)).toBe(false)
    })

    it('Bandaid com o cache do larp (cache_dir = default): o cache fica e avisa', async () => {
      const p = projeto('bandaid')
      const m = await montar(p, [{ tag: 'v1', zip: zipBandaid }])
      await m.instalador.instalar(p, 'padrao')
      const pasta = (await m.esperar()).pasta!
      await writeFile(join(pasta, 'options.ini'), 'data_dir = default\ncache_dir = default\n')
      const larp = join(raiz, 'larp', 'cache')
      await escrever(join(larp, 'a.bin'), 'x')
      const r = await m.instalador.desinstalar(p, { apagarSaves: true, apagarCache: true })
      expect(await existe(join(larp, 'a.bin'))).toBe(true)
      expect(r.cacheApagadoBytes).toBeUndefined()
      expect(r.avisos.some((a) => a.includes('larp original'))).toBe(true)
    })

    it('VODKA e Vodka Continued dividem o cache: só sai com o último', async () => {
      const p = projeto('vodka')
      const m = await montar(p, [{ tag: 'v1', zip: [{ nome: 'vodka.exe', dados: 'x' }] }])
      const cache = join(raiz, 'roaming', 'app.skuza.vodka', 'cache')
      await m.instalador.instalar(p, 'padrao')
      const pasta = (await m.esperar()).pasta!
      await escrever(join(cache, 'a.bin'), '123')
      await m.estado.salvar({
        projetoId: 'vodka-continued',
        varianteId: 'padrao',
        tag: 'vodka-continued-1.0.2',
        pasta: join(raiz, 'apps', 'vodka-continued', 'x'),
        instaladoEm: '2026-12-25T00:00:00.000Z'
      })
      // O launcher-config.json aponta para esta instalação: sem o outro projeto, o cache sairia.
      await escrever(
        join(raiz, 'roaming', 'app.skuza.vodka', 'launcher-config.json'),
        JSON.stringify({ paths: { larpExe: join(pasta, 'vodka.exe') } })
      )
      const r = await m.instalador.desinstalar(p, { apagarSaves: false, apagarCache: true })
      expect(await existe(join(cache, 'a.bin'))).toBe(true)
      expect(r.avisos.some((a) => a.includes('Vodka Continued também usa'))).toBe(true)

      await m.estado.remover('vodka-continued')
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      await m.instalador.desinstalar(p, { apagarSaves: false, apagarCache: true })
      expect(await existe(cache)).toBe(false)
    })

    it('VODKA: apaga o cache global só quando nenhuma outra instalação o usa', async () => {
      const p = projeto('vodka')
      const zip: EntradaZip[] = [{ nome: 'scripts/get-runtimes.ps1', dados: '#' }]
      const m = await montar(p, [{ tag: 'v1', zip }])
      const config = join(raiz, 'roaming', 'app.skuza.vodka')
      const cache = join(config, 'cache')
      const gravarConfig = (larpExe: string) =>
        escrever(join(config, 'launcher-config.json'), JSON.stringify({ paths: { larpExe } }))

      // O vodka-launcher passou a usar outra instalação, fora do LauncherVI: o cache fica.
      const outro = join(raiz, 'outro-vodka', 'vodka.exe')
      await escrever(outro, 'MZ')
      await gravarConfig(outro)
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      // O configure aponta o vodka-launcher para a instalação nova; o usuário trocou depois.
      await gravarConfig(outro)
      await escrever(join(cache, 'a.bin'), '123')
      const r1 = await m.instalador.desinstalar(p, { apagarSaves: false, apagarCache: true })
      expect(await existe(join(cache, 'a.bin'))).toBe(true)
      expect(r1.avisos.some((a) => a.includes(outro))).toBe(true)

      // launcher-config.json ilegível: na dúvida, fica.
      await m.instalador.instalar(p, 'padrao')
      await m.esperar()
      await writeFile(join(config, 'launcher-config.json'), '{quebrado')
      const r2 = await m.instalador.desinstalar(p, { apagarSaves: false, apagarCache: true })
      expect(await existe(join(cache, 'a.bin'))).toBe(true)
      expect(r2.avisos.some((a) => a.includes('launcher-config.json'))).toBe(true)

      // Apontando para esta instalação: sai.
      await m.instalador.instalar(p, 'padrao')
      const pasta = (await m.esperar()).pasta!
      await gravarConfig(join(pasta, 'vodka.exe'))
      const r3 = await m.instalador.desinstalar(p, { apagarSaves: false, apagarCache: true })
      expect(r3.cacheApagadoBytes).toBe(3)
      expect(await existe(cache)).toBe(false)
      expect(await existe(join(config, 'launcher-config.json'))).toBe(true)
    })
  })
})
