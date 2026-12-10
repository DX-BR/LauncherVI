import { useEffect, useState } from 'react'
import type { Projeto } from '@shared/catalog'
import { avaliarCompatibilidade } from '@shared/compat'
import { downloadAtivo } from '@shared/downloads'
import { COPIA_DE } from '@shared/instalacoes'
import type { OpcoesJogar, RecursosJogo } from '@shared/jogo'
import { atualizacaoDisponivel, varianteParaInstalar } from './comum'
import { useDados, useProjeto } from './dados'
import { MiniProgresso } from './Download'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'
import { Capa } from './visual/Capa'
import { Estrelas } from './visual/Estrelas'
import { IconePlay } from './visual/Icones'
import { estiloTema } from './visual/temas'

/** Cartão da tela inicial: versões, compatibilidade e a ação principal (Instalar/Atualizar/Jogar). */
export function CartaoProjeto({
  projeto: p,
  abrir,
  destaque = false,
  lista = false
}: {
  projeto: Projeto
  abrir: () => void
  /** Cartão grande do topo da tela inicial. */
  destaque?: boolean
  /** Visual de lista: capa ao lado, um cartão embaixo do outro. */
  lista?: boolean
}): React.JSX.Element {
  const { t, compat: textosCompat } = useI18n()
  const { hw, pastaJogo, instalacoes } = useDados()
  const { instalacao: inst, download, sessao, resumo: er } = useProjeto(p.id)
  const resumo = er?.resumo ?? null
  const compat = hw ? avaliarCompatibilidade(p, hw, textosCompat) : null
  const [jogo, setJogo] = useState<{ recursos: RecursosJogo; padrao: OpcoesJogar } | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    if (!inst || inst.pastaAusente) return
    let vivo = true
    window.launcher
      .getPlayInfo(p.id)
      .then((r) => vivo && setJogo(r))
      .catch(() => vivo && setJogo(null))
    return () => {
      vivo = false
    }
  }, [p.id, inst])

  const agir = (acao: () => Promise<unknown>): void => {
    setErro(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  const ativo = !!download && downloadAtivo(download.fase)
  const rodando = sessao?.fase === 'rodando'
  const nova = inst ? atualizacaoDisponivel(inst, resumo) : null
  const paraInstalar = inst
    ? null
    : varianteParaInstalar(p, resumo, compat?.varianteRecomendada ?? null)
  const variantesInstalaveis = resumo?.variantes.filter((v) => v.versao) ?? []
  const maisNova = inst
    ? resumo?.variantes.find((v) => v.varianteId === inst.varianteId)?.versao
    : (paraInstalar ?? variantesInstalaveis[0])?.versao
  const nomeVariante = (id: string): string => p.variantes.find((v) => v.id === id)?.nome ?? id
  // Dá para copiar saves de outro projeto instalado: a página do projeto oferece a cópia.
  const origemCopia = COPIA_DE[p.adaptador]
  const podeCopiar =
    !inst && !!origemCopia && !!instalacoes?.some((i) => i.projetoId === origemCopia)

  // Jogar direto daqui só quando não falta nada; senão, a página do projeto explica o que fazer.
  const semPastaJogo = !pastaJogo?.valida
  const pendencia =
    !inst || !jogo
      ? null
      : inst.pastaAusente
        ? t('cartao.pastaSumiu')
        : jogo.recursos.configurar?.pendente
          ? t('cartao.precisaConfigurar')
          : jogo.recursos.precisaPastaJogo && semPastaJogo
            ? t('cartao.precisaPastaJogo')
            : null

  let principal: React.JSX.Element
  if (ativo) {
    principal = (
      <button type="button" className="primario" disabled>
        {t('cartao.emAndamento')}
      </button>
    )
  } else if (inst) {
    principal = pendencia ? (
      <button type="button" className="primario" onClick={abrir}>
        {t('cartao.resolver')}
      </button>
    ) : (
      <button
        type="button"
        className="primario jogar"
        disabled={ocupado || rodando || !jogo}
        onClick={() => agir(() => window.launcher.play(p.id, jogo!.padrao))}
      >
        {!rodando && !ocupado && <IconePlay />}
        {rodando ? t('jogo.jogando') : ocupado ? t('jogo.iniciando') : t('jogo.jogar')}
      </button>
    )
  } else if (paraInstalar && compat?.nivel !== 'incompativel' && !podeCopiar) {
    principal = (
      <button
        type="button"
        className="primario"
        disabled={ocupado}
        onClick={() => agir(() => window.launcher.installProject(p.id, paraInstalar.varianteId))}
      >
        {t('acao.instalar')}
      </button>
    )
  } else {
    principal = (
      <button type="button" className="primario" onClick={abrir}>
        {podeCopiar && paraInstalar ? t('acao.instalar') : t('cartao.escolherVersao')}
      </button>
    )
  }

  return (
    <article
      className={`cartao-projeto${destaque ? ' destaque' : ''}${lista ? ' em-lista' : ''}${rodando ? ' em-jogo' : ''}`}
      style={estiloTema(p.id)}
    >
      <button type="button" className="capa-botao" onClick={abrir} aria-label={p.nome}>
        <Capa projetoId={p.id} nome={p.nome} grande={destaque} />
      </button>
      <div className="corpo-cartao">
        <header>
          {compat && <Estrelas compat={compat} comRotulo={destaque} />}
          {inst && <span className="selo-instalada">{t('cartao.instalada')}</span>}
          {p.experimental && (
            <span className="selo-experimental" title={t('cartao.experimentalDica')}>
              {t('cartao.experimental')}
            </span>
          )}
        </header>
        <p className="descricao">{p.descricao}</p>

        <dl className="ficha ficha-cartao">
          <dt>{t('cartao.instalada')}</dt>
          <dd>
            {inst ? (
              <>
                <strong>{inst.versaoNoDisco ?? inst.tag}</strong>
                {p.variantes.length > 1 && (
                  <span className="suave"> · {nomeVariante(inst.varianteId)}</span>
                )}
              </>
            ) : (
              <span className="suave">{t('cartao.naoInstalado')}</span>
            )}
          </dd>
          <dt>{t('cartao.maisNova')}</dt>
          <dd>
            {maisNova ? (
              <>
                {maisNova.tag}
                {maisNova.preRelease && <span className="selo-teste">{t('versao.teste')}</span>}
                {resumo?.espelho && (
                  <span
                    className="selo-teste"
                    title={resumo.aviso ?? t('versoes.doEspelho', { servidor: resumo.espelho })}
                  >
                    {t('cartao.espelho')}
                  </span>
                )}
              </>
            ) : !er || er.carregando ? (
              <span className="suave">{t('versoes.consultando')}</span>
            ) : er?.erro ? (
              <span className="erro" title={er.erro}>
                {t('cartao.semConsulta')}
              </span>
            ) : (
              <span className="suave">—</span>
            )}
          </dd>
        </dl>

        {download && downloadAtivo(download.fase) && <MiniProgresso download={download} />}
        {download?.fase === 'erro' && (
          <p className="erro" title={download.erro}>
            {t('download.falhouCurto')}
          </p>
        )}
        {rodando && (
          <p className="sessao rodando">
            <span className="ponto" aria-hidden="true" />
            {t('jogo.rodando')}
          </p>
        )}
        {pendencia && !ativo && <p className="alerta">{pendencia}</p>}

        <div className="acoes-cartao">
          {principal}
          {inst && nova && !ativo && (
            <button
              type="button"
              disabled={ocupado || rodando}
              onClick={() => agir(() => window.launcher.updateProject(p.id))}
            >
              {t('acao.atualizarPara', { tag: nova.tag })}
            </button>
          )}
          <button type="button" className="discreto" onClick={abrir}>
            {t('cartao.detalhes')}
          </button>
        </div>
        {erro && <p className="erro">{erro}</p>}
      </div>
    </article>
  )
}
