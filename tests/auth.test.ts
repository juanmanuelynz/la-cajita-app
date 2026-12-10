import { describe, expect, it } from "vitest"
import { hashPin, makeToken, verifyToken, type Session } from "../lib/auth"

const SECRET = "a".repeat(64)
const PLAYER = "11111111-2222-4333-8444-555555555555"
const OTHER = "99999999-2222-4333-8444-555555555555"
const player: Session = { role: "player", playerId: PLAYER, pinVersion: 3 }

describe("auth tokens por jugador", () => {
  it("devuelve rol, jugador y versión del PIN", async () => {
    expect(await verifyToken(await makeToken(SECRET, player), SECRET)).toEqual(player)
    const admin: Session = { role: "admin", playerId: null, pinVersion: 0 }
    expect(await verifyToken(await makeToken(SECRET, admin), SECRET)).toEqual(admin)
    const guest: Session = { role: "guest", playerId: OTHER, pinVersion: 1 }
    expect(await verifyToken(await makeToken(SECRET, guest), SECRET)).toEqual(guest)
  })

  it("no se puede editar rol, jugador ni versión", async () => {
    const [expiry, , id, version, sig] = (await makeToken(SECRET, player)).split(".")
    expect(await verifyToken(`${expiry}.admin.${id}.${version}.${sig}`, SECRET)).toBeNull()
    expect(await verifyToken(`${expiry}.player.${OTHER}.${version}.${sig}`, SECRET)).toBeNull()
    expect(await verifyToken(`${expiry}.player.${id}.4.${sig}`, SECRET)).toBeNull()
  })

  it("los tokens del PIN compartido de antes ya no valen", async () => {
    // Formato viejo: `${expiry}.${sig}` (admin) o `${expiry}.${rol}.${sig}`.
    const expiry = Date.now() + 1e6
    expect(await verifyToken(`${expiry}.abc`, SECRET)).toBeNull()
    expect(await verifyToken(`${expiry}.guest.abc`, SECRET)).toBeNull()
  })

  it("rechaza firma de otro secret, vencidos y vacíos", async () => {
    expect(await verifyToken(await makeToken("b".repeat(64), player), SECRET)).toBeNull()
    expect(await verifyToken(undefined, SECRET)).toBeNull()
    expect(await verifyToken("1.player.x.0.abc", SECRET)).toBeNull()
  })

  it("un jugador o invitado siempre tiene jugador", async () => {
    const token = await makeToken(SECRET, { role: "guest", playerId: null, pinVersion: 0 })
    expect(await verifyToken(token, SECRET)).toBeNull()
  })

  it("el hash del PIN depende del secret y no es el PIN", async () => {
    const h = await hashPin("123456", SECRET)
    expect(h).toBe(await hashPin("123456", SECRET))
    expect(h).not.toBe(await hashPin("123457", SECRET))
    expect(h).not.toBe(await hashPin("123456", "b".repeat(64)))
    expect(h).not.toContain("123456")
  })
})
