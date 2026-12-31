// Banca de torneos: "La sequía" (Entrenar → Torneo). Simula muchos torneos
// seguidos para ver cuánto baja la banca solo por suerte. Todo se cuenta en
// entradas (1 = lo que sale anotarse, comisión incluida). Puro y con semilla.
//
// De afuera: los premios (PokerStrategy, "Multi-table SnGs": tablas de
// PokerStars, copiadas tal cual). La comisión de 10% ($10 + $1) y el 20% de
// ganancia de quien juega bien son los del video de Fabiano Ferreira ("Cómo no
// quebrar en el póker").
// Nuestro: que jugar mejor sube por igual la chance de cada puesto que cobra.
// tests/bankroll.test.ts lo compara con la simulación que publica PokerStrategy.

import type { Rng } from "./cards"

/** % del pozo para cada puesto que cobra, según cuántos juegan. */
export const PAYOUTS = {
  18: [40, 30, 20, 10],
  45: [31, 21, 17, 12, 9, 6, 4],
  // Así la publica la fuente (suma 100,05): se reparte en proporción.
  90: [27.6, 18.5, 14, 9.5, 7, 5.25, 4.25, 3.6, 3, 2.45, 2.45, 2.45],
  180: [30, 20, 11.9, 8, 6.5, 5, 3.5, 2.6, 1.7, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2],
} as const satisfies Record<number, readonly number[]>
export type FieldSize = keyof typeof PAYOUTS
export const FIELD_SIZES = [18, 45, 90, 180] as const satisfies readonly FieldSize[]

/** De cada entrada de $11, $10 van al pozo. */
export const TO_POOL = 10 / 11

/** Ganancia por entrada a la larga. Parejo con el resto se pierde la comisión. */
export const SKILLS = {
  parejo: { label: "Como el resto", roi: TO_POOL - 1 },
  mejor: { label: "Mejor", roi: 0.1 },
  mucho: { label: "Mucho mejor", roi: 0.2 },
} as const
export type Skill = keyof typeof SKILLS

/** Reglas publicadas de cuántas entradas tener para torneos. */
export const BANK_RULES = [
  { source: "PokerStrategy", entries: "100", note: "nunca más del 1% de la banca en un torneo" },
  { source: "PokerStrategy, para el que empieza", entries: "150", note: "y más cuanto más caro jugás" },
  { source: "Upswing Poker, torneos online", entries: "150 a 300", note: "más jugadores, más entradas" },
] as const
export const RULE_ENTRIES = 100
/** Cuántas entradas tener según cuántos juegan (Fabiano Ferreira, para quien ya gana). */
export const BANK_BY_FIELD = [
  { players: "9", entries: "30" },
  { players: "100", entries: "100" },
  { players: "500", entries: "150" },
  { players: "2.000", entries: "más de 200" },
] as const

/** Una tanda de torneos: cuánto queda neto de cada uno, en entradas (−1 = no cobró). */
export function playTournaments(players: FieldSize, roi: number, count: number, rng: Rng): Float64Array {
  const table = PAYOUTS[players]
  const sum = table.reduce((a, b) => a + b, 0)
  const nets = table.map((p) => (p / sum) * players * TO_POOL - 1)
  /** Cuántas veces más cobra que uno parejo con el resto. */
  const edge = (1 + roi) / TO_POOL
  const out = new Float64Array(count)
  for (let i = 0; i < count; i++) out[i] = nets[Math.floor((rng() * players) / edge)] ?? -1
  return out
}

export interface RunSummary {
  /** Con cuántas entradas había que arrancar para no quedarse nunca sin la próxima. */
  need: number
  /** La peor bajada, desde el punto más alto. */
  drop: number
  /** Más torneos seguidos sin cobrar. */
  dry: number
  /** Más torneos seguidos sin superar su mejor momento (lo que el video llama la sequía). */
  flat: number
  /** Ganado o perdido al final. */
  net: number
}

/** Resumen de una tanda entera (como si la banca siempre alcanzara). */
export function summarize(nets: ArrayLike<number>): RunSummary {
  let total = 0
  let peak = 0
  let low = 0
  let drop = 0
  let dry = 0
  let streak = 0
  let flat = 0
  let peakAt = 0
  for (let i = 0; i < nets.length; i++) {
    if (total < low) low = total // lo que había antes de anotarse
    total += nets[i]
    if (total > peak) {
      peak = total
      peakAt = i + 1
    }
    if (i + 1 - peakAt > flat) flat = i + 1 - peakAt
    if (peak - total > drop) drop = peak - total
    streak = nets[i] < 0 ? streak + 1 : 0
    if (streak > dry) dry = streak
  }
  return { need: 1 - low, drop, dry, flat, net: total }
}

/** Las decimales de los premios no dejan afuera a quien llega justo. */
const EPS = 1e-9

export interface BankPath {
  /** La banca antes de empezar y después de cada torneo jugado. */
  bank: number[]
  /** En qué torneo te quedaste sin para la próxima entrada (null: llegaste al final). */
  bustAt: number | null
  drop: number
  dry: number
  flat: number
}

/** El recorrido de una banca: se corta cuando no alcanza para otra entrada. */
export function bankPath(start: number, nets: ArrayLike<number>): BankPath {
  const bank = [start]
  let i = 0
  while (i < nets.length && bank[i] >= 1 - EPS) {
    bank.push(bank[i] + nets[i])
    i++
  }
  const played = Array.from(nets).slice(0, i)
  const { drop, dry, flat } = summarize(played)
  return { bank, bustAt: i < nets.length ? i : null, drop, dry, flat }
}

export interface BankStudy {
  runs: number
  /** Cada lista va de menor a mayor. */
  need: number[]
  drop: number[]
  dry: number[]
  flat: number[]
  net: number[]
}

/** Repite la misma tanda muchas veces. */
export function studyBank(players: FieldSize, roi: number, count: number, runs: number, rng: Rng): BankStudy {
  const all = Array.from({ length: runs }, () => summarize(playTournaments(players, roi, count, rng)))
  const sorted = (k: keyof RunSummary) => all.map((r) => r[k]).sort((a, b) => a - b)
  return { runs, need: sorted("need"), drop: sorted("drop"), dry: sorted("dry"), flat: sorted("flat"), net: sorted("net") }
}

/** En qué parte de las tandas esa banca se funde (0 a 1). */
export const bustShare = (s: BankStudy, bank: number) => s.need.filter((n) => bank < n - EPS).length / s.runs

/** El valor que deja `share` de las tandas por debajo (0,5: la del medio). */
export const quantile = (sorted: number[], share: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))]
