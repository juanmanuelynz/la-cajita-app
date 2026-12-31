import { describe, expect, it } from "vitest"
import { parseCards, rankOf, remainingDeck, seededRng, type Card } from "../lib/poker/cards"
import { botSeatId } from "../lib/poker/bot"
import {
  actParFull,
  canOpen,
  openingProof,
  shownOpenings,
  changeCards,
  createParFull,
  gameForHand,
  flopShown,
  handOf,
  opensFull,
  opensPar,
  redeal,
  startParFull,
  winningParFull,
  type PFState,
} from "../lib/poker/par-full"
import { bestChange, parFullChange, parFullDecide } from "../lib/poker/par-full-bot"
import { modeVariants } from "../lib/poker/modes"
import { act, createTable, DEFAULT_CONFIG, legalActions, potTotal, requestCajita, startHand } from "../lib/poker/table"

const c = parseCards
const up = (s: string) => c(s)[0]

describe("Par o Full: con qué se abre", () => {
  it("a par: un par como la carta de la mesa o mejor", () => {
    expect(opensPar(c("9s Kd 7c 4h 2s"), up("9h"))).toBe(true) // alcanza con un 9
    expect(opensPar(c("Ts Td 7c 4h 2s"), up("9h"))).toBe(true) // par de 10
    expect(opensPar(c("5s 5d 7c 4h 2s"), up("9h"))).toBe(false)
    expect(opensPar(c("5s 5d 4c 4h 2s"), up("9h"))).toBe(true) // doble par, sin 9
    expect(opensPar(c("As Kd 7c 4h 2s"), up("9h"))).toBe(false)
    expect(opensPar(c("Ks Kd 7c 4h 2s"), up("Ah"))).toBe(false)
    expect(opensPar(c("5d 6c 7s 8h 2s"), up("9h"))).toBe(true) // escalera con la de la mesa
  })
  it("a full: full o mejor, o le falta una para la escalera de color", () => {
    const board = c("9h 9d 4c Ks")
    expect(opensFull(c("9s 4d 2c 7h Jd"), board)).toBe(true)
    expect(opensFull(c("4s 4d 2c 7h Jd"), board)).toBe(true)
    expect(opensFull(c("9s 2d 3c 7h Jd"), board)).toBe(false) // pierna
    expect(opensFull(c("Qs Js Ts 2d 3c"), board)).toBe(true) // K-Q-J-10 de picas
    expect(opensFull(c("As Qs Js 2d 3c"), board)).toBe(true) // con agujero
    expect(opensFull(c("As 7s 4s 2d 3c"), board)).toBe(false) // proyecto de color común
    expect(opensFull(c("Ad 2d 3d 5d Jc"), c("9h Kc 8c Ks"))).toBe(true) // el As abajo
  })
  it("gana la mejor mano de 5 entre las 9", () => {
    expect(handOf(c("As Ks Qs Js 2d 9h 9d 4c Ts")).name).toBe("Escalera real")
    expect(handOf(c("2s 3d 5h 7c 8c 9h 9d 9c 9s")).name).toBe("Póker de 9")
  })
})

/** Mazo armado: manos de a una por vuelta, la de arriba, el flop y lo que sigue. */
function deckFor(hands: string[], table: string, next: string): Card[] {
  const h = hands.map(c)
  const t = c(table)
  const out: Card[] = []
  for (let i = 0; i < 2; i++) for (const x of h) out.push(x[i])
  out.push(...t)
  for (let i = 2; i < 5; i++) for (const x of h) out.push(x[i])
  out.push(...c(next))
  return [...out, ...remainingDeck("long", out)]
}
const players = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `J${i}` }))
const table = (n: number) => createParFull({ cajita: 2000, luz: 100 }, players(n))
/** Todos pasan hasta la apertura a par. */
function toPar(s: PFState) {
  while (s.phase !== "par") s = actParFull(s, { type: "check" })
  return s
}
const total = (s: PFState) => s.table.seats.reduce((a, x) => a + x.stack, 0) + (s.table.hand!.result ? 0 : potTotal(s.table.hand!))

