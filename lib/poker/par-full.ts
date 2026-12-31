// Par o Full: el juego de la casa con aperturas y cambio de cartas (reglas
// dadas por el grupo el 30/12/2026; no están publicadas en ningún lado). Solo
// con mazo Long y con luz.
//
// - En la mesa: una carta boca arriba y, abajo, tres tapadas (el flop).
// - Cada uno recibe 2 cartas y después de a una hasta las 5, con una vuelta de
//   apuestas en cada paso (2, 3 y 4 cartas).
// - Con 5 cartas, desde la mano, se abre a par: para apostar o subir hay que
//   tener al menos un par como la carta de la mesa (con un 9 alcanza un 9 en la
//   mano, un par más alto, doble par o mejor). El que no tiene, puede pasar,
//   pagar o irse.
// - Si se abrió, se da vuelta el flop y el que abrió dice si abre a full: hace
//   falta full o mejor, o proyecto de escalera de color (le falta una).
// - Después cada uno cambia hasta 2 cartas y hay una última vuelta, libre.
// - Gana la mejor mano de 5 entre las 5 propias y las 4 de la mesa.
// - Si nadie abre (a par o a full) se reparte de nuevo: sigue el pozo, sin otra
//   luz, y juegan solo los que seguían. Si ya nadie puede apostar, se dan las 5
//   de una y se arranca por el par.
//
// - No se puede mentir con la apertura: al terminar (o si hay que repartir de
//   nuevo), el que abrió muestra con qué, aunque se hayan ido todos (pedido el
//   31/12/2026). Solo esas cartas, no la mano entera.
//
// Nuestro, para un caso que las reglas no dicen: el que está all-in no puede
// apostar, así que si tiene apertura se cuenta como abierta.
//
// Las apuestas, los all-in y los pozos aparte son los de table.ts: el estado
// lleva adentro una TableState y acá se manejan solo las cartas y las rondas.

import { makeDeck, rankOf, shuffle, suitOf, type Card, type Rng } from "./cards"
import { Cat, categoryOf, combos, eval5, handName } from "./evaluator"
import { act, createTable, DEFAULT_CONFIG, firstToAct, minBet, settle, startHand, type Action, type ActionLog, type TableState } from "./table"
import type { Variant } from "./variants"

export type PFPhase = "dos" | "tres" | "cuatro" | "par" | "full" | "cambio" | "final"
export const PHASE_NAMES: Record<PFPhase, string> = {
  dos: "Con 2 cartas",
  tres: "Con 3 cartas",
  cuatro: "Con 4 cartas",
  par: "Abrir a par",
  full: "Abrir a full",
  cambio: "Cambio de cartas",
  final: "Última vuelta",
}
const CARDS_AT = { dos: 2, tres: 3, cuatro: 4, par: 5 } as const

/** 5 cartas y hasta 2 de cambio cada uno, más 4 de la mesa: con 6 alcanza siempre. */
export const PF_MAX_SEATS = 6
export const MAX_CHANGE = 2

export interface PFLog extends ActionLog {
  phase: PFPhase
  /** En qué repartida fue (1 es la primera). */
  deal: number
}

export interface PFState {
  table: TableState
  phase: PFPhase
  /** La carta boca arriba. */
  up: Card
  /** Las tres de abajo (tapadas hasta que se abre a par: ver `flopShown`). */
  flop: Card[]
  /** Cuántas veces se repartió en esta mano (1 si no hubo que repartir de nuevo). */
  deals: number
  /** Nadie abrió: falta llamar a `redeal`. */
  waiting: "par" | "full" | null
  /** Quiénes apostaron o subieron en cada apertura: seguro la tenían. */
  opened: { par: number[]; full: number[] }
  /** Con qué cartas abrió cada uno: se guardan porque después puede cambiarlas. Sin el campo: mano guardada antes de que se mostraran. */
  openings?: { seat: number; phase: "par" | "full"; hole: Card[] }[]
  /** A quién le toca cambiar cartas. */
  toChange: number | null
  /** Cuántas cambió cada uno. */
  changed: Record<number, number>
  /** Todo lo que se hizo en la mano. */
  log: PFLog[]
}

export const flopShown = (s: PFState) => s.phase === "full" || s.phase === "cambio" || s.phase === "final"
/** Las cartas de la mesa que están a la vista. */
export const tableCards = (s: PFState): Card[] => (flopShown(s) ? [s.up, ...s.flop] : [s.up])

// ── Manos ─────────────────────────────────────────────────────────────────

