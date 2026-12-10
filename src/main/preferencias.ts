import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { IDIOMAS, VISUAIS_PROJETOS, type Idioma, type VisualProjetos } from '@shared/configuracoes'
import type { OpcoesJogar } from '@shared/jogo'

const preferenciasSchema = z.object({
  /** Por projeto: mostrar versões de teste (pre-release). */
  preRelease: z.record(z.string(), z.boolean()).default({}),
  /** Versões de teste nos projetos sem escolha própria. */
  preReleasePadrao: z.boolean().default(false),
  /** Idioma da interface (ausente: o do sistema). */
  idioma: z.enum(IDIOMAS).optional(),
  visualProjetos: z.enum(VISUAIS_PROJETOS).optional(),
  /** Pasta onde as próximas instalações são criadas (ausente: a padrão). */
  pastaInstalacao: z.string().optional(),
  /** Imagem de fundo escolhida (cópia na pasta do app). */
  fundo: z.string().optional(),
  /** Token do GitHub cifrado pelo Windows (safeStorage/DPAPI), em base64. */
  tokenGithub: z.string().optional(),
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
    const dados = await this.obter()
    return dados.preRelease[projetoId] ?? dados.preReleasePadrao
  }

  /** Liga/desliga versões de teste em todos os projetos (desfaz as escolhas por projeto). */
  async definirPreReleasePadrao(ativo: boolean): Promise<void> {
    const dados = await this.obter()
    dados.preReleasePadrao = ativo
    dados.preRelease = {}
    await this.salvar(dados)
  }

  async idioma(): Promise<Idioma | undefined> {
    return (await this.obter()).idioma
  }

  async definirIdioma(idioma: Idioma | null): Promise<void> {
    const dados = await this.obter()
    if (idioma) dados.idioma = idioma
    else delete dados.idioma
    await this.salvar(dados)
  }

  async definirVisualProjetos(visual: VisualProjetos): Promise<void> {
    const dados = await this.obter()
    dados.visualProjetos = visual
    await this.salvar(dados)
  }

  async pastaInstalacao(): Promise<string | undefined> {
    return (await this.obter()).pastaInstalacao
  }

  async definirPastaInstalacao(pasta: string | null): Promise<void> {
    const dados = await this.obter()
    if (pasta) dados.pastaInstalacao = pasta
    else delete dados.pastaInstalacao
    await this.salvar(dados)
  }

  async fundo(): Promise<string | undefined> {
    return (await this.obter()).fundo
  }

  async definirFundo(arquivo: string | null): Promise<void> {
    const dados = await this.obter()
    if (arquivo) dados.fundo = arquivo
    else delete dados.fundo
    await this.salvar(dados)
  }

  async tokenCifrado(): Promise<string | undefined> {
    return (await this.obter()).tokenGithub
  }

  async definirTokenCifrado(token: string | null): Promise<void> {
    const dados = await this.obter()
    if (token) dados.tokenGithub = token
    else delete dados.tokenGithub
    await this.salvar(dados)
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
