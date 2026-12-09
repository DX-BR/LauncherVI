import { useCallback, useEffect, useState } from 'react'
import type { InfoInstalacao } from '@shared/instalacoes'

/** Instalação do projeto (null se não instalado); recarrega quando uma operação termina. */
export function useInstalacao(projetoId: string): {
  instalacao: InfoInstalacao | null
  carregada: boolean
  recarregar: () => void
} {
  const [instalacao, setInstalacao] = useState<InfoInstalacao | null>(null)
  const [carregada, setCarregada] = useState(false)
  const [versao, setVersao] = useState(0)
  const recarregar = useCallback(() => setVersao((v) => v + 1), [])

  useEffect(() => {
    let vivo = true
    void window.launcher.listInstalls().then((lista) => {
      if (!vivo) return
      setInstalacao(lista.find((i) => i.projetoId === projetoId) ?? null)
      setCarregada(true)
    })
    return () => {
      vivo = false
    }
  }, [projetoId, versao])

  useEffect(
    () =>
      window.launcher.onDownloadUpdate((e) => {
        if (e.projetoId === projetoId && (e.fase === 'concluido' || e.fase === 'erro')) recarregar()
      }),
    [projetoId, recarregar]
  )

  return { instalacao, carregada, recarregar }
}
