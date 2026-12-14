import { useEffect, useState } from 'react'
import type { InfoInstalacao } from '@shared/instalacoes'
import type {
  ConsoleJogo,
  ModoJogo,
  OpcoesJogar,
  RecursosJogo,
  ResultadoAcao,
  ResultadoFechar,
  SessaoJogo
} from '@shared/jogo'
import { useDados, useProjeto } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'
import { PainelShaders, useShaders } from './PainelShaders'
import { aoPedirJogar, tomarPedidoJogar } from './pedidoJogar'

const NOME_CONSOLE: Record<ConsoleJogo, string> = {
  'series-s': 'Series S',
  'series-x': 'Series X'
}

function Escolha<T extends string>({
  nome,
  opcoes,
  rotulos,
  valor,
  aoMudar,
  desativado
}: {
  nome: string
  opcoes: T[]
  rotulos: Record<T, string>
  valor: T | undefined
  aoMudar: (v: T) => void
  desativado: boolean
}): React.JSX.Element {
  return (
    <div className="escolha" role="radiogroup" aria-label={nome}>
      {opcoes.map((o) => (
        <label key={o} className={valor === o ? 'marcado' : undefined}>
          <input
            type="radio"
            name={nome}
            checked={valor === o}
            disabled={desativado}
            onChange={() => aoMudar(o)}
          />
          {rotulos[o]}
        </label>
      ))}
    </div>
  )
}

/** Ações que o aviso de crash oferece fora deste painel (aba de configurações, checagem). */
export interface AcoesCrash {
  /** Abre a aba Configurações do jogo com o preset Desempenho escolhido (null: sem a aba). */
  presetDesempenho: (() => void) | null
  checarPc: () => void
}

