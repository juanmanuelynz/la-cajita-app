// Auth helpers compatibles con Edge runtime (middleware) y Node runtime
// (server actions). Solo se usa Web Crypto API — nada de node:crypto.

export const AUTH_COOKIE_NAME = "la_cajita_auth"
export const AUTH_MAX_AGE_SECONDS = 30 * 24 * 60 * 60 // 30 días

async function hmacHex(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  )
  const sigBytes = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(payload),
  )
  return Array.from(new Uint8Array(sigBytes))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

/**
 * Cada persona entra con su propio PIN, que la identifica.
 * "admin":  APP_PIN (variable de Vercel). Ve y administra todo; es el jugador
 *           ADMIN_PLAYER (Zeta).
 * "player": jugador de torneo. Ve todo y carga partidas (del torneo y sueltas);
 *           torneos, roster, borrar partidas registradas y usuarios: solo admin.
 * "guest":  invitado (gente de afuera). Partidas sueltas y Entrenar en Poker.
 * Los tres usan Truco completo. Los PIN de "player" y "guest" los genera el
 * admin (Configuración → Usuarios) y cada uno lo puede cambiar después.
 */
export type AuthRole = "admin" | "player" | "guest"

export interface Session {
  role: AuthRole
  /** Quién es. El admin puede no tener jugador si no existe ADMIN_PLAYER en la base. */
  playerId: string | null
  /** Versión del PIN del jugador: al cambiarlo o resetearlo, las sesiones viejas dejan de valer. */
  pinVersion: number
}

const ROLES: readonly AuthRole[] = ["admin", "player", "guest"]
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// "v2" en la clave: los tokens de antes (PIN compartido del grupo) ya no
// valen, así que al publicar esto todos vuelven a entrar con su PIN.
const tokenKey = (secret: string) => `${secret}:v2`

// Formato: `${expiry}.${rol}.${playerId | "-"}.${pinVersion}.${firma}`. La
// firma cubre todo lo anterior, así que nada se puede editar.
export async function makeToken(secret: string, session: Session): Promise<string> {
  const expiry = Date.now() + AUTH_MAX_AGE_SECONDS * 1000
  const payload = `${expiry}.${session.role}.${session.playerId ?? "-"}.${session.pinVersion}`
  return `${payload}.${await hmacHex(payload, tokenKey(secret))}`
}

/** La sesión del token si la firma es válida y no venció; si no, null. */
export async function verifyToken(token: string | undefined, secret: string): Promise<Session | null> {
  if (!token) return null
  const parts = token.split(".")
  if (parts.length !== 5) return null
  const [expiryStr, role, player, versionStr, sig] = parts
  if (!ROLES.includes(role as AuthRole)) return null
  if (player !== "-" && !UUID.test(player)) return null
  if (role !== "admin" && player === "-") return null
  const payload = parts.slice(0, -1).join(".")
  if (!timingSafeEqual(sig, await hmacHex(payload, tokenKey(secret)))) return null
  const expiry = Number(expiryStr)
  const pinVersion = Number(versionStr)
  if (!Number.isFinite(expiry) || expiry < Date.now() || !Number.isInteger(pinVersion)) return null
  return { role: role as AuthRole, playerId: player === "-" ? null : player, pinVersion }
}

/**
 * Lo que se guarda del PIN de un jugador (nunca el PIN). Determinístico, así
 * el login busca al jugador directo por esto; con el secret adentro, quien vea
 * la base no puede probar los 10^6 PIN sin saber APP_SECRET.
 */
export async function hashPin(pin: string, secret: string): Promise<string> {
  return hmacHex(`pin:${pin}`, secret)
}

export const PIN_PATTERN = /^\d{6}$/

export function verifyPin(input: string, expected: string): boolean {
  return timingSafeEqual(input, expected)
}
