// La meta del día de Entrenar (aparte de training.ts, que trae todo el motor: esto
// lo usa también lib/offline.ts).

/** Puntos por día que completan la meta (el anillo de "Hoy"): 1 por respuesta y 1 por mano de la Mesa de práctica. */
export const DAILY_GOAL = 20
/** Tope de puntos por día de la Mesa de práctica: la otra mitad de la meta sale de los ejercicios. */
export const TABLE_GOAL_MAX = 10

/**
 * ¿La mano suma a la meta y a la racha de días? Solo si jugaste (pusiste
 * fichas) o decidiste ante una apuesta: "No entro" o pasar siempre, no.
 * La misma cuenta está en SQL en `getTrainingProgress`.
 */
export const handCounts = (h: { played: boolean | null; judgedCalls: number; judgedFolds: number }) =>
  h.played === true || h.judgedCalls + h.judgedFolds > 0

/** Puntos de hoy para la meta. No tocan el nivel, que se mide con aciertos. */
export const goalPoints = (p: { today: { total: number }; handsToday?: number }) =>
  p.today.total + Math.min(TABLE_GOAL_MAX, p.handsToday ?? 0)
