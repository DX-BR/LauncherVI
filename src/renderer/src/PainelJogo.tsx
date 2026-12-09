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
import { mensagemErro } from './erros'

const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeStyle: 'short' })

const NOME_CONSOLE: Record<ConsoleJogo, string> = {
  'series-s': 'Series S',
  'series-x': 'Series X'
}
const NOME_MODO: Record<ModoJogo, string> = {
  launcher: 'Launcher do projeto',
  direto: 'Direto (sem o launcher)'
}

/** Última sessão de jogo do projeto, atualizada pelos avisos do main. */
function useSessao(projetoId: string): SessaoJogo | null {
  const [sessao, setSessao] = useState<SessaoJogo | null>(null)
  useEffect(() => {
    let vivo = true
    void window.launcher.listPlaySessions().then((lista) => {
      const s = lista.find((x) => x.projetoId === projetoId)
      if (vivo && s) setSessao((atual) => atual ?? s)
    })
    const parar = window.launcher.onPlayUpdate((s) => {
      if (s.projetoId === projetoId) setSessao(s)
    })
    return () => {
      vivo = false
      parar()
    }
  }, [projetoId])
  return sessao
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
  if (s.fase === 'rodando')
    return (
      <p className="sessao rodando">
        <span className="ponto" aria-hidden="true" />
        Rodando desde {fmtHora.format(new Date(s.iniciadoEm))} ({s.descricao})
      </p>
    )
  if (s.fase === 'falhou') return <p className="erro">{s.erro}</p>
  const ok = s.codigo === 0
  return (
    <div className={`sessao ${ok ? 'fim-ok' : 'fim-erro'}`}>
      <p>
        {s.descricao} encerrado às {fmtHora.format(new Date(s.encerradoEm ?? s.iniciadoEm))}
        {s.codigo === null || s.codigo === undefined
          ? ' (sem código de saída)'
          : ok
            ? ' normalmente.'
            : ` com o código ${s.codigo} (${s.codigoHex}).`}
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
          Saída completa: <code>{s.log}</code>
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
  const id = inst.projetoId
  const sessao = useSessao(id)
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
          {rodando ? 'Jogando…' : ocupado === 'jogar' ? 'Iniciando…' : 'Jogar'}
        </button>
        {recursos.modos.length > 0 && (
          <Escolha
            nome={`modo-${id}`}
            opcoes={recursos.modos}
            rotulos={NOME_MODO}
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

      {pendente && <p className="alerta">{pendente} Use “Configurar” antes de jogar.</p>}
      {sessao && <Sessao sessao={sessao} />}

      <div className="botoes ferramentas">
        {recursos.configurar && (
          <button
            type="button"
            disabled={travado || rodando}
            title="Abre o configure.cmd do projeto num terminal, já com a pasta do jogo"
            onClick={() =>
              agir('configurar', async () => {
                setRecursos(await window.launcher.configureProject(id))
              })
            }
          >
            {ocupado === 'configurar' ? 'Terminal aberto…' : 'Configurar'}
          </button>
        )}
        {recursos.ajusteNvidia && (
          <button
            type="button"
            disabled={travado || rodando}
            title="Roda nv-profile como administrador (o Windows pede permissão)"
            onClick={() =>
              agir('nvidia', async () => {
                setResultado(await window.launcher.nvidiaShaderHeap(id))
              })
            }
          >
            {ocupado === 'nvidia'
              ? 'Aguardando o administrador…'
              : `Ajuste NVIDIA (shader heap ${recursos.ajusteNvidia.mb} MB)`}
          </button>
        )}
        <button
          type="button"
          disabled={!!ocupado || !!inst.pastaAusente}
          onClick={() => agir('logs', () => window.launcher.openLogsFolder(id))}
        >
          Abrir pasta de logs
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
            {ocupado === 'zip' ? 'Gerando zip…' : 'Gerar zip de logs'}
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
