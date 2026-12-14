import type { Idioma } from '@shared/configuracoes'
import { downloadAtivo, type EstadoDownload, type FaseDownload } from '@shared/downloads'

/** Argumento que o jump list e os atalhos da área de trabalho passam ao launcher. */
export const ARG_JOGAR = '--jogar='

/** Projeto pedido por `--jogar=<id>` na linha de comando (o último, se houver mais de um). */
export function projetoDoArgumento(argv: readonly string[]): string | null {
  const arg = [...argv].reverse().find((a) => a.toLowerCase().startsWith(ARG_JOGAR))
  const id = arg?.slice(ARG_JOGAR.length).trim()
  return id && /^[a-z0-9-]+$/i.test(id) ? id : null
}

export type ModoBarra = 'none' | 'normal' | 'indeterminate' | 'error' | 'paused'

export interface ProgressoBarra {
  /** 0 a 1; -1 tira a barra. */
  valor: number
  modo: ModoBarra
}

/** Parte do total que cada fase ocupa (a fase vem com o próprio feito/total). */
const FAIXA: Partial<Record<FaseDownload, [number, number]>> = {
  baixando: [0, 0.8],
  pausado: [0, 0.8],
  verificando: [0.8, 0.85],
  extraindo: [0.85, 0.95],
  instalando: [0.95, 1]
}

function fracao(d: EstadoDownload): number {
  const [ini, fim] = FAIXA[d.fase] ?? [0, 1]
  const f = d.total > 0 ? Math.min(1, Math.max(0, d.feito / d.total)) : 0
  return ini + (fim - ini) * f
}

/**
 * Progresso no ícone da barra de tarefas: a média dos downloads e instalações em andamento; em
 * amarelo se todos estão pausados; em vermelho (cheio) quando algum falhou e ninguém viu ainda.
 */
export function progressoBarra(
  estados: readonly EstadoDownload[],
  falhasNaoVistas: number
): ProgressoBarra {
  const ativos = estados.filter((d) => downloadAtivo(d.fase))
  if (ativos.length) {
    const valor = ativos.reduce((s, d) => s + fracao(d), 0) / ativos.length
    if (falhasNaoVistas > 0) return { valor, modo: 'error' }
    return { valor, modo: ativos.every((d) => d.fase === 'pausado') ? 'paused' : 'normal' }
  }
  if (falhasNaoVistas > 0) return { valor: 1, modo: 'error' }
  return { valor: -1, modo: 'none' }
}

const JOGAR: Record<Idioma, string> = { 'pt-BR': 'Jogar', en: 'Play', es: 'Jugar' }
const PELO: Record<Idioma, string> = {
  'pt-BR': 'Abre o LauncherVI e inicia',
  en: 'Opens LauncherVI and starts',
  es: 'Abre LauncherVI e inicia'
}

export interface TarefaJogar {
  projetoId: string
  titulo: string
  descricao: string
}

/**
 * "Jogar <projeto>" para cada projeto instalado: o último jogado primeiro, depois os nunca
 * jogados na ordem do catálogo.
 */
export function tarefasJogar(
  instalados: readonly { id: string; nome: string }[],
  ultimaPartida: Readonly<Record<string, string>>,
  idioma: Idioma
): TarefaJogar[] {
  const ordem = instalados.map((p, i) => ({ p, i, quando: ultimaPartida[p.id] ?? '' }))
  ordem.sort((a, b) => b.quando.localeCompare(a.quando) || a.i - b.i)
  return ordem.map(({ p }) => ({
    projetoId: p.id,
    titulo: `${JOGAR[idioma]} ${p.nome}`,
    descricao: `${PELO[idioma]} ${p.nome}.`
  }))
}

/** Idioma do Windows (como no renderer): português, espanhol; o resto, inglês. */
export function idiomaDoLocal(local: string): Idioma {
  const l = local.toLowerCase()
  if (l.startsWith('pt')) return 'pt-BR'
  if (l.startsWith('es')) return 'es'
  return 'en'
}

/** Nome de arquivo do atalho (sem os caracteres que o Windows não aceita). */
export function nomeAtalho(nome: string): string {
  const limpo = nome.replace(/[<>:"/\\|?*]/g, '').trim()
  return `${limpo || 'Projeto'} - LauncherVI.lnk`
}
