import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import { adaptadorDe } from '../adaptadores'
import { carregarCatalogo } from '../catalog'
import { ConfigJogo, type OpcoesConfigJogo } from './configJogo'

const projeto = (id: string): Projeto => {
  const p = carregarCatalogo().projetos.find((x) => x.id === id)
  if (!p) throw new Error(id)
  return p
}

let base: string
let pastaInst: string
let ini: string
let jogando: boolean
let notificados: string[]

const ORIGINAL =
  '; Upscaler. What upscales.\n; Values: default, off, dlss, fsr. Takes effect at once.\nupscaler = default\n\n[picture]\ntexture_detail = full\nfoo = bar\n'

function criar(extra: Partial<OpcoesConfigJogo> = {}): ConfigJogo {
  return new ConfigJogo({
    pastaLocal: join(base, 'local'),
    adaptador: (p) => adaptadorDe(p.adaptador),
    instalacao: async (id): Promise<Instalacao | null> =>
      id === 'larpcity'
        ? { projetoId: id, varianteId: 'nvidia', tag: 'v1', pasta: pastaInst, instaladoEm: '' }
        : null,
    jogando: () => jogando,
    notificar: (id) => notificados.push(id),
    ...extra
  })
}

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'lvi-config-jogo-'))
  pastaInst = join(base, 'apps', 'larpcity')
  ini = join(pastaInst, 'data', '7952987A', 'settings.ini')
  await mkdir(join(pastaInst, 'data', '7952987A'), { recursive: true })
  await writeFile(ini, ORIGINAL)
  jogando = false
  notificados = []
})

afterEach(async () => {
  await rm(base, { recursive: true, force: true })
})

