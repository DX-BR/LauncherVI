import { homedir } from 'node:os'
import { join } from 'node:path'
import { lerTexto, logsDaPasta, nada, pastaNovaComCompleto } from './comum'
import type { Adapter } from './tipos'

/** `%APPDATA%\Kelvaroq`: configurações, presets, logs e relatórios de falha (fora da instalação). */
export const pastaKelvaroq = (): string =>
  join(process.env['APPDATA'] ?? join(homedir(), 'AppData', 'Roaming'), 'Kelvaroq')

/** Primeira linha do `RELEASE_NOTES.md` (`# Kelvaroq 0.3.1-test.46`) → `v0.3.1-test.46`, a tag. */
export function lerVersaoNotas(texto: string): string | null {
  const v = /^\s*#\s*Kelvaroq\s+(\d[\w.+-]*)/i.exec(texto.replace(/^\uFEFF/, ''))?.[1]
  return v ? `v${v}` : null
}

/**
 * Kelvaroq: motor próprio para títulos Xbox Series em D3D12 (não é um fork do larp), com launcher
 * (`Kelvaroq.exe`) que guarda a biblioteca de jogos, as configurações e o menu F10. Tudo do usuário
 * (configurações e logs em `%APPDATA%\Kelvaroq`, saves e caches em `%LOCALAPPDATA%\Kelvaroq`) fica
 * fora da pasta da instalação, então cada versão vai para uma pasta nova sem perder nada.
 * O launcher pergunta a pasta do jogo e o console sozinho.
 */
export const kelvaroq: Adapter = {
  subpastaZip: 'auto',
  preservar: [],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo (configurações e saves ficam em %APPDATA% e %LOCALAPPDATA%)'
  ),
  install: nada,
  update: nada,
  configure: nada,

  consoles: [],
  precisaPastaJogo: () => false,
  launch: (pasta) => ({
    arquivo: join(pasta, 'Kelvaroq.exe'),
    args: [],
    cwd: pasta,
    descricao: 'Kelvaroq.exe',
    codigoDoJogo: false
  }),
  pastasLogs: (pasta) => [pastaKelvaroq(), ...logsDaPasta(pasta)],

  uninstall: nada,
  dataPaths: () => [],
  pastasCache: async () => [],
  lerVersao: async (pasta) => {
    const texto = await lerTexto(join(pasta, 'RELEASE_NOTES.md'))
    return texto === null ? null : lerVersaoNotas(texto)
  }
}
