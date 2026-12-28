import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { definirChaveIni, lerTexto, nada, pastaNovaComCompleto } from './comum'
import type { Adapter, PastaCache } from './tipos'

/** `%LOCALAPPDATA%\PINGA\data`: saves e settings.ini (sobrevivem a trocar de versão). */
export const dadosPinga = (): string =>
  join(process.env['LOCALAPPDATA'] ?? join(homedir(), 'AppData', 'Local'), 'PINGA', 'data')

/** Registros do Resizable BAR: um arquivo por mudança, que fica mesmo depois do Undo. */
const registrosRebar = (): string =>
  join(process.env['ProgramData'] ?? 'C:\\ProgramData', 'PINGA', 'registry-backup')

/** `PINGA\pinga.ini`: pasta do jogo e estado do driver próprio (`game`, `driver`, `driver_tried`). */
const arquivoIni = (pasta: string): string => join(pasta, 'PINGA', 'pinga.ini')

/** Pasta do jogo do pinga.ini; null se não houver. */
export function lerJogoPinga(texto: string): string | null {
  return /^[ \t]*game[ \t]*=[ \t]*(.*?)[ \t]*$/m.exec(texto.replace(/\r/g, ''))?.[1] || null
}

/** Sem BOM: o PINGA leria a primeira chave como `\uFEFFgame` e perderia a pasta do jogo. */
async function gravarJogo(pasta: string, jogo: string): Promise<void> {
  const arquivo = arquivoIni(pasta)
  const novo = definirChaveIni((await lerTexto(arquivo)) ?? '', 'game', jogo)
  await mkdir(dirname(arquivo), { recursive: true })
  await writeFile(arquivo, novo.replace(/\r?\n/g, '\r\n'))
}

/**
 * PINGA: derivado do Acontese AMD Legacy para RX 470 a 590 (só no git.gtahub.st), com um driver
 * Vulkan próprio que só o jogo usa. Abre sempre pelo `PINGA.exe`: é ele que confere a placa, o driver
 * da AMD e o agendamento da GPU, testa o driver próprio e o desliga se a tela cair. O pacote traz o
 * `PINGA.exe` e, ao lado, a pasta `PINGA\` com o motor, as configurações, os logs e o cache; os saves
 * ficam em `%LOCALAPPDATA%\PINGA\data`. Cada versão vai para uma pasta nova (o README manda). O
 * launcher dele sempre roda o motor com `LARP_NO_MODS=1`: sem gerenciador de mods.
 */
export const pinga: Adapter = {
  subpastaZip: 'auto',
  preservar: [],
  planejarAtualizacao: pastaNovaComCompleto(
    'pasta nova com o pacote completo, como pede o PINGA (os saves ficam em %LOCALAPPDATA%\\PINGA)'
  ),
  install: nada,
  // Do pinga.ini só vai a pasta do jogo: o driver próprio é testado de novo em cada versão.
  async update(_ctx, { pasta, anterior }) {
    if (!anterior) return
    const jogo = lerJogoPinga((await lerTexto(arquivoIni(anterior))) ?? '')
    if (jogo) await gravarJogo(pasta, jogo)
  },
  async configure(ctx, pasta) {
    if (ctx.pastaJogo) await gravarJogo(pasta, ctx.pastaJogo)
  },

  consoles: [],
  // O PINGA.exe procura o jogo sozinho e pergunta a pasta.
  precisaPastaJogo: () => false,
  launch: (pasta) => ({
    arquivo: join(pasta, 'PINGA.exe'),
    args: [],
    cwd: pasta,
    descricao: 'PINGA.exe',
    codigoDoJogo: false
  }),
  pastasLogs: (pasta) => [join(pasta, 'PINGA', 'logs')],

  async uninstall(ctx) {
    const registros = await readdir(registrosRebar()).catch(() => [])
    if (registros.length)
      ctx.avisar(
        `O PINGA já mudou o Resizable BAR neste PC, e desinstalar não desfaz isso. Se você não usou o Undo, instale o PINGA de novo e desfaça por ele. O registro dos valores antigos está em ${registrosRebar()}.`
      )
  },
  dataPaths: () => [join('PINGA', 'options.ini'), join('PINGA', 'controls.ini')],
  savesExternos: async () => [{ caminho: dadosPinga(), nome: 'pinga-data', doLauncher: false }],
  pastaDados: async () => dadosPinga(),
  // Um cache para o driver próprio e outro para o da AMD.
  pastasCache: async (pasta): Promise<PastaCache[]> =>
    ['cache-radv', 'cache'].map((nome) => ({
      caminho: join(pasta, 'PINGA', nome),
      rotulo: 'Shaders e pipelines',
      externa: false
    }))
}
