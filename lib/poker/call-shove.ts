// "¿Pagás el all-in?" (Entrenar → Torneo): uno va all-in con pocas ciegas, los
// demás se fueron y te toca a vos, en cualquier lugar y lejos o cerca de los
// premios. La cuenta es la de PokerStrategy, "Preflop Strategy (3): Calling and
// Isolating All-Ins Charts":
//   lo que hay que ganar por las fichas
//   + la ventaja extra por los premios, según cuántos quedan
//   + 0,5 puntos por cada uno que falta hablar
// contra las manos con las que va all-in ese lugar (tourney.ts).
// En La burbuja (bubble.ts) los premios se cuentan exactos; acá va el promedio
// que publica la fuente, que supone que todos tienen fichas parecidas.

import type { Card, Rng } from "./cards"
import { BUBBLE_CLOSE, caseOf, pushEquity, teaches, type BubbleCase, type CallMath } from "./bubble"
import { deal } from "./equity"
import type { PositionName } from "./positions"
import { handClass, type HandClass } from "./preflop"
import { tourneyGroup } from "./tourney"

export const CALL_SOURCE = "https://www.pokerstrategy.com/strategy/sit-and-go/preflop-strategy-calling-isolating-all-ins-charts/"

const SEATS: Record<6 | 7 | 8, PositionName[]> = {
  6: ["UTG", "HJ", "CO", "BTN", "SB", "BB"],
  7: ["UTG", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
  8: ["UTG", "UTG+1", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
}

/**
 * Momentos de un torneo de 180 con la ventaja extra promedio que publica la
 * fuente. Ahí cobran 27: con 28 es la burbuja. "10 a 7" va de 10,6 a 10,8.
 */
export const CALL_STAGES = [
  { left: 60, extra: 0.058, seats: SEATS[8], text: "Quedan 60 y cobran 27." },
  { left: 28, extra: 0.088, seats: SEATS[7], text: "Quedan 28 y cobran 27: es la burbuja." },
  { left: 19, extra: 0.067, seats: SEATS[6], text: "Quedan 19 y ya cobran todos." },
  { left: 8, extra: 0.107, seats: SEATS[8], text: "Es la mesa final: quedan 8." },
] as const satisfies readonly { left: number; extra: number; seats: PositionName[]; text: string }[]
export type CallStage = (typeof CALL_STAGES)[number]

/** Lo que se suma por cada uno que falta hablar después de vos. */
export const BEHIND_EXTRA = 0.005

/** Ciegas y ante (los de La burbuja). */
export const CALL_BLINDS = { small: 400, big: 800, ante: 50 } as const

export interface CallShoveDrill extends CallMath {
  kind: "callShove"
  stage: CallStage
  /** Índices en `stage.seats`: quién fue all-in y vos. */
  shover: number
  hero: number
  /** Fichas de todos, parecidas. */
  stack: number
  toCall: number
  pot: number
  /** Cuántos faltan hablar después de vos. */
  behind: number
  cards: Card[]
  hand: HandClass
  equity: number
  call: boolean
  case: BubbleCase
  close: boolean
}

const blindOf = (pos: PositionName) => (pos === "SB" ? CALL_BLINDS.small : pos === "BB" ? CALL_BLINDS.big : 0)

/** La cuenta de la fuente, sin las cartas. */
export function callMath(stage: CallStage, shover: number, hero: number, stack: number) {
  const { ante } = CALL_BLINDS
  const seats: readonly PositionName[] = stage.seats
  // El all-in ya incluye su ante y su ciega.
  const pot = stack + seats.reduce((a, p, i) => a + (i === shover ? 0 : ante + blindOf(p)), 0)
  const toCall = stack - ante - blindOf(seats[hero])
  const behind = seats.length - 1 - hero
  const needChips = toCall / (pot + toCall)
  return {
    toCall,
    pot,
    behind,
    needChips,
    needPrizes: needChips + stage.extra + behind * BEHIND_EXTRA,
    group: tourneyGroup(seats[shover], seats.length)!,
    bigs: stack / CALL_BLINDS.big,
  }
}

export function makeCallShove(rng: Rng = Math.random): CallShoveDrill {
  const r = rng()
  const want: BubbleCase = r < 0.4 ? "trap" : r < 0.75 ? "call" : "fold"
  let last: CallShoveDrill | null = null
  for (let i = 0; i < 40; i++) {
    const stage = CALL_STAGES[Math.floor(rng() * CALL_STAGES.length)]
    const shover = Math.floor(rng() * (stage.seats.length - 1))
    // La mitad de las veces, en la ciega grande: es donde más se paga.
    const hero = rng() < 0.5 ? stage.seats.length - 1 : shover + 1 + Math.floor(rng() * (stage.seats.length - 1 - shover))
    // De 4 a 13 ciegas, donde hay tabla.
    const stack = Math.round(((4 + rng() * 9.4) * CALL_BLINDS.big) / 100) * 100
    const m = callMath(stage, shover, hero, stack)
    for (let j = 0; j < 25; j++) {
      const cards = deal({ game: "holdem", deck: "long" }, 1, 2, 0, rng).holes[0]
      const hand = handClass(cards[0], cards[1])
      const equity = pushEquity(hand, m.group, m.bigs)
      const kind = caseOf(equity, m)
      last = {
        kind: "callShove",
        stage,
        shover,
        hero,
        stack,
        ...m,
        cards,
        hand,
        equity,
        call: kind === "call",
        case: kind,
        close: Math.abs(equity - m.needPrizes) < BUBBLE_CLOSE,
      }
      if (kind === want && !last.close && teaches(kind, equity, m)) return last
    }
  }
  return last!
}
