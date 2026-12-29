// "Quedan los últimos 20": un torneo con varias mesas a la vez (Mesa de
// práctica → Torneo). Vos jugás la tuya; las otras las juegan bots con el mismo
// motor, una mano por cada mano tuya. Así cuántos caen y cuándo no es un número
// inventado: sale de las manos que se juegan.
//
// Puro y guardable: la mesa tuya va aparte (la misma TableState de siempre, vos
// en el asiento 0) y acá están las otras mesas y los puestos.

import type { Rng } from "./cards"
import { botAct } from "./bot"
import { chipsOf, createTable, setAway, startHand, type TableConfig, type TableState } from "./table"
import { alive, withLevel, type BlindLevel } from "./tournament"
import type { Variant } from "./variants"

const HERO = 0
/** Las otras mesas no se ven: sus bots hacen la cuenta con menos simulaciones, para no trabar el celular. */
export const OTHER_TRIALS = 80
/** Más que esto son demasiadas mesas para jugar a la vez en un celular. */
export const FIELD_MAX = 50

export interface FieldState {
  /** Cuántos quedaban al arrancar. */
  total: number
  /** Lugares por mesa (depende del juego y del mazo). */
  cap: number
  others: TableState[]
  /** Los que ya cayeron, del último al primero que cayó. */
  out: { name: string; place: number }[]
  /** Última mano tuya ya cerrada (con los puestos dados en todas las mesas). */
  settled: number
  /** Tu puesto por fichas al arrancar y ahora. */
  startRank: number
  rank: number
  /** Cuántos cayeron en las otras mesas en la última mano. */
  outElsewhere: number
  /** Lo que cambió en tu mesa para esta mano (se sumó alguien, mesa final). */
  news: string | null
}

// ── Fichas de arranque ──────────────────────────────────────────────────────

export interface FieldStacks {
  left: number
  average: number
  first: number
  last: number
  own: number
}

/**
 * Fichas de cada uno (0 = vos): el primero, el último y vos tienen lo que se
 * pidió, y el resto va escalonado entre el último y el primero para que el
 * promedio dé justo. Todo de a `step`. Si no hay forma, dice por qué.
 */
export function fieldStacks(f: FieldStacks, step: number): { stacks: number[] } | { error: string } {
  const { left, average, first, last, own } = f
  if (last > average || first < average) return { error: "El promedio tiene que estar entre el último y el primero." }
  if (own < last || own > first) return { error: "Tus fichas tienen que estar entre las del último y las del primero." }
  const fixed = [own]
  if (own < first) fixed.push(first)
  if (own > last || first === last) fixed.push(last)
  // Todos iguales: vos ya sos el primero y el último.
  if (first === last) fixed.length = 1
  const rest = left - fixed.length
  const need = average * left - fixed.reduce((a, b) => a + b, 0)
  if (need > rest * first) return { error: "El promedio no da: subí al primero o bajá el promedio." }
  if (need < rest * last) return { error: "El promedio no da: bajá al último o subí el promedio." }
  // Una curva entre el último y el primero; `p` se busca para que la suma dé.
  const at = (p: number) => Array.from({ length: rest }, (_, i) => last + (first - last) * Math.pow((i + 1) / (rest + 1), p))
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  let lo = Math.log(1e-4)
  let hi = Math.log(1e4)
  for (let k = 0; k < 80; k++) {
    const mid = (lo + hi) / 2
    if (sum(at(Math.exp(mid))) > need) lo = mid
    else hi = mid
  }
  const out = at(Math.exp((lo + hi) / 2)).map((x) => Math.min(first, Math.max(last, Math.round(x / step) * step)))
  // Lo que falta o sobra por redondear, de a una ficha y sin pasarse de los topes.
  let diff = need - sum(out)
  for (let i = 0, idle = 0; diff !== 0 && idle < rest; i = (i + 1) % rest) {
    const d = Math.sign(diff) * Math.min(step, Math.abs(diff))
    if (out[i] + d <= first && out[i] + d >= last) {
      out[i] += d
      diff -= d
      idle = 0
    } else idle++
  }
  return { stacks: [own, ...fixed.slice(1), ...out] }
}

