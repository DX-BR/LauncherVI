import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import {
  anotarComReferencia,
  gravarSettingsJogo,
  lerSettingsJogo,
  PRESETS_JOGO,
  valorAceito,
  type InfoConfigJogo,
  type MudancaJogo,
  type PresetJogo,
  type ResultadoConfigJogo,
  type SecaoJogo
} from '@shared/settingsJogo'
import type { Adapter } from '../adaptadores/tipos'
import referenciaTexto from './settingsReferencia.ini?raw'

/**
 * Configurações do jogo pelo settings.ini (PLANO_RECURSOS etapa 7): lê com as anotações (do arquivo
 * ou da referência embutida), grava só as linhas alteradas e, com o jogo aberto, guarda as mudanças
 * para gravar quando ele fechar (o menu F10 do larp regrava o arquivo inteiro com o que tem na
 * memória). Antes de um preset, faz backup em `<pastaLocal>\config-jogo\<projeto>\` para desfazer.
 */

export interface OpcoesConfigJogo {
  pastaLocal: string
  adaptador(p: Projeto): Adapter
  instalacao(id: string): Promise<Instalacao | null>
  jogando(id: string): boolean
  /** A tela precisa ler de novo (pendentes gravados quando o jogo fechou). */
  notificar(projetoId: string): void
  registrar?(linha: string): void
}

interface Pendente {
  projeto: Projeto
  mudancas: Map<string, MudancaJogo>
  /** Preset aplicado com o jogo aberto: o backup é feito na hora de gravar. */
  preset: PresetJogo | null
}

interface MetaBackup {
  quando: string
  preset: PresetJogo | null
  /** settings.ini de onde veio (outra versão instalada não pode receber este backup). */
  caminho: string
}

let referencia: SecaoJogo[] | null = null
const secoesReferencia = (): SecaoJogo[] => (referencia ??= lerSettingsJogo(referenciaTexto))

const chaveDe = (m: MudancaJogo): string =>
  `${(m.secao ?? '').toLowerCase()}\n${m.chave.toLowerCase()}`

async function lerArquivo(caminho: string): Promise<string | null> {
  try {
    return await readFile(caminho, 'utf8')
  } catch {
    return null
  }
}

export class ConfigJogo {
  private readonly pendentes = new Map<string, Pendente>()

  constructor(private readonly o: OpcoesConfigJogo) {}

  /** O projeto edita o settings.ini pelo LauncherVI (o adaptador diz onde ele fica). */
  suportado(projeto: Projeto): boolean {
    return !!this.o.adaptador(projeto).settingsJogo
  }

  private async caminho(projeto: Projeto): Promise<string | null> {
    const ad = this.o.adaptador(projeto)
    if (!ad.settingsJogo) return null
    const inst = await this.o.instalacao(projeto.id)
    return inst ? ad.settingsJogo(inst.pasta) : null
  }

  private pastaBackup(id: string): string {
    return join(this.o.pastaLocal, 'config-jogo', id)
  }

  private async metaBackup(id: string): Promise<MetaBackup | null> {
    const t = await lerArquivo(join(this.pastaBackup(id), 'backup.json'))
    if (!t) return null
    try {
      const m = JSON.parse(t) as Partial<MetaBackup>
      if (typeof m.quando !== 'string' || typeof m.caminho !== 'string') return null
      const preset = (PRESETS_JOGO as readonly unknown[]).includes(m.preset)
        ? (m.preset as PresetJogo)
        : null
      return { quando: m.quando, caminho: m.caminho, preset }
    } catch {
      return null
    }
  }

  /** null: o projeto não tem settings.ini pelo LauncherVI ou não está instalado. */
  async info(projeto: Projeto): Promise<InfoConfigJogo | null> {
    const caminho = await this.caminho(projeto)
    if (!caminho) return null
    const texto = await lerArquivo(caminho)
    const meta = await this.metaBackup(projeto.id)
    return {
      caminho,
      existe: texto !== null,
      secoes: texto === null ? [] : anotarComReferencia(lerSettingsJogo(texto), secoesReferencia()),
      jogando: this.o.jogando(projeto.id),
      pendentes: [...(this.pendentes.get(projeto.id)?.mudancas.values() ?? [])],
      backup:
        meta && meta.caminho.toLowerCase() === caminho.toLowerCase()
          ? { quando: meta.quando, preset: meta.preset }
          : null
    }
  }

