import type { InfoCache, InfoPastaCache } from '@shared/cache'
import type { Instalacao } from '@shared/instalacoes'
import type { Adapter } from '../adaptadores/tipos'
import { medirPasta, type Medida } from './pastas'

/** Por quanto tempo uma medição vale antes de medir de novo. */
export const VALIDADE_MEDICAO_MS = 5 * 60 * 1000

export interface OpcoesMedidor {
  validadeMs?: number
  agora?: () => number
  medir?: (caminho: string) => Promise<Medida | null>
}

interface Guardado {
  /** Muda quando a instalação muda (atualizar, trocar de versão, reinstalar). */
  chave: string
  em: number
  info: Promise<InfoCache>
}

const chaveDe = (inst: Instalacao): string =>
  JSON.stringify([inst.pasta, inst.tag, inst.varianteId, inst.anterior?.pasta ?? null])

/**
 * Mede as pastas de cache de um projeto e a versão anterior, guardando o resultado por alguns
 * minutos. Medições simultâneas do mesmo projeto usam a mesma. Uma instalação diferente da medida
 * (atualizou, trocou de versão) mede de novo; depois de limpar ou desinstalar, `invalidar`.
 */
export class MedidorCache {
  private readonly guardados = new Map<string, Guardado>()
  private readonly validadeMs: number
  private readonly agora: () => number
  private readonly medir: (caminho: string) => Promise<Medida | null>

  constructor(op: OpcoesMedidor = {}) {
    this.validadeMs = op.validadeMs ?? VALIDADE_MEDICAO_MS
    this.agora = op.agora ?? Date.now
    this.medir = op.medir ?? medirPasta
  }

  info(
    inst: Instalacao,
    ad: Pick<Adapter, 'pastasCache'>,
    opcoes: { forcar?: boolean } = {}
  ): Promise<InfoCache> {
    const chave = chaveDe(inst)
    const g = this.guardados.get(inst.projetoId)
    if (!opcoes.forcar && g && g.chave === chave && this.agora() - g.em < this.validadeMs)
      return g.info
    const info = this.medirTudo(inst, ad)
    this.guardados.set(inst.projetoId, { chave, em: this.agora(), info })
    // Falhou: não guarda o erro.
    info.catch(() => {
      if (this.guardados.get(inst.projetoId)?.info === info) this.guardados.delete(inst.projetoId)
    })
    return info
  }

  invalidar(projetoId: string): void {
    this.guardados.delete(projetoId)
  }

  private async medirTudo(inst: Instalacao, ad: Pick<Adapter, 'pastasCache'>): Promise<InfoCache> {
    const declaradas = await ad.pastasCache(inst.pasta)
    const pastas: InfoPastaCache[] = []
    for (const p of declaradas) {
      const m = await this.medir(p.caminho)
      pastas.push({
        caminho: p.caminho,
        rotulo: p.rotulo,
        externa: p.externa,
        ...(p.compartilhada && { compartilhada: true }),
        bytes: m?.bytes ?? 0,
        arquivos: m?.arquivos ?? 0,
        existe: m !== null
      })
    }
    const info: InfoCache = {
      projetoId: inst.projetoId,
      pastas,
      totalBytes: pastas.reduce((s, p) => s + p.bytes, 0),
      medidoEm: new Date(this.agora()).toISOString()
    }
    if (inst.anterior) {
      const m = await this.medir(inst.anterior.pasta)
      if (m) info.anterior = { tag: inst.anterior.tag, pasta: inst.anterior.pasta, bytes: m.bytes }
    }
    return info
  }
}