describe("Par o Full: la mano", () => {
  // Con 3 jugadores reparte el 0: las manos van para el 1, el 2 y el 0.
  const hands = ["5s 5d Qc 3h 2s", "Js Jd 4s 6h 8c", "9s 9c 2d 5c 7h"]
  const start = () => startParFull(table(3), seededRng(1), [], deckFor(hands, "9h Kd Kh 4c", "8s 7d Qh Qd"))

  it("reparte 2, 3, 4 y 5 cartas con apuestas en cada paso", () => {
    let s = start()
    const order = s.table.hand!.players.map((p) => p.seat)
    expect(s.table.hand!.players.map((p) => p.hole.length)).toEqual([2, 2, 2])
    for (const n of [3, 4, 5]) {
      for (const seat of order) {
        expect(s.table.hand!.toAct).toBe(seat)
        expect(legalActions(s.table)!.canRaise).toBe(true)
        s = actParFull(s, { type: "check" })
      }
      expect(s.table.hand!.players.map((p) => p.hole.length)).toEqual([n, n, n])
    }
    expect(s.phase).toBe("par")
    expect(flopShown(s)).toBe(false)
  })

  it("en la vuelta siguiente habla primero el último que apostó, pero a par abre la mano", () => {
    let s = start()
    const [a, b] = s.table.hand!.players.map((p) => p.seat)
    s = actParFull(s, { type: "check" })
    s = actParFull(s, { type: "raise", to: 100 })
    s = actParFull(s, { type: "call" })
    s = actParFull(s, { type: "call" })
    expect(s.phase).toBe("tres")
    expect(s.table.hand!.toAct).toBe(b)
    expect(toPar(s).table.hand!.toAct).toBe(a)
  })

  it("sin apertura no se apuesta ni se sube, pero se paga; después el full, el cambio y el final", () => {
    let s = toPar(start())
    const holes = s.table.hand!.players
    const weak = holes[0].seat // par de 5
    expect(canOpen(s, weak)).toBe(false)
    expect(() => actParFull(s, { type: "raise", to: 200 })).toThrow()
    s = actParFull(s, { type: "check" })
    const opener = s.table.hand!.toAct!
    s = actParFull(s, { type: "raise", to: 200 })
    expect(legalActions(s.table)!.canRaise).toBe(true) // el tercero también tiene
    s = actParFull(s, { type: "call" })
    expect(s.table.hand!.toAct).toBe(weak)
    expect(legalActions(s.table)).toMatchObject({ canRaise: false, toCall: 200 })
    s = actParFull(s, { type: "call" })

    expect(s.phase).toBe("full")
    expect(flopShown(s)).toBe(true)
    expect(s.table.hand!.toAct).toBe(opener)
    while (!canOpen(s, s.table.hand!.toAct!)) s = actParFull(s, { type: "check" })
    s = actParFull(s, { type: "raise", to: 300 })
    while (s.phase === "full") s = actParFull(s, { type: "call" })

    expect(s.phase).toBe("cambio")
    const first = s.table.hand!.players[0]
    expect(s.toChange).toBe(first.seat)
    expect(() => changeCards(s, first.hole.slice(0, 3))).toThrow()
    expect(() => changeCards(s, [up("9h")])).toThrow()
    s = changeCards(s, first.hole.slice(0, 2))
    const after = s.table.hand!.players[0].hole
    expect(after).toHaveLength(5)
    expect(after.slice(3)).toEqual(c("8s 7d"))
    s = changeCards(s, [])
    s = changeCards(s, [])
    expect(s.phase).toBe("final")
    // En el final cualquiera puede apostar.
    while (!s.table.hand!.result) {
      expect(legalActions(s.table)!.canRaise).toBe(true)
      s = actParFull(s, { type: "check" })
    }
    const r = s.table.hand!.result!
    expect(r.showdown).toBe(true)
    expect(Object.keys(r.won).map(Number)).toEqual([0])
    expect(r.handNames[0]).toBe("Full de 9 con K")
    expect(winningParFull(s)!.table).toHaveLength(3)
    expect(total(s)).toBe(6000)
  })

  it("el que abrió muestra con qué, aunque se vayan todos y aunque después cambie esas cartas", () => {
    let s = toPar(start())
    s = actParFull(s, { type: "check" }) // el 1 no tiene
    s = actParFull(s, { type: "raise", to: 200 }) // el 2 abre con par de J
    expect(shownOpenings(s)).toEqual([]) // durante la mano no se ve
    s = actParFull(s, { type: "fold" })
    s = actParFull(s, { type: "fold" })
    expect(s.table.hand!.result!.showdown).toBe(false)
    expect(shownOpenings(s)).toEqual([{ seat: 2, phase: "par", hole: c("Js Jd"), board: [], name: "Par de J" }])

    // Con un 9 y el 9 de la mesa: la de la mesa va aparte. Y el que cambia sus cartas muestra las de antes.
    let u = toPar(start())
    u = actParFull(u, { type: "check" })
    u = actParFull(u, { type: "check" })
    u = actParFull(u, { type: "raise", to: 200 }) // el 0 abre con pierna de 9
    u = actParFull(u, { type: "call" })
    u = actParFull(u, { type: "call" })
    while (!canOpen(u, u.table.hand!.toAct!)) u = actParFull(u, { type: "check" })
    u = actParFull(u, { type: "raise", to: 300 })
    while (u.phase === "full") u = actParFull(u, { type: "call" })
    while (u.toChange !== null) u = changeCards(u, u.toChange === 0 ? c("9s 9c") : [])
    while (!u.table.hand!.result) u = actParFull(u, { type: "check" })
    const shown = shownOpenings(u)
    expect(shown.map((o) => [o.seat, o.phase, o.name])).toEqual([
      [0, "par", "Pierna de 9"],
      [0, "full", "Full de 9 con K"],
    ])
    expect(shown[0].hole).toEqual(c("9s 9c"))
    expect(shown[0].board).toEqual(c("9h"))
  })

  it("la prueba de la apertura son solo las cartas que hacen falta", () => {
    const names = (hole: string, board: string, phase: "par" | "full") => {
      const p = openingProof(c(hole), c(board), phase)
      return [p.name, p.cards.length] as const
    }
    expect(names("9s Kd 7c 4h 2s", "9h", "par")).toEqual(["Par de 9", 2])
    expect(names("5s 5d 4c 4h 2s", "9h", "par")).toEqual(["Doble par: 5 y 4", 4])
    expect(names("Qs Js Ts 2d 3c", "9h 9d 4c Ks", "full")).toEqual(["Proyecto de escalera de color", 4])
  })

  it("si nadie abre se reparte de nuevo: sigue el pozo, sin otra luz y sin los que se fueron", () => {
    let s = start()
    const out = s.table.hand!.toAct!
    s = actParFull(s, { type: "check" })
    s = actParFull(s, { type: "raise", to: 100 })
    s = actParFull(s, { type: "call" })
    s = actParFull(s, { type: "fold" })
    s = toPar(s)
    while (!s.waiting) s = actParFull(s, { type: "check" })
    expect(s.waiting).toBe("par")
    const pot = potTotal(s.table.hand!)
    expect(pot).toBe(500)
    s = redeal(s, seededRng(3))
    expect(s).toMatchObject({ phase: "dos", deals: 2, waiting: null })
    expect(potTotal(s.table.hand!)).toBe(pot)
    expect(s.table.hand!.players.find((p) => p.seat === out)!.hole).toEqual([])
    expect(s.table.hand!.players.filter((p) => p.hole.length === 2)).toHaveLength(2)
  })

  it("todos all-in: se dan las 5 de una y se sigue hasta que alguien abra", () => {
    let s = start()
    s = actParFull(s, { type: "raise", to: legalActions(s.table)!.maxTo })
    s = actParFull(s, { type: "call" })
    s = actParFull(s, { type: "call" })
    let deals = s.deals
    let i = 0
    while (!s.table.hand!.result) {
      expect(s.table.hand!.toAct).toBeNull()
      if (s.waiting) {
        s = redeal(s, seededRng(100 + i++))
        expect(s.deals).toBe(++deals)
        expect(s.phase === "dos" || s.phase === "tres").toBe(false)
        expect(s.table.hand!.players.every((p) => p.hole.length === 5)).toBe(true)
      } else s = changeCards(s, [])
    }
    expect(s.table.hand!.result.showdown).toBe(true)
    expect(total(s)).toBe(6000)
  })

  it("jugando al azar no se pierden fichas ni se repiten cartas", () => {
    const rng = seededRng(77)
    for (let n = 0; n < 400; n++) {
      const seats = 2 + (n % 5)
      const t = table(seats)
      t.seats.forEach((x) => (x.stack = 100 * (1 + Math.floor(rng() * 30))))
      const chips = t.seats.reduce((a, x) => a + x.stack, 0)
      let s = startParFull(t, rng, seats > 3 && rng() < 0.3 ? [0] : [])
      for (let k = 0; !s.table.hand!.result; k++) {
        expect(k).toBeLessThan(2000)
        if (s.waiting) s = redeal(s, rng)
        else if (s.toChange !== null) {
          const hole = s.table.hand!.players.find((p) => p.seat === s.toChange)!.hole
          s = changeCards(s, hole.slice(0, Math.floor(rng() * 3)))
        } else {
          const l = legalActions(s.table)!
          if (l.canRaise) expect(canOpen(s, l.seat)).toBe(true)
          const x = rng()
          if (l.canRaise && x < 0.25) s = actParFull(s, { type: "raise", to: rng() < 0.3 ? l.maxTo : l.minTo })
          else s = actParFull(s, l.canCheck ? { type: "check" } : { type: x < 0.45 ? "fold" : "call" })
        }
        const seen = [s.up, ...s.flop, ...s.table.hand!.players.filter((p) => !p.folded).flatMap((p) => p.hole)]
        expect(new Set(seen).size).toBe(seen.length)
        expect(total(s)).toBe(chips)
      }
    }
  })
})

