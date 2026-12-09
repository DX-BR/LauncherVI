import { describe, expect, it } from 'vitest'
import { carregarCatalogo } from '../catalog'
import { RELEASES_LARPCITY } from './fixtures'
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
