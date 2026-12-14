// Mods da pasta `mods` do larp (PLANO_RECURSOS etapa 12): instalar, atualizar, ligar/desligar e
// remover os mods do catalog/mods.json, sem nunca mexer em arquivo que o LauncherVI não pôs lá.
import {
  copyFile,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  rmdir,
  stat,
  writeFile
} from 'node:fs/promises'
import { basename, dirname, extname, join, relative, sep } from 'node:path'
import { z } from 'zod'
import type { Projeto } from '@shared/catalog'
import type { Instalacao } from '@shared/instalacoes'
import {
  ehArquivoDeMod,
  type CatalogoMods,
  type InfoMods,
  type Mod,
  type ModListado,
  type ModManual,
  type ResultadoMod
} from '@shared/mods'
import type { AssetGh, ReleaseGh } from '@shared/releases'
import type { Adapter } from '../adaptadores/tipos'
import { sha256DoArquivo } from '../download/arquivos'
import { baixarArquivo } from '../download/baixar'
import { extrairZip } from '../download/extrair'
import { hashDaApi } from '../github/hashes'
import { apagarPasta, existe } from '../instalacao/pastas'

/** Registro dos mods instalados, dentro da própria pasta `mods` (vai junto quando ela é copiada). */
export const MANIFESTO = '.launchervi-mods.json'
/** Onde ficam os `.dll`/`.asi` dos mods desligados: subpasta, que o larp não lê. */
export const DESLIGADOS = '.launchervi-desligados'

const registroSchema = z.object({
  tag: z.string(),
  instaladoEm: z.string(),
  ligado: z.boolean(),
  /** Caminho relativo à pasta `mods` (com "/") → SHA-256 do arquivo como veio no pacote. */
  arquivos: z.record(z.string(), z.string())
})
const manifestoSchema = z.object({
  versao: z.literal(1),
  mods: z.record(z.string(), registroSchema)
})
export type RegistroMod = z.infer<typeof registroSchema>
export type Manifesto = z.infer<typeof manifestoSchema>

export class ErroMods extends Error {}

export async function lerManifesto(pastaMods: string): Promise<Manifesto> {
  try {
    return manifestoSchema.parse(JSON.parse(await readFile(join(pastaMods, MANIFESTO), 'utf8')))
  } catch {
    return { versao: 1, mods: {} }
  }
}

async function gravarManifesto(pastaMods: string, m: Manifesto): Promise<void> {
  await mkdir(pastaMods, { recursive: true })
  const arquivo = join(pastaMods, MANIFESTO)
  await writeFile(`${arquivo}.tmp`, JSON.stringify(m, null, 2))
  await rename(`${arquivo}.tmp`, arquivo)
}

/** Arquivo que o larp carrega quando está no topo da pasta (o que se move ao desligar). */
const carregavel = (rel: string): boolean => !rel.includes('/') && ehArquivoDeMod(rel)

/** Onde um arquivo do mod está agora: os carregáveis de um mod desligado ficam em DESLIGADOS. */
export function caminhoDoArquivo(pastaMods: string, rel: string, ligado: boolean): string {
  return !ligado && carregavel(rel)
    ? join(pastaMods, DESLIGADOS, rel)
    : join(pastaMods, ...rel.split('/'))
}

const chave = (rel: string): string => rel.toLowerCase()

async function hashSeExistir(caminho: string): Promise<string | null> {
  try {
    if (!(await stat(caminho)).isFile()) return null
    return await sha256DoArquivo(caminho)
  } catch {
    return null
  }
}

/** Arquivos de uma pasta, recursivamente, com caminho relativo separado por "/". */
async function listarArquivos(pasta: string): Promise<string[]> {
  const r: string[] = []
  const percorrer = async (atual: string): Promise<void> => {
    for (const e of await readdir(atual, { withFileTypes: true })) {
      const caminho = join(atual, e.name)
      if (e.isDirectory()) await percorrer(caminho)
      else if (e.isFile()) r.push(relative(pasta, caminho).split(sep).join('/'))
    }
  }
  await percorrer(pasta)
  return r.sort()
}

/** Apaga as pastas vazias de `rel` para cima, sem passar da pasta `mods`. */
async function apagarPastasVazias(pastaMods: string, rels: string[]): Promise<void> {
  const pastas = new Set<string>()
  for (const rel of rels) {
    const partes = rel.split('/').slice(0, -1)
    for (let i = partes.length; i > 0; i--) pastas.add(partes.slice(0, i).join('/'))
  }
  // As mais fundas primeiro.
  for (const p of [...pastas].sort((a, b) => b.split('/').length - a.split('/').length)) {
    await rmdir(join(pastaMods, ...p.split('/'))).catch(() => undefined)
  }
}

