import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Instalacao } from '@shared/instalacoes'
import { MedidorCache } from './cache'
import { medirPasta } from './pastas'

let raiz: string
beforeEach(async () => {
  raiz = await mkdtemp(join(tmpdir(), 'lvi-cache-'))
})
afterEach(async () => {
  await rm(raiz, { recursive: true, force: true })
})

async function escrever(arquivo: string, bytes: number): Promise<void> {
  await mkdir(join(arquivo, '..'), { recursive: true })
  await writeFile(arquivo, Buffer.alloc(bytes, 1))
}

describe('medirPasta', () => {
  it('soma tamanho e arquivos da árvore inteira', async () => {
    const c = join(raiz, 'cache')
    await escrever(join(c, 'shaders', 'a.bin'), 100)
    await escrever(join(c, 'shaders', 'sub', 'b.bin'), 250)
    await escrever(join(c, 'pipelines', 'c.bin'), 50)
    await mkdir(join(c, 'vazia'))
    expect(await medirPasta(c)).toEqual({ bytes: 400, arquivos: 3 })
  })

  it('pasta vazia: zero; inexistente ou arquivo: null', async () => {
    await mkdir(join(raiz, 'vazia'))
    expect(await medirPasta(join(raiz, 'vazia'))).toEqual({ bytes: 0, arquivos: 0 })
    expect(await medirPasta(join(raiz, 'nao-existe'))).toBeNull()
    await escrever(join(raiz, 'arquivo.txt'), 10)
    expect(await medirPasta(join(raiz, 'arquivo.txt'))).toBeNull()
  })

  it('não segue junção nem link que aponta para fora', async () => {
    const c = join(raiz, 'cache')
    await escrever(join(c, 'a.bin'), 10)
    const fora = join(raiz, 'saves')
    await escrever(join(fora, 'grande.sav'), 5000)
    await symlink(fora, join(c, 'juncao'), 'junction')
    expect(await medirPasta(c)).toEqual({ bytes: 10, arquivos: 1 })
  })
})

describe('MedidorCache', () => {
  const inst = (extra: Partial<Instalacao> = {}): Instalacao => ({
    projetoId: 'larpcity',
    varianteId: 'nvidia',
    tag: 'v1.3.0',
    pasta: join(raiz, 'apps', 'larpcity', 'v1.3.0'),
    instaladoEm: '2026-12-10T00:00:00.000Z',
    ...extra
  })
  const ad = {
    pastasCache: async (pasta: string) => [
      { caminho: join(pasta, 'cache'), rotulo: 'Shaders e pipelines', externa: false },
      { caminho: join(raiz, 'externo'), rotulo: 'Externo', externa: true, compartilhada: true }
    ]
  }

  it('mede as pastas declaradas e a versão anterior', async () => {
    const i = inst({ anterior: { tag: 'v1.2.6', pasta: join(raiz, 'apps', 'larpcity', 'v1.2.6') } })
    await escrever(join(i.pasta, 'cache', 'shaders', 'x.bin'), 300)
    await escrever(join(i.pasta, 'data', 'save.sav'), 7)
    await escrever(join(i.anterior!.pasta, 'bin', 'larp.exe'), 1000)
    await escrever(join(i.anterior!.pasta, 'data', 'save.sav'), 24)
    const info = await new MedidorCache().info(i, ad)
    expect(info.pastas).toEqual([
      {
        caminho: join(i.pasta, 'cache'),
        rotulo: 'Shaders e pipelines',
        externa: false,
        bytes: 300,
        arquivos: 1,
        existe: true
      },
      {
        caminho: join(raiz, 'externo'),
        rotulo: 'Externo',
        externa: true,
        compartilhada: true,
        bytes: 0,
        arquivos: 0,
        existe: false
      }
    ])
    expect(info.totalBytes).toBe(300)
    // A instalação sem o cache de dentro dela (só o save de 7 bytes).
    expect(info.instalacaoBytes).toBe(7)
    expect(info.anterior).toEqual({ tag: 'v1.2.6', pasta: i.anterior!.pasta, bytes: 1024 })
  })

  it('marca a pasta externa que o adaptador mantém ao desinstalar', async () => {
    const i = inst({ anterior: { tag: 'v1.2.6', pasta: join(raiz, 'v1.2.6') } })
    const recebidas: string[][] = []
    const info = await new MedidorCache().info(i, {
      ...ad,
      cacheFicaAoDesinstalar: async (c, pastas) => {
        recebidas.push(pastas)
        return c.externa ? 'usada por fora' : null
      }
    })
    expect(info.pastas.map((p) => p.ficaAoDesinstalar)).toEqual([undefined, true])
    // Só pergunta pelas externas, com as pastas da instalação e da anterior.
    expect(recebidas).toEqual([[i.pasta, i.anterior!.pasta]])
  })

  it('versão anterior que sumiu do disco não aparece', async () => {
    const i = inst({ anterior: { tag: 'v1.2.6', pasta: join(raiz, 'sumiu') } })
    expect((await new MedidorCache().info(i, ad)).anterior).toBeUndefined()
  })

  it('guarda por alguns minutos; forcar, outra instalação, invalidar e o prazo medem de novo', async () => {
    let t = 0
    const medir = vi.fn(async () => ({ bytes: 1, arquivos: 1 }))
    const m = new MedidorCache({ medir, agora: () => t, validadeMs: 1000 })
    const vezes = (): number => medir.mock.calls.length
    await m.info(inst(), ad)
    const base = vezes()
    await m.info(inst(), ad)
    expect(vezes()).toBe(base)
    await m.info(inst(), ad, { forcar: true })
    expect(vezes()).toBe(base * 2)
    await m.info(inst({ tag: 'v1.3.1', pasta: join(raiz, 'v1.3.1') }), ad)
    expect(vezes()).toBe(base * 3)
    m.invalidar('larpcity')
    await m.info(inst({ tag: 'v1.3.1', pasta: join(raiz, 'v1.3.1') }), ad)
    expect(vezes()).toBe(base * 4)
    t = 1000
    await m.info(inst({ tag: 'v1.3.1', pasta: join(raiz, 'v1.3.1') }), ad)
    expect(vezes()).toBe(base * 5)
  })

  it('pedidos ao mesmo tempo usam a mesma medição; erro não fica guardado', async () => {
    const medir = vi.fn(async () => ({ bytes: 1, arquivos: 1 }))
    const m = new MedidorCache({ medir })
    const [a, b] = await Promise.all([m.info(inst(), ad), m.info(inst(), ad)])
    expect(a).toBe(b)
    const falha = { pastasCache: vi.fn().mockRejectedValueOnce(new Error('x')) }
    const outro = inst({ projetoId: 'vodka' })
    await expect(m.info(outro, falha)).rejects.toThrow('x')
    falha.pastasCache.mockResolvedValue([])
    expect((await m.info(outro, falha)).pastas).toEqual([])
  })
})
