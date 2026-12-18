import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { DEFAULT_CONFIG, chipsOf, legalActions, type TableConfig } from "../lib/poker/table"
import {
  addBot,
  advance,
  askCajita,
  BOT_MS,
  CHOOSE_MS,
  chooseGame,
  finalResults,
  join,
  newOnlineState as freshState,
  NEXT_HAND_MS,
  playerAct,
  removeBot,
  requestClose,
  setSkip,
  startTable,
  TURN_MS,
  viewFor,
  type OnlineState,
} from "../lib/poker/online"

const ana = { id: "ana", name: "Ana" }
const beto = { id: "beto", name: "Beto" }
const cami = { id: "cami", name: "Cami" }
const config: TableConfig = { ...DEFAULT_CONFIG }
/** Una mesa a la que ya le tocaron "Arrancar" (arranca en cuanto haya 2), como las de antes. */
const newOnlineState = (...a: Parameters<typeof freshState>): OnlineState => ({ ...freshState(...a), started: true })

const total = (s: OnlineState) => s.table!.seats.reduce((sum, _, i) => sum + chipsOf(s.table!, i), 0)
const pos = (s: OnlineState) => ({ hand: s.table!.hand!.number, log: s.table!.hand!.log.length })

/** Juega la persona que habla: pasa o paga. */
function passive(s: OnlineState, now: number): OnlineState {
  const t = s.table!
  const l = legalActions(t)!
  return playerAct(s, t.seats[l.seat].id, l.canCheck ? { type: "check" } : { type: "call" }, pos(s), now)
}

