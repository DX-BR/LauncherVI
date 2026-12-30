// Schema do catálogo de projetos (catalog/projects.json).
// O main valida o JSON com estes schemas; o renderer usa só os tipos.
import { z } from 'zod'

export const FABRICANTES_GPU = ['nvidia', 'amd', 'intel'] as const
export const ADAPTADORES = [
  'larpcity',
  'delusion',
  'dilih',
  'vodka',
  'vodka-continued',
  'clancy',
  'bandaid',
  'neo',
  'stivenlvdk',
  'aura',
  'larp-more-better',
  'gimzzylarp',
  'kelvaroq',
  'victorybogdy',
  'victorysuspect',
  'tequila',
  'mothercore',
  'pinga',
  'coroq'
] as const

const fabricante = z.enum(FABRICANTES_GPU)
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use só minúsculas, números e hífen')
const textoCurto = z.string().trim().min(1)
const urlHttps = z.url({ protocol: /^https$/ })
const sha256 = z.string().regex(/^[0-9a-f]{64}$/, 'SHA-256 em minúsculas (64 dígitos hexadecimais)')
/** Endereço do servidor Gitea, sem barra no fim (ex.: https://git.exemplo.org). */
const urlServidor = urlHttps.refine(
  (u) => !u.endsWith('/') && new URL(u).pathname === '/',
  'só o endereço do servidor, sem caminho nem barra no fim'
)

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

const requisitosVarianteSchema = z
  .object({
    gpu: z.array(fabricante).min(1).optional(),
    /** Modelos para os quais a variante é feita (ex.: RX 580 × RX 6000); só pesa na recomendação. */
    gpuModelo: regex.optional(),
    vramMinGb: z.number().positive().optional()
  })
  .strict()

export const varianteSchema = z
  .object({
    id: slug,
    nome: textoCurto,
    descricao: textoCurto.optional(),
    /** Regex do nome do asset do pacote completo (use `asset` ou `partes`, não os dois). */
    asset: regex.optional(),
    /**
     * Regex das partes de um zip dividido (`nome.zip.001`, `.002`…). O instalador baixa todas,
     * junta, confere o hash do zip inteiro (`hashesZip` do projeto) e extrai.
     */
    partes: regex.optional(),
    /** Regex do asset de atualização incremental (ex.: UPDATE.zip do LarpCity). */
    assetAtualizacao: regex.optional(),
    requisitos: requisitosVarianteSchema.optional()
  })
  .strict()
  .superRefine((v, ctx) => {
    if ((v.asset === undefined) === (v.partes === undefined)) {
      ctx.addIssue({
        code: 'custom',
        path: ['asset'],
        message: 'a variante precisa de `asset` ou de `partes` (só um dos dois)'
      })
    }
  })

export const requisitosSchema = z
  .object({
    gpu: z.array(fabricante).min(1),
    /** Modelo exigido, testado no nome da placa (ex.: só GeForce RTX). */
    gpuModelo: z.object({ regex, descricao: textoCurto }).strict().optional(),
    vramMinGb: z.number().positive().optional(),
    ramRecomendadaGb: z.number().positive().optional(),
    avx2: z.boolean().optional(),
    observacao: textoCurto.optional()
  })
  .strict()

/**
 * Para quem a primeira execução sugere o projeto (PLANO_RECURSOS etapa 11). `{}` vale para qualquer
 * placa; com `gpu`/`gpuModelo`, só para essas. Ganha a regra mais específica (modelo, depois
 * fabricante, depois a geral) e, empatando, a ordem do catálogo.
 */
const sugeridoSchema = z
  .object({
    gpu: z.array(fabricante).min(1).optional(),
    gpuModelo: regex.optional()
  })
  .strict()

