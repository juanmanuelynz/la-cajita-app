// Las Server Actions de la mesa online con una base en memoria: que graben solo
// si nadie cambió la mesa, que a cada uno le llegue su vista, los permisos del
// que creó la mesa y que al cerrar sin bots se anote la suelta.
import { beforeEach, describe, expect, it, vi } from "vitest"
// vi.mock (abajo) se aplica antes que estos imports.
import * as actions from "../lib/online-actions"
import { NEXT_HAND_MS } from "../lib/poker/online"
import { legalActions } from "../lib/poker/table"

type Row = { id: string; created_by: string; state: unknown; version: number; is_open: boolean; match_id: string | null; created_at: string; updated_at: string }
const db = vi.hoisted(() => ({
  tables: new Map<string, Row>(),
  players: new Map<string, string>([
    ["11111111-1111-4111-8111-111111111111", "Ana"],
    ["22222222-2222-4222-8222-222222222222", "Beto"],
    ["33333333-3333-4333-8333-333333333333", "Cami"],
  ]),
  session: { role: "player", playerId: "11111111-1111-4111-8111-111111111111", pinVersion: 0 } as { role: string; playerId: string | null; pinVersion: number },
  matches: [] as unknown[],
  /** Antes de grabar, alguien más cambia la mesa (para probar el reintento). */
  interfere: 0,
}))

vi.mock("../lib/sql", () => ({
  sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const q = strings.join("?").replace(/\s+/g, " ").trim()
    if (q.startsWith("SELECT name FROM players")) {
      const name = db.players.get(values[0] as string)
      return name ? [{ name }] : []
    }
    if (q.startsWith("SELECT state, version, match_id FROM online_tables")) {
      const r = db.tables.get(values[0] as string)
      return r ? [structuredClone({ state: r.state, version: r.version, match_id: r.match_id })] : []
    }
    if (q.startsWith("INSERT INTO online_tables")) {
      const [id, by, state] = values as [string, string, string]
      const at = new Date(Date.now()).toISOString()
      db.tables.set(id, { id, created_by: by, state: JSON.parse(state), version: 0, is_open: true, match_id: null, created_at: at, updated_at: at })
      return []
    }
    if (q.startsWith("UPDATE online_tables SET state")) {
      const [state, id, version] = values as [string, string, number]
      const r = db.tables.get(id)!
      if (db.interfere > 0) {
        db.interfere--
        r.version++
      }
      if (r.version !== version) return []
      r.state = JSON.parse(state)
      r.version++
      r.updated_at = new Date(Date.now()).toISOString()
      return [{ version: r.version }]
    }
    if (q.startsWith("UPDATE online_tables SET is_open = FALSE")) {
      const [matchId, id] = values as [string | null, string]
      const r = db.tables.get(id)!
      r.is_open = false
      r.match_id = matchId
      return []
    }
    if (q.startsWith("SELECT t.id, t.state")) {
      return [...db.tables.values()]
        .filter((r) => r.is_open)
        .map((r) => ({
          ...r,
          state: structuredClone(r.state),
          host_name: db.players.get(r.created_by) ?? null,
          abandoned: Date.now() - Date.parse(r.updated_at) > (values[0] as number) * 3600_000,
          last_day: r.updated_at.slice(0, 10),
        }))
    }
    if (q.startsWith("DELETE FROM online_tables")) {
      const r = db.tables.get(values[0] as string)
      if (r && r.is_open && r.match_id === null) db.tables.delete(r.id)
      return []
    }
    if (q.startsWith("SELECT id FROM online_tables WHERE created_by")) {
      return [...db.tables.values()].filter((r) => r.is_open && r.created_by === values[0]).map((r) => ({ id: r.id }))
    }
    throw new Error(`Consulta no prevista en el test: ${q}`)
  },
}))
vi.mock("../lib/session", () => ({
  getSession: async () => ({ ...db.session }),
}))
vi.mock("../lib/database", () => ({
  createMatch: async (m: unknown) => {
    db.matches.push(m)
    return { id: "99999999-9999-4999-8999-999999999999" }
  },
}))

const ANA = "11111111-1111-4111-8111-111111111111"
const BETO = "22222222-2222-4222-8222-222222222222"
const CAMI = "33333333-3333-4333-8333-333333333333"
const as = (playerId: string | null, role = "player") => {
  db.session = { role, playerId, pinVersion: 0 }
}


const base = { mode: "fijo" as const, structure: "luz" as const, luz: 100, small: 100, big: 200, cajita: 2000, variants: [{ game: "holdem" as const, deck: "long" as const }] }

