import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { copiarSeExistir, existe } from '../instalacao/pastas'
import {
  gravarGameDir,
  logsDaPasta,
  nada,
  pastaNovaComCompleto,
  settingsNaInstalacao,
  modsNaInstalacao
} from './comum'
import type { Adapter, ComandoJogo, PastaCache } from './tipos'

/** Onde ficam os saves do jogo dentro de `data\` (o que o README manda levar de uma versão a outra). */
export const SAVES_AURA = join('data', '7952987A', 'saves')

/** O que o `bin\launch-aura.ps1` do pacote aceita, lido do próprio script. */
export function lerScriptAura(texto: string): { serieS: boolean; saiComCodigo: boolean } {
  return {
    // NVIDIA e AMD: `param([switch]$Intro, [switch]$SeriesS...)`; a RX 580 já fixa o Series S.
    serieS: /\[switch\]\s*\$SeriesS\b/i.test(texto),
    // NVIDIA e AMD terminam com `exit $p.ExitCode`; a RX 580 só escreve o código no console.
    saiComCodigo: /\bexit\s+\$p\.ExitCode\b/i.test(texto)
  }
}

/**
 * O `aura.cmd` mostra um aviso, chama o `bin\launch-aura.ps1 -SeriesS` e faz `pause`. O LauncherVI
 * roda o script direto, sem janela, sempre como Series S, igual ao `aura.cmd`.
 */
function lancarAura(pasta: string): ComandoJogo {
  const script = join(pasta, 'bin', 'launch-aura.ps1')
  let texto = ''
  try {
    texto = readFileSync(script, 'utf8')
  } catch {
    // Sem o script, o PowerShell mostra o erro ao tentar rodar.
  }
  const { serieS, saiComCodigo } = lerScriptAura(texto)
  return {
    arquivo: script,
    args: serieS ? ['-SeriesS'] : [],
    cwd: pasta,
    descricao: 'aura.cmd',
    codigoDoJogo: saiComCodigo
  }
}

/**
 * Cache dos shaders e pipelines: `cache-aura\` no motor novo (1.1.0 NVIDIA e AMD, `engine\aura.exe`),
 * `cache\` nos pacotes com o `bin\aura.exe` (RX 580 e as 1.0.x).
 */
async function cacheAura(pasta: string): Promise<PastaCache[]> {
  const rotulo = 'Shaders e pipelines'
  const achadas: PastaCache[] = []
  for (const nome of ['cache-aura', 'cache'])
    if (await existe(join(pasta, nome)))
      achadas.push({ caminho: join(pasta, nome), rotulo, externa: false })
  if (achadas.length) return achadas
  const nome = (await existe(join(pasta, 'engine', 'aura.exe'))) ? 'cache-aura' : 'cache'
  return [{ caminho: join(pasta, nome), rotulo, externa: false }]
}

/**
 * AURA: fork do larp com um pacote por placa, cada um numa release própria (NVIDIA, AMD RX 6000+ e
 * AMD RX 580). O zip tem a pasta `AURA\`; a pasta do jogo vai no `game-dir.txt` (o que o
 * `configure.cmd` grava). O autor pede cada versão numa pasta nova, levando só os saves
 * (`data\7952987A\saves`) e nunca o cache: o pacote traz um `data\7952987A\settings.ini` novo
 * (menu F10) e o motor muda de uma versão para outra.
 */
export const aura: Adapter = {
  subpastaZip: 'auto',
  preservar: [],
  migraPastaNova: true,
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova, como pede o AURA (só os saves vêm da versão anterior; o cache não)'
  ),
  install: nada,
  async update(ctx, { pasta, modo, anterior }) {
    if (modo !== 'pasta-nova' || !anterior) return
    ctx.etapa('Copiando os saves da versão anterior')
    await copiarSeExistir(join(anterior, SAVES_AURA), join(pasta, SAVES_AURA))
  },
  configure: gravarGameDir,

  // O aura.cmd sempre abre como Series S.
  consoles: [],
  precisaPastaJogo: () => true,
  launch: (pasta) => lancarAura(pasta),
  // O `aura.exe nvprofile` (fix-nvidia-crash-1024-ADMIN.cmd) não segue o `nv-profile --mb` do larp.
  pastasLogs: logsDaPasta,

  uninstall: nada,
  mods: modsNaInstalacao,
  dataPaths: () => ['data', 'options.ini', 'game-dir.txt'],
  settingsJogo: settingsNaInstalacao,
  pastasCache: cacheAura
}
