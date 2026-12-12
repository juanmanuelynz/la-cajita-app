"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { AUTH_COOKIE_NAME, hashPin, PIN_PATTERN, verifyPin, type Session } from "@/lib/auth"
import { getSession, setSessionCookie } from "@/lib/session"
import { ADMIN_PLAYER, sql } from "@/lib/sql"

export interface LoginState {
  error: string | null
  ok?: boolean
  /** Con qué app entra esta persona (la elige el admin en Usuarios). */
  homeApp?: "poker" | "truco"
}

// Pequeño delay anti-fuerza-bruta. No es protección real pero ralentiza
// intentos manuales y enmascara cualquier diff de timing residual.
const slowDown = () => new Promise((r) => setTimeout(r, 500))

/**
 * Quién es este PIN: APP_PIN es el admin (el jugador ADMIN_PLAYER); si no, el
 * jugador con acceso cuyo PIN coincide.
 */
async function sessionForPin(
  pin: string,
  secret: string,
  adminPin: string,
): Promise<{ session: Session; homeApp?: "poker" | "truco" } | null> {
  if (verifyPin(pin, adminPin)) {
    // El admin no tiene app fija: entra a la que muestre la pantalla.
    const rows = await sql`SELECT id FROM players WHERE lower(name) = lower(${ADMIN_PLAYER}) LIMIT 1`
    return { session: { role: "admin", playerId: rows[0] ? String(rows[0].id) : null, pinVersion: 0 } }
  }
  if (!PIN_PATTERN.test(pin)) return null
  const rows = await sql`
    SELECT id, access, pin_version, home_app FROM players
    WHERE pin_hash = ${await hashPin(pin, secret)} AND access IS NOT NULL
    LIMIT 1
  `
  const row = rows[0] as
    | { id: string; access: "player" | "guest"; pin_version: number; home_app: string | null }
    | undefined
  if (!row) return null
  return {
    session: { role: row.access, playerId: row.id, pinVersion: row.pin_version },
    // Sin app elegida por el admin (null), entra a la que muestre la pantalla, como siempre.
    homeApp: row.home_app === "truco" || row.home_app === "poker" ? row.home_app : undefined,
  }
}

// En éxito no redirige desde el server: devuelve ok y el cliente recarga la
// misma dirección después de la animación. La cookie ya queda seteada.
export async function login(_prevState: LoginState | null, formData: FormData): Promise<LoginState> {
  const pin = String(formData.get("pin") || "")
  const adminPin = process.env.APP_PIN
  const secret = process.env.APP_SECRET
  if (!adminPin || !secret) {
    return { error: "Auth no configurada en el servidor" }
  }
  const found = await sessionForPin(pin, secret, adminPin)
  if (!found) {
    await slowDown()
    return { error: "PIN incorrecto" }
  }
  await setSessionCookie(found.session)
  return { error: null, ok: true, homeApp: found.homeApp }
}

/**
 * Cada uno cambia su PIN (el que le dio el admin) por uno propio. Cierra sus
 * sesiones en los otros celulares y deja abierta la de este.
 */
export async function changeMyPin(current: string, next: string): Promise<{ error: string | null }> {
  const secret = process.env.APP_SECRET
  if (!secret) return { error: "Auth no configurada en el servidor" }
  const session = await getSession()
  if (session.role === "admin") return { error: "El PIN del admin se cambia en Vercel (APP_PIN)" }
  if (!PIN_PATTERN.test(next)) return { error: "El PIN nuevo tiene que tener 6 números" }
  if (next === process.env.APP_PIN) return { error: "Ese PIN no está disponible, elegí otro" }
  const ok = await sql`
    SELECT 1 FROM players WHERE id = ${session.playerId} AND pin_hash = ${await hashPin(current, secret)}
  `
  if (!ok[0]) {
    await slowDown()
    return { error: "El PIN actual no es correcto" }
  }
  let rows
  try {
    rows = await sql`
      UPDATE players SET pin_hash = ${await hashPin(next, secret)}, pin_version = pin_version + 1
      WHERE id = ${session.playerId}
      RETURNING pin_version
    `
  } catch (err) {
    if ((err as { code?: string }).code === "23505") return { error: "Ese PIN no está disponible, elegí otro" }
    throw err
  }
  await setSessionCookie({ ...session, pinVersion: Number(rows[0].pin_version) })
  return { error: null }
}

export async function logout() {
  const cookieStore = await cookies()
  cookieStore.delete(AUTH_COOKIE_NAME)
  // Vuelve a la app (sin sesión, ahí mismo se pide el PIN).
  redirect("/")
}
