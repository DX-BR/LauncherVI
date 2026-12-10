import { lstat, readdir, rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { InfoArmazenamento, ResultadoLiberar } from '@shared/cache'
import { listarBackups } from './backup'
import { apagarPasta, medirPasta, type Medida } from './pastas'

/** Entradas de uma pasta (vazio se ela não existe). */
async function entradas(pasta: string): Promise<{ nome: string; pasta: boolean }[]> {
  try {
    return (await readdir(pasta, { withFileTypes: true })).map((e) => ({
      nome: e.name,
      pasta: e.isDirectory()
    }))
  } catch {
    return []
  }
}

const somar = (a: Medida, b: Medida | null): Medida => ({
  bytes: a.bytes + (b?.bytes ?? 0),
  arquivos: a.arquivos + (b?.arquivos ?? 0)
})

/**
 * Mede o que é do próprio launcher em `pastaLocal`: downloads (`downloads\<projeto>\...`, separando
 * os que pertencem a um download em uso), o cache da API (`cache\`) e os backups (`backups\`).
 */
export async function medirArmazenamento(
  pastaLocal: string,
  emUso: (projetoId: string) => boolean,
  agora: Date = new Date()
): Promise<InfoArmazenamento> {
  const downloads = join(pastaLocal, 'downloads')
  let abandonados: Medida = { bytes: 0, arquivos: 0 }
  let emUsoBytes = 0
  for (const e of await entradas(downloads)) {
    const caminho = join(downloads, e.nome)
    const m = e.pasta ? await medirPasta(caminho) : await medirArquivo(caminho)
    if (e.pasta && emUso(e.nome)) emUsoBytes += m?.bytes ?? 0
    else abandonados = somar(abandonados, m)
  }

  const pastaBackups = join(pastaLocal, 'backups')
  let quantidade = 0
  for (const e of await entradas(pastaBackups))
    if (e.pasta) quantidade += (await listarBackups(join(pastaBackups, e.nome))).length
  const backups = await medirPasta(pastaBackups)
  const cacheApi = await medirPasta(join(pastaLocal, 'cache'))

  return {
    pasta: pastaLocal,
    downloadsAbandonados: abandonados,
    downloadsEmUsoBytes: emUsoBytes,
    cacheApi: cacheApi ?? { bytes: 0, arquivos: 0 },
    backups: { bytes: backups?.bytes ?? 0, quantidade },
    medidoEm: agora.toISOString()
  }
}

async function medirArquivo(caminho: string): Promise<Medida | null> {
  try {
    const st = await lstat(caminho)
    return st.isFile() ? { bytes: st.size, arquivos: 1 } : null
  } catch {
    return null
  }
}

/**
 * Apaga de `downloads\` tudo o que não pertence a um download em uso. `reservar(projetoId, fn)`
 * roda `fn` com o projeto travado (nenhum download começa no meio) e recusa (lança) se o projeto
 * estiver ocupado; nesse caso a pasta fica.
 */
export async function apagarDownloadsAbandonados(
  pastaLocal: string,
  reservar: (projetoId: string, fn: () => Promise<void>) => Promise<void>
): Promise<ResultadoLiberar> {
  const downloads = join(pastaLocal, 'downloads')
  const r: ResultadoLiberar = { liberadoBytes: 0, avisos: [] }
  for (const e of await entradas(downloads)) {
    const caminho = join(downloads, e.nome)
    const apagar = async (): Promise<void> => {
      const m = e.pasta ? await medirPasta(caminho) : await medirArquivo(caminho)
      try {
        if (e.pasta) await apagarPasta(caminho)
        else await rm(caminho, { force: true, maxRetries: 3, retryDelay: 200 })
        r.liberadoBytes += m?.bytes ?? 0
      } catch (err) {
        r.avisos.push(
          `Não deu para apagar ${caminho} (${err instanceof Error ? err.message : String(err)}).`
        )
      }
    }
    if (!e.pasta) {
      await apagar()
      continue
    }
    // Projeto ocupado (download em andamento ou pausado, ou outra operação): a pasta fica.
    await reservar(e.nome, apagar).catch(() => undefined)
  }
  return r
}
