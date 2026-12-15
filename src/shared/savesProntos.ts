// Saves prontos (catalog/saves-prontos.json): começar de um capítulo ou de uma porcentagem da
// história. Os .zip ficam no repositório de quem os fez, presos a um commit, e só são baixados
// quando o usuário escolhe um; o SHA-256 daqui confere o arquivo. O main valida o JSON.
import { z } from 'zod'

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'use só minúsculas, números e hífen')
const textoCurto = z.string().trim().min(1)

/** Só arquivos de um commit fixo do GitHub: o conteúdo não muda sem mudar o catálogo. */
const urlFixa = z
  .url({ protocol: /^https$/ })
  .regex(
    /^https:\/\/raw\.githubusercontent\.com\/[\w.-]+\/[\w.-]+\/[0-9a-f]{40}\/.+\.zip$/,
    'use raw.githubusercontent.com/<dono>/<repo>/<commit de 40 caracteres>/...zip'
  )

export const savePronto = z.object({
  id: slug,
  nome: textoCurto,
  descricao: textoCurto,
  /** Capítulo em que o save para (só para agrupar na tela). */
  capitulo: z.number().int().min(1).max(9).optional(),
  /** Porcentagem da história do save mais novo. */
  porcentagem: z.number().min(0).max(100),
  url: urlFixa,
  sha256: z.string().regex(/^[0-9a-f]{64}$/, 'SHA-256 em minúsculas'),
  /** Tamanho do .zip em bytes. */
  tamanho: z.number().int().positive(),
  autor: z.object({
    nome: textoCurto,
    /** `dono/repo` no GitHub. */
    repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/),
    licenca: textoCurto
  })
})

export const catalogoSavesProntosSchema = z
  .object({
    versao: z.literal(1),
    saves: z.array(savePronto).min(1)
  })
  .refine((c) => new Set(c.saves.map((s) => s.id)).size === c.saves.length, 'id repetido')

export type SavePronto = z.infer<typeof savePronto>
export type CatalogoSavesProntos = z.infer<typeof catalogoSavesProntosSchema>
