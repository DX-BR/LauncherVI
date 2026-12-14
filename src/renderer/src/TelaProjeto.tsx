import { useState } from 'react'
import type { Projeto } from '@shared/catalog'
import { avaliarCompatibilidade } from '@shared/compat'
import { conferenciaOk, VERSAO_JOGO } from '@shared/conferenciaJogo'
import { downloadAtivo } from '@shared/downloads'
import type { PresetJogo } from '@shared/settingsJogo'
import { AbaConfigJogo, useConfigJogo } from './AbaConfigJogo'
import { BlocoCompat, etiquetasRequisitos, LinksProjeto } from './comum'
import { useDados, useProjeto } from './dados'
import { ProgressoDownload } from './Download'
import { useI18n } from './i18n'
import { PainelInstalacao } from './PainelInstalacao'
import { SecaoBackups } from './SecaoBackups'
import { SecaoCache } from './SecaoCache'
import { SecaoMods } from './SecaoMods'
import { SecaoSaves } from './SecaoSaves'
import { FaixaChecagem, LinhaPaginacao } from './SecaoChecagem'
import { SecaoVersoes } from './SecaoVersoes'
import { Capa } from './visual/Capa'
import { Estrelas } from './visual/Estrelas'
import { IconeVoltar } from './visual/Icones'
import { estiloTema, temaDe } from './visual/temas'

/**
 * Página do projeto: sobre, instalação e jogo, versões, backups e cache; e, nos projetos em que o
 * LauncherVI edita o settings.ini, a aba das configurações do jogo.
 */
