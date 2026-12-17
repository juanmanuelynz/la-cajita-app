"use server"

// Mesa online (docs/plan-mesa-online.md): las Server Actions. La lógica de la
// mesa está en lib/poker/online.ts; acá se lee y se graba en `online_tables`.
//
// Cada llamada lee la mesa, la avanza hasta la hora actual (bots, reloj, mano
// siguiente), aplica lo que se pidió y la graba solo si nadie la cambió en el
// medio (`version`); si alguien la cambió, vuelve a intentar. A cada uno se le
// devuelve su vista: el mazo y las cartas de los demás no salen del servidor.
//
// Permisos: cualquiera con sesión (admin, jugador o invitado) puede crear una
// mesa, mirarla y sentarse, porque termina como suelta. Agregar o sacar bots y
// cerrarla: quien la creó (o el admin).

import { randomInt, randomUUID } from "node:crypto"
import { z } from "zod"
import { createMatch } from "./database"
import { sql } from "./sql"
import { getSession } from "./session"
import {
  addBot,
  advance,
  askCajita,
  finalResults,
  join,
  newOnlineState,
  playerAct,
  removeBot,
  requestClose,
  seatLimit,
  setSkip,
  viewFor,
  type OnlinePerson,
  type OnlineState,
  type OnlineView,
} from "./poker/online"
import { DEFAULT_CONFIG, type Action, type TableConfig } from "./poker/table"
import { GAMES } from "./poker/variants"

/** Azar del servidor para mezclar (no el de Entrenar). */
const secureRng = () => randomInt(0, 2 ** 47) / 2 ** 47

const IdSchema = z.string().uuid()
const DateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const LevelSchema = z.enum(["facil", "media", "dificil"])
const Money = (max: number) => z.number().int().positive().max(max).multipleOf(DEFAULT_CONFIG.chip)

const CreateSchema = z.object({
  structure: z.enum(["luz", "ciegas"]),
  luz: Money(100_000),
  small: Money(100_000),
  big: Money(200_000),
  cajita: Money(10_000_000),
  /** Uno (fijo) o varios (se rota una vuelta de cada uno). */
  variants: z
    .array(z.object({ game: z.enum(["holdem", "omaha", "manhattan"]), deck: z.enum(["long", "short"]) }))
    .min(1)
    .max(6),
  bots: z.object({ level: LevelSchema, count: z.number().int().min(0).max(7) }).nullable(),
})
export type CreateOnlineTableInput = z.infer<typeof CreateSchema>

const ActionSchema = z.union([
  z.object({ type: z.enum(["fold", "check", "call"]) }),
  z.object({ type: z.literal("raise"), to: z.number().int().positive() }),
])
const AtSchema = z.object({ hand: z.number().int(), log: z.number().int() })

export interface OnlineResult {
  id: string
  version: number
  view: OnlineView
  /** Si se anotó como suelta al cerrar. */
  matchId: string | null
}

export interface OnlineTableSummary {
  id: string
  hostName: string
  /** Sentados y por sentarse (personas y bots). */
  people: string[]
  bots: number
  seatLimit: number
  games: string
  structure: string
  cajita: number
  /** Estás sentado (o por sentarte). */
  mine: boolean
  createdAt: string
}

/** Quién llama, como jugador de la mesa. */
async function me(): Promise<OnlinePerson & { admin: boolean }> {
  const session = await getSession()
  if (!session.playerId) throw new Error("Tu usuario no tiene jugador: no podés sentarte")
  const rows = await sql`SELECT name FROM players WHERE id = ${session.playerId}`
  const row = rows[0] as { name: string } | undefined
  if (!row) throw new Error("No se encontró tu jugador")
  return { id: session.playerId, name: row.name, admin: session.role === "admin" }
}

interface Row {
  state: OnlineState
  version: number
  match_id: string | null
}

async function load(id: string): Promise<Row> {
  const rows = await sql`SELECT state, version, match_id FROM online_tables WHERE id = ${id}`
  const row = rows[0] as Row | undefined
  if (!row) throw new Error("Esa mesa no existe")
  return row
}

/** Anota la suelta (si corresponde) y marca la mesa cerrada. */
async function finish(id: string, s: OnlineState): Promise<string | null> {
  let matchId: string | null = null
  const players = finalResults(s)
  try {
    if (players) {
      const match = await createMatch({
        date: s.closeDate ?? new Date().toISOString().slice(0, 10),
        cajiValue: s.config.cajita,
        isCasual: true,
        players,
      })
      matchId = match.id
    }
  } finally {
    // Aunque no se haya podido anotar, la mesa queda cerrada (el error se ve).
    await sql`UPDATE online_tables SET is_open = FALSE, match_id = ${matchId}, updated_at = NOW() WHERE id = ${id}`
  }
  return matchId
}

/**
 * Lee, avanza, aplica `change` y graba si cambió algo y nadie la cambió en el
 * medio. `change` puede tirar un error con el motivo (no te toca, etc.).
 */
