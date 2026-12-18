// Modo torneo de la Mesa de práctica: ante, niveles, eliminación y escenarios.
import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { botAct, makeBots } from "../lib/poker/bot"
import { createTable, DEFAULT_CONFIG, startHand, type TableConfig, type TableState } from "../lib/poker/table"
import {
  alive,
  eliminate,
  GG_PLO_HYPER,
  GG_SPEED_RACER,
  inBB,
  levelIndex,
  newTournament,
  scenarioStacks,
  tournamentOver,
  untilNextLevel,
  withLevel,
} from "../lib/poker/tournament"

const L = GG_PLO_HYPER.levels
const tourConfig = (level = L[0]): TableConfig => ({
  ...DEFAULT_CONFIG,
  structure: "ciegas",
  chip: 1,
  cajita: GG_PLO_HYPER.startStack,
  blinds: { small: level.small, big: level.big },
  ante: level.ante,
})
const total = (t: TableState) =>
  t.seats.reduce((s, x) => s + x.stack, 0) + (t.hand && !t.hand.result ? t.hand.players.reduce((s, p) => s + p.committed, 0) : 0)

describe("Torneo", () => {
  it("la estructura de GGPoker: 28 niveles que siempre suben", () => {
    expect(L).toHaveLength(28)
    expect(L[0]).toEqual({ small: 50, big: 100, ante: 12 })
    expect(L[20]).toEqual({ small: 1_750, big: 3_500, ante: 450 })
    expect(L[27]).toEqual({ small: 6_000, big: 12_000, ante: 1_500 })
    for (let i = 1; i < L.length; i++) {
      expect(L[i].big).toBeGreaterThan(L[i - 1].big)
      expect(L[i].ante).toBeGreaterThan(L[i - 1].ante)
    }
  })

  it("Speed Racer: 10 BB al arrancar, 7 niveles copiados, y después del 7 se queda en el 7", () => {
    expect(GG_SPEED_RACER.startStack / GG_SPEED_RACER.levels[0].big).toBe(10)
    expect(GG_SPEED_RACER.levels).toHaveLength(7)
    expect(GG_SPEED_RACER.levels[6]).toEqual({ small: 2_500, big: 5_000, ante: 750 })
    const tour = newTournament("gg-speed-racer", 0, "minutes", 2, 0)
    expect(levelIndex(tour, 0, 60 * 60_000)).toBe(6)
    expect(untilNextLevel(tour, 0, 60 * 60_000)).toBeNull()
  })

  it("cada uno pone el ante antes de las ciegas; el que no tiene para todo queda all-in", () => {
    let t = createTable(tourConfig(), [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
    ])
    t.seats[2].stack = 10 // menos que el ante (12)
    t = startHand(t, seededRng(1))
    const h = t.hand!
    const by = (seat: number) => h.players.find((p) => p.seat === seat)!
    // Botón 0: chica el 1, grande el 2.
    expect(by(0).committed).toBe(12)
    expect(by(0).streetBet).toBe(0)
    expect(by(1).committed).toBe(12 + 50)
    expect(by(1).streetBet).toBe(50)
    expect(by(2).committed).toBe(10)
    expect(by(2).allIn).toBe(true)
  })

  it("sube de nivel cada X manos o cada X minutos, y se queda en el último", () => {
    const byHands = newTournament("gg-plo-hyper", 0, "hands", 5, 0)
    expect(levelIndex(byHands, 0, 0)).toBe(0)
    expect(levelIndex(byHands, 4, 0)).toBe(0)
    expect(levelIndex(byHands, 5, 0)).toBe(1)
    expect(untilNextLevel(byHands, 3, 0)).toBe(2)
    expect(levelIndex(byHands, 10_000, 0)).toBe(27)
    expect(untilNextLevel(byHands, 10_000, 0)).toBeNull()

    const byMinutes = newTournament("gg-plo-hyper", 19, "minutes", 3, 1_000)
    expect(levelIndex(byMinutes, 50, 1_000 + 2 * 60_000)).toBe(19)
    expect(levelIndex(byMinutes, 0, 1_000 + 3 * 60_000)).toBe(20)
    expect(untilNextLevel(byMinutes, 0, 1_000 + 60_000)).toBe(2 * 60_000)
  })

  it("con bots hasta que queda uno: las fichas no se pierden y los puestos van del 4 al 1", () => {
    const rng = seededRng(7)
    // Cortos y en un nivel alto, para que termine rápido (los bots simulan cada decisión).
    const players = [{ id: "vos", name: "Vos" }, ...makeBots("facil", 3, false, rng)]
    let t = createTable(tourConfig(L[24]), players)
    const stacks = scenarioStacks("lider", 4, 8).map((bb) => bb * L[24].big)
    t.seats.forEach((s, i) => (s.stack = stacks[i]))
    const chips = total(t)
    let tour = newTournament("gg-plo-hyper", 24, "hands", 2, 0)
    for (let hand = 0; hand < 600; hand++) {
      t = withLevel(t, L[levelIndex(tour, t.handsPlayed, 0)])
      t = startHand(t, rng)
      let steps = 0
      while (t.hand!.toAct !== null) {
        t = botAct(t, rng).table
        expect(++steps).toBeLessThan(300)
      }
      expect(total(t)).toBe(chips)
      ;({ table: t, tour } = eliminate(t, tour))
      if (t.seats.filter((_, i) => alive(t, i)).length < 2) break
    }
    const places = Object.values(tour.places).sort((a, b) => a - b)
    expect(places).toEqual([1, 2, 3, 4])
    expect(tournamentOver(tour, 0)).toBe(true)
    const winner = Number(Object.keys(tour.places).find((k) => tour.places[Number(k)] === 1))
    expect(t.seats[winner].stack).toBe(chips)
  }, 60_000)

  it("si caen dos en la misma mano, queda mejor el que tenía más", () => {
    let t = createTable(tourConfig(), [
      { id: "a", name: "A" },
      { id: "b", name: "B" },
      { id: "c", name: "C" },
      { id: "d", name: "D" },
    ])
    t = startHand(t, seededRng(3))
    // Termina la mano a mano: 1 y 2 sin fichas; el 1 había puesto más.
    t.hand!.result = { showdown: true, pots: [], won: {}, handNames: {} }
    t.hand!.players.find((p) => p.seat === 1)!.committed = 3_000
    t.hand!.players.find((p) => p.seat === 2)!.committed = 1_000
    t.seats[1].stack = 0
    t.seats[2].stack = 0
    const r = eliminate(t, newTournament("gg-plo-hyper", 0, "hands", 5, 0))
    expect(r.tour.places).toEqual({ 1: 3, 2: 4 })
    expect(r.table.seats[1].away).toBe(true)
    // Ya contados: no se cuentan de nuevo.
    expect(eliminate(r.table, r.tour).tour.places).toEqual({ 1: 3, 2: 4 })
  })

  it("escenarios de fichas: el promedio se mantiene", () => {
    for (const kind of ["parejos", "lider", "corto", "vosLider"] as const) {
      const s = scenarioStacks(kind, 8, 25)
      expect(s).toHaveLength(8)
      expect(Math.abs(s.reduce((a, b) => a + b, 0) / 8 - 25)).toBeLessThanOrEqual(1)
    }
    expect(scenarioStacks("lider", 8, 25)[1]).toBe(75)
    expect(scenarioStacks("corto", 8, 25)[0]).toBe(10)
    expect(inBB(18_000, 1_000)).toBe("18 BB")
    expect(inBB(2_500, 1_000)).toBe("2.5 BB")
  })
})
