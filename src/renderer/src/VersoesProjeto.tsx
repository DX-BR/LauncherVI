import { useCallback, useEffect, useState } from 'react'
import type { Adaptador } from '@shared/catalog'
import { downloadAtivo, type EstadoDownload } from '@shared/downloads'
import { COMPONENTES_VODKA, type InfoInstalacao } from '@shared/instalacoes'
import type { InfoAsset, ResumoProjeto, ResumoVariante } from '@shared/releases'
import { ProgressoDownload } from './Download'
import { mensagemErro } from './erros'
import { tamanho } from './formato'
import { PainelInstalacao } from './PainelInstalacao'
import { useDownload } from './useDownload'
import { useInstalacao } from './useInstalacao'

const fmtData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

function LinhaAsset({ rotulo, asset }: { rotulo: string; asset: InfoAsset }): React.JSX.Element {
  return (
    <div className="asset">
      <span className="rotulo">{rotulo}</span>
      <span className="nome-asset">{asset.nome}</span>
      <span>{tamanho(asset.tamanho)}</span>
      {asset.sha256 ? (
        <code
          title={`SHA-256 (${asset.fonteHash === 'api' ? 'API do GitHub' : 'arquivo de hashes'}): ${asset.sha256}`}
        >
          {asset.sha256.slice(0, 12)}…
        </code>
      ) : (
        <span className="alerta">sem hash</span>
      )}
    </div>
  )
}

