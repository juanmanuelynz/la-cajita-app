"use client"

import { useState, useEffect } from "react"
import { WifiOff, X } from "lucide-react"

/**
 * Aviso de que no hay señal. Se cierra con la X y no vuelve hasta la próxima
 * vez que se corte la conexión (antes tapaba la pantalla y no se podía sacar).
 */
export function OfflineIndicator() {
  const [show, setShow] = useState(false)

  useEffect(() => {
    // Si la app abre ya sin señal no llega ningún evento "offline".
    if (!navigator.onLine) setShow(true)
    const handleOnline = () => setShow(false)
    const handleOffline = () => setShow(true)
    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)
    return () => {
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [])

  if (!show) return null

  return (
    <div
      role="status"
      className="fixed top-20 left-4 right-4 z-50 flex items-center gap-2 rounded-xl border border-orange-600/50 bg-orange-900/95 py-2 pl-3 pr-1 shadow-lg backdrop-blur-sm md:left-auto md:w-80"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-orange-400" />
      <p className="flex-1 text-sm leading-snug text-orange-100">
        <b className="text-orange-400">Sin conexión.</b> Lo que hagas se sube cuando vuelva la señal.
      </p>
      <button
        type="button"
        onClick={() => setShow(false)}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-orange-200 active:bg-orange-800"
        aria-label="Cerrar aviso"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
