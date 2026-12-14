import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname } from 'node:path'
import { z } from 'zod'
import { IDIOMAS, VISUAIS_PROJETOS, type Idioma, type VisualProjetos } from '@shared/configuracoes'
import type { OpcoesJogar } from '@shared/jogo'
import { THREADS_SHADERS } from '@shared/shaders'
import type { PrefsShaders } from './jogo/shaders'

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
  /** Pasta do jogo (a que tem o game_scarlett_master.exe), comum a todos os projetos. */
  pastaJogo: z.string().optional(),
  /** Contador de jogadores online ligado (ausente: ligado). */
  contadorOnline: z.boolean().optional(),
  /** Mostrar a partida no Discord (Rich Presence); ausente: ligado. */
  discord: z.boolean().optional(),
  /** Backup dos saves antes de cada Jogar (só se mudaram); ausente: ligado (14/12/2026). */
  backupAntesDeJogar: z.boolean().optional(),
  /** Launcher leve durante a partida; ausente: ligado (14/12/2026). */
  launcherLeve: z.boolean().optional(),
  /** A primeira execução guiada já foi concluída ou pulada (não abre mais sozinha). */
  guiaVisto: z.boolean().optional(),
  /** Código anônimo deste PC no contador (sorteado na primeira vez). */
  idContador: z
    .string()
    .regex(/^[a-f0-9]{32}$/)
    .optional(),
  /** Por projeto: console e modo escolhidos da última vez em Jogar. */
  jogo: z
    .record(
      z.string(),
      z.object({
        console: z.enum(['series-s', 'series-x']).optional(),
        modo: z.enum(['launcher', 'direto']).optional()
      })
    )
    .default({}),
  /** Por projeto: quando foi jogado pela última vez (ISO), para a ordem do jump list. */
  ultimaPartida: z.record(z.string(), z.string()).default({}),
  /** Por projeto: opções e marcas da preparação de shaders (PLANO_RECURSOS etapa 6). */
  shaders: z
    .record(
      z.string(),
      z.object({
        threads: z.enum(THREADS_SHADERS).optional(),
        prepararAntes: z.boolean().optional(),
        dispensado: z.string().optional(),
        preparadoCom: z.string().optional()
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

  async ultimaPartida(): Promise<Record<string, string>> {
    return { ...(await this.obter()).ultimaPartida }
  }

  async registrarPartida(projetoId: string, quando: string): Promise<void> {
    const dados = await this.obter()
    dados.ultimaPartida[projetoId] = quando
    await this.salvar(dados)
  }

  async shaders(projetoId: string): Promise<PrefsShaders> {
    return { ...(await this.obter()).shaders[projetoId] }
  }

  async definirShaders(projetoId: string, p: PrefsShaders): Promise<void> {
    const dados = await this.obter()
    dados.shaders[projetoId] = p
    await this.salvar(dados)
  }

  async discord(): Promise<boolean> {
    return (await this.obter()).discord ?? true
  }

  async definirDiscord(ativo: boolean): Promise<void> {
    const dados = await this.obter()
    dados.discord = ativo
    await this.salvar(dados)
  }

  async backupAntesDeJogar(): Promise<boolean> {
    return (await this.obter()).backupAntesDeJogar ?? true
  }

  async definirBackupAntesDeJogar(ativo: boolean): Promise<void> {
    const dados = await this.obter()
    dados.backupAntesDeJogar = ativo
    await this.salvar(dados)
  }

  async launcherLeve(): Promise<boolean> {
    return (await this.obter()).launcherLeve ?? true
  }

  async definirLauncherLeve(ativo: boolean): Promise<void> {
    const dados = await this.obter()
    dados.launcherLeve = ativo
    await this.salvar(dados)
  }

  async definirGuiaVisto(visto: boolean): Promise<void> {
    const dados = await this.obter()
    dados.guiaVisto = visto
    await this.salvar(dados)
  }

  async contadorOnline(): Promise<boolean> {
    return (await this.obter()).contadorOnline ?? true
  }

  async definirContadorOnline(ativo: boolean): Promise<void> {
    const dados = await this.obter()
    dados.contadorOnline = ativo
    await this.salvar(dados)
  }

  /** Código anônimo do contador; sorteia e salva na primeira vez. */
  async idContador(): Promise<string> {
    const dados = await this.obter()
    if (!dados.idContador) {
      dados.idContador = randomBytes(16).toString('hex')
      await this.salvar(dados)
    }
    return dados.idContador
  }

  private async salvar(dados: Preferencias): Promise<void> {
    await mkdir(dirname(this.arquivo), { recursive: true })
    const temp = `${this.arquivo}.tmp`
    await writeFile(temp, JSON.stringify(dados, null, 2))
    await rename(temp, this.arquivo)
  }
}
