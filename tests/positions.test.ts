import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { seatPositions } from "../lib/poker/bot"
import { positionsOf } from "../lib/poker/positions"
import { createTable, DEFAULT_CONFIG, startHand } from "../lib/poker/table"

const hand = (n: number) =>
  startHand(
    createTable({ ...DEFAULT_CONFIG, structure: "ciegas" }, Array.from({ length: n }, (_, i) => ({ id: `${i}`, name: `${i}` }))),
    seededRng(n),
  )

describe("Posiciones", () => {
  it("de 2 a 8 jugadores: botón, ciegas y el primero en hablar coinciden con la mano", () => {
    for (let n = 2; n <= 8; n++) {
      const t = hand(n)
      const h = t.hand!
      const pos = positionsOf(h)
      const seat = (name: string) => [...pos].find(([, p]) => p === name)?.[0]
      expect(pos.size).toBe(n)
      expect(new Set(pos.values()).size).toBe(n)
      expect(seat("BTN")).toBe(h.button)
      const bet = (s?: number) => h.players.find((p) => p.seat === s)!.streetBet
      expect(bet(seat("BB"))).toBe(t.config.blinds.big)
      expect(bet(n === 2 ? h.button : seat("SB"))).toBe(t.config.blinds.small)
      if (n >= 6) expect(h.toAct).toBe(seat("UTG"))
    }
  })

  it("son los mismos lugares que usan los rangos de los bots (MP = HJ, BU = BTN)", () => {
    for (const n of [4, 5, 6]) {
      const h = hand(n).hand!
      const bots = [...seatPositions(h)!].map(([s, p]) => [s, p === "MP" ? "HJ" : p === "BU" ? "BTN" : p])
      expect(bots).toEqual([...positionsOf(h)])
    }
  })
})