async function withTable(
  id: string,
  who: OnlinePerson | null,
  change: (s: OnlineState, now: number) => OnlineState = (s) => s,
): Promise<OnlineResult> {
  IdSchema.parse(id)
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await load(id)
    const now = Date.now()
    let s = advance(row.state, now, secureRng)
    if (!s.closed) s = advance(change(s, now), now, secureRng)
    let version = row.version
    let matchId = row.match_id
    if (s !== row.state) {
      const saved = await sql`
        UPDATE online_tables SET state = ${JSON.stringify(s)}::jsonb, version = version + 1, updated_at = NOW()
        WHERE id = ${id} AND version = ${row.version}
        RETURNING version
      `
      if (saved.length === 0) continue // alguien la cambió: de nuevo
      version = (saved[0] as { version: number }).version
      // Solo quien la cerró anota la suelta (los demás ven la versión ya cerrada).
      if (s.closed && !row.state.closed) matchId = await finish(id, s)
    }
    return { id, version, view: viewFor(s, who?.id ?? null, now), matchId }
  }
  throw new Error("La mesa está muy movida: probá de nuevo")
}

// ── Acciones ────────────────────────────────────────────────────────────────

/** Mesas abiertas (para Partidas → Online y el aviso de arriba). */
export async function listOnlineTables(): Promise<OnlineTableSummary[]> {
  const session = await getSession()
  const rows = (await sql`
    SELECT t.id, t.state, t.created_at, p.name AS host_name
    FROM online_tables t LEFT JOIN players p ON p.id = t.created_by
    WHERE t.is_open ORDER BY t.created_at DESC LIMIT 20
  `) as { id: string; state: OnlineState; created_at: string; host_name: string | null }[]
  return rows
    .filter((r) => !r.state.closed)
    .map((r) => {
      const s = r.state
      const people = [...(s.table?.seats.filter((x) => !x.away) ?? []), ...s.joining]
      const c = s.config
      return {
        id: r.id,
        hostName: r.host_name ?? "—",
        people: people.filter((p) => !p.id.startsWith("bot:")).map((p) => p.name),
        bots: people.filter((p) => p.id.startsWith("bot:")).length,
        seatLimit: seatLimit(c),
        games: c.variants.map((v) => `${GAMES[v.game].name} ${v.deck === "short" ? "Short" : "Long"}`).join(" · "),
        structure: c.structure === "luz" ? `Luz $${c.luz}` : `Ciegas $${c.blinds.small}/$${c.blinds.big}`,
        cajita: c.cajita,
        mine: people.some((p) => p.id === session.playerId),
        createdAt: r.created_at,
      }
    })
}

export async function createOnlineTable(input: CreateOnlineTableInput): Promise<OnlineResult> {
  const v = CreateSchema.parse(input)
  const host = await me()
  const config: TableConfig = {
    ...DEFAULT_CONFIG,
    structure: v.structure,
    luz: v.luz,
    blinds: { small: v.small, big: v.big },
    cajita: v.cajita,
    variants: v.variants,
  }
  if (v.structure === "ciegas" && v.big < v.small) throw new Error("La grande no puede ser menor que la chica")
  const now = Date.now()
  const state = newOnlineState(config, host, v.bots && v.bots.count > 0 ? v.bots : null, now)
  const id = randomUUID()
  await sql`INSERT INTO online_tables (id, created_by, state) VALUES (${id}, ${host.id}, ${JSON.stringify(state)}::jsonb)`
  return withTable(id, host)
}

/** Ver la mesa (la llaman los celulares cada 1,5 s): también la hace avanzar. */
export async function getOnlineTable(id: string): Promise<OnlineResult> {
  const session = await getSession()
  return withTable(id, session.playerId ? { id: session.playerId, name: "" } : null)
}

export async function onlineJoin(id: string): Promise<OnlineResult> {
  const p = await me()
  return withTable(id, p, (s) => join(s, { id: p.id, name: p.name }))
}

/** "Me salteo" (true) / "Vuelvo" (false). */
export async function onlineSkip(id: string, skip: boolean): Promise<OnlineResult> {
  const p = await me()
  z.boolean().parse(skip)
  return withTable(id, p, (s) => setSkip(s, p.id, skip))
}

export async function onlineCajita(id: string): Promise<OnlineResult> {
  const p = await me()
  return withTable(id, p, (s) => askCajita(s, p.id))
}

export async function onlineAct(id: string, action: Action, at: { hand: number; log: number }): Promise<OnlineResult> {
  const p = await me()
  const a = ActionSchema.parse(action) as Action
  const pos = AtSchema.parse(at)
  return withTable(id, p, (s, now) => playerAct(s, p.id, a, pos, now))
}

function assertHost(s: OnlineState, p: { id: string; admin: boolean }) {
  if (s.hostId !== p.id && !p.admin) throw new Error("Eso lo hace el que creó la mesa")
}

export async function onlineAddBot(id: string, level: "facil" | "media" | "dificil"): Promise<OnlineResult> {
  const p = await me()
  const l = LevelSchema.parse(level)
  return withTable(id, p, (s) => {
    assertHost(s, p)
    return addBot(s, l)
  })
}

export async function onlineRemoveBot(id: string, botId: string): Promise<OnlineResult> {
  const p = await me()
  z.string().regex(/^bot:(facil|media|dificil):\d+$/).parse(botId)
  return withTable(id, p, (s) => {
    assertHost(s, p)
    return removeBot(s, botId)
  })
}

/** Cerrar la mesa: si hay una mano en juego, se cierra al terminarla. `localDate`: la fecha de la suelta. */
export async function onlineClose(id: string, localDate: string): Promise<OnlineResult> {
  const p = await me()
  const date = DateSchema.parse(localDate)
  return withTable(id, p, (s) => {
    assertHost(s, p)
    return requestClose(s, date)
  })
}