export const projetoSchema = z
  .object({
    id: slug,
    nome: textoCurto,
    descricao: textoCurto,
    repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'formato esperado: dono/repositorio'),
    licenca: textoCurto,
    /** Projeto experimental, para testers (a tela mostra um selo). */
    experimental: z.boolean().optional(),
    /**
     * Fora da loja por enquanto (o projeto está sem pacote utilizável). Quem já tem o projeto
     * instalado continua vendo e usando. Texto livre com o motivo e o prazo, para não esquecer.
     */
    oculto: textoCurto.optional(),
    adaptador: z.enum(ADAPTADORES),
    requisitos: requisitosSchema,
    sugerido: sugeridoSchema.optional(),
    variantes: z.array(varianteSchema).min(1),
    /**
     * Cópia das releases em outro servidor, consultada só quando o GitHub falha. Os pacotes de lá
     * só são baixados com o SHA-256 vindo do GitHub.
     */
    espelho: z
      .object({
        tipo: z.literal('gitea'),
        url: urlServidor,
        repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/, 'formato esperado: dono/repositorio')
      })
      .strict()
      .optional(),
    /**
     * Projeto que só existe num servidor Gitea (sem GitHub): as releases vêm de lá, de `repo`. O
     * Gitea não publica SHA-256, então só valem as versões com hash em `hashes` e, se houver
     * `checksum`, as mais novas que elas com o hash publicado pelo autor. `downloads` é o servidor de arquivos do próprio projeto (`<downloads>/<tag>/<arquivo>`), usado antes do Gitea.
     */
    fonte: z
      .object({
        tipo: z.literal('gitea'),
        url: urlServidor,
        downloads: urlServidor.optional()
      })
      .strict()
      .optional(),
    /** SHA-256 conferido por nós de cada pacote (tag → nome do asset → hash). Exigido com `fonte`. */
    hashes: z.record(z.string().min(1), z.record(z.string().min(1), sha256)).optional(),
    /**
     * SHA-256 do zip inteiro de cada variante em partes (tag → nome do zip, sem o `.001` → hash).
     * Sem ele (ou sem o hash de alguma parte) a versão não é oferecida.
     */
    hashesZip: z.record(z.string().min(1), z.record(z.string().min(1), sha256)).optional(),
    /**
     * Asset extra com os hashes, quando o projeto publica um. O digest da API do GitHub vem antes;
     * com `fonte`, é o que libera uma versão nova sem esperar o catálogo.
     */
    checksum: z.object({ arquivo: regex }).strict().optional(),
    links: z
      .object({
        repo: urlHttps,
        releases: urlHttps,
        discussoes: urlHttps.optional(),
        comunidade: urlHttps.optional()
      })
      .strict()
  })
  .strict()
  .superRefine((p, ctx) => {
    if (p.fonte && p.espelho) {
      ctx.addIssue({
        code: 'custom',
        path: ['fonte'],
        message: 'um projeto com fonte própria não tem espelho'
      })
    }
    if (p.fonte && Object.keys(p.hashes ?? {}).length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['hashes'],
        message: 'projeto com fonte própria precisa de pelo menos uma versão com hash'
      })
    }
    const vistos = new Set<string>()
    p.variantes.forEach((v, i) => {
      if (vistos.has(v.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['variantes', i, 'id'],
          message: `variante repetida: ${v.id}`
        })
      }
      vistos.add(v.id)
    })
  })

export const catalogoSchema = z
  .object({
    versao: z.literal(1),
    projetos: z.array(projetoSchema).min(1)
  })
  .strict()
  .superRefine((c, ctx) => {
    const ids = new Set<string>()
    const repos = new Set<string>()
    c.projetos.forEach((p, i) => {
      if (ids.has(p.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['projetos', i, 'id'],
          message: `projeto repetido: ${p.id}`
        })
      }
      const repo = p.repo.toLowerCase()
      if (repos.has(repo)) {
        ctx.addIssue({
          code: 'custom',
          path: ['projetos', i, 'repo'],
          message: `repo repetido: ${p.repo}`
        })
      }
      ids.add(p.id)
      repos.add(repo)
    })
  })

export type FabricanteGpu = (typeof FABRICANTES_GPU)[number]
export type Adaptador = (typeof ADAPTADORES)[number]
export type Variante = z.infer<typeof varianteSchema>
export type Requisitos = z.infer<typeof requisitosSchema>
export type Projeto = z.infer<typeof projetoSchema>
export type Espelho = NonNullable<Projeto['espelho']>
export type FonteProjeto = NonNullable<Projeto['fonte']>
export type Catalogo = z.infer<typeof catalogoSchema>
