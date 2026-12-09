import { join } from 'node:path'
import { lerTexto, nada, porCimaComCompleto } from './comum'
import type { Adapter } from './tipos'

/**
 * Clancy: extrai o zip; atualiza por cima na mesma pasta (mantém data\, settings, cache e as DLLs
 * que o Clancy Launcher baixou). Agility SDK, FSR e DLSS ficam a cargo do Clancy Launcher na
 * primeira abertura. Ele também se atualiza sozinho: a versão real está no arquivo VERSION.
 */
export const clancy: Adapter = {
  preservar: [],
  planejarAtualizacao: porCimaComCompleto('pacote por cima na mesma pasta'),
  install: nada,
  update: nada,
  configure: nada,
  launch: (pasta) => ({ arquivo: join(pasta, 'Clancy Launcher.exe'), args: [], cwd: pasta }),
  uninstall: nada,
  dataPaths: () => ['data'],

  async lerVersao(pasta) {
    const v = (await lerTexto(join(pasta, 'VERSION')))?.trim()
    return v ? `v${v.replace(/^v/, '')}` : null
  }
}
