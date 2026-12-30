import { gridClasses, type HandClass } from "@/lib/poker/preflop"
import { cn } from "@/lib/utils"

/** Grilla 13×13 (9×9 en short): arriba a la derecha las del mismo palo, abajo a la izquierda las de distinto palo. */
export function HandGrid({
  deck,
  inRange,
  highlight,
}: {
  deck: "long" | "short"
  inRange: (h: HandClass) => boolean
  highlight?: HandClass | null
}) {
  const grid = gridClasses(deck)
  return (
    <div
      className="grid gap-px rounded overflow-hidden bg-border"
      style={{ gridTemplateColumns: `repeat(${grid.length}, minmax(0, 1fr))` }}
    >
      {grid.flat().map((h) => (
        <div
          key={h}
          className={cn(
            "aspect-square flex items-center justify-center leading-none font-medium tabular-nums",
            grid.length > 9 ? "text-[8px]" : "text-[10px]",
            inRange(h) ? "bg-emerald-600 text-white" : "bg-muted text-muted-foreground",
            h === highlight && "ring-2 ring-amber-400 ring-inset z-10 font-bold",
          )}
        >
          {h.length === 2 ? h : h.slice(0, 2)}
        </div>
      ))}
    </div>
  )
}