export function TelaProjeto({
  projeto: p,
  voltar,
  irConfiguracoes,
  irChecagem
}: {
  projeto: Projeto
  voltar: () => void
  irConfiguracoes: () => void
  /** Abre Configurações já na "Checar o PC". */
  irChecagem: () => void
}): React.JSX.Element {
  const { t, compat: textosCompat } = useI18n()
  const { hw, pastaJogo, recarregarInstalacoes, conferencia } = useDados()
  const { instalacao: inst, download, sessao, resumo } = useProjeto(p.id)
  const [mensagens, setMensagens] = useState<string[]>([])
  const compat = hw ? avaliarCompatibilidade(p, hw, textosCompat) : null
  const ativo = !!download && downloadAtivo(download.fase)
  const rodando = sessao?.fase === 'rodando'
  const [aba, setAba] = useState<'projeto' | 'config'>('projeto')
  /** Conta as cópias de saves (o backup do destino aparece na lista de backups). */
  const [savesTrocados, setSavesTrocados] = useState(0)
  /** Conta as mudanças nos mods (o "Jogar sem mods" só aparece com mods na pasta). */
  const [versaoMods, setVersaoMods] = useState(0)
  /** Preset já escolhido ao abrir a aba (vindo do aviso de crash) e quantas vezes foi pedido. */
  const [presetPedido, setPresetPedido] = useState<{ preset: PresetJogo; n: number } | null>(null)
  const config = useConfigJogo(p.id, `${inst?.pasta}:${inst?.tag}:${sessao?.fase}`)
  const abaAtual = config.info ? aba : 'projeto'

  return (
    <div className="tela-projeto" style={estiloTema(p.id)}>
      <header className="heroi">
        <Capa projetoId={p.id} nome={p.nome} grande semTexto />
        <div className="heroi-conteudo">
          <button type="button" className="voltar" onClick={voltar}>
            <IconeVoltar />
            {t('nav.projetos')}
          </button>
          <div className="heroi-titulo">
            {temaDe(p.id).lema && <span className="capa-lema">{temaDe(p.id).lema}</span>}
            <h1>{p.nome}</h1>
            <div className="heroi-linha">
              {compat && <Estrelas compat={compat} comRotulo />}
              {p.experimental && (
                <span className="selo-experimental" title={t('cartao.experimentalDica')}>
                  {t('cartao.experimental')}
                </span>
              )}
              <a className="repo" href={p.links.repo} target="_blank" rel="noreferrer">
                {p.repo}
              </a>
            </div>
          </div>
        </div>
      </header>

      {config.info && (
        <div className="abas-projeto" role="tablist">
          {(['projeto', 'config'] as const).map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={abaAtual === a}
              className={abaAtual === a ? 'atual' : undefined}
              onClick={() => setAba(a)}
            >
              {t(a === 'projeto' ? 'configJogo.abaProjeto' : 'configJogo.abaConfig')}
            </button>
          ))}
        </div>
      )}

      {abaAtual === 'config' && config.info && (
        <AbaConfigJogo
          key={presetPedido?.n ?? 0}
          id={p.id}
          info={config.info}
          definir={config.definir}
          presetInicial={presetPedido?.preset ?? null}
        />
      )}

      {abaAtual === 'projeto' && (
        <>
          <section className="cartao secao sobre">
            <p>{p.descricao}</p>
            <ul className="etiquetas" aria-label={t('req.titulo')}>
              {etiquetasRequisitos(p, t).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
            {p.requisitos.observacao && <p className="observacao">{p.requisitos.observacao}</p>}
            {compat && (
              <BlocoCompat compat={compat}>
                {compat.faltaRam && <LinhaPaginacao abrir={irChecagem} />}
              </BlocoCompat>
            )}
            <LinksProjeto projeto={p} />
          </section>

          {pastaJogo !== undefined && !pastaJogo?.valida && (
            <p className="alerta faixa">
              {t('projeto.semPastaJogo')}{' '}
              <button type="button" className="discreto" onClick={irConfiguracoes}>
                {t('projeto.escolherPasta')}
              </button>
            </p>
          )}

          {conferencia && !conferenciaOk(conferencia) && (
            <p className="alerta faixa">
              {t('projeto.jogoDiferente', { versao: VERSAO_JOGO })}{' '}
              <button type="button" className="discreto" onClick={irConfiguracoes}>
                {t('projeto.verPastaJogo')}
              </button>
            </p>
          )}
          <FaixaChecagem abrir={irChecagem} />

          {download && (
            <section className="cartao secao">
              <ProgressoDownload key={download.tag + download.operacao} download={download} />
            </section>
          )}
          {mensagens.map((m) => (
            <p key={m} className="ok">
              {m}
            </p>
          ))}

          {inst && (
            <PainelInstalacao
              instalacao={inst}
              nomeVariante={
                p.variantes.length > 1
                  ? (p.variantes.find((v) => v.id === inst.varianteId)?.nome ?? inst.varianteId)
                  : null
              }
              resumo={resumo?.resumo ?? null}
              download={download}
              sessao={sessao}
              aoMudar={(m) => {
                setMensagens(m ?? [])
                recarregarInstalacoes()
              }}
              acoesCrash={{
                presetDesempenho: config.info?.existe
                  ? () => {
                      setPresetPedido((x) => ({ preset: 'desempenho', n: (x?.n ?? 0) + 1 }))
                      setAba('config')
                      window.scrollTo({ top: 0 })
                    }
                  : null,
                checarPc: irChecagem
              }}
              versaoMods={versaoMods}
            />
          )}

          <SecaoVersoes
            key={inst ? `${inst.varianteId}:${inst.tag}` : 'nao-instalado'}
            projeto={p}
            recomendada={compat?.varianteRecomendada ?? null}
            instalacao={inst}
            download={download}
            rodando={rodando}
            resumo={resumo}
          />

          <SecaoSaves
            projeto={p}
            instalacao={inst}
            bloqueado={ativo || rodando}
            versao={`${inst?.tag}:${download?.fase}:${sessao?.fase}`}
            onMudou={() => setSavesTrocados((n) => n + 1)}
          />

          <SecaoMods
            projeto={p}
            instalacao={inst}
            bloqueado={ativo}
            rodando={rodando}
            versao={`${inst?.tag}:${download?.fase}`}
            onMudou={() => setVersaoMods((n) => n + 1)}
          />

          <SecaoBackups
            projeto={p}
            instalacao={inst}
            bloqueado={ativo || rodando}
            versao={`${inst?.tag}:${download?.fase}:${mensagens.length}:${sessao?.fase}:${savesTrocados}`}
          />

          <SecaoCache
            projeto={p}
            instalacao={inst}
            bloqueio={rodando ? 'jogo' : ativo ? 'operacao' : null}
            versao={`${inst?.pasta}:${inst?.tag}:${download?.fase}:${sessao?.fase}`}
          />
        </>
      )}
    </div>
  )
}
