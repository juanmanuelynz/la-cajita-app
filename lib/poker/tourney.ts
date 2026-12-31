// Antes del flop en un torneo (Hold'em Long, con ciegas y ante): con qué manos
// subir o ir all-in según tu lugar y cuántas ciegas te quedan.
//
// Fuente: PokerStrategy.com, "Preflop Strategy (1): Open Raising Charts" y
// "(2): Open Pushing Charts" (actualizadas el 11/03/2026). Las tablas son
// imágenes: tourney-data.ts sale de leer el color de cada casilla. La fuente
// supone que todos los de antes hicieron fold, rivales promedio o desconocidos
// y que los premios todavía no pesan (lejos de la burbuja).

import { handClass, gridClasses, comboCount, type HandClass } from "./preflop"
import { holdemCards } from "./drills"
import type { Card, Rng } from "./cards"
import type { PositionName } from "./positions"
import { PUSH_CHARTS, RAISE_CHARTS, type TourneyGroup } from "./tourney-data"

export type { TourneyGroup } from "./tourney-data"

export const TOURNEY_SOURCE = {
  raise: "https://www.pokerstrategy.com/strategy/sit-and-go/preflop-strategy-open-raising-charts/",
  push: "https://www.pokerstrategy.com/strategy/sit-and-go/preflop-strategy-open-pushing-charts/",
}

/** `push`: all-in o fold (menos de 14 ciegas); `raise`: subir o fold (más de 14). */
export type TourneyMode = "push" | "raise"

/** Con ante: cada grupo de la tabla de all-in se suma con MENOS de estas ciegas. */
export const PUSH_BELOW = [14, 12, 10, 8, 6, 5] as const
/** Con ante: cada grupo de la tabla de subir se suma con MÁS de estas ciegas (el primero, siempre). */
export const RAISE_ABOVE = [0, 20, 25] as const

export type TourneyPos = Exclude<PositionName, "BB">

/**
 * La fuente tiene una tabla para los primeros lugares, otra para los del
 * medio y una por cada uno de los demás, en mesa de 9; con menos gente dice de
 * sacar los primeros. En mesa de 6 el primero en hablar ya es "del medio".
 */
export const TOURNEY_SEATS: Record<6 | 8, { pos: TourneyPos; group: TourneyGroup }[]> = {
  8: [
    { pos: "UTG", group: "EP" },
    { pos: "UTG+1", group: "EP" },
    { pos: "LJ", group: "MP" },
    { pos: "HJ", group: "MP" },
    { pos: "CO", group: "CO" },
    { pos: "BTN", group: "BU" },
    { pos: "SB", group: "SB" },
  ],
  6: [
    { pos: "UTG", group: "MP" },
    { pos: "HJ", group: "MP" },
    { pos: "CO", group: "CO" },
    { pos: "BTN", group: "BU" },
    { pos: "SB", group: "SB" },
  ],
}

/**
 * El grupo de la tabla para un lugar en una mesa de `players`. La fuente dice
 * de sacar los primeros lugares cuando hay menos gente. Mano a mano el botón
 * es la ciega chica. La grande no abre: null.
 */
export function tourneyGroup(pos: PositionName, players: number): TourneyGroup | null {
  if (pos === "BB") return null
  if (pos === "SB" || players === 2) return "SB"
  if (pos === "BTN") return "BU"
  if (pos === "CO") return "CO"
  return players >= 7 && (pos === "UTG" || pos === "UTG+1") ? "EP" : "MP"
}

/** Con menos de estas ciegas (las tuyas o las del rival que más tiene, la menor) es all-in o fold. */
export const PUSH_UNDER = 14

const GRID = gridClasses("long")
const toMap = (rows: readonly string[]) =>
  new Map(GRID.flatMap((r, i) => r.map((cls, j) => [cls, rows[i][j] === "." ? null : Number(rows[i][j])] as const)))
const MAPS = {
  push: Object.fromEntries(Object.entries(PUSH_CHARTS).map(([g, r]) => [g, toMap(r)])),
  raise: Object.fromEntries(Object.entries(RAISE_CHARTS).map(([g, r]) => [g, toMap(r)])),
} as Record<TourneyMode, Record<TourneyGroup, Map<HandClass, number | null>>>

/** El límite en ciegas de esa mano (menos de X para all-in, más de X para subir); null si no se juega nunca. */
export function tourneyLimit(mode: TourneyMode, group: TourneyGroup, cls: HandClass): number | null {
  const k = MAPS[mode][group].get(cls)
  if (!k) return null
  return mode === "push" ? PUSH_BELOW[k - 1] : RAISE_ABOVE[k - 1]
}

/** ¿Se juega (all-in o subir) esta mano con estas ciegas? */
export function tourneyPlays(mode: TourneyMode, group: TourneyGroup, cls: HandClass, stack: number): boolean {
  const limit = tourneyLimit(mode, group, cls)
  if (limit === null) return false
  return mode === "push" ? stack < limit : stack > limit
}

/** Qué parte de todas las manos se juega. */
export function tourneyPercent(mode: TourneyMode, group: TourneyGroup, stack: number): number {
  return GRID.flat().reduce((a, c) => a + (tourneyPlays(mode, group, c, stack) ? comboCount(c) : 0), 0) / 1326
}

export interface TourneyDrill {
  kind: "tourney"
  mode: TourneyMode
  table: 6 | 8
  pos: TourneyPos
  group: TourneyGroup
  /** Ciegas grandes que te quedan. */
  stack: number
  cards: Card[]
  hand: HandClass
  /** Lo correcto: jugarla (all-in o subir) o fold. */
  play: boolean
}

/** Todos los de antes hicieron fold: ¿all-in (o subís) o fold? */
export function makeTourney(rng: Rng = Math.random, opts: { table?: 6 | 8; mode?: TourneyMode } = {}): TourneyDrill {
  const table = opts.table ?? (rng() < 0.5 ? 6 : 8)
  const mode = opts.mode ?? (rng() < 0.5 ? "push" : "raise")
  const seats = TOURNEY_SEATS[table]
  const { pos, group } = seats[Math.floor(rng() * seats.length)]
  // La tabla de all-in llega hasta "menos de 5"; más abajo la fuente no da nada.
  const stack = mode === "push" ? 4 + Math.floor(rng() * 10) : 15 + Math.floor(rng() * 26)
  const cards = holdemCards("long", rng)
  const hand = handClass(cards[0], cards[1])
  return { kind: "tourney", mode, table, pos, group, stack, cards, hand, play: tourneyPlays(mode, group, hand, stack) }
}