describe("Par o Full en la mesa de La Cajita", () => {
  const variants = modeVariants("cajita")
  const mixed = createTable({ ...DEFAULT_CONFIG, variants, parFull: "suma" }, players(3))
  const label = (n: number, t = mixed) => {
    const g = gameForHand(t, n)
    return g === "parFull" ? g : `${g.game}:${g.deck}`
  }
  it("el juego cambia en cada mano y Par o Full es uno más", () => {
    const first = [1, 2, 3, 4, 5, 6].map((n) => label(n))
    expect([...first].sort()).toEqual([...variants.map((v) => `${v.game}:${v.deck}`), "parFull"].sort())
    for (const seats of [2, 3, 4, 5, 6]) {
      const t = createTable(mixed.config, players(seats))
      for (let n = 1; n <= 100; n++) expect(label(n + 1, t)).not.toBe(label(n, t))
    }
  })
  it("cada juego pasa por todos los lugares de la mesa, también con 6 jugadores", () => {
    const t = createTable(mixed.config, players(6))
    const seen = new Set(Array.from({ length: 36 }, (_, i) => `${label(i + 1, t)} ${i % 6}`))
    expect(seen.size).toBe(36)
  })
  it("sin Par o Full rota entre los demás, y solo es siempre Par o Full", () => {
    const plain = createTable({ ...DEFAULT_CONFIG, variants }, players(3))
    const solo = createTable({ ...DEFAULT_CONFIG, parFull: "solo" }, players(3))
    for (let n = 1; n <= 30; n++) {
      expect(gameForHand(plain, n)).not.toBe("parFull")
      expect(gameForHand(plain, n)).not.toEqual(gameForHand(plain, n + 1))
      expect(gameForHand(solo, n)).toBe("parFull")
    }
  })
  it("las fichas siguen de un juego al otro y Difícil y Nano también terminan la mano", () => {
    const rng = seededRng(8)
    let t = createTable(mixed.config, [0, 1, 2].map((i) => ({ id: botSeatId(i === 2 ? "nano" : "dificil", i), name: `${i}` })))
    let parFull = 0
    for (let n = 1; n <= 18; n++) {
      const game = gameForHand(t, n)
      if (game === "parFull") {
        parFull++
        let s = startParFull(t, rng)
        // Las cartas son siempre de Hold'em Long, aunque la rotación vaya por otro juego.
        expect(s.table.hand!.variant).toEqual({ game: "holdem", deck: "long" })
        while (!s.table.hand!.result)
          s = s.waiting ? redeal(s, rng) : s.toChange !== null ? changeCards(s, parFullChange(s, rng, 5)) : actParFull(s, parFullDecide(s, rng, 5).action)
        t = s.table
      } else {
        t = startHand(t, rng, undefined, [], game)
        while (!t.hand!.result) t = act(t, legalActions(t)!.canCheck ? { type: "check" } : { type: "call" })
      }
      expect(t.handsPlayed).toBe(n)
      expect(t.seats.reduce((a, x) => a + x.stack, 0)).toBe(t.seats.reduce((a, x) => a + x.cajitas * 2000, 0))
      t.seats.forEach((x, i) => {
        if (x.stack === 0) t = requestCajita(t, i)
      })
    }
    expect(parFull).toBe(3)
  })
})