  /**
   * Grava as mudanças (cada uma precisa ser de uma chave do arquivo e com valor aceito). Com o jogo
   * aberto, guarda e grava quando ele fechar. `preset`: faz backup antes, para desfazer.
   */
  async gravar(
    projeto: Projeto,
    mudancas: MudancaJogo[],
    preset: PresetJogo | null = null
  ): Promise<ResultadoConfigJogo> {
    const caminho = await this.caminho(projeto)
    if (!caminho) return { ok: false, erro: 'Este projeto não tem configurações pelo LauncherVI.' }
    const texto = await lerArquivo(caminho)
    if (texto === null)
      return {
        ok: false,
        erro: 'O settings.ini ainda não existe: jogue uma vez para o projeto criar.'
      }
    const opcoes = anotarComReferencia(lerSettingsJogo(texto), secoesReferencia()).flatMap(
      (s) => s.opcoes
    )
    for (const m of mudancas) {
      const o = opcoes.find((x) => chaveDe(x) === chaveDe(m))
      if (!o) return { ok: false, erro: `A opção ${m.chave} não está no settings.ini.` }
      if (!valorAceito(o, m.valor))
        return { ok: false, erro: `"${m.valor}" não é um valor aceito por ${m.chave}.` }
    }
    if (!mudancas.length) return { ok: true, adiado: false, info: await this.info(projeto) }

    if (this.o.jogando(projeto.id)) {
      const p = this.pendentes.get(projeto.id) ?? { projeto, mudancas: new Map(), preset: null }
      for (const m of mudancas) p.mudancas.set(chaveDe(m), m)
      if (preset) p.preset = preset
      this.pendentes.set(projeto.id, p)
      return { ok: true, adiado: true, info: await this.info(projeto) }
    }
    try {
      await this.escrever(projeto, caminho, mudancas, preset)
    } catch (e) {
      return { ok: false, erro: `Não deu para gravar o settings.ini: ${(e as Error).message}` }
    }
    return { ok: true, adiado: false, info: await this.info(projeto) }
  }

  private async escrever(
    projeto: Projeto,
    caminho: string,
    mudancas: MudancaJogo[],
    preset: PresetJogo | null
  ): Promise<void> {
    // Lido de novo: o jogo pode ter regravado o arquivo desde que a tela leu.
    const texto = await readFile(caminho, 'utf8')
    if (preset) {
      const pasta = this.pastaBackup(projeto.id)
      await mkdir(pasta, { recursive: true })
      await copyFile(caminho, join(pasta, 'settings.ini'))
      const meta: MetaBackup = { quando: new Date().toISOString(), preset, caminho }
      await writeFile(join(pasta, 'backup.json'), JSON.stringify(meta, null, 2))
    }
    await writeFile(caminho, gravarSettingsJogo(texto, mudancas))
    this.o.registrar?.(
      `settings.ini de ${projeto.id}: ${mudancas.map((m) => `${m.chave}=${m.valor}`).join(', ')}`
    )
  }

  /** Descarta as mudanças guardadas enquanto o jogo está aberto. */
  async descartarPendentes(projeto: Projeto): Promise<InfoConfigJogo | null> {
    this.pendentes.delete(projeto.id)
    return this.info(projeto)
  }

  /** Volta o settings.ini do backup feito antes do último preset (com o jogo fechado). */
  async desfazer(projeto: Projeto): Promise<ResultadoConfigJogo> {
    if (this.o.jogando(projeto.id))
      return { ok: false, erro: 'Feche o jogo antes de desfazer o preset.' }
    const caminho = await this.caminho(projeto)
    const meta = await this.metaBackup(projeto.id)
    if (!caminho || !meta || meta.caminho.toLowerCase() !== caminho.toLowerCase())
      return { ok: false, erro: 'Não há backup do settings.ini desta versão para desfazer.' }
    try {
      await copyFile(join(this.pastaBackup(projeto.id), 'settings.ini'), caminho)
      await rm(this.pastaBackup(projeto.id), { recursive: true, force: true })
    } catch (e) {
      return { ok: false, erro: `Não deu para desfazer: ${(e as Error).message}` }
    }
    this.o.registrar?.(`settings.ini de ${projeto.id}: preset desfeito`)
    return { ok: true, adiado: false, info: await this.info(projeto) }
  }

  /** A partida acabou: grava o que ficou guardado. */
  async aoFecharJogo(projetoId: string): Promise<void> {
    const p = this.pendentes.get(projetoId)
    if (!p || this.o.jogando(projetoId)) return
    this.pendentes.delete(projetoId)
    try {
      const caminho = await this.caminho(p.projeto)
      if (caminho) await this.escrever(p.projeto, caminho, [...p.mudancas.values()], p.preset)
    } catch (e) {
      this.o.registrar?.(`settings.ini de ${projetoId}: não gravou ao fechar o jogo: ${String(e)}`)
    }
    this.o.notificar(projetoId)
  }

  /** O launcher vai fechar com mudanças guardadas: grava assim mesmo (o jogo lê na próxima partida). */
  async gravarTodosPendentes(): Promise<void> {
    for (const [id, p] of [...this.pendentes]) {
      this.pendentes.delete(id)
      try {
        const caminho = await this.caminho(p.projeto)
        if (caminho) await this.escrever(p.projeto, caminho, [...p.mudancas.values()], p.preset)
      } catch {
        // Sem como avisar: o launcher está fechando.
      }
    }
  }
}
