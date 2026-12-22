import { access, copyFile, mkdir, rename, rm } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { downloadAtivo, type EstadoDownload, type OperacaoDownload } from '@shared/downloads'
import type { InfoAsset } from '@shared/releases'
import { espacoLivre, removerZoneIdentifier, sha256DoArquivo } from './arquivos'
import { baixarArquivo } from './baixar'
import { extrairZip } from './extrair'
import { juntarPartes } from './juntar'

/** O que a instalação pode fazer durante o passo final. */
export interface ContextoFinalizar {
  signal: AbortSignal
  /** Mostra o que está sendo feito (fase "instalando"). */
  etapa(texto: string): void
  /** Aviso que não impede a conclusão. */
  avisar(texto: string): void
}

/** O que baixar e para onde extrair, já resolvido pelo main (o renderer nunca manda URLs). */
export interface AlvoDownload {
  projetoId: string
  varianteId: string
  tag: string
  operacao?: OperacaoDownload
  asset: InfoAsset
  /** Pasta onde o zip é baixado. */
  pastaDownload: string
  /**
   * Pasta final. Sem `finalizar`, a extração vira esta pasta, que não pode existir ainda.
   * Com `finalizar`, a extração vai para uma pasta temporária ao lado dela.
   */
  destino: string
  /** Pasta de dentro do zip a usar como raiz (veja `extrairZip`). */
  subpasta?: string
  /**
   * Passo final (fase "instalando"): recebe a pasta extraída e devolve a pasta da instalação.
   * Não pode ser cancelado. O que sobrar da pasta extraída é apagado depois.
   */
  finalizar?: (extraida: string, ctx: ContextoFinalizar) => Promise<string>
}

export interface OpcoesGerenciador {
  fetch?: typeof fetch
  /** Avisado a cada mudança de estado (com no máximo ~4 atualizações de progresso por segundo). */
  notificar?: (estado: EstadoDownload) => void
  esperar?: (ms: number) => Promise<void>
  agora?: () => number
  espacoLivre?: (pasta: string) => Promise<number | null>
}

/** O pacote é um zip a extrair; os outros (um .exe solto) são copiados como estão. */
export function pacoteZip(nome: string): boolean {
  return /\.zip$/i.test(nome)
}

const INTERVALO_PROGRESSO_MS = 250
/** Folga de espaço em disco além do necessário. */
const FOLGA_DISCO = 64 * 1024 * 1024

export class ErroGerenciador extends Error {}

interface Tarefa {
  alvo: AlvoDownload
  estado: EstadoDownload
  controle: AbortController | null
  motivoParada: 'pausa' | 'cancelar' | null
  execucao: Promise<void> | null
}

function existe(caminho: string): Promise<boolean> {
  return access(caminho).then(
    () => true,
    () => false
  )
}

function servidor(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}

function tamanho(bytes: number): string {
  return `${(bytes / 1024 ** 2).toFixed(0)} MB`
}

/** Fila de downloads: um por projeto, com pausa, retomada, cancelamento, hash e extração. */
export class GerenciadorDownloads {
  private readonly tarefas = new Map<string, Tarefa>()
  private readonly agora: () => number
  private readonly ultimoProgresso = new WeakMap<Tarefa, number>()
  private readonly espaco: (pasta: string) => Promise<number | null>

  constructor(private readonly op: OpcoesGerenciador = {}) {
    this.agora = op.agora ?? Date.now
    this.espaco = op.espacoLivre ?? espacoLivre
  }

  listar(): EstadoDownload[] {
    return [...this.tarefas.values()].map((t) => ({ ...t.estado }))
  }

