// Perfil de cada jugador con las partidas de todos los torneos (sin sueltas).
//
// Solo sabe lo que se anota de cada partida: cajitas, plata, puesto y fecha. No
// hay manos, así que no dice si alguien farolea o paga de más. Los nombres de
// los estilos y los cortes son nuestros, sin fuente.
//
// La plata se mide en cajitas de esa noche (plata ÷ valor de la cajita): así se
// pueden juntar torneos con cajitas de distinto valor.

export interface ProfileRow {
  match_id: string
  date: string
  caji_value: number
  player_id: string
  name: string
  cajitas: number
  money_won: number
  position: number
}

export type Level = "bajo" | "medio" | "alto"

export interface PlayerProfile {
  id: string
  name: string
  matches: number
  /** Partidas en las que terminó con más plata de la que puso. */
  wins: number
  /** Cajitas propias sobre el promedio del resto de la mesa, las mismas noches (1 = igual). */
  risk: number
  /** Cuánto varía su resultado de una noche a otra, en cajitas (desvío estándar). */
  swing: number
  /** Resultado promedio por partida, en cajitas. */
  average: number
  /** Partidas con 2 cajitas o más, y en cuántas de esas terminó ganando. */
  rebuys: number
  comebacks: number
  firsts: number
  lasts: number
  /** Promedio de las últimas 5 menos el de las anteriores, en cajitas. null: pocas partidas o hace mucho que no juega. */
  momentum: number | null
  /** null: todavía no llega a MIN_MATCHES. */
  style: { name: string; risk: Level; swing: Level } | null
}

export interface ProfileReport {
  profiles: PlayerProfile[]
  /**
   * ¿El rasgo es de la persona o casualidad? Se parten las partidas de cada uno
   * en dos mitades intercaladas y se mira si se parecen (correlación entre
   * jugadores, −1 a 1). null con menos de MIN_PLAYERS perfiles.
   */
  stability: { risk: number | null; swing: number | null }
}

/** Con menos partidas no se le pone estilo a nadie. */
export const MIN_MATCHES = 8
/** Perfiles que hacen falta para medir la estabilidad. */
export const MIN_PLAYERS = 5
const RECENT = 5
/** El momento solo se muestra a quien jugó alguna de las últimas partidas del grupo. */
const ACTIVE_WINDOW = 10

const STYLES: Record<Level, Record<Level, string>> = {
  // STYLES[riesgo][variación]
  bajo: { bajo: "La roca", medio: "El cuidadoso", alto: "El francotirador" },
  medio: { bajo: "El reloj", medio: "El equilibrado", alto: "La montaña rusa" },
  alto: { bajo: "El insistente", medio: "El recomprador", alto: "Todo o nada" },
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0)

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}

function deviation(xs: number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1))
}

/** Correlación de Pearson, o null si alguna de las dos no varía. */
export function correlation(xs: number[], ys: number[]): number | null {
  const mx = mean(xs)
  const my = mean(ys)
  let xy = 0
  let xx = 0
  let yy = 0
  xs.forEach((x, i) => {
    xy += (x - mx) * (ys[i] - my)
    xx += (x - mx) ** 2
    yy += (ys[i] - my) ** 2
  })
  return xx > 0 && yy > 0 ? xy / Math.sqrt(xx * yy) : null
}

/** Una noche de un jugador, con lo que puso el resto de esa mesa. */
interface Night {
  matchId: string
  cajitas: number
  others: number
  result: number
  first: boolean
  last: boolean
}

const riskOf = (ns: Night[]) => {
  const others = ns.reduce((s, n) => s + n.others, 0)
  return others > 0 ? ns.reduce((s, n) => s + n.cajitas, 0) / others : 1
}
const swingOf = (ns: Night[]) => deviation(ns.map((n) => n.result))

const levelOf = (value: number, reference: number): Level =>
  value >= reference * 1.15 ? "alto" : value <= reference * 0.85 ? "bajo" : "medio"

