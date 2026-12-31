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

/** Puntos de la integral de `icmOne`: de sobra (el test la compara con la cuenta exacta). */
const NODES = 160

/**
 * Lo mismo que `icm`, para uno solo y con cualquier cantidad de jugadores
 * (varias mesas). Sortear por fichas es igual a que cada uno llegue en un
 * tiempo al azar, más rápido cuantas más fichas tiene: para cada momento en que
 * podés llegar vos se cuenta con qué chance ya llegaron 0, 1, 2… de los demás.
 * Si no te quedan fichas, cobrás el puesto que sigue a los que siguen en juego.
 */
export function icmOne(stacks: readonly number[], prizes: readonly number[], me: number): number {
  const mine = stacks[me]
  const others = stacks.filter((s, i) => i !== me && s > 0)
  if (mine <= 0) return prizes[others.length] ?? 0
  const paid = Math.min(prizes.length, others.length + 1)
  let value = 0
  let weight = 0
  for (let k = -NODES / 2; k <= NODES / 2; k++) {
    // Tanh-sinh: junta los puntos en las dos puntas, donde la cuenta cambia rápido.
    const x = (k * 7) / NODES
    const a = (Math.PI / 2) * Math.sinh(x)
    const w = Math.cosh(x) / Math.cosh(a) ** 2
    /** Chance de que todavía no hayas llegado vos. */
    const wait = 1 / (1 + Math.exp(2 * a))
    if (w < 1e-14) continue
    const ahead = new Float64Array(paid)
    ahead[0] = 1
    for (const s of others) {
      const p = 1 - wait ** (s / mine)
      for (let i = paid - 1; i > 0; i--) ahead[i] += (ahead[i - 1] - ahead[i]) * p
      ahead[0] *= 1 - p
    }
    let v = 0
    for (let i = 0; i < paid; i++) v += ahead[i] * prizes[i]
    value += w * v
    weight += w
  }
  return value / weight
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
