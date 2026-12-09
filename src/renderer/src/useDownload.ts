import { useEffect, useState } from 'react'
import type { EstadoDownload } from '@shared/downloads'

/** Estado do download do projeto (um por projeto), atualizado pelos eventos do main. */
export function useDownload(projetoId: string): EstadoDownload | null {
  const [estado, setEstado] = useState<EstadoDownload | null>(null)
  useEffect(() => {
    let vivo = true
    const parar = window.launcher.onDownloadUpdate((e) => {
      if (e.projetoId === projetoId) setEstado(e)
    })
    void window.launcher.listDownloads().then((lista) => {
      const meu = lista.find((d) => d.projetoId === projetoId)
      if (vivo && meu) setEstado((atual) => atual ?? meu)
    })
    return () => {
      vivo = false
      parar()
    }
  }, [projetoId])
  return estado
}
