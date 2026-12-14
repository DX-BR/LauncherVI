// Idioma da interface: dicionários, formatos de data e tamanho, e os textos de compatibilidade e
// da checagem do PC.
// As mensagens que vêm do main (erros, avisos, diagnósticos) continuam em português.
import { createContext, useContext, useEffect, useMemo } from 'react'
import type { Idioma } from '@shared/configuracoes'
import { TEXTOS_CHECAGEM_PT, type TextosChecagem } from '@shared/checagem'
import type { TextosCompat } from '@shared/compat'
import { en, TEXTOS_CHECAGEM_EN, TEXTOS_COMPAT_EN } from './en'
import { es, TEXTOS_CHECAGEM_ES, TEXTOS_COMPAT_ES } from './es'
import { pt, TEXTOS_COMPAT_PT_UI, type Chave } from './pt'

export type { Chave }
export type Variaveis = Record<string, string | number>
export type Traduzir = (chave: Chave, vars?: Variaveis) => string

const DICIONARIOS: Record<Idioma, Record<Chave, string>> = { 'pt-BR': pt, en, es }
const COMPAT: Record<Idioma, TextosCompat> = {
  'pt-BR': TEXTOS_COMPAT_PT_UI,
  en: TEXTOS_COMPAT_EN,
  es: TEXTOS_COMPAT_ES
}
const CHECAGEM: Record<Idioma, TextosChecagem> = {
  'pt-BR': TEXTOS_CHECAGEM_PT,
  en: TEXTOS_CHECAGEM_EN,
  es: TEXTOS_CHECAGEM_ES
}

export interface Formatos {
  dataHora(iso: string): string
  data(iso: string): string
  hora(iso: string): string
  /** Bytes em KB, MB ou GB. */
  tamanho(bytes: number): string
}

interface ContextoI18n {
  idioma: Idioma
  t: Traduzir
  fmt: Formatos
  compat: TextosCompat
  checagem: TextosChecagem
}

/** Idioma do Windows: português vira pt-BR, espanhol vira es; o resto, inglês. */
export function idiomaDoSistema(): Idioma {
  const lingua = navigator.language.toLowerCase()
  if (lingua.startsWith('pt')) return 'pt-BR'
  if (lingua.startsWith('es')) return 'es'
  return 'en'
}

function criar(idioma: Idioma): ContextoI18n {
  const dic = DICIONARIOS[idioma]
  const t: Traduzir = (chave, vars) => {
    const texto = dic[chave] ?? pt[chave] ?? chave
    return vars ? texto.replace(/\{(\w+)\}/g, (m, k: string) => String(vars[k] ?? m)) : texto
  }
  const dataHora = new Intl.DateTimeFormat(idioma, { dateStyle: 'short', timeStyle: 'short' })
  const data = new Intl.DateTimeFormat(idioma, { dateStyle: 'medium' })
  const hora = new Intl.DateTimeFormat(idioma, { timeStyle: 'short' })
  const num = new Intl.NumberFormat(idioma, { maximumFractionDigits: 1 })
  const fmt: Formatos = {
    dataHora: (iso) => dataHora.format(new Date(iso)),
    data: (iso) => data.format(new Date(iso)),
    hora: (iso) => hora.format(new Date(iso)),
    tamanho: (b) => {
      if (b >= 1024 ** 3) return `${num.format(b / 1024 ** 3)} GB`
      if (b >= 1024 ** 2) return `${num.format(b / 1024 ** 2)} MB`
      return `${num.format(b / 1024)} KB`
    }
  }
  return { idioma, t, fmt, compat: COMPAT[idioma], checagem: CHECAGEM[idioma] }
}

const Contexto = createContext<ContextoI18n>(criar('pt-BR'))

export function I18nProvider({
  idioma,
  children
}: {
  idioma: Idioma
  children: React.ReactNode
}): React.JSX.Element {
  const valor = useMemo(() => criar(idioma), [idioma])
  useEffect(() => {
    document.documentElement.lang = idioma
  }, [idioma])
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useI18n(): ContextoI18n {
  return useContext(Contexto)
}
