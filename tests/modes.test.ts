import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { HIDDEN_DRILLS } from "../lib/poker/drill-ids"
import { filterLabel, fixFilter, matches, MIXED, MODES, modeVariants, pickVariant, POKER_MODES, validFilter } from "../lib/poker/modes"
import { dailyChallenge, MENU_DRILLS, quickSession, weakSpots } from "../lib/poker/training"
import { isOffered } from "../lib/poker/variants"

const key = (v: { game: string; deck: string }) => `${v.game}:${v.deck}`

describe("La Cajita y Torneo", () => {
  it("La Cajita: los tres juegos (Manhattan solo Long); Torneo: Hold'em y Omaha", () => {
    expect(modeVariants("cajita").map(key).sort()).toEqual(["holdem:long", "holdem:short", "manhattan:long", "omaha:long", "omaha:short"])
    expect(modeVariants("torneo").map(key).sort()).toEqual(["holdem:long", "holdem:short", "omaha:long", "omaha:short"])
  })

  it("en la mesa nunca se repite el juego dos vueltas seguidas", () => {
    const vs = modeVariants("cajita")
    vs.forEach((v, i) => expect(v.game).not.toBe(vs[(i + 1) % vs.length].game))
  })

  it("el filtro deja solo lo elegido", () => {
    expect(modeVariants("cajita", { game: "omaha", deck: "mix" }).map(key).sort()).toEqual(["omaha:long", "omaha:short"])
    expect(modeVariants("torneo", { game: "holdem", deck: "short" }).map(key)).toEqual(["holdem:short"])
    const rng = seededRng(1)
    const f = { game: "mix", deck: "short" } as const
    for (let i = 0; i < 50; i++) expect(matches(pickVariant("cajita", f, rng), f)).toBe(true)
    // Objeto nuevo cada vez: si no, el ejercicio no arma otra pregunta.
    const one = { game: "omaha", deck: "long" } as const
    expect(pickVariant("torneo", one)).not.toBe(pickVariant("torneo", one))
  })

  it("un filtro guardado que no va en el modo se ignora", () => {
    expect(validFilter("torneo", { game: "manhattan", deck: "short" })).toEqual({ game: "mix", deck: "short" })
    expect(validFilter("cajita", null)).toEqual(MIXED)
    expect(validFilter("cajita", { game: "x", deck: 3 })).toEqual(MIXED)
  })

  it("Manhattan Short ya no se ofrece: un filtro guardado así queda en Manhattan", () => {
    const f = validFilter("cajita", { game: "manhattan", deck: "short" })
    expect(f).toEqual({ game: "manhattan", deck: "mix" })
    expect(modeVariants("cajita", f).map(key)).toEqual(["manhattan:long"])
    for (const game of ["mix", "holdem", "omaha", "manhattan"] as const)
      for (const deck of ["mix", "long", "short"] as const) expect(modeVariants("cajita", fixFilter({ game, deck })).length).toBeGreaterThan(0)
  })

  it("ni sale en el Desafío (desde el 31/12/2026) ni en lo que más fallás", () => {
    let manhattan = 0
    for (let d = 0; d < 20; d++) {
      const date = new Date(Date.UTC(2026, 11, 31 + d)).toISOString().slice(0, 10)
      for (const q of dailyChallenge(date)) {
        expect(isOffered(q.variant)).toBe(true)
        if (q.variant.game === "manhattan") manhattan++
      }
    }
    expect(manhattan).toBeGreaterThan(0)
    expect(weakSpots({ "outs:manhattan:short": { right: 0, total: 50 } })).toEqual([])
    expect(weakSpots({ "outs:manhattan:long": { right: 0, total: 50 } })).toHaveLength(1)
  })

  it("nombres del filtro", () => {
    expect(filterLabel(MIXED)).toBe("Mezclado")
    expect(filterLabel({ game: "omaha", deck: "mix" })).toBe("Omaha")
    expect(filterLabel({ game: "omaha", deck: "short" })).toBe("Omaha · Short")
  })

  it("entre los dos modos está todo el menú, y nada escondido", () => {
    const all = new Set(POKER_MODES.flatMap((m) => MODES[m].drills))
    expect([...all].sort()).toEqual([...MENU_DRILLS].sort())
    for (const d of all) expect(HIDDEN_DRILLS).not.toContain(d)
  })

  it("Entrenar ahora sale solo con ejercicios y juegos del modo", () => {
    for (const mode of POKER_MODES) {
      const allowed = new Set(modeVariants(mode).map(key))
      for (let seed = 1; seed <= 4; seed++) {
        for (const q of quickSession(mode, seededRng(seed))) {
          expect(MODES[mode].drills).toContain(q.drill)
          expect(allowed).toContain(key(q.variant))
        }
      }
    }
  })
})
