import { mkdir, rm, writeFile } from 'node:fs/promises'
import { isAbsolute, join, parse, relative, resolve } from 'node:path'

/** Está dentro de `base` (ou é ela). */
function dentroDe(pasta: string, base: string): boolean {
  const r = relative(base, pasta)
  return r === '' || (!r.startsWith('..') && !isAbsolute(r))
}

/**
 * Confere a pasta escolhida para as instalações: precisa ser absoluta, fora das pastas do
 * Windows e de Program Files (o launcher instala sem administrador, e o Clancy não roda de
 * Program Files) e dar para gravar nela. Devolve a pasta normalizada; erro com a explicação.
 */
export async function validarPastaInstalacao(
  pasta: string,
  env: NodeJS.ProcessEnv = process.env
): Promise<string> {
  if (!isAbsolute(pasta) || !/^[A-Za-z]:[\\/]/.test(pasta))
    throw new Error('Escolha uma pasta num disco do computador (ex.: D:\\Jogos\\LauncherVI).')
  const normal = resolve(pasta)
  const proibidas = [
    env['ProgramFiles'],
    env['ProgramFiles(x86)'],
    env['ProgramW6432'],
    env['SystemRoot'] ?? env['windir']
  ].filter((p): p is string => !!p)
  for (const p of proibidas) {
    if (dentroDe(normal.toLowerCase(), resolve(p).toLowerCase()))
      throw new Error(
        `A pasta não pode ficar dentro de ${p}: ali só se grava como administrador, e alguns projetos não rodam de lá.`
      )
  }
  if (parse(normal).root.toLowerCase() === normal.toLowerCase())
    throw new Error('Escolha uma pasta, não a raiz do disco (ex.: D:\\Jogos\\LauncherVI).')

  const teste = join(normal, `.launchervi-teste-${process.pid}`)
  try {
    await mkdir(normal, { recursive: true })
    await writeFile(teste, '')
  } catch (e) {
    throw new Error(
      `Não deu para gravar nessa pasta (${e instanceof Error ? e.message : String(e)}).`,
      { cause: e }
    )
  } finally {
    await rm(teste, { force: true }).catch(() => undefined)
  }
  return normal
}
