import { useEffect, useState } from 'react'
import type { AppInfo } from '@shared/api'

export default function App(): React.JSX.Element {
  const [info, setInfo] = useState<AppInfo | null>(null)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    window.launcher
      .getAppInfo()
      .then(setInfo)
      .catch((e: unknown) => setErro(String(e)))
  }, [])

  return (
    <main className="app">
      <header>
        <h1>LauncherVI</h1>
        <p className="subtitulo">Instale, atualize e jogue os projetos larp num só lugar.</p>
      </header>

      <section className="cartao">
        <h2>Em construção</h2>
        <p>A lista de projetos chega na próxima etapa.</p>
      </section>

      <footer>
        {erro && <span className="erro">Falha ao falar com o processo principal: {erro}</span>}
        {info && (
          <span>
            v{info.version} · Electron {info.electron} · {info.platform}/{info.arch}
          </span>
        )}
      </footer>
    </main>
  )
}
