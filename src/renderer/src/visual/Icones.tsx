// Ícones de traço (24x24), desenhados para o app.
type P = { className?: string }

const base = (filhos: React.ReactNode, className?: string): React.JSX.Element => (
  <svg
    viewBox="0 0 24 24"
    width="20"
    height="20"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {filhos}
  </svg>
)

export const IconeJogos = ({ className }: P): React.JSX.Element =>
  base(
    <>
      <rect x="2.5" y="7" width="19" height="11" rx="5" />
      <path d="M7.5 10.5v4M5.5 12.5h4" />
      <circle cx="15.5" cy="11.5" r="1" fill="currentColor" />
      <circle cx="17.8" cy="13.8" r="1" fill="currentColor" />
    </>,
    className
  )

export const IconeDownload = ({ className }: P): React.JSX.Element =>
  base(
    <>
      <path d="M12 3.5v11" />
      <path d="M7.5 10l4.5 4.5 4.5-4.5" />
      <path d="M4 17.5v2h16v-2" />
    </>,
    className
  )

export const IconeConfig = ({ className }: P): React.JSX.Element =>
  base(
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </>,
    className
  )

/** Peça de quebra-cabeça: os mods. */
export const IconeMods = ({ className }: P): React.JSX.Element =>
  base(<path d="M5 8h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v4H5z" />, className)

/** Globo: os servidores multiplayer. */
export const IconeServidores = ({ className }: P): React.JSX.Element =>
  base(
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z" />
    </>,
    className
  )

export const IconePlay = ({ className }: P): React.JSX.Element => (
  <svg viewBox="0 0 24 24" width="18" height="18" className={className} aria-hidden="true">
    <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
  </svg>
)

export const IconeVoltar = ({ className }: P): React.JSX.Element =>
  base(<path d="M15 5l-7 7 7 7" />, className)

export const IconeFechar = ({ className }: P): React.JSX.Element =>
  base(<path d="M6 6l12 12M18 6L6 18" />, className)
