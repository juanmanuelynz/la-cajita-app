import { describe, expect, it } from "vitest"
import { fillDays, joinEs, lastSeenLabel, percent, summarizeVisits } from "../lib/usage"

describe("fillDays", () => {
  it("completa con ceros los días sin entradas, incluyendo los extremos", () => {
    const days = fillDays([{ date: "2026-12-02", people: 3, poker: 2, truco: 1 }], "2026-11-30", "2026-12-03")
    expect(days.map((d) => d.date)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03"])
    expect(days.map((d) => d.people)).toEqual([0, 0, 3, 0])
    expect(days[2]).toEqual({ date: "2026-12-02", people: 3, poker: 2, truco: 1 })
  })

  it("un solo día", () => {
    expect(fillDays([], "2026-12-11", "2026-12-11")).toHaveLength(1)
  })
})

describe("lastSeenLabel", () => {
  it("hoy, ayer y hace N días", () => {
    expect(lastSeenLabel("2026-12-11", "2026-12-11")).toBe("hoy")
    expect(lastSeenLabel("2026-12-10", "2026-12-11")).toBe("ayer")
    expect(lastSeenLabel("2026-11-28", "2026-12-11")).toBe("hace 13 días")
  })
})

describe("summarizeVisits", () => {
  // Las horas se pasan directo en first_at como "H" para no depender del huso.
  const hourOf = (iso: string) => Number(iso)
  const row = (visit_date: string, visits: number, hour: number) => ({ visit_date, visits, first_at: String(hour) })

  it("sin entradas", () => {
    expect(summarizeVisits([], "2026-12-11", hourOf)).toEqual({
      firstDate: null,
      days30: 0,
      visits30: 0,
      topWeekdays: [],
      topDayPart: null,
    })
  })

  it("cuenta 30 días, primer día, día de la semana y franja", () => {
    const rows = [
      row("2026-12-11", 2, 21), // viernes
      row("2026-12-11", 1, 22), // misma fecha, otra app
      row("2026-12-04", 1, 20), // viernes
      row("2026-12-01", 3, 10), // martes
      row("2026-11-01", 5, 21), // domingo, fuera de los 30 días
    ]
    const s = summarizeVisits(rows, "2026-12-11", hourOf)
    expect(s.firstDate).toBe("2026-11-01")
    expect(s.days30).toBe(3)
    expect(s.visits30).toBe(7)
    expect(s.topWeekdays).toEqual(["viernes"])
    expect(s.topDayPart).toBe("a la noche")
  })

  it("con menos de 3 días no dice qué día suele entrar", () => {
    expect(summarizeVisits([row("2026-12-11", 1, 9)], "2026-12-11", hourOf).topWeekdays).toEqual([])
  })
})

describe("joinEs y percent", () => {
  it("une en castellano", () => {
    expect(joinEs(["lunes"])).toBe("lunes")
    expect(joinEs(["lunes", "jueves"])).toBe("lunes y jueves")
    expect(joinEs(["lunes", "martes", "jueves"])).toBe("lunes, martes y jueves")
  })
  it("porcentaje", () => {
    expect(percent(0, 0)).toBeNull()
    expect(percent(2, 3)).toBe(67)
  })
})
