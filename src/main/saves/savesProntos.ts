// Saves prontos (catalog/saves-prontos.json): baixa o .zip escolhido, confere o SHA-256 do
// catálogo e devolve a pasta `saves` extraída, que entra pela mesma troca do "Importar .zip".
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { SavePronto } from '@shared/savesProntos'
import { sha256DoArquivo } from '../download/arquivos'
import { baixarArquivo } from '../download/baixar'
import { apagarPasta } from '../instalacao/pastas'
import { savesEscolhidos } from './saves'

export interface OpcoesSavePronto {
  fetch?: typeof fetch
  signal?: AbortSignal
}

/**
 * Baixa `s` em `tmp` (apagada antes) e devolve a pasta `saves` de dentro dele. Lança erro se o
 * SHA-256 não bater ou se o .zip não tiver saves; quem chama apaga `tmp` depois.
 */
export async function baixarSavePronto(
  s: SavePronto,
  tmp: string,
  op: OpcoesSavePronto = {}
): Promise<string> {
  await apagarPasta(tmp)
  await mkdir(tmp, { recursive: true })
  const zip = join(tmp, `${s.id}.zip`)
  await baixarArquivo({
    url: s.url,
    destino: zip,
    tamanho: s.tamanho,
    ...(op.fetch && { fetch: op.fetch }),
    ...(op.signal && { signal: op.signal })
  })
  const real = await sha256DoArquivo(zip)
  if (real !== s.sha256)
    throw new Error(
      `O arquivo de "${s.nome}" veio diferente do esperado (SHA-256 ${real}). Nada foi trocado.`
    )
  return savesEscolhidos(zip, join(tmp, 'extraido'))
}
