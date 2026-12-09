import type { InfoHardware } from '@shared/hardware'

const vram = (gb: number | null): string =>
  gb === null ? 'VRAM desconhecida' : `${Math.round(gb)} GB`

export function PainelPc({ hw }: { hw: InfoHardware | null }): React.JSX.Element {
  return (
    <section className="cartao painel" aria-busy={!hw}>
      <h2>Seu PC {hw?.simulado && <span className="selo-teste">simulado</span>}</h2>
      {!hw ? (
        <p>Detectando placa de vídeo e processador…</p>
      ) : (
        <dl className="ficha">
          <dt>Placa de vídeo</dt>
          <dd>
            {hw.gpuPrincipal ? (
              <>
                {hw.gpuPrincipal.nome} · {vram(hw.gpuPrincipal.vramGb)}
              </>
            ) : (
              <span className="alerta">não identificada</span>
            )}
          </dd>
          {hw.gpus.length > 1 && (
            <>
              <dt>Outras</dt>
              <dd>
                {hw.gpus
                  .filter((g) => g !== hw.gpuPrincipal)
                  .map((g) => g.nome)
                  .join(', ')}
              </dd>
            </>
          )}
          <dt>Processador</dt>
          <dd>
            {hw.cpu ?? 'desconhecido'}
            {hw.avx2 === true && ' · AVX2'}
            {hw.avx2 === false && <span className="alerta"> · sem AVX2</span>}
          </dd>
          <dt>Memória</dt>
          <dd>{hw.ramGb} GB</dd>
        </dl>
      )}
    </section>
  )
}
