import { rename, rm, rmdir } from 'node:fs/promises'
import { homedir } from 'node:os'
import { basename, dirname, isAbsolute, join, normalize, resolve } from 'node:path'
import type {
  InfoArmazenamento,
  InfoCacheGpu,
  TipoCacheGpu,
  ResultadoLimparCache,
  ResultadoLiberar
} from '@shared/cache'
import type { FabricanteGpu, Projeto } from '@shared/catalog'
import { downloadAtivo, type EstadoDownload } from '@shared/downloads'
import type {
  InfoBackup,
  InfoInstalacao,
  Instalacao,
  PastaAnterior,
  OpcoesDesinstalar,
  OpcoesInstalar,
  ResultadoDesinstalar,
  ResultadoVoltarVersao
} from '@shared/instalacoes'
import { COPIA_DE } from '@shared/instalacoes'
import type { ResumoProjeto } from '@shared/releases'
import type {
  Adapter,
  ContextoAdaptador,
  PastaCache,
  PlanoAtualizacao,
  SavesExternos,
  VersaoNova
} from '../adaptadores/tipos'
import type { ContextoFinalizar, GerenciadorDownloads } from '../download/gerenciador'
import type { ResultadoCopiaSaves, SavesProjeto } from '@shared/saves'
import { conteineresDeSlot, listarSaves } from '../saves/lerSaves'
import { manterConfiguracoes, pastaSavesDe, substituirSaves } from '../saves/saves'
import {
  assinaturaSaves,
  fazerBackup,
  listarBackups,
  restaurarExternos,
  restaurarUltimo,
  type ItemBackup
} from './backup'
import { apagarDownloadsAbandonados, medirArmazenamento } from './armazenamento'
import { dentroDe, limparPastasCache, type LimitesCache } from './cache'
import {
  apagarCachesD3DOrfaos,
  apagarCachesNvidia,
  cachesD3DDentroDe,
  chaveCachePlaca,
  exesNaPasta,
  gruposAlteradosEntre,
  lerCachePlaca,
  lerD3DSCache,
  type CacheD3D,
  type CachePlaca,
  type FabricantePlaca,
  type ObservacoesPlaca,
  type PastaCachePlaca,
  type ResultadoLimpezaGpu
} from './cacheGpu'

/** Por quanto tempo a leitura do D3DSCache e do cache da placa vale para todos os projetos. */
const VALIDADE_LEITURA_GPU_MS = 60_000
import type { ArmazemEstado } from './estado'
import {
  apagarPasta,
  copiarSeExistir,
  existe,
  medirPasta,
  mesclarPasta,
  nomeDePasta,
  vazia
} from './pastas'
import type { Executor } from './processos'
import { prefixoDownloadEspelho, prefixoDownloadGitHub } from '../github/espelho'

export interface OpcoesInstalador {
  /** %LOCALAPPDATA%\LauncherVI: tem downloads\ e backups\ (e apps\, a pasta de instalação padrão). */
  pastaLocal: string
  /** Pasta onde as instalações novas são criadas (uma subpasta por projeto). Padrão: apps\. */
  pastaInstalacao?: () => Promise<string>
  estado: ArmazemEstado
  downloads: GerenciadorDownloads
  adaptador: (projeto: Projeto) => Adapter
  /** Todos os do catálogo, para achar quem divide uma pasta de cache. */
  projetos?: () => Projeto[]
  /** Versões do projeto: a mais nova do canal escolhido, ou a da `tag`. */
  resumir: (projeto: Projeto, tag?: string) => Promise<ResumoProjeto>
  pastaJogo: () => Promise<string | null>
  /** Fabricante da placa de vídeo principal (para o adaptador escolher o que baixar). */
  gpu?: () => Promise<FabricanteGpu | 'outro' | null>
  executar: Executor
  processosNaPasta: (pasta: string) => Promise<string[]>
  /** O jogo do projeto foi aberto pelo launcher e ainda está rodando. */
  jogoAberto?: (projetoId: string) => boolean
  /** Linha para o log do launcher. */
  registrar?: (linha: string) => void
  /**
   * Caches de shaders fora da instalação: o do DirectX (`D3DSCache`) e os dos drivers das placas
   * (`pastasCachePlaca`), com as `observacoes` de quem usou cada grupo da AMD/Intel. Sem isso, o
   * instalador não mexe neles (testes).
   */
  cachesGpu?: { d3d: string; placa: PastaCachePlaca[]; observacoes?: ObservacoesPlaca }
  agora?: () => Date
}

export class ErroInstalacao extends Error {}

const mb = (b: number): string => `${(b / 1024 / 1024).toFixed(1)} MB`

const mesmoCaminho = (a: string, b: string): boolean =>
  resolve(a).toLowerCase() === resolve(b).toLowerCase()

/** Instala, atualiza e desinstala os projetos, usando o adaptador de cada um. */
export class Instalador {
  private readonly ocupados = new Set<string>()
  private leituraGpu: {
    em: number
    dados: Promise<{ d3d: CacheD3D[]; placa: CachePlaca[] }>
  } | null = null
  private readonly agora: () => Date

  constructor(private readonly op: OpcoesInstalador) {
    this.agora = op.agora ?? (() => new Date())
  }

  /** Pasta das instalações novas do projeto (segue a pasta de instalação escolhida). */
  async pastaApps(projetoId: string): Promise<string> {
    const raiz = (await this.op.pastaInstalacao?.()) ?? join(this.op.pastaLocal, 'apps')
    return join(raiz, projetoId)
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
      const destino = await this.pastaVersao(projeto, nova)
      if (await existe(destino)) {
        throw new ErroInstalacao(
          `A pasta ${destino} já existe e não pertence a uma instalação registrada. Apague-a ou mova-a antes de instalar.`
        )
      }
      const componentes = opcoes.componentes?.length ? [...opcoes.componentes] : undefined
      const copiarDe = opcoes.copiarDe
        ? await this.origemDaCopia(projeto, opcoes.copiarDe)
        : undefined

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
            const ctx = {
              ...(await this.contexto(projeto, f, componentes)),
              ...(copiarDe && { copiarDe })
            }
            const restaurado = await restaurarUltimo(this.pastaBackups(projeto.id), destino)
            if (restaurado) {
              f.avisar(
                `Saves restaurados do backup de ${new Date(restaurado).toLocaleString('pt-BR')}.`
              )
            }
            await ad.install(ctx, destino)
            await ad.configure(ctx, destino)
            const externos = await restaurarExternos(
              this.pastaBackups(projeto.id),
              (await ad.savesExternos?.(destino)) ?? []
            )
            if (externos.length) f.avisar(`Saves restaurados do backup em ${externos.join(', ')}.`)
            const agora = this.agora().toISOString()
            await this.op.estado.salvar({
              projetoId: projeto.id,
              varianteId: nova.varianteId,
              tag: nova.versao.tag,
              publicadoEm: nova.versao.publicadoEm,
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
      // Ex.: versão de teste instalada e o canal estável ligado: a "mais nova" do canal é mais antiga.
      const dataAtual = await this.dataDaVersao(projeto, inst)
      if (dataAtual && nova.versao.publicadoEm < dataAtual) {
        throw new ErroInstalacao(
          `A versão instalada (${inst.tag}) é mais nova que a ${nova.versao.tag}. Para voltar a ela, escolha-a na lista de versões.`
        )
      }
      const ad = this.op.adaptador(projeto)
      return this.aplicarVersao(
        projeto,
        inst,
        nova,
        ad.planejarAtualizacao(inst, nova),
        'atualizar'
      )
    })
  }

