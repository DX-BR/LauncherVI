import { rename, rmdir } from 'node:fs/promises'
import { join } from 'node:path'
import type { Projeto } from '@shared/catalog'
import { downloadAtivo, type EstadoDownload } from '@shared/downloads'
import type {
  InfoInstalacao,
  Instalacao,
  OpcoesDesinstalar,
  OpcoesInstalar,
  ResultadoDesinstalar
} from '@shared/instalacoes'
import type { ResumoProjeto } from '@shared/releases'
import type { Adapter, ContextoAdaptador, VersaoNova } from '../adaptadores/tipos'
import type { ContextoFinalizar, GerenciadorDownloads } from '../download/gerenciador'
import { fazerBackup, restaurarUltimo, type ItemBackup } from './backup'
import type { ArmazemEstado } from './estado'
import { apagarPasta, existe, mesclarPasta, nomeDePasta } from './pastas'
import type { Executor } from './processos'

export interface OpcoesInstalador {
  /** %LOCALAPPDATA%\LauncherVI: tem apps\, downloads\ e backups\. */
  pastaLocal: string
  estado: ArmazemEstado
  downloads: GerenciadorDownloads
  adaptador: (projeto: Projeto) => Adapter
  /** Versões do projeto: a mais nova do canal escolhido, ou a da `tag`. */
  resumir: (projeto: Projeto, tag?: string) => Promise<ResumoProjeto>
  pastaJogo: () => Promise<string | null>
  executar: Executor
  processosNaPasta: (pasta: string) => Promise<string[]>
  agora?: () => Date
}

export class ErroInstalacao extends Error {}

/** Instala, atualiza e desinstala os projetos, usando o adaptador de cada um. */
export class Instalador {
  private readonly ocupados = new Set<string>()
  private readonly agora: () => Date

  constructor(private readonly op: OpcoesInstalador) {
    this.agora = op.agora ?? (() => new Date())
  }

  pastaApps(projetoId: string): string {
    return join(this.op.pastaLocal, 'apps', projetoId)
  }

  pastaBackups(projetoId: string): string {
    return join(this.op.pastaLocal, 'backups', projetoId)
  }

  async listar(projetos: Projeto[]): Promise<InfoInstalacao[]> {
    const lista: InfoInstalacao[] = []
    for (const inst of await this.op.estado.listar()) {
      const info: InfoInstalacao = { ...inst }
      const projeto = projetos.find((p) => p.id === inst.projetoId)
      if (!(await existe(inst.pasta))) info.pastaAusente = true
      else if (projeto) {
        const v = await this.op.adaptador(projeto).lerVersao?.(inst.pasta)
        if (v && v !== inst.tag) info.versaoNoDisco = v
      }
      lista.push(info)
    }
    return lista
  }

  async instalar(
    projeto: Projeto,
    varianteId: string,
    opcoes: OpcoesInstalar = {}
  ): Promise<EstadoDownload> {
    return this.exclusivo(projeto.id, async () => {
      if (await this.op.estado.obter(projeto.id)) {
        throw new ErroInstalacao(
          `${projeto.nome} já está instalado. Use Atualizar ou desinstale antes.`
        )
      }
      const nova = await this.versao(projeto, varianteId, opcoes.tag)
      const ad = this.op.adaptador(projeto)
      const destino = this.pastaVersao(projeto, nova)
      if (await existe(destino)) {
        throw new ErroInstalacao(
          `A pasta ${destino} já existe e não pertence a uma instalação registrada. Apague-a ou mova-a antes de instalar.`
        )
      }
      const componentes = opcoes.componentes?.length ? [...opcoes.componentes] : undefined

      return this.op.downloads.iniciar({
        projetoId: projeto.id,
        varianteId: nova.varianteId,
        tag: nova.versao.tag,
        operacao: 'instalar',
        asset: nova.asset,
        pastaDownload: this.pastaDownload(projeto, nova.versao.tag),
        destino,
        ...(ad.subpastaZip && { subpasta: ad.subpastaZip }),
        finalizar: async (extraida, f) => {
          await rename(extraida, destino)
          try {
            const ctx = await this.contexto(projeto, f, componentes)
            const restaurado = await restaurarUltimo(this.pastaBackups(projeto.id), destino)
            if (restaurado) {
              f.avisar(
                `Saves restaurados do backup de ${new Date(restaurado).toLocaleString('pt-BR')}.`
              )
            }
            await ad.install(ctx, destino)
            await ad.configure(ctx, destino)
            const agora = this.agora().toISOString()
            await this.op.estado.salvar({
              projetoId: projeto.id,
              varianteId: nova.varianteId,
              tag: nova.versao.tag,
              pasta: destino,
              instaladoEm: agora,
              ...(componentes && { componentes })
            })
          } catch (e) {
            // Instalação nova: nada do usuário ficou só aqui (o backup restaurado continua no lugar).
            await apagarPasta(destino)
            throw e
          }
          return destino
        }
      })
    })
  }

