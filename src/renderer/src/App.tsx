import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/api'
import type { Projeto } from '@shared/catalog'
import type { InfoHardware } from '@shared/hardware'
import { CartaoProjeto } from './CartaoProjeto'
import { PainelPastaJogo } from './PainelPastaJogo'
import { PainelPc } from './PainelPc'

export default function App(): React.JSX.Element {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [projetos, setProjetos] = useState<Projeto[] | null>(null)
  const [hw, setHw] = useState<InfoHardware | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    const falhou = (e: unknown): void => setErro(e instanceof Error ? e.message : String(e))
    window.launcher.getAppInfo().then(setInfo).catch(falhou)
    window.launcher.listProjects().then(setProjetos).catch(falhou)
    window.launcher.getHardware().then(setHw).catch(falhou)
  }, [])

  return (
    <main className="app">
      <header>
        <h1>LauncherVI</h1>
        <p className="subtitulo">Instale, atualize e jogue os projetos larp num só lugar.</p>
      </header>

      {erro && <p className="erro">Erro: {erro}</p>}

      <div className="paineis">
        <PainelPc hw={hw} />
        <PainelPastaJogo />
      </div>

      {projetos && (
        <section className="grade" aria-label="Projetos">
          {projetos.map((p) => (
            <CartaoProjeto key={p.id} projeto={p} hw={hw} />
          ))}
        </section>
      )}

      <footer>
        {info && (
          <span>
            v{info.version} · Electron {info.electron} · {info.platform}/{info.arch}
          </span>
        )}
      </footer>
    </main>
  )
}
