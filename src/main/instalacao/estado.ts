import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import type { Instalacao } from '@shared/instalacoes'

const instalacaoSchema = z.object({
  projetoId: z.string(),
  varianteId: z.string(),
  tag: z.string(),
  publicadoEm: z.string().optional(),
  pasta: z.string(),
  instaladoEm: z.string(),
  atualizadoEm: z.string().optional(),
  anterior: z
    .object({
      tag: z.string(),
      pasta: z.string(),
      varianteId: z.string().optional(),
      publicadoEm: z.string().optional()
    })
    .optional(),
  trocaVersao: z
    .object({
      tag: z.string(),
      varianteId: z.string(),
      publicadoEm: z.string().optional(),
      em: z.string()
    })
    .optional(),
  pularVersao: z.string().optional(),
  componentes: z.array(z.string()).optional()
})

const estadoSchema = z.object({
  versao: z.literal(1),
  projetos: z.record(z.string(), instalacaoSchema)
})
type Estado = z.infer<typeof estadoSchema>

/**
 * Instalações registradas (state.json). Arquivo ausente começa vazio; arquivo corrompido é
 * guardado como `.corrompido` e o estado recomeça vazio (as pastas continuam no disco).
 */
export class ArmazemEstado {
  private dados: Estado | null = null

  constructor(private readonly arquivo: string) {}

  private async carregar(): Promise<Estado> {
    if (this.dados) return this.dados
    let texto: string | null = null
    try {
      texto = await readFile(this.arquivo, 'utf8')
    } catch {
      // ainda não existe
    }
    if (texto === null) {
      this.dados = { versao: 1, projetos: {} }
    } else {
      let r: ReturnType<typeof estadoSchema.safeParse> | null
      try {
        r = estadoSchema.safeParse(JSON.parse(texto))
      } catch {
        r = null
      }
      if (r?.success) {
        this.dados = r.data
      } else {
        await rename(this.arquivo, `${this.arquivo}.corrompido`).catch(() => undefined)
        this.dados = { versao: 1, projetos: {} }
      }
    }
    return this.dados
  }

  async listar(): Promise<Instalacao[]> {
    return Object.values((await this.carregar()).projetos).map((i) => structuredClone(i))
  }

  async obter(projetoId: string): Promise<Instalacao | null> {
    const i = (await this.carregar()).projetos[projetoId]
    return i ? structuredClone(i) : null
  }

  async salvar(inst: Instalacao): Promise<void> {
    const dados = await this.carregar()
    dados.projetos[inst.projetoId] = structuredClone(inst)
    await this.gravar(dados)
  }

  async remover(projetoId: string): Promise<void> {
    const dados = await this.carregar()
    delete dados.projetos[projetoId]
    await this.gravar(dados)
  }

  private async gravar(dados: Estado): Promise<void> {
    await mkdir(dirname(this.arquivo), { recursive: true })
    const temp = `${this.arquivo}.tmp`
    await writeFile(temp, JSON.stringify(dados, null, 2))
    await rename(temp, this.arquivo)
  }
}