export interface ResultadoAplicar {
  registro: RegistroMod
  /** Configurações do usuário mantidas no lugar das do pacote. */
  mantidos: string[]
}

/**
 * Coloca os arquivos de `conteudo` (a pasta `mods` do pacote, já filtrada) na pasta `mods`. Recusa
 * tudo, antes de gravar, se algum arquivo já existir e não for deste mod (posto à mão ou de outro
 * mod). Numa atualização, a configuração que o usuário mudou (o que não é `.dll`/`.asi`) fica, e
 * o arquivo que saiu do pacote é apagado se ninguém mexeu nele.
 */
export async function aplicarArquivos(
  pastaMods: string,
  mod: Pick<Mod, 'id' | 'nome'>,
  conteudo: string,
  tag: string,
  agora: Date,
  nomesMods: (id: string) => string = (id) => id
): Promise<ResultadoAplicar> {
  const manifesto = await lerManifesto(pastaMods)
  const anterior = manifesto.mods[mod.id]
  const ligado = anterior?.ligado ?? true
  const novos = await listarArquivos(conteudo)
  if (!novos.length)
    throw new ErroMods(`O pacote do ${mod.nome} não tem arquivos para a pasta mods.`)
  if (novos.some((r) => r.startsWith(`${DESLIGADOS}/`) || r === MANIFESTO))
    throw new ErroMods(`O pacote do ${mod.nome} tem arquivos com nomes reservados do LauncherVI.`)

  const deOutros = new Map<string, string>()
  for (const [id, reg] of Object.entries(manifesto.mods)) {
    if (id === mod.id) continue
    for (const rel of Object.keys(reg.arquivos)) deOutros.set(chave(rel), id)
  }
  const doAnterior = new Map(
    Object.entries(anterior?.arquivos ?? {}).map(([r, h]) => [chave(r), { r, h }])
  )

  const conflitos: string[] = []
  for (const rel of novos) {
    const dono = deOutros.get(chave(rel))
    if (dono) {
      conflitos.push(`${rel} (do ${nomesMods(dono)})`)
      continue
    }
    if (doAnterior.has(chave(rel))) continue
    // Ligado ou desligado, o mesmo nome em qualquer das duas pastas atrapalha.
    for (const l of [true, false]) {
      if (await existe(caminhoDoArquivo(pastaMods, rel, l))) {
        conflitos.push(rel)
        break
      }
    }
  }
  if (conflitos.length)
    throw new ErroMods(
      `A pasta mods já tem ${conflitos.length === 1 ? 'um arquivo' : 'arquivos'} com o mesmo nome que não ${conflitos.length === 1 ? 'é' : 'são'} do ${mod.nome} instalado pelo LauncherVI: ${conflitos.join(', ')}. Nada foi alterado; tire ${conflitos.length === 1 ? 'esse arquivo' : 'esses arquivos'} da pasta (ou desinstale o outro mod) e tente de novo.`
    )

  const arquivos: Record<string, string> = {}
  const mantidos: string[] = []
  for (const rel of novos) {
    const origem = join(conteudo, ...rel.split('/'))
    const destino = caminhoDoArquivo(pastaMods, rel, ligado)
    const hash = await sha256DoArquivo(origem)
    arquivos[rel] = hash
    const ant = doAnterior.get(chave(rel))
    if (ant && !ehArquivoDeMod(rel)) {
      const atual = await hashSeExistir(caminhoDoArquivo(pastaMods, ant.r, ligado))
      if (atual !== null && atual !== ant.h && atual !== hash) {
        mantidos.push(rel)
        continue
      }
    }
    await mkdir(dirname(destino), { recursive: true })
    await copyFile(origem, destino)
  }
  // O que saiu do pacote: apaga se está como veio.
  const novosChaves = new Set(novos.map(chave))
  const sairam: string[] = []
  for (const { r, h } of doAnterior.values()) {
    if (novosChaves.has(chave(r))) continue
    const caminho = caminhoDoArquivo(pastaMods, r, ligado)
    if ((await hashSeExistir(caminho)) === h) await rm(caminho, { force: true })
    sairam.push(r)
  }
  await apagarPastasVazias(pastaMods, sairam)

  const registro: RegistroMod = { tag, instaladoEm: agora.toISOString(), ligado, arquivos }
  manifesto.mods[mod.id] = registro
  await gravarManifesto(pastaMods, manifesto)
  return { registro, mantidos }
}

