// "Qué jugador sos": el tipo sale de cómo jugás las manos en la Mesa de
// práctica. Los cuatro tipos son los de siempre en el póker: cuántas manos
// jugás × si apostás o más que nada pagás.
//
// "Muchas" y "pocas" dependen del juego, de la luz o las ciegas y de cuántos
// son, así que se compara con lo que hace un bot Difícil en la misma mesa
// (PLAYER_TYPE_REF, medido con scripts/lab/player-type.ts). Los márgenes y el
// mínimo de manos salen del mismo laboratorio.

import type { BotStyle } from "./bot-styles"
import type { DeckType, Rng } from "./cards"
import type { DrillId } from "./drill-ids"
import { PLAYER_TYPE_REF } from "./player-type-data"
import { reviewHand, type ReviewPrizes } from "./review"
import type { HandState, Structure } from "./table"
import type { GameId } from "./variants"

export type HandKind = Structure | "torneo"

/** Lo que se guarda de una mano. */
export interface HandStats {
  /** true: pusiste fichas además de la luz o la ciega; false: la dejaste; null: nadie apostó. */
  played: boolean | null
  raises: number
  calls: number
  /** Veces que pagaste o te fuiste, y cuántas estuvieron mal según el Repaso de la mano. */
  judgedCalls: number
  badCalls: number
  judgedFolds: number
  badFolds: number
}

/** Dónde se jugó: define con qué se compara. */
export interface HandPlace {
  kind: HandKind
  game: GameId
  deck: DeckType
  /** Sentados con fichas, contándote. */
  players: number
}

/** Manos sumadas de un mismo tipo de mesa. */
export interface HandGroup extends HandPlace {
  hands: number
  played: number
  left: number
  raises: number
  calls: number
  judgedCalls: number
  badCalls: number
  judgedFolds: number
  badFolds: number
}

/** Lo que hizo `seat` en una mano terminada, sin juzgarla. */
export function handActions(h: HandState, seat: number): Pick<HandStats, "played" | "raises" | "calls"> {
  // Con luz, "No entro": no está entre los jugadores de la mano.
  if (!h.players.some((p) => p.seat === seat)) return { played: false, raises: 0, calls: 0 }
  const mine = h.log.filter((x) => x.seat === seat)
  const raises = mine.filter((x) => x.to !== undefined).length
  const calls = mine.filter((x) => x.to === undefined && (x.action === "call" || x.action === "allIn")).length
  const folded = mine.some((x) => x.action === "fold")
  return { played: raises + calls > 0 ? true : folded ? false : null, raises, calls }
}

/** Todo lo de la mano. Las subidas no se juzgan: pueden ser un bluff bien hecho. */
export function handStats(h: HandState, seat: number, structure: Structure, bigBlind: number, rng?: Rng, trials?: number, bluffMixOf?: (seat: number) => number | undefined, start?: Record<number, number>, prizes?: ReviewPrizes | null): HandStats {
  const spots = reviewHand(h, seat, structure, bigBlind, rng, trials, false, bluffMixOf, start, prizes)
  const calls = spots.filter((s) => s.played === "call")
  const folds = spots.filter((s) => s.played === "fold")
  return {
    ...handActions(h, seat),
    judgedCalls: calls.length,
    badCalls: calls.filter((s) => s.verdict === "mal").length,
    judgedFolds: folds.length,
    badFolds: folds.filter((s) => s.verdict === "mal").length,
  }
}

/** Suma una mano a los grupos (no toca los de entrada). */
export function addHand(groups: readonly HandGroup[], p: HandPlace, s: HandStats): HandGroup[] {
  const same = (g: HandGroup) => g.kind === p.kind && g.game === p.game && g.deck === p.deck && g.players === p.players
  const base: HandGroup = groups.find(same) ?? {
    kind: p.kind, game: p.game, deck: p.deck, players: p.players,
    hands: 0, played: 0, left: 0, raises: 0, calls: 0, judgedCalls: 0, badCalls: 0, judgedFolds: 0, badFolds: 0,
  }
  const next: HandGroup = {
    ...base,
    hands: base.hands + 1,
    played: base.played + (s.played === true ? 1 : 0),
    left: base.left + (s.played === false ? 1 : 0),
    raises: base.raises + s.raises,
    calls: base.calls + s.calls,
    judgedCalls: base.judgedCalls + s.judgedCalls,
    badCalls: base.badCalls + s.badCalls,
    judgedFolds: base.judgedFolds + s.judgedFolds,
    badFolds: base.badFolds + s.badFolds,
  }
  return [...groups.filter((g) => !same(g)), next]
}

