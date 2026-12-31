// "La burbuja" (Entrenar → Torneo): falta que se vaya uno para cobrar, alguien
// va all-in y vos, en la ciega grande, sos el último: ¿pagás o fold? Se compara
// la cuenta de siempre (fichas) con la de los premios (icm.ts).
//
// De afuera (PokerStrategy): los premios, las ciegas de cada torneo en esa
// etapa ("Bubble Strategy (3)") y con qué manos va all-in cada lugar
// (tourney.ts). Esas tablas suponen que los premios todavía no pesan: en la
// burbuja el que tiene muchas fichas puede ir all-in con más manos.
// Nuestro: cómo se reparten las fichas entre los que quedan, al azar.

import { deal } from "./equity"
import type { Card, Rng } from "./cards"
import { PUSH_EQUITY } from "./bubble-data"
import { icm, neededEquity } from "./icm"
import { PRIZES } from "./payouts"
import type { PositionName } from "./positions"
import { comboCount, gridClasses, handClass, type HandClass } from "./preflop"
import { PUSH_BELOW, tourneyGroup, tourneyPercent, tourneyPlays, type TourneyGroup } from "./tourney"

/** Los torneos en los que la burbuja se juega en una sola mesa: la cuenta es exacta. */
export const BUBBLE_FIELDS = [
  { players: 18, prizes: PRIZES[18], seats: ["HJ", "CO", "BTN", "SB", "BB"], small: 300, big: 600, ante: 50 },
  { players: 27, prizes: PRIZES[27], seats: ["UTG", "HJ", "CO", "BTN", "SB", "BB"], small: 400, big: 800, ante: 50 },
  {
    players: 45,
    prizes: PRIZES[45],
    seats: ["UTG", "UTG+1", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
    small: 400,
    big: 800,
    ante: 50,
  },
] as const satisfies readonly { players: number; prizes: readonly number[]; seats: readonly PositionName[]; small: number; big: number; ante: number }[]
export type BubbleField = (typeof BUBBLE_FIELDS)[number]

/** Fichas con las que arranca cada uno en esos torneos. */
export const START_CHIPS = 1500
/** Menos que esto entre tu chance y la que hace falta: las dos valen. */
export const BUBBLE_CLOSE = 0.02

export interface BubbleSpot {
  field: BubbleField
  /** Fichas de cada uno antes de poner ciegas y ante, en el orden en que hablan (la grande, vos, al final). */
  stacks: number[]
  /** Quién fue all-in (índice en `stacks`). */
  shover: number
}

export interface BubbleMath {
  /** Lo que tenés que poner para pagar. */
  toCall: number
  /** Lo que hay en el pozo antes de que pagues (sin lo que al otro le sobra). */
  pot: number
  /** Chance que hace falta contando solo fichas, y contando los premios. */
  needChips: number
  needPrizes: number
  /** Cuánto valen tus fichas, en % del total de premios, según lo que pase. */
  value: { fold: number; win: number; lose: number }
  /** El lugar y las ciegas en juego del que fue all-in, para su tabla. */
  group: TourneyGroup
  bigs: number
}

/** Fichas de todos si te vas, si pagás y ganás y si pagás y perdés. */
export function bubbleOutcomes({ field, stacks, shover }: BubbleSpot) {
  const { small, big, ante } = field
  const me = stacks.length - 1
  const after = stacks.map((s, i) => s - ante - (field.seats[i] === "SB" ? small : i === me ? big : 0))
  /** Lo que se juegan entre los dos, sin el ante. */
  const match = Math.min(stacks[shover], stacks[me]) - ante
  const pot = stacks.reduce((a, b) => a + b, 0) - after.reduce((a, b) => a + b, 0)
  const own = field.seats[shover] === "SB" ? small : 0
  const fold = after.map((s, i) => (i === shover ? s + pot : s))
  // Con lo que cada uno de los dos pone de más hasta `match`.
  const both = after.map((s, i) => (i === shover ? s - (match - own) : i === me ? s - (match - big) : s))
  const full = pot + (match - own) + (match - big)
  const give = (to: number) => both.map((s, i) => (i === to ? s + full : s))
  return { fold, win: give(me), lose: give(shover), toCall: match - big, pot: full - (match - big) }
}

export function bubbleMath(spot: BubbleSpot): BubbleMath {
  const { field, stacks, shover } = spot
  const me = stacks.length - 1
  const o = bubbleOutcomes(spot)
  const value = { fold: icm(o.fold, field.prizes)[me], win: icm(o.win, field.prizes)[me], lose: icm(o.lose, field.prizes)[me] }
  return {
    toCall: o.toCall,
    pot: o.pot,
    needChips: neededEquity(o.fold[me], o.win[me], o.lose[me]),
    needPrizes: neededEquity(value.fold, value.win, value.lose),
    value,
    group: tourneyGroup(field.seats[shover], stacks.length)!,
    // Como dice la fuente: valen las fichas del que menos tiene, entre él y el que más tiene de los que faltan hablar.
    bigs: Math.min(stacks[shover], Math.max(...stacks.slice(shover + 1))) / field.big,
  }
}

const GROUP_ORDER: TourneyGroup[] = ["EP", "MP", "CO", "BU", "SB"]
const bucketOf = (bigs: number) => PUSH_BELOW.filter((b) => bigs < b).length - 1

/** Tu chance contra las manos con las que va all-in. */
export const pushEquity = (hand: HandClass, group: TourneyGroup, bigs: number) =>
  PUSH_EQUITY[hand][GROUP_ORDER.indexOf(group) * PUSH_BELOW.length + bucketOf(bigs)] / 1000

/** Lo que hace falta para saber si se paga un all-in (La burbuja y ¿Pagás el all-in?). */
export type CallMath = Pick<BubbleMath, "needChips" | "needPrizes" | "group" | "bigs">

export const pushShare = (m: CallMath) => tourneyPercent("push", m.group, m.bigs)
export const pushes = (hand: HandClass, m: CallMath) => tourneyPlays("push", m.group, hand, m.bigs)

/** ¿Se paga con esta mano? Con los premios, o contando solo fichas. */
export const callsWith = (hand: HandClass, m: CallMath, by: "chips" | "prizes") =>
  pushEquity(hand, m.group, m.bigs) >= (by === "chips" ? m.needChips : m.needPrizes)

const CLASSES = gridClasses("long").flat()
export const callShare = (m: CallMath, by: "chips" | "prizes") =>
  CLASSES.reduce((a, c) => a + (callsWith(c, m, by) ? comboCount(c) : 0), 0) / 1326

/** Lo que cambia con la mano que te toca: `trap` es call en fichas y fold con los premios. */
export type BubbleCase = "trap" | "call" | "fold"

export interface BubbleDrill extends BubbleSpot, BubbleMath {
  kind: "bubble"
  cards: Card[]
  hand: HandClass
  equity: number
  /** Lo correcto, contando los premios. */
  call: boolean
  case: BubbleCase
  close: boolean
}

/** Fichas al azar para los que quedan: nadie con menos de 3 ciegas, y entre todos las del torneo. */
function randomStacks(field: BubbleField, rng: Rng): number[] {
  const total = field.players * START_CHIPS
  const min = field.big * 3
  const free = total - min * field.seats.length
  const w = field.seats.map(() => rng() ** 2 + 0.03)
  const sum = w.reduce((a, b) => a + b, 0)
  const stacks = w.map((x) => min + Math.floor((free * x) / sum / 100) * 100)
  // Lo que falta por redondear, al que más tiene.
  stacks[stacks.indexOf(Math.max(...stacks))] += total - stacks.reduce((a, b) => a + b, 0)
  return stacks
}

/** Alguien va all-in con las ciegas para las que hay tabla (de 4 a menos de 14). */
function randomSpot(rng: Rng): BubbleSpot & BubbleMath {
  for (;;) {
    const field = BUBBLE_FIELDS[Math.floor(rng() * BUBBLE_FIELDS.length)]
    const stacks = randomStacks(field, rng)
    const shover = Math.floor(rng() * (stacks.length - 1))
    const spot = { field, stacks, shover }
    const m = bubbleMath(spot)
    if (m.bigs >= 4 && m.bigs < 14 && m.toCall > 0) return { ...spot, ...m }
  }
}

export const caseOf = (equity: number, m: CallMath): BubbleCase =>
  equity >= m.needPrizes ? "call" : equity >= m.needChips ? "trap" : "fold"

/** Que haga pensar: ni AA para pagar, ni 7-2 para irse, ni una trampa que por fichas era por un pelo. */
export const teaches = (kind: BubbleCase, equity: number, m: CallMath) =>
  kind === "trap" ? equity > m.needChips + 0.04 : kind === "call" ? equity < m.needPrizes + 0.15 : equity > m.needChips - 0.12

export function makeBubble(rng: Rng = Math.random): BubbleDrill {
  // Lo que se viene a aprender es la trampa: sale casi la mitad de las veces.
  const r = rng()
  const want: BubbleCase = r < 0.45 ? "trap" : r < 0.8 ? "call" : "fold"
  let last: BubbleDrill | null = null
  for (let i = 0; i < 40; i++) {
    const spot = randomSpot(rng)
    for (let j = 0; j < 25; j++) {
      const cards = deal({ game: "holdem", deck: "long" }, 1, 2, 0, rng).holes[0]
      const hand = handClass(cards[0], cards[1])
      const equity = pushEquity(hand, spot.group, spot.bigs)
      const kind = caseOf(equity, spot)
      last = {
        kind: "bubble",
        ...spot,
        cards,
        hand,
        equity,
        call: kind === "call",
        case: kind,
        close: Math.abs(equity - spot.needPrizes) < BUBBLE_CLOSE,
      }
      if (kind === want && !last.close && teaches(kind, equity, spot)) return last
    }
  }
  return last!
}