/** Que hable quien le toca, pasando o pagando. */
async function playOut(id: string) {
  for (let i = 0; i < 50; i++) {
    as(ANA)
    const r = await actions.getOnlineTable(id)
    const h = r.view.table?.hand
    if (!h || h.result) return r
    const seatId = r.view.table!.seats[h.toAct!].id
    as(seatId)
    const v = (await actions.getOnlineTable(id)).view
    const l = legalActions(v.table!)!
    await actions.onlineAct(id, l.canCheck ? { type: "check" } : { type: "call" }, { hand: h.number, log: h.log.length })
  }
  throw new Error("La mano no terminó")
}

beforeEach(() => {
  db.tables.clear()
  db.matches = []
  db.interfere = 0
  vi.useRealTimers()
})

describe("Mesa online: acciones del servidor", () => {
  it("crear, sentarse, ver solo las propias cartas y anotar la suelta al cerrar", async () => {
    as(ANA)
    const created = await actions.createOnlineTable({ ...base, bots: null })
    const id = created.id
    expect(created.view.table).toBeNull()
    expect(created.view.waiting).toBe(true)

    as(BETO)
    // Ya son 2, pero no arranca hasta que la arranca el que la creó.
    const sat = await actions.onlineJoin(id)
    expect(sat.view.table).toBeNull()
    expect(sat.view.started).toBe(false)
    await expect(actions.onlineStart(id)).rejects.toThrow("creó la mesa")
    as(ANA)
    await actions.onlineStart(id)
    as(BETO)
    const joined = await actions.getOnlineTable(id)
    const t = joined.view.table!
    expect(t.hand!.number).toBe(1)
    expect(joined.view.me).toBe(1)
    expect(t.hand!.deck).toEqual([])
    expect(t.hand!.players.find((p) => p.seat === 1)!.hole).toHaveLength(2)
    expect(t.hand!.players.find((p) => p.seat === 0)!.hole).toEqual([])
    // La base guarda todo (el mazo incluido).
    expect((db.tables.get(id)!.state as { table: { hand: { deck: unknown[] } } }).table.hand.deck.length).toBeGreaterThan(0)

    // Cami se sienta durante la mano: entra en la siguiente.
    as(CAMI)
    expect((await actions.onlineJoin(id)).view.waiting).toBe(true)
    // Solo el que creó la mesa la cierra.
    as(BETO)
    await expect(actions.onlineClose(id, "2026-12-17")).rejects.toThrow("creó la mesa")
    as(ANA)
    expect((await actions.onlineClose(id, "2026-12-17")).view.closing).toBe(true)
    const end = await playOut(id)
    expect(end.view.table!.hand!.result).not.toBeNull()

    // Pasa la pausa entre manos: se cierra (sin repartir otra) y se anota.
    vi.useFakeTimers({ now: Date.now() + NEXT_HAND_MS + 10, toFake: ["Date"] })
    const closed = await actions.getOnlineTable(id)
    expect(closed.view.closed).toBe(true)
    expect(closed.matchId).toBe("99999999-9999-4999-8999-999999999999")
    expect(db.matches).toHaveLength(1)
    const m = db.matches[0] as { date: string; isCasual: boolean; players: { playerId: string; moneyWon: number }[] }
    expect(m.date).toBe("2026-12-17")
    expect(m.isCasual).toBe(true)
    // Cami no llegó a jugar.
    expect(m.players.map((p) => p.playerId)).toEqual([ANA, BETO])
    expect(m.players.reduce((s, p) => s + p.moneyWon, 0)).toBe(0)
    expect(db.tables.get(id)!.is_open).toBe(false)
    expect(await actions.listOnlineTables()).toEqual([])
    // Otra consulta no la vuelve a anotar.
    await actions.getOnlineTable(id)
    expect(db.matches).toHaveLength(1)
  })

  it("con bots no se anota; los bots los maneja el que creó la mesa", async () => {
    as(ANA)
    const { id } = await actions.createOnlineTable({ ...base, bots: { level: "facil", count: 1 } })
    const list = await actions.listOnlineTables()
    expect(list[0]).toMatchObject({ hostName: "Ana", people: ["Ana"], bots: 1, mine: true, hosted: true })
    as(BETO)
    await actions.onlineJoin(id)
    await expect(actions.onlineAddBot(id, "media")).rejects.toThrow("creó la mesa")
    as(null, "admin")
    await expect(actions.onlineJoin(id)).rejects.toThrow("no tiene jugador")
    as(ANA)
    await actions.onlineAddBot(id, "dificil")
    await actions.onlineClose(id, "2026-12-17")
    vi.useFakeTimers({ now: Date.now() + 10 * 60_000, toFake: ["Date"] })
    const r = await actions.getOnlineTable(id)
    expect(r.view.closed).toBe(true)
    expect(r.matchId).toBeNull()
    expect(db.matches).toHaveLength(0)
  })

  it("si alguien cambió la mesa en el medio, vuelve a leerla y no pisa nada", async () => {
    as(ANA)
    const { id } = await actions.createOnlineTable({ ...base, bots: null })
    as(BETO)
    await actions.onlineJoin(id)
    as(ANA)
    db.interfere = 1
    const r = await actions.onlineStart(id)
    expect(r.view.table!.hand!.number).toBe(1)
    as(BETO)
    db.interfere = 10
    await expect(actions.onlineSkip(id, true)).rejects.toThrow("muy movida")
  })

  it("rechaza armados raros", async () => {
    as(ANA)
    await expect(actions.createOnlineTable({ ...base, luz: 150, bots: null })).rejects.toThrow()
    await expect(actions.createOnlineTable({ ...base, variants: [], bots: null })).rejects.toThrow()
    await expect(actions.createOnlineTable({ ...base, variants: [{ game: "manhattan", deck: "short" }], bots: null })).rejects.toThrow("Long")
    await expect(actions.onlineAct("no-es-id", { type: "check" }, { hand: 1, log: 0 })).rejects.toThrow()
  })

  it("una mesa abierta por persona: crear otra te devuelve la tuya", async () => {
    as(ANA)
    const first = await actions.createOnlineTable({ ...base, bots: null })
    const again = await actions.createOnlineTable({ ...base, bots: null })
    expect(again.id).toBe(first.id)
    expect(again.existing).toBe(true)
    expect(db.tables.size).toBe(1)
    // Otra persona sí puede crear la suya.
    as(BETO)
    expect((await actions.createOnlineTable({ ...base, bots: null })).id).not.toBe(first.id)
  })

  it("una mesa abandonada 12 horas se cierra sola y se anota", async () => {
    as(ANA)
    const { id } = await actions.createOnlineTable({ ...base, bots: null })
    as(BETO)
    await actions.onlineJoin(id)
    as(ANA)
    await actions.onlineStart(id)
    await playOut(id)
    expect(await actions.listOnlineTables()).toHaveLength(1)
    vi.useFakeTimers({ now: Date.now() + 13 * 60 * 60 * 1000, toFake: ["Date"] })
    expect(await actions.listOnlineTables()).toEqual([])
    expect(db.tables.get(id)!.is_open).toBe(false)
    expect(db.matches).toHaveLength(1)
  })

  it("elige el que reparte: elige con onlineChooseGame", async () => {
    as(ANA)
    const variants = [
      { game: "holdem" as const, deck: "long" as const },
      { game: "omaha" as const, deck: "long" as const },
    ]
    const { id } = await actions.createOnlineTable({ ...base, mode: "elige", variants, bots: null })
    as(BETO)
    await actions.onlineJoin(id)
    as(ANA)
    const r = await actions.onlineStart(id)
    const c = r.view.choosing!
    expect(c.options).toEqual(variants)
    const dealer = r.view.table!.seats[c.seat].id
    as(dealer === ANA ? BETO : ANA)
    await expect(actions.onlineChooseGame(id, variants[1])).rejects.toThrow("reparte")
    as(dealer)
    const after = await actions.onlineChooseGame(id, variants[1])
    expect(after.view.table!.hand!.variant).toEqual(variants[1])
    expect(after.view.choosing).toBeNull()
  })
  it("el admin borra una mesa (aunque nadie la pueda cerrar) y nadie más puede", async () => {
    as(ANA)
    const { id } = await actions.createOnlineTable({ ...base, bots: null })
    expect((await actions.listOnlineTables())[0].canDelete).toBe(false)
    await expect(actions.deleteOnlineTable(id)).rejects.toThrow("Solo el admin")
    // Un estado roto (no se puede avanzar ni cerrar) no impide borrarla.
    db.tables.get(id)!.state = { roto: true }
    as(CAMI, "admin")
    await actions.deleteOnlineTable(id)
    expect(db.tables.has(id)).toBe(false)
    expect(db.matches).toEqual([])
  })
})
