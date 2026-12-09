import { useState } from 'react'
import { downloadAtivo, type EstadoDownload } from '@shared/downloads'
import type { InfoInstalacao } from '@shared/instalacoes'
import type { ResumoProjeto } from '@shared/releases'
import { mensagemErro } from './erros'
import { PainelJogo } from './PainelJogo'

const fmtData = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

/** Projeto instalado: versão, atualizar, abrir pasta e desinstalar. */
export function PainelInstalacao({
  instalacao: inst,
  resumo,
  download,
  aoMudar
}: {
  instalacao: InfoInstalacao
  resumo: ResumoProjeto | null
  download: EstadoDownload | null
  aoMudar: (mensagens?: string[]) => void
}): React.JSX.Element {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [confirmando, setConfirmando] = useState(false)
  const [apagarSaves, setApagarSaves] = useState(false)

  const variante = resumo?.variantes.find((v) => v.varianteId === inst.varianteId)
  const nova = variante?.versao && variante.versao.tag !== inst.tag ? variante.versao : null
  const ativo = !!download && downloadAtivo(download.fase)

  const agir = (acao: () => Promise<unknown>): void => {
    setErro(null)
    setOcupado(true)
    acao()
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setOcupado(false))
  }

  return (
    <div className="instalacao">
      <div className="linha-instalacao">
        <strong>Instalado: {inst.tag}</strong>
        {resumo && resumo.variantes.length > 1 && <span>{variante?.nome ?? inst.varianteId}</span>}
        <span className="data">
          {inst.atualizadoEm
            ? `atualizado em ${fmtData.format(new Date(inst.atualizadoEm))}`
            : `instalado em ${fmtData.format(new Date(inst.instaladoEm))}`}
        </span>
      </div>
      <p className="observacao">
        <code>{inst.pasta}</code>
      </p>
      {inst.versaoNoDisco && (
        <p className="observacao">
          O launcher do projeto se atualizou sozinho: a pasta está na {inst.versaoNoDisco}.
        </p>
      )}
      {inst.anterior && (
        <p className="observacao">
          Versão anterior ({inst.anterior.tag}) mantida em <code>{inst.anterior.pasta}</code>.
        </p>
      )}
      {inst.pastaAusente && (
        <p className="erro">A pasta da instalação não existe mais. Desinstale e instale de novo.</p>
      )}

      <PainelJogo instalacao={inst} bloqueado={ativo} />

      {!confirmando ? (
        <div className="botoes">
          {nova && (
            <button
              type="button"
              disabled={ocupado || ativo}
              onClick={() => agir(() => window.launcher.updateProject(inst.projetoId))}
            >
              Atualizar para {nova.tag}
              {nova.preRelease ? ' (teste)' : ''}
            </button>
          )}
          <button
            type="button"
            disabled={ocupado || inst.pastaAusente}
            onClick={() => agir(() => window.launcher.openInstallFolder(inst.projetoId))}
          >
            Abrir pasta
          </button>
          <button
            type="button"
            disabled={ocupado || ativo}
            onClick={() => {
              setApagarSaves(false)
              setConfirmando(true)
            }}
          >
            Desinstalar
          </button>
        </div>
      ) : (
        <div className="confirmacao">
          <p>Desinstalar {inst.tag}? A pasta do projeto será apagada.</p>
          <label>
            <input
              type="checkbox"
              checked={apagarSaves}
              onChange={(e) => setApagarSaves(e.target.checked)}
            />
            Apagar também os saves (inclusive os backups)
          </label>
          {!apagarSaves && (
            <p className="observacao">
              Os saves vão para o backup e voltam sozinhos se você instalar o projeto de novo.
            </p>
          )}
          <div className="botoes">
            <button
              type="button"
              className={apagarSaves ? 'perigo' : undefined}
              disabled={ocupado}
              onClick={() =>
                agir(async () => {
                  const r = await window.launcher.uninstallProject(inst.projetoId, { apagarSaves })
                  setConfirmando(false)
                  aoMudar([
                    r.backup ? `Desinstalado. Saves guardados em ${r.backup}.` : 'Desinstalado.',
                    ...r.avisos
                  ])
                })
              }
            >
              Desinstalar
            </button>
            <button type="button" disabled={ocupado} onClick={() => setConfirmando(false)}>
              Voltar
            </button>
          </div>
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}
    </div>
  )
}