  /** Começa (ou recomeça) o download do projeto. Se houver `.part` de antes, continua dele. */
  async iniciar(alvo: AlvoDownload): Promise<EstadoDownload> {
    const atual = this.tarefas.get(alvo.projetoId)
    if (atual && downloadAtivo(atual.estado.fase)) {
      throw new ErroGerenciador('Já existe um download em andamento para este projeto.')
    }
    if (!alvo.finalizar && (await existe(alvo.destino))) {
      throw new ErroGerenciador(`Esta versão já foi extraída em ${alvo.destino}.`)
    }
    const tarefa: Tarefa = {
      alvo,
      estado: {
        id: alvo.projetoId,
        projetoId: alvo.projetoId,
        varianteId: alvo.varianteId,
        tag: alvo.tag,
        arquivo: alvo.asset.nome,
        operacao: alvo.operacao ?? 'instalar',
        fase: 'baixando',
        feito: 0,
        total: alvo.asset.tamanho
      },
      controle: null,
      motivoParada: null,
      execucao: null
    }
    this.tarefas.set(alvo.projetoId, tarefa)
    this.executar(tarefa)
    return { ...tarefa.estado }
  }

  pausar(id: string): EstadoDownload {
    const t = this.obter(id)
    if (t.estado.fase !== 'baixando') {
      throw new ErroGerenciador('Só dá para pausar enquanto o arquivo está sendo baixado.')
    }
    t.motivoParada = 'pausa'
    t.controle?.abort(new Error('pausado'))
    return { ...t.estado }
  }

  retomar(id: string): EstadoDownload {
    const t = this.obter(id)
    if (t.estado.fase !== 'pausado') throw new ErroGerenciador('O download não está pausado.')
    this.executar(t)
    return { ...t.estado }
  }

  async cancelar(id: string): Promise<EstadoDownload> {
    const t = this.obter(id)
    if (!downloadAtivo(t.estado.fase)) return { ...t.estado }
    if (t.estado.fase === 'instalando') {
      throw new ErroGerenciador('A instalação já está terminando e não pode ser cancelada agora.')
    }
    t.motivoParada = 'cancelar'
    t.controle?.abort(new Error('cancelado'))
    await t.execucao
    if (t.estado.fase === 'concluido') return { ...t.estado } // terminou antes de parar
    await this.limparArquivos(t.alvo)
    this.mudar(t, { fase: 'cancelado', velocidade: undefined })
    return { ...t.estado }
  }

  /** Espera a tarefa atual parar (pausa, erro ou fim). Útil nos testes. */
  async aguardar(id: string): Promise<EstadoDownload> {
    const t = this.obter(id)
    await t.execucao
    return { ...t.estado }
  }

  private obter(id: string): Tarefa {
    const t = this.tarefas.get(id)
    if (!t) throw new ErroGerenciador('Download não encontrado.')
    return t
  }

  private executar(t: Tarefa): void {
    t.controle = new AbortController()
    t.motivoParada = null
    this.mudar(t, { fase: 'baixando', erro: undefined })
    t.execucao = this.pipeline(t, t.controle.signal).catch(async (e: unknown) => {
      if (t.motivoParada === 'pausa') {
        this.mudar(t, { fase: 'pausado', velocidade: undefined })
      } else if (t.motivoParada !== 'cancelar') {
        const msg = e instanceof Error ? e.message : String(e)
        this.mudar(t, { fase: 'erro', erro: msg, velocidade: undefined })
      }
    })
  }

  private arquivoZip(alvo: AlvoDownload): string {
    return join(alvo.pastaDownload, alvo.asset.nome)
  }

  private temporaria(alvo: AlvoDownload): string {
    return join(dirname(alvo.destino), `.${basename(alvo.destino)}.parcial`)
  }