/** El puntaje de las mejores 5 entre todas las cartas que se pasan (5 a 9). */
export function scoreOf(cards: readonly Card[]): number {
  let best = -1
  for (const c of combos(cards.length, 5)) {
    const s = eval5(cards[c[0]], cards[c[1]], cards[c[2]], cards[c[3]], cards[c[4]], "long")
    if (s > best) best = s
  }
  return best
}

export interface PFHand {
  score: number
  name: string
  cards: Card[]
}
export function handOf(cards: readonly Card[]): PFHand {
  let best: PFHand = { score: -1, name: "", cards: [] }
  for (const c of combos(cards.length, 5)) {
    const five = c.map((i) => cards[i])
    const score = eval5(five[0], five[1], five[2], five[3], five[4], "long")
    if (score > best.score) best = { score, name: "", cards: five }
  }
  return { ...best, name: handName(best.score, "long") }
}

/** ¿Puede abrir a par? Un par como la carta de la mesa, o cualquier cosa mejor. */
export function opensPar(hole: readonly Card[], up: Card): boolean {
  const score = scoreOf([...hole, up])
  const cat = categoryOf(score, "long")
  if (cat !== Cat.Pair) return cat !== Cat.HighCard
  return ((score >> 16) & 15) >= rankOf(up)
}

/** ¿Tiene 4 de las 5 cartas de una escalera de color? */
export function straightFlushDraw(cards: readonly Card[]): boolean {
  for (let suit = 0; suit < 4; suit++) {
    const ranks = new Set<number>()
    for (const c of cards)
      if (suitOf(c) === suit) {
        ranks.add(rankOf(c))
        if (rankOf(c) === 14) ranks.add(1)
      }
    if (ranks.size < 4) continue
    for (let low = 1; low <= 10; low++) {
      let have = 0
      for (let r = low; r < low + 5; r++) if (ranks.has(r)) have++
      if (have >= 4) return true
    }
  }
  return false
}

/** ¿Puede abrir a full? Full o mejor, o le falta una para la escalera de color. */
export function opensFull(hole: readonly Card[], board: readonly Card[]): boolean {
  const all = [...hole, ...board]
  return scoreOf(all) >> 20 >= FULL || straightFlushDraw(all)
}
/** En Long las categorías van en orden de fuerza. */
const FULL = Cat.FullHouse as number

/**
 * Las cartas que prueban la apertura (sin las que no hacen falta) y cómo se
 * llama: el par, el doble par, el full… o las cuatro del proyecto.
 */
export function openingProof(hole: readonly Card[], board: readonly Card[], phase: "par" | "full"): { cards: Card[]; name: string } {
  const all = [...hole, ...board]
  const best = handOf(all)
  const cat = categoryOf(best.score, "long")
  if (phase === "full" && best.score >> 20 < FULL) {
    const cards = combos(all.length, 4).map((c) => c.map((i) => all[i])).find((four) => straightFlushDraw(four)) ?? []
    return { cards, name: "Proyecto de escalera de color" }
  }
  // En par, doble par, pierna y póker la carta suelta no prueba nada.
  const loose = cat === Cat.Pair || cat === Cat.TwoPair || cat === Cat.Trips || cat === Cat.Quads
  const twice = (c: Card) => best.cards.filter((x) => rankOf(x) === rankOf(c)).length > 1
  return { cards: loose ? best.cards.filter(twice) : best.cards, name: best.name }
}

/** Lo que muestran los que abrieron, cuando ya no se juega más con esas cartas (si no, vacío). */
export function shownOpenings(s: PFState): { seat: number; phase: "par" | "full"; hole: Card[]; board: Card[]; name: string }[] {
  if (!s.table.hand!.result && !s.waiting) return []
  return (s.openings ?? []).map(({ seat, phase, hole }) => {
    const { cards, name } = openingProof(hole, phase === "par" ? [s.up] : [s.up, ...s.flop], phase)
    return { seat, phase, hole: cards.filter((c) => hole.includes(c)), board: cards.filter((c) => !hole.includes(c)), name }
  })
}

/** ¿Este asiento puede apostar o subir en esta ronda? */
export function canOpen(s: PFState, seat: number): boolean {
  const hole = s.table.hand!.players.find((p) => p.seat === seat)?.hole ?? []
  if (s.phase === "par") return opensPar(hole, s.up)
  if (s.phase === "full") return opensFull(hole, [s.up, ...s.flop])
  return true
}

// ── Mesa ──────────────────────────────────────────────────────────────────