/** Botões do aviso de crash: voltar de versão, preset Desempenho, checagem do PC e jogar sem mods. */
function AjudaDepoisDoCrash({
  sessao: s,
  inst,
  acoes,
  bloqueado,
  jogarSemMods
}: {
  sessao: SessaoJogo
  inst: InfoInstalacao
  acoes: AcoesCrash
  bloqueado: boolean
  /** null: o projeto não aceita mais jogar sem mods (ex.: os mods saíram da pasta). */
  jogarSemMods: (() => void) | null
}): React.JSX.Element | null {
  const { t } = useI18n()
  const { recarregarInstalacoes } = useDados()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [feito, setFeito] = useState<string[] | null>(null)
  const ajuda = s.ajuda
  if (!ajuda) return null
  // Só enquanto a instalação ainda é a que caiu e a volta registrada é a mesma.
  const voltar =
    ajuda.voltar && inst.trocaVersao?.tag === ajuda.voltar.tag && inst.tag !== ajuda.voltar.tag
      ? ajuda.voltar
      : null
  const memoria = !!ajuda.memoria
  const semMods = !!ajuda.semMods && !!jogarSemMods
  if (!voltar && !memoria && !feito && !semMods) return null

  return (
    <div className="ajuda-crash">
      <strong>{t('crash.ajuda')}</strong>
      {voltar && (
        <>
          <p>
            {t('crash.voltarExplica', { tag: voltar.tag, atual: inst.tag })}{' '}
            {t(voltar.baixar ? 'crash.voltarBaixar' : 'crash.voltarGuardada', { tag: voltar.tag })}
          </p>
          <div className="botoes">
            <button
              type="button"
              disabled={ocupado || bloqueado}
              onClick={() => {
                setErro(null)
                setOcupado(true)
                const pulada = inst.tag
                window.launcher
                  .rollbackVersion(inst.projetoId)
                  .then((r) => {
                    setFeito(
                      r.baixando
                        ? [t('crash.baixandoVolta', { tag: r.tag })]
                        : [
                            t('crash.voltou', { tag: r.tag, pulada }),
                            ...(r.backup ? [t('backups.feito', { pasta: r.backup })] : []),
                            ...r.avisos
                          ]
                    )
                    recarregarInstalacoes()
                  })
                  .catch((e: unknown) => setErro(mensagemErro(e)))
                  .finally(() => setOcupado(false))
              }}
            >
              {ocupado ? t('crash.voltando') : t('crash.voltar', { tag: voltar.tag })}
            </button>
          </div>
        </>
      )}
      {feito?.map((m) => (
        <p key={m} className="ok">
          {m}
        </p>
      ))}
      {memoria && (
        <>
          <p>{t('crash.memoriaExplica')}</p>
          <div className="botoes">
            {acoes.presetDesempenho && (
              <button type="button" onClick={acoes.presetDesempenho}>
                {t('crash.presetDesempenho')}
              </button>
            )}
            <button type="button" onClick={acoes.checarPc}>
              {t('crash.checarPc')}
            </button>
          </div>
        </>
      )}
      {semMods && (
        <>
          <p>{t('crash.semModsExplica')}</p>
          <div className="botoes">
            <button type="button" disabled={bloqueado} onClick={jogarSemMods}>
              {t('crash.semMods')}
            </button>
          </div>
        </>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}

function Sessao({ sessao: s }: { sessao: SessaoJogo }): React.JSX.Element {
  const { t, fmt } = useI18n()
  if (s.fase === 'rodando')
    return (
      <p className="sessao rodando">
        <span className="ponto" aria-hidden="true" />
        {t('jogo.rodandoDesde', { hora: fmt.hora(s.iniciadoEm), oque: s.descricao })}
      </p>
    )
  if (s.fase === 'falhou') return <p className="erro">{s.erro}</p>
  const ok = s.codigo === 0
  const vars = {
    oque: s.descricao,
    hora: fmt.hora(s.encerradoEm ?? s.iniciadoEm),
    codigo: s.codigo ?? '',
    hex: s.codigoHex ?? ''
  }
  return (
    <div className={`sessao ${ok ? 'fim-ok' : 'fim-erro'}`}>
      <p>
        {s.codigo === null || s.codigo === undefined
          ? t('jogo.encerradoSemCodigo', vars)
          : ok
            ? t('jogo.encerradoOk', vars)
            : t('jogo.encerradoCodigo', vars)}
      </p>
      {s.diagnostico && (
        <div className="diagnostico">
          <strong>{s.diagnostico.titulo}</strong>
          <p>{s.diagnostico.explicacao}</p>
          <ul>
            {s.diagnostico.correcoes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </div>
      )}
      {s.aviso && <p className="alerta">{s.aviso}</p>}
      {!ok && !s.diagnostico && s.final && <pre className="saida">{s.final}</pre>}
      {!ok && (
        <p className="observacao">
          {t('jogo.saidaCompleta')} <code>{s.log}</code>
        </p>
      )}
    </div>
  )
}

/** Jogar, configurar e ferramentas (ajuste NVIDIA, logs) do projeto instalado. */
export function PainelJogo({
  instalacao: inst,
  bloqueado,
  acoesCrash,
  versaoMods
}: {
  instalacao: InfoInstalacao
  /** Download ou instalação do projeto em andamento. */
  bloqueado: boolean
  acoesCrash: AcoesCrash
  /** Muda quando os mods do projeto mudam (o "Jogar sem mods" só aparece com mods na pasta). */
  versaoMods: number
}): React.JSX.Element {
  const { t } = useI18n()
  const id = inst.projetoId
  const { sessao } = useProjeto(id)
  const nomeModo: Record<ModoJogo, string> = {
    launcher: t('jogo.modoLauncher'),
    direto: t('jogo.modoDireto')
  }
  const [recursos, setRecursos] = useState<RecursosJogo | null>(null)
  const [opcoes, setOpcoes] = useState<OpcoesJogar>({})
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [resultado, setResultado] = useState<ResultadoAcao | null>(null)
  /** O jogo não fechou com o pedido: pergunta antes de forçar. */
  const [naoFechou, setNaoFechou] = useState<ResultadoFechar | null>(null)
  const shaders = useShaders(id, `${inst.tag}|${inst.pasta}|${sessao?.fase ?? ''}`)
  const preparando = shaders.info?.andamento?.fase === 'rodando'

  useEffect(() => {
    let vivo = true
    window.launcher
      .getPlayInfo(id)
      .then((r) => {
        if (!vivo) return
        setRecursos(r.recursos)
        setOpcoes(r.padrao)
      })
      .catch((e: unknown) => vivo && setErro(mensagemErro(e)))
    return () => {
      vivo = false
    }
  }, [id, inst.tag, inst.pasta, versaoMods])

  const agir = (rotulo: string, acao: () => Promise<void>): void => {
    setErro(null)
    setResultado(null)
    setOcupado(rotulo)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(null))
  }

  // Pedido do jump list ou atalho: joga assim que os recursos e as opções estiverem prontos.
  const [pedidos, setPedidos] = useState(0)
  useEffect(() => aoPedirJogar(() => setPedidos((n) => n + 1)), [])
  const podeJogar =
    !!recursos &&
    !ocupado &&
    !bloqueado &&
    !inst.pastaAusente &&
    !preparando &&
    sessao?.fase !== 'rodando'
  useEffect(() => {
    if (!podeJogar || !tomarPedidoJogar(id)) return
    queueMicrotask(() =>
      agir('jogar', async () => {
        await window.launcher.play(id, opcoes)
      })
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [podeJogar, pedidos, id])

  if (!recursos) return <div className="jogo">{erro && <p className="erro">{erro}</p>}</div>

  const rodando = sessao?.fase === 'rodando'
  const perguntarForcar = rodando && naoFechou !== null
  const travado = !!ocupado || bloqueado || !!inst.pastaAusente
  const pendente = recursos.configurar?.pendente ?? null
  const modo = opcoes.modo ?? 'launcher'
  const jogarSemMods = (): void =>
    agir('semMods', async () => {
      await window.launcher.play(id, { ...opcoes, semMods: true })
    })
  // No VODKA o console só vale no modo direto (o launcher dele tem a própria escolha).
  const mostrarConsole =
    recursos.consoles.length > 0 && (!recursos.modos.length || modo === 'direto')

  return (
    <div className="jogo">
      <div className="linha-jogo">
        <button
          type="button"
          className="jogar"
          disabled={travado || rodando || preparando || !!pendente}
          onClick={() =>
            agir('jogar', async () => {
              await window.launcher.play(id, opcoes)
            })
          }
        >
          {rodando
            ? t('jogo.jogando')
            : ocupado === 'jogar'
              ? preparando
                ? t('shaders.preparandoAntes')
                : t('jogo.iniciando')
              : t('jogo.jogar')}
        </button>
        {recursos.semMods && !rodando && (
          <button
            type="button"
            disabled={travado || preparando || !!pendente}
            title={t('jogo.jogarSemModsDica')}
            onClick={jogarSemMods}
          >
            {ocupado === 'semMods' ? t('jogo.iniciando') : t('jogo.jogarSemMods')}
          </button>
        )}
        {rodando && (
          <button
            type="button"
            disabled={!!ocupado || perguntarForcar}
            title={t('jogo.fecharDica')}
            onClick={() =>
              agir('fechar', async () => {
                const r = await window.launcher.closeGame(id)
                setNaoFechou(r.fechou ? null : r)
              })
            }
          >
            {ocupado === 'fechar' ? t('jogo.fechando') : t('jogo.fechar')}
          </button>
        )}
        {recursos.modos.length > 0 && (
          <Escolha
            nome={`modo-${id}`}
            opcoes={recursos.modos}
            rotulos={nomeModo}
            valor={modo}
            desativado={travado || rodando}
            aoMudar={(m) => setOpcoes((o) => ({ ...o, modo: m }))}
          />
        )}
        {mostrarConsole && (
          <Escolha
            nome={`console-${id}`}
            opcoes={recursos.consoles}
            rotulos={NOME_CONSOLE}
            valor={opcoes.console}
            desativado={travado || rodando}
            aoMudar={(c) => setOpcoes((o) => ({ ...o, console: c }))}
          />
        )}
      </div>

      {pendente && (
        <p className="alerta">
          {pendente} {t('jogo.useConfigurar')}
        </p>
      )}
      {sessao && <Sessao sessao={sessao} />}
      {sessao && sessao.fase !== 'rodando' && (
        <AjudaDepoisDoCrash
          key={sessao.iniciadoEm}
          sessao={sessao}
          inst={inst}
          acoes={acoesCrash}
          bloqueado={travado || preparando || rodando}
          jogarSemMods={recursos.semMods ? jogarSemMods : null}
        />
      )}
      {shaders.info && (
        <PainelShaders
          id={id}
          info={shaders.info}
          definir={shaders.definir}
          travado={travado || rodando}
        />
      )}
      {rodando && !perguntarForcar && <p className="observacao">{t('jogo.fecharDica')}</p>}
      {perguntarForcar && (
        <div className="confirmacao">
          <p>
            {t(naoFechou.semJanela ? 'jogo.semJanela' : 'jogo.naoFechou', {
              abertos: naoFechou.abertos.join(', ')
            })}{' '}
            {t('jogo.forcarExplica')}
          </p>
          <div className="botoes">
            <button
              type="button"
              disabled={!!ocupado}
              onClick={() =>
                agir('forcar', async () => {
                  setResultado(await window.launcher.forceCloseGame(id))
                  setNaoFechou(null)
                })
              }
            >
              {ocupado === 'forcar' ? t('jogo.forcando') : t('jogo.forcar')}
            </button>
            <button type="button" disabled={!!ocupado} onClick={() => setNaoFechou(null)}>
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}

      <div className="botoes ferramentas">
        {recursos.configurar && (
          <button
            type="button"
            disabled={travado || rodando}
            title={t('jogo.configurarDica')}
            onClick={() =>
              agir('configurar', async () => {
                setRecursos(await window.launcher.configureProject(id))
              })
            }
          >
            {ocupado === 'configurar' ? t('jogo.terminalAberto') : t('jogo.configurar')}
          </button>
        )}
        {recursos.ajusteNvidia && (
          <button
            type="button"
            disabled={travado || rodando}
            title={t('jogo.nvidiaDica')}
            onClick={() =>
              agir('nvidia', async () => {
                setResultado(await window.launcher.nvidiaShaderHeap(id))
              })
            }
          >
            {ocupado === 'nvidia'
              ? t('jogo.aguardandoAdmin')
              : t('jogo.ajusteNvidia', { mb: recursos.ajusteNvidia.mb })}
          </button>
        )}
        <button
          type="button"
          disabled={!!ocupado || !!inst.pastaAusente}
          onClick={() => agir('logs', () => window.launcher.openLogsFolder(id))}
        >
          {t('jogo.abrirLogs')}
        </button>
        <button
          type="button"
          disabled={!!ocupado}
          title={t('jogo.atalhoDica')}
          onClick={() =>
            agir('atalho', async () => {
              setResultado(await window.launcher.createDesktopShortcut(id))
            })
          }
        >
          {t('jogo.atalho')}
        </button>
        {recursos.zipLogs && (
          <button
            type="button"
            disabled={!!ocupado || !!inst.pastaAusente}
            onClick={() =>
              agir('zip', async () => {
                setResultado(await window.launcher.zipLogs(id))
              })
            }
          >
            {ocupado === 'zip' ? t('jogo.gerandoZip') : t('jogo.zipLogs')}
          </button>
        )}
      </div>

      {resultado && (
        <p className={resultado.ok ? 'ok' : 'erro'}>
          {resultado.mensagem}
          {resultado.caminho && (
            <>
              {' '}
              <code>{resultado.caminho}</code>
            </>
          )}
        </p>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
