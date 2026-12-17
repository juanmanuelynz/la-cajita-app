// Mesa online (docs/plan-mesa-online.md): la lógica de la mesa compartida, sin
// base de datos ni pantalla, para poder testearla. El servidor
// (lib/online-actions.ts) guarda este estado en `online_tables`, lo avanza
// cada vez que alguien mira o juega, y a cada uno le manda solo lo que puede
// ver (`viewFor`).
//
// No hay un proceso que corra solo en el servidor: la mesa avanza cuando
// alguien la consulta (los celulares preguntan cada 1,5 segundos). `advance`
// hace todo lo que ya tendría que haber pasado a esa hora: juegan los bots que
// les toca (uno cada BOT_MS, para poder seguirlos), al que no contestó en
// TURN_MS se lo hace pasar o irse, y terminada una mano arranca la siguiente
// después de NEXT_HAND_MS.
//
// Decisiones (17/12/2026): se entra y se sale entre manos; "Me salteo" deja
// el asiento sin entrar a las manos (`away` del motor) hasta que vuelve; los
// bots los agrega o saca el que creó la mesa (Fácil, Media o Difícil); sin
// bots se anota como suelta al cerrar, con bots no.

import { botAct, botLevelOf, botWantsCajita, BOT_NAMES, type BotLevel } from "./bot"
import type { Rng } from "./cards"
import {
  act,
  addSeat,
  canRequestCajita,
  chipsOf,
  createTable,
  legalActions,
  maxSeats,
  netResult,
  requestCajita,
  setAway,
  startHand,
  type Action,
  type BettingStreet,
  type TableConfig,
  type TableState,
} from "./table"

/** Tiempo para hablar. */
export const TURN_MS = 45_000
/** Lo que "piensa" un bot antes de jugar (para poder seguirlo). */
export const BOT_MS = 1_200
/** Pausa para ver cómo terminó la mano antes de repartir la siguiente. */
export const NEXT_HAND_MS = 6_000
/** Lugares de la mesa, contando los bots. */
export const MAX_ONLINE_SEATS = 8

export type OnlineBotLevel = Exclude<BotLevel, "nano">

export interface OnlinePerson {
  id: string
  name: string
}

export interface BotThought {
  seat: number
  street: BettingStreet
  reason: string
}

export interface OnlineState {
  config: TableConfig
  /** Jugador que creó la mesa: agrega bots y la cierra. */
  hostId: string
  /** null hasta que hay 2 sentados. */
  table: TableState | null
  /** Se sientan al empezar la mano siguiente. */
  joining: OnlinePerson[]
  /** Hora (ms) en que le tocó hablar al que habla ahora. */
  turnAt: number
  /** Hora (ms) en que terminó la última mano (null: no terminó ninguna). */
  doneAt: number | null
  /** Hubo algún bot: la mesa no se anota. */
  hadBots: boolean
  /** Para los nombres e ids de los bots que se agregan. */
  botsAdded: number
  /** Por qué jugó así cada bot en la mano (se ve al terminar la mano). */
  thoughts: BotThought[]
  /** Se pidió cerrar: se cierra al terminar la mano en curso. */
  closing: boolean
  /** Fecha (del celular de quien la cerró) con la que se anota la suelta. */
  closeDate?: string
  closed: boolean
}

export const isBotId = (id: string) => id.startsWith("bot:")

const allPeople = (s: OnlineState): OnlinePerson[] => [...(s.table?.seats ?? []), ...s.joining]

/** Mesa nueva con quien la crea sentado (y los bots que pidió). */
export function newOnlineState(config: TableConfig, host: OnlinePerson, bots: { level: OnlineBotLevel; count: number } | null, now: number): OnlineState {
  let s: OnlineState = {
    config,
    hostId: host.id,
    table: null,
    joining: [host],
    turnAt: now,
    doneAt: null,
    hadBots: false,
    botsAdded: 0,
    thoughts: [],
    closing: false,
    closed: false,
  }
  for (let i = 0; i < (bots?.count ?? 0); i++) s = addBot(s, bots!.level)
  return s
}

/** Cuántos lugares entran: 8, o menos si algún juego de la mesa no da para tantos. */
export const seatLimit = (config: TableConfig) => Math.min(MAX_ONLINE_SEATS, ...config.variants.map((v) => maxSeats(v, config.burn)))

function assertRoom(s: OnlineState) {
  if (allPeople(s).length >= seatLimit(s.config)) throw new Error("La mesa está llena")
}

/** Sentarse: entra en la mano siguiente. Si ya estaba sentado y se había levantado, vuelve. */
export function join(s: OnlineState, person: OnlinePerson): OnlineState {
  if (s.closed || s.closing) throw new Error("La mesa se está cerrando")
  const seat = s.table?.seats.findIndex((x) => x.id === person.id) ?? -1
  if (seat >= 0) return setSkip(s, person.id, false)
  if (s.joining.some((p) => p.id === person.id)) return s
  assertRoom(s)
  return { ...s, joining: [...s.joining, person] }
}