export function createParFull(config: { cajita: number; luz: number }, players: { id: string; name: string }[]): TableState {
  if (players.length > PF_MAX_SEATS) throw new Error(`En Par o Full entran hasta ${PF_MAX_SEATS}`)
  return createTable({ ...DEFAULT_CONFIG, structure: "luz", ...config }, players)
}

/** En qué lugar de la rotación va: el tercero. */
const ROTATION_SLOT = 2
/** Las cartas son las de Hold'em Long; los juegos que se mezclan con Par o Full siempre lo incluyen. */
const CARDS: Variant = { game: "holdem", deck: "long" }

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/**
 * El juego de la mano `n` (1, 2, …) en la Mesa de La Cajita: cambia en cada
 * mano (la mesa online, en cambio, juega una vuelta entera con cada uno).
 * Cuando juegos y repartidor vuelven a coincidir se saltea uno, para que no
 * te toque siempre el mismo juego en el mismo lugar (6 juegos con 6 jugadores).
 */
export function gameForHand(t: TableState, n: number): Variant | "parFull" {
  const { variants, parFull } = t.config
  if (parFull === "solo") return "parFull"
  const games: (Variant | "parFull")[] = [...variants]
  if (parFull) games.splice(ROTATION_SLOT, 0, "parFull")
  const cycle = (games.length * t.seats.length) / gcd(games.length, t.seats.length)
  // Con dos juegos saltear uno sería repetir.
  const skipped = games.length > 2 ? Math.floor((n - 1) / cycle) : 0
  return games[(n - 1 + skipped) % games.length]
}

/** Empieza una mano: luz, 2 cartas para cada uno, la de la mesa y las tres tapadas. `deck` fijo es para tests. */
export function startParFull(t: TableState, rng: Rng = Math.random, sitOut: readonly number[] = [], deck?: Card[]): PFState {
  const table = startHand(t, rng, undefined, sitOut, CARDS, () => {})
  const s: PFState = {
    table,
    phase: "dos",
    up: 0,
    flop: [],
    deals: 0,
    waiting: null,
    opened: { par: [], full: [] },
    openings: [],
    toChange: null,
    changed: {},
    log: [],
  }
  dealNew(s, deck ?? shuffle(makeDeck("long"), rng))
  return s
}

/** Nadie abrió: cartas nuevas para los que seguían, con el mismo pozo y sin otra luz. */
export function redeal(prev: PFState, rng: Rng = Math.random, deck?: Card[]): PFState {
  if (!prev.waiting) throw new Error("No hay que repartir de nuevo")
  const s = structuredClone(prev)
  dealNew(s, deck ?? shuffle(makeDeck("long"), rng))
  return s
}

const inHand = (s: PFState) => s.table.hand!.players.filter((p) => !p.folded)
const able = (s: PFState) => inHand(s).filter((p) => !p.allIn).length

function dealNew(s: PFState, deck: Card[]) {
  const h = s.table.hand!
  h.deck = [...deck]
  h.aggressor = null
  s.deals++
  s.waiting = null
  s.opened = { par: [], full: [] }
  s.openings = []
  s.changed = {}
  s.toChange = null
  for (const p of h.players) p.hole = []
  dealUpTo(s, 2)
  s.up = h.deck.shift()!
  s.flop = h.deck.splice(0, 3)
  // Si ya nadie puede apostar, las 5 de una y derecho al par.
  if (able(s) < 2) {
    dealUpTo(s, 5)
    startRound(s, "par")
  } else startRound(s, "dos")
}

function dealUpTo(s: PFState, count: number) {
  const h = s.table.hand!
  while (inHand(s)[0].hole.length < count) for (const p of inHand(s)) p.hole.push(h.deck.shift()!)
}

/** Arranca una vuelta de apuestas. Habla primero `first` o, si no puede, el que sigue a su izquierda. */
function startRound(s: PFState, phase: PFPhase, first: number | null = null) {
  const h = s.table.hand!
  s.phase = phase
  h.currentBet = 0
  h.lastRaise = minBet(s.table.config)
  h.log = []
  for (const p of h.players) {
    p.streetBet = 0
    p.acted = false
    p.canRaise = true
  }
  h.preflopStart = Math.max(0, h.players.findIndex((p) => p.seat === first))
  h.toAct = firstToAct(h)
  onlyOpeners(s)
  if (h.toAct === null) closeRound(s)
}

/** En las aperturas, el que no la tiene no puede apostar ni subir. */
function onlyOpeners(s: PFState) {
  if (s.phase !== "par" && s.phase !== "full") return
  for (const p of s.table.hand!.players) if (!p.folded && p.canRaise && !canOpen(s, p.seat)) p.canRaise = false
}

