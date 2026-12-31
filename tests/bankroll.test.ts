import { describe, expect, it } from "vitest"
import { bankPath, bustShare, FIELD_SIZES, PAYOUTS, playTournaments, quantile, SKILLS, studyBank, summarize, TO_POOL } from "../lib/poker/bankroll"
import { seededRng } from "../lib/poker/cards"

const mean = (xs: ArrayLike<number>) => Array.from(xs).reduce((a, b) => a + b, 0) / xs.length

describe("Banca: premios", () => {
  it("cada tabla cobra los puestos que publica la fuente y reparte todo", () => {
    expect(FIELD_SIZES.map((n) => PAYOUTS[n].length)).toEqual([4, 7, 12, 18])
    for (const n of FIELD_SIZES) {
      expect(Math.abs(PAYOUTS[n].reduce((a: number, b: number) => a + b, 0) - 100)).toBeLessThan(0.06)
      expect([...PAYOUTS[n]].sort((a, b) => b - a)).toEqual([...PAYOUTS[n]])
    }
  })
  it("a la larga se gana lo que dice cada nivel; parejo se pierde la comisión", () => {
    expect(SKILLS.parejo.roi).toBeCloseTo(TO_POOL - 1)
    for (const n of FIELD_SIZES)
      for (const { roi } of Object.values(SKILLS)) {
        const got = mean(playTournaments(n, roi, 1_000_000, seededRng(n)))
        expect(Math.abs(got - roi)).toBeLessThan(0.025)
      }
  })
  it("cobra más seguido el que juega mejor, y nunca más que siempre", () => {
    for (const n of FIELD_SIZES) {
      const cash = (roi: number) => mean(Array.from(playTournaments(n, roi, 200_000, seededRng(3)), (x) => (x > -1 ? 1 : 0)))
      const share = PAYOUTS[n].length / n
      expect(cash(SKILLS.parejo.roi)).toBeCloseTo(share, 2)
      expect(cash(SKILLS.mucho.roi)).toBeCloseTo(share * 1.2 * 1.1, 2)
    }
  })
})

describe("Banca: contra la simulación que publica PokerStrategy", () => {
  // "How bad can a downswing get?": $11, 100 jugadores, cobran 15, 2.000 torneos,
  // ROI 15% → promedio $3.282, desvío $1.720 y rachas de hasta 138 entradas.
  // La tabla nuestra más parecida es la de 90 (cobran 12).
  it("da un promedio, un desvío y una racha parecidos", () => {
    const s = studyBank(90, 0.15, 2000, 1500, seededRng(7))
    const avg = mean(s.net)
    const sd = Math.sqrt(mean(s.net.map((x) => (x - avg) ** 2)))
    expect(Math.abs(avg / (3282 / 11) - 1)).toBeLessThan(0.05)
    expect(Math.abs(sd / (1720 / 11) - 1)).toBeLessThan(0.1)
    expect(quantile(s.drop, 0.5)).toBeLessThan(138)
    expect(s.drop[s.drop.length - 1]).toBeGreaterThan(138)
  })
})

describe("Banca: recorrido", () => {
  it("resume bajada, sequía y lo que hacía falta", () => {
    expect(summarize([-1, -1, 4, -1, -1, -1])).toEqual({ need: 3, drop: 3, dry: 3, flat: 3, net: -1 })
    expect(summarize([2])).toEqual({ need: 1, drop: 0, dry: 0, flat: 0, net: 2 })
    // Cobrar sin volver al mejor momento corta "sin cobrar", pero no la sequía.
    expect(summarize([3, -1, -1, 1, -1])).toMatchObject({ dry: 2, flat: 4 })
  })
  it("se corta cuando no alcanza para la próxima entrada", () => {
    expect(bankPath(2, [-1, -1, 9])).toEqual({ bank: [2, 1, 0], bustAt: 2, drop: 2, dry: 2, flat: 2 })
    expect(bankPath(2.5, [-1, -1, 9]).bustAt).toBe(2)
    expect(bankPath(3, [-1, -1, 9])).toMatchObject({ bank: [3, 2, 1, 10], bustAt: null })
    // Llegar a cero en el último torneo no te deja sin jugar ninguno de la tanda.
    expect(bankPath(2, [-1, -1]).bustAt).toBeNull()
  })
  it("fundirse en el recorrido es lo mismo que tener menos de lo que hacía falta", () => {
    for (let i = 0; i < 400; i++) {
      const nets = playTournaments(45, 0.1, 200, seededRng(i))
      for (const start of [5, 20, 33.3, 60]) expect(bankPath(start, nets).bustAt !== null).toBe(start < summarize(nets).need - 1e-9)
    }
  })
  it("más banca, menos veces fundido", () => {
    const s = studyBank(45, SKILLS.mejor.roi, 500, 800, seededRng(1))
    const shares = [20, 50, 100, 200].map((b) => bustShare(s, b))
    expect([...shares].sort((a, b) => b - a)).toEqual(shares)
    expect(shares[0]).toBeGreaterThan(shares[3])
  })
  it("12 torneos seguidos sin cobrar, de 45 jugadores: 13 de cada 100 veces (lo dice la lección)", () => {
    expect(Math.round((38 / 45) ** 12 * 100)).toBe(13)
  })
})
