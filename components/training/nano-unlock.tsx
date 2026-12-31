"use client"

// Al llegar al nivel 9 de Entrenar (Leyenda): el aviso y, si acepta, la intro
// de Nano y a la mesa con él. El aviso no dice quién es. Sale una vez por persona en cada celular. Antes de
// eso Nano no se menciona en ningún lado: es una sorpresa.

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Crown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { playSound } from "@/lib/sounds"
import { NANO_UNLOCK_LEVEL } from "./bot-table"
import { NanoIntro } from "./nano-intro"

const seenKey = (playerId: string) => `la-cajita:nano:avisado:${playerId}`
export function nanoSeen(playerId: string): boolean {
  try {
    return localStorage.getItem(seenKey(playerId)) !== null
  } catch {
    return true // sin storage saldría cada vez
  }
}
export function markNanoSeen(playerId: string) {
  try {
    localStorage.setItem(seenKey(playerId), "1")
  } catch {
    // ignorar
  }
}

export function NanoUnlock({
  onAccept,
  onClose,
}: {
  /** Aceptó y terminó (o salteó) la intro: a la mesa. */
  onAccept: () => void
  onClose: () => void
}) {
  const [intro, setIntro] = useState(false)
  // El "atrás" del celular también lo cierra (abajo puede haber un ejercicio, con su propia entrada).
  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    playSound("jingleMatch")
    const onPop = () => close.current()
    window.addEventListener("popstate", onPop)
    return () => window.removeEventListener("popstate", onPop)
  }, [])

  // Aceptar ya es decidir: al terminar la intro no se vuelve a preguntar.
  if (intro) return <NanoIntro onDone={onAccept} />

  return createPortal(
    <div role="dialog" aria-label={`Llegaste al nivel ${NANO_UNLOCK_LEVEL}`} className="animate-fade-in fixed inset-0 z-[100] flex flex-col items-center justify-center gap-6 bg-background/95 p-6 text-center backdrop-blur">
      <div className="animate-bubble-pop flex size-24 items-center justify-center rounded-full border-2 border-amber-400 bg-amber-400/15">
        <Crown className="size-12 text-amber-400" />
      </div>
      <div className="space-y-1">
        <div className="text-5xl font-black leading-none">¡Nivel {NANO_UNLOCK_LEVEL}!</div>
        <div className="text-xl font-bold text-amber-400">Llegaste a Leyenda</div>
      </div>
      <p className="max-w-xs text-muted-foreground">Hay alguien que te estaba esperando.</p>
      <div className="w-full max-w-xs space-y-2">
        <Button autoFocus className="h-14 w-full text-lg font-black" onClick={() => setIntro(true)}>
          Acepto el desafío
        </Button>
        <Button variant="ghost" className="w-full text-muted-foreground" onClick={onClose}>
          Ahora no
        </Button>
        <p className="text-xs text-muted-foreground">Si no, te espera al armar una mesa, en Rivales.</p>
      </div>
    </div>,
    document.body,
  )
}
