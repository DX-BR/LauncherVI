// Fundo do app: a imagem do usuário ou a foto embutida (palmeiras e skyline de Miami no pôr do
// sol), com tratamento de cor rosa e roxo e um véu escuro para o texto ler bem por cima.
import { FOTO_FUNDO } from './fotos'

export function Cenario({ imagem }: { imagem: string | null }): React.JSX.Element {
  const src = imagem ?? FOTO_FUNDO
  return (
    <div className="cenario" aria-hidden="true">
      {src && <img className="cenario-imagem" src={src} alt="" />}
      {!imagem && <div className="cenario-cor" />}
      <div className="cenario-veu" />
    </div>
  )
}
