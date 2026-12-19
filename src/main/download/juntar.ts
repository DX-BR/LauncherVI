import { createReadStream, createWriteStream } from 'node:fs'
import { rename, rm } from 'node:fs/promises'
import { finished } from 'node:stream/promises'

/**
 * Junta as partes (em ordem) num arquivo só. Escreve em `<destino>.juntando` e só renomeia no
 * fim, então um corte no meio nunca deixa um zip incompleto com o nome definitivo. Se falhar ou
 * for abortado, o arquivo parcial é apagado.
 */
export async function juntarPartes(
  partes: string[],
  destino: string,
  { signal, onProgresso }: { signal?: AbortSignal; onProgresso?: (feito: number) => void } = {}
): Promise<void> {
  const parcial = `${destino}.juntando`
  const saida = createWriteStream(parcial)
  let feito = 0
  try {
    for (const parte of partes) {
      for await (const pedaco of createReadStream(parte, {
        highWaterMark: 1024 * 1024,
        ...(signal && { signal })
      }) as AsyncIterable<Buffer>) {
        // Respeita a contrapressão: espera o disco esvaziar antes de ler mais.
        if (!saida.write(pedaco)) {
          await new Promise<void>((ok) => saida.once('drain', ok))
        }
        feito += pedaco.length
        onProgresso?.(feito)
      }
    }
    saida.end()
    await finished(saida)
    await rename(parcial, destino)
  } catch (e) {
    saida.destroy()
    await rm(parcial, { force: true })
    throw e
  }
}
