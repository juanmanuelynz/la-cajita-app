import { Star } from "lucide-react"
import { MASTERY, isMastered } from "@/lib/poker/training"
import { cn } from "@/lib/utils"

type Tally = { right: number; total: number } | null | undefined

/** Etiqueta dorada "★ Dominado" en la línea de abajo de un ejercicio (Entrenar y Truco → Practicar). */
export function MasteryBadge({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-0.5 rounded-full bg-amber-400 py-[3px] pl-1 pr-1.5 text-[9px] font-black uppercase leading-none tracking-wide text-black",
        className,
      )}
    >
      <Star className="h-3 w-3 fill-black" /> Dominado
    </span>
  )
}

/**
 * Qué falta para dominar el ejercicio, o null si todavía no lo jugó (vacío si
 * ya lo domina: la etiqueta lo dice y no entra nada más al lado).
 * Así se entiende de dónde sale la estrella antes de tenerla.
 */
export function masteryLine(t: Tally): string | null {
  if (!t?.total) return null
  if (isMastered(t)) return ""
  if (t.total < MASTERY.min) return `${t.total} de ${MASTERY.min} para dominar`
  return `Para dominar: ${MASTERY.ratio * 100}%`
}

/** Explicación de la estrella, debajo de los ejercicios. */
export function MasteryLegend() {
  return (
    <p className="flex items-center justify-center gap-1.5 px-2 text-center text-[11px] text-muted-foreground">
      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-amber-400">
        <Star className="h-2.5 w-2.5 fill-black text-black" />
      </span>
      Dominado: {MASTERY.min} respuestas o más con {MASTERY.ratio * 100}% de aciertos o más
    </p>
  )
}
