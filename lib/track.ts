// Contar lo que hace cada uno adentro de la app (tabla app_events): pestañas,
// lecciones, Mesa de práctica, partidas de Truco, anotador. Se manda y se
// olvida: sin conexión o sin sesión no pasa nada. Solo el admin lo ve
// (Configuración → Uso).
import * as db from "@/lib/database"
import { getTodayLocalDate } from "@/lib/formatters"
import type { AppEventKind, CajitaAppName, DeviceInfo } from "@/lib/types"

export function track(app: CajitaAppName, kind: AppEventKind, detail = ""): void {
  try {
    db.recordEvent(app, kind, detail, getTodayLocalDate()).catch(() => {})
  } catch {
    // nunca rompe la pantalla
  }
}

/** iPhone / Android / compu, y si se abrió como app instalada. */
export function deviceInfo(): DeviceInfo | null {
  if (typeof window === "undefined") return null
  const ua = navigator.userAgent
  // iPad con iPadOS se presenta como Mac, pero con pantalla táctil.
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)
  const platform = ios ? "ios" : /Android/.test(ua) ? "android" : "desktop"
  const installed =
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return { installed: !!installed, platform }
}
