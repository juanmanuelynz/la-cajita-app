import * as db from "./database"
import { getLocalMatch, loadLocalMatches, putLocalMatch, removeLocalMatch, type PendingAnswer } from "./offline"

/** Manda una respuesta de la cola offline (ver lib/offline.ts). */
export const sendPending = (p: PendingAnswer): Promise<void> =>
  p.kind === "poker"
    ? db.recordTrainingAnswer(p.input)
    : p.kind === "truco"
      ? db.recordTrucoAnswer(p.input)
      : db.recordPracticeHand(p.input)

/** ¿Falló por la red (el pedido ni llegó)? */
export const isNetworkError = (err: unknown) =>
  err instanceof TypeError || (typeof navigator !== "undefined" && navigator.onLine === false)

let syncing: Promise<string[]> | null = null
/**
 * Sube una partida del celular (o todas): la crea o actualiza y, si se
 * registró sin señal, la registra. Devuelve los ids de las partidas
 * registradas (para mostrar el resumen). Sin red, deja todo como estaba.
 */
export function syncLocalMatches(onlyId?: string): Promise<string[]> {
  const run = async () => {
    const registered: string[] = []
    for (const entry of Object.values(loadLocalMatches())) {
      const m = entry.match
      if (onlyId && m.id !== onlyId) continue
      try {
        if (entry.isNew || entry.dirty) {
          const data = {
            date: m.date,
            cajiValue: m.caji_value,
            playerCount: m.player_count,
            players: m.players as Parameters<typeof db.updateActiveMatch>[1]["players"],
          }
          if (entry.isNew) await db.createActiveMatch({ id: m.id, ...data, tournamentId: m.tournament_id, isCasual: !!m.is_casual })
          else await db.updateActiveMatch(m.id, data)
          // Si mientras subía se volvió a tocar, queda para la próxima.
          const now = getLocalMatch(m.id)
          if (now && JSON.stringify(now.match) === JSON.stringify(m)) {
            if (now.register) putLocalMatch({ ...now, isNew: false, dirty: false })
            else removeLocalMatch(m.id)
          } else if (now) putLocalMatch({ ...now, isNew: false })
        }
        const now = getLocalMatch(m.id)
        if (now?.register && !now.dirty) {
          try {
            const done = await db.registerActiveMatch(m.id)
            registered.push(done.id)
          } catch (err) {
            // Ya registrada (se cortó justo después): no hay nada que hacer.
            if (isNetworkError(err)) throw err
          }
          removeLocalMatch(m.id)
        }
      } catch (err) {
        if (isNetworkError(err)) break
        // La base la rechazó: queda guardada en el celular (nunca se pierde una
        // partida) y se reintenta la próxima vez; sigue con las demás.
      }
    }
    return registered
  }
  // De a una subida por vez (el editor y la pantalla principal pueden pedirla juntos).
  const next = (syncing ?? Promise.resolve([] as string[])).then(run, run)
  syncing = next
  return next
}