/** Liga ou desliga: move os `.dll`/`.asi` do topo entre a pasta `mods` e a DESLIGADOS. */
export async function ligarArquivos(
  pastaMods: string,
  mod: Pick<Mod, 'id' | 'nome'>,
  ligado: boolean
): Promise<void> {
  const manifesto = await lerManifesto(pastaMods)
  const reg = manifesto.mods[mod.id]
  if (!reg) throw new ErroMods(`O ${mod.nome} não está instalado.`)
  if (reg.ligado === ligado) return
  const mover = Object.keys(reg.arquivos).filter(carregavel)
  for (const rel of mover) {
    const destino = caminhoDoArquivo(pastaMods, rel, ligado)
    if ((await existe(destino)) && (await existe(caminhoDoArquivo(pastaMods, rel, !ligado))))
      throw new ErroMods(
        `Já existe outro ${rel} em ${dirname(destino)}. Nada foi alterado; tire esse arquivo de lá e tente de novo.`
      )
  }
  const movidos: string[] = []
  try {
    for (const rel of mover) {
      const de = caminhoDoArquivo(pastaMods, rel, !ligado)
      if (!(await existe(de))) continue
      const para = caminhoDoArquivo(pastaMods, rel, ligado)
      await mkdir(dirname(para), { recursive: true })
      await rename(de, para)
      movidos.push(rel)
    }
  } catch (e) {
    // Desfaz o que já moveu (um arquivo em uso pelo jogo não se move).
    for (const rel of movidos)
      await rename(
        caminhoDoArquivo(pastaMods, rel, ligado),
        caminhoDoArquivo(pastaMods, rel, !ligado)
      ).catch(() => undefined)
    throw new ErroMods(
      `Não deu para ${ligado ? 'ligar' : 'desligar'} o ${mod.nome}: ${e instanceof Error ? e.message : String(e)}`
    )
  }
  // Só sai se ficou vazia.
  await rmdir(join(pastaMods, DESLIGADOS)).catch(() => undefined)
  reg.ligado = ligado
  await gravarManifesto(pastaMods, manifesto)
}

/** Apaga os arquivos do mod (só os que ele instalou) e as pastas que ficaram vazias. */
export async function removerArquivos(
  pastaMods: string,
  mod: Pick<Mod, 'id' | 'nome'>
): Promise<void> {
  const manifesto = await lerManifesto(pastaMods)
  const reg = manifesto.mods[mod.id]
  if (!reg) throw new ErroMods(`O ${mod.nome} não está instalado.`)
  const rels = Object.keys(reg.arquivos)
  for (const rel of rels) {
    try {
      await rm(caminhoDoArquivo(pastaMods, rel, reg.ligado), { force: true })
    } catch (e) {
      throw new ErroMods(
        `Não deu para apagar ${rel} (o jogo está aberto?): ${e instanceof Error ? e.message : String(e)}`
      )
    }
  }
  await apagarPastasVazias(pastaMods, rels)
  await rmdir(join(pastaMods, DESLIGADOS)).catch(() => undefined)
  delete manifesto.mods[mod.id]
  await gravarManifesto(pastaMods, manifesto)
}

/** Arquivos do mod que mudaram e que sumiram desde a instalação. */
async function conferirRegistro(
  pastaMods: string,
  reg: RegistroMod
): Promise<{ editados: string[]; faltando: string[] }> {
  const editados: string[] = []
  const faltando: string[] = []
  for (const [rel, hash] of Object.entries(reg.arquivos)) {
    const atual = await hashSeExistir(caminhoDoArquivo(pastaMods, rel, reg.ligado))
    if (atual === null) faltando.push(rel)
    else if (atual !== hash) editados.push(rel)
  }
  return { editados, faltando }
}

/** `.dll`/`.asi` do topo da pasta que não são de nenhum mod do manifesto. */
async function carregaveisManuais(pasta: string, manifesto: Manifesto | null): Promise<string[]> {
  let nomes: string[]
  try {
    nomes = (await readdir(pasta, { withFileTypes: true }))
      .filter((e) => e.isFile() && ehArquivoDeMod(e.name))
      .map((e) => e.name)
  } catch {
    return []
  }
  const nossos = new Set(
    Object.values(manifesto?.mods ?? {}).flatMap((r) => Object.keys(r.arquivos).map(chave))
  )
  return nomes.filter((n) => !nossos.has(chave(n))).sort()
}

