import { describe, expect, it, vi } from 'vitest'
import type { ReleaseGh } from '@shared/releases'
import { carregarCatalogo } from './catalog'
import type { ClienteGitHub } from './github/cliente'
import { RELEASES_LARPCITY, asset, release } from './github/fixtures'
import { resumirProjeto } from './releases'

const projeto = (id: string) => carregarCatalogo().projetos.find((p) => p.id === id)!

function clienteFalso(releases: ReleaseGh[], hashes = new Map<string, string>()) {
  return {
    listarReleases: vi.fn().mockResolvedValue({
      releases,
      origem: 'rede',
      buscadoEm: '2026-12-09T20:00:00.000Z'
    }),
    hashesDoArquivo: vi.fn().mockResolvedValue(hashes)
  } as unknown as ClienteGitHub & { hashesDoArquivo: ReturnType<typeof vi.fn> }
}

describe('resumirProjeto', () => {
  it('monta uma linha por variante e marca o que só existe em teste', async () => {
    const r = await resumirProjeto(clienteFalso(RELEASES_LARPCITY), projeto('larpcity'), false)

    expect(r.incluirPreRelease).toBe(false)
    expect(r.variantes.map((v) => [v.varianteId, v.versao?.tag ?? null])).toEqual([
      ['nvidia', 'v1.3.0'],
      ['amd', 'v1.3.0'],
      ['arc', null]
    ])
    expect(r.variantes[2]?.soEmTeste).toBe(true)
    expect(r.variantes[0]?.asset).toMatchObject({
      nome: 'larp-v1.3.0-windows-FULL.zip',
      sha256: '0'.repeat(64),
      fonteHash: 'api'
    })
    expect(r.variantes[0]?.assetAtualizacao?.nome).toBe('larp-v1.3.0-windows-UPDATE.zip')
  })

  it('sem digest na API, usa o arquivo de hashes da release', async () => {
    const semDigest = release('v0.4.13', '2026-12-09T19:17:35Z', false, [])
    semDigest.assets = [asset('vodka-win64.zip', null), asset('SHA256SUMS.txt', null)]
    const cliente = clienteFalso([semDigest], new Map([['vodka-win64.zip', 'f'.repeat(64)]]))

    const r = await resumirProjeto(cliente, projeto('vodka'), false)
    expect(r.variantes[0]?.asset).toMatchObject({ sha256: 'f'.repeat(64), fonteHash: 'arquivo' })
    expect(cliente.hashesDoArquivo).toHaveBeenCalledWith(
      'skuza-oss/vodka',
      expect.stringMatching(/SHA256SUMS\.txt$/)
    )
  })

  it('sem digest e sem arquivo de hashes, deixa o hash vazio', async () => {
    const semDigest = release('v1.2.4.3', '2026-12-09T05:46:49Z', false, [])
    semDigest.assets = [asset('Larp-dilih-1.2.4.3.zip', null)]

    const r = await resumirProjeto(clienteFalso([semDigest]), projeto('dilih'), false)
    expect(r.variantes[0]?.asset).toMatchObject({ sha256: null, fonteHash: null })
  })
})
