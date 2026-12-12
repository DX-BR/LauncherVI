import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  INDICE_D3D,
  apagarCachesNvidia,
  exesNaPasta,
  grupoDoArquivo,
  lerCachePlaca,
  pastasCachePlaca,
  cachesD3DDentroDe,
  cachesNvidiaDosExes,
  lerCacheNvidia,
  lerD3DSCache,
  pastaCacheNvidia,
  pastaD3DSCache
} from './cacheGpu'

let base: string
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'launchervi-cachegpu-'))
})
afterEach(() => rm(base, { recursive: true, force: true }))

/** Subpasta do D3DSCache como o Windows cria: o índice com `app_id` e um arquivo de dados. */
async function subpastaD3D(nome: string, exe: string | null, dados = 1000): Promise<string> {
  const pasta = join(base, nome)
  await mkdir(pasta, { recursive: true })
  const db = new DatabaseSync(join(pasta, INDICE_D3D))
  db.exec(`CREATE TABLE app_id (id INTEGER, exe_path TEXT, app_name TEXT, engine_name TEXT,
    app_version INTEGER, engine_version INTEGER, app_profile_version INTEGER)`)
  if (exe) db.prepare('INSERT INTO app_id (id, exe_path) VALUES (1, ?)').run(exe)
  db.close()
  await writeFile(join(pasta, 'dados_VEN_10DE.dxcache'), Buffer.alloc(dados))
  return pasta
}

