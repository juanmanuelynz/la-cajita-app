import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { gridClasses } from "../lib/poker/preflop"
import { makeTourney, TOURNEY_SEATS, tourneyLimit, tourneyPercent, tourneyPlays, type TourneyGroup } from "../lib/poker/tourney"
import { PUSH_CHARTS, RAISE_CHARTS } from "../lib/poker/tourney-data"

const GROUPS: TourneyGroup[] = ["EP", "MP", "CO", "BU", "SB"]

describe("Posiciones en torneo (tablas de PokerStrategy)", () => {
  it("las diez tablas están completas: 13×13, solo grupos que existen", () => {
    for (const g of GROUPS) {
      for (const [rows, ok] of [[PUSH_CHARTS[g], /^[1-6.]{13}$/], [RAISE_CHARTS[g], /^[1-3.]{13}$/]] as const) {
        expect(rows).toHaveLength(13)
        for (const r of rows) expect(r).toMatch(ok)
      }
    }
  })

  it("casillas miradas a mano en las tablas de la fuente", () => {
    expect(tourneyLimit("push", "EP", "ATs")).toBe(14)
    expect(tourneyLimit("push", "EP", "A9s")).toBe(12)
    expect(tourneyLimit("push", "EP", "KQo")).toBe(10)
    expect(tourneyLimit("push", "EP", "KJo")).toBe(8)
    expect(tourneyLimit("push", "EP", "22")).toBe(6)
    expect(tourneyLimit("push", "EP", "A7o")).toBe(5)
    expect(tourneyLimit("push", "EP", "K9o")).toBe(null)
    expect(tourneyLimit("push", "SB", "72o")).toBe(null)
    expect(tourneyLimit("push", "SB", "T2s")).toBe(8)
    expect(tourneyLimit("push", "BU", "A2o")).toBe(14)
    expect(tourneyLimit("raise", "EP", "KJs")).toBe(20)
    expect(tourneyLimit("raise", "EP", "22")).toBe(25)
    expect(tourneyLimit("raise", "BU", "K5o")).toBe(25)
    expect(tourneyLimit("raise", "SB", "K2s")).toBe(20)
  })

  it("los límites son 'menos de' y 'más de', sin incluir el número", () => {
    expect([12, 11].map((s) => tourneyPlays("push", "EP", "A9s", s))).toEqual([false, true])
    expect([20, 21].map((s) => tourneyPlays("raise", "EP", "KJs", s))).toEqual([false, true])
  })

  it("cuanto más tarde hablás, más manos; y con menos ciegas, más all-in", () => {
    for (const [mode, stacks] of [["push", [13, 11, 9, 7, 5, 4]], ["raise", [15, 21, 26]]] as const) {
      for (const s of stacks) {
        const p = GROUPS.map((g) => tourneyPercent(mode, g, s))
        expect(p).toEqual([...p].sort((a, b) => a - b))
      }
      for (const g of GROUPS) {
        const p = stacks.map((s) => tourneyPercent(mode, g, s))
        expect(p).toEqual([...p].sort((a, b) => a - b))
      }
    }
  })

  it("la mejor mano se juega siempre y cada ejercicio es coherente", () => {
    const all = gridClasses("long").flat()
    for (let i = 1; i <= 300; i++) {
      const d = makeTourney(seededRng(i))
      expect(all).toContain(d.hand)
      expect(TOURNEY_SEATS[d.table]).toContainEqual({ pos: d.pos, group: d.group })
      expect(d.mode === "push" ? d.stack >= 4 && d.stack <= 13 : d.stack >= 15 && d.stack <= 40).toBe(true)
      expect(d.play).toBe(tourneyPlays(d.mode, d.group, d.hand, d.stack))
      expect(tourneyPlays(d.mode, d.group, "AA", d.stack)).toBe(true)
    }
  })

  it("Entrenar ahora y Lo que más fallás usan la de torneo", async () => {
    const { practiceSession, quickSession } = await import("../lib/poker/training")
    const spot = { drill: "preflop" as const, variant: { game: "holdem", deck: "long" } as const, right: 1, total: 20, miss: 0.95 }
    for (const q of practiceSession([spot], seededRng(1))) expect(q.data.kind).toBe("tourney")
    const quick = [1, 2, 3].flatMap((s) => quickSession("torneo", seededRng(s))).filter((q) => q.drill === "preflop")
    expect(quick.length).toBeGreaterThan(0)
    for (const q of quick) expect(q.data.kind).toBe("tourney")
  })
})

describe("Lecciones de Aprender", () => {
  it("cada lección tiene un id único: con eso se guarda lo leído", () => {
    // Se lee el archivo: vitest no compila el JSX de los componentes.
    const src = readFileSync(new URL("../components/training/poker-lessons.tsx", import.meta.url), "utf8")
    const ids = [...src.matchAll(/^ +id: (\d+),$/gm)].map((m) => Number(m[1]))
    expect(ids).toHaveLength(19)
    expect(new Set(ids).size).toBe(ids.length)
    // El 10 no se usó; el próximo es 20.
    expect(Math.max(...ids)).toBe(19)
  })
})
