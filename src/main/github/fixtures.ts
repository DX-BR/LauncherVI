// Releases de teste baseadas nas reais (09/12/2026), em ordem embaralhada de propósito.
import type { ReleaseGh } from '@shared/releases'

const asset = (nome: string, digest: string | null = `sha256:${'0'.repeat(64)}`) => ({
  nome,
  tamanho: 1000,
  url: `https://github.com/x/y/releases/download/t/${nome}`,
  digest
})

const release = (
  tag: string,
  publicadoEm: string,
  preRelease: boolean,
  nomes: string[]
): ReleaseGh => ({
  tag,
  nome: tag,
  preRelease,
  publicadoEm,
  notas: `Notas da ${tag}`,
  url: `https://github.com/x/y/releases/tag/${tag}`,
  assets: nomes.map((n) => asset(n))
})

export const RELEASES_LARPCITY: ReleaseGh[] = [
  release('v1.3.0', '2026-12-09T01:12:27Z', false, [
    'larp-v1.3.0-amd-windows-amd-FULL.zip',
    'larp-v1.3.0-amd-windows-amd-UPDATE.zip',
    'larp-v1.3.0-linux-linux-FULL.zip',
    'larp-v1.3.0-windows-FULL.zip',
    'larp-v1.3.0-windows-UPDATE.zip'
  ]),
  // Release de teste só com o pacote de atualização (sem FULL).
  release('v1.3.1-rc.3-test1', '2026-12-09T16:05:28Z', true, [
    'larp-v1.3.1-rc.3-test1-windows-nvidia-UPDATE.zip',
    'SHA256SUMS.txt'
  ]),
  release('v1.3.1-rc.2', '2026-12-09T14:00:00Z', true, [
    'larp-v1.3.1-rc.2-windows-FULL.zip',
    'larp-v1.3.1-rc.2-windows-UPDATE.zip',
    'SHA256SUMS.txt'
  ]),
  release('v1.3.1-arc-rc.2', '2026-12-09T15:11:24Z', true, [
    'larp-v1.3.1-arc-rc.2-windows-arc-FULL.zip',
    'larp-v1.3.1-arc-rc.2-windows-arc-UPDATE.zip',
    'SHA256SUMS.txt'
  ]),
  release('v1.2.9', '2026-12-07T10:00:00Z', false, ['larp-v1.2.9-windows-FULL.zip'])
]

export { asset, release }
