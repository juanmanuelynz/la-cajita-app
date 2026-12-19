"use client"

import { useState, useEffect } from "react"
import { WifiOff, Wifi, X } from "lucide-react"
import { cn } from "@/lib/utils"

type Status = "online" | "offline" | "back"

/**
 * Franja fina debajo del encabezado (Poker y Truco) cuando no hay señal. Va en
 * el flujo de la página, así no tapa nada; se cierra con la X y vuelve la
 * próxima vez que se corte. Al volver la señal avisa un momento y se va sola.
 */
export function OfflineIndicator() {
  const [status, setStatus] = useState<Status>("online")
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    // Si la app abre ya sin señal no llega ningún evento "offline".
    if (!navigator.onLine) setStatus("offline")
    let timer: ReturnType<typeof setTimeout> | undefined
    const handleOffline = () => {
      clearTimeout(timer)
      setDismissed(false)
      setStatus("offline")
    }
    const handleOnline = () => {
      setStatus((s) => (s === "offline" ? "back" : s))
      clearTimeout(timer)
      timer = setTimeout(() => setStatus("online"), 2500)
    }
    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
    }
  }, [])

  if (status === "online" || (status === "offline" && dismissed)) return null
  const back = status === "back"

  return (
    <div
      role="status"
      className={cn(
        "flex-shrink-0 border-b text-xs",
        back ? "border-primary/30 bg-primary/10" : "border-amber-400/25 bg-amber-400/10",
      )}
    >
      <div className="container mx-auto flex items-center gap-2 px-4">
        {back ? (
          <Wifi className="h-3.5 w-3.5 shrink-0 text-primary" />
        ) : (
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-400" />
        )}
        <p className="flex-1 py-2 leading-snug">
          {back ? (
            <span className="font-semibold text-primary">Volvió la señal</span>
          ) : (
            <>
              <span className="font-semibold text-amber-400">Sin señal</span>
              <span className="text-muted-foreground"> · lo que hagas se sube cuando vuelva</span>
            </>
          )}
        </p>
        {!back && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="-mr-2 grid h-8 w-8 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted"
            aria-label="Cerrar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  )
}
