import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { statfs, unlink } from 'node:fs/promises'

/** SHA-256 (hex minúsculo) de um arquivo, lido em streaming. */
export async function sha256DoArquivo(
  caminho: string,
  { signal, onProgresso }: { signal?: AbortSignal; onProgresso?: (feito: number) => void } = {}
): Promise<string> {
  const hash = createHash('sha256')
  let feito = 0
  for await (const pedaco of createReadStream(caminho, {
    highWaterMark: 1024 * 1024,
    ...(signal && { signal })
  }) as AsyncIterable<Buffer>) {
    hash.update(pedaco)
    feito += pedaco.length
    onProgresso?.(feito)
  }
  return hash.digest('hex')
}

/**
 * Tira a marca "baixado da internet" (fluxo alternativo `Zone.Identifier` do NTFS),
 * o mesmo que o `Unblock-File` do PowerShell. Sem a marca, o Windows não bloqueia
 * nem pergunta antes de abrir `.exe` e `.cmd`. Não faz nada fora do Windows.
 */
export async function removerZoneIdentifier(caminho: string): Promise<void> {
  if (process.platform !== 'win32') return
  try {
    await unlink(`${caminho}:Zone.Identifier`)
  } catch {
    // não tinha a marca (o caso normal) ou o disco não é NTFS
  }
}

/** Espaço livre (bytes) no disco onde fica `pasta`; null se não der para saber. */
export async function espacoLivre(pasta: string): Promise<number | null> {
  try {
    const s = await statfs(pasta)
    return s.bavail * s.bsize
  } catch {
    return null
  }
}
