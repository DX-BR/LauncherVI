import { useCallback, useEffect, useState } from 'react'
import type { Projeto } from '@shared/catalog'
import { downloadAtivo, type EstadoDownload } from '@shared/downloads'
import { COMPONENTES_VODKA, COPIA_DE, type InfoInstalacao } from '@shared/instalacoes'
import type { InfoAsset, ListaVersoes, ResumoProjeto } from '@shared/releases'
import { useDados, type EstadoResumo } from './dados'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'
import { Notas } from './Notas'

function LinhaAsset({ rotulo, asset }: { rotulo: string; asset: InfoAsset }): React.JSX.Element {
  const { t, fmt } = useI18n()
  return (
    <div className="asset">
      <span className="rotulo">{rotulo}</span>
      <span className="nome-asset" title={asset.nome}>
        {asset.nome}
      </span>
      <span>{fmt.tamanho(asset.tamanho)}</span>
      {asset.sha256 ? (
        <code
          title={t(
            asset.fonteHash === 'api'
              ? 'versao.hashApi'
              : asset.fonteHash === 'catalogo'
                ? 'versao.hashCatalogo'
                : 'versao.hashArquivo',
            { hash: asset.sha256 }
          )}
        >
          {asset.sha256.slice(0, 12)}…
        </code>
      ) : (
        <span className="alerta">{t('versao.semHash')}</span>
      )}
    </div>
  )
}

