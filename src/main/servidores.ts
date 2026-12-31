// Lista pública de servidores do AmericasM e o link que abre um deles. O LauncherVI não traz nem
// baixa o AmericasM: só consulta a lista (com a página Servidores aberta) e chama o programa já
// instalado pelo protocolo `americasm://`.
import { z } from 'zod'
import type { ListaServidores, Servidor } from '@shared/servidores'

export const URL_SERVIDORES = 'https://americasm.tech/v1/directory'

/** Abrir a página de novo antes disso usa a lista guardada. */
const VALIDADE_MS = 60_000
const TEMPO_LIMITE_MS = 15_000
const TAMANHO_MAX = 4 * 1024 * 1024
const MAX_SERVIDORES = 500

const ID = /^cta:[0-9a-f]{32}$/

/** Tira caracteres de controle e de direção do texto, junta os espaços e corta no limite. */
export function limparTexto(texto: string, limite: number): string {
  const limpo = texto
    .replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/[\u061c\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  const letras = [...limpo]
  return letras.length > limite ? `${letras.slice(0, limite).join('').trimEnd()}…` : limpo
}

const numero = z.number().int().nonnegative().max(100_000).catch(0)

const servidorSchema = z.object({
  server_id: z.string().regex(ID),
  name: z.string(),
  description: z.string().nullish().catch(null),
  tags: z.array(z.unknown()).catch([]),
  players: numero,
  max_players: numero,
  whitelisted: z.boolean().catch(false)
})

/** Lê a resposta da lista; null se não for uma lista. Um servidor inválido fica de fora. */
export function lerServidores(dados: unknown): Servidor[] | null {
  if (!Array.isArray(dados)) return null
  const vistos = new Set<string>()
  const lista: Servidor[] = []
  for (const item of dados as unknown[]) {
    if (lista.length >= MAX_SERVIDORES) break
    const r = servidorSchema.safeParse(item)
    if (!r.success || vistos.has(r.data.server_id)) continue
    const nome = limparTexto(r.data.name, 80)
    if (!nome) continue
    vistos.add(r.data.server_id)
    lista.push({
      id: r.data.server_id,
      nome,
      descricao: limparTexto(r.data.description ?? '', 240),
      tags: r.data.tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => limparTexto(t, 24))
        .filter(Boolean)
        .slice(0, 6),
      jogadores: r.data.players,
      vagas: r.data.max_players,
      whitelist: r.data.whitelisted
    })
  }
  return lista.sort((a, b) => b.jogadores - a.jogadores)
}

/** Link que o AmericasM instalado abre para entrar no servidor. */
export function linkEntrar(id: unknown): string {
  if (typeof id !== 'string' || !ID.test(id)) throw new Error('Servidor inválido.')
  return `americasm://connect/${id}`
}

/** Corpo da resposta como texto, desistindo se passar do limite. */
async function lerCorpo(resposta: Response): Promise<string> {
  if (!resposta.body) return ''
  const partes: Uint8Array[] = []
  let total = 0
  const leitor = resposta.body.getReader()
  for (;;) {
    const { done, value } = await leitor.read()
    if (done) break
    total += value.length
    if (total > TAMANHO_MAX) {
      await leitor.cancel()
      throw new SyntaxError('Resposta grande demais.')
    }
    partes.push(value)
  }
  return Buffer.concat(partes).toString('utf8')
}

export interface OpcoesServidores {
  fetch: typeof fetch
  /** O AmericasM está instalado (há um programa para `americasm://`). */
  instalado: () => Promise<boolean>
  /** Abre o link no programa registrado para ele. */
  abrir: (link: string) => Promise<void>
  /** Há uma partida aberta pelo LauncherVI. */
  jogando: () => boolean
  agora?: () => number
}

export class Servidores {
  private guardada: { servidores: Servidor[]; em: number } | null = null
  private consulta: Promise<ListaServidores['erro']> | null = null

  constructor(private readonly op: OpcoesServidores) {}

  private agora(): number {
    return (this.op.agora ?? Date.now)()
  }

  async listar(opcoes: { forcar?: boolean } = {}): Promise<ListaServidores> {
    const recente = this.guardada !== null && this.agora() - this.guardada.em < VALIDADE_MS
    let erro: ListaServidores['erro'] = null
    if (opcoes.forcar || !recente) {
      this.consulta ??= this.consultar().finally(() => (this.consulta = null))
      erro = await this.consulta
    }
    return {
      servidores: this.guardada?.servidores ?? [],
      erro,
      instalado: await this.op.instalado()
    }
  }

  private async consultar(): Promise<ListaServidores['erro']> {
    try {
      const resposta = await this.op.fetch(URL_SERVIDORES, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(TEMPO_LIMITE_MS)
      })
      if (!resposta.ok) return 'resposta'
      const servidores = lerServidores(JSON.parse(await lerCorpo(resposta)))
      if (!servidores) return 'resposta'
      this.guardada = { servidores, em: this.agora() }
      return null
    } catch (e) {
      return e instanceof SyntaxError ? 'resposta' : 'rede'
    }
  }

  /** Abre o AmericasM no servidor. Ele inicia o jogo com as configurações dele. */
  async entrar(id: unknown): Promise<void> {
    const link = linkEntrar(id)
    if (this.op.jogando()) throw new Error('Feche o jogo antes de entrar num servidor.')
    if (!(await this.op.instalado())) throw new Error('O AmericasM não está instalado neste PC.')
    await this.op.abrir(link)
  }
}
