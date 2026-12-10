import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import { adaptadorDe } from '../adaptadores'
import type { PastaCache } from '../adaptadores/tipos'
import { carregarCatalogo } from '../catalog'
import type { GerenciadorDownloads } from '../download/gerenciador'
import { esvaziarPasta, limparPastasCache, motivoRecusa, type LimitesCache } from './cache'
import { ArmazemEstado } from './estado'
import { Instalador } from './instalador'
import { existe } from './pastas'

let raiz: string
beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'lvi-limpar-'))
})
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

async function escrever(arquivo: string, bytes: number): Promise<void> {
  await mkdir(join(arquivo, '..'), { recursive: true })
  await writeFile(arquivo, Buffer.alloc(bytes, 1))
}

describe('motivoRecusa', () => {
  const inst = 'C:\\LauncherVI\\apps\\larpcity\\v1.3.0'
  const limites: LimitesCache = {
    instalacao: inst,
    protegidas: ['C:\\LauncherVI', 'C:\\Users\\Eu', 'C:\\Users\\Eu\\AppData\\Local'],
    foraDe: ['C:\\LauncherVI\\backups', 'D:\\Jogo', 'C:\\LauncherVI\\apps\\larpcity\\v1.2.0']
  }
  const interna = (caminho: string): PastaCache => ({ caminho, rotulo: 'Cache', externa: false })
  const externa = (caminho: string): PastaCache => ({ caminho, rotulo: 'Cache', externa: true })

  it('aceita o cache dentro da instalação, sem diferença de maiúsculas', () => {
    expect(motivoRecusa(interna(`${inst}\\cache`), limites)).toBeNull()
    expect(
      motivoRecusa(interna('c:\\launchervi\\APPS\\larpcity\\v1.3.0\\Cache\\'), limites)
    ).toBeNull()
    expect(motivoRecusa(interna(`${inst}\\data\\cache`), limites)).toBeNull()
  })

  it('aceita a pasta externa com "cache" no nome', () => {
    expect(motivoRecusa(externa('C:\\Users\\Eu\\AppData\\Local\\larp\\cache'), limites)).toBeNull()
    expect(motivoRecusa(externa('C:\\LauncherVI\\dados\\bandaid\\cache'), limites)).toBeNull()
  })

  it('recusa caminho relativo, com "..", raiz e fora da instalação', () => {
    expect(motivoRecusa(interna('apps\\cache'), limites)).toMatch(/absoluto/)
    expect(motivoRecusa(interna(`${inst}\\cache\\..\\..\\v1.2.0`), limites)).toMatch(/\.\./)
    expect(motivoRecusa(interna(`${inst}/cache/../data`), limites)).toMatch(/\.\./)
    expect(motivoRecusa(externa('C:\\'), limites)).toMatch(/raiz/)
    expect(motivoRecusa(externa('d:'), limites)).toMatch(/absoluto|raiz/)
    expect(motivoRecusa(interna('C:\\Outra\\cache'), limites)).toMatch(/dentro da instalação/)
  })

  it('recusa a instalação, data\\ inteira, a pasta do jogo, os backups e o que os contém', () => {
    expect(motivoRecusa(interna(inst), limites)).toMatch(/é ou contém/)
    expect(motivoRecusa(interna(`${inst.toUpperCase()}\\`), limites)).toMatch(/é ou contém/)
    expect(motivoRecusa(interna(`${inst}\\DATA`), limites)).toMatch(/é ou contém/)
    expect(motivoRecusa(externa('C:\\LauncherVI\\apps'), limites)).toMatch(/é ou contém/)
    expect(motivoRecusa(externa('D:\\Jogo'), limites)).toMatch(/é ou contém/)
    expect(motivoRecusa(externa('D:\\Jogo\\cache'), limites)).toMatch(/dentro de D:\\Jogo/)
    expect(motivoRecusa(externa('C:\\LauncherVI\\backups\\cache'), limites)).toMatch(/dentro de/)
    expect(motivoRecusa(externa('C:\\LauncherVI\\apps\\larpcity\\v1.2.0\\cache'), limites)).toMatch(
      /dentro de/
    )
    expect(motivoRecusa(externa('C:\\Users\\Eu'), limites)).toMatch(/é ou contém/)
  })

  it('recusa pasta externa sem "cache" no nome (pode vir da configuração do usuário)', () => {
    expect(motivoRecusa(externa('E:\\Jogos'), limites)).toMatch(/"cache" no nome/)
  })
})

