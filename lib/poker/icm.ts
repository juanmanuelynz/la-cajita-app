// ICM (Independent Chip Model, versión Malmuth-Harville): cuánto valen las
// fichas de cada uno en premios. Cada ficha es un número de una rifa: se sortea
// el primero, se sacan sus fichas, se sortea el segundo, y así.
//
// Fuentes: PokerStrategy, "Chip Value (2)" (el modelo y el ejemplo de cinco
// jugadores) y GTO Wizard, "ICM Basics" (la cuenta de pagar un all-in). Los
// tests verifican los dos, y la tabla de ventaja extra de "Bubble Strategy (3)".

export const ICM_SOURCE = {
  model: "https://www.pokerstrategy.com/strategy/sit-and-go/chip-value-independent-icm-model/",
  call: "https://blog.gtowizard.com/icm-basics/",
  bubble: "https://www.pokerstrategy.com/strategy/sit-and-go/bubble-strategy-multitable-sngs-1/",
}

/**
 * Parte de los premios que le toca a cada uno, en la misma unidad que
 * `prizes`. Exacto: recorre los grupos de jugadores ya ubicados (hasta unos 10
 * jugadores). El que no tiene fichas ya quedó afuera, detrás de todos.
 */
export function icm(stacks: readonly number[], prizes: readonly number[]): number[] {
  const n = stacks.length
  const total = stacks.reduce((a, b) => a + b, 0)
  const out = new Array<number>(n).fill(0)
  /** Chance de que los primeros puestos sean justo de este grupo (en cualquier orden). */
  const reach = new Float64Array(1 << n)
  reach[0] = 1
  for (let mask = 0; mask < 1 << n; mask++) {
    if (!reach[mask]) continue
    let place = 0
    let left = total
    for (let i = 0; i < n; i++)
      if (mask & (1 << i)) {
        place++
        left -= stacks[i]
      }
    if (place >= prizes.length || left <= 0) continue
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i) || stacks[i] <= 0) continue
      const p = (reach[mask] * stacks[i]) / left
      out[i] += p * prizes[place]
      reach[mask | (1 << i)] += p
    }
  }
  return out
}

/** Qué chance de ganar hace falta para que pagar dé lo mismo que irse. */
export const neededEquity = (fold: number, win: number, lose: number) => (fold - lose) / (win - lose)

/**
 * Cuánta chance de más hace falta, sobre 50%, para jugarse todo contra otro
 * (sin nada en el pozo): lo que las fuentes llaman "risk premium".
 */
export function riskPremium(stacks: readonly number[], prizes: readonly number[], me: number, rival: number): number {
  const bet = Math.min(stacks[me], stacks[rival])
  const after = (d: number) => icm(stacks.map((s, i) => (i === me ? s + d : i === rival ? s - d : s)), prizes)[me]
  return neededEquity(icm(stacks, prizes)[me], after(bet), after(-bet)) - 0.5
}
