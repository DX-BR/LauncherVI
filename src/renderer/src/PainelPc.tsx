import type { InfoHardware } from '@shared/hardware'
import { useI18n } from './i18n'

export function PainelPc({ hw }: { hw: InfoHardware | null }): React.JSX.Element {
  const { t } = useI18n()
  const vram = (gb: number | null): string =>
    gb === null ? t('pc.vramDesconhecida') : `${Math.round(gb)} GB`
  return (
    <section className="cartao secao" aria-busy={!hw}>
      <h2>
        {t('pc.titulo')} {hw?.simulado && <span className="selo-teste">{t('pc.simulado')}</span>}
      </h2>
      {!hw ? (
        <p className="suave">{t('pc.detectando')}</p>
      ) : (
        <dl className="ficha">
          <dt>{t('pc.gpu')}</dt>
          <dd>
            {hw.gpuPrincipal ? (
              <>
                {hw.gpuPrincipal.nome} · {vram(hw.gpuPrincipal.vramGb)}
              </>
            ) : (
              <span className="alerta">{t('pc.naoIdentificada')}</span>
            )}
          </dd>
          {hw.gpus.length > 1 && (
            <>
              <dt>{t('pc.outras')}</dt>
              <dd>
                {hw.gpus
                  .filter((g) => g !== hw.gpuPrincipal)
                  .map((g) => g.nome)
                  .join(', ')}
              </dd>
            </>
          )}
          <dt>{t('pc.cpu')}</dt>
          <dd>
            {hw.cpu ?? t('pc.desconhecido')}
            {hw.avx2 === true && ' · AVX2'}
            {hw.avx2 === false && <span className="alerta"> · {t('pc.semAvx2')}</span>}
          </dd>
          <dt>{t('pc.memoria')}</dt>
          <dd>{hw.ramGb} GB</dd>
        </dl>
      )}
    </section>
  )
}