/** Botão de instalar a variante (no VODKA, com a escolha dos runtimes extras). */
function BotaoInstalar({
  projetoId,
  varianteId,
  adaptador,
  bloqueado
}: {
  projetoId: string
  varianteId: string
  adaptador: Adaptador
  bloqueado: boolean
}): React.JSX.Element {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [extras, setExtras] = useState<string[]>([])
  return (
    <div className="download">
      {adaptador === 'vodka' && (
        <fieldset className="componentes">
          <legend>Runtimes (D3D12 e SDL3 sempre vão)</legend>
          {COMPONENTES_VODKA.map((c) => (
            <label key={c}>
              <input
                type="checkbox"
                checked={extras.includes(c)}
                onChange={(e) =>
                  setExtras((x) => (e.target.checked ? [...x, c] : x.filter((y) => y !== c)))
                }
              />
              {c}
            </label>
          ))}
        </fieldset>
      )}
      <div className="botoes">
        <button
          type="button"
          disabled={ocupado || bloqueado}
          title={bloqueado ? 'Já há uma operação deste projeto em andamento.' : undefined}
          onClick={() => {
            setErro(null)
            setOcupado(true)
            window.launcher
              .installProject(projetoId, varianteId, extras.length ? { componentes: extras } : {})
              .catch((e: unknown) => setErro(mensagemErro(e)))
              .finally(() => setOcupado(false))
          }}
        >
          Instalar
        </button>
      </div>
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}

function Variante({
  projetoId,
  v,
  mostrarNome,
  recomendada,
  download,
  instalacao,
  adaptador
}: {
  projetoId: string
  v: ResumoVariante
  mostrarNome: boolean
  recomendada: boolean
  download: EstadoDownload | null
  instalacao: InfoInstalacao | null
  adaptador: Adaptador
}): React.JSX.Element {
  return (
    <div className={`variante${recomendada ? ' recomendada' : ''}`}>
      {(mostrarNome || recomendada) && (
        <h3>
          {mostrarNome && v.nome}
          {recomendada && <span className="selo-ok">recomendada para o seu PC</span>}
        </h3>
      )}
      {!v.versao ? (
        <p className="sem-versao">
          {v.soEmTeste
            ? 'Só existe em versão de teste. Ative "versões de teste" para ver.'
            : 'Nenhuma versão publicada para esta variante.'}
        </p>
      ) : (
        <>
          <div className="versao">
            <a href={v.versao.url} target="_blank" rel="noreferrer">
              {v.versao.tag}
            </a>
            {v.versao.preRelease && <span className="selo-teste">teste</span>}
            <span className="data">{fmtData.format(new Date(v.versao.publicadoEm))}</span>
          </div>
          {v.asset && <LinhaAsset rotulo="Completo" asset={v.asset} />}
          {v.assetAtualizacao && <LinhaAsset rotulo="Atualização" asset={v.assetAtualizacao} />}
          {v.asset && !instalacao && (
            <BotaoInstalar
              projetoId={projetoId}
              varianteId={v.varianteId}
              adaptador={adaptador}
              bloqueado={!!download && downloadAtivo(download.fase)}
            />
          )}
          {instalacao?.varianteId === v.varianteId && (
            <p className="observacao">Esta é a variante instalada.</p>
          )}
          {v.versao.notas.trim() && (
            <details>
              <summary>Notas da versão</summary>
              <pre className="notas">{v.versao.notas}</pre>
            </details>
          )}
        </>
      )}
    </div>
  )
}

export function VersoesProjeto({
  projetoId,
  adaptador,
  recomendada
}: {
  projetoId: string
  adaptador: Adaptador
  /** Variante recomendada para o hardware; só é destacada quando há mais de uma. */
  recomendada: string | null
}): React.JSX.Element {
  const [resumo, setResumo] = useState<ResumoProjeto | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const download = useDownload(projetoId)
  const { instalacao, recarregar } = useInstalacao(projetoId)
  const [mensagens, setMensagens] = useState<string[]>([])

  const aplicar = useCallback((p: Promise<ResumoProjeto>, ativo: () => boolean = () => true) => {
    p.then((r) => {
      if (!ativo()) return
      setResumo(r)
      setErro(null)
    })
      .catch((e: unknown) => ativo() && setErro(mensagemErro(e)))
      .finally(() => ativo() && setCarregando(false))
  }, [])

  // Ações do usuário: marca "carregando" e aplica o resultado.
  const executar = (acao: () => Promise<ResumoProjeto>): void => {
    setCarregando(true)
    aplicar(acao())
  }

  // Carga inicial (o estado já começa como "carregando").
  useEffect(() => {
    let vivo = true
    aplicar(window.launcher.getReleases(projetoId), () => vivo)
    return () => {
      vivo = false
    }
  }, [aplicar, projetoId])

  return (
    <section className="versoes" aria-busy={carregando}>
      <div className="barra-versoes">
        <label>
          <input
            type="checkbox"
            checked={resumo?.incluirPreRelease ?? false}
            disabled={carregando || !resumo}
            onChange={(e) => {
              const ativo = e.target.checked
              executar(() => window.launcher.setPreRelease(projetoId, ativo))
            }}
          />
          Versões de teste
        </label>
        <button
          type="button"
          disabled={carregando}
          onClick={() => executar(() => window.launcher.getReleases(projetoId, { forcar: true }))}
        >
          {carregando ? 'Consultando…' : 'Verificar agora'}
        </button>
      </div>

      {erro && <p className="erro">{erro}</p>}
      {resumo?.aviso && <p className="alerta">{resumo.aviso}</p>}

      {instalacao && (
        <PainelInstalacao
          instalacao={instalacao}
          resumo={resumo}
          download={download}
          aoMudar={(m) => {
            setMensagens(m ?? [])
            recarregar()
          }}
        />
      )}
      {download && <ProgressoDownload key={download.tag + download.operacao} download={download} />}
      {mensagens.map((m) => (
        <p key={m} className="ok">
          {m}
        </p>
      ))}

      {resumo?.variantes.map((v) => (
        <Variante
          key={v.varianteId}
          projetoId={projetoId}
          download={download}
          instalacao={instalacao}
          adaptador={adaptador}
          v={v}
          mostrarNome={resumo.variantes.length > 1}
          recomendada={resumo.variantes.length > 1 && v.varianteId === recomendada}
        />
      ))}

      {resumo && (
        <p className="atualizado">
          Consultado em {fmtData.format(new Date(resumo.buscadoEm))}
          {resumo.origem !== 'rede' && ' (dados salvos)'}
        </p>
      )}
    </section>
  )
}