describe('ConfigJogo', () => {
  it('só os projetos sem launcher próprio para isso têm settings.ini pelo LauncherVI', async () => {
    const c = criar()
    const ids = carregarCatalogo()
      .projetos.filter((p) => c.suportado(p))
      .map((p) => p.id)
    expect(ids).not.toContain('clancy')
    expect(ids).not.toContain('vodka')
    expect(ids).toContain('larpcity')
    expect(ids).toContain('bandaid')
    expect(ids).toContain('minixs')
    // Não instalado: sem informação.
    expect(await c.info(projeto('bandaid'))).toBeNull()
  })

  it('lê com anotação do arquivo e da referência', async () => {
    const info = await criar().info(projeto('larpcity'))
    expect(info).toMatchObject({ caminho: ini, existe: true, jogando: false, backup: null })
    const op = info!.secoes.flatMap((s) => s.opcoes)
    expect(op.find((o) => o.chave === 'upscaler')?.anotacao).toBe('arquivo')
    expect(op.find((o) => o.chave === 'texture_detail')?.anotacao).toBe('referencia')
    expect(op.find((o) => o.chave === 'foo')?.anotacao).toBeNull()
  })

  it('arquivo que ainda não existe', async () => {
    await rm(ini)
    const c = criar()
    expect(await c.info(projeto('larpcity'))).toMatchObject({ existe: false, secoes: [] })
    const r = await c.gravar(projeto('larpcity'), [
      { secao: null, chave: 'upscaler', valor: 'dlss' }
    ])
    expect(r.ok).toBe(false)
  })

  it('grava só a linha e recusa chave ou valor inválido', async () => {
    const c = criar()
    const r = await c.gravar(projeto('larpcity'), [
      { secao: null, chave: 'upscaler', valor: 'dlss' }
    ])
    expect(r).toMatchObject({ ok: true, adiado: false })
    expect(await readFile(ini, 'utf8')).toBe(
      ORIGINAL.replace('upscaler = default', 'upscaler = dlss')
    )

    expect(
      (await c.gravar(projeto('larpcity'), [{ secao: null, chave: 'upscaler', valor: 'xess' }])).ok
    ).toBe(false)
    expect(
      (await c.gravar(projeto('larpcity'), [{ secao: 'picture', chave: 'nao_existe', valor: '1' }]))
        .ok
    ).toBe(false)
    expect(
      (await c.gravar(projeto('larpcity'), [{ secao: 'picture', chave: 'foo', valor: 'a;b' }])).ok
    ).toBe(false)
    expect(await readFile(ini, 'utf8')).toBe(
      ORIGINAL.replace('upscaler = default', 'upscaler = dlss')
    )
  })

  it('com o jogo aberto guarda e grava quando ele fecha', async () => {
    const c = criar()
    jogando = true
    const r = await c.gravar(projeto('larpcity'), [
      { secao: 'picture', chave: 'texture_detail', valor: '1 level down' }
    ])
    expect(r).toMatchObject({ ok: true, adiado: true })
    if (r.ok) expect(r.info?.pendentes).toHaveLength(1)
    // Enquanto isso o jogo regrava o arquivo (menu F10).
    await writeFile(ini, ORIGINAL.replace('foo = bar', 'foo = baz'))
    await c.aoFecharJogo('larpcity')
    expect(notificados).toEqual([])

    jogando = false
    await c.aoFecharJogo('larpcity')
    expect(await readFile(ini, 'utf8')).toBe(
      ORIGINAL.replace('foo = bar', 'foo = baz').replace(
        'texture_detail = full',
        'texture_detail = 1 level down'
      )
    )
    expect(notificados).toEqual(['larpcity'])
    expect((await c.info(projeto('larpcity')))?.pendentes).toEqual([])
  })

  it('descarta o que estava guardado', async () => {
    const c = criar()
    jogando = true
    await c.gravar(projeto('larpcity'), [{ secao: null, chave: 'upscaler', valor: 'fsr' }])
    expect((await c.descartarPendentes(projeto('larpcity')))?.pendentes).toEqual([])
    jogando = false
    await c.aoFecharJogo('larpcity')
    expect(await readFile(ini, 'utf8')).toBe(ORIGINAL)
  })

  it('preset faz backup e desfazer volta o arquivo', async () => {
    const registrar = vi.fn()
    const c = criar({ registrar })
    const r = await c.gravar(
      projeto('larpcity'),
      [{ secao: 'picture', chave: 'texture_detail', valor: '2 levels down' }],
      'desempenho'
    )
    expect(r.ok && r.info?.backup?.preset).toBe('desempenho')
    expect(await readFile(ini, 'utf8')).toContain('texture_detail = 2 levels down')

    jogando = true
    expect((await c.desfazer(projeto('larpcity'))).ok).toBe(false)
    jogando = false
    const d = await c.desfazer(projeto('larpcity'))
    expect(d).toMatchObject({ ok: true })
    expect(d.ok && d.info?.backup).toBeNull()
    expect(await readFile(ini, 'utf8')).toBe(ORIGINAL)
    expect((await c.desfazer(projeto('larpcity'))).ok).toBe(false)
    expect(registrar).toHaveBeenCalled()
  })

  it('backup de outra pasta (outra versão) não aparece', async () => {
    const c = criar()
    await c.gravar(
      projeto('larpcity'),
      [{ secao: null, chave: 'upscaler', valor: 'off' }],
      'qualidade'
    )
    const outra = criar({
      instalacao: async (id) => ({
        projetoId: id,
        varianteId: 'nvidia',
        tag: 'v2',
        pasta: join(base, 'apps', 'larpcity-v2'),
        instaladoEm: ''
      })
    })
    expect((await outra.info(projeto('larpcity')))?.backup).toBeNull()
    expect((await outra.desfazer(projeto('larpcity'))).ok).toBe(false)
  })

  it('preset com o jogo aberto faz o backup na hora de gravar', async () => {
    const c = criar()
    jogando = true
    await c.gravar(
      projeto('larpcity'),
      [{ secao: null, chave: 'upscaler', valor: 'dlss' }],
      'equilibrado'
    )
    expect((await c.info(projeto('larpcity')))?.backup).toBeNull()
    jogando = false
    await c.aoFecharJogo('larpcity')
    expect((await c.info(projeto('larpcity')))?.backup?.preset).toBe('equilibrado')
    await c.desfazer(projeto('larpcity'))
    expect(await readFile(ini, 'utf8')).toBe(ORIGINAL)
  })

  it('grava os guardados quando o launcher fecha', async () => {
    const c = criar()
    jogando = true
    await c.gravar(projeto('larpcity'), [{ secao: null, chave: 'upscaler', valor: 'fsr' }])
    await c.gravarTodosPendentes()
    expect(await readFile(ini, 'utf8')).toContain('upscaler = fsr')
  })
})
