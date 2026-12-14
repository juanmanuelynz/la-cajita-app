import * as db from "@/lib/database"
import type { PendingAnswer } from "@/lib/offline"

/** Manda una respuesta de la cola offline (ver lib/offline.ts). */
export const sendPending = (p: PendingAnswer): Promise<void> =>
  p.kind === "poker" ? db.recordTrainingAnswer(p.input) : db.recordTrucoAnswer(p.input)
