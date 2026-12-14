import { join } from 'node:path'
import { copiarSeExistir, existe } from '../instalacao/pastas'
import {
  cacheNaInstalacao,
  definirChaveIni,
  gravarTextoWindows,
  lancarScriptLarp,
  lerTexto,
  logsDaPasta,
  nada,
  porCimaComCompleto,
  settingsNaInstalacao,
  threadsPreload,
  modsNaInstalacao
} from './comum'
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

/** Bibliotecas que o configure.cmd baixa e o launch.ps1 não (lista do bin\libraries.ps1). */
const BIBLIOTECAS = [join('D3D12', 'D3D12Core.dll'), 'SDL3.dll']

/** Tudo o que o configure.cmd baixa para bin\ (os conjuntos do libraries.ps1; DLSS e FSR são opcionais). */
const BAIXADOS_PELO_CONFIGURE = ['D3D12', 'SDL3.dll', 'dlss', 'streamline', 'fsr']

export async function delusionPendente(pasta: string): Promise<string | null> {
  const faltam: string[] = []
  for (const b of BIBLIOTECAS) if (!(await existe(join(pasta, 'bin', b)))) faltam.push(b)
  if (faltam.length)
    return `Faltam bibliotecas que o configure.cmd baixa (${faltam.join(', ')}: Agility SDK e SDL3).`
  return null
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
  async update(ctx, { pasta, modo, anterior }) {
    // Numa pasta nova (voltar de versão, trocar de variante), o que o configure.cmd baixou para
    // bin\ vem da pasta anterior, para não ter que configurar de novo.
    if (modo === 'pasta-nova' && anterior) {
      for (const item of BAIXADOS_PELO_CONFIGURE) {
        if (!(await existe(join(pasta, 'bin', item))))
          await copiarSeExistir(join(anterior, 'bin', item), join(pasta, 'bin', item))
      }
    }
    await rodarFixer(ctx, pasta)
  },

  async configure(ctx, pasta) {
    if (!ctx.pastaJogo) return
    const ini = join(pasta, 'options.ini')
    const texto = (await lerTexto(ini)) ?? ''
    await gravarTextoWindows(ini, definirChaveIni(texto, 'game_dir', ctx.pastaJogo))
  },

  consoles: ['series-s', 'series-x'],
  precisaPastaJogo: () => true,
  launch: (pasta, op) => lancarScriptLarp(pasta, op.console),

  // O configure.cmd pergunta resolução e add-ons e baixa o Agility SDK e o SDL3, sem os quais o
  // jogo não abre; a parte da NVIDIA ele também oferece (com o pedido de administrador).
  configuracao: {
    arquivo: 'configure.cmd',
    args: (pastaJogo) => (pastaJogo ? ['-GameDir', pastaJogo] : []),
    pendente: delusionPendente
  },
  ferramenta: { exe: join('bin', 'larp.exe'), nvProfile: true, zipLogs: true },
  // `larp.exe precompile` (README do Delusion): monta os pipelines anotados pelas partidas sem abrir
  // o jogo. Só precisa do LARP_CACHE_DIR que o launch.ps1 usa.
  preparo: {
    exe: join('bin', 'larp.exe'),
    precisaPartida: true,
    abreJanela: false,
    precisaPastaJogo: false,
    comando: (pasta, op) => ({
      arquivo: join(pasta, 'bin', 'larp.exe'),
      args: ['precompile'],
      cwd: pasta,
      env: {
        LARP_CACHE_DIR: join(pasta, 'cache'),
        LARP_DATA_DIR: join(pasta, 'data'),
        ...threadsPreload(op)
      },
      descricao: 'larp.exe precompile',
      codigoDoJogo: true
    }),
    fim: /precompile: \d+ recorded pipelines processed/
  },
  pastasLogs: logsDaPasta,

  uninstall: nada,
  mods: modsNaInstalacao,
  dataPaths: () => ['data', 'options.ini', 'controls.ini'],
  settingsJogo: settingsNaInstalacao,
  pastasCache: cacheNaInstalacao
}