// ── Mesas ───────────────────────────────────────────────────────────────────

const aliveSeats = (t: TableState) => t.seats.map((_, i) => i).filter((i) => alive(t, i))
const everyone = (hero: TableState, others: TableState[]) => [hero, ...others].flatMap((t) => aliveSeats(t).map((i) => t.seats[i].stack))
export const playersLeft = (f: FieldState) => f.total - f.out.length

function rankOf(hero: TableState, others: TableState[]): number {
  const mine = hero.seats[HERO].stack
  return 1 + everyone(hero, others).filter((x) => x > mine).length
}

function shuffled<T>(xs: readonly T[], rng: Rng): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Con muchos bots los apodos se repiten: el segundo "La Araña" es "La Araña 2". */
function uniqueNames<T extends { name: string }>(players: T[]): T[] {
  const seen = new Map<string, number>()
  return players.map((p) => {
    const n = (seen.get(p.name) ?? 0) + 1
    seen.set(p.name, n)
    return n === 1 ? p : { ...p, name: `${p.name} ${n}` }
  })
}

/**
 * Arma el torneo: `players[0]` sos vos y `players[1]` (Nano, si está) se sienta
 * siempre en tu mesa; los demás y las fichas se sortean. Todavía sin repartir.
 */
export function newField(
  config: TableConfig,
  players: { id: string; name: string }[],
  stacks: number[],
  cap: number,
  rng: Rng = Math.random,
): { hero: TableState; field: FieldState } {
  const total = players.length
  const [me, first, ...bots] = uniqueNames(players)
  const seated = [me, first, ...shuffled(bots, rng)]
  const chips = [stacks[0], ...shuffled(stacks.slice(1), rng)]
  const count = Math.ceil(total / cap)
  const tables: TableState[] = []
  for (let k = 0, from = 0; k < count; k++) {
    const size = Math.floor(total / count) + (k < total % count ? 1 : 0)
    const t = createTable(config, seated.slice(from, from + size))
    t.seats.forEach((s, i) => (s.stack = chips[from + i]))
    t.button = Math.floor(rng() * size) - 1
    tables.push(t)
    from += size
  }
  const [hero, ...others] = tables
  const rank = rankOf(hero, others)
  return { hero, field: { total, cap, others, out: [], settled: 0, startRank: rank, rank, outElsewhere: 0, news: null } }
}

/** Una jugada de una de las otras mesas. */
export const stepOther = (t: TableState, rng: Rng = Math.random): TableState => botAct(t, rng, OTHER_TRIALS).table

/** Terminó la mano en todas las mesas. */
export const roundDone = (hero: TableState, f: FieldState) => !!hero.hand?.result && f.others.every((t) => !!t.hand?.result)

/**
 * Cierra la mano en todas las mesas: los que se quedaron sin fichas quedan
 * afuera con su puesto (si caen varios juntos, mejor el que tenía más).
 * `heroPlace`: tu puesto si terminó para vos.
 */
export function settleRound(hero: TableState, f: FieldState): { hero: TableState; field: FieldState; heroPlace: number | null } {
  if (!roundDone(hero, f) || f.settled === hero.hand!.number) return { hero, field: f, heroPlace: null }
  const tables = [hero, ...f.others]
  const busted = tables
    .flatMap((t, k) => t.seats.map((s, seat) => ({ k, seat, name: s.name, had: t.hand!.players.find((p) => p.seat === seat)?.committed ?? 0 })))
    .filter((b) => !tables[b.k].seats[b.seat].away && tables[b.k].seats[b.seat].stack === 0)
    .sort((a, b) => b.had - a.had)
  const left = playersLeft(f) - busted.length
  let heroPlace: number | null = null
  const fallen = busted.map((b, i) => {
    const place = left + 1 + i
    if (b.k === 0 && b.seat === HERO) heroPlace = place
    tables[b.k] = setAway(tables[b.k], b.seat, true)
    return { name: b.name, place }
  })
  if (left === 1 && alive(tables[0], HERO)) heroPlace = 1
  const [heroOut, ...others] = tables
  return {
    hero: heroOut,
    heroPlace,
    field: {
      ...f,
      others,
      out: [...fallen, ...f.out],
      settled: hero.hand!.number,
      rank: heroPlace ?? rankOf(heroOut, others),
      outElsewhere: busted.filter((b) => b.k !== 0).length,
      news: null,
    },
  }
}

