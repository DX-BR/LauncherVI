import { join } from 'node:path'
import { writeFile } from 'node:fs/promises'
import { existe } from '../instalacao/pastas'
import {
  cacheNaInstalacao,
  definirChaveIni,
  lerTexto,
  nada,
  pastaLocalDoNucleo,
  porCimaComCompleto
} from './comum'
import type { Adapter } from './tipos'

/**
 * Clancy: extrai o zip; atualiza por cima na mesma pasta (mantém data\, settings, cache e as DLLs
 * que o Clancy Launcher baixou). Agility SDK, FSR e DLSS ficam a cargo do Clancy Launcher na
 * primeira abertura. Ele também se atualiza sozinho: a versão real está no arquivo VERSION.
 */
/** `game_dir` do launcher.ini (null se vazio ou ausente). */
export function lerGameDirClancy(ini: string): string | null {
  return /^[ \t]*game_dir[ \t]*=[ \t]*(.*?)[ \t]*\r?$/m.exec(ini)?.[1] || null
}

/**
 * O Clancy Launcher guarda a pasta do jogo no launcher.ini da instalação (CRLF, sem BOM). O
 * LauncherVI grava a pasta escolhida quando lá não há uma pasta válida (o usuário pode ter
 * escolhido outra cópia dentro do launcher dele).
 */
async function gravarGameDirClancy(pastaJogo: string | null, pasta: string): Promise<void> {
  if (!pastaJogo) return
  const ini = join(pasta, 'launcher.ini')
  const texto = (await lerTexto(ini)) ?? ''
  const atual = lerGameDirClancy(texto)
  if (atual && (await existe(join(atual, 'game_scarlett_master.exe')))) return
  const novo = definirChaveIni(texto, 'game_dir', pastaJogo).replace(/\r?\n/g, '\r\n')
  await writeFile(ini, novo)
}

export const clancy: Adapter = {
  preservar: [],
  planejarAtualizacao: porCimaComCompleto('pacote por cima na mesma pasta'),
  install: nada,
  update: nada,
  configure: (ctx, pasta) => gravarGameDirClancy(ctx.pastaJogo, pasta),
  consoles: [],
  precisaPastaJogo: () => false,
  launch: (pasta) => ({
    arquivo: join(pasta, 'Clancy Launcher.exe'),
    args: [],
    cwd: pasta,
    descricao: 'Clancy Launcher.exe',
    codigoDoJogo: false
  }),
  // Equivale ao nvidia-shader-heap.cmd (que só checa se é administrador e faz uma pausa).
  ferramenta: { exe: join('bin', 'clancy.exe'), nvProfile: true, zipLogs: true },
  pastasLogs: (pasta) => [join(pasta, 'logs'), join(pasta, 'data')],
  uninstall: nada,
  dataPaths: () => ['data', 'launcher.ini'],
  // O cache fica em `cache\` ao lado de data\ (que só tem os saves), não dentro dela.
  pastasCache: cacheNaInstalacao,
  // O clancy.exe carrega os .dll/.asi de `<instalação>\mods`, `bin\mods` e
  // %LOCALAPPDATA%\clancy\mods (apps/clancy/src/mods.rs); CLANCY_NO_MODS=1 desliga.
  mods: {
    pasta: (pasta) => join(pasta, 'mods'),
    extras: () => pastaLocalDoNucleo('clancy'),
    variavelSemMods: 'CLANCY_NO_MODS'
  },

  async lerVersao(pasta) {
    const v = (await lerTexto(join(pasta, 'VERSION')))?.trim()
    return v ? `v${v.replace(/^v/, '')}` : null
  }
}
