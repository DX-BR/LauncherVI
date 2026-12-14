import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { z } from 'zod'
import {
  REFERENCIA_JOGO,
  type ArquivoReferencia,
  type ConferenciaJogo
} from '@shared/conferenciaJogo'

const cacheSchema = z.record(z.string(), z.string())
const MAX_CACHE = 200

async function sha256(arquivo: string): Promise<string> {
  const hash = createHash('sha256')
  for await (const pedaco of createReadStream(arquivo, { highWaterMark: 1 << 20 }))
    hash.update(pedaco as Buffer)
  return hash.digest('hex').toUpperCase()
}

export interface OpcoesConferencia {
  /** JSON com o SHA-256 já calculado de cada arquivo, por caminho, tamanho e data. */
  arquivoCache: string
  referencia?: readonly ArquivoReferencia[]
  calcular?: (arquivo: string) => Promise<string>
  agora?: () => Date
}

/**
 * Confere a raiz da pasta do jogo pelo SHA-256. Ler os ~125 MB leva alguns segundos, então o hash de
 * cada arquivo fica guardado por caminho, tamanho e data e só é refeito quando o arquivo muda.
 */
export class ConferidorJogo {
  private emAndamento = new Map<string, Promise<ConferenciaJogo>>()

  constructor(private readonly op: OpcoesConferencia) {}

  conferir(pasta: string): Promise<ConferenciaJogo> {
    const chave = pasta.toLowerCase()
    let p = this.emAndamento.get(chave)
    if (!p) {
      p = this.conferirAgora(pasta).finally(() => this.emAndamento.delete(chave))
      this.emAndamento.set(chave, p)
    }
    return p
  }

  private async lerCache(): Promise<Record<string, string>> {
    try {
      return cacheSchema.parse(JSON.parse(await readFile(this.op.arquivoCache, 'utf8')))
    } catch {
      return {}
    }
  }

  private async gravarCache(cache: Record<string, string>): Promise<void> {
    // Só o que ainda existe: pastas trocadas não acumulam.
    const manter: Record<string, string> = {}
    for (const [chave, sha] of Object.entries(cache)) {
      if (Object.keys(manter).length >= MAX_CACHE) break
      const caminho = chave.split('|')[0]!
      if (
        await stat(caminho).then(
          () => true,
          () => false
        )
      )
        manter[chave] = sha
    }
    try {
      await mkdir(dirname(this.op.arquivoCache), { recursive: true })
      const tmp = `${this.op.arquivoCache}.tmp`
      await writeFile(tmp, JSON.stringify(manter))
      await rename(tmp, this.op.arquivoCache)
    } catch {
      // sem o cache, só confere de novo da próxima vez
    }
  }

  private async conferirAgora(pasta: string): Promise<ConferenciaJogo> {
    const referencia = this.op.referencia ?? REFERENCIA_JOGO
    const calcular = this.op.calcular ?? sha256
    // Nomes sem diferença de maiúscula e minúscula (MicrosoftGame.config ou .Config).
    const presentes = new Map<string, string>()
    for (const nome of await readdir(pasta)) presentes.set(nome.toLowerCase(), nome)

    const cache = await this.lerCache()
    let mudou = false
    const r: ConferenciaJogo = {
      pasta,
      diferentes: [],
      faltando: [],
      ilegiveis: [],
      feitaEm: (this.op.agora?.() ?? new Date()).toISOString()
    }

    for (const ref of referencia) {
      const nome = presentes.get(ref.nome.toLowerCase())
      if (!nome) {
        r.faltando.push(ref.nome)
        continue
      }
      const caminho = join(pasta, nome)
      try {
        const s = await stat(caminho)
        if (!s.isFile()) {
          r.faltando.push(ref.nome)
          continue
        }
        if (s.size !== ref.tamanho) {
          r.diferentes.push(ref.nome)
          continue
        }
        const chave = `${caminho.toLowerCase()}|${s.size}|${Math.round(s.mtimeMs)}`
        let sha = cache[chave]
        if (!sha) {
          sha = await calcular(caminho)
          cache[chave] = sha
          mudou = true
        }
        if (sha.toUpperCase() !== ref.sha256.toUpperCase()) r.diferentes.push(ref.nome)
      } catch {
        // em uso ou sem permissão: não dá para dizer que está errado
        r.ilegiveis.push(ref.nome)
      }
    }

    if (mudou) await this.gravarCache(cache)
    return r
  }
}
