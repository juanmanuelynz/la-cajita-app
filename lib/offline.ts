/**
 * Entrenar (y Practicar de Truco) sin señal: quién sos queda guardado en el
 * dispositivo, las respuestas que no se pudieron guardar esperan en una cola
 * (localStorage) y se mandan cuando vuelve la conexión, y el progreso en
 * pantalla es el último que llegó de la base más lo que está en la cola.
 *
 * Sin imports de la base: lo puro se prueba en tests/offline.test.ts y las
 * pantallas pasan la función que manda cada respuesta.
 */
import type { AuthRole } from "@/lib/auth"
import { handCounts } from "./poker/daily-goal"
import type { ActiveMatch, MatchWithPlayers, Player, PlayerStats, TrainingProgress, Tournament, TrucoProgress } from "@/lib/types"
import type { PracticeHandInput, TrainingAnswerInput, TrucoAnswerInput } from "@/lib/validators"

const ME_KEY = "la-cajita:yo"
const QUEUE_KEY = "la-cajita:pendientes"
type ProgressKind = "poker" | "truco" | "mesa"
const progressKey = (app: ProgressKind, playerId: string) => `la-cajita:progreso:${app}:${playerId}`

export type PendingAnswer =
  | { kind: "poker"; input: TrainingAnswerInput; tries?: number }
  | { kind: "truco"; input: TrucoAnswerInput; tries?: number }
  | { kind: "mesa"; input: PracticeHandInput; tries?: number }

/** Después de tantos rechazos de la base (no de la red), la respuesta se descarta. */
const MAX_TRIES = 5

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // sin storage: sin modo offline
  }
}

// ── Quién sos ──────────────────────────────────────────────────────────────

export interface CachedMe {
  role: AuthRole
  player: Player | null
}
export const saveMe = (me: CachedMe) => write(ME_KEY, me)
export const loadMe = () => read<CachedMe>(ME_KEY)
/** Al salir: que sin señal no se abra a nombre de quien salió. */
export const clearMe = () => {
  write(ME_KEY, null)
  write(DATA_KEY, null)
}

// ── Último progreso que llegó de la base ───────────────────────────────────

export const saveProgress = (app: ProgressKind, playerId: string, p: unknown) => write(progressKey(app, playerId), p)
export const loadProgress = <T>(app: ProgressKind, playerId: string) => read<T>(progressKey(app, playerId))

// ── Cola ───────────────────────────────────────────────────────────────────

export const loadPending = () => read<PendingAnswer[]>(QUEUE_KEY) ?? []
const savePending = (q: PendingAnswer[]) => write(QUEUE_KEY, q.length ? q : null)

export function enqueue(item: PendingAnswer) {
  savePending([...loadPending(), item])
  notify()
}

/** Las de esta persona y este juego (para sumarlas al progreso en pantalla). */
export function pendingFor(kind: "poker", playerId: string): TrainingAnswerInput[]
export function pendingFor(kind: "truco", playerId: string): TrucoAnswerInput[]
export function pendingFor(kind: "mesa", playerId: string): PracticeHandInput[]
export function pendingFor(kind: PendingAnswer["kind"], playerId: string) {
  return loadPending()
    .filter((p) => p.kind === kind && p.input.playerId === playerId)
    .map((p) => p.input)
}

let flushing = false
/**
 * Manda la cola de esta persona, en orden. Si falla por la red, para y queda
 * todo para la próxima; si la base la rechaza, suma un intento y a los MAX_TRIES se descarta.
 * Las de otra persona (otra sesión en el mismo celular) quedan esperando.
 * Devuelve cuántas se mandaron.
 */
export async function flushPending(playerId: string, send: (p: PendingAnswer) => Promise<void>): Promise<number> {
  if (flushing) return 0
  flushing = true
  let sent = 0
  try {
    for (;;) {
      const item = loadPending().find((p) => p.input.playerId === playerId)
      if (!item) break
      try {
        await send(item)
        sent++
        removeItem(item, null)
      } catch (err) {
        // Falta de red (el fetch ni llegó): queda todo para la próxima.
        if (err instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false)) break
        const tries = (item.tries ?? 0) + 1
        removeItem(item, tries >= MAX_TRIES ? null : { ...item, tries })
        if (tries < MAX_TRIES) break
      }
    }
  } finally {
    flushing = false
    if (sent) notify()
  }
  return sent
}

function removeItem(item: PendingAnswer, replacement: PendingAnswer | null) {
  const q = loadPending()
  const i = q.findIndex((p) => JSON.stringify(p.input) === JSON.stringify(item.input) && p.kind === item.kind)
  if (i < 0) return
  if (replacement) q[i] = replacement
  else q.splice(i, 1)
  savePending(q)
}

