import { useState } from 'react'
import { downloadAtivo, type EstadoDownload } from '@shared/downloads'
import type { InfoInstalacao } from '@shared/instalacoes'
import type { SessaoJogo } from '@shared/jogo'
import type { ResumoProjeto } from '@shared/releases'
import { atualizacaoDisponivel } from './comum'
import { mensagemErro } from './erros'
import { useI18n } from './i18n'
import { PainelJogo } from './PainelJogo'

/** Projeto instalado: versão, jogar, atualizar, reparar, abrir pasta e desinstalar. */
export function PainelInstalacao({
  instalacao: inst,
  nomeVariante,
  resumo,
  download,
  sessao,
  aoMudar
}: {
  instalacao: InfoInstalacao
  /** Nome da variante instalada (só quando o projeto tem mais de uma). */
  nomeVariante: string | null
  resumo: ResumoProjeto | null
  download: EstadoDownload | null
  sessao: SessaoJogo | null
  aoMudar: (mensagens?: string[]) => void
}): React.JSX.Element {
  const { t, fmt } = useI18n()
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState<'desinstalar' | 'reparar' | null>(null)
  const [apagarSaves, setApagarSaves] = useState(false)

  const nova = atualizacaoDisponivel(inst, resumo)
  const ativo = !!download && downloadAtivo(download.fase)
  const rodando = sessao?.fase === 'rodando'

  const agir = (acao: () => Promise<unknown>): void => {
    setErro(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  return (
    <section className="cartao secao instalacao">
      <h2>{t('instalacao.titulo')}</h2>
      <div className="linha-instalacao">
        <strong>{inst.tag}</strong>
        {nomeVariante && <span>{nomeVariante}</span>}
        <span className="data">
          {inst.atualizadoEm
            ? t('instalacao.atualizadoEm', { data: fmt.dataHora(inst.atualizadoEm) })
            : t('instalacao.instaladoEm', { data: fmt.dataHora(inst.instaladoEm) })}
        </span>
      </div>
      <p className="observacao">
        <code>{inst.pasta}</code>
      </p>
      {inst.versaoNoDisco && (
        <p className="observacao">{t('instalacao.versaoNoDisco', { tag: inst.versaoNoDisco })}</p>
      )}
      {inst.anterior && (
        <p className="observacao">
          {t('instalacao.anterior', { tag: inst.anterior.tag })} <code>{inst.anterior.pasta}</code>
        </p>
      )}
      {inst.pastaAusente && <p className="erro">{t('instalacao.pastaAusente')}</p>}

      {!inst.pastaAusente && <PainelJogo instalacao={inst} bloqueado={ativo} />}

      {confirmando === null && (
        <div className="botoes">
          {nova && (
            <button
              type="button"
              disabled={ocupado || ativo || rodando}
              onClick={() => agir(() => window.launcher.updateProject(inst.projetoId))}
            >
              {t('acao.atualizarPara', { tag: nova.tag })}
              {nova.preRelease ? ` (${t('versao.teste')})` : ''}
            </button>
          )}
          <button
            type="button"
            disabled={ocupado || ativo || rodando}
            title={t('instalacao.repararDica')}
            onClick={() => setConfirmando('reparar')}
          >
            {t('instalacao.reparar')}
          </button>
          <button
            type="button"
            disabled={ocupado || inst.pastaAusente}
            onClick={() => agir(() => window.launcher.openInstallFolder(inst.projetoId))}
          >
            {t('instalacao.abrirPasta')}
          </button>
          <button
            type="button"
            disabled={ocupado || ativo || rodando}
            onClick={() => {
              setApagarSaves(false)
              setConfirmando('desinstalar')
            }}
          >
            {t('instalacao.desinstalar')}
          </button>
        </div>
      )}

      {confirmando === 'reparar' && (
        <div className="confirmacao">
          <p>{t('instalacao.repararConfirma', { tag: inst.versaoNoDisco ?? inst.tag })}</p>
          <div className="botoes">
            <button
              type="button"
              disabled={ocupado}
              onClick={() =>
                agir(async () => {
                  await window.launcher.repairProject(inst.projetoId)
                  setConfirmando(null)
                })
              }
            >
              {t('instalacao.reparar')}
            </button>
            <button type="button" disabled={ocupado} onClick={() => setConfirmando(null)}>
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}

      {confirmando === 'desinstalar' && (
        <div className="confirmacao">
          <p>{t('instalacao.desinstalarConfirma', { tag: inst.tag })}</p>
          <label>
            <input
              type="checkbox"
              checked={apagarSaves}
              onChange={(e) => setApagarSaves(e.target.checked)}
            />
            {t('instalacao.apagarSaves')}
          </label>
          {!apagarSaves && <p className="observacao">{t('instalacao.savesVoltam')}</p>}
          <div className="botoes">
            <button
              type="button"
              className={apagarSaves ? 'perigo' : undefined}
              disabled={ocupado}
              onClick={() =>
                agir(async () => {
                  const r = await window.launcher.uninstallProject(inst.projetoId, { apagarSaves })
                  setConfirmando(null)
                  aoMudar([
                    r.backup
                      ? t('instalacao.desinstaladoBackup', { pasta: r.backup })
                      : t('instalacao.desinstalado'),
                    ...r.avisos
                  ])
                })
              }
            >
              {t('instalacao.desinstalar')}
            </button>
            <button type="button" disabled={ocupado} onClick={() => setConfirmando(null)}>
              {t('acao.voltar')}
            </button>
          </div>
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}
    </section>
  )
}