  private async pipeline(t: Tarefa, signal: AbortSignal): Promise<void> {
    const { alvo } = t
    const zip = this.arquivoZip(alvo)
    await mkdir(alvo.pastaDownload, { recursive: true })

    // 1. Download (pula se o zip completo já estiver lá, de uma tentativa anterior). Num zip em
    // partes, baixa cada uma com o hash dela, junta e só depois segue para o hash do conjunto.
    if (!(await existe(zip))) {
      if (alvo.asset.partes) await this.baixarPartes(t, alvo.asset.partes, zip, signal)
      else {
        const livre = await this.espaco(alvo.pastaDownload)
        if (livre !== null && livre < alvo.asset.tamanho + FOLGA_DISCO) {
          throw new ErroGerenciador(
            `Espaço insuficiente em disco: o download precisa de ${tamanho(alvo.asset.tamanho)} e há ${tamanho(livre)} livres.`
          )
        }
        await this.baixarAsset(t, alvo.asset, zip, signal)
      }
    }
    await removerZoneIdentifier(zip)

    // 2. Hash: confere antes de extrair; se não bater, apaga.
    this.mudar(t, {
      fase: 'verificando',
      feito: 0,
      total: alvo.asset.tamanho,
      velocidade: undefined,
      tentativa: undefined
    })
    if (alvo.asset.sha256) {
      let ultimo = 0
      const sha = await sha256DoArquivo(zip, {
        signal,
        onProgresso: (feito) => {
          const agora = this.agora()
          if (agora - ultimo < INTERVALO_PROGRESSO_MS) return
          ultimo = agora
          this.mudar(t, { feito })
        }
      })
      if (sha !== alvo.asset.sha256.toLowerCase()) {
        await rm(zip, { force: true })
        throw new ErroGerenciador(
          'O arquivo baixado não confere com o SHA-256 publicado (pode ter sido corrompido ou alterado). Ele foi apagado; tente baixar de novo.'
        )
      }
    } else {
      this.avisar(
        t,
        pacoteZip(alvo.asset.nome)
          ? 'Esta versão não publica SHA-256: o arquivo foi conferido só pelo CRC do zip.'
          : 'Esta versão não publica SHA-256: o arquivo não pôde ser conferido.'
      )
    }

    // 3. Extração numa pasta temporária, que só vira a definitiva no fim. Um pacote que não é
    // zip (ex.: o MiniXS.exe) é só copiado para lá.
    const temp = this.temporaria(alvo)
    await rm(temp, { recursive: true, force: true })
    let ultimo = 0
    try {
      if (!pacoteZip(alvo.asset.nome)) {
        await this.copiarSolto(t, zip, temp, signal)
      } else
        await extrairZip(zip, temp, {
          signal,
          ...(alvo.subpasta && { subpasta: alvo.subpasta }),
          antesDeExtrair: async (bytes) => {
            await mkdir(dirname(temp), { recursive: true })
            const livre = await this.espaco(dirname(temp))
            if (livre !== null && livre < bytes + FOLGA_DISCO) {
              throw new ErroGerenciador(
                `Espaço insuficiente em disco: a extração precisa de ${tamanho(bytes)} e há ${tamanho(livre)} livres.`
              )
            }
            this.mudar(t, { fase: 'extraindo', feito: 0, total: bytes })
          },
          onProgresso: (feito, total) => {
            const agora = this.agora()
            if (agora - ultimo < INTERVALO_PROGRESSO_MS && feito < total) return
            ultimo = agora
            this.mudar(t, { feito, total })
          }
        })
      if (!alvo.finalizar) {
        if (await existe(alvo.destino)) {
          throw new ErroGerenciador(`Esta versão já foi extraída em ${alvo.destino}.`)
        }
        await rename(temp, alvo.destino)
      }
    } catch (e) {
      await rm(temp, { recursive: true, force: true })
      // Zip com problema não serve para nova tentativa; já um cancelamento pode ser retomado.
      if (!signal.aborted) await rm(zip, { force: true })
      throw e
    }

    // 4. Passo final da instalação (adaptador do projeto), sem cancelamento.
    let pasta = alvo.destino
    if (alvo.finalizar) {
      this.mudar(t, { fase: 'instalando', feito: 0, total: 0, etapa: 'Instalando' })
      try {
        pasta = await alvo.finalizar(temp, {
          signal: new AbortController().signal,
          etapa: (texto) => this.mudar(t, { etapa: texto }),
          avisar: (texto) => this.avisar(t, texto)
        })
      } finally {
        await rm(temp, { recursive: true, force: true })
      }
    }
    // O zip só sai depois do passo final: se ele falhar, a nova tentativa não baixa tudo de novo.
    await rm(zip, { force: true })
    this.mudar(t, { fase: 'concluido', pasta, etapa: undefined })
  }