/** Há algum `.dll`/`.asi` no topo da pasta (o que o larp carregaria). */
export async function temModsNaPasta(pasta: string): Promise<boolean> {
  try {
    return (await readdir(pasta, { withFileTypes: true })).some(
      (e) => e.isFile() && ehArquivoDeMod(e.name)
    )
  } catch {
    return false
  }
}

/** A release mais nova com os assets do mod (estável; sem nenhuma estável, a de teste). */
export function escolherRelease(
  mod: Mod,
  releases: ReleaseGh[]
): { release: ReleaseGh; assets: AssetGh[] } | null {
  const re = new RegExp(mod.assets)
  const comAssets = releases
    .map((release) => ({ release, assets: release.assets.filter((a) => re.test(a.nome)) }))
    .filter((x) => x.assets.length > 0)
  const porData = (a: { release: ReleaseGh }, b: { release: ReleaseGh }): number =>
    Date.parse(b.release.publicadoEm) - Date.parse(a.release.publicadoEm)
  const estaveis = comAssets.filter((x) => !x.release.preRelease).sort(porData)
  return estaveis[0] ?? comAssets.sort(porData)[0] ?? null
}

export interface OpcoesMods {
  /** %LOCALAPPDATA%\LauncherVI (tmp\mods). */
  pastaLocal: string
  catalogo: () => CatalogoMods
  adaptador: (projeto: Projeto) => Adapter
  instalacao: (projetoId: string) => Promise<Instalacao | null>
  /** Por que não dá para mexer nos mods agora (jogo aberto, instalação), ou null. */
  ocupado: (projetoId: string) => string | null
  releases: (repo: string, forcar: boolean) => Promise<{ releases: ReleaseGh[]; aviso?: string }>
  /** O projeto aceita "Jogar sem mods". */
  semMods: (projeto: Projeto) => Promise<boolean>
  /** Outras pastas que o núcleo também carrega (ex.: %LOCALAPPDATA%\larp\mods). */
  pastasExtras?: () => string[]
  fetch?: typeof fetch
  agora?: () => Date
  registrar?: (linha: string) => void
}

/** Mods do catálogo para cada projeto com pasta `mods`. */
export class GerenciadorMods {
  private readonly emAndamento = new Set<string>()
  private readonly agora: () => Date

  constructor(private readonly op: OpcoesMods) {
    this.agora = op.agora ?? (() => new Date())
  }

  /** Mods do catálogo que funcionam no projeto. */
  private doProjeto(projeto: Projeto): Mod[] {
    return this.op.catalogo().mods.filter((m) => m.projetos.includes(projeto.id))
  }

  private nome(id: string): string {
    return this.op.catalogo().mods.find((m) => m.id === id)?.nome ?? id
  }

  /** Pasta `mods` do projeto instalado; null se o projeto não tem mods ou não está instalado. */
  private async pasta(projeto: Projeto): Promise<string | null> {
    const ad = this.op.adaptador(projeto)
    if (!ad.mods) return null
    const inst = await this.op.instalacao(projeto.id)
    return inst ? ad.mods.pasta(inst.pasta) : null
  }

  async info(
    projeto: Projeto,
    { forcar = false }: { forcar?: boolean } = {}
  ): Promise<InfoMods | null> {
    const pasta = await this.pasta(projeto)
    if (!pasta) return null
    const manifesto = await lerManifesto(pasta)
    const avisos = new Set<string>()
    const mods: ModListado[] = []
    for (const m of this.doProjeto(projeto)) {
      let ultima: ModListado['ultima'] = null
      try {
        const r = await this.op.releases(m.repo, forcar)
        if (r.aviso) avisos.add(r.aviso)
        const escolhida = escolherRelease(m, r.releases)
        if (escolhida)
          ultima = { tag: escolhida.release.tag, publicadoEm: escolhida.release.publicadoEm }
      } catch (e) {
        avisos.add(
          `Não deu para consultar as versões dos mods: ${e instanceof Error ? e.message : String(e)}`
        )
      }
      const reg = manifesto.mods[m.id]
      mods.push({
        id: m.id,
        nome: m.nome,
        descricao: m.descricao,
        repo: m.repo,
        licenca: m.licenca,
        links: m.links,
        requer: m.requer.map((id) => this.nome(id)),
        incompativel: m.incompativel.map((id) => this.nome(id)),
        instalado: reg
          ? {
              tag: reg.tag,
              ligado: reg.ligado,
              instaladoEm: reg.instaladoEm,
              ...(await conferirRegistro(pasta, reg))
            }
          : null,
        ultima,
        bloqueio: reg ? null : this.bloqueio(m, manifesto),
        aviso: reg ? this.avisoInstalado(m, manifesto) : null
      })
    }
    const manuais: ModManual[] = (await carregaveisManuais(pasta, manifesto)).map((nome) => ({
      nome,
      pasta,
      daInstalacao: true
    }))
    for (const extra of this.op.pastasExtras?.() ?? []) {
      for (const nome of await carregaveisManuais(extra, null))
        manuais.push({ nome, pasta: extra, daInstalacao: false })
    }
    return {
      pasta,
      mods,
      manuais,
      semMods: await this.op.semMods(projeto),
      ...(avisos.size && { aviso: [...avisos].join(' ') })
    }
  }

