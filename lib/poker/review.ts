// Repaso de la mano (Mesa de práctica): en cada momento en que te apostaron,
// ¿pagar o irte estuvo bien? Misma cuenta que "¿Call o fold?": lo que pagás
// sobre el pozo que queda si pagás (pot odds) contra tu chance de ganar.
//
// La chance se juzga con lo que sabías en ese momento: contra las manos que
// podía tener cada rival según cómo apostó, como las lee un bot Difícil
// (`estimateRangeEquity` + `keepFor`). Al lado, de dato, la chance real contra
// sus cartas, si se vieron al final. No cuenta lo que puedas ganar después
// (como en "¿Call o fold?").
//
// En torneo, además, cuenta los premios (icm.ts): lo que hace falta ganar para
// que pagar convenga en premios, no en fichas.

import type { Rng } from "./cards"
import { BOT_PROFILES, BOT_TRIALS, estimateRangeEquity, keepFor } from "./bot"
import { computeEquity } from "./equity"
import { icmOne, neededEquity } from "./icm"
import type { ActionLog, BettingStreet, HandState, Structure, TableState } from "./table"

/** Diferencia (en chance) por debajo de la cual pagar o irte da casi lo mismo. */
export const REVIEW_CLOSE = 0.03

/** Cartas de la mesa que había en cada calle. */
const BOARD_AT: Record<BettingStreet, number> = { preflop: 0, flop: 3, turn: 4, river: 5 }

export interface ReviewSpot {
  street: BettingStreet
  /** Índice en el log de tu decisión. */
  index: number
  /** Lo que tenías que poner para pagar. */
  toCall: number
  /** Pozo que podés ganar, antes de pagar (con la apuesta del rival, sin lo que le sobra si tiene más que vos). */
  pot: number
  /** Chance mínima para que pagar convenga: toCall / (pot + toCall). */
  needed: number
  /** Qué hiciste: seguir (pagar o subir) o irte. */
  played: "call" | "raise" | "fold"
  /** Rivales que seguían en la mano en ese momento. */
  opponents: number[]
  /** Lo que había puesto cada uno en la mano (sin tu decisión), por asiento. */
  committed: Record<number, number>
  /** El que apostó o subió último. */
  bettor: number
}

/** Los premios de un torneo y las fichas de todos, para contar en premios. */
export interface ReviewPrizes {
  /** % de cada puesto que cobra. */
  prizes: readonly number[]
  /** Fichas de los que están en las otras mesas. */
  others: readonly number[]
}

export interface ReviewedSpot extends ReviewSpot {
  /** En torneo: chance mínima contando los premios (la que decide el veredicto). */
  neededPrizes?: number
  /** Tu chance con lo que sabías (contra sus manos posibles). */
  equity: number
  /** Tu chance contra sus cartas reales (null si no se vieron todas). */
  actual: number | null
  /** "bien" / "mal" según tu decisión, o "justo" si da casi lo mismo. */
  verdict: "bien" | "mal" | "justo"
}

/** Fichas de cada uno al empezar la mano (antes de ciegas, ante o luz). */
export function startStacks(t: TableState): Record<number, number> {
  const h = t.hand
  return Object.fromEntries(
    (h?.players ?? []).map((p) => [p.seat, t.seats[p.seat].stack + p.committed - (h!.result?.won[p.seat] ?? 0)]),
  )
}

/**
 * Los momentos de la mano en que te apostaron (alguien apostó o subió en la
 * calle y te tocaba pagar algo). Rápido: no calcula chances. `start`: fichas de
 * cada uno al empezar (`startStacks`); sin eso, si te fuiste ante una apuesta más
 * grande que tus fichas, no se sabe que pagabas menos.
 */
export function reviewSpots(h: HandState, seat: number, structure: Structure, bigBlind: number, start?: Record<number, number>): ReviewSpot[] {
  // Lo que puso cada uno sin hablar (luz o ciegas) = lo comprometido menos lo del log.
  const fromLog = new Map<number, number>()
  for (const x of h.log) fromLog.set(x.seat, (fromLog.get(x.seat) ?? 0) + x.amount)
  const posted = new Map(h.players.map((p) => [p.seat, p.committed - (fromLog.get(p.seat) ?? 0)]))
  const put = new Map(posted)

  const folded = new Set<number>()
  const spots: ReviewSpot[] = []
  let street: BettingStreet | null = null
  let streetBet = new Map<number, number>()
  let current = 0
  let betMade = false
  let bettor = -1
  h.log.forEach((x: ActionLog, i) => {
    if (x.street !== street) {
      street = x.street
      // Con ciegas, antes del flop la chica y la grande ya cuentan como apuesta de la calle (la luz no).
      streetBet = new Map(street === "preflop" && structure === "ciegas" ? [...posted] : [])
      current = street === "preflop" && structure === "ciegas" ? bigBlind : 0
      betMade = false
    }
    const mine = streetBet.get(x.seat) ?? 0
    if (x.seat === seat && betMade && current > mine && x.action !== "check") {
      const already = put.get(seat) ?? 0
      const behind = start?.[seat] === undefined ? Infinity : start[seat] - already
      const toCall = x.action === "call" || (x.action === "allIn" && x.to === undefined) ? x.amount : Math.min(current - mine, behind)
      // De lo que puso cada uno, solo podés ganar hasta lo que ponés vos: lo que le sobra vuelve al dueño.
      const limit = already + toCall
      const pot = [...put].reduce((a, [s, c]) => a + (s === seat ? c : Math.min(c, limit)), 0)
      spots.push({
        street: x.street,
        index: i,
        toCall,
        pot,
        needed: toCall / (pot + toCall),
        played: x.action === "fold" ? "fold" : x.to !== undefined ? "raise" : "call",
        opponents: h.players.filter((p) => p.seat !== seat && !folded.has(p.seat)).map((p) => p.seat),
        committed: Object.fromEntries(put),
        bettor,
      })
    }
    put.set(x.seat, (put.get(x.seat) ?? 0) + x.amount)
    if (x.to !== undefined) {
      streetBet.set(x.seat, x.to)
      current = Math.max(current, x.to)
      betMade = true
      bettor = x.seat
    } else streetBet.set(x.seat, mine + x.amount)
    if (x.action === "fold") folded.add(x.seat)
  })
  return spots
}

