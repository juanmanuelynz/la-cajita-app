// Bots de Par o Full: la misma decisión que en la Mesa de práctica (`decide`
// de bot.ts: chance de ganar contra lo que hay que pagar), con la chance
// simulada para este juego. Cuenta nuestra, sin fuente: no hay nada publicado.
// Hay dos niveles, Fácil y Media: Media le gana a Fácil (medido en
// scripts/lab/par-full.ts), y el perfil Difícil no le ganó a Media de ninguna de
// las formas que probamos, así que en este juego juega como Media (números en
// docs/plan-jugar-contra-bots.md).
//
// Media lee lo que dicen las reglas: el que apostó en una apertura la tiene
// seguro. Y a quien apostó o subió le imagina la mejor de dos manos. No cuenta
// que los demás pueden mejorar al cambiar.

import { remainingDeck, type Card, type Rng } from "./cards"
import { BOT_PROFILES, botLevelOf, decide, type BotProfile } from "./bot"
import { combos } from "./evaluator"
import { canOpen, flopShown, opensFull, opensPar, scoreOf, type PFState } from "./par-full"
import { legalActions, potTotal, winnablePot, type Action } from "./table"

/** Como en el laboratorio (50) o un poco más: en el celular no tiene que trabarse. */
const TRIALS = 60
/** Las 16 formas de cambiar 0, 1 o 2 cartas de 5 (índices que se van). */
const CHANGES: number[][] = [[], ...combos(5, 1), ...combos(5, 2)]
/** Cuántas veces se vuelve a sortear la mano de uno que abrió hasta que la tenga. */
const TRIES = 25

/** ¿Apostó o subió en esta repartida? */
const didBet = (s: PFState, seat: number) => s.log.some((x) => x.seat === seat && x.deal === s.deals && x.to !== undefined)

/** Una mesa imaginada: las cartas que faltan, mías y de la mesa, y el mejor puntaje de los demás. */
function imagine(s: PFState, seat: number, reads: number, rng: Rng) {
  const h = s.table.hand!
  const mine = h.players.find((p) => p.seat === seat)!.hole
  const seen = flopShown(s) ? [s.up, ...s.flop] : [s.up]
  const deck = remainingDeck("long", [...mine, ...seen])
  let k = 0
  const draw = (): Card => {
    const j = k + Math.floor(rng() * (deck.length - k))
    ;[deck[k], deck[j]] = [deck[j], deck[k]]
    return deck[k++]
  }
  const board = [...seen]
  while (board.length < 4) board.push(draw())
  const own = [...mine]
  while (own.length < 5) own.push(draw())
  const spare = [draw(), draw()]
  let top = -1
  let ties = 0
  for (const p of h.players) {
    if (p.folded || p.seat === seat) continue
    const par = s.opened.par.includes(p.seat)
    const full = s.opened.full.includes(p.seat)
    const believe = (par || full) && rng() < reads
    const from = k
    const one = (): Card[] => {
      let hand: Card[] = []
      for (let t = 0; t < TRIES; t++) {
        k = from
        hand = [draw(), draw(), draw(), draw(), draw()]
        if (!believe || ((!par || opensPar(hand, s.up)) && (!full || opensFull(hand, board)))) break
      }
      return hand
    }
    // Las que se descartan vuelven al mazo: `draw` sortea entre todas las que quedan desde `from`.
    let score = scoreOf([...one(), ...board])
    if (didBet(s, p.seat) && rng() < reads) {
      const first = deck.slice(from, k)
      const other = one()
      const x = scoreOf([...other, ...board])
      const kept = x > score ? other : first
      score = Math.max(score, x)
      // Sus cartas quedan apartadas para los que faltan.
      kept.forEach((c, j) => {
        const at = deck.indexOf(c)
        ;[deck[from + j], deck[at]] = [deck[at], deck[from + j]]
      })
      k = from + 5
    }
    if (score > top) {
      top = score
      ties = 1
    } else if (score === top) ties++
  }
  return { own, spare, board, top, ties }
}

const share = (mine: number, top: number, ties: number) => (mine > top ? 1 : mine === top ? 1 / (ties + 1) : 0)

/** Chance de ganar de `seat`; antes del cambio, cambiando lo mejor posible. */
export function parFullEquity(s: PFState, seat: number, reads: number, rng: Rng = Math.random, trials = TRIALS): number {
  if (s.phase === "full" || s.phase === "cambio") return bestChange(s, seat, reads, rng, trials).equity
  let sum = 0
  for (let i = 0; i < trials; i++) {
    const g = imagine(s, seat, reads, rng)
    sum += share(scoreOf([...g.own, ...g.board]), g.top, g.ties)
  }
  return sum / trials
}