describe("Mesa online", () => {
  it("arranca cuando hay 2 sentados y cada uno ve solo sus cartas", () => {
    let s = newOnlineState(config, ana, null, 0)
    s = advance(s, 0, seededRng(1))
    expect(s.table).toBeNull()
    s = join(s, beto)
    s = advance(s, 10, seededRng(1))
    expect(s.table!.hand!.number).toBe(1)
    const v = viewFor(s, "ana", 10)
    expect(v.me).toBe(0)
    expect(v.table!.hand!.deck).toEqual([])
    expect(v.table!.hand!.players.find((p) => p.seat === 0)!.hole).toHaveLength(2)
    expect(v.table!.hand!.players.find((p) => p.seat === 1)!.hole).toEqual([])
    // Quien mira sin sentarse no ve ninguna.
    expect(viewFor(s, null, 10).table!.hand!.players.every((p) => p.hole.length === 0)).toBe(true)
    expect(v.deadline).toBe(10 + TURN_MS)
  })

  it("no deja jugar fuera de turno ni contar dos veces el mismo toque", () => {
    let s = advance(join(newOnlineState(config, ana, null, 0), beto), 0, seededRng(2))
    const t = s.table!
    const other = t.seats.find((_, i) => i !== t.hand!.toAct)!.id
    expect(() => playerAct(s, other, { type: "check" }, pos(s), 1)).toThrow("No te toca")
    const before = pos(s)
    s = passive(s, 1)
    expect(() => playerAct(s, t.seats[s.table!.hand!.toAct!].id, { type: "check" }, before, 2)).toThrow("cambió")
  })

  it("al que no contesta se lo hace pasar o irse, y queda salteándose", () => {
    let s = advance(join(newOnlineState(config, ana, null, 0), beto), 0, seededRng(3))
    const seat = s.table!.hand!.toAct!
    s = advance(s, TURN_MS - 1, seededRng(3))
    expect(s.table!.hand!.toAct).toBe(seat)
    s = advance(s, TURN_MS, seededRng(3))
    expect(s.table!.seats[seat].away).toBe(true)
    // El otro termina la mano; con uno solo que no se saltea no se reparte otra.
    while (!s.table!.hand!.result) s = passive(s, TURN_MS + 1)
    s = advance(s, TURN_MS * 4, seededRng(3))
    expect(s.table!.hand!.number).toBe(1)
    // Vuelve y se reparte.
    s = setSkip(s, s.table!.seats[seat].id, false)
    s = advance(s, TURN_MS * 5, seededRng(4))
    expect(s.table!.hand!.number).toBe(2)
  })

  it("los bots juegan solos, de a uno cada BOT_MS, y las fichas no se pierden", () => {
    let s = newOnlineState(config, ana, { level: "dificil", count: 3 }, 0)
    expect(s.hadBots).toBe(true)
    let now = 0
    let hands = 0
    const rng = seededRng(5)
    for (let step = 0; step < 4000 && hands < 25; step++) {
      s = advance(s, now, rng, rng)
      const h = s.table!.hand!
      if (h.result) {
        expect(total(s)).toBe(s.table!.seats.reduce((sum, x) => sum + x.cajitas * config.cajita, 0))
        hands = h.number
        now = s.doneAt! + NEXT_HAND_MS
        // La persona pide cajita si se quedó sin fichas.
        if (s.table!.seats[0].stack === 0 && s.table!.seats[0].pending === 0) s = askCajita(s, "ana")
        continue
      }
      if (s.table!.seats[h.toAct!].id === "ana") s = passive(s, now)
      else now += BOT_MS
    }
    expect(hands).toBeGreaterThanOrEqual(25)
    expect(viewFor(s, "ana", now).thoughts.length).toBeGreaterThan(0)
  })

  it("se sienta entre manos y saca un bot sin perder fichas", () => {
    let s = advance(join(newOnlineState(config, ana, null, 0), beto), 0, seededRng(6))
    s = addBot(s, "media")
    s = join(s, cami)
    expect(s.table!.hand!.players).toHaveLength(2)
    while (!s.table!.hand!.result) s = passive(s, 5)
    s = advance(s, 5 + NEXT_HAND_MS, seededRng(7))
    expect(s.table!.seats.map((x) => x.id)).toEqual(["ana", "beto", "bot:media:1", "cami"])
    expect(s.table!.hand!.players).toHaveLength(4)
    s = removeBot(s, "bot:media:1")
    expect(s.table!.seats[2].away).toBe(true)
  })

  it("no entran más de los lugares del juego", () => {
    let s = newOnlineState({ ...config, variants: [{ game: "manhattan", deck: "short" }] }, ana, null, 0)
    const limit = viewFor(s, "ana", 0).seatLimit
    for (let i = 1; i < limit; i++) s = join(s, { id: `p${i}`, name: `P${i}` })
    expect(() => join(s, { id: "x", name: "X" })).toThrow("llena")
    expect(() => addBot(s, "facil")).toThrow("llena")
  })

  it("al cerrar: espera que termine la mano y, sin bots, da el resultado para la suelta", () => {
    let s = advance(join(join(newOnlineState(config, ana, null, 0), beto), cami), 0, seededRng(8))
    s = requestClose(s)
    s = advance(s, 1, seededRng(8))
    expect(s.closed).toBe(false)
    expect(finalResults(s)).toBeNull()
    while (!s.table!.hand!.result) s = passive(s, 2)
    s = advance(s, 2 + NEXT_HAND_MS, seededRng(8))
    expect(s.closed).toBe(true)
    expect(s.table!.hand!.number).toBe(1)
    const res = finalResults(s)!
    expect(res.map((r) => r.playerId)).toEqual(["ana", "beto", "cami"])
    expect(res.reduce((a, r) => a + r.finalChips, 0)).toBe(res.reduce((a, r) => a + r.cajitas * config.cajita, 0))
    expect(res.reduce((a, r) => a + r.moneyWon, 0)).toBe(0)
    // Con bots no se anota.
    let b = advance(newOnlineState(config, ana, { level: "facil", count: 1 }, 0), 0, seededRng(9))
    b = requestClose(b)
    expect(finalResults(advance(b, 10 * TURN_MS, seededRng(9), seededRng(9)))).toBeNull()
  })

  it("se sortea el primero que reparte y después rota", () => {
    const firsts = new Set<number>()
    for (let seed = 1; seed <= 40; seed++) {
      let s = advance(join(join(newOnlineState(config, ana, null, 0), beto), cami), 0, seededRng(seed))
      firsts.add(s.table!.hand!.button)
      const b = s.table!.hand!.button
      while (!s.table!.hand!.result) s = passive(s, 1)
      s = advance(s, 1 + NEXT_HAND_MS, seededRng(seed))
      expect(s.table!.hand!.button).toBe((b + 1) % 3)
    }
    expect(firsts).toEqual(new Set([0, 1, 2]))
  })

  it("elige el que reparte: solo él, entre los juegos de la mesa; si no elige, se repite el anterior", () => {
    const variants = [
      { game: "holdem" as const, deck: "long" as const },
      { game: "omaha" as const, deck: "long" as const },
      { game: "manhattan" as const, deck: "long" as const },
    ]
    let s = newOnlineState({ ...config, variants }, ana, null, 0, "elige")
    s = advance(join(s, beto), 0, seededRng(3))
    // Todavía no hay mano: espera que elija el que reparte.
    expect(s.table!.hand).toBeNull()
    const v = viewFor(s, "ana", 0)
    expect(v.choosing!.deadline).toBe(CHOOSE_MS)
    const dealerId = s.table!.seats[v.choosing!.seat].id
    const otherId = dealerId === "ana" ? "beto" : "ana"
    expect(() => chooseGame(s, otherId, variants[1])).toThrow("reparte")
    expect(() => chooseGame(s, dealerId, { game: "holdem", deck: "short" })).toThrow("no es de esta mesa")
    s = advance(chooseGame(s, dealerId, variants[1]), 5_000, seededRng(3))
    expect(s.table!.hand!.variant).toEqual(variants[1])
    expect(s.table!.hand!.button).toBe(v.choosing!.seat)
    expect(s.turnAt).toBe(5_000)
    // Mano siguiente: el otro reparte y no elige a tiempo → Omaha otra vez.
    while (!s.table!.hand!.result) s = passive(s, 6_000)
    s = advance(s, 6_000 + NEXT_HAND_MS, seededRng(4))
    expect(viewFor(s, "ana", 6_000 + NEXT_HAND_MS).choosing!.seat).toBe(1 - v.choosing!.seat)
    s = advance(s, 6_000 + NEXT_HAND_MS + CHOOSE_MS, seededRng(4))
    expect(s.table!.hand!.number).toBe(2)
    expect(s.table!.hand!.variant).toEqual(variants[1])
  })

  it("elige el que reparte: un bot elige solo, sin esperar", () => {
    const variants = [
      { game: "holdem" as const, deck: "long" as const },
      { game: "omaha" as const, deck: "long" as const },
    ]
    let s = newOnlineState({ ...config, variants }, ana, { level: "media", count: 3 }, 0, "elige")
    let now = 0
    const rng = seededRng(12)
    const games = new Set<string>()
    for (let step = 0; step < 3000 && (s.table?.hand?.number ?? 0) < 12; step++) {
      s = advance(s, now, rng, rng)
      const h = s.table?.hand
      if (!h || h.result) {
        const c = viewFor(s, "ana", now).choosing
        if (c && s.table!.seats[c.seat].id === "ana") s = chooseGame(s, "ana", variants[0])
        now += h ? NEXT_HAND_MS : 1
        if (s.table!.seats[0].stack === 0 && s.table!.seats[0].pending === 0) s = askCajita(s, "ana")
        continue
      }
      games.add(h.variant.game)
      if (s.table!.seats[h.toAct!].id === "ana") s = passive(s, now)
      else now += BOT_MS
    }
    expect(s.table!.hand!.number).toBeGreaterThanOrEqual(12)
    expect(games).toEqual(new Set(["holdem", "omaha"]))
  })
  it("no arranca hasta que el que la creó toca Arrancar, aunque haya un bot", () => {
    let s = advance(freshState(config, ana, { level: "media", count: 1 }, 0), 60_000, seededRng(4))
    expect(s.table).toBeNull()
    expect(viewFor(s, "ana", 60_000).started).toBe(false)
    expect(() => startTable(freshState(config, ana, null, 0))).toThrow("alguien más")
    s = advance(startTable(s), 60_000, seededRng(4))
    expect(s.table!.hand!.number).toBe(1)
    expect(() => startTable(s)).toThrow("ya arrancó")
    // Las mesas de antes (sin el campo) arrancan solas con 2, como siempre.
    const old = { ...join(freshState(config, ana, null, 0), beto) } as OnlineState
    delete old.started
    expect(advance(old, 0, seededRng(4)).table).not.toBeNull()
  })
})
