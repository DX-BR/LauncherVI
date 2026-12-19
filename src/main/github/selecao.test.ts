import { describe, expect, it } from 'vitest'
import { carregarCatalogo } from '../catalog'
import type { Variante } from '@shared/catalog'
import { RELEASES_LARPCITY, asset, release } from './fixtures'
import { selecionarPartes } from './partes'
import { escolherRelease } from './selecao'

const larpcity = carregarCatalogo().projetos.find((p) => p.id === 'larpcity')!
const variante = (id: string) => larpcity.variantes.find((v) => v.id === id)!

describe('escolherRelease (LarpCity)', () => {
  it('sem versões de teste, pega a estável mais nova com o pacote completo', () => {
    const e = escolherRelease(RELEASES_LARPCITY, variante('nvidia'), false)
    expect(e?.release.tag).toBe('v1.3.0')
    expect(e?.asset.nome).toBe('larp-v1.3.0-windows-FULL.zip')
    expect(e?.assetAtualizacao?.nome).toBe('larp-v1.3.0-windows-UPDATE.zip')
  })

  it('com versões de teste, pula a release que só tem UPDATE', () => {
    const e = escolherRelease(RELEASES_LARPCITY, variante('nvidia'), true)
    expect(e?.release.tag).toBe('v1.3.1-rc.2')
    expect(e?.asset.nome).toBe('larp-v1.3.1-rc.2-windows-FULL.zip')
  })

  it('AMD acha o pacote AMD dentro da release estável', () => {
    const e = escolherRelease(RELEASES_LARPCITY, variante('amd'), true)
    expect(e?.release.tag).toBe('v1.3.0')
    expect(e?.asset.nome).toBe('larp-v1.3.0-amd-windows-amd-FULL.zip')
  })

  it('Intel Arc só existe em teste', () => {
    expect(escolherRelease(RELEASES_LARPCITY, variante('arc'), false)).toBeNull()
    expect(escolherRelease(RELEASES_LARPCITY, variante('arc'), true)?.release.tag).toBe(
      'v1.3.1-arc-rc.2'
    )
  })

  it('não depende da ordem em que a API devolve as releases', () => {
    const invertidas = [...RELEASES_LARPCITY].reverse()
    expect(escolherRelease(invertidas, variante('nvidia'), false)?.release.tag).toBe('v1.3.0')
  })

  it('sem nenhuma release compatível, devolve null', () => {
    expect(escolherRelease([], variante('nvidia'), true)).toBeNull()
  })
})

describe('variante em partes', () => {
  const ZIP = 'vb-v2.6.0-windows.zip'
  const v: Variante = { id: 'x', nome: 'X', partes: '^vb-.*\\.zip\\.\\d{3}$' }
  const re = new RegExp(v.partes!)
  const nomes = (n: number[]) => n.map((i) => `${ZIP}.${String(i).padStart(3, '0')}`)
  const rel = (n: number[], data = '2026-12-18T00:00:00Z') =>
    release('v2.6.0', data, false, [...nomes(n), 'SHA256SUMS.txt'])
  const sim = () => true

  it('junta as partes em ordem numérica, mesmo vindo embaralhadas', () => {
    const r = rel([3, 1, 4, 2])
    expect(selecionarPartes(r.assets, re)?.map((a) => a.nome)).toEqual(nomes([1, 2, 3, 4]))
    const e = escolherRelease([r], v, false, sim, sim)
    expect(e?.partes?.map((a) => a.nome)).toEqual(nomes([1, 2, 3, 4]))
    expect(e?.asset.nome).toBe(nomes([1])[0])
  })

  it('parte faltando ou numeração com buraco: a versão não é oferecida', () => {
    expect(escolherRelease([rel([1, 2, 4])], v, false, sim, sim)).toBeNull()
    expect(escolherRelease([rel([2, 3, 4])], v, false, sim, sim)).toBeNull()
  })

  it('partes de zips diferentes ou sem número não valem', () => {
    const r = rel([1, 2])
    r.assets[1] = asset('outro.zip.002')
    expect(selecionarPartes(r.assets, /\.zip\.\d{3}$/)).toBeNull()
    expect(selecionarPartes([asset('a.zip.part1')], /a\.zip/)).toBeNull()
  })

  it('sem hash de alguma parte ou do zip inteiro, cai para a release anterior', () => {
    const nova = rel([1, 2, 3], '2026-12-19T00:00:00Z')
    nova.tag = 'v2.7.0'
    const velha = rel([1, 2, 3])
    const semParte3 = (r: { tag: string }, a: { nome: string }) =>
      !(r.tag === 'v2.7.0' && a.nome.endsWith('.003'))
    expect(escolherRelease([nova, velha], v, false, semParte3, sim)?.release.tag).toBe('v2.6.0')
    const semZip = (r: { tag: string }) => r.tag !== 'v2.7.0'
    expect(escolherRelease([nova, velha], v, false, sim, semZip)?.release.tag).toBe('v2.6.0')
    expect(escolherRelease([velha], v, false)).toBeNull()
  })
})
