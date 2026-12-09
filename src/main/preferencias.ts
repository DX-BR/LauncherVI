import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import type { OpcoesJogar } from '@shared/jogo'

const preferenciasSchema = z.object({
  /** Por projeto: mostrar versões de teste (pre-release). */
  preRelease: z.record(z.string(), z.boolean()).default({}),
  /** Pasta do jogo (a que tem o game_scarlett_master.exe), comum a todos os projetos. */
  pastaJogo: z.string().optional(),
  /** Por projeto: console e modo escolhidos da última vez em Jogar. */
  jogo: z
    .record(
      z.string(),
      z.object({
        console: z.enum(['series-s', 'series-x']).optional(),
        modo: z.enum(['launcher', 'direto']).optional()
      })
    )
    .default({})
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
    await this.salvar(dados)
  }

  async pastaJogo(): Promise<string | undefined> {
    return (await this.obter()).pastaJogo
  }

  async definirPastaJogo(pasta: string): Promise<void> {
    const dados = await this.obter()
    dados.pastaJogo = pasta
    await this.salvar(dados)
  }

  async opcoesJogo(projetoId: string): Promise<OpcoesJogar> {
    return { ...(await this.obter()).jogo[projetoId] }
  }

  async definirOpcoesJogo(projetoId: string, op: OpcoesJogar): Promise<void> {
    const dados = await this.obter()
    dados.jogo[projetoId] = { ...dados.jogo[projetoId], ...op }
    await this.salvar(dados)
  }

  private async salvar(dados: Preferencias): Promise<void> {
    await mkdir(dirname(this.arquivo), { recursive: true })
    const temp = `${this.arquivo}.tmp`
    await writeFile(temp, JSON.stringify(dados, null, 2))
    await rename(temp, this.arquivo)
  }
}
