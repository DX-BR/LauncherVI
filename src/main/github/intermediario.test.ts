import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { carregarCatalogo } from '../catalog'

describe('servidor-online/releases.php', () => {
  it('aceita exatamente os repositórios do catálogo', () => {
    const php = readFileSync(join(__dirname, '../../../servidor-online/releases.php'), 'utf8')
    const lista = /const REPOS = \[([\s\S]*?)\];/.exec(php)?.[1] ?? ''
    const doPhp = [...lista.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()
    const doCatalogo = [
      ...new Set(
        carregarCatalogo()
          .projetos.filter((p) => !p.fonte)
          .map((p) => p.repo.toLowerCase())
      )
    ]
    expect(doPhp).toEqual(doCatalogo.sort())
  })
})
