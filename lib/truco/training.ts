// Nivel y meta diaria de Practicar en La Cajita Truco. Son aparte de los del
// Entrenar de poker (lib/poker/training.ts): Truco y Poker son apps separadas.

/** Respuestas por día para cumplir la meta. */
export const TRUCO_DAILY_GOAL = 10

/** Aciertos acumulados para llegar a cada nivel (nivel 1 = 0). Después, +200 por nivel. */
const LEVEL_AT = [0, 15, 40, 80, 130, 200, 290, 400, 530, 700]

/** Los títulos suben por la jerarquía del truco: del 4 al ancho de espada. */
const LEVEL_TITLES: [number, string][] = [
  [1, "Cuatro de copa"],
  [3, "Siete falso"],
  [5, "Un tres"],
  [7, "Siete de espada"],
  [9, "Ancho de espada"],
]

const levelStart = (level: number) =>
  level <= LEVEL_AT.length ? LEVEL_AT[level - 1] : LEVEL_AT[LEVEL_AT.length - 1] + (level - LEVEL_AT.length) * 200

export interface TrucoLevelInfo {
  level: number
  title: string
  /** Aciertos dentro del nivel actual y cuántos hacen falta para pasar al siguiente. */
  into: number
  span: number
}

export function trucoLevelFor(right: number): TrucoLevelInfo {
  let level = 1
  while (levelStart(level + 1) <= right) level++
  const start = levelStart(level)
  const title = LEVEL_TITLES.filter(([from]) => from <= level).at(-1)![1]
  return { level, title, into: right - start, span: levelStart(level + 1) - start }
}

/** Preguntas de "Practicar ahora" (una tanda, como en Entrenar de poker). */
export const TRUCO_QUICK_LENGTH = 10

/**
 * El orden de los ejercicios en "Practicar ahora": al azar, sin repetir el
 * mismo dos veces seguidas.
 */
export function trucoQuickOrder<T>(ids: readonly T[], rng: () => number = Math.random, n = TRUCO_QUICK_LENGTH): T[] {
  const out: T[] = []
  for (let i = 0; i < n; i++) {
    const pool = ids.length > 1 ? ids.filter((id) => id !== out[i - 1]) : ids
    out.push(pool[Math.floor(rng() * pool.length)])
  }
  return out
}
