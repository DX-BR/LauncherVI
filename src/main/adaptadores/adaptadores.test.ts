import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { Instalacao } from '@shared/instalacoes'
import type { InfoAsset } from '@shared/releases'
import { definirChaveIni, serieDaVersao } from './comum'
import { adaptadorDe } from './index'
import type { VersaoNova } from './tipos'
import { componentesVodka } from './vodka'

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
    expect(modo('clancy')).toBe('por-cima')
    expect(modo('dilih')).toBe('pasta-nova')
  })
  it('VODKA define LARP_DATA_DIR na pasta da instalação', () => {
    const c = adaptadorDe('vodka').launch(join('apps', 'vodka'), 'series-s')
    expect(c.env?.['LARP_DATA_DIR']).toBe(join('apps', 'vodka', 'data'))
  })
  it('componentes do VODKA: base sempre, extras válidos sem repetir', () => {
    expect(componentesVodka(['DLSS', 'D3D12', 'xpto', 'DLSS'])).toEqual(['D3D12', 'SDL3', 'DLSS'])
  })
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
