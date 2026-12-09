import { open, rename, rm, stat } from 'node:fs/promises'

/** Tentativas seguidas sem progresso antes de desistir. */
export const MAX_TENTATIVAS = 3

export interface ProgressoBaixar {
  feito: number
  total: number
  tentativa: number
}

export interface OpcoesBaixar {
  url: string
  /** Caminho final do arquivo; durante o download ele fica em `<destino>.part`. */
  destino: string
  /** Tamanho esperado (da API do GitHub). */
  tamanho: number
  fetch?: typeof fetch
  signal?: AbortSignal
  onProgresso?: (p: ProgressoBaixar) => void
  /** Espera entre tentativas (injetável nos testes). */
  esperar?: (ms: number) => Promise<void>
}

export class ErroDownload extends Error {}

/** Erro que não adianta repetir (ex.: HTTP 404). */
class ErroDefinitivo extends ErroDownload {}

function esperarPadrao(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t)
        reject(signal.reason)
      },
      { once: true }
    )
  })
}

async function tamanhoDe(caminho: string): Promise<number> {
  try {
    return (await stat(caminho)).size
  } catch {
    return 0
  }
}

/**
 * Baixa `url` para `destino` com retomada: se `<destino>.part` existir, continua de onde parou
 * (HTTP Range). Falhas de rede e respostas 5xx são repetidas até {@link MAX_TENTATIVAS} vezes
 * seguidas sem avançar além do ponto mais longe já alcançado. Abortar pelo `signal` mantém o `.part` (pausa); quem cancela o apaga.
 */
export async function baixarArquivo(op: OpcoesBaixar): Promise<void> {
  const f = op.fetch ?? globalThis.fetch
  const esperar = op.esperar ?? ((ms: number) => esperarPadrao(ms, op.signal))
  const parcial = `${op.destino}.part`

  let falhasSeguidas = 0
  // Maior posição já alcançada: só avançar além dela zera a contagem de falhas.
  let melhor = await tamanhoDe(parcial)
  for (;;) {
    op.signal?.throwIfAborted()
    try {
      await tentar(f, op, parcial, await tamanhoDe(parcial), falhasSeguidas + 1)
      break
    } catch (e) {
      if (op.signal?.aborted) throw op.signal.reason
      if (e instanceof ErroDefinitivo) throw e
      // Avançou nesta tentativa: a conexão é instável, mas está andando.
      const agora = await tamanhoDe(parcial)
      falhasSeguidas = agora > melhor ? 1 : falhasSeguidas + 1
      melhor = Math.max(melhor, agora)
      if (falhasSeguidas >= MAX_TENTATIVAS) {
        const msg = e instanceof Error ? e.message : String(e)
        throw new ErroDownload(`O download falhou ${MAX_TENTATIVAS} vezes seguidas: ${msg}`)
      }
      await esperar(1000 * 2 ** (falhasSeguidas - 1))
    }
  }

  const final = await tamanhoDe(parcial)
  if (final !== op.tamanho) {
    await rm(parcial, { force: true })
    throw new ErroDownload(
      `O arquivo baixado tem ${final} bytes, mas deveria ter ${op.tamanho}. Ele foi apagado.`
    )
  }
  await rename(parcial, op.destino)
}

async function tentar(
  f: typeof fetch,
  op: OpcoesBaixar,
  parcial: string,
  inicio: number,
  tentativa: number
): Promise<void> {
  if (inicio === op.tamanho) return
  if (inicio > op.tamanho) {
    await rm(parcial, { force: true })
    inicio = 0
  }

  const headers: Record<string, string> = { 'User-Agent': 'LauncherVI' }
  if (inicio > 0) headers['Range'] = `bytes=${inicio}-`
  const resp = await f(op.url, { headers, ...(op.signal && { signal: op.signal }) })

  let posicao = inicio
  if (resp.status === 206) {
    const m = /^bytes (\d+)-/.exec(resp.headers.get('content-range') ?? '')
    if (!m || Number(m[1]) !== inicio) {
      await resp.body?.cancel()
      throw new ErroDownload('O servidor devolveu um trecho diferente do pedido.')
    }
  } else if (resp.status === 200) {
    posicao = 0 // servidor ignorou o Range: recomeça do zero
  } else if (resp.status === 416) {
    // Trecho pedido além do fim: o .part não serve mais.
    await resp.body?.cancel()
    await rm(parcial, { force: true })
    throw new ErroDownload('O download parcial não confere com o servidor; recomeçando.')
  } else {
    await resp.body?.cancel()
    const msg = `O servidor respondeu HTTP ${resp.status}.`
    const repetir = resp.status >= 500 || resp.status === 408 || resp.status === 429
    throw repetir ? new ErroDownload(msg) : new ErroDefinitivo(msg)
  }
  if (!resp.body) throw new ErroDownload('Resposta sem conteúdo.')

  const arquivo = await open(parcial, posicao === 0 ? 'w' : 'a')
  try {
    op.onProgresso?.({ feito: posicao, total: op.tamanho, tentativa })
    for await (const pedaco of resp.body as unknown as AsyncIterable<Uint8Array>) {
      if (posicao + pedaco.byteLength > op.tamanho) {
        throw new ErroDefinitivo('O servidor enviou mais dados do que o tamanho do arquivo.')
      }
      await arquivo.write(pedaco)
      posicao += pedaco.byteLength
      op.onProgresso?.({ feito: posicao, total: op.tamanho, tentativa })
    }
  } finally {
    await arquivo.close()
  }
  if (posicao !== op.tamanho) throw new ErroDownload('A conexão terminou antes do fim do arquivo.')
}
