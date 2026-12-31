// Premios de torneos: % del pozo para cada puesto que cobra, según cuántos se
// anotaron. Copiados tal cual de PokerStrategy, "Multi-table SnGs" (tablas de
// PokerStars). No inventar tamaños que la fuente no tenga.

export const PAYOUT_SOURCE = "https://www.pokerstrategy.com/strategy/mtt/1820/"

export const PRIZES = {
  9: [50, 30, 20],
  18: [40, 30, 20, 10],
  27: [37, 27, 18, 10, 8],
  45: [31, 21, 17, 12, 9, 6, 4],
  // Así la publica la fuente (suma 100,05).
  90: [27.6, 18.5, 14, 9.5, 7, 5.25, 4.25, 3.6, 3, 2.45, 2.45, 2.45],
  180: [30, 20, 11.9, 8, 6.5, 5, 3.5, 2.6, 1.7, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2, 1.2],
} as const satisfies Record<number, readonly number[]>
export type PrizeTable = keyof typeof PRIZES

const TABLES = Object.keys(PRIZES).map(Number).sort((a, b) => a - b) as PrizeTable[]

/**
 * De qué torneo son los premios cuando quedan `left`: el más grande en el que
 * todavía falta que se vaya alguien para cobrar. Con tres o menos ya cobran todos.
 */
export const prizeTableFor = (left: number): PrizeTable => TABLES.filter((n) => PRIZES[n].length < left).at(-1) ?? 9

/** Lo que cobra un puesto, en % (0: no cobra). */
export const prizeOf = (table: PrizeTable, place: number): number => (PRIZES[table] as readonly number[])[place - 1] ?? 0
