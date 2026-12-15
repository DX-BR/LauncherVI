import { useCallback, useEffect, useState } from 'react'
import type { Projeto } from '@shared/catalog'
import type { InfoInstalacao } from '@shared/instalacoes'
import type { FonteSaves, InfoSave, SavesProjeto } from '@shared/saves'
import type { SavePronto } from '@shared/savesProntos'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

/** Saves do projeto (missão, porcentagem e data) e cópia de outro projeto, .zip ou pasta. */
export function SecaoSaves({
  projeto: p,
  instalacao: inst,
  bloqueado,
  versao,
  onMudou
}: {
  projeto: Projeto
  instalacao: InfoInstalacao | null
  bloqueado: boolean
  /** Muda quando uma operação termina (atualizar e trocar de versão mexem nos saves). */
  versao: unknown
  /** Os saves foram trocados (o destino ganhou um backup). */
  onMudou: () => void
}): React.JSX.Element | null {
  const { t, fmt, idioma } = useI18n()
  const [dados, setDados] = useState<SavesProjeto | null>(null)
  const [fontes, setFontes] = useState<FonteSaves[] | null>(null)
  const [escolhida, setEscolhida] = useState<FonteSaves | null>(null)
  /** Origem escolhida, esperando a confirmação. */
  const [alvo, setAlvo] = useState<FonteSaves | null>(null)
  const [copiando, setCopiando] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)
  /** Lista de saves prontos aberta (null: fechada). */
  const [prontos, setProntos] = useState<SavePronto[] | null>(null)
  /** Save pronto (ou "do zero") escolhido, esperando a confirmação. */
  const [alvoPronto, setAlvoPronto] = useState<SavePronto | 'zero' | null>(null)

  const carregar = useCallback(() => {
    window.launcher
      .listSaves(p.id)
      .then(setDados)
      .catch((e: unknown) => setErro(mensagemErro(e)))
  }, [p.id])
  useEffect(() => carregar(), [carregar, versao, inst?.pasta])

  if (!inst || inst.pastaAusente) return null

  const agir = (acao: () => Promise<void>): void => {
    setErro(null)
    setOk(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  const porcentagem = (s: InfoSave): string =>
    s.porcentagem === null
      ? ''
      : `${s.porcentagem.toLocaleString(idioma, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`

  const resumo = (f: FonteSaves): string => {
    const [ultimo] = f.saves
    return ultimo
      ? t('saves.resumoFonte', {
          n: f.saves.length,
          missao: ultimo.missao || t('saves.semTitulo'),
          data: fmt.dataHora(ultimo.data)
        })
      : ''
  }

  const abrirCopia = (): void =>
    agir(async () => {
      setEscolhida(null)
      setAlvo(null)
      setFontes(null)
      setCopiando(true)
      setFontes(await window.launcher.listSaveSources(p.id))
    })

  const escolherArquivo = (tipo: 'zip' | 'pasta'): void =>
    agir(async () => {
      const f = await window.launcher.chooseSaveSource(tipo)
      if (f) {
        setEscolhida(f)
        setAlvo(f)
      }
    })

  const copiar = (f: FonteSaves): void =>
    agir(async () => {
      const r = await window.launcher.copySaves(p.id, f.id)
      setCopiando(false)
      setEscolhida(null)
      setAlvo(null)
      setOk(
        r.backup
          ? t('saves.copiadosComBackup', { n: r.copiados, origem: f.rotulo, pasta: r.backup })
          : t('saves.copiados', { n: r.copiados, origem: f.rotulo })
      )
      carregar()
      onMudou()
    })

  const abrirProntos = (): void =>
    agir(async () => {
      setCopiando(false)
      setAlvoPronto(null)
      setProntos(await window.launcher.listReadySaves())
    })

  const usarPronto = (alvo: SavePronto | 'zero'): void =>
    agir(async () => {
      const r =
        alvo === 'zero'
          ? await window.launcher.startSavesFromZero(p.id)
          : await window.launcher.useReadySave(p.id, alvo.id)
      setProntos(null)
      setAlvoPronto(null)
      if (alvo === 'zero')
        setOk(
          r.backup
            ? t('saves.zeradoComBackup', { n: r.copiados, pasta: r.backup })
            : t('saves.zeradoNada')
        )
      else
        setOk(
          r.backup
            ? t('saves.copiadosComBackup', { n: r.copiados, origem: alvo.nome, pasta: r.backup })
            : t('saves.copiados', { n: r.copiados, origem: alvo.nome })
        )
      carregar()
      onMudou()
    })

  const mb = (bytes: number): string =>
    (bytes / 1024 ** 2).toLocaleString(idioma, { maximumFractionDigits: 1 })

  const saves = dados?.saves ?? []

  return (
    <section className="cartao secao saves">
      <div className="titulo-secao">
        <h2>{t('saves.titulo')}</h2>
        <div className="botoes">
          {!copiando && (
            <button
              type="button"
              disabled={ocupado || bloqueado}
              onClick={() => {
                setProntos(null)
                abrirCopia()
              }}
            >
              {t('saves.copiarDe')}
            </button>
          )}
          {!prontos && (
            <button type="button" disabled={ocupado || bloqueado} onClick={abrirProntos}>
              {t('saves.prontos')}
            </button>
          )}
          <button
            type="button"
            disabled={ocupado || saves.length === 0}
            onClick={() => agir(() => window.launcher.openSavesFolder(p.id))}
          >
            {t('saves.abrirPasta')}
          </button>
        </div>
      </div>

      {dados && saves.length === 0 && <p className="suave">{t('saves.nenhum')}</p>}
      {saves.length > 0 && (
        <ul className="lista-saves">
          {saves.map((s) => (
            <li key={`${s.slot}:${s.data}`}>
              <span className="data-backup">{fmt.dataHora(s.data)}</span>
              <span className="missao" title={t('saves.slot', { n: s.slot })}>
                {s.missao || t('saves.semTitulo')}
              </span>
              <span className="porcentagem">{porcentagem(s)}</span>
            </li>
          ))}
        </ul>
      )}

      {copiando && (
        <div className="confirmacao">
          <p>{t('saves.copiarExplica', { projeto: p.nome })}</p>
          {fontes === null && <p className="suave">{t('saves.procurando')}</p>}
          {fontes && fontes.length === 0 && !escolhida && (
            <p className="suave">{t('saves.semFontes')}</p>
          )}
          {[...(fontes ?? []), ...(escolhida ? [escolhida] : [])].map((f) => (
            <div key={f.id} className="fonte-saves">
              <div>
                <strong>{f.rotulo}</strong>
                <span className="suave"> — {resumo(f)}</span>
              </div>
              <button
                type="button"
                disabled={ocupado || bloqueado || alvo?.id === f.id}
                onClick={() => setAlvo(f)}
              >
                {t('saves.usarEstes')}
              </button>
            </div>
          ))}
          {alvo && (
            <div className="aviso-troca">
              <p>
                {t('saves.confirma', {
                  projeto: p.nome,
                  origem: alvo.rotulo,
                  n: alvo.saves.length
                })}
              </p>
              <div className="botoes">
                <button
                  type="button"
                  className="primario"
                  disabled={ocupado || bloqueado}
                  onClick={() => copiar(alvo)}
                >
                  {ocupado ? t('saves.trocando') : t('saves.trocar')}
                </button>
                <button type="button" disabled={ocupado} onClick={() => setAlvo(null)}>
                  {t('acao.cancelar')}
                </button>
              </div>
            </div>
          )}
          <p className="observacao">{t('saves.outrasOrigens')}</p>
          <div className="botoes">
            <button type="button" disabled={ocupado} onClick={() => escolherArquivo('zip')}>
              {t('saves.importarZip')}
            </button>
            <button type="button" disabled={ocupado} onClick={() => escolherArquivo('pasta')}>
              {t('saves.outraPasta')}
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => {
                setCopiando(false)
                setEscolhida(null)
                setAlvo(null)
              }}
            >
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}
      {prontos && (
        <div className="confirmacao">
          <p>{t('saves.prontosExplica', { projeto: p.nome })}</p>
          <div className="fonte-saves">
            <div>
              <strong>{t('saves.doZero')}</strong>
              <span className="suave"> — {t('saves.doZeroExplica')}</span>
            </div>
            <button
              type="button"
              disabled={ocupado || bloqueado || alvoPronto === 'zero'}
              onClick={() => setAlvoPronto('zero')}
            >
              {t('saves.usarEste')}
            </button>
          </div>
          {prontos.map((s) => (
            <div key={s.id} className="fonte-saves">
              <div>
                <strong>{s.nome}</strong>
                <span className="suave">
                  {' '}
                  — {s.descricao}{' '}
                  {t('saves.prontoInfo', {
                    pct: s.porcentagem.toLocaleString(idioma, { maximumFractionDigits: 1 }),
                    mb: mb(s.tamanho),
                    autor: s.autor.nome,
                    licenca: s.autor.licenca
                  })}
                </span>
              </div>
              <button
                type="button"
                disabled={
                  ocupado || bloqueado || (alvoPronto !== 'zero' && alvoPronto?.id === s.id)
                }
                onClick={() => setAlvoPronto(s)}
              >
                {t('saves.usarEste')}
              </button>
            </div>
          ))}
          {alvoPronto && (
            <div className="aviso-troca">
              <p>
                {alvoPronto === 'zero'
                  ? t('saves.confirmaZero', { projeto: p.nome })
                  : t('saves.confirmaPronto', { projeto: p.nome, origem: alvoPronto.nome })}
              </p>
              <div className="botoes">
                <button
                  type="button"
                  className="primario"
                  disabled={ocupado || bloqueado}
                  onClick={() => usarPronto(alvoPronto)}
                >
                  {ocupado
                    ? alvoPronto === 'zero'
                      ? t('saves.trocando')
                      : t('saves.baixando')
                    : t('saves.trocar')}
                </button>
                <button type="button" disabled={ocupado} onClick={() => setAlvoPronto(null)}>
                  {t('acao.cancelar')}
                </button>
              </div>
            </div>
          )}
          <div className="botoes">
            <button
              type="button"
              disabled={ocupado}
              onClick={() => {
                setProntos(null)
                setAlvoPronto(null)
              }}
            >
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}
      {ok && <p className="ok">{ok}</p>}
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
