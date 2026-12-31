"use client"

// Al llegar al nivel 9 de Entrenar (Leyenda): el aviso, la intro de Nano y el
// botón para desafiarlo. Sale una vez por persona en cada celular. Antes de
// eso Nano no se menciona en ningún lado: es una sorpresa.

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { Crown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { NANO_NAME } from "@/lib/poker/bot"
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
  table,
  onChallenge,
  onClose,
}: {
  /** A qué mesa se sienta; null si las dos están ocupadas con una sin terminar. */
  table: string | null
  onChallenge: () => void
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

  if (intro)
    return (
      <NanoIntro
        onDone={onClose}
        actions={
          <div className="space-y-1 text-center">
            {table ? (
              <>
                <Button className="h-12 w-full text-lg font-black" onClick={onChallenge}>
                  Desafiar a {NANO_NAME}
                </Button>
                <Button variant="ghost" className="w-full text-white/80 hover:bg-white/10 hover:text-white" onClick={onClose}>
                  Ahora no
                </Button>
                <p className="text-xs text-white/60">{table}. Si no, lo encontrás al armar una mesa.</p>
              </>
            ) : (
              <>
                <p className="text-sm text-white/90">Tenés mesas sin terminar. Cuando cierres una, lo encontrás al armar la próxima, en Rivales.</p>
                <Button className="h-12 w-full font-bold" onClick={onClose}>
                  Entendido
                </Button>
              </>
            )}
          </div>
        }
      />
    )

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
      <Button autoFocus className="h-14 w-full max-w-xs text-lg font-black" onClick={() => setIntro(true)}>
        Acepto el desafío
      </Button>
    </div>,
    document.body,
  )
}
