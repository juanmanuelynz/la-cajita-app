// "Quedan los últimos 20": torneo con varias mesas a la vez.
import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { botAct, makeBots } from "../lib/poker/bot"
import { dealTo, fieldStacks, newField, nextRound, playersLeft, roundDone, settleRound, standings, stepOther, type FieldStacks } from "../lib/poker/field"
import { DEFAULT_CONFIG, maxSeats, type TableConfig, type TableState } from "../lib/poker/table"
import { GG_PLO_HYPER } from "../lib/poker/tournament"
import type { Variant } from "../lib/poker/variants"

const L = GG_PLO_HYPER.levels
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
const config = (level: number, variants: Variant[]): TableConfig => ({
  ...DEFAULT_CONFIG,
  structure: "ciegas",
  unit: "fichas",
  chip: 1,
  cajita: 10_000,
  blinds: { small: L[level].small, big: L[level].big },
  ante: L[level].ante,
  betStep: L[level].small,
  variants,
})

describe("Últimos 20: fichas de arranque", () => {
  const ok = (f: FieldStacks) => {
    const r = fieldStacks(f, 500)
    if ("error" in r) throw new Error(r.error)
    return r.stacks
  }

  it("respeta el promedio, el primero, el último y las tuyas", () => {
    const base = { left: 20, average: 70_000, first: 210_000, last: 17_500 }
    for (const own of [17_500, 40_000, 70_000, 150_000, 210_000]) {
      const s = ok({ ...base, own })
      expect(s).toHaveLength(20)
      expect(s[0]).toBe(own)
      expect(Math.max(...s)).toBe(210_000)
      expect(Math.min(...s)).toBe(17_500)
      expect(sum(s)).toBe(70_000 * 20)
      expect(s.every((x) => x % 500 === 0)).toBe(true)
    }
  })

  it("aguanta casos raros: todos iguales, pocos jugadores y promedios al límite", () => {
    expect(new Set(ok({ left: 12, average: 5_000, first: 5_000, last: 5_000, own: 5_000 }))).toEqual(new Set([5_000]))
    const rng = seededRng(5)
    let good = 0
    for (let k = 0; k < 3_000; k++) {
      const pick = (a: number, b: number) => (a + Math.floor(rng() * (b - a + 1))) * 500
      const last = pick(1, 100)
      const first = last + pick(0, 400)
      const f = { left: 9 + Math.floor(rng() * 42), last, first, average: pick(last / 500, first / 500), own: pick(last / 500, first / 500) }
      const r = fieldStacks(f, 500)
      if ("error" in r) continue
      good++
      expect(sum(r.stacks)).toBe(f.average * f.left)
      expect(r.stacks).toHaveLength(f.left)
      expect(Math.max(...r.stacks)).toBe(first)
      expect(Math.min(...r.stacks)).toBe(last)
    }
    expect(good).toBeGreaterThan(2_000)
  })

  it("si no hay forma, lo dice", () => {
    expect(fieldStacks({ left: 20, average: 70_000, first: 60_000, last: 10_000, own: 20_000 }, 500)).toHaveProperty("error")
    expect(fieldStacks({ left: 20, average: 70_000, first: 200_000, last: 10_000, own: 5_000 }, 500)).toHaveProperty("error")
    expect(fieldStacks({ left: 20, average: 99_000, first: 100_000, last: 10_000, own: 10_000 }, 500)).toHaveProperty("error")
  })
})