// Avisar a las pantallas que la cola cambió (para recalcular el progreso).
const listeners = new Set<() => void>()
function notify() {
  listeners.forEach((l) => l())
}
export function onPendingChange(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

// ── Progreso + cola (puro) ─────────────────────────────────────────────────

type Tally = { right: number; total: number }
const bump = (m: Record<string, Tally> | undefined, key: string, correct: boolean): Record<string, Tally> => {
  const t = m?.[key] ?? { right: 0, total: 0 }
  return { ...m, [key]: { right: t.right + (correct ? 1 : 0), total: t.total + 1 } }
}
const addDay = (days: string[], d: string) => (days.includes(d) ? days : [...days, d].sort().reverse())

/** Lunes (YYYY-MM-DD) de la semana de una fecha, como agrupa la base. */
function mondayOf(date: string) {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

/** El progreso de la base con las respuestas que todavía no llegaron. */
export function withPendingTraining(
  base: TrainingProgress | null,
  pending: TrainingAnswerInput[],
  today: string,
): TrainingProgress | null {
  if (!pending.length) return base
  let p: TrainingProgress = base ?? { byDrill: {}, byVariant: {}, byDrillVariant: {}, days: [], today: { right: 0, total: 0 } }
  for (const a of pending) {
    const weekKey = mondayOf(a.localDate)
    const weeks = [...(p.byWeek ?? [])]
    const wi = weeks.findIndex((w) => w.week === weekKey)
    if (wi >= 0) weeks[wi] = { ...weeks[wi], right: weeks[wi].right + (a.correct ? 1 : 0), total: weeks[wi].total + 1 }
    else weeks.push({ week: weekKey, right: a.correct ? 1 : 0, total: 1 })
    weeks.sort((x, y) => x.week.localeCompare(y.week))
    p = {
      ...p,
      byDrill: bump(p.byDrill, a.drill, a.correct),
      byVariant: bump(p.byVariant, `${a.game}:${a.deck}`, a.correct),
      byDrillVariant: bump(p.byDrillVariant, `${a.drill}:${a.game}:${a.deck}`, a.correct),
      byStreet: a.street ? bump(p.byStreet, a.street, a.correct) : p.byStreet,
      bySeat: a.seat ? bump(p.bySeat, a.seat, a.correct) : p.bySeat,
      byWeek: weeks.slice(-8),
      days: addDay(p.days, a.localDate),
      today:
        a.localDate === today
          ? { right: p.today.right + (a.correct ? 1 : 0), total: p.today.total + 1 }
          : p.today,
    }
  }
  return p
}

/** Las manos de la Mesa de práctica sin subir: suman a la meta de hoy y a la racha de días. */
export function withPendingHands(base: TrainingProgress | null, pending: PracticeHandInput[], today: string): TrainingProgress | null {
  const hands = pending.filter(handCounts)
  if (!hands.length) return base
  const p: TrainingProgress = base ?? { byDrill: {}, byVariant: {}, byDrillVariant: {}, days: [], today: { right: 0, total: 0 } }
  return {
    ...p,
    days: hands.reduce((days, h) => addDay(days, h.localDate), p.days),
    handsToday: (p.handsToday ?? 0) + hands.filter((h) => h.localDate === today).length,
  }
}

export function withPendingTruco(base: TrucoProgress | null, pending: TrucoAnswerInput[], today: string): TrucoProgress | null {
  if (!pending.length) return base
  let p: TrucoProgress = base ?? { byQuiz: {}, days: [], today: { right: 0, total: 0 } }
  for (const a of pending) {
    p = {
      ...p,
      byQuiz: bump(p.byQuiz, a.quiz, a.correct),
      days: addDay(p.days, a.localDate),
      today:
        a.localDate === today
          ? { right: p.today.right + (a.correct ? 1 : 0), total: p.today.total + 1 }
          : p.today,
    }
  }
  return p
}

// ── Partidas en vivo sin subir ─────────────────────────────────────────────
// Una partida se carga desde un solo celular, así que lo del celular manda:
// al volver la señal se sube tal cual (crear o actualizar) y, si se registró
// sin señal, se registra.

const MATCHES_KEY = "la-cajita:partidas-sin-subir"

export interface LocalMatch {
  match: ActiveMatch
  /** Todavía no existe en la base (se creó sin señal). */
  isNew: boolean
  /** Se tocó y falta subir los cambios. */
  dirty: boolean
  /** Se registró sin señal: al subir, se registra. */
  register: boolean
}

export const loadLocalMatches = () => read<Record<string, LocalMatch>>(MATCHES_KEY) ?? {}
const saveLocalMatches = (m: Record<string, LocalMatch>) => write(MATCHES_KEY, Object.keys(m).length ? m : null)
export const getLocalMatch = (id: string): LocalMatch | null => loadLocalMatches()[id] ?? null

export function putLocalMatch(entry: LocalMatch) {
  saveLocalMatches({ ...loadLocalMatches(), [entry.match.id]: entry })
  notify()
}
export function removeLocalMatch(id: string) {
  const all = loadLocalMatches()
  if (!(id in all)) return
  delete all[id]
  saveLocalMatches(all)
  notify()
}

/**
 * Las partidas en vivo del servidor con las del celular encima (por id), más
 * las que solo están en el celular. Las que se registraron sin señal siguen
 * en la lista (marcadas) hasta que suben.
 */
export function mergeActiveMatches(
  server: ActiveMatch[],
  local: Record<string, LocalMatch>,
  keep: (m: ActiveMatch) => boolean,
): (ActiveMatch & { offline?: "sin-subir" | "registrar" })[] {
  const mark = (l: LocalMatch) => ({ ...l.match, offline: l.register ? ("registrar" as const) : ("sin-subir" as const) })
  const out = server.map((m) => (local[m.id] ? mark(local[m.id]) : m))
  for (const l of Object.values(local)) {
    if (!server.some((m) => m.id === l.match.id) && keep(l.match)) out.unshift(mark(l))
  }
  return out
}

// ── Últimos datos de la app (para verlos sin señal) ────────────────────────

const DATA_KEY = "la-cajita:datos"
export interface AppData {
  tournaments: Tournament[]
  selectedTournamentId: string | null
  matches: MatchWithPlayers[]
  playerStats: PlayerStats[]
  activeMatches: ActiveMatch[]
  roster: Player[]
  allPlayers: Player[]
  casualMatches: MatchWithPlayers[]
  casualActiveMatches: ActiveMatch[]
}
export const saveAppData = (data: AppData) => write(DATA_KEY, { ...data, savedAt: new Date().toISOString() })
export const loadAppData = () => read<AppData & { savedAt: string }>(DATA_KEY)
