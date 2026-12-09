import { useEffect, useState } from 'react'
import type { ResultadoPastaJogo } from '@shared/hardware'
import { mensagemErro } from './erros'

export function PainelPastaJogo(): React.JSX.Element {
  const [resultado, setResultado] = useState<ResultadoPastaJogo | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    window.launcher
      .getGameFolder()
      .then(setResultado)
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setCarregando(false))
  }, [])

  const executar = (acao: () => Promise<ResultadoPastaJogo | null>): void => {
    setCarregando(true)
    setErro(null)
    acao()
      .then((r) => r && setResultado(r))
      .catch((e: unknown) => setErro(mensagemErro(e)))
      .finally(() => setCarregando(false))
  }

  const escolher = (): void =>
    executar(async () => {
      const r = await window.launcher.chooseGameFolder()
      return r.cancelado ? null : r.resultado
    })

  const ok = resultado?.valida
  return (
    <section className="cartao painel" aria-busy={carregando}>
      <h2>Pasta do jogo</h2>
      <p>
        A pasta da sua cópia do jogo, com o <code>game_scarlett_master.exe</code> e os arquivos{' '}
        <code>.rpf</code>. Vale para todos os projetos.
      </p>

      {resultado && (
        <div className={`pasta ${ok ? 'pasta-ok' : 'pasta-erro'}`}>
          <span className="caminho" title={resultado.pasta}>
            {ok ? '✓' : '✗'} {resultado.pasta}
          </span>
          {resultado.erros.map((m) => (
            <p key={m} className="erro">
              {m}
            </p>
          ))}
          {resultado.avisos.map((m) => (
            <p key={m} className="alerta">
              {m}
            </p>
          ))}
          {!ok && <p className="nota">Esta pasta não foi salva.</p>}
        </div>
      )}
      {erro && <p className="erro">{erro}</p>}

      <div className="acoes">
        <button type="button" onClick={escolher} disabled={carregando}>
          {resultado ? 'Trocar pasta…' : 'Escolher pasta…'}
        </button>
        {resultado?.sugestao && (
          <button
            type="button"
            disabled={carregando}
            onClick={() => executar(() => window.launcher.useGameFolder(resultado.sugestao!))}
          >
            Usar a subpasta sugerida
          </button>
        )}
      </div>
    </section>
  )
}