describe('esvaziarPasta', () => {
  it('apaga os arquivos e subpastas, mantém a pasta e soma o liberado', async () => {
    const c = join(raiz, 'cache')
    await escrever(join(c, 'shaders', 'a.bin'), 100)
    await escrever(join(c, 'pipelines', 'sub', 'b.bin'), 50)
    await escrever(join(c, 'c.bin'), 7)
    expect(await esvaziarPasta(c)).toEqual({ bytes: 157, arquivos: 3, emUso: [] })
    expect(await readdir(c)).toEqual([])
  })

  it('pula o arquivo em uso, avisa e continua', async () => {
    const c = join(raiz, 'cache')
    await escrever(join(c, 'shaders', 'travado.bin'), 100)
    await escrever(join(c, 'shaders', 'livre.bin'), 30)
    await escrever(join(c, 'outro.bin'), 5)
    const remover = vi.fn(async (p: string) => {
      if (p.endsWith('travado.bin'))
        throw Object.assign(new Error('EBUSY: resource busy or locked'), { code: 'EBUSY' })
      const { unlink } = await import('node:fs/promises')
      await unlink(p)
    })
    const r = await esvaziarPasta(c, remover)
    expect(r).toEqual({ bytes: 35, arquivos: 2, emUso: [join('shaders', 'travado.bin')] })
    expect(await readdir(c)).toEqual(['shaders'])
    expect(await readdir(join(c, 'shaders'))).toEqual(['travado.bin'])
  })

  it('tira a junção de dentro sem tocar no destino dela', async () => {
    const fora = join(raiz, 'saves')
    await escrever(join(fora, 'save.dat'), 40)
    const c = join(raiz, 'cache')
    await escrever(join(c, 'a.bin'), 10)
    await symlink(fora, join(c, 'link'), 'junction')
    expect(await esvaziarPasta(c)).toEqual({ bytes: 10, arquivos: 1, emUso: [] })
    expect(await readdir(c)).toEqual([])
    expect(await readFile(join(fora, 'save.dat'))).toHaveLength(40)
  })
})

describe('limparPastasCache', () => {
  const montar = async () => {
    const inst = join(raiz, 'apps', 'clancy', 'v1.6.2')
    await escrever(join(inst, 'cache', 'shaders', 'a.bin'), 100)
    await escrever(join(inst, 'data', '7952987A', 'save.dat'), 20)
    const ext = join(raiz, 'externa', 'cache')
    await escrever(join(ext, 'x.bin'), 30)
    const declaradas: PastaCache[] = [
      { caminho: join(inst, 'cache'), rotulo: 'Shaders e pipelines', externa: false },
      { caminho: ext, rotulo: 'Cache externo', externa: true },
      { caminho: join(raiz, 'nao-existe', 'cache'), rotulo: 'Sumiu', externa: true }
    ]
    const limites: LimitesCache = { instalacao: inst, protegidas: [raiz], foraDe: [] }
    return { inst, ext, declaradas, limites }
  }

  it('sem caminhos limpa todas, mantém as pastas e não toca nos saves', async () => {
    const { inst, ext, declaradas, limites } = await montar()
    const r = await limparPastasCache({ declaradas, limites })
    expect(r.liberadoBytes).toBe(130)
    expect(r.avisos).toEqual([])
    expect(r.pastas.map((p) => [p.rotulo, p.arquivos, p.liberadoBytes])).toEqual([
      ['Shaders e pipelines', 1, 100],
      ['Cache externo', 1, 30]
    ])
    expect(await readdir(join(inst, 'cache'))).toEqual([])
    expect(await readdir(ext)).toEqual([])
    expect(await readFile(join(inst, 'data', '7952987A', 'save.dat'))).toHaveLength(20)
  })

  it('com caminhos limpa só as escolhidas (sem diferença de maiúsculas)', async () => {
    const { inst, ext, declaradas, limites } = await montar()
    const r = await limparPastasCache({ declaradas, limites, caminhos: [ext.toUpperCase()] })
    expect(r.liberadoBytes).toBe(30)
    expect(await existe(join(inst, 'cache', 'shaders', 'a.bin'))).toBe(true)
  })

  it('recusa caminho que o adaptador não declarou, antes de apagar qualquer coisa', async () => {
    const { inst, ext, declaradas, limites } = await montar()
    await expect(
      limparPastasCache({ declaradas, limites, caminhos: [ext, join(inst, 'data')] })
    ).rejects.toThrow(/não é uma pasta de cache/)
    await expect(limparPastasCache({ declaradas, limites, caminhos: [] })).rejects.toThrow(
      /Nenhuma/
    )
    expect(await existe(join(ext, 'x.bin'))).toBe(true)
  })

  it('recusa o cache que é uma junção apontando para fora da instalação', async () => {
    const { inst, declaradas, limites } = await montar()
    const fora = join(raiz, 'outra-coisa')
    await escrever(join(fora, 'importante.dat'), 10)
    await rm(join(inst, 'cache'), { recursive: true })
    await symlink(fora, join(inst, 'cache'), 'junction')
    await expect(limparPastasCache({ declaradas, limites })).rejects.toThrow(
      /não fica dentro da instalação/
    )
    expect(await existe(join(fora, 'importante.dat'))).toBe(true)
  })

  it('recusa a declaração perigosa (data\\ inteira) sem apagar nada', async () => {
    const { inst, declaradas, limites } = await montar()
    const ruins = [...declaradas, { caminho: join(inst, 'data'), rotulo: 'x', externa: false }]
    await expect(limparPastasCache({ declaradas: ruins, limites })).rejects.toThrow(/é ou contém/)
    expect(await existe(join(inst, 'cache', 'shaders', 'a.bin'))).toBe(true)
  })
})