/** Agrega un bot (lo hace el que creó la mesa). */
export function addBot(s: OnlineState, level: OnlineBotLevel): OnlineState {
  assertRoom(s)
  const n = s.botsAdded + 1
  const names = BOT_NAMES[level]
  const used = new Set(allPeople(s).map((p) => p.name))
  const name = names.find((x) => !used.has(x)) ?? `${names[0]} ${n}`
  return { ...s, joining: [...s.joining, { id: `bot:${level}:${n}`, name }], botsAdded: n, hadBots: true }
}

/** Saca un bot: si todavía no se sentó, se va; si ya juega, se levanta (sus fichas quedan). */
export function removeBot(s: OnlineState, botId: string): OnlineState {
  if (!isBotId(botId)) throw new Error("No es un bot")
  if (s.joining.some((p) => p.id === botId)) return { ...s, joining: s.joining.filter((p) => p.id !== botId) }
  const seat = s.table?.seats.findIndex((x) => x.id === botId) ?? -1
  if (seat < 0 || !s.table) throw new Error("Ese bot no está en la mesa")
  return { ...s, table: setAway(s.table, seat, true) }
}

const seatOf = (s: OnlineState, playerId: string) => s.table?.seats.findIndex((x) => x.id === playerId) ?? -1

/** "Me salteo" (true) o "Vuelvo" (false). Vale desde la mano siguiente. */
export function setSkip(s: OnlineState, playerId: string, skip: boolean): OnlineState {
  const seat = seatOf(s, playerId)
  if (seat < 0) {
    // Todavía no se sentó: saltearse es no sentarse.
    if (skip) return { ...s, joining: s.joining.filter((p) => p.id !== playerId) }
    throw new Error("No estás sentado")
  }
  return { ...s, table: setAway(s.table!, seat, skip) }
}

export function askCajita(s: OnlineState, playerId: string): OnlineState {
  const seat = seatOf(s, playerId)
  if (seat < 0) throw new Error("No estás sentado")
  return { ...s, table: requestCajita(s.table!, seat) }
}

/** Cerrar: si hay una mano en curso, se cierra al terminarla. */
export function requestClose(s: OnlineState, date?: string): OnlineState {
  return { ...s, closing: true, closeDate: date }
}

const handRunning = (t: TableState | null) => !!t?.hand && !t.hand.result

/** Juega el que tiene sentado `playerId`. `at` es cuántas jugadas veía (para que un doble toque no cuente dos veces). */
export function playerAct(s: OnlineState, playerId: string, action: Action, at: { hand: number; log: number }, now: number): OnlineState {
  const t = s.table
  const h = t?.hand
  if (!t || !h || h.result || h.toAct === null) throw new Error("No hay una mano en juego")
  if (t.seats[h.toAct].id !== playerId) throw new Error("No te toca hablar")
  if (h.number !== at.hand || h.log.length !== at.log) throw new Error("La mesa cambió: mirá de nuevo")
  const table = act(t, action)
  return { ...s, table, turnAt: now, doneAt: table.hand!.result ? now : s.doneAt }
}

/** Puede empezar otra mano: al menos 2 con fichas que no se saltean, y alguno es persona. */
function readyToDeal(t: TableState): boolean {
  const playing = t.seats.filter((x) => !x.away && x.stack + x.pending * t.config.cajita > 0)
  return playing.length >= 2 && playing.some((x) => !isBotId(x.id))
}

/**
 * Todo lo que ya tendría que haber pasado a la hora `now`. Devuelve el mismo
 * objeto si no cambió nada (así el servidor sabe que no tiene que grabar).
 */
export function advance(s: OnlineState, now: number, rng: Rng = Math.random, botRng: Rng = Math.random): OnlineState {
  if (s.closed) return s
  let out = s
  const edit = () => {
    if (out === s) out = structuredClone(s)
    return out
  }
  for (let guard = 0; guard < 500; guard++) {
    const t = out.table
    // Mano en curso: habla un bot o se le acaba el tiempo a una persona.
    if (handRunning(t)) {
      const h = t!.hand!
      const seat = h.toAct!
      const id = t!.seats[seat].id
      if (isBotId(id)) {
        const when = out.turnAt + BOT_MS
        if (now < when) break
        const o = edit()
        const r = botAct(t!, botRng)
        o.thoughts.push({ seat, street: h.street, reason: r.decision.reason })
        o.table = r.table
        o.turnAt = when
        if (r.table.hand!.result) o.doneAt = when
        continue
      }
      const when = out.turnAt + TURN_MS
      if (now < when) break
      // No contestó: pasa si puede y si no se va; y queda "salteándose" hasta que vuelva.
      const o = edit()
      const l = legalActions(t!)!
      o.table = setAway(act(t!, l.canCheck ? { type: "check" } : { type: "fold" }), seat, true)
      o.turnAt = when
      if (o.table.hand!.result) o.doneAt = when
      continue
    }
    // Entre manos.
    if (out.doneAt !== null && now < out.doneAt + NEXT_HAND_MS) break
    const start = out.doneAt === null ? now : out.doneAt + NEXT_HAND_MS
    if (out.closing) {
      const o = edit()
      o.closed = true
      // Los que estaban por sentarse no llegaron a jugar.
      o.joining = []
      break
    }
    // Se sientan los que esperaban.
    if (out.joining.length > 0) {
      const o = edit()
      if (!o.table) {
        if (o.joining.length < 2) break
        o.table = createTable(o.config, o.joining)
      } else {
        for (const p of o.joining) o.table = addSeat(o.table, p, MAX_ONLINE_SEATS)
      }
      o.joining = []
    }
    if (!out.table) break
    // Los bots sin fichas piden otra cajita.
    let tt = out.table
    tt.seats.forEach((x, i) => {
      if (isBotId(x.id) && !x.away && botWantsCajita(tt, i)) tt = requestCajita(tt, i)
    })
    if (!readyToDeal(tt)) {
      if (tt !== out.table) edit().table = tt
      break
    }
    const o = edit()
    o.table = startHand(tt, rng)
    o.thoughts = []
    o.turnAt = start
    o.doneAt = o.table.hand!.result ? start : null
  }
  return out
}

