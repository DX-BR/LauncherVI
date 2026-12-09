import { useCallback, useEffect, useState } from 'react'
import type { EstadoDownload } from '@shared/downloads'
import type { InfoAsset, ResumoProjeto, ResumoVariante } from '@shared/releases'
import { AcoesDownload } from './Download'
import { mensagemErro } from './erros'
import { tamanho } from './formato'
import { useDownload } from './useDownload'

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

function Variante({
  projetoId,
  v,
  mostrarNome,
  recomendada,
  download
}: {
  projetoId: string
  v: ResumoVariante
  mostrarNome: boolean
  recomendada: boolean
  download: EstadoDownload | null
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
          {v.asset && (
            <AcoesDownload projetoId={projetoId} varianteId={v.varianteId} download={download} />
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
  recomendada
}: {
  projetoId: string
  /** Variante recomendada para o hardware; só é destacada quando há mais de uma. */
  recomendada: string | null
}): React.JSX.Element {
  const [resumo, setResumo] = useState<ResumoProjeto | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const download = useDownload(projetoId)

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

      {resumo?.variantes.map((v) => (
        <Variante
          key={v.varianteId}
          projetoId={projetoId}
          download={download}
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
