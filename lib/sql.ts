// Cliente de Neon compartido por las Server Actions (lib/database.ts) y la
// sesión (lib/session.ts). Solo servidor.
import { neon, types } from "@neondatabase/serverless"

// Devolver fechas/timestamps como string ISO (igual que Supabase via PostgREST),
// en lugar de objetos Date nativos — React no puede renderizar Date como child.
// OIDs: 1082 = DATE, 1114 = TIMESTAMP, 1184 = TIMESTAMPTZ.
types.setTypeParser(1082, (val) => val)
types.setTypeParser(1114, (val) => val)
types.setTypeParser(1184, (val) => val)

export const sql = neon(process.env.DATABASE_URL!)

/** Jugador que es el admin (el que entra con APP_PIN). */
export const ADMIN_PLAYER = process.env.ADMIN_PLAYER || "Zeta"

/**
 * Jugadores que no se ofrecen en Configuración → Usuarios: Nano (un amigo del
 * grupo que falleció; su historial queda) y el admin, que ya entra con APP_PIN.
 * Por nombre, sin importar mayúsculas.
 */
export const NOT_IN_USERS = ["nano", ADMIN_PLAYER.toLowerCase()]