/** Se cerró la vuelta: siguen las cartas, el flop, el cambio o el final. */
function closeRound(s: PFState) {
  const h = s.table.hand!
  switch (s.phase) {
    case "dos":
    case "tres":
    case "cuatro": {
      const next = s.phase === "dos" ? "tres" : s.phase === "tres" ? "cuatro" : "par"
      dealUpTo(s, CARDS_AT[next])
      // Mientras se reparte habla primero el último que apostó; a par abre siempre la mano.
      startRound(s, next, next === "par" ? null : (h.aggressor ?? null))
      return
    }
    case "par":
    case "full": {
      const phase = s.phase
      if (!isOpen(s, phase)) {
        h.toAct = null
        s.waiting = phase
        return
      }
      // Abierta por uno que está all-in y no podía apostar: también muestra.
      if (s.opened[phase].length === 0) for (const p of inHand(s)) if (canOpen(s, p.seat)) keepOpening(s, p.seat, phase)
      if (phase === "par") startRound(s, "full", s.opened.par[0] ?? null)
      else {
        s.phase = "cambio"
        h.toAct = null
        s.toChange = inHand(s)[0].seat
      }
      return
    }
    default:
      h.toAct = null
      settle(s.table, (p) => handOf([...p.hole, s.up, ...s.flop]))
  }
}

function isOpen(s: PFState, phase: "par" | "full"): boolean {
  if (s.opened[phase].length > 0) return true
  // Nadie apostó: igual está abierto si lo tiene alguien que no podía apostar.
  const nobodyCanBet = able(s) < 2
  return inHand(s).some((p) => (p.allIn || nobodyCanBet) && canOpen(s, p.seat))
}

function keepOpening(s: PFState, seat: number, phase: "par" | "full") {
  const hole = [...s.table.hand!.players.find((p) => p.seat === seat)!.hole]
  s.openings = [...(s.openings ?? []), { seat, phase, hole }]
}

/** Pasar, pagar, apostar, subir o irse. */
export function actParFull(prev: PFState, action: Action): PFState {
  const seat = prev.table.hand?.toAct
  let closed = false
  const table = act(prev.table, action, () => (closed = true))
  const s: PFState = structuredClone({ ...prev, table })
  const last = table.hand!.log[table.hand!.log.length - 1]
  s.log.push({ ...last, phase: s.phase, deal: s.deals })
  if (action.type === "raise" && (s.phase === "par" || s.phase === "full") && !s.opened[s.phase].includes(seat!)) {
    s.opened[s.phase].push(seat!)
    keepOpening(s, seat!, s.phase)
  }
  if (closed) closeRound(s)
  else onlyOpeners(s)
  return s
}

/** El que le toca cambia hasta 2 cartas (ninguna: se queda como está). */
export function changeCards(prev: PFState, cards: readonly Card[]): PFState {
  if (prev.toChange === null) throw new Error("No es momento de cambiar")
  if (cards.length > MAX_CHANGE || new Set(cards).size !== cards.length) throw new Error(`Se cambian hasta ${MAX_CHANGE} cartas`)
  const s = structuredClone(prev)
  const h = s.table.hand!
  const p = h.players.find((x) => x.seat === s.toChange)!
  if (!cards.every((c) => p.hole.includes(c))) throw new Error("Esa carta no es tuya")
  p.hole = [...p.hole.filter((c) => !cards.includes(c)), ...h.deck.splice(0, cards.length)]
  s.changed[p.seat] = cards.length
  const rest = inHand(s)
  const next = rest[rest.findIndex((x) => x.seat === p.seat) + 1]
  if (next) s.toChange = next.seat
  else {
    s.toChange = null
    startRound(s, "final", h.aggressor ?? null)
  }
  return s
}

/** Las cartas que arman cada mano ganadora, para resaltarlas (null si no se mostró). */
export function winningParFull(s: PFState): { table: Card[]; hole: Record<number, Card[]> } | null {
  const r = s.table.hand!.result
  if (!r?.showdown) return null
  const out: { table: Card[]; hole: Record<number, Card[]> } = { table: [], hole: {} }
  for (const pot of r.pots) {
    if (pot.eligible.length < 2) continue
    for (const seat of pot.winners) {
      const hole = s.table.hand!.players.find((p) => p.seat === seat)!.hole
      const { cards } = handOf([...hole, ...tableCards(s)])
      out.hole[seat] = hole.filter((c) => cards.includes(c))
      out.table.push(...cards.filter((c) => !hole.includes(c)))
    }
  }
  return out
}
