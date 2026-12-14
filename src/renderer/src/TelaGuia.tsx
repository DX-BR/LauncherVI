// Primeira execução guiada (PLANO_RECURSOS etapa 11): acha a pasta do jogo nos discos e sugere o
// projeto para o PC, com Instalar num clique. Abre sozinha uma vez; depois, por Configurações.
import { useEffect, useRef, useState } from 'react'
import type { Projeto } from '@shared/catalog'
import { avaliarCompatibilidade, sugerirProjeto } from '@shared/compat'
import type { BuscaPastaJogo, ResultadoPastaJogo } from '@shared/hardware'
import { varianteParaInstalar } from './comum'
import { useDados, useProjeto } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'
import { PainelPc } from './PainelPc'

export function TelaGuia({
  concluir,
  abrirProjeto
}: {
  /** Fecha o guia e volta para a tela inicial (marcando como visto). */
  concluir: () => void
  /** Fecha o guia (marcando como visto) e abre a página do projeto. */
  abrirProjeto: (id: string) => void
}): React.JSX.Element {
  const { t } = useI18n()
  const { hw, projetos, pastaJogo } = useDados()
  const sugerido = hw && projetos ? sugerirProjeto(projetos, hw) : null
  return (
    <div className="tela">
      <header>
        <h1 className="titulo-tela">{t('guia.titulo')}</h1>
        <p className="subtitulo">{t('guia.subtitulo')}</p>
      </header>
      <div className="colunas">
        <div className="coluna">
          <PassoPastaJogo />
        </div>
        <div className="coluna">
          <PainelPc hw={hw} />
          {hw && projetos && <ProjetoSugerido projeto={sugerido} abrirProjeto={abrirProjeto} />}
        </div>
      </div>
      <div className="botoes guia-fim">
        {pastaJogo?.valida ? (
          <button type="button" className="primario" onClick={concluir}>
            {t('guia.concluir')}
          </button>
        ) : (
          <button type="button" onClick={concluir}>
            {t('guia.pular')}
          </button>
        )}
      </div>
      <p className="observacao">{t('guia.reabrir')}</p>
    </div>
  )
}

