import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { lerTexto, nada, pastaNovaComCompleto } from './comum'
import { lerVersaoNotas } from './kelvaroq'
import type { Adapter, PastaCache } from './tipos'

/** Pastas do modo portátil do Coroq (1.6 em diante), relativas à instalação. */
const PORTATIL = {
  roaming: join('portable', 'Roaming', 'Coroq'),
  local: join('portable', 'Local', 'Coroq'),
  capturas: join('portable', 'Screenshots')
}

/** O usuário ligou o modo portátil: a mesma conferência do launcher deles (src/portable.rs). */
const portatil = (pasta: string): boolean =>
  ['Roaming', 'Local'].some((p) => existsSync(join(pasta, 'portable', p)))

/** Configurações, presets, logs e relatórios de falha: `%APPDATA%\Coroq` ou a do modo portátil. */
export const configCoroq = (pasta: string): string =>
  portatil(pasta)
    ? join(pasta, PORTATIL.roaming)
    : join(process.env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'), 'Coroq')

/** Saves (`data\`), cache e mods: `%LOCALAPPDATA%\Coroq` ou a do modo portátil. */
export const dadosCoroq = (pasta: string): string =>
  portatil(pasta)
    ? join(pasta, PORTATIL.local)
    : join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'Coroq')

/**
 * Coroq (git.gtahub.st/InternalEXE/coroq, GPL-3.0): fork do Kelvaroq, com launcher próprio
 * (`Coroq.exe`) que guarda a biblioteca de jogos, as configurações, os mods e o menu F10. Tudo do
 * usuário fica em `%APPDATA%` e `%LOCALAPPDATA%\Coroq`, a não ser no modo portátil, em que vai para
 * `portable\` ao lado do exe. Cada versão vai para uma pasta nova: por cima, os shaders trocados de
 * uma versão antiga (`native\shader-replace`) continuariam valendo.
 */
export const coroq: Adapter = {
  preservar: [],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo (configurações e saves ficam em %APPDATA% e %LOCALAPPDATA%)'
  ),
  install: nada,
  update: nada,
  configure: nada,

  // O launcher deles pergunta a pasta do jogo e o console.
  consoles: [],
  precisaPastaJogo: () => false,
  launch: (pasta) => ({
    arquivo: join(pasta, 'Coroq.exe'),
    args: [],
    cwd: pasta,
    descricao: 'Coroq.exe',
    codigoDoJogo: false
  }),
  pastasLogs: (pasta) => [configCoroq(pasta)],

  uninstall: nada,
  // Só existem no modo portátil. O cache de shaders fica de fora: é grande e o driver da NVIDIA o
  // refaz quando a pasta muda.
  dataPaths: () => [
    PORTATIL.roaming,
    join(PORTATIL.local, 'data'),
    join(PORTATIL.local, 'mods'),
    PORTATIL.capturas
  ],
  savesExternos: async (pasta) =>
    portatil(pasta)
      ? []
      : [{ caminho: join(dadosCoroq(pasta), 'data'), nome: 'coroq-data', doLauncher: false }],
  pastaDados: async (pasta) => join(dadosCoroq(pasta), 'data'),
  pastasCache: async (pasta): Promise<PastaCache[]> => [
    {
      caminho: join(dadosCoroq(pasta), 'cache'),
      rotulo: 'Shaders e pipelines',
      externa: !portatil(pasta),
      compartilhada: !portatil(pasta)
    }
  ],
  lerVersao: async (pasta) => {
    const texto = await lerTexto(join(pasta, 'RELEASE_NOTES.md'))
    return texto === null ? null : lerVersaoNotas(texto, 'Coroq')
  }
}