  /** Por que o mod não pode ser instalado agora (outro incompatível instalado, falta um). */
  private bloqueio(m: Mod, manifesto: Manifesto): string | null {
    const conflito = m.incompativel.filter((id) => manifesto.mods[id])
    if (conflito.length)
      return `Não funciona junto com ${conflito.map((id) => this.nome(id)).join(' e ')}: desinstale ${conflito.length === 1 ? 'esse mod' : 'esses mods'} antes.`
    const falta = m.requer.filter((id) => !manifesto.mods[id])
    if (falta.length)
      return `Precisa do ${falta.map((id) => this.nome(id)).join(' e ')}: instale antes.`
    return null
  }

  private avisoInstalado(m: Mod, manifesto: Manifesto): string | null {
    if (!manifesto.mods[m.id]?.ligado) return null
    const desligado = m.requer.filter((id) => !manifesto.mods[id]?.ligado)
    return desligado.length
      ? `Precisa do ${desligado.map((id) => this.nome(id)).join(' e ')} instalado e ligado para funcionar.`
      : null
  }

  private mod(id: unknown, projeto: Projeto): Mod {
    const m = this.doProjeto(projeto).find((x) => x.id === id)
    if (!m) throw new ErroMods(`Mod desconhecido para ${projeto.nome}: ${String(id)}`)
    return m
  }

  /** Roda uma operação por projeto de cada vez, com o jogo fechado. */
  private async exclusivo<T>(projeto: Projeto, acao: (pasta: string) => Promise<T>): Promise<T> {
    const motivo = this.op.ocupado(projeto.id)
    if (motivo) throw new ErroMods(motivo)
    if (this.emAndamento.has(projeto.id))
      throw new ErroMods('Espere a operação com os mods deste projeto terminar.')
    const pasta = await this.pasta(projeto)
    if (!pasta) throw new ErroMods(`${projeto.nome} não está instalado ou não aceita mods.`)
    this.emAndamento.add(projeto.id)
    try {
      return await acao(pasta)
    } finally {
      this.emAndamento.delete(projeto.id)
    }
  }

  /** Instala o mod, ou atualiza para a versão mais nova se já estiver instalado. */
  async instalar(projeto: Projeto, modId: unknown): Promise<ResultadoMod> {
    const m = this.mod(modId, projeto)
    return this.exclusivo(projeto, async (pasta) => {
      const manifesto = await lerManifesto(pasta)
      const anterior = manifesto.mods[m.id]
      if (!anterior) {
        const bloqueio = this.bloqueio(m, manifesto)
        if (bloqueio) throw new ErroMods(bloqueio)
      }
      const { releases } = await this.op.releases(m.repo, true)
      const escolhida = escolherRelease(m, releases)
      if (!escolhida) throw new ErroMods(`Nenhuma release do ${m.nome} tem o pacote esperado.`)
      const { release, assets } = escolhida
      if (
        anterior?.tag === release.tag &&
        !(await conferirRegistro(pasta, anterior)).faltando.length
      )
        return { mensagem: `O ${m.nome} já está na versão mais nova (${release.tag}).` }

      const tmp = join(this.op.pastaLocal, 'tmp', 'mods', `${projeto.id}-${m.id}`)
      await apagarPasta(tmp)
      const conteudo = join(tmp, 'conteudo')
      await mkdir(conteudo, { recursive: true })
      try {
        for (const a of assets) await this.baixarAsset(m, a, tmp, conteudo)
        if (m.incluir) await this.filtrar(conteudo, new RegExp(m.incluir, 'i'))
        const r = await aplicarArquivos(pasta, m, conteudo, release.tag, this.agora(), (id) =>
          this.nome(id)
        )
        this.op.registrar?.(
          `mods ${projeto.id}: ${m.id} ${anterior ? `${anterior.tag} → ` : ''}${release.tag} (${Object.keys(r.registro.arquivos).length} arquivos)`
        )
        const acao = anterior
          ? `atualizado de ${anterior.tag} para ${release.tag}`
          : `instalado (${release.tag})`
        return {
          mensagem: `${m.nome} ${acao}.${r.registro.ligado ? '' : ' Ele continua desligado.'}`,
          ...(r.mantidos.length && { mantidos: r.mantidos })
        }
      } finally {
        await apagarPasta(tmp).catch(() => undefined)
      }
    })
  }