  /**
   * Baixa um arquivo (com a reserva, se houver). `antes` são os bytes das partes anteriores e
   * `totalGeral` o total do conjunto: o progresso conta o pacote inteiro, não só este arquivo.
   */
  private async baixarAsset(
    t: Tarefa,
    asset: InfoAsset,
    destino: string,
    signal: AbortSignal,
    antes = 0,
    totalGeral = asset.tamanho
  ): Promise<void> {
    const baixarDe = (url: string): Promise<void> => {
      const medidor = this.medidorVelocidade()
      let ultimo = 0
      return baixarArquivo({
        url,
        destino,
        tamanho: asset.tamanho,
        signal,
        ...(this.op.fetch && { fetch: this.op.fetch }),
        ...(this.op.esperar && { esperar: this.op.esperar }),
        onProgresso: ({ feito, total, tentativa }) => {
          const agora = this.agora()
          if (agora - ultimo < INTERVALO_PROGRESSO_MS && feito < total) return
          ultimo = agora
          const soma = antes + feito
          this.mudar(t, {
            feito: soma,
            total: totalGeral === asset.tamanho ? total : totalGeral,
            velocidade: medidor(soma),
            tentativa: tentativa > 1 ? tentativa : undefined
          })
        }
      })
    }
    // Segunda opção (GitHub, espelho ou Gitea) só com o SHA-256 (GitHub ou catálogo) para conferir no fim.
    const reserva = asset.sha256 ? asset.urlReserva : undefined
    try {
      await baixarDe(asset.url)
    } catch (e) {
      if (signal.aborted || !reserva) throw e
      const msg = e instanceof Error ? e.message : String(e)
      this.avisar(
        t,
        `O download por ${servidor(asset.url)} falhou (${msg}). Continuando por ${servidor(reserva)}; o arquivo é conferido pelo SHA-256.`
      )
      // Mesmo arquivo e mesmo hash: o que já foi baixado (.part) continua valendo.
      this.mudar(t, { tentativa: undefined })
      await baixarDe(reserva)
    }
  }

  /**
   * Zip em partes: baixa as que faltam, confere o hash de cada uma, junta no `zip` e apaga as
   * partes. Parte que já está no disco (de uma tentativa anterior) é só conferida de novo.
   */
  private async baixarPartes(
    t: Tarefa,
    partes: InfoAsset[],
    zip: string,
    signal: AbortSignal
  ): Promise<void> {
    const { alvo } = t
    const caminho = (p: InfoAsset): string => join(alvo.pastaDownload, p.nome)
    const total = partes.reduce((soma, p) => soma + p.tamanho, 0)
    const faltam: InfoAsset[] = []
    for (const p of partes) if (!(await existe(caminho(p)))) faltam.push(p)

    // Pico de disco: as partes e o zip juntado existem ao mesmo tempo.
    const livre = await this.espaco(alvo.pastaDownload)
    const precisa = faltam.reduce((soma, p) => soma + p.tamanho, 0) + total
    if (livre !== null && livre < precisa + FOLGA_DISCO) {
      throw new ErroGerenciador(
        `Espaço insuficiente em disco: o download em partes precisa de ${tamanho(precisa)} (partes e zip juntado) e há ${tamanho(livre)} livres.`
      )
    }

    let antes = partes.filter((p) => !faltam.includes(p)).reduce((s, p) => s + p.tamanho, 0)
    this.mudar(t, { feito: antes, total })
    for (const p of faltam) {
      await this.baixarAsset(t, p, caminho(p), signal, antes, total)
      antes += p.tamanho
    }

    // Hash de cada parte antes de juntar: parte corrompida é apagada e só ela é baixada de novo.
    this.mudar(t, {
      fase: 'verificando',
      feito: 0,
      total,
      velocidade: undefined,
      tentativa: undefined
    })
    let conferido = 0
    for (const p of partes) {
      await removerZoneIdentifier(caminho(p))
      if (p.sha256) {
        const base = conferido
        const sha = await sha256DoArquivo(caminho(p), {
          signal,
          onProgresso: (feito) => this.mudarProgresso(t, base + feito)
        })
        if (sha !== p.sha256.toLowerCase()) {
          await rm(caminho(p), { force: true })
          throw new ErroGerenciador(
            `A parte ${p.nome} não confere com o SHA-256 publicado (pode ter sido corrompida ou alterada). Ela foi apagada; tente baixar de novo.`
          )
        }
      }
      conferido += p.tamanho
    }

    this.mudar(t, { feito: 0, total })
    await juntarPartes(partes.map(caminho), zip, {
      signal,
      onProgresso: (feito) => this.mudarProgresso(t, feito)
    })
    for (const p of partes) await rm(caminho(p), { force: true })
  }