/** Lo que hace un bot Difícil en esa mesa: [parte de las manos que juega, parte de sus fichas que pone apostando]. */
export function referenceFor(p: HandPlace): readonly [number, number] | null {
  if (p.kind === "torneo") return null // las fichas cortas cambian todo: no se compara
  const row = PLAYER_TYPE_REF[`${p.kind}:${p.game}:${p.deck}`]
  return row?.[Math.min(p.players, row.length + 1) - 2] ?? null
}

export type PlayerType = "roca" | "solido" | "pagador" | "agresivo"
export type Leak = "pagaDeMas" | "seVaDeMas"

/** Cuántas manos se miran: las últimas, así el tipo cambia si cambiás. */
export const STYLE_WINDOW = 300
/** Manos (sin torneos) para decir el tipo. */
export const TYPE_MIN_HANDS = 60
// Diferencia con el bot Difícil para cambiar de tipo: cerca de la mitad de lo
// que lo separa del Fácil (que juega y paga de más).
export const PLAYED_MARGIN = 0.1
export const RAISE_MARGIN = 0.2
/**
 * Un error se nombra con LEAK_MIN decisiones y desde esta parte. En el
 * laboratorio, pagando se equivocan ~10% el Difícil y ~45% el Fácil; yéndose,
 * ~3% el Difícil y ~30% uno que se va por miedo.
 */
export const LEAK_MIN = 20
export const BAD_CALL_RATE = 0.25
export const BAD_FOLD_RATE = 0.15

export interface PlayStyle {
  /** Manos que cuentan para el tipo (sin torneos). */
  hands: number
  /** null: todavía faltan manos. */
  type: PlayerType | null
  playedRate: number
  playedRef: number
  raiseRate: number
  raiseRef: number
  badCalls: number
  judgedCalls: number
  badFolds: number
  judgedFolds: number
  leak: Leak | null
}

const div = (a: number, b: number) => (b > 0 ? a / b : 0)

export function playStyle(groups: readonly HandGroup[]): PlayStyle {
  let hands = 0
  let played = 0
  let decided = 0
  let playedRef = 0
  let raises = 0
  let actions = 0
  let raiseRef = 0
  for (const g of groups) {
    const ref = referenceFor(g)
    if (!ref) continue
    hands += g.hands
    played += g.played
    decided += g.played + g.left
    playedRef += (g.played + g.left) * ref[0]
    raises += g.raises
    actions += g.raises + g.calls
    raiseRef += (g.raises + g.calls) * ref[1]
  }
  const sum = (k: "badCalls" | "judgedCalls" | "badFolds" | "judgedFolds") => groups.reduce((s, g) => s + g[k], 0)
  const out = {
    hands,
    playedRate: div(played, decided),
    playedRef: div(playedRef, decided),
    raiseRate: div(raises, actions),
    raiseRef: div(raiseRef, actions),
    badCalls: sum("badCalls"),
    judgedCalls: sum("judgedCalls"),
    badFolds: sum("badFolds"),
    judgedFolds: sum("judgedFolds"),
  }
  const many = out.playedRate > out.playedRef + PLAYED_MARGIN
  // Sin haber puesto fichas nunca no hay cómo saber si apuesta: cuenta como que no.
  const bets = actions > 0 && out.raiseRate > out.raiseRef - RAISE_MARGIN
  const type: PlayerType | null = hands < TYPE_MIN_HANDS ? null : many ? (bets ? "agresivo" : "pagador") : bets ? "solido" : "roca"
  // Cuántas veces pasa el límite de cada error; se nombra el que más se pasa.
  const over = (bad: number, judged: number, limit: number) => (judged >= LEAK_MIN ? bad / judged / limit : 0)
  const calls = over(out.badCalls, out.judgedCalls, BAD_CALL_RATE)
  const folds = over(out.badFolds, out.judgedFolds, BAD_FOLD_RATE)
  const leak: Leak | null = Math.max(calls, folds) < 1 ? null : calls >= folds ? "pagaDeMas" : "seVaDeMas"
  return { ...out, type, leak }
}

