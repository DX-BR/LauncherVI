import { useEffect, useState } from 'react'
import type { InfoInstalacao } from '@shared/instalacoes'
import type {
  ConsoleJogo,
  ModoJogo,
  OpcoesJogar,
  RecursosJogo,
  ResultadoAcao,
  SessaoJogo
} from '@shared/jogo'
import { useProjeto } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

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
  bloqueado
}: {
  instalacao: InfoInstalacao
  /** Download ou instalação do projeto em andamento. */
  bloqueado: boolean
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
  }, [id, inst.tag, inst.pasta])

  const agir = (rotulo: string, acao: () => Promise<void>): void => {
    setErro(null)
    setResultado(null)
    setOcupado(rotulo)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(null))
  }

  if (!recursos) return <div className="jogo">{erro && <p className="erro">{erro}</p>}</div>

  const rodando = sessao?.fase === 'rodando'
  const travado = !!ocupado || bloqueado || !!inst.pastaAusente
  const pendente = recursos.configurar?.pendente ?? null
  const modo = opcoes.modo ?? 'launcher'
  // No VODKA o console só vale no modo direto (o launcher dele tem a própria escolha).
  const mostrarConsole =
    recursos.consoles.length > 0 && (!recursos.modos.length || modo === 'direto')

  return (
    <div className="jogo">
      <div className="linha-jogo">
        <button
          type="button"
          className="jogar"
          disabled={travado || rodando || !!pendente}
          onClick={() =>
            agir('jogar', async () => {
              await window.launcher.play(id, opcoes)
            })
          }
        >
          {rodando
            ? t('jogo.jogando')
            : ocupado === 'jogar'
              ? t('jogo.iniciando')
              : t('jogo.jogar')}
        </button>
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
