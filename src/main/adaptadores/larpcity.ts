import { mkdir, rename } from 'node:fs/promises'
import { join } from 'node:path'
import { copiarSeExistir, existe, vazia } from '../instalacao/pastas'
import {
  cacheNaInstalacao,
  gravarGameDir,
  lancarScriptLarp,
  logsDaPasta,
  nada,
  preloadLarp,
  serieDaVersao,
  settingsNaInstalacao,
  modsNaInstalacao
} from './comum'
import type { Adapter, ContextoAdaptador } from './tipos'

const MINUTO = 60_000

/**
 * Traz saves, cache e configurações da pasta antiga para a nova. Usa o script do próprio
 * LarpCity (bin\update-from-old-folder.ps1) quando o pacote traz; senão, copia o básico.
 * O cache é MOVIDO (como no padrão do script): a pasta antiga continua com os saves.
 */
async function trazerDaPastaAntiga(
  ctx: ContextoAdaptador,
  nova: string,
  antiga: string
): Promise<void> {
  const script = join(nova, 'bin', 'update-from-old-folder.ps1')
  if (await existe(script)) {
    ctx.etapa('Trazendo saves e cache da versão anterior (update-from-old-folder)')
    const r = await ctx.executar(script, ['-From', antiga, '-Mode', 'Move', '-Yes'], {
      cwd: nova,
      rotulo: 'larpcity-update-from-old-folder',
      timeoutMs: 30 * MINUTO
    })
    if (r.codigo === 0) return
    ctx.avisar(
      `O update-from-old-folder do LarpCity falhou (saída ${r.codigo ?? 'tempo esgotado'}); o launcher copiou os saves por conta própria. Log: ${r.log}`
    )
  }
  ctx.etapa('Trazendo saves e cache da versão anterior')
  if (await vazia(join(nova, 'data')))
    await copiarSeExistir(join(antiga, 'data'), join(nova, 'data'))
  if ((await existe(join(antiga, 'cache'))) && (await vazia(join(nova, 'cache')))) {
    await mkdir(nova, { recursive: true })
    await rename(join(antiga, 'cache'), join(nova, 'cache')).catch(() =>
      copiarSeExistir(join(antiga, 'cache'), join(nova, 'cache'))
    )
  }
  for (const f of ['game-dir.txt', 'controls.ini']) {
    if (!(await existe(join(nova, f)))) await copiarSeExistir(join(antiga, f), join(nova, f))
  }
  for (const d of ['mods', 'mfg']) {
    if (await vazia(join(nova, d))) await copiarSeExistir(join(antiga, d), join(nova, d))
  }
}

/**
 * A v1.4-rc.2 trocou os shaders de `bin\shader-replace`: as notas mandam apagar a pasta antes de
 * extrair o UPDATE.zip sobre uma v1.4-rc.1 (sem isso ficam os velhos, que o jogo carrega).
 */
const antesDaRc2 = (tag: string): boolean => /^v1\.4-(?:[a-z]+-)?rc\.1$/.test(tag)

/**
 * LarpCity: instala o pacote FULL (pasta `Larp\` do zip). Atualiza com o UPDATE.zip por cima
 * quando a instalação é da mesma série (maior.menor) e tem o `bin\larp.exe`; senão, FULL numa
 * pasta nova trazendo saves, cache e configurações.
 */
export const larpcity: Adapter = {
  subpastaZip: 'Larp',
  migraPastaNova: true,
  // O UPDATE.zip não traz estes, mas o FULL traz options.ini: o do usuário fica.
  preservar: ['options.ini', 'controls.ini', 'game-dir.txt'],

  planejarAtualizacao(inst, nova) {
    const mesmaSerie =
      serieDaVersao(inst.tag) !== null && serieDaVersao(inst.tag) === serieDaVersao(nova.versao.tag)
    if (antesDaRc2(inst.tag))
      return {
        modo: 'pasta-nova',
        asset: nova.asset,
        motivo: `FULL numa pasta nova (os shaders da ${inst.tag} não servem para a ${nova.versao.tag})`
      }
    if (nova.assetAtualizacao && mesmaSerie) {
      return {
        modo: 'por-cima',
        asset: nova.assetAtualizacao,
        motivo: `UPDATE.zip por cima (${inst.tag} e ${nova.versao.tag} são da mesma série)`
      }
    }
    return {
      modo: 'pasta-nova',
      asset: nova.asset,
      motivo: nova.assetAtualizacao
        ? `FULL numa pasta nova (${inst.tag} → ${nova.versao.tag} muda de série)`
        : 'FULL numa pasta nova (a release não tem UPDATE.zip)'
    }
  },

  install: nada,

  async update(ctx, { pasta, modo, anterior }) {
    if (modo === 'pasta-nova' && anterior) await trazerDaPastaAntiga(ctx, pasta, anterior)
  },

  configure: gravarGameDir,

  // O configure.cmd do LarpCity só grava o game-dir.txt, o que o configure acima já faz.
  consoles: ['series-s', 'series-x'],
  precisaPastaJogo: () => true,
  launch: (pasta, op) => lancarScriptLarp(pasta, op.console),
  ferramenta: { exe: join('bin', 'larp.exe'), nvProfile: true, zipLogs: true },
  preparo: preloadLarp,
  pastasLogs: logsDaPasta,

  uninstall: nada,

  mods: modsNaInstalacao,
  dataPaths: () => ['data', 'game-dir.txt', 'options.ini', 'controls.ini', 'mods', 'mfg'],
  settingsJogo: settingsNaInstalacao,
  pastasCache: cacheNaInstalacao
}
