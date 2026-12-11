// Cuentas para la pestaña Uso (Configuración → Uso, solo admin). Puro,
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

// ── Ficha de una persona ─────────────────────────────────────────────────────

const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"] as const

/** Franjas del día para "suele entrar a la…". */
export const DAY_PARTS = [
  { id: "madrugada", label: "a la madrugada", from: 0, to: 6 },
  { id: "manana", label: "a la mañana", from: 6, to: 12 },
  { id: "tarde", label: "a la tarde", from: 12, to: 19 },
  { id: "noche", label: "a la noche", from: 19, to: 24 },
] as const

export interface VisitRow {
  visit_date: string
  visits: number
  first_at: string
}

export interface VisitSummary {
  /** Primer día con una entrada registrada. */
  firstDate: string | null
  /** Días distintos y entradas en los últimos 30 días (contando hoy). */
  days30: number
  visits30: number
  /** Días de la semana en que más entra (los empatados en el máximo), en orden lunes→domingo. */
  topWeekdays: string[]
  /** Franja del día en que más veces arrancó (hora del celular de quien mira). */
  topDayPart: string | null
}

/**
 * Resumen de las entradas de una persona. `hourOf` pasa un timestamp a la hora
 * local (0–23); se recibe para poder probarlo sin depender del huso horario.
 */
export function summarizeVisits(
  rows: readonly VisitRow[],
  today: string,
  hourOf: (iso: string) => number = (iso) => new Date(iso).getHours(),
): VisitSummary {
  if (rows.length === 0) return { firstDate: null, days30: 0, visits30: 0, topWeekdays: [], topDayPart: null }
  const since = toMs(today) - 29 * DAY_MS
  const dates = new Set<string>()
  const dates30 = new Set<string>()
  let visits30 = 0
  const parts = new Map<string, number>()
  for (const r of rows) {
    dates.add(r.visit_date)
    if (toMs(r.visit_date) >= since && toMs(r.visit_date) <= toMs(today)) {
      dates30.add(r.visit_date)
      visits30 += r.visits
    }
    const h = hourOf(r.first_at)
    const part = DAY_PARTS.find((p) => h >= p.from && h < p.to)
    if (part) parts.set(part.label, (parts.get(part.label) ?? 0) + 1)
  }
  const byWeekday = new Array(7).fill(0)
  for (const d of dates) byWeekday[new Date(toMs(d)).getUTCDay()]++
  const max = Math.max(...byWeekday)
  // Lunes primero, domingo al final.
  const order = [1, 2, 3, 4, 5, 6, 0]
  const topWeekdays = dates.size >= 3 ? order.filter((i) => byWeekday[i] === max).map((i) => WEEKDAYS[i]) : []
  const topDayPart = [...parts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null
  return {
    firstDate: [...dates].sort()[0],
    days30: dates30.size,
    visits30,
    topWeekdays,
    topDayPart,
  }
}

/** "lunes", "lunes y jueves", "lunes, martes y jueves". */
export function joinEs(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? ""
  return `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`
}

/** Porcentaje entero de aciertos, o null si no hizo ninguno. */
export function percent(right: number, total: number): number | null {
  return total > 0 ? Math.round((right / total) * 100) : null
}
