"use client"

// Aprender (Poker): lo básico, que vale siempre, y la parte del modo elegido
// arriba de todo en Entrenar, La Cajita (con luz) o Torneo (con ciegas).

import { useEffect, useState, type ReactNode } from "react"
import { LessonsMenu } from "@/components/lessons-menu"
import type { DrillId } from "@/lib/poker/drill-ids"
import { MODES, type PokerMode } from "@/lib/poker/modes"
import type { Variant } from "@/lib/poker/variants"
import { cn } from "@/lib/utils"
import { pokerLessons, type PokerPart } from "./poker-lessons"

const PART_KEY = "la-cajita:poker:aprender"

export function PokerAprender({
  mode,
  picker,
  variant,
  onPractice,
  onFinish,
  onOpenChange,
}: {
  mode: PokerMode
  picker: ReactNode
  variant: Variant
  onPractice: (drill: Exclude<DrillId, "preflopVs">) => void
  /** Al terminar la última lección de La Cajita o de Torneo. */
  onFinish: () => void
  onOpenChange: (open: boolean) => void
}) {
  const parts = pokerLessons({ picker, variant }).filter((p) => p.id === "basico" || p.id === mode)
  /** Lo básico o la parte del modo: al cambiar de modo te quedás en la misma. */
  const [basics, setBasics] = useState(true)
  const id: PokerPart["id"] = basics ? "basico" : mode

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PART_KEY)
      setBasics(saved !== "cajita" && saved !== "torneo")
    } catch {}
  }, [])
  const pick = (next: PokerPart["id"]) => {
    setBasics(next === "basico")
    try {
      localStorage.setItem(PART_KEY, next)
    } catch {}
  }

  const part = parts.find((p) => p.id === id)!
  return (
    <LessonsMenu
      key={id}
      app="poker"
      lessons={part.lessons}
      storageKey="la-cajita:poker:lecciones-leidas"
      backKey="poker-leccion"
      title={part.title}
      subtitle={part.subtitle}
      finish={
        id === "basico" ? { label: `Seguir con ${MODES[mode].label}`, onClick: () => pick(mode) } : { label: "A practicar", onClick: onFinish }
      }
      practice={(i) => {
        const p = part.lessons[i].practice
        return p ? { label: p.label, onClick: () => onPractice(p.drill) } : null
      }}
      onOpenChange={onOpenChange}
      header={
        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Qué querés aprender">
          {parts.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={p.id === id}
              onClick={() => pick(p.id)}
              className={cn(
                "rounded-2xl border-2 px-1.5 py-2.5 text-center transition-colors active:bg-muted",
                p.id === id ? "border-primary bg-primary/10" : "border-border bg-card",
              )}
            >
              <span className="block text-sm font-bold leading-tight">{p.tab}</span>
              <span className="block text-[11px] leading-tight text-muted-foreground">{p.hint}</span>
            </button>
          ))}
        </div>
      }
    />
  )
}