  /**
   * Troca a instalação para outra versão (mais nova ou mais antiga) ou outra variante, com backup
   * dos saves antes. Voltar de versão e trocar de variante vão sempre para uma pasta nova (a atual
   * fica como volta), para não misturar arquivos de versões diferentes.
   */
  async trocarVersao(projeto: Projeto, varianteId: string, tag: string): Promise<EstadoDownload> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      if (varianteId === inst.varianteId && tag === inst.tag) {
        throw new ErroInstalacao(
          `A versão ${tag} já é a instalada. Para refazer os arquivos dela, use Reparar.`
        )
      }
      return this.trocarPara(projeto, inst, varianteId, tag, false)
    })
  }

  /** `volta`: voltando da versão que caiu (aviso de crash), que passa a ser pulada. */
  private async trocarPara(
    projeto: Projeto,
    inst: Instalacao,
    varianteId: string,
    tag: string,
    volta: boolean
  ): Promise<EstadoDownload> {
    const nova = await this.versao(projeto, varianteId, tag)
    const ad = this.op.adaptador(projeto)
    const natural = ad.planejarAtualizacao(inst, nova)

    let motivoPastaNova: string | null = null
    if (varianteId !== inst.varianteId) motivoPastaNova = `troca de variante (${nova.nome})`
    else {
      const dataAtual = await this.dataDaVersao(projeto, inst)
      if (!dataAtual) motivoPastaNova = `a data da versão instalada (${inst.tag}) não foi achada`
      else if (nova.versao.publicadoEm < dataAtual)
        motivoPastaNova = `volta de ${inst.tag} para ${tag}`
    }
    const plano: PlanoAtualizacao = motivoPastaNova
      ? { modo: 'pasta-nova', asset: nova.asset, motivo: `pasta nova (${motivoPastaNova})` }
      : natural
    return this.aplicarVersao(projeto, inst, nova, plano, 'trocar', volta)
  }

  /**
   * "Voltar à versão anterior" do aviso de crash: volta para a versão de antes da última troca e
   * deixa de oferecer a que caiu. Com a pasta dela guardada, troca na hora (backup dos saves das
   * duas, os saves da atual vão para ela e as pastas trocam de papel); senão, baixa de novo.
   */
  async voltarVersao(projeto: Projeto): Promise<ResultadoVoltarVersao> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const troca = inst.trocaVersao
      if (!troca || troca.tag === inst.tag)
        throw new ErroInstalacao('Não há versão anterior registrada para voltar.')
      const ant = inst.anterior
      if (
        ant &&
        ant.tag === troca.tag &&
        (ant.varianteId ?? inst.varianteId) === troca.varianteId &&
        ant.pasta !== inst.pasta &&
        (await existe(ant.pasta))
      )
        return this.voltarParaGuardada(projeto, inst, { ...ant, varianteId: troca.varianteId })
      await this.trocarPara(projeto, inst, troca.varianteId, troca.tag, true)
      return { baixando: true, tag: troca.tag }
    })
  }

  private async voltarParaGuardada(
    projeto: Projeto,
    inst: Instalacao,
    ant: Required<Pick<PastaAnterior, 'tag' | 'pasta' | 'varianteId'>> & PastaAnterior
  ): Promise<ResultadoVoltarVersao> {
    await this.conferirParado(projeto, [inst.pasta, ant.pasta])
    const ad = this.op.adaptador(projeto)
    const backup = await fazerBackup(
      this.pastaBackups(projeto.id),
      await this.itensBackup(ad, inst, true),
      `antes de voltar de ${inst.tag} para ${ant.tag}`,
      this.agora()
    )
    // O progresso feito na versão que caiu vai junto. O options.ini é de cada versão: fica o dela.
    // Só o que as duas versões usam: entre linhas diferentes do projeto, as teclas mudam de formato.
    const daGuardada = new Set(ad.dataPaths(ant.pasta))
    for (const rel of ad
      .dataPaths(inst.pasta)
      .filter((r) => daGuardada.has(r) && r.toLowerCase() !== 'options.ini'))
      await copiarSeExistir(join(inst.pasta, rel), join(ant.pasta, rel))
    const avisos: string[] = []
    const ctx = await this.contexto(
      projeto,
      {
        signal: new AbortController().signal,
        etapa: () => undefined,
        avisar: (a) => avisos.push(a)
      },
      inst.componentes
    )
    await ad.configure(ctx, ant.pasta)
    const publicadoEm =
      ant.publicadoEm ??
      (inst.trocaVersao?.tag === ant.tag ? inst.trocaVersao.publicadoEm : undefined) ??
      (await this.dataDaVersao(projeto, {
        ...inst,
        tag: ant.tag,
        varianteId: ant.varianteId,
        publicadoEm: undefined
      })) ??
      undefined
    const nova: Instalacao = {
      ...inst,
      varianteId: ant.varianteId,
      tag: ant.tag,
      pasta: ant.pasta,
      atualizadoEm: this.agora().toISOString(),
      anterior: {
        tag: inst.tag,
        pasta: inst.pasta,
        varianteId: inst.varianteId,
        ...(inst.publicadoEm && { publicadoEm: inst.publicadoEm })
      },
      pularVersao: inst.tag
    }
    if (publicadoEm) nova.publicadoEm = publicadoEm
    else delete nova.publicadoEm
    delete nova.trocaVersao
    await this.op.estado.salvar(nova)
    this.op.registrar?.(
      `${projeto.nome}: voltou de ${inst.tag} para ${ant.tag} depois de um crash (pasta guardada ${ant.pasta}).`
    )
    return { baixando: false, tag: ant.tag, ...(backup && { backup }), avisos }
  }

  /** Volta a oferecer a versão pulada depois de um crash. */
  async naoPularVersao(projeto: Projeto): Promise<void> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      if (!inst.pularVersao) return
      delete inst.pularVersao
      await this.op.estado.salvar(inst)
    })
  }

  /**
   * Baixa de novo a versão instalada e extrai por cima (com backup dos saves antes), mantendo os
   * arquivos que o adaptador preserva, e refaz os passos de instalação. Também recria a pasta se
   * ela sumiu. Se o projeto se atualizou sozinho (Clancy), repara a versão que está no disco.
   */
  async reparar(projeto: Projeto): Promise<EstadoDownload> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const ad = this.op.adaptador(projeto)
      const noDisco = (await existe(inst.pasta)) ? await ad.lerVersao?.(inst.pasta) : null
      let nova: VersaoNova
      try {
        nova = await this.versao(projeto, inst.varianteId, noDisco ?? inst.tag)
      } catch (e) {
        if (!noDisco || noDisco === inst.tag) throw e
        nova = await this.versao(projeto, inst.varianteId, inst.tag)
      }
      await this.conferirParado(projeto, [inst.pasta])
      const backup = await fazerBackup(
        this.pastaBackups(projeto.id),
        await this.itensBackup(ad, inst, false),
        `antes de reparar ${inst.tag}`,
        this.agora()
      )
      const destino = inst.pasta

      return this.op.downloads.iniciar({
        projetoId: projeto.id,
        varianteId: inst.varianteId,
        tag: nova.versao.tag,
        operacao: 'reparar',
        asset: nova.asset,
        pastaDownload: this.pastaDownload(projeto, nova.versao.tag),
        destino,
        ...(ad.subpastaZip && { subpasta: ad.subpastaZip }),
        finalizar: async (extraida, f) => {
          f.etapa('Restaurando os arquivos do pacote')
          if (backup) f.avisar(`Backup dos saves em ${backup}.`)
          const ctx = await this.contexto(projeto, f, inst.componentes)
          await mesclarPasta(extraida, destino, ad.preservar)
          await ad.install(ctx, destino)
          await ad.configure(ctx, destino)
          await this.op.estado.salvar({
            ...inst,
            tag: nova.versao.tag,
            publicadoEm: nova.versao.publicadoEm,
            ...(nova.versao.tag !== inst.tag && { atualizadoEm: this.agora().toISOString() })
          })
          return destino
        }
      })
    })
  }

  /** Backups dos saves do projeto, do mais novo para o mais velho. */
  async backups(projetoId: string): Promise<InfoBackup[]> {
    return (await listarBackups(this.pastaBackups(projetoId))).map((b) => ({
      nome: basename(b.pasta),
      pasta: b.pasta,
      criadoEm: b.manifesto.criadoEm,
      motivo: b.manifesto.motivo,
      versoes: b.manifesto.pastas.filter((p) => p.papel !== 'externo').map((p) => p.tag)
    }))
  }

  /** Backup dos saves feito pelo usuário (com o jogo fechado). Devolve a pasta do backup. */
  async backupAgora(projeto: Projeto): Promise<string> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const pastas = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
      await this.conferirParado(projeto, pastas)
      const ad = this.op.adaptador(projeto)
      const backup = await fazerBackup(
        this.pastaBackups(projeto.id),
        await this.itensBackup(ad, inst, true),
        'manual',
        this.agora()
      )
      if (!backup) throw new ErroInstalacao('Ainda não há saves nem configurações para guardar.')
      return backup
    })
  }

  /** Pasta `saves` do projeto instalado (null: não instalado). */
  async pastaSaves(projeto: Projeto): Promise<string | null> {
    const inst = await this.op.estado.obter(projeto.id)
    return inst ? pastaSavesDe(this.op.adaptador(projeto), inst.pasta) : null
  }

  /** Saves do projeto instalado, lidos sem gravar (etapa 9.1). */
  async saves(projeto: Projeto): Promise<SavesProjeto> {
    const pasta = await this.pastaSaves(projeto)
    return { pasta, saves: pasta ? await listarSaves(pasta) : [] }
  }

  /**
   * Troca os saves do projeto pelos de `origem` (uma pasta `saves`), com backup dos atuais antes
   * (etapa 9.2). Recusa com o jogo aberto ou outra operação em andamento.
   */
  async copiarSaves(
    projeto: Projeto,
    origem: string,
    rotuloOrigem: string,
    op: {
      /** `origem` é uma cópia temporária: as configurações do jogo do destino entram nela. */
      manterConfiguracoes?: boolean
    } = {}
  ): Promise<ResultadoCopiaSaves> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      if (this.op.jogoAberto?.(projeto.id))
        throw new ErroInstalacao(
          `${projeto.nome} está aberto. Feche o jogo antes de trocar os saves.`
        )
      await this.conferirParado(projeto, [inst.pasta])
      const ad = this.op.adaptador(projeto)
      const destino = await pastaSavesDe(ad, inst.pasta)
      const saves = await listarSaves(origem)
      if (saves.length === 0) throw new ErroInstalacao(`Não há saves em ${rotuloOrigem}.`)
      const backup = await fazerBackup(
        this.pastaBackups(projeto.id),
        await this.itensBackup(ad, inst, false),
        `antes de copiar os saves de ${rotuloOrigem}`,
        this.agora()
      )
      if (op.manterConfiguracoes) await manterConfiguracoes(origem, destino)
      await substituirSaves(origem, destino)
      this.op.registrar?.(
        `saves: ${projeto.id} recebeu os saves de ${origem} (backup: ${backup ?? 'nenhum'})`
      )
      return { backup, copiados: saves.length }
    })
  }

  /**
   * Começar a história do zero: backup dos saves e remoção dos slots da campanha. O perfil e as
   * configurações do jogo ficam. `copiados` = slots tirados.
   */
  async zerarSaves(projeto: Projeto): Promise<ResultadoCopiaSaves> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      if (this.op.jogoAberto?.(projeto.id))
        throw new ErroInstalacao(
          `${projeto.nome} está aberto. Feche o jogo antes de trocar os saves.`
        )
      await this.conferirParado(projeto, [inst.pasta])
      const ad = this.op.adaptador(projeto)
      const slots = await conteineresDeSlot(await pastaSavesDe(ad, inst.pasta))
      if (slots.length === 0) return { backup: null, copiados: 0 }
      const backup = await fazerBackup(
        this.pastaBackups(projeto.id),
        await this.itensBackup(ad, inst, false),
        'antes de começar a história do zero',
        this.agora()
      )
      for (const s of slots) await rm(s, { recursive: true, force: true })
      this.op.registrar?.(
        `saves: ${projeto.id} começou do zero (${slots.length} slots; backup: ${backup ?? 'nenhum'})`
      )
      return { backup, copiados: slots.length }
    })
  }

  /**
   * Backup automático antes de jogar (etapa 9.3): só se os saves mudaram desde o último backup.
   * Devolve a pasta do backup, ou null se não precisou. Com outra operação em andamento, lança.
   */
  async backupAntesDeJogar(projeto: Projeto): Promise<string | null> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const ad = this.op.adaptador(projeto)
      const itens = await this.itensBackup(ad, inst, false)
      const [ultimo] = await listarBackups(this.pastaBackups(projeto.id))
      if (ultimo?.manifesto.assinatura === (await assinaturaSaves(itens))) return null
      return fazerBackup(this.pastaBackups(projeto.id), itens, 'antes de jogar', this.agora())
    })
  }

  /**
   * Faz backup, baixa e aplica a versão escolhida (por cima ou numa pasta nova). Numa pasta nova,
   * copia os saves da atual para os adaptadores que não fazem isso sozinhos (`migraPastaNova`).
   */
  private async aplicarVersao(
    projeto: Projeto,
    inst: Instalacao,
    nova: VersaoNova,
    plano: PlanoAtualizacao,
    operacao: 'atualizar' | 'trocar',
    volta = false
  ): Promise<EstadoDownload> {
    await this.conferirParado(projeto, [inst.pasta])
    const ad = this.op.adaptador(projeto)
    const copiarSaves = plano.modo === 'pasta-nova' && !ad.migraPastaNova
    /** A versão de antes vira a volta oferecida no aviso de crash; numa volta, a que caiu é pulada. */
    const registro = (agora: string, base: Instalacao): Instalacao => {
      const r: Instalacao = { ...base }
      delete r.trocaVersao
      delete r.pularVersao
      if (volta) r.pularVersao = inst.tag
      else
        r.trocaVersao = {
          tag: inst.tag,
          varianteId: inst.varianteId,
          ...(inst.publicadoEm && { publicadoEm: inst.publicadoEm }),
          em: agora
        }
      return r
    }

    const backup = await fazerBackup(
      this.pastaBackups(projeto.id),
      await this.itensBackup(ad, inst, false),
      `antes de ${operacao === 'atualizar' ? 'atualizar' : 'trocar'} de ${inst.tag} para ${nova.versao.tag}`,
      this.agora()
    )

    const porCima = plano.modo === 'por-cima'
    let destino = porCima ? inst.pasta : await this.pastaVersao(projeto, nova)
    // A pasta atual pode ter o nome da versão de destino (atualizações por cima mantêm o nome).
    if (!porCima && destino === inst.pasta) destino = await this.pastaLivre(destino)
    // Voltar para a versão anterior: a pasta dela é substituída (os saves dela já foram para o
    // backup quando ela era a atual).
    const substituiAnterior = !porCima && destino === inst.anterior?.pasta
    if (!porCima && !substituiAnterior && (await existe(destino))) {
      throw new ErroInstalacao(
        `A pasta ${destino} já existe e não pertence à instalação. Apague-a ou mova-a antes de continuar.`
      )
    }

    return this.op.downloads.iniciar({
      projetoId: projeto.id,
      varianteId: nova.varianteId,
      tag: nova.versao.tag,
      operacao,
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
          await this.op.estado.salvar(
            registro(agora, {
              ...inst,
              varianteId: nova.varianteId,
              tag: nova.versao.tag,
              publicadoEm: nova.versao.publicadoEm,
              atualizadoEm: agora
            })
          )
          return destino
        }
        if (substituiAnterior) {
          f.etapa(`Substituindo a pasta antiga da ${inst.anterior!.tag}`)
          await this.substituirGuardandoCache(extraida, destino)
        } else await rename(extraida, destino)
        try {
          if (copiarSaves) {
            f.etapa('Copiando saves e configurações da versão atual')
            for (const rel of ad.dataPaths(inst.pasta))
              await copiarSeExistir(join(inst.pasta, rel), join(destino, rel))
          }
          await ad.update(ctx, { pasta: destino, modo: 'pasta-nova', anterior: inst.pasta })
          // Os mods vão junto, a não ser que a versão nova já traga a própria pasta mods.
          if (ad.mods && (await vazia(ad.mods.pasta(destino))))
            await copiarSeExistir(ad.mods.pasta(inst.pasta), ad.mods.pasta(destino))
          await ad.configure(ctx, destino)
        } catch (e) {
          await apagarPasta(destino)
          throw e
        }
        await this.op.estado.salvar(
          registro(agora, {
            ...inst,
            varianteId: nova.varianteId,
            tag: nova.versao.tag,
            publicadoEm: nova.versao.publicadoEm,
            pasta: destino,
            atualizadoEm: agora,
            anterior: {
              tag: inst.tag,
              pasta: inst.pasta,
              varianteId: inst.varianteId,
              ...(inst.publicadoEm && { publicadoEm: inst.publicadoEm })
            }
          })
        )
        // Fica só a versão imediatamente anterior; a de antes dela sai (o backup já foi feito antes).
        if (inst.anterior && !substituiAnterior && inst.anterior.pasta !== inst.pasta) {
          f.etapa(`Apagando a versão ${inst.anterior.tag}`)
          await apagarPasta(inst.anterior.pasta).catch(() =>
            f.avisar(`Não deu para apagar a pasta antiga ${inst.anterior!.pasta}.`)
          )
        }
        await this.limparCachesGpuOrfaos([projeto.id])
        return destino
      }
    })
  }

  async desinstalar(projeto: Projeto, opcoes: OpcoesDesinstalar): Promise<ResultadoDesinstalar> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const pastas = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
      await this.conferirParado(projeto, pastas)
      const ad = this.op.adaptador(projeto)
      const resultado: ResultadoDesinstalar = { avisos: [] }
      // Antes do uninstall do adaptador, que muda a configuração de fora (VODKA).
      const caches = opcoes.apagarCache ? await this.cachesExternos(ad, inst) : []
      const saves = (await ad.savesExternos?.(inst.pasta)) ?? []
      // O cache da placa do projeto, visto antes de a pasta sair (a NVIDIA separa pelo nome do exe).
      const placa =
        opcoes.apagarCache && this.op.cachesGpu
          ? await this.placaDoProjeto(projeto.id, await lerCachePlaca(this.op.cachesGpu.placa))
          : []

      if (opcoes.apagarSaves) {
        await apagarPasta(this.pastaBackups(projeto.id))
      } else {
        const backup = await fazerBackup(
          this.pastaBackups(projeto.id),
          await this.itensBackup(ad, inst, true),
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

      const externasApagadas: string[] = []
      if (opcoes.apagarSaves) {
        for (const s of saves) {
          if (!s.doLauncher) {
            resultado.avisos.push(
              `Os saves em ${s.caminho} ficaram (pasta escolhida na configuração do projeto).`
            )
            continue
          }
          try {
            await apagarPasta(s.caminho)
            externasApagadas.push(s.caminho)
          } catch (e) {
            resultado.avisos.push(
              `Não deu para apagar os saves em ${s.caminho} (${e instanceof Error ? e.message : String(e)}).`
            )
          }
        }
      }
      for (const c of caches) if (c.fica) resultado.avisos.push(c.fica)
      const sair = caches.filter((c) => !c.fica).map((c) => c.cache)
      if (sair.length) {
        try {
          // Mesmas conferências de limpar o cache; depois a pasta vazia também sai.
          const r = await limparPastasCache({
            declaradas: sair,
            limites: await this.limitesCache(inst)
          })
          resultado.cacheApagadoBytes = r.liberadoBytes
          resultado.avisos.push(...r.avisos)
          for (const c of sair) {
            await rmdir(c.caminho).catch(() => undefined)
            if (!(await existe(c.caminho))) externasApagadas.push(c.caminho)
          }
        } catch (e) {
          resultado.avisos.push(
            `O cache fora da instalação ficou (${e instanceof Error ? e.message : String(e)}).`
          )
        }
      }
      this.registrarDesinstalacao(projeto, inst, caches, saves, opcoes, resultado)
      // Pastas de dados do launcher que ficaram vazias (ex.: dados\bandaid\).
      for (const pai of new Set(externasApagadas.map((p) => dirname(p))))
        if (dentroDe(pai, this.op.pastaLocal)) await rmdir(pai).catch(() => undefined)
      // A pasta do projeto só sai se ficou vazia (as pastas podem estar em lugares diferentes, se a
      // pasta de instalação mudou depois).
      for (const pai of new Set(pastas.map((p) => dirname(p))))
        await rmdir(pai).catch(() => undefined)
      await this.op.estado.remover(projeto.id)
      await this.limparCachesGpuOrfaos([projeto.id])
      if (placa.length) await this.apagarCachePlacaDoProjeto(placa, resultado)
      await this.op.cachesGpu?.observacoes?.esquecer(projeto.id)
      return resultado
    })
  }

  /**
   * Apaga o conteúdo das pastas de cache do projeto (todas, ou só `caminhos`, que precisam estar
   * entre as declaradas pelo adaptador). As pastas ficam. Recusa com o jogo aberto ou com outra
   * operação em andamento no projeto.
   */
  async limparCache(projeto: Projeto, caminhos?: string[]): Promise<ResultadoLimparCache> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      if (this.op.jogoAberto?.(projeto.id))
        throw new ErroInstalacao(
          `${projeto.nome} está aberto. Feche o jogo antes de limpar o cache.`
        )
      await this.conferirParado(projeto, [
        inst.pasta,
        ...(inst.anterior ? [inst.anterior.pasta] : [])
      ])
      const ad = this.op.adaptador(projeto)
      const r = await limparPastasCache({
        declaradas: await ad.pastasCache(inst.pasta),
        ...(caminhos && { caminhos }),
        limites: await this.limitesCache(inst)
      }).catch((e: unknown) => {
        throw new ErroInstalacao(e instanceof Error ? e.message : String(e))
      })
      this.op.registrar?.(
        `Cache de ${projeto.nome} (${inst.tag}) limpo: ${mb(r.liberadoBytes)} liberados. ` +
          (r.pastas
            .map((p) => `${p.caminho}: ${p.arquivos} arquivos, ${mb(p.liberadoBytes)}`)
            .join('; ') || 'nenhuma pasta de cache no disco') +
          (r.avisos.length ? ` Avisos: ${r.avisos.join(' ')}` : '')
      )
      return r
    })
  }

  /**
   * Espaço do próprio launcher (downloads, cache da API e backups) e os caches de shaders dos
   * projetos fora dele (`projetoIds`: os do catálogo).
   */
  async armazenamento(projetoIds: string[] = []): Promise<InfoArmazenamento> {
    const info = await medirArmazenamento(
      this.op.pastaLocal,
      (id) => this.emOperacao(id),
      this.agora()
    )
    const gpu = await this.resumoCachesGpu(projetoIds).catch(() => null)
    if (gpu) info.cachesGpu = gpu
    return info
  }

  /** Leitura do D3DSCache e do cache da placa, guardada por um minuto para todos os projetos. */
  private lerCachesGpu(): Promise<{ d3d: CacheD3D[]; placa: CachePlaca[] }> | null {
    const gpu = this.op.cachesGpu
    if (!gpu) return null
    const agora = Date.now()
    if (!this.leituraGpu || agora - this.leituraGpu.em > VALIDADE_LEITURA_GPU_MS) {
      const dados = Promise.all([lerD3DSCache(gpu.d3d), lerCachePlaca(gpu.placa)]).then(
        ([d3d, placa]) => ({ d3d, placa })
      )
      this.leituraGpu = { em: agora, dados }
      dados.catch(() => {
        if (this.leituraGpu?.dados === dados) this.leituraGpu = null
      })
    }
    return this.leituraGpu.dados
  }

  /** Pastas `<pasta de instalação>\<projeto>` onde ficam (ou ficavam) as versões dos projetos. */
  private async pastasDosProjetos(projetoIds: string[]): Promise<string[]> {
    const raizes = new Set([join(this.op.pastaLocal, 'apps')])
    const escolhida = await this.op.pastaInstalacao?.()
    if (escolhida) raizes.add(escolhida)
    for (const inst of await this.op.estado.listar()) raizes.add(dirname(dirname(inst.pasta)))
    return [...raizes].flatMap((r) => projetoIds.map((id) => join(r, id)))
  }

  /**
   * Quem usa o cache da placa: cada projeto instalado com os nomes dos exes dele (NVIDIA separa
   * por nome) e os grupos que ele alterou nas partidas (AMD e Intel, onde o nome é um hash).
   */
  private async usuariosDaPlaca(): Promise<
    { projetoId: string; exes: Set<string>; grupos: Set<string> }[]
  > {
    const observadas = (await this.op.cachesGpu?.observacoes?.ler()) ?? {}
    const lista = []
    for (const inst of await this.op.estado.listar()) {
      const pastas = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
      const exes = new Set((await Promise.all(pastas.map((p) => exesNaPasta(p)))).flat())
      lista.push({ projetoId: inst.projetoId, exes, grupos: new Set(observadas[inst.projetoId]) })
    }
    return lista
  }

  /** O grupo do cache da placa é do projeto: exe de mesmo nome ou alterado numa partida dele. */
  private static usa(u: { exes: Set<string>; grupos: Set<string> }, c: CachePlaca): boolean {
    return (c.exe !== null && u.exes.has(c.exe)) || u.grupos.has(chaveCachePlaca(c))
  }

  /** Os grupos do cache da placa do projeto e, para cada um, os outros projetos que o usam. */
  private async placaDoProjeto(
    projetoId: string,
    placa: CachePlaca[]
  ): Promise<{ cache: CachePlaca; outros: string[] }[]> {
    const usuarios = await this.usuariosDaPlaca()
    const meu = usuarios.find((u) => u.projetoId === projetoId)
    if (!meu) return []
    return placa
      .filter((c) => Instalador.usa(meu, c))
      .map((cache) => ({
        cache,
        outros: usuarios
          .filter((u) => u.projetoId !== projetoId && Instalador.usa(u, cache))
          .map((u) => u.projetoId)
      }))
  }

  /**
   * Depois de uma partida: anota os grupos do cache da placa (AMD/Intel) alterados nela como do
   * projeto. Se outro jogo rodou junto, o grupo dele também entra; limpar esse grupo só faz o
   * outro jogo recompilar os shaders.
   */
  async observarPartida(projetoId: string, desde: number, ate: number): Promise<void> {
    const gpu = this.op.cachesGpu
    if (!gpu?.observacoes) return
    try {
      const chaves = await gruposAlteradosEntre(gpu.placa, desde, ate)
      if (chaves.length) {
        await gpu.observacoes.anotar(projetoId, chaves)
        this.leituraGpu = null
      }
    } catch (e) {
      this.op.registrar?.(
        `Não deu para anotar o cache da placa de ${projetoId} (${e instanceof Error ? e.message : String(e)}).`
      )
    }
  }

  /** Caches de shaders do projeto fora da instalação (DirectX e placa de vídeo). */
  async cacheGpu(inst: Instalacao): Promise<InfoCacheGpu | null> {
    const leitura = this.lerCachesGpu()
    if (!leitura) return null
    const gpu = this.op.cachesGpu!
    const { d3d, placa } = await leitura
    const pastas = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
    const directx = cachesD3DDentroDe(d3d, pastas)
    const meus = await this.placaDoProjeto(inst.projetoId, placa)
    const fabricante = meus[0]?.cache.fabricante ?? (await this.fabricantePlaca())
    return {
      directx: {
        caminho: gpu.d3d,
        bytes: directx.reduce((s, c) => s + c.bytes, 0),
        pastas: directx.length
      },
      placa: {
        fabricante,
        caminho:
          meus[0]?.cache.pasta ?? gpu.placa.find((p) => p.fabricante === fabricante)?.pasta ?? '',
        bytes: meus.reduce((s, m) => s + m.cache.bytes, 0),
        exes: [...new Set(meus.flatMap((m) => (m.cache.exe ? [m.cache.exe] : [])))].sort(),
        compartilhadoCom: [...new Set(meus.flatMap((m) => m.outros))]
      }
    }
  }

  /** Fabricante da placa principal, para o rótulo quando o projeto ainda não tem cache nela. */
  private async fabricantePlaca(): Promise<FabricantePlaca> {
    const f = await this.op.gpu?.().catch(() => null)
    return f === 'amd' || f === 'intel' ? f : 'nvidia'
  }

  private async resumoCachesGpu(
    projetoIds: string[]
  ): Promise<NonNullable<InfoArmazenamento['cachesGpu']> | null> {
    const leitura = this.lerCachesGpu()
    if (!leitura) return null
    const { d3d, placa } = await leitura
    const directx = cachesD3DDentroDe(d3d, await this.pastasDosProjetos(projetoIds))
    let sobra = 0
    for (const c of directx) if (!(await existe(c.exe!))) sobra += c.bytes
    const usuarios = await this.usuariosDaPlaca()
    return {
      directxBytes: directx.reduce((s, c) => s + c.bytes, 0),
      directxSobraBytes: sobra,
      placaBytes: placa
        .filter((c) => usuarios.some((u) => Instalador.usa(u, c)))
        .reduce((s, c) => s + c.bytes, 0)
    }
  }

  /** Apaga de `downloads\` o que não pertence a um download em andamento ou pausado. */
  async apagarDownloadsAbandonados(): Promise<ResultadoLiberar> {
    const r = await apagarDownloadsAbandonados(this.op.pastaLocal, (id, fn) =>
      this.exclusivo(id, fn)
    )
    this.op.registrar?.(
      `Downloads abandonados apagados: ${mb(r.liberadoBytes)} liberados.` +
        (r.avisos.length ? ` Avisos: ${r.avisos.join(' ')}` : '')
    )
    return r
  }

  /**
   * Apaga a pasta da versão anterior guardada como volta, com backup dos saves dela antes. Depois
   * disso, voltar para ela exige baixar de novo.
   */
  async apagarVersaoAnterior(projeto: Projeto): Promise<ResultadoLiberar> {
    return this.exclusivo(projeto.id, async () => {
      const inst = await this.instalacao(projeto)
      const ant = inst.anterior
      if (!ant) throw new ErroInstalacao(`${projeto.nome} não tem versão anterior guardada.`)
      const semAnterior: Instalacao = { ...inst }
      delete semAnterior.anterior
      const r: ResultadoLiberar = { liberadoBytes: 0, avisos: [] }
      const pastaJogo = await this.op.pastaJogo()
      const motivo = this.motivoNaoApagarAnterior(projeto, ant.pasta, [
        inst.pasta,
        ...(pastaJogo ? [pastaJogo] : [])
      ])
      if (motivo) throw new ErroInstalacao(motivo)

      if (await existe(ant.pasta)) {
        await this.conferirParado(projeto, [ant.pasta])
        const ad = this.op.adaptador(projeto)
        const backup = await fazerBackup(
          this.pastaBackups(projeto.id),
          [this.itemBackup(ad, 'anterior', ant.tag, ant.pasta)],
          `antes de apagar a versão anterior ${ant.tag}`,
          this.agora()
        )
        if (backup) r.avisos.push(`Backup dos saves da ${ant.tag} em ${backup}.`)
        const tamanho = (await medirPasta(ant.pasta))?.bytes ?? 0
        try {
          await apagarPasta(ant.pasta)
        } catch (e) {
          const sobrou = (await medirPasta(ant.pasta))?.bytes ?? 0
          throw new ErroInstalacao(
            `Não deu para apagar ${ant.pasta} (${e instanceof Error ? e.message : String(e)}); ${mb(tamanho - sobrou)} foram liberados. Feche o que estiver usando a pasta e tente de novo.`
          )
        }
        r.liberadoBytes = tamanho
      }
      await this.op.estado.salvar(semAnterior)
      await this.limparCachesGpuOrfaos([projeto.id])
      this.op.registrar?.(
        `Versão anterior de ${projeto.nome} (${ant.tag}) apagada: ${ant.pasta}, ${mb(r.liberadoBytes)} liberados.` +
          (r.avisos.length ? ` ${r.avisos.join(' ')}` : '')
      )
      return r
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

  /**
   * Apaga o cache do DirectX (D3DSCache) das versões dos projetos que já saíram do disco: o
   * Windows separa esse cache pelo caminho completo do exe, então cada versão instalada numa pasta
   * nova deixa o da anterior sem uso. Só olha exes dentro de `<pasta de instalação>\<projeto>`.
   */
  async limparCachesGpuOrfaos(projetoIds: string[]): Promise<ResultadoLimpezaGpu | null> {
    const gpu = this.op.cachesGpu
    if (!gpu || projetoIds.length === 0) return null
    try {
      const r = await apagarCachesD3DOrfaos(await this.pastasDosProjetos(projetoIds), gpu.d3d)
      if (r.apagados.length) this.leituraGpu = null
      if (r.apagados.length)
        this.op.registrar?.(
          `Cache do DirectX de versões que não existem mais: ${r.apagados.length} pasta(s) apagada(s), ${mb(r.bytes)} liberados.`
        )
      return r
    } catch (e) {
      this.op.registrar?.(
        `Não deu para limpar o cache do DirectX antigo (${e instanceof Error ? e.message : String(e)}).`
      )
      return null
    }
  }

  /**
   * Apaga, a pedido, o cache de shaders do sistema do projeto: o do DirectX das versões
   * instaladas (atual e anterior) ou o da placa de vídeo dos exes delas. O da placa pode ser
   * compartilhado (exe de mesmo nome em outro projeto): a tela confirma antes, e o jogo do outro
   * projeto também precisa estar fechado. O que estiver em uso fica, com aviso.
   */
  async limparCacheGpu(projeto: Projeto, tipo: TipoCacheGpu): Promise<ResultadoLiberar> {
    return this.exclusivo(projeto.id, async () => {
      const gpu = this.op.cachesGpu
      if (!gpu) throw new ErroInstalacao('Este cache não está disponível.')
      const inst = await this.instalacao(projeto)
      if (this.op.jogoAberto?.(projeto.id))
        throw new ErroInstalacao(
          `${projeto.nome} está aberto. Feche o jogo antes de limpar o cache.`
        )
      const pastas = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
      await this.conferirParado(projeto, pastas)
      this.leituraGpu = null
      const r: ResultadoLiberar = { liberadoBytes: 0, avisos: [] }

      if (tipo === 'directx') {
        for (const c of cachesD3DDentroDe(await lerD3DSCache(gpu.d3d), pastas)) {
          if (!dentroDe(c.pasta, gpu.d3d)) continue
          try {
            await rm(c.pasta, { recursive: true, force: true })
            r.liberadoBytes += c.bytes
          } catch {
            r.avisos.push(`O cache em ${c.pasta} ficou (em uso). Feche o jogo e tente de novo.`)
          }
        }
      } else {
        const meus = await this.placaDoProjeto(projeto.id, await lerCachePlaca(gpu.placa))
        const aberto = meus.flatMap((m) => m.outros).find((id) => this.op.jogoAberto?.(id))
        if (aberto)
          throw new ErroInstalacao(
            `O cache da placa de vídeo é compartilhado com ${aberto}, que está aberto. Feche o jogo antes de limpar.`
          )
        const caches = meus.map((m) => m.cache)
        const apagado = await apagarCachesNvidia(
          caches,
          gpu.placa.map((p) => p.pasta)
        )
        r.liberadoBytes = apagado.bytes
        if (apagado.emUso.length)
          r.avisos.push(
            `${apagado.emUso.length} arquivo(s) do cache da placa de vídeo ficaram (em uso pelo driver).`
          )
      }
      this.leituraGpu = null
      this.op.registrar?.(
        `Cache ${tipo === 'directx' ? 'do DirectX' : 'da placa de vídeo'} de ${projeto.nome} limpo: ${mb(r.liberadoBytes)} liberados.` +
          (r.avisos.length ? ` ${r.avisos.join(' ')}` : '')
      )
      return r
    })
  }

  /**
   * Na desinstalação com "apagar o cache": o cache da placa de vídeo do projeto. O que outro
   * projeto instalado também usa (ex.: o larp.exe de dois forks) fica, com aviso.
   */
  private async apagarCachePlacaDoProjeto(
    placa: { cache: CachePlaca; outros: string[] }[],
    resultado: ResultadoDesinstalar
  ): Promise<void> {
    const gpu = this.op.cachesGpu!
    try {
      for (const { cache, outros } of placa.filter((m) => m.outros.length))
        resultado.avisos.push(
          `O cache da placa de vídeo${cache.exe ? ` de ${cache.exe}` : ''} ficou: ele é usado também por ${outros.join(', ')}.`
        )
      const r = await apagarCachesNvidia(
        placa.filter((m) => !m.outros.length).map((m) => m.cache),
        gpu.placa.map((p) => p.pasta)
      )
      if (r.apagados.length) this.leituraGpu = null
      if (r.bytes) resultado.cacheApagadoBytes = (resultado.cacheApagadoBytes ?? 0) + r.bytes
      if (r.emUso.length)
        resultado.avisos.push(
          `${r.emUso.length} arquivo(s) do cache da placa de vídeo ficaram (em uso); feche o jogo e tente de novo pela página do projeto.`
        )
      if (r.apagados.length)
        this.op.registrar?.(
          `Cache da placa de vídeo apagado: ${r.apagados.length} arquivo(s), ${mb(r.bytes)}.`
        )
    } catch (e) {
      resultado.avisos.push(
        `O cache da placa de vídeo ficou (${e instanceof Error ? e.message : String(e)}).`
      )
    }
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
    // Projeto de servidor Gitea: os downloads saem de lá (e só com SHA-256, abaixo).
    const fonte = projeto.fonte
      ? prefixoDownloadEspelho({ ...projeto.fonte, repo: projeto.repo })
      : null
    const github = fonte ?? prefixoDownloadGitHub(projeto.repo)
    const espelho = projeto.espelho ? prefixoDownloadEspelho(projeto.espelho) : null
    const servidor = projeto.fonte?.downloads ? `${projeto.fonte.downloads}/` : null
    const doServidor = (url: string): boolean => servidor !== null && url.startsWith(servidor)
    const doEspelho = (url: string): boolean => espelho !== null && url.startsWith(espelho)
    // Zip em partes: o que se baixa são as partes (cada uma com url e hash próprios).
    const assets = [v.asset, ...(v.assetAtualizacao ? [v.assetAtualizacao] : [])].flatMap((a) =>
      a.partes ? [a, ...a.partes] : [a]
    )
    const urls = assets.flatMap((a) => [a.url, ...(a.urlReserva ? [a.urlReserva] : [])])
    if (urls.some((u) => !u.startsWith(github) && !doEspelho(u) && !doServidor(u))) {
      throw new ErroInstalacao('Endereço de download inesperado; o download foi recusado.')
    }
    if (fonte && assets.some((a) => !a.sha256)) {
      throw new ErroInstalacao(
        `A versão ${v.versao.tag} não tem SHA-256 conferido; por segurança o download foi recusado.`
      )
    }
    // O espelho não publica hash: só é usado com o SHA-256 que veio do GitHub.
    if (assets.some((a) => !a.sha256 && [a.url, a.urlReserva].some((u) => u && doEspelho(u)))) {
      const servidor = resumo.espelho ?? new URL(projeto.espelho!.url).host
      throw new ErroInstalacao(
        `O GitHub não está respondendo e a versão ${v.versao.tag} só pode ser baixada do espelho ${servidor}, ` +
          'mas não há SHA-256 vindo do GitHub para conferir o arquivo (o espelho não publica hash). ' +
          'Por segurança o download foi recusado. Tente de novo quando o GitHub voltar ou escolha uma versão já consultada antes.'
      )
    }
    return v as VersaoNova
  }

  private async pastaVersao(projeto: Projeto, nova: VersaoNova): Promise<string> {
    const tag = nomeDePasta(nova.versao.tag)
    const nome = projeto.variantes.length > 1 ? `${tag}-${nova.varianteId}` : tag
    return join(await this.pastaApps(projeto.id), nome)
  }

  /**
   * Põe a versão extraída no lugar de uma pasta antiga da mesma versão, mantendo o `cache\` de
   * shaders dela (que é da mesma versão, não vai para o backup e leva muito tempo para refazer).
   */
  private async substituirGuardandoCache(extraida: string, destino: string): Promise<void> {
    const cache = join(destino, 'cache')
    const guardado = `${destino}.cache-guardado`
    const temCache = await existe(cache)
    if (temCache) {
      await apagarPasta(guardado)
      await rename(cache, guardado)
    }
    await apagarPasta(destino)
    await rename(extraida, destino)
    if (!temCache) return
    if (await vazia(cache)) {
      await apagarPasta(cache)
      await rename(guardado, cache)
    } else await apagarPasta(guardado)
  }

  /** `pasta-2`, `pasta-3`… o primeiro nome que ainda não existe. */
  private async pastaLivre(pasta: string): Promise<string> {
    for (let i = 2; ; i++) {
      const p = `${pasta}-${i}`
      if (!(await existe(p))) return p
    }
  }

  /** Data de publicação da versão instalada (null se a release não existe mais). */
  private async dataDaVersao(projeto: Projeto, inst: Instalacao): Promise<string | null> {
    if (inst.publicadoEm) return inst.publicadoEm
    try {
      const r = await this.op.resumir(projeto, inst.tag)
      return r.variantes.find((v) => v.varianteId === inst.varianteId)?.versao?.publicadoEm ?? null
    } catch {
      return null
    }
  }

  private pastaDownload(projeto: Projeto, tag: string): string {
    return join(this.op.pastaLocal, 'downloads', projeto.id, nomeDePasta(tag))
  }

  /** Onde limpar ou apagar o cache pode mexer. */
  private async limitesCache(inst: Instalacao): Promise<LimitesCache> {
    const pastaJogo = await this.op.pastaJogo()
    const env = (nome: string): string[] => (process.env[nome] ? [process.env[nome]!] : [])
    return {
      instalacao: inst.pasta,
      protegidas: [
        this.op.pastaLocal,
        dirname(inst.pasta),
        homedir(),
        ...env('USERPROFILE'),
        ...env('LOCALAPPDATA'),
        ...env('APPDATA')
      ],
      foraDe: [
        join(this.op.pastaLocal, 'backups'),
        ...(pastaJogo ? [pastaJogo] : []),
        ...(inst.anterior && inst.anterior.pasta !== inst.pasta ? [inst.anterior.pasta] : [])
      ]
    }
  }

  /**
   * A pasta da versão anterior só sai se for uma pasta de versão do projeto (`<...>\<projeto>\<x>`)
   * e não for nem contiver a instalação atual, a pasta do launcher ou o perfil do usuário.
   */
  private motivoNaoApagarAnterior(
    projeto: Projeto,
    anterior: string,
    protegidas: string[]
  ): string | null {
    const comparavel = (p: string): string =>
      normalize(p)
        .replace(/[\\/]+$/, '')
        .toLowerCase()
    const a = comparavel(anterior)
    if (!isAbsolute(anterior) || anterior.split(/[\\/]/).includes('..'))
      return `Caminho inválido da versão anterior: ${anterior}`
    if (basename(dirname(a)) !== projeto.id.toLowerCase())
      return `A pasta ${anterior} não parece ser uma versão de ${projeto.nome}; por segurança, o launcher não a apaga.`
    for (const p of [...protegidas, this.op.pastaLocal, homedir()])
      if (a === comparavel(p) || dentroDe(p, anterior))
        return `A pasta ${anterior} é ou contém ${p}; por segurança, o launcher não a apaga.`
    return null
  }

  /** Caches fora da instalação e, para cada um, por que ele fica no disco ao desinstalar. */
  private async cachesExternos(
    ad: Adapter,
    inst: Instalacao
  ): Promise<{ cache: PastaCache; fica: string | null }[]> {
    const pastas = [inst.pasta, ...(inst.anterior ? [inst.anterior.pasta] : [])]
    const lista = []
    for (const cache of (await ad.pastasCache(inst.pasta)).filter((c) => c.externa))
      lista.push({ cache, fica: await this.motivoCacheFica(inst.projetoId, ad, cache, pastas) })
    return lista
  }

  /**
   * Por que um cache de fora da instalação fica ao desinstalar (null: sai): o adaptador diz, ou outro
   * projeto instalado usa a mesma pasta (VODKA e Vodka Continued).
   */
  async motivoCacheFica(
    projetoId: string,
    ad: Pick<Adapter, 'cacheFicaAoDesinstalar'>,
    cache: PastaCache,
    pastas: string[]
  ): Promise<string | null> {
    const motivo = await ad.cacheFicaAoDesinstalar?.(cache, pastas)
    if (motivo) return motivo
    for (const outro of this.op.projetos?.() ?? []) {
      if (outro.id === projetoId) continue
      const inst = await this.op.estado.obter(outro.id)
      if (!inst) continue
      const dele = await this.op.adaptador(outro).pastasCache(inst.pasta)
      if (dele.some((c) => mesmoCaminho(c.caminho, cache.caminho)))
        return `${cache.caminho} ficou: o ${outro.nome} também usa esse cache.`
    }
    return null
  }

  private registrarDesinstalacao(
    projeto: Projeto,
    inst: Instalacao,
    caches: { cache: PastaCache; fica: string | null }[],
    saves: SavesExternos[],
    opcoes: OpcoesDesinstalar,
    r: ResultadoDesinstalar
  ): void {
    const partes = [`${projeto.nome} (${inst.tag}) desinstalado.`]
    if (opcoes.apagarCache)
      partes.push(
        caches.length
          ? `Cache fora da instalação: ${caches.map((c) => `${c.cache.caminho} ${c.fica ? 'ficou' : 'apagado'}`).join('; ')} (${mb(r.cacheApagadoBytes ?? 0)} liberados).`
          : 'Sem cache fora da instalação.'
      )
    if (saves.length)
      partes.push(
        `Saves fora da instalação: ${saves.map((s) => s.caminho).join('; ')} ${opcoes.apagarSaves ? '(apagados os do launcher)' : '(mantidos, com backup)'}.`
      )
    if (r.avisos.length) partes.push(`Avisos: ${r.avisos.join(' ')}`)
    this.op.registrar?.(partes.join(' '))
  }

  /** Saves e configurações da instalação (e da anterior, se `comAnterior`) e os saves externos. */
  private async itensBackup(
    ad: Adapter,
    inst: Instalacao,
    comAnterior: boolean
  ): Promise<ItemBackup[]> {
    const itens = [this.itemBackup(ad, 'atual', inst.tag, inst.pasta)]
    if (comAnterior && inst.anterior)
      itens.push(this.itemBackup(ad, 'anterior', inst.anterior.tag, inst.anterior.pasta))
    for (const s of (await ad.savesExternos?.(inst.pasta)) ?? [])
      itens.push({
        papel: 'externo',
        tag: inst.tag,
        pasta: s.caminho,
        caminhos: ['.'],
        nome: s.nome
      })
    return itens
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

  /** Pasta da instalação de onde o projeto copia saves e configurações (Neo ← LarpCity). */
  private async origemDaCopia(projeto: Projeto, origemId: string): Promise<string> {
    if (COPIA_DE[projeto.adaptador] !== origemId) {
      throw new ErroInstalacao(`${projeto.nome} não sabe copiar saves de ${origemId}.`)
    }
    const origem = await this.op.estado.obter(origemId)
    if (!origem || !(await existe(origem.pasta))) {
      throw new ErroInstalacao(
        `Não há instalação de ${origemId} para copiar os saves. Desmarque a cópia ou instale-o antes.`
      )
    }
    return origem.pasta
  }

  private async contexto(
    projeto: Projeto,
    f: ContextoFinalizar,
    componentes?: string[]
  ): Promise<ContextoAdaptador> {
    return {
      projeto,
      pastaJogo: (await this.op.pastaJogo()) ?? null,
      gpu: (await this.op.gpu?.().catch(() => null)) ?? null,
      executar: this.op.executar,
      etapa: f.etapa,
      avisar: f.avisar,
      ...(componentes && { componentes })
    }
  }
}
