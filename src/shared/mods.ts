// Catálogo de mods (catalog/mods.json) e o que a tela de mods mostra (PLANO_RECURSOS etapa 12).
// O main valida o JSON com estes schemas; o renderer usa só os tipos.
import { z } from 'zod'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use só minúsculas, números e hífen')
const textoCurto = z.string().trim().min(1)
const urlHttps = z.url({ protocol: /^https$/ })

/** Expressão regular guardada como texto; precisa compilar. */
const regex = z
  .string()
  .min(1)
  .refine((s) => {
    try {
      new RegExp(s)
      return true
    } catch {
      return false
    }
  }, 'expressão regular inválida')

/** Pasta de dentro do zip, com "/" e sem barra no começo nem no fim. */
const subpasta = z
  .string()
  .regex(/^[^/\\:*?"<>|]+(?:\/[^/\\:*?"<>|]+)*$/, 'pasta relativa, separada por "/"')
  .refine((s) => !s.split('/').some((p) => p === '..' || p === '.'), 'sem "." nem ".."')

/** Categorias da página Mods (no estilo do PortWatch). */
export const CATEGORIAS_MOD = [
  'hooks',
  'menus',
  'jogabilidade',
  'diversao',
  'graficos',
  'correcoes'
] as const
export type CategoriaMod = (typeof CATEGORIAS_MOD)[number]

export const modSchema = z
  .object({
    id: slug,
    nome: textoCurto,
    descricao: textoCurto,
    categoria: z.enum(CATEGORIAS_MOD),
    repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'formato esperado: dono/repositorio'),
    licenca: textoCurto,
    /**
     * Regex dos assets da release que formam o mod. Um `.zip` é extraído (veja `subpasta` e
     * `incluir`); qualquer outro arquivo vai como está para a pasta `mods`.
     */
    assets: regex,
    /**
     * Pasta de dentro do zip que corresponde à pasta `mods` (sem ela: a raiz do zip). `auto` pula
     * a pasta única da raiz, e `auto/<pasta>` entra numa pasta dela (raiz com a versão no nome).
     */
    subpasta: subpasta.optional(),
    /** Só os arquivos (caminho relativo à `subpasta`, com "/") que casam com esta regex. */
    incluir: regex.optional(),
    /** Mods que precisam estar instalados e ligados antes (ex.: plugins do ViceHook). */
    requer: z.array(slug).default([]),
    /** Mods que não podem ficar instalados junto (ex.: trazem o mesmo arquivo). */
    incompativel: z.array(slug).default([]),
    /** Projetos do catálogo em que o mod funciona (pelo `id` do projeto). */
    projetos: z.array(slug).min(1),
    /**
     * Imagem do cartão, do próprio repositório do autor
     * (`https://raw.githubusercontent.com/<dono>/<repo>/...`).
     */
    imagem: urlHttps.optional(),
    /** Projetos da lista acima em que ninguém conferiu ainda (a tela avisa "sem teste"). */
    naoTestado: z.array(slug).default([]),
    links: z
      .object({
        repo: urlHttps,
        releases: urlHttps
      })
      .strict()
  })
  .strict()

export const catalogoModsSchema = z
  .object({
    versao: z.literal(1),
    mods: z.array(modSchema)
  })
  .strict()
  .superRefine((c, ctx) => {
    const ids = new Set<string>()
    for (const [i, m] of c.mods.entries()) {
      if (ids.has(m.id))
        ctx.addIssue({ code: 'custom', path: ['mods', i, 'id'], message: `id repetido: ${m.id}` })
      ids.add(m.id)
    }
    for (const [i, m] of c.mods.entries()) {
      for (const campo of ['requer', 'incompativel'] as const) {
        for (const outro of m[campo]) {
          if (!ids.has(outro) || outro === m.id)
            ctx.addIssue({
              code: 'custom',
              path: ['mods', i, campo],
              message: `mod desconhecido: ${outro}`
            })
        }
      }
      const dono = m.repo.split('/')[0]!.toLowerCase()
      if (
        m.imagem &&
        !m.imagem.toLowerCase().startsWith(`https://raw.githubusercontent.com/${dono}/`)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['mods', i, 'imagem'],
          message: `a imagem precisa vir do repositório do autor (raw.githubusercontent.com/${dono}/...)`
        })
      for (const id of m.naoTestado) {
        if (!m.projetos.includes(id))
          ctx.addIssue({
            code: 'custom',
            path: ['mods', i, 'naoTestado'],
            message: `${id} não está em "projetos"`
          })
      }
      for (const outro of m.incompativel) {
        const par = c.mods.find((x) => x.id === outro)
        if (par && !par.incompativel.includes(m.id))
          ctx.addIssue({
            code: 'custom',
            path: ['mods', i, 'incompativel'],
            message: `${outro} também precisa listar ${m.id} em "incompativel"`
          })
      }
    }
  })