describe("Par o Full: los bots", () => {
  it("con tres ases cambian las otras dos, nunca un as", () => {
    let s = startParFull(table(2), seededRng(1), [], deckFor(["9s 9c 9d 2c 3s", "Kc Qd Js 5h 6h"], "9h Ad 7c 4s", "8c 8d"))
    s = toPar(s)
    s.phase = "cambio"
    s.toChange = 0
    s.table.hand!.toAct = null
    s.table.hand!.players.find((p) => p.seat === 0)!.hole = c("As Ac Kd 2c 3s")
    const { cards, equity } = bestChange(s, 0, 0, seededRng(2), 200)
    expect(cards).toHaveLength(2)
    expect(cards.some((x) => rankOf(x) === 14)).toBe(false)
    expect(equity).toBeGreaterThan(0.7)
  })
  it("de cualquier nivel terminan todas las manos respetando las aperturas", () => {
    const rng = seededRng(5)
    for (const level of ["facil", "media"] as const)
      for (let n = 0; n < 6; n++) {
        let s = startParFull(createParFull({ cajita: 2000, luz: 100 }, Array.from({ length: 4 }, (_, i) => ({ id: botSeatId(level, i), name: `${i}` }))), rng)
        for (let k = 0; !s.table.hand!.result; k++) {
          expect(k).toBeLessThan(1000)
          if (s.waiting) s = redeal(s, rng)
          else if (s.toChange !== null) s = changeCards(s, parFullChange(s, rng, 10))
          else s = actParFull(s, parFullDecide(s, rng, 10).action)
        }
        expect(s.table.seats.reduce((a, x) => a + x.stack, 0)).toBe(8000)
      }
  })
})
