import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/api'
import type { Projeto } from '@shared/catalog'
import { CartaoProjeto } from './CartaoProjeto'

export default function App(): React.JSX.Element {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [projetos, setProjetos] = useState<Projeto[] | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    const falhou = (e: unknown): void => setErro(e instanceof Error ? e.message : String(e))
    window.launcher.getAppInfo().then(setInfo).catch(falhou)
    window.launcher.listProjects().then(setProjetos).catch(falhou)
  }, [])

  return (
    <main className="app">
      <header>
        <h1>LauncherVI</h1>
        <p className="subtitulo">Instale, atualize e jogue os projetos larp num só lugar.</p>
      </header>

      {erro && <p className="erro">Erro: {erro}</p>}

      {projetos && (
        <section className="grade" aria-label="Projetos">
          {projetos.map((p) => (
            <CartaoProjeto key={p.id} projeto={p} />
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