describe('Instalador.limparCache', () => {
  const projeto = (id: string): Projeto => carregarCatalogo().projetos.find((p) => p.id === id)!

  const montar = async (op: { abertos?: string[]; jogoAberto?: boolean } = {}) => {
    const estado = new ArmazemEstado(join(raiz, 'state.json'))
    const pasta = join(raiz, 'apps', 'larpcity', 'v1.3.0')
    await escrever(join(pasta, 'cache', 'shaders', 'a.bin'), 100)
    await escrever(join(pasta, 'data', '7952987A', 'save.dat'), 20)
    const inst: Instalacao = {
      projetoId: 'larpcity',
      varianteId: 'nvidia',
      tag: 'v1.3.0',
      pasta,
      instaladoEm: '2026-12-10T00:00:00.000Z'
    }
    await estado.salvar(inst)
    const linhas: string[] = []
    const instalador = new Instalador({
      pastaLocal: raiz,
      estado,
      downloads: { listar: () => [] } as unknown as GerenciadorDownloads,
      adaptador: (x) => adaptadorDe(x.adaptador),
      resumir: () => Promise.reject(new Error('sem rede')),
      pastaJogo: async () => null,
      executar: () => Promise.reject(new Error('sem executar')),
      processosNaPasta: async () => op.abertos ?? [],
      jogoAberto: () => op.jogoAberto ?? false,
      registrar: (l) => linhas.push(l)
    })
    return { instalador, pasta, linhas }
  }

  it('limpa o cache, mantém a pasta e os saves e registra no log', async () => {
    const { instalador, pasta, linhas } = await montar()
    const r = await instalador.limparCache(projeto('larpcity'))
    expect(r.liberadoBytes).toBe(100)
    expect(await readdir(join(pasta, 'cache'))).toEqual([])
    expect(await existe(join(pasta, 'data', '7952987A', 'save.dat'))).toBe(true)
    expect(linhas).toHaveLength(1)
    expect(linhas[0]).toMatch(/Cache de LarpCity \(v1\.3\.0\) limpo/)
  })

  it('recusa com o jogo aberto pelo launcher ou por fora', async () => {
    const a = await montar({ jogoAberto: true })
    await expect(a.instalador.limparCache(projeto('larpcity'))).rejects.toThrow(/Feche o jogo/)
    expect(await existe(join(a.pasta, 'cache', 'shaders', 'a.bin'))).toBe(true)
    const b = await montar({ abertos: ['xenia_canary.exe'] })
    await expect(b.instalador.limparCache(projeto('larpcity'))).rejects.toThrow(/xenia_canary/)
    expect(await existe(join(b.pasta, 'cache', 'shaders', 'a.bin'))).toBe(true)
  })

  it('recusa com outra operação em andamento no projeto', async () => {
    const { instalador } = await montar()
    const primeira = instalador.limparCache(projeto('larpcity'))
    await expect(instalador.limparCache(projeto('larpcity'))).rejects.toThrow(/em andamento/)
    expect(instalador.emOperacao('larpcity')).toBe(true)
    await primeira
    expect(instalador.emOperacao('larpcity')).toBe(false)
  })

  it('recusa projeto não instalado', async () => {
    const { instalador } = await montar()
    await expect(instalador.limparCache(projeto('delusion'))).rejects.toThrow(/não está instalado/)
  })
})