/** Variantes, versões (estáveis e de teste), pacotes, notas e instalar/trocar de versão. */
export function SecaoVersoes({
  projeto: p,
  recomendada,
  instalacao: inst,
  download,
  rodando,
  resumo: er
}: {
  projeto: Projeto
  recomendada: string | null
  instalacao: InfoInstalacao | null
  download: EstadoDownload | null
  rodando: boolean
  resumo: EstadoResumo | null
}): React.JSX.Element {
  const { t, fmt } = useI18n()
  const { consultarResumo, instalacoes, projetos } = useDados()
  const [lista, setLista] = useState<ListaVersoes | null>(null)
  const [erroLista, setErroLista] = useState<string | null>(null)
  const [carregandoLista, setCarregandoLista] = useState(true)
  const [variante, setVariante] = useState<string>(
    inst?.varianteId ?? recomendada ?? p.variantes[0]!.id
  )
  const [tag, setTag] = useState<string | null>(null)
  const [detalhes, setDetalhes] = useState<Record<string, ResumoProjeto | { erro: string }>>({})
  const [extras, setExtras] = useState<string[]>([])
  // Neo: copiar saves e configurações do LarpCity instalado (marcado por padrão).
  const origemCopia = COPIA_DE[p.adaptador]
  const instOrigem = origemCopia ? instalacoes?.find((i) => i.projetoId === origemCopia) : undefined
  const podeCopiar = !inst && !!instOrigem && !instOrigem.pastaAusente
  const nomeOrigem = projetos?.find((x) => x.id === origemCopia)?.nome ?? origemCopia ?? ''
  const [copiar, setCopiar] = useState(true)
  const [confirmando, setConfirmando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const aplicarLista = useCallback(
    (pedido: Promise<ListaVersoes>, vivo: () => boolean = () => true) => {
      pedido
        .then((l) => {
          if (!vivo()) return
          setLista(l)
          setErroLista(null)
        })
        .catch((e: unknown) => vivo() && setErroLista(mensagemErro(e)))
        .finally(() => vivo() && setCarregandoLista(false))
    },
    []
  )
  // O estado já começa como "carregando".
  useEffect(() => {
    let vivo = true
    aplicarLista(window.launcher.listVersions(p.id), () => vivo)
    return () => {
      vivo = false
    }
  }, [p.id, aplicarLista])

  const incluirTeste = er?.resumo?.incluirPreRelease ?? false
  const versoes =
    lista?.versoes.filter(
      (v) =>
        v.variantes.includes(variante) &&
        (incluirTeste || !v.preRelease || (v.tag === inst?.tag && variante === inst.varianteId))
    ) ?? []
  // Versão escolhida: a do usuário, se ainda está na lista; senão a mais nova.
  const tagAtual = tag && versoes.some((v) => v.tag === tag) ? tag : (versoes[0]?.tag ?? null)
  const escolhida = versoes.find((v) => v.tag === tagAtual) ?? null
  const det = tagAtual ? detalhes[tagAtual] : undefined
  const resumoTag = det && !('erro' in det) ? det : null
  const dadosVariante = resumoTag?.variantes.find((v) => v.varianteId === variante) ?? null

  useEffect(() => {
    if (!tagAtual || detalhes[tagAtual]) return
    let vivo = true
    window.launcher
      .getRelease(p.id, tagAtual)
      .then((r) => vivo && setDetalhes((d) => ({ ...d, [tagAtual]: r })))
      .catch(
        (e: unknown) =>
          vivo && setDetalhes((d) => ({ ...d, [tagAtual]: { erro: mensagemErro(e) } }))
      )
    return () => {
      vivo = false
    }
  }, [p.id, tagAtual, detalhes])

  const ativo = !!download && downloadAtivo(download.fase)
  const ehInstalada = !!inst && inst.varianteId === variante && inst.tag === tagAtual
  const dataInstalada =
    inst?.publicadoEm ?? lista?.versoes.find((v) => v.tag === inst?.tag)?.publicadoEm ?? null
  const tipoTroca: 'variante' | 'voltar' | 'avancar' | null =
    !inst || ehInstalada || !escolhida
      ? null
      : inst.varianteId !== variante
        ? 'variante'
        : !dataInstalada || escolhida.publicadoEm < dataInstalada
          ? 'voltar'
          : 'avancar'

  const agir = (acao: () => Promise<unknown>): void => {
    setErro(null)
    setOcupado(true)
    acao()
      .then(() => setConfirmando(false))
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  const nomeVariante = (id: string): string => p.variantes.find((v) => v.id === id)?.nome ?? id
  const carregando = carregandoLista || !er || er.carregando
  const aviso = er?.resumo?.aviso ?? lista?.aviso

  return (
    <section className="cartao secao versoes" aria-busy={carregando}>
      <div className="titulo-secao">
        <h2>{t('versoes.titulo')}</h2>
        <div className="barra-versoes">
          <label>
            <input
              type="checkbox"
              checked={incluirTeste}
              disabled={carregando || !er?.resumo}
              onChange={(e) => {
                const ativo = e.target.checked
                consultarResumo(p.id, () => window.launcher.setPreRelease(p.id, ativo))
              }}
            />
            {t('versoes.deTeste')}
          </label>
          <button
            type="button"
            disabled={carregando}
            onClick={() => {
              consultarResumo(p.id, () => window.launcher.getReleases(p.id, { forcar: true }))
              setCarregandoLista(true)
              setDetalhes({})
              aplicarLista(window.launcher.listVersions(p.id, { forcar: true }))
            }}
          >
            {carregando ? t('versoes.consultando') : t('versoes.verificar')}
          </button>
        </div>
      </div>

      {erroLista && <p className="erro">{erroLista}</p>}
      {er?.erro && er.erro !== erroLista && <p className="erro">{er.erro}</p>}
      {aviso && <p className="alerta">{aviso}</p>}

      {p.variantes.length > 1 && (
        <div className="escolha-variante" role="radiogroup" aria-label={t('versoes.variante')}>
          {p.variantes.map((v) => (
            <label key={v.id} className={variante === v.id ? 'marcado' : undefined}>
              <input
                type="radio"
                name={`variante-${p.id}`}
                checked={variante === v.id}
                onChange={() => {
                  setVariante(v.id)
                  setTag(null)
                  setConfirmando(false)
                }}
              />
              <span>{v.nome}</span>
              {v.id === recomendada && <span className="selo-ok">{t('versoes.recomendada')}</span>}
              {v.id === inst?.varianteId && (
                <span className="selo-instalada">{t('versoes.instalada')}</span>
              )}
            </label>
          ))}
        </div>
      )}
      {p.variantes.find((v) => v.id === variante)?.descricao && (
        <p className="observacao">{p.variantes.find((v) => v.id === variante)!.descricao}</p>
      )}

      {lista && versoes.length === 0 && (
        <p className="sem-versao">
          {!incluirTeste && lista.versoes.some((v) => v.variantes.includes(variante))
            ? t('versoes.soEmTeste')
            : t('versoes.nenhuma')}
        </p>
      )}

      {versoes.length > 0 && (
        <label className="seletor-versao">
          <span>{t('versoes.versao')}</span>
          <select
            value={tagAtual ?? ''}
            onChange={(e) => {
              setTag(e.target.value)
              setConfirmando(false)
            }}
          >
            {versoes.map((v, i) => (
              <option key={v.tag} value={v.tag}>
                {v.tag} · {fmt.data(v.publicadoEm)}
                {v.preRelease ? ` · ${t('versao.teste')}` : ''}
                {i === 0 ? ` · ${t('versoes.maisNova')}` : ''}
                {inst?.tag === v.tag && inst.varianteId === variante
                  ? ` · ${t('versoes.instalada')}`
                  : ''}
              </option>
            ))}
          </select>
        </label>
      )}

      {escolhida && (
        <div className="detalhe-versao">
          <div className="versao">
            <a href={escolhida.url} target="_blank" rel="noreferrer">
              {escolhida.nome !== escolhida.tag
                ? `${escolhida.tag} — ${escolhida.nome}`
                : escolhida.tag}
            </a>
            {escolhida.preRelease && <span className="selo-teste">{t('versao.teste')}</span>}
            <span className="data">{fmt.dataHora(escolhida.publicadoEm)}</span>
          </div>

          {det && 'erro' in det && <p className="erro">{det.erro}</p>}
          {!det && <p className="suave">{t('versoes.carregandoDetalhes')}</p>}
          {dadosVariante?.asset && (
            <LinhaAsset rotulo={t('versao.completo')} asset={dadosVariante.asset} />
          )}
          {dadosVariante?.assetAtualizacao && (
            <LinhaAsset rotulo={t('versao.atualizacao')} asset={dadosVariante.assetAtualizacao} />
          )}

          {!inst && (p.adaptador === 'vodka' || p.adaptador === 'vodka-continued') && (
            <fieldset className="componentes">
              <legend>{t('versoes.runtimes')}</legend>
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

          {podeCopiar && (
            <label className="copiar-de">
              <input
                type="checkbox"
                checked={copiar}
                onChange={(e) => setCopiar(e.target.checked)}
              />
              {t('versoes.copiarDe', { projeto: nomeOrigem })}
            </label>
          )}

          {ehInstalada ? (
            <p className="ok">{t('versoes.estaInstalada')}</p>
          ) : !confirmando ? (
            <div className="botoes">
              <button
                type="button"
                className="primario"
                disabled={ocupado || ativo || rodando || !dadosVariante?.asset}
                title={ativo ? t('versoes.operacaoEmAndamento') : undefined}
                onClick={() => {
                  if (!inst) {
                    agir(() =>
                      window.launcher.installProject(p.id, variante, {
                        tag: escolhida.tag,
                        ...(extras.length && { componentes: extras }),
                        ...(podeCopiar && copiar && origemCopia && { copiarDe: origemCopia })
                      })
                    )
                  } else setConfirmando(true)
                }}
              >
                {inst
                  ? t('versoes.trocarPara', { tag: escolhida.tag })
                  : t('versoes.instalarVersao', { tag: escolhida.tag })}
              </button>
            </div>
          ) : (
            <div className="confirmacao">
              <p>
                {tipoTroca === 'variante'
                  ? t('versoes.confirmaVariante', {
                      de: nomeVariante(inst!.varianteId),
                      para: nomeVariante(variante),
                      tag: escolhida.tag
                    })
                  : tipoTroca === 'voltar'
                    ? t('versoes.confirmaVoltar', { de: inst!.tag, para: escolhida.tag })
                    : t('versoes.confirmaAvancar', { de: inst!.tag, para: escolhida.tag })}
              </p>
              <p className="observacao">{t('versoes.confirmaBackup')}</p>
              <div className="botoes">
                <button
                  type="button"
                  className="primario"
                  disabled={ocupado || ativo || rodando}
                  onClick={() =>
                    agir(() => window.launcher.changeVersion(p.id, variante, escolhida.tag))
                  }
                >
                  {t('versoes.trocarPara', { tag: escolhida.tag })}
                </button>
                <button type="button" disabled={ocupado} onClick={() => setConfirmando(false)}>
                  {t('acao.voltar')}
                </button>
              </div>
            </div>
          )}
          {erro && <p className="erro">{erro}</p>}

          {dadosVariante?.versao?.notas.trim() && (
            <details open>
              <summary>{t('versao.notas')}</summary>
              <Notas texto={dadosVariante.versao.notas} />
            </details>
          )}
        </div>
      )}

      {lista && (
        <p className="atualizado">
          {t('versoes.consultadoEm', { data: fmt.dataHora(lista.buscadoEm) })}
          {lista.espelho && ` ${t('versoes.doEspelho', { servidor: lista.espelho })}`}
          {lista.origem !== 'rede' && ` ${t('versoes.dadosSalvos')}`}
        </p>
      )}
    </section>
  )
}