/** ¿Se jugó con ante? Alguien que no es ciega puso algo antes de hablar (o, mano a mano, la grande puso de más). */
function hasAnte(h: HandState, bigBlind: number): boolean {
  const posted = h.players.map((p) => p.committed - h.log.filter((x) => x.seat === p.seat).reduce((a, x) => a + x.amount, 0))
  return posted.slice(2).some((x) => x > 0) || Math.max(...posted) > bigBlind
}

/** Lo bueno o malo de una decisión según la chance y lo necesario. */
export function verdictFor(played: ReviewSpot["played"], equity: number, needed: number): ReviewedSpot["verdict"] {
  if (Math.abs(equity - needed) < REVIEW_CLOSE) return "justo"
  const shouldPlay = equity >= needed
  return (played !== "fold") === shouldPlay ? "bien" : "mal"
}

/**
 * La chance que hace falta contando los premios: cuánto valen tus fichas si te
 * vas, si pagás y ganás y si pagás y perdés. Como la cuenta en fichas, supone
 * que después no se apuesta más; si te vas o perdés, el pozo va para el que apostó.
 */
export function neededWithPrizes(s: ReviewSpot, seat: number, start: Record<number, number>, p: ReviewPrizes): number {
  const seats = Object.keys(start).map(Number)
  const total = Object.values(s.committed).reduce((a, b) => a + b, 0)
  /** Lo que vale tu lugar si pagás `paid` y te llevás `won`; el resto del pozo, para el que apostó. */
  const worth = (paid: number, won: number) => {
    const chips = seats.map((x) => start[x] - (s.committed[x] ?? 0) + (x === seat ? won - paid : x === s.bettor ? total + paid - won : 0))
    return icmOne([...chips, ...p.others], p.prizes, seats.indexOf(seat))
  }
  return neededEquity(worth(0, 0), worth(s.toCall, s.pot + s.toCall), worth(s.toCall, 0))
}

/** El repaso completo: chances con lo que sabías y contra las cartas reales. */
export function reviewHand(
  h: HandState,
  seat: number,
  structure: Structure,
  bigBlind: number,
  rng: Rng = Math.random,
  trials = BOT_TRIALS[h.variant.game] * 2,
  /** Calcular también la chance contra las cartas que se vieron. */
  withActual = true,
  /** Cuánto farolea cada rival, si se sabe (los bots con estilo). Sin dato, como lee un bot Difícil. */
  bluffMixOf: (seat: number) => number | undefined = () => undefined,
  /** Fichas de cada uno al empezar la mano (`startStacks`). */
  start?: Record<number, number>,
  /** Torneo con premios: el veredicto los cuenta. */
  prizes?: ReviewPrizes | null,
): ReviewedSpot[] {
  const me = h.players.find((p) => p.seat === seat)
  if (!me) return []
  const read = BOT_PROFILES.dificil
  // Torneo = ciegas con ante.
  const tourneyBig = structure === "ciegas" && hasAnte(h, bigBlind) ? bigBlind : undefined
  // Cartas de rivales que se vieron al final (los que llegaron a mostrar).
  const shown = new Set(h.result?.showdown ? h.players.filter((p) => !p.folded).map((p) => p.seat) : [])
  return reviewSpots(h, seat, structure, bigBlind, start).map((s) => {
    const board = h.board.slice(0, BOARD_AT[s.street])
    const before = { ...h, street: s.street, log: h.log.slice(0, s.index) }
    const ranges = s.opponents.map((o) => ({ keep: Math.pow(keepFor(before, o, tourneyBig), read.reads), bluffMix: bluffMixOf(o) ?? read.bluffMix }))
    const equity = estimateRangeEquity(me.hole, board, h.variant, ranges, trials, rng)
    let actual: number | null = null
    if (withActual && s.opponents.length > 0 && s.opponents.every((o) => shown.has(o))) {
      const holes = [me.hole, ...s.opponents.map((o) => h.players.find((p) => p.seat === o)!.hole)]
      actual = computeEquity(holes, board, h.variant, { trials: 4000, rng }).equity[0]
    }
    const neededPrizes = prizes && start ? neededWithPrizes(s, seat, start, prizes) : undefined
    return { ...s, equity, actual, ...(neededPrizes !== undefined && { neededPrizes }), verdict: verdictFor(s.played, equity, neededPrizes ?? s.needed) }
  })
}
