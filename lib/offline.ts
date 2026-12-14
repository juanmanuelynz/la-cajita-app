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
import type { Player, TrainingProgress, TrucoProgress } from "@/lib/types"
import type { TrainingAnswerInput, TrucoAnswerInput } from "@/lib/validators"

const ME_KEY = "la-cajita:yo"
const QUEUE_KEY = "la-cajita:pendientes"
const progressKey = (app: "poker" | "truco", playerId: string) => `la-cajita:progreso:${app}:${playerId}`

export type PendingAnswer =
  | { kind: "poker"; input: TrainingAnswerInput; tries?: number }
  | { kind: "truco"; input: TrucoAnswerInput; tries?: number }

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
export const clearMe = () => write(ME_KEY, null)

// ── Último progreso que llegó de la base ───────────────────────────────────

export const saveProgress = (app: "poker" | "truco", playerId: string, p: unknown) => write(progressKey(app, playerId), p)
export const loadProgress = <T>(app: "poker" | "truco", playerId: string) => read<T>(progressKey(app, playerId))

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
