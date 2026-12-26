import { existsSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { gravarGameDir, lerTexto, logsDaPasta, modsNaInstalacao, nada } from './comum'
import type { Adapter, PastaCache } from './tipos'

/** Só a v0.9 em diante traz este arquivo na raiz (o motor nativo). */
const MANIFESTO_NATIVO = 'release-manifest.json'

/**
 * Tag da versão no `release-manifest.json` (0.9 em diante) ou no `bin\version.json`; null se não der
 * para ler. O arquivo diz "v0.6.3" até a 0.6 e "0.8.1" depois: a tag é sempre com `v`.
 */
export function lerVersaoJson(texto: string): string | null {
  try {
    const v = (JSON.parse(texto) as { version?: unknown }).version
    return typeof v === 'string' && v.trim() ? `v${v.trim().replace(/^v/i, '')}` : null
  } catch {
    return null
  }
}

/** v0.9 ou mais nova, pela tag. */
function tagNativa(tag: string): boolean {
  const m = /^v?(\d+)\.(\d+)/.exec(tag)
  return !!m && (Number(m[1]) > 0 || Number(m[2]) >= 9)
}

/**
 * Caches em %LOCALAPPDATA%: `larp-more-better\cache-<época>` (a época muda quando os shaders mudam) e
 * o da 0.6, que o launcher dele reaproveita e outros larp também usam. Sem poder gravar lá, ficam na
 * instalação.
 */
async function pastasCache(pasta: string): Promise<PastaCache[]> {
  const local = process.env['LOCALAPPDATA']
  const deCache = async (raiz: string): Promise<string[]> =>
    (await readdir(raiz, { withFileTypes: true }).catch(() => []))
      .filter((e) => e.isDirectory() && /^cache-/i.test(e.name))
      .map((e) => join(raiz, e.name))
      .sort()
  const compartilhadas = local
    ? [
        ...(await deCache(join(local, 'larp-more-better'))),
        join(local, 'larp-epoch3-frontier', 'cache-v06')
      ]
    : []
  return [
    ...compartilhadas.map((caminho) => ({
      caminho,
      rotulo: 'Shaders e pipelines (compartilhado entre versões)',
      externa: true,
      compartilhada: true
    })),
    ...(await deCache(pasta)).map((caminho) => ({
      caminho,
      rotulo: 'Shaders e pipelines',
      externa: false
    }))
  ]
}

/**
 * larp-more-better: pacote único com launcher próprio (`larp-launcher.exe`). Desde a 0.7 não há mais
 * `bin\launch.ps1`: só o launcher dele monta a configuração (`lmb.toml`) e abre o jogo, e na primeira
 * vez ele importa o options.ini, o env.ini e o settings.ini de uma versão antiga.
 *
 * Na 0.9 (motor nativo) o launcher converte o jogo e guarda uns 65 GB de texturas em `packs\` na
 * instalação. Por isso, dela em diante a atualização é por cima: numa pasta nova tudo seria
 * convertido de novo. De uma versão anterior, pasta nova (os arquivos do motor antigo não servem),
 * com os `dataPaths`.
 */
export const larpMoreBetter: Adapter = {
  subpastaZip: 'auto',
  preservar: ['lmb.toml', 'options.ini', 'bindings.ini', 'env.ini', 'game-dir.txt'],
  planejarAtualizacao(inst, nova) {
    const nativa = tagNativa(inst.tag) || existsSync(join(inst.pasta, MANIFESTO_NATIVO))
    return nativa && tagNativa(nova.versao.tag)
      ? {
          modo: 'por-cima',
          asset: nova.asset,
          motivo: 'pacote completo por cima, mantendo as texturas já convertidas'
        }
      : {
          modo: 'pasta-nova',
          asset: nova.asset,
          motivo: 'pasta nova com o pacote completo (o motor muda entre as versões)'
        }
  },
  install: nada,
  update: nada,
  configure: gravarGameDir,

  // O console, as opções e o shader heap da NVIDIA ficam no launcher dele.
  consoles: [],
  precisaPastaJogo: () => false,
  launch: (pasta) => ({
    arquivo: join(pasta, 'larp-launcher.exe'),
    args: [],
    cwd: pasta,
    descricao: 'larp-launcher.exe',
    codigoDoJogo: false
  }),
  pastasLogs: logsDaPasta,

  uninstall: nada,
  mods: modsNaInstalacao,
  lerVersao: async (pasta) => {
    const texto =
      (await lerTexto(join(pasta, MANIFESTO_NATIVO))) ??
      (await lerTexto(join(pasta, 'bin', 'version.json')))
    return texto === null ? null : lerVersaoJson(texto)
  },
  // Nunca `packs\` (as texturas convertidas): são dezenas de GB que o launcher dele refaz.
  dataPaths: () => ['data', 'lmb.toml', 'game-dir.txt', 'options.ini', 'bindings.ini', 'env.ini'],
  // Sem `settingsJogo`: desde a 0.7 as opções do jogo ficam no lmb.toml, e não no settings.ini.
  pastasCache
}
