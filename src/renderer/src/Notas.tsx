import Markdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'

// HTML cru das notas não é renderizado (padrão do react-markdown). Links abrem no navegador
// (o main só deixa abrir https).
const componentes: Components = {
  a: ({ href, children }) => (
    <a href={href} target="_blank" rel="noreferrer">
      {children}
    </a>
  ),
  img: ({ src, alt }) =>
    typeof src === 'string' && src.startsWith('https://') ? (
      <img src={src} alt={alt ?? ''} loading="lazy" referrerPolicy="no-referrer" />
    ) : null
}

/** Notas da release (markdown do GitHub). */
export function Notas({ texto }: { texto: string }): React.JSX.Element {
  return (
    <div className="notas">
      <Markdown remarkPlugins={[remarkGfm]} components={componentes}>
        {texto}
      </Markdown>
    </div>
  )
}
