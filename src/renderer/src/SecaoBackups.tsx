import { useCallback, useEffect, useState } from 'react'
import type { Projeto } from '@shared/catalog'
import type { InfoBackup, InfoInstalacao } from '@shared/instalacoes'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'

/**
 * Projetos que guardam saves fora da pasta da instalação sem que o backup os alcance. Os do
 * Bandaid também ficam fora, mas entram no backup (`savesExternos` do adaptador).
 */
const SAVES_FORA: ReadonlySet<string> = new Set(['vodka', 'vodka-rdna', 'whiskey'])

/** Backups dos saves: lista, abrir pasta e fazer um agora. */
export function SecaoBackups({
  projeto: p,
  instalacao: inst,
  bloqueado,
  /** Muda quando uma operação termina (atualizar e desinstalar também fazem backup). */
  versao
}: {
  projeto: Projeto
  instalacao: InfoInstalacao | null
  bloqueado: boolean
  versao: unknown
}): React.JSX.Element | null {
  const { t, fmt } = useI18n()
  const [backups, setBackups] = useState<InfoBackup[] | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [ok, setOk] = useState<string | null>(null)

  const carregar = useCallback(() => {
    window.launcher
      .listBackups(p.id)
      .then(setBackups)
      .catch((e: unknown) => setErro(mensagemErro(e)))
  }, [p.id])
  useEffect(() => carregar(), [carregar, versao])

  if (!inst && !backups?.length) return null

  const agir = (acao: () => Promise<void>): void => {
    setErro(null)
    setOk(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  return (
    <section className="cartao secao backups">
      <div className="titulo-secao">
        <h2>{t('backups.titulo')}</h2>
        <div className="botoes">
          {inst && (
            <button
              type="button"
              disabled={ocupado || bloqueado}
              onClick={() =>
                agir(async () => {
                  const pasta = await window.launcher.backupNow(p.id)
                  setOk(t('backups.feito', { pasta }))
                  carregar()
                })
              }
            >
              {ocupado ? t('backups.fazendo') : t('backups.fazerAgora')}
            </button>
          )}
          {!!backups?.length && (
            <button
              type="button"
              disabled={ocupado}
              onClick={() => agir(() => window.launcher.openBackupFolder(p.id))}
            >
              {t('backups.abrirTodos')}
            </button>
          )}
        </div>
      </div>
      <p className="observacao">
        {t('backups.explicacao')}
        {SAVES_FORA.has(p.adaptador) && ` ${t('backups.savesFora')}`}
      </p>

      {backups && backups.length === 0 && <p className="suave">{t('backups.nenhum')}</p>}
      {!!backups?.length && (
        <ul className="lista-backups">
          {backups.map((b) => (
            <li key={b.nome}>
              <span className="data-backup">{fmt.dataHora(b.criadoEm)}</span>
              <span className="motivo">
                {b.motivo === 'manual' ? t('backups.manual') : b.motivo}
              </span>
              <span className="suave">{b.versoes.join(', ')}</span>
              <button
                type="button"
                className="discreto"
                disabled={ocupado}
                onClick={() => agir(() => window.launcher.openBackupFolder(p.id, b.nome))}
              >
                {t('backups.abrir')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {ok && <p className="ok">{ok}</p>}
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