// ── Lo que ve cada uno ──────────────────────────────────────────────────────

export interface OnlineView {
  /** La mesa sin el mazo ni las cartas que no podés ver (null: esperando que haya 2). */
  table: TableState | null
  /** Tu asiento (null si no estás sentado). */
  me: number | null
  joining: OnlinePerson[]
  /** Estás por sentarte (entrás en la mano siguiente). */
  waiting: boolean
  hostId: string
  host: boolean
  /** Hasta cuándo tiene para hablar el que habla (ms, hora del servidor), o null. */
  deadline: number | null
  /** Cuándo se reparte la mano siguiente (ms), o null. */
  nextHandAt: number | null
  /** Hora del servidor al armar la vista (para corregir el reloj del celular). */
  serverNow: number
  /** Por qué jugaron así los bots: solo con la mano terminada. */
  thoughts: BotThought[]
  hadBots: boolean
  closing: boolean
  closed: boolean
  seatLimit: number
  /** Quiénes son bots (por asiento) y su nivel. */
  botLevels: Record<number, OnlineBotLevel>
}

/** La vista de `playerId` (o de alguien que mira sin sentarse). */
export function viewFor(s: OnlineState, playerId: string | null, now: number): OnlineView {
  let table: TableState | null = null
  if (s.table) {
    table = structuredClone(s.table)
    const h = table.hand
    const me = table.seats.findIndex((x) => x.id === playerId)
    if (h) {
      h.deck = []
      for (const p of h.players) {
        const shown = p.seat === me || (!!h.result && h.result.showdown && !p.folded)
        if (!shown) p.hole = []
      }
    }
  }
  const me = s.table ? s.table.seats.findIndex((x) => x.id === playerId) : -1
  const h = s.table?.hand
  const running = !!h && !h.result && h.toAct !== null
  const botLevels: Record<number, OnlineBotLevel> = {}
  s.table?.seats.forEach((x, i) => {
    if (isBotId(x.id)) botLevels[i] = botLevelOf(x.id) as OnlineBotLevel
  })
  return {
    table,
    me: me >= 0 ? me : null,
    joining: s.joining,
    waiting: s.joining.some((p) => p.id === playerId),
    hostId: s.hostId,
    host: s.hostId === playerId,
    deadline: running ? s.turnAt + (isBotId(s.table!.seats[h!.toAct!].id) ? BOT_MS : TURN_MS) : null,
    nextHandAt: !running && s.doneAt !== null && !s.closed ? s.doneAt + NEXT_HAND_MS : null,
    serverNow: now,
    thoughts: h?.result ? s.thoughts : [],
    hadBots: s.hadBots,
    closing: s.closing,
    closed: s.closed,
    seatLimit: seatLimit(s.config),
    botLevels,
  }
}

/** Puede pedir cajita (tu asiento, con ¼ o menos). */
export const canAskCajita = (v: OnlineView) => v.table !== null && v.me !== null && canRequestCajita(v.table, v.me)

// ── Al cerrar ───────────────────────────────────────────────────────────────

/**
 * Cómo quedó cada persona para anotarla como suelta, o null si no se anota:
 * hubo bots, quedan menos de 2 personas, o la mano no terminó.
 */
export function finalResults(s: OnlineState): { playerId: string; name: string; cajitas: number; finalChips: number; moneyWon: number }[] | null {
  const t = s.table
  if (!t || s.hadBots || handRunning(t)) return null
  const people = t.seats.map((x, i) => ({ x, i })).filter(({ x }) => !isBotId(x.id))
  if (people.length < 2 || people.length > 8) return null
  return people.map(({ x, i }) => ({
    playerId: x.id,
    name: x.name,
    // Las cajitas pedidas que no llegaron a entrar no cuentan.
    cajitas: x.cajitas,
    finalChips: chipsOf(t, i),
    moneyWon: netResult(t, i),
  }))
}
