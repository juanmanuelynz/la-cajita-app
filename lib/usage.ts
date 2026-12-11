// Cuentas para la tarjeta "Uso" (Configuración → Ajustes, solo admin). Puro,
// sin base: los datos vienen de getUsage en lib/database.ts.
import type { UsageDay } from "./types"

const DAY_MS = 86_400_000

function toMs(date: string): number {
  return Date.parse(`${date}T00:00:00Z`)
}

/** Todos los días de `from` a `to` (incluidos), con 0 los que no tuvieron entradas. */
export function fillDays(days: UsageDay[], from: string, to: string): UsageDay[] {
  const byDate = new Map(days.map((d) => [d.date, d]))
  const out: UsageDay[] = []
  for (let ms = toMs(from); ms <= toMs(to); ms += DAY_MS) {
    const date = new Date(ms).toISOString().slice(0, 10)
    out.push(byDate.get(date) ?? { date, people: 0, poker: 0, truco: 0 })
  }
  return out
}

/** "hoy", "ayer", "hace 3 días". */
export function lastSeenLabel(lastDate: string, today: string): string {
  const diff = Math.round((toMs(today) - toMs(lastDate)) / DAY_MS)
  if (diff <= 0) return "hoy"
  if (diff === 1) return "ayer"
  return `hace ${diff} días`
}
