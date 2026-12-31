import { describe, expect, it } from "vitest"
import { BUBBLE_FIELDS, bubbleOutcomes, callsWith, callShare, makeBubble, pushEquity, START_CHIPS } from "../lib/poker/bubble"
import { PUSH_EQUITY } from "../lib/poker/bubble-data"
import { parseCards as P, seededRng } from "../lib/poker/cards"
import { equityMonteCarlo } from "../lib/poker/equity"
import { PRIZES, prizeOf, prizeTableFor } from "../lib/poker/payouts"
import { BEHIND_EXTRA, CALL_STAGES, callMath, makeCallShove } from "../lib/poker/call-shove"
import { tourneyPercent } from "../lib/poker/tourney"
import { icm, icmOne, neededEquity, riskPremium } from "../lib/poker/icm"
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
  it("la cuenta para muchos jugadores da lo mismo que la exacta", () => {
    const rng = seededRng(8)
    for (let k = 0; k < 60; k++) {
      const stacks = Array.from({ length: 2 + Math.floor(rng() * 8) }, () => Math.round(50 + rng() ** 3 * 50000))
      const prizes = PRIZES[45].slice(0, 1 + Math.floor(rng() * stacks.length))
      icm(stacks, prizes).forEach((x, i) => expect(icmOne(stacks, prizes, i)).toBeCloseTo(x, 6))
    }
    const many = Array.from({ length: 50 }, () => 1000 + rng() * 20000)
    expect(sum(many.map((_, i) => icmOne(many, PRIZES[180], i)))).toBeCloseTo(100, 6)
  })
  it("sin fichas se cobra el puesto que sigue a los que quedan", () => {
    expect(icmOne([0, 5, 5], [50, 30, 20], 0)).toBe(20)
    expect(icmOne([0, 5, 5], [70, 30], 0)).toBe(0)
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

describe("Premios de las mesas de torneo", () => {
  it("la tabla más grande en la que todavía falta que se vaya alguien", () => {
    expect([20, 19, 18, 13, 12, 9, 8, 7, 6, 5, 4, 3, 2, 50].map(prizeTableFor)).toEqual([180, 180, 90, 90, 45, 45, 45, 27, 27, 18, 9, 9, 9, 180])
    for (let left = 4; left <= 50; left++) expect(PRIZES[prizeTableFor(left)].length).toBeLessThan(left)
    expect([prizeOf(180, 1), prizeOf(180, 18), prizeOf(180, 19)]).toEqual([30, 1.2, 0])
  })
})

describe("¿Pagás el all-in?", () => {
  it("con qué parte de las manos va all-in cada lugar: lo que publica la fuente", () => {
    const published = {
      EP: [9.4, 10.6, 13.4, 16, 22, 28.8],
      MP: [12.4, 14, 21.2, 23.7, 28.9, 40],
      CO: [22, 24.9, 31.8, 33.6, 41, 49.9],
      BU: [31.8, 33.6, 40.3, 42.4, 50.2, 55.4],
      SB: [52, 56.3, 66.2, 71.3, 77, 82.2],
    } as const
    for (const [g, row] of Object.entries(published))
      [14, 12, 10, 8, 6, 5].forEach((below, i) =>
        expect(Math.abs(tourneyPercent("push", g as keyof typeof published, below - 0.5) * 100 - row[i])).toBeLessThan(0.25),
      )
  })
  it("cuánto se paga según lo que hace falta: parecido a la tabla publicada", () => {
    // Contra el 30% y el 50% de las manos; las nuestras más parecidas son BU con menos de 14 (31,8%) y SB (52%).
    const published = [
      [0.57, 6.6, 9.4],
      [0.53, 8.6, 14.9],
      [0.5, 11.9, 23.4],
      [0.46, 19.6, 31.8],
      [0.42, 29.1, 42.1],
    ]
    for (const [need, vs30, vs50] of published) {
      const at = (group: "BU" | "SB") => callShare({ group, bigs: 13, needChips: need, needPrizes: need }, "prizes") * 100
      expect(Math.abs(at("BU") - vs30)).toBeLessThan(3)
      expect(Math.abs(at("SB") - vs50)).toBeLessThan(3)
    }
  })
  it("la cuenta: fichas, más los premios, más medio punto por cada uno que falta hablar", () => {
    const stage = CALL_STAGES[0] // 8 jugadores: ante 50 × 8
    // CO (4) all-in con 8.000; vos en el botón (5): faltan las dos ciegas.
    const m = callMath(stage, 4, 5, 8000)
    expect(m.pot).toBe(8000 + 7 * 50 + 400 + 800)
    expect(m.toCall).toBe(7950)
    expect(m.behind).toBe(2)
    expect(m.needChips).toBeCloseTo(7950 / 17500)
    expect(m.needPrizes).toBeCloseTo(7950 / 17500 + 0.058 + 2 * BEHIND_EXTRA)
    // En la grande ya pusiste 800 y no falta nadie.
    expect(callMath(stage, 4, 7, 8000)).toMatchObject({ toCall: 7150, behind: 0 })
  })
  it("hablás siempre después del all-in, con ciegas para las que hay tabla, y salen las tres situaciones", () => {
    const rng = seededRng(4)
    const n = { trap: 0, call: 0, fold: 0 }
    for (let i = 0; i < 600; i++) {
      const d = makeCallShove(rng)
      n[d.case]++
      expect(d.hero).toBeGreaterThan(d.shover)
      expect(d.hero).toBeLessThan(d.stage.seats.length)
      expect(d.bigs).toBeGreaterThanOrEqual(4)
      expect(d.bigs).toBeLessThan(14)
      expect(d.call).toBe(callsWith(d.hand, d, "prizes"))
    }
    expect(Math.min(n.trap, n.call, n.fold)).toBeGreaterThan(80)
  })
})
