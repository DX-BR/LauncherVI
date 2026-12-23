import { createWriteStream } from 'node:fs'
import { mkdir } from 'node:fs/promises'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { crc32 } from 'node:zlib'
import yauzl from 'yauzl'
import { removerZoneIdentifier } from './arquivos'

export class ErroZip extends Error {}

export interface OpcoesExtrair {
  signal?: AbortSignal
  /** Bytes descompactados até agora e total. */
  onProgresso?: (feito: number, total: number) => void
  /** Chamada antes de gravar qualquer coisa, com o total descompactado; lance erro para parar. */
  antesDeExtrair?: (totalBytes: number) => Promise<void> | void
  /**
   * Pasta de dentro do zip a extrair no lugar da raiz. Um nome extrai só o que está nessa pasta
   * (o resto é ignorado); `'auto'` tira a pasta raiz quando o zip inteiro está dentro de uma só, e
   * `'auto/<pasta>'` faz isso e extrai só a pasta de dentro dela (raiz com a versão no nome).
   */
  subpasta?: string
}

export interface ResultadoExtracao {
  arquivos: number
  bytes: number
}

const PASTA_RAIZ = resolve('/')

/**
 * Confere o nome de uma entrada do zip e devolve o caminho relativo seguro (com "/").
 * Recusa caminhos absolutos, com unidade (C:), com ".." e com ":" (fluxos alternativos do NTFS).
 */
export function caminhoSeguro(nome: string): string {
  const n = nome.replace(/\\/g, '/')
  const partes = n.split('/').filter((p) => p !== '' && p !== '.')
  const inseguro =
    n.startsWith('/') ||
    isAbsolute(n) ||
    n.includes(':') ||
    n.includes('\0') ||
    partes.length === 0 ||
    partes.some((p) => p === '..')
  if (inseguro) throw new ErroZip(`O pacote tem um caminho inseguro e foi recusado: ${nome}`)
  // Segunda barreira: o caminho resolvido tem que ficar dentro da pasta.
  const dentro = resolve(PASTA_RAIZ, ...partes)
  if (!dentro.startsWith(PASTA_RAIZ)) throw new ErroZip(`Caminho inseguro: ${nome}`)
  return partes.join('/') + (n.endsWith('/') ? '/' : '')
}

function traduzirErroYauzl(e: unknown): Error {
  if (e instanceof ErroZip || (e instanceof Error && e.name === 'AbortError')) return e
  const msg = e instanceof Error ? e.message : String(e)
  if (/invalid relative path|absolute path|invalid characters/i.test(msg)) {
    return new ErroZip(`O pacote tem um caminho inseguro e foi recusado (${msg}).`)
  }
  return new ErroZip(`O arquivo zip está corrompido ou incompleto (${msg}).`)
}

/** Confere o CRC-32 e o tamanho de uma entrada enquanto ela passa. */
function conferidor(entrada: yauzl.Entry, onBytes: (n: number) => void): Transform {
  let crc = 0
  let tamanho = 0
  return new Transform({
    transform(pedaco: Buffer, _enc, cb) {
      crc = crc32(pedaco, crc)
      tamanho += pedaco.length
      onBytes(pedaco.length)
      cb(null, pedaco)
    },
    flush(cb) {
      if (tamanho !== entrada.uncompressedSize || crc >>> 0 !== entrada.crc32 >>> 0) {
        cb(new ErroZip(`O arquivo zip está corrompido (falha de CRC em ${entrada.fileName}).`))
      } else cb()
    }
  })
}

interface EntradaSegura {
  entrada: yauzl.Entry
  caminho: string
}

/** Aplica a opção `subpasta`: deixa só as entradas da pasta e tira o prefixo delas. */
export function dentroDaSubpasta<T extends { caminho: string }>(
  entradas: T[],
  subpasta: string
): T[] {
  if (/^auto\//.test(subpasta))
    return dentroDaSubpasta(dentroDaSubpasta(entradas, 'auto'), subpasta.slice('auto/'.length))
  let prefixo: string
  if (subpasta === 'auto') {
    const primeiras = new Set(entradas.map((e) => e.caminho.split('/')[0]!.toLowerCase()))
    const todasDentro = entradas.every((e) => e.caminho.includes('/'))
    if (primeiras.size !== 1 || !todasDentro) return entradas
    prefixo = entradas[0]!.caminho.split('/')[0]! + '/'
  } else {
    prefixo = subpasta.replace(/[\\/]+$/, '') + '/'
  }
  const p = prefixo.toLowerCase()
  const r = entradas
    .filter((e) => e.caminho.toLowerCase().startsWith(p) && e.caminho.length > p.length)
    .map((e) => ({ ...e, caminho: e.caminho.slice(p.length) }))
  if (r.length === 0) throw new ErroZip(`O pacote não tem a pasta ${prefixo} esperada.`)
  return r
}

/**
 * Extrai `zip` para `destino` em streaming. Primeiro lê o índice inteiro e recusa o pacote
 * se houver qualquer caminho inseguro (zip-slip), antes de gravar o primeiro arquivo.
 * Cada arquivo tem o CRC conferido e a marca Zone.Identifier removida.
 */
export async function extrairZip(
  zip: string,
  destino: string,
  op: OpcoesExtrair = {}
): Promise<ResultadoExtracao> {
  let arquivoZip: yauzl.ZipFile
  try {
    arquivoZip = await yauzl.openPromise(zip, { lazyEntries: true, autoClose: false })
  } catch (e) {
    throw traduzirErroYauzl(e)
  }

  try {
    const entradas: EntradaSegura[] = []
    let total = 0
    try {
      for await (const entrada of arquivoZip.eachEntry()) {
        op.signal?.throwIfAborted()
        const caminho = caminhoSeguro(entrada.fileName)
        if (entrada.isEncrypted()) throw new ErroZip('O pacote tem arquivos protegidos por senha.')
        entradas.push({ entrada, caminho })
        total += entrada.uncompressedSize
      }
    } catch (e) {
      throw traduzirErroYauzl(e)
    }
    if (entradas.length === 0) throw new ErroZip('O arquivo zip está vazio.')
    if (op.subpasta) {
      const filtradas = dentroDaSubpasta(entradas, op.subpasta)
      entradas.length = 0
      entradas.push(...filtradas)
      total = filtradas.reduce((t, e) => t + e.entrada.uncompressedSize, 0)
    }

    await op.antesDeExtrair?.(total)

    const raiz = resolve(destino)
    await mkdir(raiz, { recursive: true })
    let feito = 0
    let arquivos = 0
    op.onProgresso?.(0, total)
    for (const { entrada, caminho } of entradas) {
      op.signal?.throwIfAborted()
      const alvo = join(raiz, ...caminho.split('/'))
      if (!alvo.startsWith(raiz + sep)) throw new ErroZip(`Caminho inseguro: ${entrada.fileName}`)
      if (caminho.endsWith('/')) {
        await mkdir(alvo, { recursive: true })
        continue
      }
      await mkdir(dirname(alvo), { recursive: true })
      try {
        const leitura = await arquivoZip.openReadStreamPromise(entrada)
        const conferir = conferidor(entrada, (n) => {
          feito += n
          op.onProgresso?.(feito, total)
        })
        const gravar = createWriteStream(alvo)
        await (op.signal
          ? pipeline(leitura, conferir, gravar, { signal: op.signal })
          : pipeline(leitura, conferir, gravar))
      } catch (e) {
        throw traduzirErroYauzl(e)
      }
      await removerZoneIdentifier(alvo)
      arquivos++
    }
    return { arquivos, bytes: total }
  } finally {
    arquivoZip.close()
  }
}
