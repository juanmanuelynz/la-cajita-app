import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { HIDDEN_DRILLS } from "../lib/poker/drill-ids"
import { filterLabel, matches, MIXED, MODES, modeVariants, pickVariant, POKER_MODES, validFilter } from "../lib/poker/modes"
import { MENU_DRILLS, quickSession } from "../lib/poker/training"

const key = (v: { game: string; deck: string }) => `${v.game}:${v.deck}`

describe("La Cajita y Torneo", () => {
  it("La Cajita: los tres juegos; Torneo: Hold'em y Omaha. Los dos en Long y Short", () => {
    expect(new Set(modeVariants("cajita").map(key)).size).toBe(6)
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
