import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { act, createTable, DEFAULT_CONFIG, startHand } from "../lib/poker/table"
import {
  addHand, adviceFor, compareWithTournaments, handActions, handStats, LEAK_MIN, playStyle, PLAYED_MARGIN, RAISE_MARGIN, referenceFor,
  TYPE_MIN_HANDS, type HandGroup, type HandPlace, type HandStats,
} from "../lib/poker/player-type"
import { PracticeHandSchema } from "../lib/validators"

const place: HandPlace = { kind: "luz", game: "holdem", deck: "long", players: 5 }
const [refPlayed, refRaise] = referenceFor(place)!
const group = (over: Partial<HandGroup>): HandGroup => ({
  ...place, hands: 100, played: 50, left: 50, raises: 50, calls: 50, judgedCalls: 0, badCalls: 0, judgedFolds: 0, badFolds: 0, ...over,
})
/** 1000 manos con esa parte jugada y esa parte apostando. */
const styled = (played: number, raise: number, over: Partial<HandGroup> = {}) =>
  playStyle([group({ hands: 1000, played: played * 1000, left: (1 - played) * 1000, raises: raise * 1000, calls: (1 - raise) * 1000, ...over })])

const table = (n = 3) =>
  createTable(DEFAULT_CONFIG, Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `p${i}` })))

describe("handActions / handStats", () => {
  it("no entrar a la mano (con luz) es dejarla", () => {
    const h = startHand(table(), seededRng(1), undefined, [0]).hand!
    expect(handActions(h, 0)).toEqual({ played: false, raises: 0, calls: 0 })
  })

  it("si nadie apuesta, la mano no cuenta como jugada ni como dejada", () => {
    let t = startHand(table(), seededRng(2))
    while (t.hand!.toAct !== null) t = act(t, { type: "check" })
    expect(handStats(t.hand!, 0, "luz", 200, seededRng(3), 50)).toEqual({
      played: null, raises: 0, calls: 0, judgedCalls: 0, badCalls: 0, judgedFolds: 0, badFolds: 0,
    })
  })

  it("cuenta apuestas, pagos y retiradas, y juzga pagar e irse pero no subir", () => {
    let t = startHand(table(), seededRng(4))
    const bettor = t.hand!.toAct!
    t = act(t, { type: "raise", to: 300 })
    const caller = t.hand!.toAct!
    t = act(t, { type: "call" })
    const folder = t.hand!.toAct!
    t = act(t, { type: "fold" })
    while (t.hand!.toAct !== null) t = act(t, { type: "check" })
    const stats = (seat: number) => handStats(t.hand!, seat, "luz", 200, seededRng(5), 100)
    expect(stats(bettor)).toMatchObject({ played: true, raises: 1, calls: 0, judgedCalls: 0, judgedFolds: 0 })
    expect(stats(caller)).toMatchObject({ played: true, raises: 0, calls: 1, judgedCalls: 1, judgedFolds: 0 })
    expect(stats(folder)).toMatchObject({ played: false, raises: 0, calls: 0, judgedCalls: 0, judgedFolds: 1 })
  })
})

describe("addHand", () => {
  const hand: HandStats = { played: true, raises: 1, calls: 2, judgedCalls: 2, badCalls: 1, judgedFolds: 0, badFolds: 0 }
  it("suma en el grupo de esa mesa sin tocar el original", () => {
    const one = addHand([], place, hand)
    const two = addHand(one, place, { ...hand, played: null })
    expect(one[0]).toMatchObject({ hands: 1, played: 1, calls: 2 })
    expect(two).toHaveLength(1)
    expect(two[0]).toMatchObject({ hands: 2, played: 1, left: 0, calls: 4, badCalls: 2 })
    expect(addHand(two, { ...place, players: 4 }, hand)).toHaveLength(2)
  })
})

describe("playStyle", () => {
  it("hay referencia para todas las mesas, y con más jugadores usa la última", () => {
    for (const kind of ["luz", "ciegas"] as const)
      for (const game of ["holdem", "omaha", "manhattan"] as const)
        for (const deck of ["long", "short"] as const)
          for (let players = 2; players <= 8; players++) {
            const r = referenceFor({ kind, game, deck, players })!
            expect(r.every((x) => x > 0 && x <= 1)).toBe(true)
          }
  })

  it("los cuatro tipos", () => {
    const many = refPlayed + PLAYED_MARGIN + 0.05
    const passive = refRaise - RAISE_MARGIN - 0.05
    expect(styled(refPlayed, refRaise).type).toBe("solido")
    expect(styled(refPlayed, passive).type).toBe("roca")
    expect(styled(many, refRaise).type).toBe("agresivo")
    expect(styled(many, passive).type).toBe("pagador")
  })

  it("sin el mínimo de manos no hay tipo, y las de torneo no cuentan para el tipo", () => {
    expect(playStyle([group({ hands: TYPE_MIN_HANDS - 1 })]).type).toBeNull()
    expect(playStyle([group({ kind: "torneo", hands: 500 })])).toMatchObject({ type: null, hands: 0 })
    expect(playStyle([])).toMatchObject({ type: null, leak: null, hands: 0 })
  })

  it("el error sale con suficientes decisiones, también de las mesas de torneo", () => {
    const t = { kind: "torneo" as const }
    expect(playStyle([group({ ...t, judgedCalls: LEAK_MIN, badCalls: LEAK_MIN })]).leak).toBe("pagaDeMas")
    expect(playStyle([group({ ...t, judgedCalls: LEAK_MIN - 1, badCalls: LEAK_MIN - 1 })]).leak).toBeNull()
    expect(playStyle([group({ ...t, judgedFolds: LEAK_MIN, badFolds: LEAK_MIN, judgedCalls: 40, badCalls: 1 })]).leak).toBe("seVaDeMas")
  })
})

describe("qué practicar", () => {
  it("el error medido va antes que el tipo, y la pista de los torneos solo sin tipo", () => {
    const leaky = styled(refPlayed, refRaise, { judgedCalls: 100, badCalls: 80 })
    expect(adviceFor(leaky, "alto").text).toContain("80 de las 100")
    expect(adviceFor(styled(refPlayed, refRaise), "alto").drills).toEqual([])
    expect(adviceFor(playStyle([]), "alto").drills).toContain("potOdds")
    expect(adviceFor(playStyle([]), null).drills).toEqual([])
  })

  it("compara con los torneos solo si hay algo claro", () => {
    const solid = styled(refPlayed, refRaise)
    expect(compareWithTournaments(solid, "alto")).toMatch(/^No coinciden/)
    expect(compareWithTournaments(solid, "bajo")).toMatch(/^Coinciden/)
    expect(compareWithTournaments(solid, "medio")).toBeNull()
    expect(compareWithTournaments(playStyle([]), "alto")).toBeNull()
  })
})

it("la validación no acepta más errores que decisiones", () => {
  const id = "11111111-1111-4111-8111-111111111111"
  const ok = { id, playerId: id, ...place, played: null, raises: 0, calls: 0, judgedCalls: 1, badCalls: 1, judgedFolds: 0, badFolds: 0, localDate: "2026-12-29" }
  expect(PracticeHandSchema.safeParse(ok).success).toBe(true)
  expect(PracticeHandSchema.safeParse({ ...ok, badCalls: 2 }).success).toBe(false)
})
