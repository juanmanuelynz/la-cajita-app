// Sesión actual, leída de la cookie firmada. Solo para código de servidor
// (Server Actions): usa next/headers.
import { cookies } from "next/headers"
import { AUTH_COOKIE_NAME, AUTH_MAX_AGE_SECONDS, makeToken, verifyToken, type Session } from "./auth"
import { sql } from "./sql"

const NO_PERMISSION = "No tenés permiso para esto"

/**
 * La sesión de quien llama. Para jugadores e invitados también mira la base:
 * si el admin le sacó el acceso, le cambió el tipo o le reseteó el PIN (o lo
 * cambió él mismo en otro celular), la sesión deja de valer.
 */
export async function getSession(): Promise<Session> {
  const secret = process.env.APP_SECRET
  // Mismo criterio que el middleware: sin APP_SECRET no hay auth (fail-open).
  if (!secret) return { role: "admin", playerId: null, pinVersion: 0 }
  const token = (await cookies()).get(AUTH_COOKIE_NAME)?.value
  const session = await verifyToken(token, secret)
  if (!session) throw new Error("Sesión vencida: volvé a ingresar el PIN")
  if (session.role !== "admin") {
    const rows = await sql`SELECT access, pin_version FROM players WHERE id = ${session.playerId}`
    const row = rows[0] as { access: string | null; pin_version: number } | undefined
    if (!row || row.access !== session.role || row.pin_version !== session.pinVersion) {
      throw new Error("Sesión vencida: volvé a ingresar el PIN")
    }
  }
  return session
}

/** Deja la cookie de sesión en este celular (login y "Cambiar mi PIN"). */
export async function setSessionCookie(session: Session): Promise<void> {
  const secret = process.env.APP_SECRET
  if (!secret) return
  ;(await cookies()).set(AUTH_COOKIE_NAME, await makeToken(secret, session), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: AUTH_MAX_AGE_SECONDS,
    path: "/",
  })
}

/** Torneos, roster, borrar partidas registradas y usuarios. */
export async function requireAdmin(): Promise<Session> {
  const session = await getSession()
  if (session.role !== "admin") throw new Error(NO_PERMISSION)
  return session
}

/** Lo del torneo que no es administrar: verlo y cargar partidas. Admin y jugador de torneo. */
export async function requireMember(): Promise<Session> {
  const session = await getSession()
  if (session.role === "guest") throw new Error(NO_PERMISSION)
  return session
}

/** Cualquiera con sesión: sueltas, Entrenar y Truco. */
export async function requirePoker(): Promise<Session> {
  return getSession()
}

/**
 * Grabar progreso (Entrenar, Desafío, Truco): solo a nombre propio. Devuelve
 * el id de quien llama; si mandó otro, error.
 */
export async function requireSelf(playerId: string): Promise<string> {
  const session = await getSession()
  if (!session.playerId) throw new Error("Tu usuario no tiene jugador: no se puede guardar el progreso")
  if (session.playerId !== playerId) throw new Error(NO_PERMISSION)
  return session.playerId
}