export type Mod = z.infer<typeof modSchema>
export type CatalogoMods = z.infer<typeof catalogoModsSchema>

/** Um mod do catálogo como a tela o mostra para um projeto. */
export interface ModListado {
  id: string
  nome: string
  descricao: string
  categoria: CategoriaMod
  /** Ninguém conferiu este mod neste projeto ainda. */
  semTeste: boolean
  repo: string
  licenca: string
  links: Mod['links']
  /** Nomes dos mods que ele precisa e dos que não podem ficar junto. */
  requer: string[]
  incompativel: string[]
  instalado: {
    tag: string
    ligado: boolean
    instaladoEm: string
    /** Arquivos do mod que mudaram desde a instalação (configurações do usuário). */
    editados: string[]
    /** Arquivos do mod que sumiram da pasta. */
    faltando: string[]
  } | null
  /** Versão mais nova publicada (null: não deu para consultar). */
  ultima: { tag: string; publicadoEm: string } | null
  /** Por que não dá para instalar agora (incompatível instalado, falta outro mod). */
  bloqueio: string | null
  /** Instalado, mas algo falta para ele funcionar (ex.: o mod que ele precisa está desligado). */
  aviso: string | null
}

/** Arquivo `.dll`/`.asi` que o larp carrega e que não foi instalado pelo LauncherVI. */
export interface ModManual {
  nome: string
  /** Pasta onde está (a `mods` da instalação ou outra que o núcleo também lê). */
  pasta: string
  /** Fica na pasta `mods` da instalação (e não numa pasta compartilhada). */
  daInstalacao: boolean
  /** Desligado pelo launcher do projeto (`.disabled` no nome no VODKA, `mods_off` no Tequila). */
  desligado?: boolean
}

export interface InfoMods {
  /** Pasta `mods` da instalação. */
  pasta: string
  mods: ModListado[]
  manuais: ModManual[]
  /** O projeto aceita "Jogar sem mods" (`LARP_NO_MODS=1`). */
  semMods: boolean
  /** Aviso quando as releases dos mods não puderam ser consultadas. */
  aviso?: string
}

/** Um mod do catálogo na página Mods, com os projetos em que funciona. */
export interface ModDoCatalogo {
  id: string
  nome: string
  descricao: string
  categoria: CategoriaMod
  /** Imagem do cartão (do repositório do autor), ou null. */
  imagem: string | null
  repo: string
  licenca: string
  links: Mod['links']
  requer: string[]
  incompativel: string[]
  /** Projetos do catálogo em que funciona (`testado: false`: ninguém conferiu ainda). */
  projetos: { id: string; nome: string; testado: boolean }[]
  ultima: { tag: string; publicadoEm: string } | null
}

/** Um projeto instalado que aceita mods, com o estado da pasta `mods` dele. */
export interface ProjetoComMods {
  id: string
  nome: string
  info: InfoMods
}

/** Tudo o que a página Mods mostra. */
export interface VisaoMods {
  mods: ModDoCatalogo[]
  projetos: ProjetoComMods[]
  aviso?: string
}

export interface ResultadoMod {
  mensagem: string
  /** Configurações do usuário mantidas numa atualização. */
  mantidos?: string[]
}

/** Arquivo que o larp carrega da pasta `mods` (só os do topo da pasta). */
export const ehArquivoDeMod = (nome: string): boolean => /\.(dll|asi)$/i.test(nome)
