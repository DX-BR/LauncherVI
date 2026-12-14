import { mkdir, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { copiarSeExistir, existe, vazia } from '../instalacao/pastas'
import { mesclarOptionsIni } from './bandaid'
import {
  cacheNaInstalacao,
  gravarGameDir,
  lancarScriptLarp,
  lerTexto,
  logsDaPasta,
  nada,
  pastaNovaComCompleto,
  preloadLarp,
  settingsNaInstalacao,
  modsNaInstalacao
} from './comum'
import type { Adapter, ContextoAdaptador } from './tipos'

const MINUTO = 60_000
/** Última linha do copy-from-larp.ps1 quando ele termina. */
const FIM_COPY_FROM_LARP = /Your regular Larp folder is as it was\./

/**
 * Copia game-dir.txt, saves (`data\`) e controls.ini de uma instalação do LarpCity pelo
 * `bin\copy-from-larp.ps1` do próprio Neo. O script só lê a pasta do LarpCity; o cache de shaders
 * não vem quando a versão do Neo não consegue reaproveitá-lo (o script decide).
 */
async function copiarDoLarpcity(
  ctx: ContextoAdaptador,
  pasta: string,
  larpcity: string
): Promise<void> {
  const script = join(pasta, 'bin', 'copy-from-larp.ps1')
  if (!(await existe(script))) {
    ctx.avisar(
      'Este pacote do Neo não tem o copy-from-larp: os saves do LarpCity não foram copiados.'
    )
    return
  }
  ctx.etapa('Copiando saves e configurações do LarpCity (copy-from-larp)')
  const r = await ctx.executar(script, ['-From', larpcity, '-Yes'], {
    cwd: pasta,
    rotulo: 'neo-copy-from-larp',
    timeoutMs: 30 * MINUTO
  })
  // O script não termina com `exit 0`: sai com o código do último robocopy, que é 1 quando copiou
  // arquivos (sucesso). A última linha dele só aparece quando ele chegou ao fim.
  const terminou = r.codigo === 0 || (r.codigo === 1 && FIM_COPY_FROM_LARP.test(r.final))
  if (!terminou) {
    ctx.avisar(
      `O copy-from-larp do Neo falhou (saída ${r.codigo ?? 'tempo esgotado'}); o Neo começa sem os saves do LarpCity. Log: ${r.log}`
    )
  }
}

/**
 * Traz da versão anterior do Neo: saves, controls.ini, game-dir.txt, os valores do options.ini
 * (mesclados no da versão nova) e o cache, que é MOVIDO (versões seguidas costumam reaproveitar;
 * quando não, o Neo refaz sozinho). A pasta anterior fica com o resto, como volta.
 */
async function trazerDaVersaoAnterior(
  ctx: ContextoAdaptador,
  pasta: string,
  anterior: string
): Promise<void> {
  ctx.etapa('Trazendo saves, configurações e cache da versão anterior')
  if (await vazia(join(pasta, 'data')))
    await copiarSeExistir(join(anterior, 'data'), join(pasta, 'data'))
  for (const f of ['controls.ini', 'game-dir.txt']) {
    if (!(await existe(join(pasta, f)))) await copiarSeExistir(join(anterior, f), join(pasta, f))
  }
  const novo = await lerTexto(join(pasta, 'options.ini'))
  const antigo = await lerTexto(join(anterior, 'options.ini'))
  if (novo !== null && antigo !== null)
    await writeFile(join(pasta, 'options.ini'), mesclarOptionsIni(novo, antigo))
  if ((await existe(join(anterior, 'cache'))) && (await vazia(join(pasta, 'cache')))) {
    await mkdir(dirname(join(pasta, 'cache')), { recursive: true })
    await rename(join(anterior, 'cache'), join(pasta, 'cache')).catch(() =>
      copiarSeExistir(join(anterior, 'cache'), join(pasta, 'cache'))
    )
  }
}

/**
 * LarpCity Neo: reescrita experimental do LarpCity em C++. O zip tem a pasta `LarpNeo\` com os
 * mesmos scripts do LarpCity (`bin\launch.ps1`, `configure.cmd`) e o `bin\larp.exe`. Não há
 * UPDATE.zip e o README proíbe extrair uma versão por cima de outra (o launch.ps1 recusa um
 * `bin\` de outro teste): cada versão vai numa pasta nova. Saves, cache e logs ficam na pasta.
 */
export const neo: Adapter = {
  subpastaZip: 'LarpNeo',
  migraPastaNova: true,
  // Reparar extrai a mesma versão por cima: o options.ini do usuário fica.
  preservar: ['options.ini', 'controls.ini', 'game-dir.txt'],

  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova (o Neo nunca é extraído por cima de outra versão; a anterior fica como volta)'
  ),

  async install(ctx, pasta) {
    if (ctx.copiarDe) await copiarDoLarpcity(ctx, pasta, ctx.copiarDe)
  },

  async update(ctx, { pasta, modo, anterior }) {
    if (modo === 'pasta-nova' && anterior) await trazerDaVersaoAnterior(ctx, pasta, anterior)
  },

  // O configure.cmd do Neo só grava o game-dir.txt, como o do LarpCity.
  configure: gravarGameDir,

  // O LarpNeo.exe faz o mesmo que os series-*.cmd; o LauncherVI roda o launch.ps1 direto.
  consoles: ['series-s', 'series-x'],
  precisaPastaJogo: () => true,
  launch: (pasta, op) => lancarScriptLarp(pasta, op.console),
  ferramenta: { exe: join('bin', 'larp.exe'), nvProfile: true, zipLogs: true },
  preparo: preloadLarp,
  pastasLogs: logsDaPasta,

  uninstall: nada,

  mods: modsNaInstalacao,
  dataPaths: () => ['data', 'game-dir.txt', 'options.ini', 'controls.ini'],
  settingsJogo: settingsNaInstalacao,
  pastasCache: cacheNaInstalacao
}