/** `rows`: una por jugador y partida, de la más vieja a la más nueva. */
export function buildProfiles(rows: ProfileRow[]): ProfileReport {
  const matches = new Map<string, ProfileRow[]>()
  for (const r of rows) matches.set(r.match_id, [...(matches.get(r.match_id) ?? []), r])

  const players = new Map<string, { name: string; nights: Night[] }>()
  for (const [matchId, table] of matches) {
    if (table.length < 2) continue
    const total = table.reduce((s, r) => s + r.cajitas, 0)
    const last = Math.max(...table.map((r) => r.position))
    for (const r of table) {
      const p = players.get(r.player_id) ?? { name: r.name, nights: [] }
      p.nights.push({
        matchId,
        cajitas: r.cajitas,
        others: (total - r.cajitas) / (table.length - 1),
        result: r.caji_value > 0 ? r.money_won / r.caji_value : 0,
        first: r.position === 1,
        last: r.position === last,
      })
      players.set(r.player_id, p)
    }
  }

  const lastMatches = new Set([...matches.keys()].slice(-ACTIVE_WINDOW))
  const enough = [...players.values()].filter((p) => p.nights.length >= MIN_MATCHES)
  const usualSwing = enough.length ? median(enough.map((p) => swingOf(p.nights))) : 0

  const profiles = [...players].map(([id, { name, nights }]): PlayerProfile => {
    const results = nights.map((n) => n.result)
    const rebuys = nights.filter((n) => n.cajitas >= 2)
    const risk = riskOf(nights)
    const swing = swingOf(nights)
    const enoughMatches = nights.length >= MIN_MATCHES
    const active = lastMatches.has(nights[nights.length - 1].matchId)
    const levels = { risk: levelOf(risk, 1), swing: levelOf(swing, usualSwing) }
    return {
      id,
      name,
      matches: nights.length,
      wins: results.filter((x) => x > 0).length,
      risk,
      swing,
      average: mean(results),
      rebuys: rebuys.length,
      comebacks: rebuys.filter((n) => n.result > 0).length,
      firsts: nights.filter((n) => n.first).length,
      lasts: nights.filter((n) => n.last).length,
      momentum: enoughMatches && active ? mean(results.slice(-RECENT)) - mean(results.slice(0, -RECENT)) : null,
      style: enoughMatches ? { name: STYLES[levels.risk][levels.swing], ...levels } : null,
    }
  })
  profiles.sort((a, b) => b.matches - a.matches || a.name.localeCompare(b.name))

  const halves = enough.map((p) => [p.nights.filter((_, i) => i % 2 === 0), p.nights.filter((_, i) => i % 2 === 1)])
  const stable = (f: (ns: Night[]) => number) =>
    halves.length >= MIN_PLAYERS ? correlation(halves.map((h) => f(h[0])), halves.map((h) => f(h[1]))) : null

  return { profiles, stability: { risk: stable(riskOf), swing: stable(swingOf) } }
}

const RISK_TEXT: Record<Level, string> = {
  bajo: "pone menos cajitas que la mesa",
  medio: "pone más o menos las mismas cajitas que la mesa",
  alto: "pone más cajitas que la mesa",
}
const SWING_TEXT: Record<Level, string> = {
  bajo: "sus noches se parecen entre sí",
  medio: "sus noches varían como las del resto",
  alto: "tiene noches muy buenas y muy malas",
}
export const styleText = (s: NonNullable<PlayerProfile["style"]>) => `${RISK_TEXT[s.risk]} y ${SWING_TEXT[s.swing]}`
/** Lo mismo, hablándole a la persona. */
export const ownStyleText = (s: NonNullable<PlayerProfile["style"]>) =>
  styleText(s).replace(/^pone /, "ponés ").replace("sus noches", "tus noches").replace("y tiene noches", "y tenés noches")

/**
 * Cómo sería un bot con este estilo. Es una suposición: poner muchas cajitas no
 * prueba que pague de más, ni las noches extremas que apueste fuerte.
 */
export function botIdea(s: NonNullable<PlayerProfile["style"]>): string {
  const calls = { bajo: "entra a pocas manos y se va fácil", medio: "paga lo justo", alto: "paga más de lo que conviene" }[s.risk]
  const bets = { bajo: "apuesta chico y casi no farolea", medio: "apuesta normal", alto: "apuesta fuerte y farolea seguido" }[s.swing]
  return `${calls}; ${bets}`
}

/** La estabilidad en palabras (cortes nuestros). */
export function stabilityText(c: number | null): string {
  if (c === null) return "faltan jugadores o partidas para saberlo"
  return c >= 0.6 ? "se repite: es de la persona" : c >= 0.3 ? "se repite a medias" : "no se repite: puede ser casualidad"
}
