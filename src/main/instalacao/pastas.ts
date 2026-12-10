import { access, cp, lstat, mkdir, readdir, rename, rm, stat } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'

export function existe(caminho: string): Promise<boolean> {
  return access(caminho).then(
    () => true,
    () => false
  )
}

export async function ehPasta(caminho: string): Promise<boolean> {
  try {
    return (await stat(caminho)).isDirectory()
  } catch {
    return false
  }
}

/** Apaga uma pasta inteira, com novas tentativas (antivírus e indexador seguram arquivos por instantes). */
export async function apagarPasta(pasta: string): Promise<void> {
  await rm(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
}

/**
 * Move o conteúdo de `origem` para dentro de `destino`, substituindo os arquivos que já existem
 * (atualização "por cima"). Caminhos em `preservar` (relativos, sem diferença de maiúsculas) não
 * substituem o arquivo do usuário quando ele já existe. Devolve quantos arquivos foram movidos.
 */
export async function mesclarPasta(
  origem: string,
  destino: string,
  preservar: readonly string[] = []
): Promise<number> {
  const manter = new Set(preservar.map((p) => p.replace(/\\/g, '/').toLowerCase()))
  let movidos = 0
  const percorrer = async (pasta: string): Promise<void> => {
    for (const e of await readdir(pasta, { withFileTypes: true })) {
      const de = join(pasta, e.name)
      const rel = relative(origem, de)
      const para = join(destino, rel)
      if (e.isDirectory()) {
        if (!(await existe(para))) {
          await mkdir(dirname(para), { recursive: true })
          await rename(de, para)
          movidos++
          continue
        }
        if (!(await ehPasta(para)))
          throw new Error(`Conflito: ${para} é um arquivo, mas o pacote traz uma pasta.`)
        await percorrer(de)
        continue
      }
      if (manter.has(rel.split(sep).join('/').toLowerCase()) && (await existe(para))) continue
      if (await ehPasta(para))
        throw new Error(`Conflito: ${para} é uma pasta, mas o pacote traz um arquivo.`)
      await mkdir(dirname(para), { recursive: true })
      await rename(de, para)
      movidos++
    }
  }
  await percorrer(origem)
  return movidos
}

/** Copia arquivo ou pasta, se existir. Devolve se copiou. */
export async function copiarSeExistir(
  de: string,
  para: string,
  filtro?: (origem: string) => boolean
): Promise<boolean> {
  if (!(await existe(de))) return false
  await mkdir(dirname(para), { recursive: true })
  await cp(de, para, {
    recursive: true,
    force: true,
    errorOnExist: false,
    ...(filtro && { filter: (o: string) => filtro(o) })
  })
  return true
}

/** Pasta vazia ou inexistente. */
export async function vazia(pasta: string): Promise<boolean> {
  try {
    return (await readdir(pasta)).length === 0
  } catch {
    return true
  }
}

/** Troca caracteres que o Windows não aceita em nomes de pasta. */
export function nomeDePasta(texto: string): string {
  // eslint-disable-next-line no-control-regex
  return texto.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '_')
}

export interface Medida {
  bytes: number
  arquivos: number
}

/**
 * Soma o tamanho e a quantidade de arquivos de uma pasta, sem seguir links nem junções de dentro
 * dela (no Windows, a junção aparece como link). Arquivo ou subpasta sem permissão fica de fora.
 * null se a pasta não existe (ou não é uma pasta). Tudo assíncrono: o main não trava.
 */
export async function medirPasta(caminho: string): Promise<Medida | null> {
  if (!(await ehPasta(caminho))) return null
  const total: Medida = { bytes: 0, arquivos: 0 }
  const percorrer = async (pasta: string): Promise<void> => {
    let entradas
    try {
      entradas = await readdir(pasta, { withFileTypes: true })
    } catch {
      return
    }
    const subpastas: string[] = []
    await Promise.all(
      entradas.map(async (e) => {
        if (e.isSymbolicLink()) return
        const p = join(pasta, e.name)
        if (e.isDirectory()) subpastas.push(p)
        else if (e.isFile()) {
          try {
            const st = await lstat(p)
            if (!st.isFile()) return
            total.bytes += st.size
            total.arquivos++
          } catch {
            // sem permissão ou apagado no meio do caminho
          }
        }
      })
    )
    for (const sub of subpastas) await percorrer(sub)
  }
  await percorrer(caminho)
  return total
}