  async atualizar(projeto: Projeto): Promise<EstadoDownload> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const nova = await this.versao(projeto, inst.varianteId)
      if (nova.versao.tag === inst.tag) {
        throw new ErroInstalacao(`${projeto.nome} já está na versão mais nova (${inst.tag}).`)
      }
      await this.conferirParado(projeto, [inst.pasta])
      const ad = this.op.adaptador(projeto)
      const plano = ad.planejarAtualizacao(inst, nova)

      const backup = await fazerBackup(
        this.pastaBackups(projeto.id),
        [this.itemBackup(ad, 'atual', inst.tag, inst.pasta)],
        `antes de atualizar de ${inst.tag} para ${nova.versao.tag}`,
        this.agora()
      )

      const porCima = plano.modo === 'por-cima'
      const destino = porCima ? inst.pasta : this.pastaVersao(projeto, nova)
      if (!porCima && (await existe(destino))) {
        throw new ErroInstalacao(
          `A pasta ${destino} já existe e não pertence à instalação. Apague-a ou mova-a antes de atualizar.`
        )
      }

      return this.op.downloads.iniciar({
        projetoId: projeto.id,
        varianteId: inst.varianteId,
        tag: nova.versao.tag,
        operacao: 'atualizar',
        asset: plano.asset,
        pastaDownload: this.pastaDownload(projeto, nova.versao.tag),
        destino,
        ...(ad.subpastaZip && { subpasta: ad.subpastaZip }),
        finalizar: async (extraida, f) => {
          f.etapa(plano.motivo)
          if (backup) f.avisar(`Backup dos saves em ${backup}.`)
          const ctx = await this.contexto(projeto, f, inst.componentes)
          const agora = this.agora().toISOString()
          if (porCima) {
            await mesclarPasta(extraida, destino, ad.preservar)
            await ad.update(ctx, { pasta: destino, modo: 'por-cima' })
            await ad.configure(ctx, destino)
            await this.op.estado.salvar({ ...inst, tag: nova.versao.tag, atualizadoEm: agora })
            return destino
          }
          await rename(extraida, destino)
          try {
            await ad.update(ctx, { pasta: destino, modo: 'pasta-nova', anterior: inst.pasta })
            await ad.configure(ctx, destino)
          } catch (e) {
            await apagarPasta(destino)
            throw e
          }
          await this.op.estado.salvar({
            ...inst,
            tag: nova.versao.tag,
            pasta: destino,
            atualizadoEm: agora,
            anterior: { tag: inst.tag, pasta: inst.pasta }
          })
          // Fica só a versão imediatamente anterior; a de antes dela sai (o backup já foi feito antes).
          if (inst.anterior && inst.anterior.pasta !== destino) {
            f.etapa(`Apagando a versão ${inst.anterior.tag}`)
            await apagarPasta(inst.anterior.pasta).catch(() =>
              f.avisar(`Não deu para apagar a pasta antiga ${inst.anterior!.pasta}.`)
            )
          }
          return destino
        }
      })
    })
  }

  async desinstalar(projeto: Projeto, opcoes: OpcoesDesinstalar): Promise<ResultadoDesinstalar> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const pastas = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
      await this.conferirParado(projeto, pastas)
      const ad = this.op.adaptador(projeto)
      const resultado: ResultadoDesinstalar = { avisos: [] }

      if (opcoes.apagarSaves) {
        await apagarPasta(this.pastaBackups(projeto.id))
      } else {
        const itens = [this.itemBackup(ad, 'atual', inst.tag, inst.pasta)]
        if (inst.anterior)
          itens.push(this.itemBackup(ad, 'anterior', inst.anterior.tag, inst.anterior.pasta))
        const backup = await fazerBackup(
          this.pastaBackups(projeto.id),
          itens,
          'desinstalação',
          this.agora()
        )
        if (backup) resultado.backup = backup
      }

      const ctx = await this.contexto(projeto, {
        signal: new AbortController().signal,
        etapa: () => undefined,
        avisar: (t) => resultado.avisos.push(t)
      })
      await ad.uninstall(ctx, pastas)
      for (const p of pastas) {
        try {
          await apagarPasta(p)
        } catch (e) {
          resultado.avisos.push(
            `Não deu para apagar ${p} (${e instanceof Error ? e.message : String(e)}). Feche o que estiver usando a pasta e apague-a à mão.`
          )
        }
      }
      await apagarPasta(join(this.op.pastaLocal, 'downloads', projeto.id)).catch(() => undefined)
      await rmdir(this.pastaApps(projeto.id)).catch(() => undefined) // só se ficou vazia
      await this.op.estado.remover(projeto.id)
      return resultado
    })
  }

  /** Instalação registrada do projeto (null se não instalado). */
  obter(projetoId: string): Promise<Instalacao | null> {
    return this.op.estado.obter(projetoId)
  }

  /** Há instalação, atualização, desinstalação ou download do projeto em andamento. */
  emOperacao(projetoId: string): boolean {
    return (
      this.ocupados.has(projetoId) ||
      this.op.downloads.listar().some((d) => d.projetoId === projetoId && downloadAtivo(d.fase))
    )
  }

  // ---- auxiliares ----

  /** Uma operação por projeto, e nenhuma enquanto houver download dele em andamento. */
  private async exclusivo<T>(projetoId: string, fn: () => Promise<T>): Promise<T> {
    const ativo = this.op.downloads
      .listar()
      .find((d) => d.projetoId === projetoId && downloadAtivo(d.fase))
    if (this.ocupados.has(projetoId) || ativo) {
      throw new ErroInstalacao('Já há uma operação em andamento para este projeto.')
    }
    this.ocupados.add(projetoId)
    try {
      return await fn()
    } finally {
      this.ocupados.delete(projetoId)
    }
  }

  private async instalacao(projeto: Projeto): Promise<Instalacao> {
    const inst = await this.op.estado.obter(projeto.id)
    if (!inst) throw new ErroInstalacao(`${projeto.nome} não está instalado.`)
    return inst
  }

  private async versao(projeto: Projeto, varianteId: string, tag?: string): Promise<VersaoNova> {
    const resumo = await this.op.resumir(projeto, tag)
    const v = resumo.variantes.find((x) => x.varianteId === varianteId)
    if (!v) throw new ErroInstalacao(`Variante desconhecida: ${varianteId}`)
    if (!v.versao || !v.asset) {
      throw new ErroInstalacao(
        tag
          ? `A versão ${tag} não tem pacote para esta variante.`
          : 'Esta variante não tem versão para baixar.'
      )
    }
    const prefixo = `https://github.com/${projeto.repo}/releases/download/`
    const assets = [v.asset, ...(v.assetAtualizacao ? [v.assetAtualizacao] : [])]
    if (assets.some((a) => !a.url.startsWith(prefixo))) {
      throw new ErroInstalacao('Endereço de download inesperado; o download foi recusado.')
    }
    return v as VersaoNova
  }

  private pastaVersao(projeto: Projeto, nova: VersaoNova): string {
    const tag = nomeDePasta(nova.versao.tag)
    const nome = projeto.variantes.length > 1 ? `${tag}-${nova.varianteId}` : tag
    return join(this.pastaApps(projeto.id), nome)
  }

  private pastaDownload(projeto: Projeto, tag: string): string {
    return join(this.op.pastaLocal, 'downloads', projeto.id, nomeDePasta(tag))
  }

  private itemBackup(
    ad: Adapter,
    papel: ItemBackup['papel'],
    tag: string,
    pasta: string
  ): ItemBackup {
    return { papel, tag, pasta, caminhos: ad.dataPaths(pasta) }
  }

  private async conferirParado(projeto: Projeto, pastas: string[]): Promise<void> {
    for (const p of pastas) {
      const nomes = await this.op.processosNaPasta(p)
      if (nomes.length) {
        throw new ErroInstalacao(
          `${projeto.nome} está aberto (${nomes.join(', ')}). Feche o jogo e o launcher dele antes.`
        )
      }
    }
  }

  private async contexto(
    projeto: Projeto,
    f: ContextoFinalizar,
    componentes?: string[]
  ): Promise<ContextoAdaptador> {
    return {
      projeto,
      pastaJogo: (await this.op.pastaJogo()) ?? null,
      executar: this.op.executar,
      etapa: f.etapa,
      avisar: f.avisar,
      ...(componentes && { componentes })
    }
  }
}