/** Juega el torneo entero (a vos también te juega un bot) y devuelve cómo terminó. */
function playOut(seed: number, variants: Variant[], total: number, level = 24) {
  const rng = seededRng(seed)
  const cap = Math.min(...variants.map((v) => maxSeats(v)))
  const avg = L[level].big * 6
  const stacks = fieldStacks({ left: total, average: avg, first: avg * 3, last: avg / 4, own: avg }, 500)
  if ("error" in stacks) throw new Error(stacks.error)
  const players = [{ id: "vos", name: "Vos" }, ...makeBots("facil", total - 1, false, rng, "mezcla")]
  let { hero, field } = newField(config(level, variants), players, stacks.stacks, cap, rng)
  const chips = avg * total
  const finish = (t: TableState) => {
    while (t.hand!.toAct !== null) t = botAct(t, rng, 30).table
    return t
  }
  let final = false
  for (let round = 0; round < 800; round++) {
    ;({ hero, field } = nextRound(hero, field, L[Math.min(27, level + Math.floor(round / 3))], rng))
    // Emparejadas, ninguna de más, y vos siempre en tu silla.
    const sizes = [hero, ...field.others].map((t) => t.seats.length)
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThan(2)
    expect(sizes.length).toBe(Math.ceil(playersLeft(field) / cap))
    expect(sum(sizes)).toBe(playersLeft(field))
    expect(hero.seats[0].id).toBe("vos")
    if (field.news?.includes("Mesa final")) {
      expect(final).toBe(false)
      final = true
    }
    hero = finish(dealTo(hero, cap, rng))
    expect(roundDone(hero, field)).toBe(field.others.length === 0)
    field = { ...field, others: field.others.map((t) => { while (t.hand!.toAct !== null) t = stepOther(t, rng); return t }) }
    const r = settleRound(hero, field)
    ;({ hero, field } = r)
    // Cerrar dos veces la misma mano no cambia nada.
    expect(settleRound(hero, field).field).toBe(field)
    expect(sum(standings(hero, field).map((x) => x.chips))).toBe(chips)
    if (r.heroPlace !== null) return { field, hero, place: r.heroPlace, final, total }
  }
  throw new Error("no terminó")
}

describe("Últimos 20: el torneo", () => {
  it.each([
    ["Hold'em Long, 20", [{ game: "holdem", deck: "long" }], 20, [1, 2, 3, 4]],
    ["Omaha Short, 15", [{ game: "omaha", deck: "short" }], 15, [1, 2]],
    ["rotando, 9", [{ game: "holdem", deck: "long" }, { game: "omaha", deck: "long" }], 9, [1, 2, 3]],
  ] as [string, Variant[], number, number[]][])("%s: no se pierden fichas ni puestos", (_, variants, total, seeds) => {
    for (const seed of seeds) {
      const r = playOut(seed, variants, total)
      // Los que cayeron tienen los puestos de abajo, sin repetir ni saltear.
      const from = r.place === 1 ? 2 : Math.min(...r.field.out.map((o) => o.place))
      expect(r.field.out.map((o) => o.place).sort((a, b) => a - b)).toEqual(Array.from({ length: total - from + 1 }, (_, i) => from + i))
      expect(r.place).toBeGreaterThanOrEqual(1)
      if (r.place === 1) {
        expect(r.final).toBe(true)
        expect(standings(r.hero, r.field)).toHaveLength(1)
      }
      const names = [...r.field.out.map((o) => o.name), ...standings(r.hero, r.field).map((x) => x.name)]
      expect(new Set(names).size).toBe(total)
    }
  }, 60_000)

  it("si caen varios en la misma mano en distintas mesas, queda mejor el que tenía más", () => {
    const rng = seededRng(2)
    const players = [{ id: "vos", name: "Vos" }, ...makeBots("facil", 9, false, rng, "mezcla")]
    let { hero, field } = newField(config(0, [{ game: "holdem", deck: "long" }]), players, Array(10).fill(10_000), 5, rng)
    ;({ hero, field } = nextRound(hero, field, L[0], rng))
    hero = dealTo(hero, 5, rng)
    const kill = (t: TableState, seat: number, had: number) => {
      t.hand!.toAct = null
      t.hand!.result = { showdown: true, pots: [], won: {}, handNames: {} }
      t.hand!.players.find((p) => p.seat === seat)!.committed = had
      t.seats[seat].stack = 0
    }
    kill(hero, 0, 3_000)
    kill(field.others[0], 1, 9_000)
    const r = settleRound(hero, field)
    expect(r.heroPlace).toBe(10)
    expect(r.field.out.map((o) => o.place)).toEqual([9, 10])
    expect(r.field.outElsewhere).toBe(1)
  })
})