function PassoPastaJogo(): React.JSX.Element {
  const { t } = useI18n()
  const { pastaJogo, definirPastaJogo } = useDados()
  const [busca, setBusca] = useState<BuscaPastaJogo | null>(null)
  const [procurando, setProcurando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [recusada, setRecusada] = useState<ResultadoPastaJogo | null>(null)
  const jaValida = pastaJogo?.valida === true

  const procurar = (): void => {
    setProcurando(true)
    setErro(null)
    window.launcher
      .findGameFolders()
      .then(setBusca)
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setProcurando(false))
  }
  // Sem pasta salva, procura sozinho ao abrir o guia (uma vez).
  const iniciou = useRef(false)
  useEffect(() => {
    if (iniciou.current || pastaJogo === undefined || pastaJogo?.valida) return
    iniciou.current = true
    procurar()
  }, [pastaJogo])

  const usar = (acao: () => Promise<ResultadoPastaJogo | null>): void => {
    setOcupado(true)
    setErro(null)
    acao()
      .then((r) => {
        if (!r) return
        if (r.valida) {
          definirPastaJogo(r)
          setRecusada(null)
        } else setRecusada(r)
      })
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  return (
    <section className="cartao secao" aria-busy={procurando}>
      <h2>{t('guia.pastaTitulo')}</h2>
      <p className="observacao">{t('pastaJogo.explicacao')}</p>
      {jaValida && !busca?.pastas.some((r) => r.pasta === pastaJogo.pasta) && (
        <div className="pasta pasta-ok">
          <span className="caminho" title={pastaJogo.pasta}>
            ✓ {pastaJogo.pasta}
          </span>
        </div>
      )}
      {procurando && <p className="suave">{t('guia.procurando')}</p>}
      {busca && !procurando && (
        <>
          {busca.pastas.length === 0 ? (
            <p className="alerta">{t('guia.nadaAchado')}</p>
          ) : (
            <ul className="lista-guia">
              {busca.pastas.map((r) => {
                const atual = pastaJogo?.valida && pastaJogo.pasta === r.pasta
                return (
                  <li key={r.pasta} className={`pasta ${r.valida ? 'pasta-ok' : 'pasta-erro'}`}>
                    <span className="caminho" title={r.pasta}>
                      {r.valida ? '✓' : '✗'} {r.pasta}
                    </span>
                    {[...r.erros, ...r.avisos].map((m) => (
                      <p key={m} className={r.valida ? 'alerta' : 'erro'}>
                        {m}
                      </p>
                    ))}
                    {r.valida && (
                      <div className="botoes">
                        {atual ? (
                          <span className="selo-ok">{t('guia.emUso')}</span>
                        ) : (
                          <button
                            type="button"
                            disabled={ocupado}
                            onClick={() => usar(() => window.launcher.useGameFolder(r.pasta))}
                          >
                            {t('guia.usarEsta')}
                          </button>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          <p className="suave">
            {t(busca.tempoEsgotado ? 'guia.buscaParcial' : 'guia.buscaCompleta', {
              n: busca.pastasLidas
            })}
          </p>
        </>
      )}
      {recusada && (
        <div className="pasta pasta-erro">
          <span className="caminho" title={recusada.pasta}>
            ✗ {recusada.pasta}
          </span>
          {recusada.erros.map((m) => (
            <p key={m} className="erro">
              {m}
            </p>
          ))}
          {recusada.sugestao && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => usar(() => window.launcher.useGameFolder(recusada.sugestao!))}
            >
              {t('pastaJogo.usarSugerida')}
            </button>
          )}
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}
      <div className="botoes">
        <button
          type="button"
          disabled={ocupado}
          onClick={() =>
            usar(async () => {
              const r = await window.launcher.chooseGameFolder()
              return r.cancelado ? null : r.resultado
            })
          }
        >
          {t('guia.escolherOutra')}
        </button>
        {!procurando && (
          <button type="button" disabled={ocupado} onClick={procurar}>
            {busca ? t('guia.procurarDeNovo') : t('guia.procurar')}
          </button>
        )}
      </div>
    </section>
  )
}

function ProjetoSugerido({
  projeto: p,
  abrirProjeto
}: {
  projeto: Projeto | null
  abrirProjeto: (id: string) => void
}): React.JSX.Element {
  const { t, compat: textosCompat } = useI18n()
  const { hw } = useDados()
  const { instalacao, resumo: er } = useProjeto(p?.id ?? '')
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  if (!p || !hw) {
    return (
      <section className="cartao secao">
        <h2>{t('guia.sugeridoTitulo')}</h2>
        <p className="alerta">{t('guia.semSugestao')}</p>
      </section>
    )
  }
  const compat = avaliarCompatibilidade(p, hw, textosCompat)
  const paraInstalar = varianteParaInstalar(p, er?.resumo ?? null, compat.varianteRecomendada)
  const variante = p.variantes.find((v) => v.id === compat.varianteRecomendada)
  const instalar = (): void => {
    if (!paraInstalar) return
    setOcupado(true)
    setErro(null)
    window.launcher
      .installProject(p.id, paraInstalar.varianteId)
      .then(() => abrirProjeto(p.id))
      .catch((e: unknown) => {
        setErro(mensagemErro(e))
        setOcupado(false)
      })
  }

  return (
    <section className="cartao secao">
      <h2>{t('guia.sugeridoTitulo')}</h2>
      <p>
        <strong>{p.nome}</strong>
        {variante && p.variantes.length > 1 && <span className="suave"> · {variante.nome}</span>}
        {paraInstalar?.versao && <span className="suave"> · {paraInstalar.versao.tag}</span>}
      </p>
      <p className="observacao">{p.descricao}</p>
      {compat.motivos.map((m) => (
        <p key={m} className="alerta">
          {m}
        </p>
      ))}
      {erro && <p className="erro">{erro}</p>}
      {!instalacao && !paraInstalar && er?.erro && <p className="erro">{er.erro}</p>}
      {!instalacao && !paraInstalar && !er?.erro && (
        <p className="suave">{t('guia.buscandoVersao')}</p>
      )}
      <div className="botoes">
        {instalacao ? (
          <button type="button" className="primario" onClick={() => abrirProjeto(p.id)}>
            {t('guia.jaInstalado')}
          </button>
        ) : (
          <button
            type="button"
            className="primario"
            disabled={ocupado || !paraInstalar}
            onClick={instalar}
          >
            {t('acao.instalar')}
          </button>
        )}
        <button type="button" onClick={() => abrirProjeto(p.id)}>
          {t('guia.verProjeto')}
        </button>
      </div>
      <p className="observacao">{t('guia.outrosProjetos')}</p>
    </section>
  )
}