  /** Baixa um asset, confere o SHA-256 da API do GitHub e põe o conteúdo em `conteudo`. */
  private async baixarAsset(m: Mod, a: AssetGh, tmp: string, conteudo: string): Promise<void> {
    const sha = hashDaApi(a)
    if (!sha)
      throw new ErroMods(
        `A release do ${m.nome} não publica o SHA-256 de ${a.nome}; o LauncherVI não instala sem ele.`
      )
    const arquivo = join(tmp, basename(a.nome))
    await baixarArquivo({
      url: a.url,
      destino: arquivo,
      tamanho: a.tamanho,
      ...(this.op.fetch && { fetch: this.op.fetch })
    })
    const real = await sha256DoArquivo(arquivo)
    if (real !== sha)
      throw new ErroMods(
        `O SHA-256 de ${a.nome} não bate com o publicado na release (${real} ≠ ${sha}). Nada foi instalado.`
      )
    if (extname(a.nome).toLowerCase() === '.zip')
      await extrairZip(arquivo, conteudo, { ...(m.subpasta && { subpasta: m.subpasta }) })
    else await copyFile(arquivo, join(conteudo, basename(a.nome)))
  }

  /** Tira de `conteudo` o que não casa com `incluir`. */
  private async filtrar(conteudo: string, incluir: RegExp): Promise<void> {
    const todos = await listarArquivos(conteudo)
    const fora = todos.filter((r) => !incluir.test(r))
    for (const rel of fora) await rm(join(conteudo, ...rel.split('/')), { force: true })
    await apagarPastasVazias(conteudo, fora)
  }

  async ligar(projeto: Projeto, modId: unknown, ligado: boolean): Promise<ResultadoMod> {
    const m = this.mod(modId, projeto)
    return this.exclusivo(projeto, async (pasta) => {
      await ligarArquivos(pasta, m, ligado)
      return { mensagem: `${m.nome} ${ligado ? 'ligado' : 'desligado'}.` }
    })
  }

  async remover(projeto: Projeto, modId: unknown): Promise<ResultadoMod> {
    const m = this.mod(modId, projeto)
    return this.exclusivo(projeto, async (pasta) => {
      await removerArquivos(pasta, m)
      const dependentes = Object.keys((await lerManifesto(pasta)).mods).filter((id) =>
        this.op
          .catalogo()
          .mods.find((x) => x.id === id)
          ?.requer.includes(m.id)
      )
      return {
        mensagem: `${m.nome} removido.${dependentes.length ? ` ${dependentes.map((id) => this.nome(id)).join(', ')} ${dependentes.length === 1 ? 'precisa' : 'precisam'} dele e não ${dependentes.length === 1 ? 'vai' : 'vão'} funcionar.` : ''}`
      }
    })
  }

  /** A pasta `mods` do projeto tem algo que o larp carrega (para o "Tentar de novo sem mods"). */
  async temMods(projeto: Projeto): Promise<boolean> {
    const pasta = await this.pasta(projeto)
    if (!pasta) return false
    if (await temModsNaPasta(pasta)) return true
    for (const extra of this.op.pastasExtras?.() ?? []) if (await temModsNaPasta(extra)) return true
    return false
  }

  /** Cria a pasta `mods` se precisar e devolve o caminho (para abrir no Explorer). */
  async pastaParaAbrir(projeto: Projeto): Promise<string> {
    const pasta = await this.pasta(projeto)
    if (!pasta) throw new ErroMods(`${projeto.nome} não está instalado ou não aceita mods.`)
    await mkdir(pasta, { recursive: true })
    return pasta
  }
}
