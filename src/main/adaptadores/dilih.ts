import { join } from 'node:path'
import { copiarSeExistir, existe, vazia } from '../instalacao/pastas'
import { gravarGameDir, nada, pastaNovaComCompleto } from './comum'
import type { Adapter } from './tipos'

/**
 * DropItLikeItsHot: cada versão numa pasta nova ao lado da anterior. O larp-launcher dele oferece
 * trazer saves e shaders da pasta antiga; o LauncherVI já copia os saves (data\) e o controls.ini
 * para que nada se perca se a pasta antiga sair antes disso. O cache fica a cargo dele.
 */
export const dilih: Adapter = {
  subpastaZip: 'auto',
  preservar: [],
  planejarAtualizacao: pastaNovaComCompleto('cada versão do DropItLikeItsHot vai numa pasta nova'),
  install: nada,

  async update(ctx, { pasta, anterior }) {
    if (!anterior) return
    ctx.etapa('Copiando os saves da versão anterior')
    if (await vazia(join(pasta, 'data')))
      await copiarSeExistir(join(anterior, 'data'), join(pasta, 'data'))
    for (const f of ['controls.ini', 'game-dir.txt']) {
      if (!(await existe(join(pasta, f)))) await copiarSeExistir(join(anterior, f), join(pasta, f))
    }
  },

  configure: gravarGameDir,

  launch: (pasta) => ({ arquivo: join(pasta, 'larp-launcher.exe'), args: [], cwd: pasta }),
  uninstall: nada,
  dataPaths: () => ['data', 'game-dir.txt', 'options.ini', 'controls.ini']
}
