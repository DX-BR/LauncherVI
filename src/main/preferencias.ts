import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'

const preferenciasSchema = z.object({
  /** Por projeto: mostrar versões de teste (pre-release). */
  preRelease: z.record(z.string(), z.boolean()).default({})
})
export type Preferencias = z.infer<typeof preferenciasSchema>

/** Preferências do usuário salvas num JSON. Arquivo ausente ou corrompido volta ao padrão. */
export class ArmazemPreferencias {
  private dados: Preferencias | null = null

  constructor(private readonly arquivo: string) {}

  async obter(): Promise<Preferencias> {
    if (!this.dados) {
      try {
        const r = preferenciasSchema.safeParse(JSON.parse(await readFile(this.arquivo, 'utf8')))
        this.dados = r.success ? r.data : preferenciasSchema.parse({})
      } catch {
        this.dados = preferenciasSchema.parse({})
      }
    }
    return this.dados
  }

  async incluirPreRelease(projetoId: string): Promise<boolean> {
    return (await this.obter()).preRelease[projetoId] ?? false
  }

  async definirPreRelease(projetoId: string, ativo: boolean): Promise<void> {
    const dados = await this.obter()
    dados.preRelease[projetoId] = ativo
    await mkdir(dirname(this.arquivo), { recursive: true })
    const temp = `${this.arquivo}.tmp`
    await writeFile(temp, JSON.stringify(dados, null, 2))
    await rename(temp, this.arquivo)
  }
}