describe('cache de shaders do DirectX (D3DSCache)', () => {
  it('lê o exe dono e o tamanho de cada subpasta', async () => {
    const exe = 'C:\\Users\\X\\AppData\\Local\\LauncherVI\\apps\\vodka\\v0.4.13\\vodka.exe'
    await subpastaD3D('df5e3c56915a55fd', exe, 5000)
    const [c] = await lerD3DSCache(base)
    expect(c).toMatchObject({ pasta: join(base, 'df5e3c56915a55fd'), exe })
    expect(c!.bytes).toBeGreaterThan(5000)
  })

  it('subpasta sem índice, índice corrompido ou sem linha: exe null, mas ainda medida', async () => {
    await mkdir(join(base, 'sem-indice'))
    await writeFile(join(base, 'sem-indice', 'x.dxcache'), Buffer.alloc(300))
    await mkdir(join(base, 'corrompido'))
    await writeFile(join(base, 'corrompido', INDICE_D3D), 'isto não é sqlite')
    await subpastaD3D('vazio', null)
    await writeFile(join(base, 'arquivo-solto.txt'), 'x')

    const caches = await lerD3DSCache(base)
    expect(caches.map((c) => [c.pasta.slice(base.length + 1), c.exe]).sort()).toEqual([
      ['corrompido', null],
      ['sem-indice', null],
      ['vazio', null]
    ])
    expect(caches.find((c) => c.pasta.endsWith('sem-indice'))!.bytes).toBe(300)
  })

  it('pasta do D3DSCache inexistente: lista vazia', async () => {
    expect(await lerD3DSCache(join(base, 'nao-existe'))).toEqual([])
  })

  it('separa os caches do projeto pela pasta do exe, sem diferença de maiúsculas', () => {
    const caches = [
      {
        pasta: 'a',
        exe: 'C:\\Users\\X\\AppData\\Local\\LauncherVI\\apps\\MiniXS\\v2.1.0\\MiniXS.exe',
        bytes: 1
      },
      {
        pasta: 'b',
        exe: 'C:\\Users\\X\\AppData\\Local\\LauncherVI\\apps\\minixs2\\v1\\MiniXS.exe',
        bytes: 1
      },
      { pasta: 'c', exe: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', bytes: 1 },
      { pasta: 'd', exe: null, bytes: 1 }
    ]
    const doProjeto = cachesD3DDentroDe(caches, [
      'c:\\users\\x\\appdata\\local\\launchervi\\apps\\minixs\\'
    ])
    expect(doProjeto.map((c) => c.pasta)).toEqual(['a'])
  })
})

describe('cache do driver da NVIDIA (DXCache)', () => {
  /** Índice pequeno com o nome do exe no meio de bytes binários, e um arquivo de dados grande. */
  async function programaNvidia(id: string, exe: string, dados: number): Promise<void> {
    const indice = Buffer.concat([
      Buffer.from([0, 1, 2, 0xff]),
      Buffer.from(exe, 'latin1'),
      Buffer.alloc(64)
    ])
    await writeFile(join(base, `ed01a9d9${id}.nvph`), indice)
    await writeFile(join(base, `0002a9d9${id}.nvph`), Buffer.alloc(dados))
  }

  it('agrupa os arquivos por programa e lê o nome do exe', async () => {
    await programaNvidia('e0df0272', 'vodka.exe', 5000)
    await programaNvidia('99a368bd', 'LARP.exe', 2000)
    await writeFile(join(base, 'outro-arquivo.bin'), 'x')

    const caches = (await lerCacheNvidia(base)).sort((a, b) => b.bytes - a.bytes)
    expect(caches.map((c) => [c.id, c.exe, c.arquivos.length])).toEqual([
      ['e0df0272', 'vodka.exe', 2],
      ['99a368bd', 'larp.exe', 2]
    ])
    expect(caches[0]!.bytes).toBe(5000 + 4 + 'vodka.exe'.length + 64)
  })

  it('sem índice legível: exe null, mas os arquivos e o tamanho contam', async () => {
    await writeFile(join(base, '0002a9d911111111.nvph'), Buffer.alloc(5 * 1024 * 1024))
    const [c] = await lerCacheNvidia(base)
    expect(c).toMatchObject({ id: '11111111', exe: null, bytes: 5 * 1024 * 1024 })
  })

  it('acha o cache pelo nome do exe, inclusive o compartilhado entre projetos', () => {
    const caches = [
      { id: '1', exe: 'larp.exe', arquivos: [], bytes: 1 },
      { id: '2', exe: 'vodka.exe', arquivos: [], bytes: 1 },
      { id: '3', exe: null, arquivos: [], bytes: 1 }
    ]
    expect(
      cachesNvidiaDosExes(caches, ['C:\\apps\\delusion\\v1\\bin\\LARP.EXE']).map((c) => c.id)
    ).toEqual(['1'])
  })
})

it('pastas padrão ficam no LOCALAPPDATA', () => {
  expect(pastaD3DSCache('C:\\L')).toBe(join('C:\\L', 'D3DSCache'))
  expect(pastaCacheNvidia('C:\\L')).toBe(join('C:\\L', 'NVIDIA', 'DXCache'))
})

describe('limpeza', () => {
  it('exesNaPasta acha os exes até a profundidade pedida, em minúsculas', async () => {
    await mkdir(join(base, 'bin', 'a', 'b'), { recursive: true })
    await writeFile(join(base, 'Launcher.EXE'), '')
    await writeFile(join(base, 'bin', 'larp.exe'), '')
    await writeFile(join(base, 'bin', 'a', 'b', 'fundo.exe'), '')
    await writeFile(join(base, 'leia.txt'), '')
    expect((await exesNaPasta(base)).sort()).toEqual(['larp.exe', 'launcher.exe'])
    expect(await exesNaPasta(join(base, 'nao-existe'))).toEqual([])
  })

  it('apagarCachesNvidia não sai da pasta do cache', async () => {
    const dentro = join(base, 'nv', 'a.nvph')
    const fora = join(base, 'fora.nvph')
    await mkdir(join(base, 'nv'))
    await writeFile(dentro, Buffer.alloc(10))
    await writeFile(fora, Buffer.alloc(10))
    const r = await apagarCachesNvidia(
      [{ id: 'x', exe: 'a.exe', arquivos: [dentro, fora], bytes: 20 }],
      join(base, 'nv')
    )
    expect(r).toMatchObject({ apagados: [dentro], bytes: 10 })
    expect(await lerCacheNvidia(base)).toEqual([])
  })
})

describe('cache da placa de qualquer fabricante', () => {
  it('agrupa os arquivos .parc da AMD pelo primeiro hash do nome', async () => {
    const amd = join(base, 'AMD', 'DxCache')
    await mkdir(amd, { recursive: true })
    await writeFile(
      join(amd, '1b73abb1e6570da1.8879467f07de4b11.7b1f799a.dad1858.0.parc'),
      Buffer.alloc(10)
    )
    await writeFile(
      join(amd, '1b73abb1e6570da1.8879467f07de4b11.7b1f799a.dad1858.1.parc'),
      Buffer.alloc(20)
    )
    await writeFile(
      join(amd, '3858bca7583c6117.8879467f07de4b11.7b1f799a.dad1858.0.parc'),
      Buffer.alloc(5)
    )
    const caches = await lerCachePlaca([{ fabricante: 'amd', pasta: amd }])
    expect(caches.map((c) => [c.id, c.bytes, c.arquivos.length, c.exe]).sort()).toEqual([
      ['1b73abb1e6570da1', 30, 2, null],
      ['3858bca7583c6117', 5, 1, null]
    ])
  })

  it('grupos: AMD pelo hash, Intel pelo arquivo, NVIDIA pelos 8 últimos hex', () => {
    expect(grupoDoArquivo('amd', '6B93.8f.a1.0.parc')).toBe('6b93')
    expect(grupoDoArquivo('amd', 'leia.txt')).toBeNull()
    expect(grupoDoArquivo('intel', 'Jogo_ABC.bin')).toBe('jogo_abc.bin')
    expect(grupoDoArquivo('nvidia', '0002a9d9e0df0272.nvph')).toBe('e0df0272')
  })

  it('pastas dos drivers no Local e no LocalLow', () => {
    const p = pastasCachePlaca('C:\\U\\AppData\\Local')
    expect(p).toContainEqual({
      fabricante: 'amd',
      pasta: join('C:\\U\\AppData\\Local', 'AMD', 'DxcCache')
    })
    expect(p).toContainEqual({
      fabricante: 'intel',
      pasta: join('C:\\U\\AppData\\LocalLow', 'Intel', 'ShaderCache')
    })
  })
})
