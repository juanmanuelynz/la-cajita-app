import { describe, expect, it } from "vitest"
import { BUBBLE_FIELDS, bubbleOutcomes, callsWith, callShare, makeBubble, pushEquity, START_CHIPS } from "../lib/poker/bubble"
import { PUSH_EQUITY } from "../lib/poker/bubble-data"
import { parseCards as P, seededRng } from "../lib/poker/cards"
import { equityMonteCarlo } from "../lib/poker/equity"
import { icm, neededEquity, riskPremium } from "../lib/poker/icm"
import { gridClasses } from "../lib/poker/preflop"

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)

describe("ICM: los ejemplos publicados", () => {
  it("PokerStrategy: cinco jugadores, premios 45/27/18", () => {
    const v = icm([1000, 3500, 3000, 1500, 4500], [45, 27, 18])
    ;[8.17, 22.87, 20.7, 11.84, 26.42].forEach((x, i) => expect(v[i]).toBeCloseTo(x, 1))
    expect(sum(v)).toBeCloseTo(90)
  })
  it("PokerStrategy: cuánta ventaja extra necesita cada uno contra cada uno (18 jugadores, quedan 5)", () => {
    const published = [
      [null, 6.8, 10.0, 11.6, 12.8],
      [5.4, null, 14.4, 16.3, 17.9],
      [4.7, 8.0, null, 21.2, 23.1],
      [3.8, 6.2, 12.9, null, 25.9],
      [2.9, 4.6, 8.7, 14.6, null],
    ]
    published.forEach((row, i) =>
      row.forEach((x, j) => {
        if (x !== null) expect(Math.abs(riskPremium([2000, 3000, 5000, 7000, 10000], [40, 30, 20, 10], i, j) * 100 - x)).toBeLessThan(0.15)
      }),
    )
  })
  it("GTO Wizard: 500, 300 y 200 fichas, premios 70/30 (el ejemplo de la lección)", () => {
    const now = icm([500, 300, 200], [70, 30])[2]
    const win = icm([300, 300, 400], [70, 30])[2]
    const fold = icm([550, 300, 150], [70, 30])[2]
    expect(now).toBeCloseTo(22.57, 1)
    expect(win).toBeCloseTo(38.29, 1)
    expect(win - now).toBeCloseTo(15.72, 1)
    expect(fold).toBeCloseTo(17.93, 1)
    expect(Math.round(neededEquity(fold, win, 0) * 100)).toBe(47)
    expect(Math.round((150 / 400) * 100)).toBe(38)
  })
  it("casos de borde: sin fichas no cobra, y con todos parejos cobran igual", () => {
    expect(icm([0, 100, 100], [70, 30])).toEqual([0, 50, 50])
    icm([1, 1, 1, 1], [50, 30, 20]).forEach((x) => expect(x).toBeCloseTo(25))
  })
})

describe("La burbuja", () => {
  it("falta justo uno para cobrar y se reparten todos los premios", () => {
    for (const f of BUBBLE_FIELDS) {
      expect(f.seats.length).toBe(f.prizes.length + 1)
      expect(sum(f.prizes)).toBe(100)
      expect(f.seats.at(-1)).toBe("BB")
    }
  })
  it("un caso hecho a mano: fichas en juego y pozo", () => {
    // Todos ponen 50; la chica 300 y vos 600. El botón (3.600) va all-in; tenés 5.000.
    const spot = { field: BUBBLE_FIELDS[0], stacks: [9000, 6000, 3600, 3400, 5000], shover: 2 }
    const o = bubbleOutcomes(spot)
    expect(o.toCall).toBe(2950)
    expect(o.pot).toBe(250 + 300 + 600 + 3550)
    expect(o.fold).toEqual([8950, 5950, 3550 + 1150, 3050, 4350])
    expect(o.win).toEqual([8950, 5950, 0, 3050, 9050])
    expect(o.lose).toEqual([8950, 5950, 7650, 3050, 1400])
  })
  it("las fichas no aparecen ni desaparecen, y por fichas es lo que hay que poner sobre el pozo", () => {
    const rng = seededRng(3)
    for (let i = 0; i < 300; i++) {
      const d = makeBubble(rng)
      const total = d.field.players * START_CHIPS
      const o = bubbleOutcomes(d)
      for (const s of [d.stacks, o.fold, o.win, o.lose]) {
        expect(sum(s)).toBe(total)
        expect(Math.min(...s)).toBeGreaterThanOrEqual(0)
      }
      expect(d.needChips).toBeCloseTo(d.toCall / (d.pot + d.toCall))
      // Nunca hace falta menos por los premios que por las fichas.
      expect(d.needPrizes).toBeGreaterThan(d.needChips)
      expect(callShare(d, "prizes")).toBeLessThanOrEqual(callShare(d, "chips"))
      expect(d.call).toBe(callsWith(d.hand, d, "prizes"))
      expect(d.bigs).toBeGreaterThanOrEqual(4)
      expect(d.bigs).toBeLessThan(14)
    }
  })
  it("salen las tres situaciones y casi ninguna dudosa", () => {
    const rng = seededRng(9)
    const n = { trap: 0, call: 0, fold: 0 }
    let close = 0
    for (let i = 0; i < 600; i++) {
      const d = makeBubble(rng)
      n[d.case]++
      if (d.close) close++
    }
    expect(n.trap).toBeGreaterThan(200)
    expect(n.call).toBeGreaterThan(130)
    expect(n.fold).toBeGreaterThan(80)
    expect(close).toBeLessThan(12)
  })
  it("mismo caso, misma semilla", () => {
    expect(makeBubble(seededRng(5))).toEqual(makeBubble(seededRng(5)))
  })
  it("los números de la lección: con 7.000, 54 contra 2.000 y 76 contra 10.000", () => {
    const need = (j: number) => Math.round((0.5 + riskPremium([2000, 3000, 5000, 7000, 10000], [40, 30, 20, 10], 3, j)) * 100)
    expect([need(0), need(4)]).toEqual([54, 76])
  })
})

describe("Las chances contra cada all-in", () => {
  it("están las 169 manos, y AA es siempre la mejor", () => {
    const all = gridClasses("long").flat()
    expect(Object.keys(PUSH_EQUITY).sort()).toEqual([...all].sort())
    for (const h of all) {
      expect(PUSH_EQUITY[h]).toHaveLength(30)
      if (h !== "AA") PUSH_EQUITY[h].forEach((x, i) => expect(x).toBeLessThan(PUSH_EQUITY.AA[i]))
    }
  })
  it("con muy pocas ciegas la chica va con casi todo: se parece a una mano al azar", () => {
    const rng = seededRng(2)
    const vsRandom = (hole: string) => {
      let eq = 0
      for (let i = 0; i < 4000; i++) {
        const used = P(hole)
        const v: number[] = []
        while (v.length < 2) {
          const c = Math.floor(rng() * 52)
          if (!used.includes(c) && !v.includes(c)) v.push(c)
        }
        eq += equityMonteCarlo([used, v], [], { game: "holdem", deck: "long" }, 1, rng).equity[0]
      }
      return eq / 4000
    }
    expect(Math.abs(pushEquity("AA", "SB", 4) - vsRandom("As Ah"))).toBeLessThan(0.05)
    expect(Math.abs(pushEquity("QQ", "SB", 4) - vsRandom("Qs Qh"))).toBeLessThan(0.06)
  })
})