  private mudarProgresso(t: Tarefa, feito: number): void {
    const agora = this.agora()
    const ultimo = this.ultimoProgresso.get(t) ?? 0
    if (agora - ultimo < INTERVALO_PROGRESSO_MS) return
    this.ultimoProgresso.set(t, agora)
    this.mudar(t, { feito })
  }

  /** Copia um pacote que não é zip para a pasta temporária, como se fosse a extração dele. */
  private async copiarSolto(
    t: Tarefa,
    arquivo: string,
    temp: string,
    signal: AbortSignal
  ): Promise<void> {
    const bytes = t.alvo.asset.tamanho
    await mkdir(dirname(temp), { recursive: true })
    const livre = await this.espaco(dirname(temp))
    if (livre !== null && livre < bytes + FOLGA_DISCO) {
      throw new ErroGerenciador(
        `Espaço insuficiente em disco: a instalação precisa de ${tamanho(bytes)} e há ${tamanho(livre)} livres.`
      )
    }
    signal.throwIfAborted()
    this.mudar(t, { fase: 'extraindo', feito: 0, total: bytes })
    await mkdir(temp, { recursive: true })
    await copyFile(arquivo, join(temp, basename(arquivo)))
    this.mudar(t, { feito: bytes, total: bytes })
  }

  private avisar(t: Tarefa, texto: string): void {
    this.mudar(t, { avisos: [...(t.estado.avisos ?? []), texto] })
  }

  private async limparArquivos(alvo: AlvoDownload): Promise<void> {
    const zip = this.arquivoZip(alvo)
    await rm(`${zip}.part`, { force: true })
    await rm(`${zip}.juntando`, { force: true })
    await rm(zip, { force: true })
    for (const p of alvo.asset.partes ?? []) {
      const parte = join(alvo.pastaDownload, p.nome)
      await rm(`${parte}.part`, { force: true })
      await rm(parte, { force: true })
    }
    await rm(this.temporaria(alvo), { recursive: true, force: true })
  }

  /** Velocidade média dos últimos ~3 s. */
  private medidorVelocidade(): (feito: number) => number | undefined {
    const amostras: { t: number; feito: number }[] = []
    return (feito) => {
      const t = this.agora()
      amostras.push({ t, feito })
      while (amostras.length > 2 && t - amostras[0]!.t > 3000) amostras.shift()
      const primeira = amostras[0]!
      const dt = t - primeira.t
      return dt > 0 ? ((feito - primeira.feito) * 1000) / dt : undefined
    }
  }

  private mudar(t: Tarefa, mudanca: Partial<EstadoDownload>): void {
    const novo = { ...t.estado, ...mudanca }
    for (const k of Object.keys(novo) as (keyof EstadoDownload)[]) {
      if (novo[k] === undefined) delete novo[k]
    }
    t.estado = novo
    this.op.notificar?.({ ...novo })
  }
}
