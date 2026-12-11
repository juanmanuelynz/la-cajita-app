import { describe, expect, it } from "vitest"
import { fillDays, lastSeenLabel } from "../lib/usage"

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
