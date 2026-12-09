import { join } from 'node:path'
import { existe } from '../instalacao/pastas'
import { definirChaveIni, gravarTextoWindows, lerTexto, nada, porCimaComCompleto } from './comum'
import type { Adapter, ContextoAdaptador } from './tipos'

/** Roda o `LarpGpuFixer.exe <pasta> --no-pause` (diagnóstico e reparo, sem perguntas). */
async function rodarFixer(ctx: ContextoAdaptador, pasta: string): Promise<void> {
  const fixer = join(pasta, 'LarpGpuFixer.exe')
  if (!(await existe(fixer))) {
    ctx.avisar('Este pacote não traz o LarpGpuFixer.exe; o diagnóstico de GPU foi pulado.')
    return
  }
  ctx.etapa('Rodando o LarpGpuFixer (diagnóstico e reparo de GPU)')
  try {
    const r = await ctx.executar(fixer, [pasta, '--no-pause'], {
      cwd: pasta,
      rotulo: 'delusion-larpgpufixer',
      timeoutMs: 10 * 60_000
    })
    if (r.codigo !== 0) {
      ctx.avisar(
        `O LarpGpuFixer terminou com a saída ${r.codigo ?? '(tempo esgotado)'}. Veja o log: ${r.log}`
      )
    } else if (/\[(?:MISSING|ACTION NEEDED)\]/.test((await lerTexto(r.log)) ?? '')) {
      // Na primeira instalação é o esperado: SDL3 e Agility SDK vêm pelo configure.cmd.
      ctx.avisar(
        `O LarpGpuFixer apontou arquivos faltando em bin\\ (SDL3, Agility SDK…); o configure.cmd do Delusion baixa esses arquivos. Log: ${r.log}`
      )
    }
  } catch (e) {
    ctx.avisar(`Não deu para rodar o LarpGpuFixer: ${e instanceof Error ? e.message : String(e)}`)
  }
}

/**
 * Delusion: instala a variante escolhida e roda o LarpGpuFixer. Atualiza por cima, guardando o
 * options.ini do usuário (pasta do jogo, resolução, add-ons) e as bibliotecas que o
 * configure.cmd baixou para bin\.
 */
export const delusion: Adapter = {
  preservar: ['options.ini'],
  planejarAtualizacao: porCimaComCompleto('pacote completo por cima (mantém options.ini e bin\\)'),
  install: rodarFixer,
  update: (ctx, { pasta }) => rodarFixer(ctx, pasta),

  async configure(ctx, pasta) {
    if (!ctx.pastaJogo) return
    const ini = join(pasta, 'options.ini')
    const texto = (await lerTexto(ini)) ?? ''
    await gravarTextoWindows(ini, definirChaveIni(texto, 'game_dir', ctx.pastaJogo))
  },

  launch: (pasta, console) => ({
    arquivo: join(pasta, console === 'series-s' ? 'series-s.cmd' : 'series-x.cmd'),
    args: [],
    cwd: pasta
  }),

  uninstall: nada,
  dataPaths: () => ['data', 'options.ini', 'controls.ini']
}
