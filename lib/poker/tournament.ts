// Modo torneo de la Mesa de práctica: ciegas y ante que suben por nivel,
// fichas de arranque por asiento y eliminación (sin recompra), para practicar
// una mesa final. Puro: todo se calcula a partir del estado guardado.
//
// La estructura es la de un torneo real (ver STRUCTURES). Las velocidades no
// se inventan: los montos son los publicados y lo único que elegís es cada
// cuánto se pasa de nivel (cada X manos o cada X minutos).

import { prizeTableFor, type PrizeTable } from "./payouts"
import { setAway, type TableState } from "./table"

export interface BlindLevel {
  small: number
  big: number
  ante: number
}

export interface TournamentStructure {
  id: string
  name: string
  /** De dónde salió, tal cual se muestra en la app. */
  source: string
  /** A qué se juega en el original (acá se juega sin límite, al juego que elijas). */
  originalGame: string
  /** Fichas iniciales del torneo original. */
  startStack: number
  /** Cuánto dura cada nivel en el original. */
  minutesPerLevel: number
  levels: BlindLevel[]
}

const lv = (small: number, big: number, ante: number): BlindLevel => ({ small, big, ante })

/**
 * GGPoker, "PLO Bounty Hyper $10.80": copiado del lobby (pestaña Estructura)
 * por Lomba el 18/12/2026. 10.000 fichas (100 BB), niveles de 3 minutos.
 * Allá es pot-limit Omaha; acá se juega no-limit, como en la casa.
 */
export const GG_PLO_HYPER: TournamentStructure = {
  id: "gg-plo-hyper",
  name: "GGPoker Hyper",
  source: "GGPoker · PLO Bounty Hyper $10.80 (estructura del lobby, 18/12/2026)",
  originalGame: "Omaha pot-limit",
  startStack: 10_000,
  minutesPerLevel: 3,
  levels: [
    lv(50, 100, 12),
    lv(60, 120, 15),
    lv(70, 140, 18),
    lv(80, 160, 20),
    lv(90, 180, 22),
    lv(100, 200, 25),
    lv(125, 250, 30),
    lv(150, 300, 35),
    lv(175, 350, 45),
    lv(200, 400, 55),
    lv(250, 500, 60),
    lv(300, 600, 75),
    lv(350, 700, 85),
    lv(400, 800, 100),
    lv(500, 1_000, 125),
    lv(600, 1_200, 150),
    lv(800, 1_600, 200),
    lv(1_000, 2_000, 250),
    lv(1_250, 2_500, 300),
    lv(1_500, 3_000, 350),
    lv(1_750, 3_500, 450),
    lv(2_000, 4_000, 500),
    lv(2_500, 5_000, 600),
    lv(3_000, 6_000, 750),
    lv(3_500, 7_000, 850),
    lv(4_000, 8_000, 1_000),
    lv(5_000, 10_000, 1_250),
    lv(6_000, 12_000, 1_500),
  ],
}

/**
 * GGPoker, "PLO-5 Speed Racer Bounty $5.40": copiado del lobby por Lomba el
 * 18/12/2026. 10.000 fichas (10 BB); el nivel 1 dura 20 minutos y los demás 2.
 * Solo se vieron los primeros 7 niveles: después del 7 se queda en el 7.
 * Allá es Omaha de 5 cartas pot-limit.
 */
export const GG_SPEED_RACER: TournamentStructure = {
  id: "gg-speed-racer",
  name: "GGPoker Speed Racer",
  source: "GGPoker · PLO-5 Speed Racer Bounty $5.40 (estructura del lobby, 18/12/2026; solo los niveles 1 a 7)",
  originalGame: "Omaha de 5 cartas pot-limit",
  startStack: 10_000,
  minutesPerLevel: 2,
  levels: [
    lv(500, 1_000, 150),
    lv(750, 1_500, 225),
    lv(1_000, 2_000, 300),
    lv(1_250, 2_500, 400),
    lv(1_500, 3_000, 450),
    lv(2_000, 4_000, 600),
    lv(2_500, 5_000, 750),
  ],
}

export const STRUCTURES: TournamentStructure[] = [GG_PLO_HYPER, GG_SPEED_RACER]
export const structureById = (id: string) => STRUCTURES.find((s) => s.id === id) ?? GG_PLO_HYPER

/** Cómo se pasa de nivel: cada `every` manos o cada `every` minutos. */
export type LevelBy = "hands" | "minutes"

export interface TournamentState {
  structureId: string
  /** Nivel con el que arranca (índice en `levels`: 0 = nivel 1). */
  startLevel: number
  levelBy: LevelBy
  every: number
  /** Cuándo arrancó (ms), para el modo por minutos. */
  startedAt: number
  /** Manos jugadas al arrancar (0): el modo por manos cuenta desde acá. */
  startHands: number
  /** Puesto final de cada asiento eliminado (1 = ganó). */
  places: Record<number, number>
  /** De qué torneo son los premios (payouts.ts). Sin el campo: uno armado antes de que hubiera premios. */
  prizes?: PrizeTable
}

