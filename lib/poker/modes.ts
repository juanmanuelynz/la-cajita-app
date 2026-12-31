// Las dos formas de entrenar (30/12/2026): La Cajita (con luz, como juega el
// grupo) o Torneo (con ciegas que suben). Se elige arriba de todo en Entrenar
// y de ahí salen los juegos, los ejercicios, la mesa y las lecciones. Antes
// había que elegir juego, mazo y luz o ciegas en cada lugar, y confundía.

import type { DeckType, Rng } from "./cards"
import type { DrillId } from "./drill-ids"
import { decksOf, GAMES, isOffered, type GameId, type Variant } from "./variants"

export type PokerMode = "cajita" | "torneo"

export const MODES: Record<PokerMode, { label: string; hint: string; games: readonly GameId[]; drills: readonly DrillId[] }> = {
  cajita: {
    label: "La Cajita",
    hint: "con luz",
    games: ["holdem", "omaha", "manhattan"],
    drills: ["luz", "usable", "whoWins", "compare", "outs", "potOdds"],
  },
  // Sin Manhattan: es de la casa, no de los torneos. Short entra a pedido del grupo.
  torneo: {
    label: "Torneo",
    hint: "con ciegas",
    games: ["holdem", "omaha"],
    drills: ["preflop", "callShove", "bubble", "whoWins", "outs", "potOdds"],
  },
}
export const POKER_MODES = Object.keys(MODES) as PokerMode[]

/** El único juego con tablas publicadas para Posiciones. */
export const HOLDEM_LONG: Variant = { game: "holdem", deck: "long" }

/** Con qué juegos y mazos: "mix" es todos los del modo. */
export interface VariantFilter {
  game: GameId | "mix"
  deck: DeckType | "mix"
}
export const MIXED: VariantFilter = { game: "mix", deck: "mix" }

/**
 * Los juegos de un modo que pasan el filtro. Alternan mazo de uno al otro
 * (Hold'em Long, Omaha Short…): en la mesa rotan en este orden.
 */
export function modeVariants(mode: PokerMode, filter: VariantFilter = MIXED): Variant[] {
  const games = MODES[mode].games
  const decks: DeckType[] = ["long", "short"]
  const all = decks.flatMap((_, turn) => games.map((game, i): Variant => ({ game, deck: decks[(i + turn) % 2] })))
  return all.filter((v) => isOffered(v) && matches(v, filter))
}

export const matches = (v: Variant, f: VariantFilter) => (f.game === "mix" || f.game === v.game) && (f.deck === "mix" || f.deck === v.deck)

/** Si el juego elegido no se ofrece con ese mazo (Manhattan Short), deja el mazo libre. */
export const fixFilter = (f: VariantFilter): VariantFilter =>
  f.game !== "mix" && f.deck !== "mix" && !decksOf(f.game).includes(f.deck) ? { ...f, deck: "mix" } : f

/** Un filtro guardado, si sirve para este modo (Manhattan no va en Torneo). */
export function validFilter(mode: PokerMode, raw: unknown): VariantFilter {
  const f = (raw ?? {}) as Partial<VariantFilter>
  return fixFilter({
    game: MODES[mode].games.includes(f.game as GameId) ? f.game! : "mix",
    deck: f.deck === "long" || f.deck === "short" ? f.deck : "mix",
  })
}

/** El juego de la próxima pregunta (siempre un objeto nuevo: así se arma otra aunque toque el mismo). */
export function pickVariant(mode: PokerMode, filter: VariantFilter = MIXED, rng: Rng = Math.random): Variant {
  const vs = modeVariants(mode, filter)
  return { ...vs[Math.floor(rng() * vs.length)] }
}

/** "Mezclado", "Omaha", "Short", "Omaha · Short". */
export function filterLabel(f: VariantFilter): string {
  const parts = [f.game !== "mix" && GAMES[f.game].name, f.deck !== "mix" && (f.deck === "short" ? "Short" : "Long")].filter(Boolean)
  return parts.length ? parts.join(" · ") : "Mezclado"
}