export const TYPE_NAMES: Record<PlayerType, string> = {
  roca: "La roca",
  solido: "El sólido",
  pagador: "El pagador",
  agresivo: "El agresivo",
}
export const TYPE_TEXT: Record<PlayerType, string> = {
  roca: "Jugás pocas manos y más que nada pagás. Cuando apostás, todos saben que tenés algo.",
  solido: "Elegís bien las manos y, cuando entrás, apostás.",
  pagador: "Jugás muchas manos y más que nada pagás: ves todo, pero casi nunca hacés que se vaya el otro.",
  agresivo: "Jugás muchas manos y apostás seguido: metés presión, pero también con manos flojas.",
}

export interface Advice {
  text: string
  /** Ejercicios de Entrenar para trabajarlo. Vacío: seguir con la tanda mezclada. */
  drills: Exclude<DrillId, "preflopVs">[]
}

/**
 * Qué practicar. Primero el error medido; si no hay, lo que va con el tipo; y
 * si todavía faltan manos, la pista de los torneos. La elección es nuestra.
 */
export function adviceFor(s: PlayStyle, tourRisk: "bajo" | "medio" | "alto" | null): Advice {
  if (s.leak === "pagaDeMas")
    return { text: `Pagaste de más ${s.badCalls} de las ${s.judgedCalls} veces que pagaste. Practicá cuándo te dan las cuentas.`, drills: ["potOdds", "outs"] }
  if (s.leak === "seVaDeMas")
    return { text: `Te fuiste ${s.badFolds} de ${s.judgedFolds} veces cuando convenía pagar. Practicá cuándo te alcanza para seguir.`, drills: ["potOdds", "luz"] }
  switch (s.type) {
    case "roca":
      return { text: "No regalás fichas, pero podés apostar más tus manos buenas.", drills: ["betOrCheck", "luz"] }
    case "pagador":
      return { text: "Entrá a menos manos y, si vas a seguir, que sea con las cuentas a favor.", drills: ["luz", "potOdds"] }
    case "agresivo":
      return { text: "La presión está bien; elegí mejor con qué manos entrás.", drills: ["luz", "compare"] }
    case "solido":
      return { text: "No hay un error que se repita. Seguí mezclando ejercicios.", drills: [] }
  }
  if (tourRisk === "alto") return { text: "En los torneos ponés más cajitas que la mesa. Una pista para empezar: elegir mejor cuándo entrar y cuándo pagar.", drills: ["luz", "potOdds"] }
  return { text: "Mientras juntás manos, seguí mezclando ejercicios.", drills: [] }
}

/** Los bots que castigan tu falla: primero el error medido, después lo que va con el tipo. null: mezclados. */
export function rivalFor(s: PlayStyle): BotStyle | null {
  if (s.leak) return s.leak === "pagaDeMas" ? "cobrador" : "apretador"
  switch (s.type) {
    case "pagador":
      return "cobrador"
    case "agresivo":
      return "trampero"
    case "roca":
      return "candado"
    default:
      return null
  }
}

/** Torneos contra Mesa de práctica. null: falta uno de los dos o no hay nada claro que comparar. */
export function compareWithTournaments(s: PlayStyle, tourRisk: "bajo" | "medio" | "alto" | null): string | null {
  if (!s.type || !tourRisk || tourRisk === "medio") return null
  const loose = s.type === "pagador" || s.type === "agresivo" || s.leak === "pagaDeMas"
  if (tourRisk === "alto")
    return loose
      ? "Coinciden: en los torneos ponés más cajitas que la mesa y acá también arriesgás de más."
      : "No coinciden: acá elegís bien las manos, pero en los torneos ponés más cajitas que la mesa. Quizás con el grupo jugás distinto."
  return loose
    ? "No coinciden: en los torneos ponés menos cajitas que la mesa, y acá te soltás más. Quizás porque no hay plata."
    : "Coinciden: cuidás las fichas en los torneos y también acá."
}