/** Saca las sillas vacías (entre manos); el botón sigue donde estaba. */
function compact(t: TableState): TableState {
  const out = structuredClone(t)
  for (let i = out.seats.length - 1; i >= 0; i--) {
    if (alive(out, i)) continue
    out.seats.splice(i, 1)
    if (i <= out.button) out.button--
  }
  return out
}

/** Pasa a uno de una mesa a una silla al azar de otra (nunca corre la tuya). */
function move(from: TableState, seat: number, to: TableState, rng: Rng) {
  const [player] = from.seats.splice(seat, 1)
  if (seat <= from.button) from.button--
  const at = 1 + Math.floor(rng() * to.seats.length)
  to.seats.splice(at, 0, player)
  if (at <= to.button) to.button++
  return player.name
}

/**
 * Prepara la mano siguiente: si entran en menos mesas se desarma una de las
 * otras, se emparejan (nunca más de uno de diferencia), se ponen las ciegas del
 * nivel y se reparte en las otras. La tuya queda lista para repartir: a vos no
 * te cambian de mesa (en un torneo de verdad, sí puede pasar).
 */
export function nextRound(heroTable: TableState, f: FieldState, level: BlindLevel, rng: Rng = Math.random): { hero: TableState; field: FieldState } {
  const tables = [heroTable, ...f.others].map(compact)
  const hero = tables[0]
  const before = f.others.length
  const names = new Set(hero.seats.map((s) => s.name))
  const need = Math.ceil(tables.reduce((n, t) => n + t.seats.length, 0) / f.cap)
  const byCount = (ts: TableState[]) => [...ts].sort((a, b) => a.seats.length - b.seats.length)
  while (tables.length > need) {
    const broken = byCount(tables.slice(1))[0]
    tables.splice(tables.indexOf(broken), 1)
    while (broken.seats.length > 0) move(broken, 0, byCount(tables)[0], rng)
  }
  for (;;) {
    const sorted = byCount(tables)
    const [min, max] = [sorted[0], sorted[sorted.length - 1]]
    if (max.seats.length - min.seats.length < 2) break
    const seat = max === hero ? 1 + Math.floor(rng() * (max.seats.length - 1)) : Math.floor(rng() * max.seats.length)
    move(max, seat, min, rng)
  }
  const joined = hero.seats.filter((s) => !names.has(s.name)).map((s) => s.name)
  const others = tables.slice(1).map((t) => dealTo(withLevel(t, level), f.cap, rng))
  const news =
    before > 0 && others.length === 0
      ? `¡Mesa final! Quedan ${hero.seats.length}.`
      : joined.length > 0
        ? `${joined.length === 1 ? "Se sumó" : "Se sumaron"} a tu mesa: ${joined.join(", ")}.`
        : null
  return { hero: withLevel(hero, level), field: { ...f, others, outElsewhere: 0, news } }
}

/**
 * El juego de la mano siguiente cuando se rota: cambia cada `cap` manos. (La
 * regla de la mesa común cuenta las sillas, y acá cambian todo el tiempo.)
 */
export function fieldVariant(t: TableState, cap: number): Variant {
  const vs = t.config.variants
  return vs[Math.floor(t.handsPlayed / cap) % vs.length]
}

/** Reparte la mano siguiente en una mesa del torneo. */
export const dealTo = (t: TableState, cap: number, rng: Rng = Math.random): TableState => startHand(t, rng, undefined, [], fieldVariant(t, cap))

/** Los que siguen, por fichas (para el resumen). Una mano sin terminar cuenta lo que ya pusieron. */
export function standings(hero: TableState, f: FieldState): { name: string; chips: number; hero: boolean }[] {
  return [hero, ...f.others]
    .flatMap((t, k) => t.seats.map((s, i) => ({ name: s.name, chips: s.away ? 0 : chipsOf(t, i), hero: k === 0 && i === HERO })))
    .filter((x) => x.chips > 0)
    .sort((a, b) => b.chips - a.chips)
}