export function newTournament(
  structureId: string,
  startLevel: number,
  levelBy: LevelBy,
  every: number,
  now: number,
  /** Cuántos quedan al arrancar: decide la tabla de premios. */
  left?: number,
): TournamentState {
  const st = structureById(structureId)
  if (every < 1) throw new Error("Cada cuánto sube tiene que ser al menos 1")
  return {
    structureId: st.id,
    startLevel: Math.max(0, Math.min(startLevel, st.levels.length - 1)),
    levelBy,
    every,
    startedAt: now,
    startHands: 0,
    places: {},
    ...(left && { prizes: prizeTableFor(left) }),
  }
}

/** Nivel (índice) que corresponde a la mano siguiente: después del último, se queda en el último. */
export function levelIndex(tour: TournamentState, handsPlayed: number, now: number): number {
  const st = structureById(tour.structureId)
  const passed =
    tour.levelBy === "hands"
      ? Math.floor((handsPlayed - tour.startHands) / tour.every)
      : Math.floor((now - tour.startedAt) / (tour.every * 60_000))
  return Math.min(st.levels.length - 1, tour.startLevel + Math.max(0, passed))
}

/** Cuánto falta para el nivel siguiente: manos o milisegundos (null: ya es el último). */
export function untilNextLevel(tour: TournamentState, handsPlayed: number, now: number): number | null {
  const st = structureById(tour.structureId)
  if (levelIndex(tour, handsPlayed, now) >= st.levels.length - 1) return null
  if (tour.levelBy === "hands") {
    const done = handsPlayed - tour.startHands
    return tour.every - (done % tour.every)
  }
  const ms = tour.every * 60_000
  return ms - ((now - tour.startedAt) % ms)
}

/** La mesa con las ciegas y el ante del nivel (se aplica entre manos). */
export function withLevel(t: TableState, level: BlindLevel): TableState {
  return {
    ...t,
    config: { ...t.config, blinds: { small: level.small, big: level.big }, ante: level.ante, betStep: level.small },
  }
}

/** Sigue en el torneo: tiene fichas (los eliminados quedan sentados como `away`, sin fichas). */
export const alive = (t: TableState, seat: number) => !t.seats[seat].away && t.seats[seat].stack > 0

/**
 * Al terminar una mano: los que se quedaron sin fichas quedan afuera con su
 * puesto. Si caen varios en la misma mano, queda mejor el que arrancó la mano
 * con más fichas (como en los torneos). Si queda uno solo, es el 1º.
 */
export function eliminate(t: TableState, tour: TournamentState): { table: TableState; tour: TournamentState } {
  const h = t.hand
  if (!h?.result) return { table: t, tour }
  const busted = t.seats.map((s, i) => i).filter((i) => !t.seats[i].away && t.seats[i].stack === 0 && !(i in tour.places))
  if (busted.length === 0) return { table: t, tour }
  const startStack = (seat: number) => h.players.find((p) => p.seat === seat)?.committed ?? 0
  busted.sort((a, b) => startStack(b) - startStack(a))
  const left = t.seats.filter((_, i) => alive(t, i)).length
  const places = { ...tour.places }
  busted.forEach((seat, k) => (places[seat] = left + 1 + k))
  if (left === 1) places[t.seats.findIndex((_, i) => alive(t, i))] = 1
  let table = t
  for (const seat of busted) table = setAway(table, seat, true)
  return { table, tour: { ...tour, places } }
}

/** Terminó para vos: te eliminaron o ganaste. */
export const tournamentOver = (tour: TournamentState, hero: number) => hero in tour.places

/**
 * Vos contra Nano en un torneo: gana el que termina en mejor puesto. undefined: no hay nada que
 * decir (no estaba Nano, o dejaste el torneo con los dos adentro).
 */
export function nanoTournamentResult(hero: number | null, nano: number | null, seated: boolean): boolean | undefined {
  if (!seated && nano === null) return undefined
  if (hero !== null) return hero === 1 || (nano !== null && hero < nano)
  return nano !== null ? true : undefined
}

// ── Fichas de arranque ──────────────────────────────────────────────────────

export type StackScenario = "parejos" | "lider" | "corto" | "vosLider"

/**
 * Fichas de cada asiento (0 = vos) alrededor de un promedio, redondeadas a
 * `step`. Son puntos de partida para editar, no datos de un torneo real.
 */
export function scenarioStacks(kind: StackScenario, players: number, average: number, step = 1): number[] {
  const avg = Math.max(step, average)
  const out = Array.from({ length: players }, () => avg)
  const round = (x: number) => Math.max(step, Math.round(x / step) * step)
  if (kind === "lider" && players > 1) {
    out[1] = round(avg * 3)
    // El resto se reparte lo que queda para que el promedio siga igual.
    const rest = round((avg * players - out[1]) / (players - 1))
    for (let i = 0; i < players; i++) if (i !== 1) out[i] = rest
  } else if (kind === "corto") {
    out[0] = round(avg * 0.4)
    const rest = round((avg * players - out[0]) / (players - 1))
    for (let i = 1; i < players; i++) out[i] = rest
  } else if (kind === "vosLider") {
    out[0] = round(avg * 2.5)
    const rest = round((avg * players - out[0]) / (players - 1))
    for (let i = 1; i < players; i++) out[i] = rest
  }
  return out.map(round)
}

/** Fichas en ciegas grandes, con un decimal si hace falta ("18 BB", "2.5 BB"). */
export function inBB(chips: number, big: number): string {
  const bb = chips / big
  const shown = bb >= 10 || Number.isInteger(bb) ? Math.round(bb).toString() : bb.toFixed(1)
  return `${shown} BB`
}
