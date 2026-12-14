import { useCallback, useEffect, useState } from 'react'
import type { Projeto } from '@shared/catalog'
import type { InfoInstalacao } from '@shared/instalacoes'
import type { InfoMods, ModListado } from '@shared/mods'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

/** Mods do catálogo para a pasta mods do projeto: instalar, atualizar, ligar/desligar e remover. */
export function SecaoMods({
  projeto: p,
  instalacao: inst,
  bloqueado,
  rodando,
  versao,
  onMudou
}: {
  projeto: Projeto
  instalacao: InfoInstalacao | null
  /** Download ou instalação do projeto em andamento. */
  bloqueado: boolean
  rodando: boolean
  /** Muda quando uma operação do projeto termina (a pasta da instalação pode ter mudado). */
  versao: unknown
  /** Um mod foi instalado, removido, ligado ou desligado. */
  onMudou: () => void
}): React.JSX.Element | null {
  const { t } = useI18n()
  const [info, setInfo] = useState<InfoMods | null | undefined>(undefined)
  /** Mod em operação (id) ou 'verificar'. */
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [confirmarRemover, setConfirmarRemover] = useState<string | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string[]>([])

  const carregar = useCallback(
    (forcar = false) =>
      window.launcher
        .getMods(p.id, { forcar })
        .then(setInfo)
        .catch((e: unknown) => setErro(mensagemErro(e))),
    [p.id]
  )
  useEffect(() => {
    void carregar()
  }, [carregar, versao, inst?.pasta])

  if (!inst || inst.pastaAusente || info === null) return null

  const travado = !!ocupado || bloqueado || rodando

  const agir = (rotulo: string, acao: () => Promise<string[] | void>): void => {
    setErro(null)
    setOk([])
    setOcupado(rotulo)
    acao()
      .then(async (msgs) => {
        if (msgs) setOk(msgs)
        await carregar()
        onMudou()
      })
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(null))
  }

  const instalar = (m: ModListado): void =>
    agir(m.id, async () => {
      const r = await window.launcher.installMod(p.id, m.id)
      return [
        r.mensagem,
        ...(r.mantidos?.length ? [t('mods.mantidos', { arquivos: r.mantidos.join(', ') })] : [])
      ]
    })

  const manuaisDaInstalacao = info?.manuais.filter((m) => m.daInstalacao) ?? []
  const compartilhadas = new Map<string, string[]>()
  for (const m of info?.manuais.filter((x) => !x.daInstalacao) ?? [])
    compartilhadas.set(m.pasta, [...(compartilhadas.get(m.pasta) ?? []), m.nome])

  return (
    <section className="cartao secao mods">
      <div className="titulo-secao">
        <h2>{t('mods.titulo')}</h2>
        <div className="botoes">
          <button
            type="button"
            disabled={!!ocupado || !info}
            onClick={() => {
              setErro(null)
              setOcupado('verificar')
              void carregar(true).finally(() => setOcupado(null))
            }}
          >
            {t('mods.verificar')}
          </button>
          <button
            type="button"
            disabled={!!ocupado}
            onClick={() => agir('pasta', () => window.launcher.openModsFolder(p.id))}
          >
            {t('mods.abrirPasta')}
          </button>
        </div>
      </div>
      <p className="observacao">{t('mods.explicacao')}</p>
      {info === undefined && <p className="suave">{t('mods.carregando')}</p>}
      {info?.aviso && <p className="alerta">{info.aviso}</p>}
      {rodando && <p className="suave">{t('mods.jogoAberto')}</p>}

      {info && (
        <ul className="lista-mods">
          {info.mods.map((m) => {
            const i = m.instalado
            const novaVersao = i && m.ultima && m.ultima.tag !== i.tag ? m.ultima.tag : null
            return (
              <li key={m.id} className={i && !i.ligado ? 'desligado' : undefined}>
                <div className="mod-topo">
                  <div className="mod-nome">
                    <strong>{m.nome}</strong>
                    {i && (
                      <span className={`selo-mod ${i.ligado ? 'ligado' : ''}`}>
                        {t(i.ligado ? 'mods.ligado' : 'mods.desligado')}
                      </span>
                    )}
                    <span className="suave">
                      {i
                        ? t('mods.versao', { tag: i.tag })
                        : m.ultima
                          ? t('mods.versao', { tag: m.ultima.tag })
                          : ''}
                    </span>
                  </div>
                  <div className="botoes">
                    {!i && (
                      <button
                        type="button"
                        className="primario"
                        disabled={travado || !!m.bloqueio}
                        title={m.bloqueio ?? undefined}
                        onClick={() => instalar(m)}
                      >
                        {ocupado === m.id ? t('mods.instalando') : t('mods.instalar')}
                      </button>
                    )}
                    {i && (novaVersao || i.faltando.length > 0) && (
                      <button
                        type="button"
                        className="primario"
                        disabled={travado}
                        onClick={() => instalar(m)}
                      >
                        {ocupado === m.id
                          ? t('mods.instalando')
                          : novaVersao
                            ? t('mods.atualizarPara', { tag: novaVersao })
                            : t('mods.reinstalar')}
                      </button>
                    )}
                    {i && (
                      <button
                        type="button"
                        disabled={travado}
                        onClick={() =>
                          agir(m.id, async () => [
                            (await window.launcher.setModEnabled(p.id, m.id, !i.ligado)).mensagem
                          ])
                        }
                      >
                        {t(i.ligado ? 'mods.desligar' : 'mods.ligar')}
                      </button>
                    )}
                    {i && (
                      <button
                        type="button"
                        disabled={travado || confirmarRemover === m.id}
                        onClick={() => setConfirmarRemover(m.id)}
                      >
                        {t('mods.remover')}
                      </button>
                    )}
                  </div>
                </div>
                <p className="mod-descricao">{m.descricao}</p>
                <p className="suave mod-detalhes">
                  <a href={m.links.repo} target="_blank" rel="noreferrer">
                    {m.repo}
                  </a>
                  {' · '}
                  {t('mods.licenca', { licenca: m.licenca })}
                  {m.requer.length > 0 && <> · {t('mods.requer', { mods: m.requer.join(', ') })}</>}
                  {m.incompativel.length > 0 && (
                    <> · {t('mods.incompativel', { mods: m.incompativel.join(', ') })}</>
                  )}
                </p>
                {!i && m.bloqueio && <p className="suave">{m.bloqueio}</p>}
                {i && m.aviso && <p className="alerta">{m.aviso}</p>}
                {i && i.faltando.length > 0 && (
                  <p className="alerta">
                    {t('mods.faltando', { arquivos: i.faltando.join(', ') })}
                  </p>
                )}
                {i && i.editados.length > 0 && (
                  <p className="suave">{t('mods.editados', { arquivos: i.editados.join(', ') })}</p>
                )}
                {confirmarRemover === m.id && (
                  <div className="aviso-troca">
                    <p>{t('mods.removerConfirma', { mod: m.nome })}</p>
                    <div className="botoes">
                      <button
                        type="button"
                        className="primario"
                        disabled={travado}
                        onClick={() =>
                          agir(m.id, async () => {
                            const r = await window.launcher.removeMod(p.id, m.id)
                            setConfirmarRemover(null)
                            return [r.mensagem]
                          })
                        }
                      >
                        {t('mods.remover')}
                      </button>
                      <button
                        type="button"
                        disabled={!!ocupado}
                        onClick={() => setConfirmarRemover(null)}
                      >
                        {t('acao.cancelar')}
                      </button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {manuaisDaInstalacao.length > 0 && (
        <p className="suave">
          {t('mods.manuais', { arquivos: manuaisDaInstalacao.map((m) => m.nome).join(', ') })}
        </p>
      )}
      {[...compartilhadas].map(([pasta, nomes]) => (
        <p key={pasta} className="suave">
          {t('mods.manuaisCompartilhada', { pasta, arquivos: nomes.join(', ') })}
        </p>
      ))}
      {ok.map((m) => (
        <p key={m} className="ok">
          {m}
        </p>
      ))}
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