/** Qué conviene cambiar y la chance de ganar con ese cambio. */
export function bestChange(s: PFState, seat: number, reads: number, rng: Rng = Math.random, trials = TRIALS): { cards: Card[]; equity: number } {
  const hole = s.table.hand!.players.find((p) => p.seat === seat)!.hole
  const sums = CHANGES.map(() => 0)
  // Lo que se compara es la misma mesa imaginada con cada cambio, así la diferencia no es suerte.
  for (let i = 0; i < trials; i++) {
    const g = imagine(s, seat, reads, rng)
    CHANGES.forEach((out, c) => {
      const kept = g.own.filter((_, j) => !out.includes(j))
      sums[c] += share(scoreOf([...kept, ...g.spare.slice(0, out.length), ...g.board]), g.top, g.ties)
    })
  }
  let best = 0
  sums.forEach((x, c) => {
    if (x > sums[best] + 1e-9) best = c
  })
  return { cards: CHANGES[best].map((j) => hole[j]), equity: sums[best] / trials }
}

/**
 * Con qué perfil juega el bot. En la mesa de La Cajita puede haber de Difícil o
 * Nano: acá juegan como Media, que es lo más fuerte que medimos. `raw` (el
 * laboratorio) usa el perfil de su nivel tal cual. La personalidad no cuenta.
 */
function profileOf(s: PFState, seat: number, raw = false): BotProfile {
  const level = botLevelOf(s.table.seats[seat].id)
  return BOT_PROFILES[raw || level === "facil" ? level : "media"]
}

/** Chance de ganar para jugarse más de un tercio de las fichas antes de la última vuelta. */
const CLEAR_EDGE = 0.65

export interface PFDecision {
  action: Action
  reason: string
}

/** Lo que hace el bot al que le toca hablar. */
export function parFullDecide(s: PFState, rng: Rng = Math.random, trials = TRIALS, raw = false): PFDecision {
  const legal = legalActions(s.table)
  if (!legal) throw new Error("No le toca hablar a nadie")
  const h = s.table.hand!
  const p = profileOf(s, legal.seat, raw)
  const opponents = h.players.filter((x) => !x.folded && x.seat !== legal.seat).length
  const equity = parFullEquity(s, legal.seat, p.reads, rng, trials)
  const d = decide(
    {
      legal,
      pot: winnablePot(h, legal.seat, legal.toCall),
      opponents,
      equity,
      chip: s.table.config.chip,
      // Solo la última vuelta es como un river: antes todavía faltan cartas.
      street: s.phase === "final" ? "river" : "preflop",
      raises: h.log.filter((x) => x.to !== undefined).length,
    },
    rng,
    p,
  )
  // Antes del final faltan cartas y vueltas: sin una ventaja clara no se juega un tercio de lo que tiene.
  if (s.phase !== "final" && d.action.type === "raise" && d.action.to > legal.maxTo / 3 && equity < CLEAR_EDGE) {
    const cap = Math.floor(legal.maxTo / 3 / s.table.config.chip) * s.table.config.chip
    if (cap >= legal.minTo) return { action: { type: "raise", to: cap }, reason: d.reason }
    return { action: legal.canCheck ? { type: "check" } : { type: "call" }, reason: `${legal.canCheck ? "Pasó" : "Pagó sin subir"}: tenía ${Math.round(equity * 100)}% de ganar y falta mucho` }
  }
  // Con apertura y una mano normal para arriba, abre: si pasan todos, se reparte de nuevo y la pierde.
  if ((s.phase === "par" || s.phase === "full") && d.action.type === "check" && legal.canRaise && equity * (opponents + 1) >= 1 && canOpen(s, legal.seat)) {
    const chip = s.table.config.chip
    const to = Math.max(legal.minTo, Math.min(legal.maxTo, Math.round((potTotal(h) * 0.4) / chip) * chip))
    return { action: { type: "raise", to }, reason: `Abrió a ${s.phase}: tenía ${Math.round(equity * 100)}% de ganar` }
  }
  return { action: d.action, reason: d.reason }
}

/** Las cartas que cambia el bot. El Fácil no lee a nadie, pero cambia bien. */
export const parFullChange = (s: PFState, rng: Rng = Math.random, trials = TRIALS, raw = false) => bestChange(s, s.toChange!, profileOf(s, s.toChange!, raw).reads, rng, trials).cards
