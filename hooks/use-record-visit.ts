"use client"

// Anota que alguien usó Poker o Truco (tabla app_visits; el admin lo ve en
// Configuración → Uso). Una entrada al abrir la app y otra cada vez
// que vuelve a ella después de AWAY_MS sin anotar (la app instalada queda
// abierta en segundo plano días enteros). Sin conexión o sin sesión no pasa
// nada: es solo para medir.
import { useEffect } from "react"
import * as db from "@/lib/database"
import { getTodayLocalDate } from "@/lib/formatters"
import type { CajitaAppName } from "@/lib/types"
import { deviceInfo } from "@/lib/track"

const AWAY_MS = 30 * 60_000

export function useRecordVisit(app: CajitaAppName, enabled = true) {
  useEffect(() => {
    if (!enabled) return
    let last = 0
    const record = () => {
      const now = Date.now()
      if (now - last < AWAY_MS) return
      last = now
      db.recordVisit(app, getTodayLocalDate(), deviceInfo()).catch(() => {})
    }
    record()
    const onVisible = () => {
      if (document.visibilityState === "visible") record()
    }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [app, enabled])
}
