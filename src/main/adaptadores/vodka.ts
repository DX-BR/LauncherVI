import { join } from 'node:path'
import { COMPONENTES_VODKA, COMPONENTES_VODKA_BASE } from '@shared/instalacoes'
import { existe } from '../instalacao/pastas'
import { nada, porCimaComCompleto } from './comum'
import type { Adapter, ContextoAdaptador } from './tipos'

/** Lista final de componentes: D3D12 e SDL3 sempre, mais os extras válidos escolhidos. */
export function componentesVodka(extras: readonly string[] = []): string[] {
  const validos = extras.filter((c): c is (typeof COMPONENTES_VODKA)[number] =>
    (COMPONENTES_VODKA as readonly string[]).includes(c)
  )
  return [...new Set([...COMPONENTES_VODKA_BASE, ...validos])]
}

/** Roda `scripts\get-runtimes.ps1` (baixa e confere os runtimes; o que já está certo é pulado). */
async function baixarRuntimes(ctx: ContextoAdaptador, pasta: string): Promise<void> {
  const script = join(pasta, 'scripts', 'get-runtimes.ps1')
  if (!(await existe(script))) {
    ctx.avisar('Este pacote não traz scripts\\get-runtimes.ps1; os runtimes não foram baixados.')
    return
  }
  const lista = componentesVodka(ctx.componentes)
  ctx.etapa(`Baixando os runtimes (${lista.join(', ')})`)
  try {
    const r = await ctx.executar(script, ['-Destination', pasta, '-Components', lista.join(',')], {
      cwd: pasta,
      rotulo: 'vodka-get-runtimes',
      timeoutMs: 20 * 60_000
    })
    if (r.codigo !== 0) {
      ctx.avisar(
        `O get-runtimes.ps1 falhou (saída ${r.codigo ?? 'tempo esgotado'}); o vodka-launcher oferece instalar os runtimes ao abrir. Log: ${r.log}`
      )
    }
  } catch (e) {
    ctx.avisar(
      `Não deu para rodar o get-runtimes.ps1: ${e instanceof Error ? e.message : String(e)}`
    )
  }
}

/**
 * VODKA: extrai e baixa os runtimes. Atualiza por cima, como o auto-update dele (mantém data\,
 * settings.ini, caches e runtimes). Os saves ficam em data\ da própria pasta: no modo direto o
 * LauncherVI define LARP_DATA_DIR e LARP_CACHE_DIR, para não cair no %LOCALAPPDATA%\larp
 * compartilhado com outros forks.
 */
export const vodka: Adapter = {
  preservar: ['settings.ini', 'launcher-config.json', 'bindings.ini'],
  planejarAtualizacao: porCimaComCompleto('pacote por cima, como o auto-update do VODKA'),
  install: baixarRuntimes,
  update: (ctx, { pasta }) => baixarRuntimes(ctx, pasta),
  configure: nada,

  launch: (pasta) => ({
    arquivo: join(pasta, 'vodka-launcher.exe'),
    args: [],
    cwd: pasta,
    env: { LARP_DATA_DIR: join(pasta, 'data'), LARP_CACHE_DIR: join(pasta, 'cache') }
  }),

  uninstall: nada,
  dataPaths: () => ['data', 'settings.ini', 'launcher-config.json', 'bindings.ini']
}
