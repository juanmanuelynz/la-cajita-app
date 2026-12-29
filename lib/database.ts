"use server"

import { randomInt, randomUUID } from "node:crypto"
import { z } from "zod"
import type {
  Player,
  MatchWithPlayers,
  PlayerStats,
  ActiveMatch,
  Tournament,
  TrainingProgress,
  TrucoProgress,
  DailyResult,
  UserAccess,
  UserRow,
  CajitaAppName,
  UsageReport,
  AppEventKind,
  DeviceInfo,
  UserDetail,
} from "./types"
import {
  CreateActiveMatchSchema,
  CreateMatchSchema,
  DailyResultSchema,
  DateSchema,
  PlayerNameSchema,
  PointsConfigSchema,
  TournamentNameSchema,
  UpdateActiveMatchSchema,
  UuidSchema,
  TrainingAnswerSchema,
  TrucoAnswerSchema,
  PracticeHandSchema,
  type DailyResultInput,
  type TrainingAnswerInput,
  type PracticeHandInput,
  type TrucoAnswerInput,
} from "./validators"
import { POINTS_DISTRIBUTION } from "./constants"
import { rankMatchPlayers } from "./ranking"
import { buildProfiles, type PlayerProfile, type ProfileReport, type ProfileRow } from "./profiles"
import { STYLE_WINDOW, type HandGroup } from "./poker/player-type"
import { NOT_IN_USERS, sql } from "./sql"
import { getSession, requireAdmin, requireMember, requirePoker, requireSelf } from "./session"
import { hashPin, type AuthRole } from "./auth"


// ────────────────────────────────────────────────────────────────────────────
// Sesión
// ────────────────────────────────────────────────────────────────────────────
// Permisos (ver lib/auth.ts): requireAdmin = administrar (torneos, roster,
// borrar partidas registradas, usuarios); requireMember = ver el torneo y
// cargar sus partidas (admin y jugador de torneo); requirePoker = cualquiera
// con sesión (sueltas, Entrenar, Truco). Se valida acá porque el cliente
// puede llamar cualquier Server Action, aunque la UI no la muestre.

export async function getSessionRole(): Promise<AuthRole> {
  return (await getSession()).role
}

/** Quién entró (rol y jugador). Entrenar y Practicar graban a su nombre. */
export async function getMe(): Promise<{ role: AuthRole; player: Player | null }> {
  const session = await getSession()
  if (!session.playerId) return { role: session.role, player: null }
  const rows = await sql`SELECT id, name, created_at FROM players WHERE id = ${session.playerId}`
  return { role: session.role, player: (rows[0] as Player) ?? null }
}

/** El invitado solo puede tocar partidas activas que sean sueltas. */
async function assertCanUseActiveMatch(match: { is_casual?: boolean } | undefined | null) {
  await requirePoker()
  if (match && !match.is_casual) await requireMember()
}

// ────────────────────────────────────────────────────────────────────────────
// Players
// ────────────────────────────────────────────────────────────────────────────

/**
 * Jugadores de Poker: todos menos los que se anotaron desde Truco. `fixed`:
 * está o estuvo en el roster de algún torneo (el grupo).
 */
export async function getAllPlayers(): Promise<Player[]> {
  await requirePoker()
  const rows = await sql`
    SELECT p.id, p.name, p.created_at,
      EXISTS (SELECT 1 FROM tournament_players tp WHERE tp.player_id = p.id) AS fixed
    FROM players p
    WHERE NOT p.truco_only
    ORDER BY p.name
  `
  return rows as Player[]
}

export async function createPlayer(
  name: string,
  tournamentId?: string,
): Promise<Player> {
  await requirePoker()
  const parsed = PlayerNameSchema.parse(name)
  // Sumarlo al roster desde una partida del torneo ("+ Crear nuevo jugador")
  // es cargar la partida: admin y jugador de torneo. Crearlo solo (para una
  // suelta) lo puede hacer el invitado.
  if (tournamentId) await requireMember()
  // UPSERT por nombre: si ya existe, devolvemos ese jugador. Si era solo de
  // Truco, pasa a ser también de Poker (ahora juega o entrena poker).
  // Si se pasa tournamentId, lo agregamos al roster del torneo en la misma
  // transacción HTTP — así "+ Crear nuevo jugador" desde una partida activa
  // queda visible en el dropdown sin tener que refrescar a mano.
  if (tournamentId) {
    const parsedTournament = UuidSchema.parse(tournamentId)
    const tx = (await sql.transaction([
      sql`
        INSERT INTO players (name) VALUES (${parsed})
        ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name, truco_only = false
        RETURNING id, name, created_at
      `,
      sql`
        INSERT INTO tournament_players (tournament_id, player_id)
        SELECT ${parsedTournament}, id FROM players WHERE name = ${parsed}
        ON CONFLICT DO NOTHING
      `,
    ])) as Array<Array<Record<string, unknown>>>
    return tx[0][0] as unknown as Player
  }
  const rows = await sql`
    INSERT INTO players (name) VALUES (${parsed})
    ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name, truco_only = false
    RETURNING id, name, created_at
  `
  return rows[0] as Player
}

export async function getPlayerByName(name: string): Promise<Player | null> {
  await requireAdmin()
  const parsed = PlayerNameSchema.parse(name)
  const rows = await sql`
    SELECT id, name, created_at FROM players WHERE name = ${parsed} LIMIT 1
  `
  return (rows[0] as Player) ?? null
}

export async function getTournamentRoster(
  tournamentId: string,
): Promise<Player[]> {
  await requireMember()
  const parsed = UuidSchema.parse(tournamentId)
  const rows = await sql`
    SELECT p.id, p.name, p.created_at
    FROM tournament_players tp
    JOIN players p ON p.id = tp.player_id
    WHERE tp.tournament_id = ${parsed}
    ORDER BY p.name
  `
  return rows as Player[]
}

export async function addPlayerToTournament(
  tournamentId: string,
  playerId: string,
): Promise<void> {
  await requireAdmin()
  const parsedTournament = UuidSchema.parse(tournamentId)
  const parsedPlayer = UuidSchema.parse(playerId)
  await sql`
    INSERT INTO tournament_players (tournament_id, player_id)
    VALUES (${parsedTournament}, ${parsedPlayer})
    ON CONFLICT DO NOTHING
  `
}

export async function removePlayerFromTournament(
  tournamentId: string,
  playerId: string,
): Promise<void> {
  await requireAdmin()
  const parsedTournament = UuidSchema.parse(tournamentId)
  const parsedPlayer = UuidSchema.parse(playerId)
  await sql`
    DELETE FROM tournament_players
    WHERE tournament_id = ${parsedTournament} AND player_id = ${parsedPlayer}
  `
}

// ────────────────────────────────────────────────────────────────────────────
// Tournaments
// ────────────────────────────────────────────────────────────────────────────

export async function getTournaments(): Promise<Tournament[]> {
  await requireMember()
  const rows = await sql`
    SELECT * FROM tournaments ORDER BY created_at DESC
  `
  return rows as Tournament[]
}

export async function getTournamentById(id: string): Promise<Tournament | null> {
  await requireMember()
  const parsed = UuidSchema.parse(id)
  const rows = await sql`SELECT * FROM tournaments WHERE id = ${parsed} LIMIT 1`
  return (rows[0] as Tournament) ?? null
}

export async function createTournament(
  name: string,
  pointsConfig?: number[],
  rosterIds?: string[],
): Promise<Tournament> {
  await requireAdmin()
  const parsedName = TournamentNameSchema.parse(name)
  const parsedConfig = PointsConfigSchema.parse(
    pointsConfig ?? POINTS_DISTRIBUTION,
  )
  const parsedRoster = (rosterIds ?? []).map((id) => UuidSchema.parse(id))

  const insertedRows = await sql`
    INSERT INTO tournaments (name, points_config)
    VALUES (${parsedName}, ${JSON.stringify(parsedConfig)}::jsonb)
    RETURNING *
  `
  const tournament = insertedRows[0] as Tournament

  if (parsedRoster.length > 0) {
    // Sembrar el roster inicial. Si falla, el torneo queda creado sin roster
    // y el usuario puede agregar jugadores desde la UI de gestión.
    await sql`
      INSERT INTO tournament_players (tournament_id, player_id)
      SELECT ${tournament.id}, unnest(${parsedRoster}::uuid[])
      ON CONFLICT DO NOTHING
    `
  }

  return tournament
}

export async function closeTournament(id: string): Promise<void> {
  await requireAdmin()
  const parsed = UuidSchema.parse(id)
  await sql`UPDATE tournaments SET closed_at = NOW() WHERE id = ${parsed}`
}

// ────────────────────────────────────────────────────────────────────────────
// Matches
// ────────────────────────────────────────────────────────────────────────────

export async function getAllMatches(tournamentId: string): Promise<MatchWithPlayers[]> {
  await requireMember()
  const parsed = UuidSchema.parse(tournamentId)
  // Las sueltas no son del torneo: van aparte (getCasualMatches).
  const rows = await sql`
    SELECT
      m.id,
      m.date,
      m.caji_value,
      m.total_money,
      m.player_count,
      m.is_casual,
      m.created_at,
      COALESCE(
        json_agg(
          json_build_object(
            'id', mp.id,
            'match_id', mp.match_id,
            'player_id', mp.player_id,
            'cajitas', mp.cajitas,
            'final_chips', mp.final_chips,
            'money_won', mp.money_won,
            'position', mp.position,
            'points', mp.points,
            'tie_break', mp.tie_break,
            'created_at', mp.created_at,
            'players', json_build_object('id', p.id, 'name', p.name, 'created_at', p.created_at)
          )
          ORDER BY mp.position ASC
        ) FILTER (WHERE mp.id IS NOT NULL),
        '[]'::json
      ) AS match_players
    FROM matches m
    LEFT JOIN match_players mp ON mp.match_id = m.id
    LEFT JOIN players p ON p.id = mp.player_id
    WHERE m.tournament_id = ${parsed} AND NOT m.is_casual
    GROUP BY m.id
    ORDER BY m.date DESC
  `
  return rows as MatchWithPlayers[]
}

/** Todas las partidas sueltas registradas, de cualquier torneo o de ninguno. */
export async function getCasualMatches(): Promise<MatchWithPlayers[]> {
  await requirePoker()
  const rows = await sql`
    SELECT
      m.id,
      m.date,
      m.caji_value,
      m.total_money,
      m.player_count,
      m.is_casual,
      m.created_at,
      EXISTS (SELECT 1 FROM online_tables o WHERE o.match_id = m.id) AS is_online,
      COALESCE(
        json_agg(
          json_build_object(
            'id', mp.id,
            'match_id', mp.match_id,
            'player_id', mp.player_id,
            'cajitas', mp.cajitas,
            'final_chips', mp.final_chips,
            'money_won', mp.money_won,
            'position', mp.position,
            'points', mp.points,
            'tie_break', mp.tie_break,
            'created_at', mp.created_at,
            'players', json_build_object('id', p.id, 'name', p.name, 'created_at', p.created_at)
          )
          ORDER BY mp.position ASC
        ) FILTER (WHERE mp.id IS NOT NULL),
        '[]'::json
      ) AS match_players
    FROM matches m
    LEFT JOIN match_players mp ON mp.match_id = m.id
    LEFT JOIN players p ON p.id = mp.player_id
    WHERE m.is_casual
    GROUP BY m.id
    ORDER BY m.date DESC, m.created_at DESC
  `
  return rows as MatchWithPlayers[]
}

export async function createMatch(matchData: {
  date: string
  cajiValue: number
  /** Obligatorio salvo en las sueltas, que no pertenecen a ningún torneo. */
  tournamentId?: string | null
  isCasual?: boolean
  players: Array<{
    playerId?: string
    name: string
    cajitas: number
    finalChips: number
    moneyWon: number
    tieBreak?: number
  }>
}): Promise<MatchWithPlayers> {
  const validated = CreateMatchSchema.parse(matchData)
  await requirePoker()
  if (!validated.isCasual) await requireMember()
  // Las sueltas no cuelgan de un torneo (ni reparten puntos).
  const tournamentId = validated.isCasual ? null : validated.tournamentId!

  // Ranking determinístico delegado a lib/ranking (testeable sin DB).
  const sortedPlayers = rankMatchPlayers(validated.players).map((r) => ({
    ...r.player,
    tieBreak: r.tieBreak,
  }))

  // Round-trip 1: leer points_config + resolver todos los jugadores en una
  // sola transacción HTTP. Cada jugador: lookup por id si vino playerId,
  // upsert por nombre si no (path legacy; ya no se ejercita en la práctica
  // porque todos los drafts modernos traen playerId).
  const resolveQueries = sortedPlayers.map((p) =>
    p.playerId
      ? sql`SELECT id, name, created_at FROM players WHERE id = ${p.playerId} LIMIT 1`
      : sql`
          INSERT INTO players (name) VALUES (${p.name})
          ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
          RETURNING id, name, created_at
        `,
  )
  const resolveTx = (await sql.transaction([
    tournamentId
      ? sql`SELECT points_config FROM tournaments WHERE id = ${tournamentId} LIMIT 1`
      : sql`SELECT NULL AS points_config`,
    ...resolveQueries,
  ])) as Array<Array<Record<string, unknown>>>

  const tournamentRow = resolveTx[0][0] as { points_config: unknown } | undefined
  if (tournamentId && !tournamentRow) {
    throw new Error(`Torneo ${tournamentId} no encontrado`)
  }
  const pointsConfig = PointsConfigSchema.parse(
    Array.isArray(tournamentRow?.points_config)
      ? tournamentRow.points_config
      : POINTS_DISTRIBUTION,
  )

  const resolvedPlayers = sortedPlayers.map((p, i) => {
    const row = resolveTx[i + 1][0] as unknown as Player | undefined
    if (!row) throw new Error(`Jugador ${p.playerId ?? p.name} no encontrado`)
    return { ...p, dbPlayer: row }
  })

  const totalMoney = validated.players.reduce(
    (sum, p) => sum + p.cajitas * validated.cajiValue,
    0,
  )

  // Round-trip 2: insertar matches + N match_players atómicamente.
  // UUID generado en cliente para poder referenciarlo dentro de la transacción.
  const matchId = randomUUID()

  const matchInsert = sql`
    INSERT INTO matches
      (id, date, caji_value, total_money, player_count, tournament_id, is_casual)
    VALUES (
      ${matchId},
      ${validated.date},
      ${validated.cajiValue},
      ${totalMoney},
      ${validated.players.length},
      ${tournamentId},
      ${validated.isCasual}
    )
    RETURNING *
  `

  const mpInserts = resolvedPlayers.map((p, position) => {
    // Las sueltas guardan la posición (para el podio) pero no reparten puntos.
    const points = validated.isCasual ? 0 : (pointsConfig[position] ?? 0)
    return sql`
      INSERT INTO match_players
        (match_id, player_id, cajitas, final_chips, money_won, position, points, tie_break)
      VALUES (
        ${matchId},
        ${p.dbPlayer.id},
        ${p.cajitas},
        ${p.finalChips},
        ${p.moneyWon},
        ${position + 1},
        ${points},
        ${p.tieBreak}
      )
      RETURNING *
    `
  })

  const insertTx = (await sql.transaction([
    matchInsert,
    ...mpInserts,
  ])) as Array<Array<Record<string, unknown>>>
  const match = insertTx[0][0]
  const matchPlayers = insertTx.slice(1).map((rows, i) => ({
    ...rows[0],
    players: resolvedPlayers[i].dbPlayer,
  }))

  return { ...match, match_players: matchPlayers } as MatchWithPlayers
}

export async function deleteMatch(matchId: string): Promise<void> {
  await requireAdmin()
  const parsed = UuidSchema.parse(matchId)
  await sql`DELETE FROM matches WHERE id = ${parsed}`
}

// ────────────────────────────────────────────────────────────────────────────
// Statistics
// ────────────────────────────────────────────────────────────────────────────

export async function getPlayerStats(tournamentId: string): Promise<PlayerStats[]> {
  await requireMember()
  const parsed = UuidSchema.parse(tournamentId)
  const rows = await sql`
    SELECT
      p.id,
      p.name,
      COALESCE(SUM(mp.points), 0)::int    AS points,
      COUNT(mp.id)::int                   AS matches,
      COALESCE(SUM(mp.cajitas), 0)::int   AS cajitas,
      COALESCE(SUM(mp.money_won), 0)::int AS money_won
    FROM match_players mp
    JOIN players p ON p.id = mp.player_id
    JOIN matches m ON m.id = mp.match_id
    WHERE m.tournament_id = ${parsed} AND NOT m.is_casual
    GROUP BY p.id, p.name
    ORDER BY points DESC
  `
  type StatsRow = {
    id: string
    name: string
    points: number
    matches: number
    cajitas: number
    money_won: number
  }
  return (rows as StatsRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    points: Number(r.points) || 0,
    matches: Number(r.matches) || 0,
    cajitas: Number(r.cajitas) || 0,
    moneyWon: Number(r.money_won) || 0,
    averagePerMatch:
      Number(r.matches) > 0 ? Number(r.money_won) / Number(r.matches) : 0,
  }))
}

export async function getAllTimeStats(): Promise<PlayerStats[]> {
  await requireMember()
  const rows = await sql`
    SELECT
      p.id,
      p.name,
      COALESCE(SUM(mp.points), 0)::int    AS points,
      COUNT(mp.id)::int                   AS matches,
      COALESCE(SUM(mp.cajitas), 0)::int   AS cajitas,
      COALESCE(SUM(mp.money_won), 0)::int AS money_won,
      COUNT(DISTINCT m.tournament_id)::int AS tournaments
    FROM match_players mp
    JOIN players p ON p.id = mp.player_id
    JOIN matches m ON m.id = mp.match_id
    WHERE NOT m.is_casual
    GROUP BY p.id, p.name
    ORDER BY points DESC
  `
  type StatsRow = {
    id: string
    name: string
    points: number
    matches: number
    cajitas: number
    money_won: number
    tournaments: number
  }
  return (rows as StatsRow[]).map((r) => ({
    id: r.id,
    name: r.name,
    points: Number(r.points) || 0,
    matches: Number(r.matches) || 0,
    cajitas: Number(r.cajitas) || 0,
    moneyWon: Number(r.money_won) || 0,
    averagePerMatch:
      Number(r.matches) > 0 ? Number(r.money_won) / Number(r.matches) : 0,
    tournaments: Number(r.tournaments) || 0,
  }))
}

/** Perfiles de estilo con todos los torneos (lib/profiles.ts): los de todos, solo el admin. */
export async function getPlayerProfiles(): Promise<ProfileReport> {
  await requireAdmin()
  return tournamentProfiles()
}

// Sin export: devuelve los de todos y no mira quién llama.
async function tournamentProfiles(): Promise<ProfileReport> {
  const rows = await sql`
    SELECT m.id AS match_id, m.date::text AS date, m.caji_value, p.id AS player_id, p.name,
           mp.cajitas, mp.money_won, mp.position
    FROM match_players mp
    JOIN players p ON p.id = mp.player_id
    JOIN matches m ON m.id = mp.match_id
    WHERE NOT m.is_casual
    ORDER BY m.date, m.created_at, m.id
  `
  return buildProfiles(
    (rows as ProfileRow[]).map((r) => ({
      ...r,
      caji_value: Number(r.caji_value) || 0,
      cajitas: Number(r.cajitas) || 0,
      money_won: Number(r.money_won) || 0,
      position: Number(r.position) || 0,
    })),
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Active matches
// ────────────────────────────────────────────────────────────────────────────

export async function getAllActiveMatches(tournamentId: string): Promise<ActiveMatch[]> {
  await requireMember()
  const parsed = UuidSchema.parse(tournamentId)
  const rows = await sql`
    SELECT * FROM active_matches
    WHERE tournament_id = ${parsed} AND NOT is_casual
    ORDER BY created_at DESC
  `
  return rows as ActiveMatch[]
}

/** Sueltas en curso (no dependen del torneo). */
export async function getCasualActiveMatches(): Promise<ActiveMatch[]> {
  await requirePoker()
  const rows = await sql`
    SELECT * FROM active_matches
    WHERE is_casual
    ORDER BY created_at DESC
  `
  return rows as ActiveMatch[]
}

export async function getActiveMatchById(matchId: string): Promise<ActiveMatch | null> {
  const parsed = UuidSchema.parse(matchId)
  const rows = await sql`
    SELECT * FROM active_matches WHERE id = ${parsed} LIMIT 1
  `
  const match = (rows[0] as ActiveMatch) ?? null
  await assertCanUseActiveMatch(match)
  return match
}

export async function createActiveMatch(matchData: {
  /** Opcional: el id que generó el celular (partida creada sin señal). Si ya existe, se actualiza. */
  id?: string
  date: string
  cajiValue: number
  playerCount: number
  /** Obligatorio salvo en las sueltas, que no pertenecen a ningún torneo. */
  tournamentId?: string | null
  isCasual?: boolean
  players: Array<{
    playerId?: string
    name: string
    cajitas: number
    finalChips: number
    moneyWon: number
    tieBreak?: number
  }>
}): Promise<ActiveMatch> {
  const validated = CreateActiveMatchSchema.parse(matchData)
  await requirePoker()
  if (!validated.isCasual) await requireMember()
  // No persistimos tieBreak en active_matches: el orden de carga se infiere
  // del orden del array y se materializa como tie_break entero en createMatch.
  const playersClean = validated.players.map(({ tieBreak: _omit, ...rest }) => rest)

  // Reintento de una partida creada sin señal que ya llegó: se actualiza (con los mismos permisos que al editarla).
  if (validated.id) {
    const existing = await getActiveMatchRow(validated.id)
    if (existing) {
      await assertCanUseActiveMatch(existing)
      return updateActiveMatch(validated.id, {
        date: validated.date,
        cajiValue: validated.cajiValue,
        playerCount: validated.playerCount,
        players: validated.players,
      })
    }
  }

  const rows = await sql`
    INSERT INTO active_matches
      (id, date, caji_value, player_count, tournament_id, is_casual, players)
    VALUES (
      COALESCE(${validated.id ?? null}::uuid, gen_random_uuid()),
      ${validated.date},
      ${validated.cajiValue},
      ${validated.playerCount},
      ${validated.isCasual ? null : validated.tournamentId!},
      ${validated.isCasual},
      ${JSON.stringify(playersClean)}::jsonb
    )
    RETURNING *
  `
  return rows[0] as ActiveMatch
}

export async function updateActiveMatch(
  matchId: string,
  matchData: {
    date: string
    cajiValue: number
    playerCount: number
    players: Array<{
      playerId?: string
      name: string
      cajitas: number
      finalChips: number
      moneyWon: number
      tieBreak?: number
    }>
  },
): Promise<ActiveMatch> {
  const parsedId = UuidSchema.parse(matchId)
  const validated = UpdateActiveMatchSchema.parse(matchData)
  await assertCanUseActiveMatch(await getActiveMatchRow(parsedId))
  // Mismo razonamiento que en createActiveMatch: el orden del array es la
  // única fuente de verdad para desempates; tieBreak no se persiste acá.
  const playersClean = validated.players.map(({ tieBreak: _omit, ...rest }) => rest)

  const rows = await sql`
    UPDATE active_matches
    SET date = ${validated.date},
        caji_value = ${validated.cajiValue},
        player_count = ${validated.playerCount},
        players = ${JSON.stringify(playersClean)}::jsonb,
        updated_at = NOW()
    WHERE id = ${parsedId}
    RETURNING *
  `
  return rows[0] as ActiveMatch
}

/** Lee la partida activa sin chequear permisos (uso interno). */
async function getActiveMatchRow(id: string): Promise<ActiveMatch | undefined> {
  const rows = await sql`SELECT * FROM active_matches WHERE id = ${id} LIMIT 1`
  return rows[0] as ActiveMatch | undefined
}

export async function deleteActiveMatch(matchId: string): Promise<void> {
  const parsed = UuidSchema.parse(matchId)
  await assertCanUseActiveMatch(await getActiveMatchRow(parsed))
  await sql`DELETE FROM active_matches WHERE id = ${parsed}`
}

export async function registerActiveMatch(matchId: string): Promise<MatchWithPlayers> {
  const parsed = UuidSchema.parse(matchId)
  const activeMatch = await getActiveMatchRow(parsed)
  if (!activeMatch) throw new Error(`Active match ${parsed} not found`)
  await assertCanUseActiveMatch(activeMatch)

  const realMatch = await createMatch({
    date: activeMatch.date,
    cajiValue: activeMatch.caji_value,
    tournamentId: activeMatch.tournament_id,
    isCasual: activeMatch.is_casual ?? false,
    players: activeMatch.players,
  })

  await deleteActiveMatch(parsed)
  return realMatch
}


// ────────────────────────────────────────────────────────────────────────────
// Entrenar: progreso y Desafío del día
// ────────────────────────────────────────────────────────────────────────────

export async function recordTrainingAnswer(input: TrainingAnswerInput): Promise<void> {
  const a = TrainingAnswerSchema.parse(input)
  await requireSelf(a.playerId)
  await sql`
    INSERT INTO training_answers (player_id, drill, game, deck, correct, local_date, street, seat)
    VALUES (${a.playerId}, ${a.drill}, ${a.game}, ${a.deck}, ${a.correct}, ${a.localDate}, ${a.street ?? null}, ${a.seat ?? null})
  `
}

/** Una mano terminada de la Mesa de práctica. Repetir el mismo id no la duplica. */
export async function recordPracticeHand(input: PracticeHandInput): Promise<void> {
  const h = PracticeHandSchema.parse(input)
  await requireSelf(h.playerId)
  await sql`
    INSERT INTO practice_hands (id, player_id, kind, game, deck, players, played, raises, calls,
                                judged_calls, bad_calls, judged_folds, bad_folds, local_date)
    VALUES (${h.id}, ${h.playerId}, ${h.kind}, ${h.game}, ${h.deck}, ${h.players}, ${h.played}, ${h.raises}, ${h.calls},
            ${h.judgedCalls}, ${h.badCalls}, ${h.judgedFolds}, ${h.badFolds}, ${h.localDate})
    ON CONFLICT (id) DO NOTHING
  `
}

/**
 * "Qué jugador sos" de quien llama: sus últimas manos de la Mesa de práctica y
 * su perfil de los torneos (solo el suyo; el invitado no ve nada del torneo).
 */
export async function getMyStyle(): Promise<{ groups: HandGroup[]; tour: PlayerProfile | null }> {
  const session = await requirePoker()
  const id = session.playerId
  if (!id) return { groups: [], tour: null }
  const [rows, report] = await Promise.all([
    sql`
      SELECT kind, game, deck, players, COUNT(*)::int AS hands,
             COUNT(*) FILTER (WHERE played)::int AS played, COUNT(*) FILTER (WHERE NOT played)::int AS "left",
             SUM(raises)::int AS raises, SUM(calls)::int AS calls,
             SUM(judged_calls)::int AS "judgedCalls", SUM(bad_calls)::int AS "badCalls",
             SUM(judged_folds)::int AS "judgedFolds", SUM(bad_folds)::int AS "badFolds"
      FROM (SELECT * FROM practice_hands WHERE player_id = ${id} ORDER BY created_at DESC LIMIT ${STYLE_WINDOW}) h
      GROUP BY kind, game, deck, players
    `,
    session.role === "guest" ? null : tournamentProfiles(),
  ])
  return { groups: rows as HandGroup[], tour: report?.profiles.find((p) => p.id === id) ?? null }
}

export async function getTrainingProgress(playerId: string, today: string): Promise<TrainingProgress> {
  await requirePoker()
  const id = UuidSchema.parse(playerId)
  const day = DateSchema.parse(today)
  const [drills, variants, combos, streets, seats, weeks, days, todayRows, handRows] = (await sql.transaction([
    sql`
      SELECT drill AS key, COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM training_answers WHERE player_id = ${id} GROUP BY drill
    `,
    sql`
      SELECT game || ':' || deck AS key, COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM training_answers WHERE player_id = ${id} GROUP BY game, deck
    `,
    sql`
      SELECT drill || ':' || game || ':' || deck AS key, COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM training_answers WHERE player_id = ${id} GROUP BY drill, game, deck
    `,
    // Calle: la guardada o, en las respuestas viejas, la de los ejercicios de calle fija
    // (FIXED_STREET en lib/poker/training.ts). Outs y ¿Call o fold? viejos quedan afuera.
    sql`
      SELECT key, COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM (
        SELECT correct, COALESCE(street, CASE drill
          WHEN 'usable' THEN 'river' WHEN 'whoWins' THEN 'river' WHEN 'gto' THEN 'river'
          WHEN 'compare' THEN 'preflop' WHEN 'preflop' THEN 'preflop' WHEN 'luz' THEN 'preflop'
        END) AS key
        FROM training_answers WHERE player_id = ${id}
      ) t
      WHERE key IS NOT NULL GROUP BY key
    `,
    sql`
      SELECT seat AS key, COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM training_answers WHERE player_id = ${id} AND seat IS NOT NULL GROUP BY seat
    `,
    // Últimas 8 semanas (lunes a domingo, por la fecha del celular).
    sql`
      SELECT date_trunc('week', local_date)::date::text AS key,
        COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM training_answers
      WHERE player_id = ${id} AND local_date > ${day}::date - 56
      GROUP BY 1 ORDER BY 1
    `,
    sql`
      SELECT local_date::text AS day FROM training_answers WHERE player_id = ${id}
      UNION
      SELECT local_date::text FROM practice_hands
      WHERE player_id = ${id} AND (played OR judged_calls + judged_folds > 0)
      ORDER BY day DESC LIMIT 400
    `,
    sql`
      SELECT COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM training_answers WHERE player_id = ${id} AND local_date = ${day}
    `,
    // Manos que suman a la meta: la misma cuenta que handCounts (lib/poker/daily-goal.ts).
    sql`
      SELECT COUNT(*)::int AS total FROM practice_hands
      WHERE player_id = ${id} AND local_date = ${day} AND (played OR judged_calls + judged_folds > 0)
    `,
  ])) as Array<Array<Record<string, unknown>>>

  const toMap = (rows: Array<Record<string, unknown>>) =>
    Object.fromEntries(rows.map((r) => [String(r.key), { right: Number(r.right), total: Number(r.total) }]))
  return {
    byDrill: toMap(drills),
    byVariant: toMap(variants),
    byDrillVariant: toMap(combos),
    byStreet: toMap(streets),
    bySeat: toMap(seats),
    byWeek: weeks.map((r) => ({ week: String(r.key), right: Number(r.right), total: Number(r.total) })),
    days: days.map((r) => String(r.day)),
    today: { right: Number(todayRows[0]?.right ?? 0), total: Number(todayRows[0]?.total ?? 0) },
    handsToday: Number(handRows[0]?.total ?? 0),
  }
}

/** Guarda el resultado del Desafío del día. Un solo intento por día: si ya había uno, queda el primero. */
export async function submitDailyResult(input: DailyResultInput): Promise<void> {
  const r = DailyResultSchema.parse(input)
  await requireSelf(r.playerId)
  await sql`
    INSERT INTO training_daily (player_id, challenge_date, score, total)
    VALUES (${r.playerId}, ${r.date}, ${r.score}, ${r.total})
    ON CONFLICT (player_id, challenge_date) DO NOTHING
  `
}

export async function getDailyLeaderboard(date: string): Promise<DailyResult[]> {
  await requirePoker()
  const day = DateSchema.parse(date)
  const rows = await sql`
    SELECT d.player_id, p.name, d.score, d.total
    FROM training_daily d JOIN players p ON p.id = d.player_id
    WHERE d.challenge_date = ${day}
    ORDER BY d.score DESC, d.created_at ASC
  `
  return rows as DailyResult[]
}

// ────────────────────────────────────────────────────────────────────────────
// La Cajita Truco: progreso de Practicar (aparte del Entrenar de poker).
// Todos los roles; cada uno graba a su nombre.
// ────────────────────────────────────────────────────────────────────────────

export async function recordTrucoAnswer(input: TrucoAnswerInput): Promise<void> {
  const a = TrucoAnswerSchema.parse(input)
  await requireSelf(a.playerId)
  await sql`
    INSERT INTO truco_answers (player_id, quiz, correct, local_date)
    VALUES (${a.playerId}, ${a.quiz}, ${a.correct}, ${a.localDate})
  `
}

export async function getTrucoProgress(playerId: string, today: string): Promise<TrucoProgress> {
  const id = UuidSchema.parse(playerId)
  const day = DateSchema.parse(today)
  await requirePoker()
  const [quizzes, days, todayRows] = (await sql.transaction([
    sql`
      SELECT quiz AS key, COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM truco_answers WHERE player_id = ${id} GROUP BY quiz
    `,
    sql`
      SELECT DISTINCT local_date::text AS day FROM truco_answers
      WHERE player_id = ${id} ORDER BY day DESC LIMIT 400
    `,
    sql`
      SELECT COUNT(*) FILTER (WHERE correct)::int AS right, COUNT(*)::int AS total
      FROM truco_answers WHERE player_id = ${id} AND local_date = ${day}
    `,
  ])) as Array<Array<Record<string, unknown>>>
  return {
    byQuiz: Object.fromEntries(quizzes.map((r) => [String(r.key), { right: Number(r.right), total: Number(r.total) }])),
    days: days.map((r) => String(r.day)),
    today: { right: Number(todayRows[0]?.right ?? 0), total: Number(todayRows[0]?.total ?? 0) },
  }
}


// ────────────────────────────────────────────────────────────────────────────
// Usuarios: cada jugador entra con su PIN (solo admin los administra)
// ────────────────────────────────────────────────────────────────────────────

const AccessSchema = z.enum(["player", "guest"]).nullable()
const AppNameSchema = z.enum(["poker", "truco"])

function newPin(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0")
}

/**
 * Le pone un PIN nuevo al jugador (6 dígitos al azar, distinto de APP_PIN y
 * de los demás) y sube su versión, así se cierran sus sesiones abiertas.
 * Devuelve el PIN: es la única vez que se puede ver.
 */
async function assignRandomPin(playerId: string): Promise<string> {
  const secret = process.env.APP_SECRET
  if (!secret) throw new Error("Auth no configurada en el servidor")
  for (let attempt = 0; attempt < 10; attempt++) {
    const pin = newPin()
    if (pin === process.env.APP_PIN) continue
    try {
      await sql`
        UPDATE players SET pin_hash = ${await hashPin(pin, secret)}, pin_version = pin_version + 1
        WHERE id = ${playerId}
      `
      return pin
    } catch (err) {
      // Otro jugador ya tiene ese PIN (índice único): probar otro.
      if ((err as { code?: string }).code !== "23505") throw err
    }
  }
  throw new Error("No se pudo generar un PIN, probá de nuevo")
}

export async function getUsers(): Promise<UserRow[]> {
  await requireAdmin()
  const rows = await sql`
    SELECT p.id, p.name, p.access, p.pin_hash IS NOT NULL AS has_pin, p.truco_only, p.home_app,
      EXISTS (SELECT 1 FROM tournament_players tp WHERE tp.player_id = p.id) AS fixed
    FROM players p
    WHERE lower(trim(p.name)) <> ALL(${NOT_IN_USERS})
    ORDER BY p.name
  `
  return rows as UserRow[]
}

/**
 * Da acceso a un jugador (existente o nuevo, por nombre) con un PIN nuevo.
 * Si se anotó desde Truco pasa a verse también en Poker (los invitados juegan
 * sueltas y entrenan). Devuelve el PIN para pasárselo.
 */
export async function createUser(
  name: string,
  access: UserAccess,
  homeApp: CajitaAppName = "poker",
): Promise<{ user: UserRow; pin: string }> {
  await requireAdmin()
  const parsed = PlayerNameSchema.parse(name)
  const parsedAccess = AccessSchema.parse(access)
  const parsedHome = AppNameSchema.parse(homeApp)
  if (!parsedAccess) throw new Error("Elegí el tipo de usuario")
  if (NOT_IN_USERS.includes(parsed.trim().toLowerCase())) throw new Error("Ese nombre no se puede usar")
  const rows = await sql`
    INSERT INTO players (name, access, home_app) VALUES (${parsed}, ${parsedAccess}, ${parsedHome})
    ON CONFLICT (name) DO UPDATE SET access = EXCLUDED.access, truco_only = false, home_app = EXCLUDED.home_app
    RETURNING id
  `
  const id = String(rows[0].id)
  const pin = await assignRandomPin(id)
  const user = (await getUsers()).find((u) => u.id === id)!
  return { user, pin }
}

/** Cambiar el tipo de usuario, o sacarle el acceso (null). Cierra sus sesiones. */
export async function setUserAccess(playerId: string, access: UserAccess | null): Promise<void> {
  await requireAdmin()
  const id = UuidSchema.parse(playerId)
  const parsedAccess = AccessSchema.parse(access)
  await sql`
    UPDATE players
    SET access = ${parsedAccess}, pin_version = pin_version + 1,
      truco_only = CASE WHEN ${parsedAccess}::text IS NULL THEN truco_only ELSE false END
    WHERE id = ${id}
  `
}

/** Con qué app entra al poner su PIN (Poker o Truco). No cierra sus sesiones. */
export async function setUserHomeApp(playerId: string, app: CajitaAppName): Promise<void> {
  await requireAdmin()
  const id = UuidSchema.parse(playerId)
  const parsed = AppNameSchema.parse(app)
  await sql`UPDATE players SET home_app = ${parsed} WHERE id = ${id}`
}

/** PIN nuevo para un usuario (lo perdió o hay que cambiarlo). Cierra sus sesiones. */
export async function resetUserPin(playerId: string): Promise<string> {
  await requireAdmin()
  const id = UuidSchema.parse(playerId)
  const rows = await sql`SELECT access FROM players WHERE id = ${id}`
  if (!rows[0]?.access) throw new Error("Ese jugador no tiene acceso")
  return assignRandomPin(id)
}

// ────────────────────────────────────────────────────────────────────────────
// Uso de la app: quién entra y cuánto (solo admin lo ve)
// ────────────────────────────────────────────────────────────────────────────

/**
 * Anota una entrada a Poker o Truco a nombre de quien llama (la sesión dice
 * quién es; sin jugador no se anota). La fecha es la del celular, como el
 * resto del progreso. Ver hooks/use-record-visit.ts.
 */
const DeviceSchema = z
  .object({ installed: z.boolean(), platform: z.enum(["ios", "android", "desktop"]) })
  .nullable()
  .optional()

export async function recordVisit(app: CajitaAppName, localDate: string, device?: DeviceInfo | null): Promise<void> {
  const session = await getSession()
  if (!session.playerId) return
  const parsedApp = AppNameSchema.parse(app)
  const day = DateSchema.parse(localDate)
  // Sin `device` (versión vieja de la app en caché) queda lo que había.
  const d = DeviceSchema.parse(device) ?? null
  await sql`
    INSERT INTO app_visits (player_id, visit_date, app, installed, platform)
    VALUES (${session.playerId}, ${day}, ${parsedApp}, ${d?.installed ?? null}, ${d?.platform ?? null})
    ON CONFLICT (player_id, visit_date, app) DO UPDATE SET
      visits = app_visits.visits + 1,
      last_at = NOW(),
      installed = COALESCE(EXCLUDED.installed, app_visits.installed),
      platform = COALESCE(EXCLUDED.platform, app_visits.platform)
  `
}

const EventKindSchema = z.enum(["tab", "lesson", "bot_table", "bot_hand", "truco_game", "anotador"])
const EventDetailSchema = z.string().regex(/^[a-z0-9_-]{0,40}$/)

/**
 * Suma uno a lo que hizo hoy quien llama (pestaña que abrió, lección, mano en
 * la Mesa…), contado por día. Ver lib/track.ts y scripts/19-app-events.sql.
 */
export async function recordEvent(
  app: CajitaAppName,
  kind: AppEventKind,
  detail: string,
  localDate: string,
): Promise<void> {
  const session = await getSession()
  if (!session.playerId) return
  const a = AppNameSchema.parse(app)
  const k = EventKindSchema.parse(kind)
  const d = EventDetailSchema.parse(detail)
  const day = DateSchema.parse(localDate)
  await sql`
    INSERT INTO app_events (player_id, event_date, app, kind, detail) VALUES (${session.playerId}, ${day}, ${a}, ${k}, ${d})
    ON CONFLICT (player_id, event_date, app, kind, detail) DO UPDATE SET count = app_events.count + 1, last_at = NOW()
  `
}

/** Ficha de una persona: uso, celular, qué hace adentro, Poker, Entrenar y Truco. */
export async function getUserDetail(playerId: string, today: string): Promise<UserDetail> {
  await requireAdmin()
  const id = UuidSchema.parse(playerId)
  const to = DateSchema.parse(today)
  // Mismas cuentas en las dos tablas (el nombre de tabla no puede ir como parámetro).
  const tally = (table: "training_answers" | "truco_answers") =>
    table === "training_answers"
      ? sql`
          SELECT
            COUNT(*) FILTER (WHERE local_date = ${to}::date)::int AS today_total,
            COUNT(*) FILTER (WHERE local_date = ${to}::date AND correct)::int AS today_right,
            COUNT(*) FILTER (WHERE local_date > ${to}::date - 30)::int AS d30_total,
            COUNT(*) FILTER (WHERE local_date > ${to}::date - 30 AND correct)::int AS d30_right,
            COUNT(*)::int AS all_total,
            COUNT(*) FILTER (WHERE correct)::int AS all_right
          FROM training_answers WHERE player_id = ${id}
        `
      : sql`
          SELECT
            COUNT(*) FILTER (WHERE local_date = ${to}::date)::int AS today_total,
            COUNT(*) FILTER (WHERE local_date = ${to}::date AND correct)::int AS today_right,
            COUNT(*) FILTER (WHERE local_date > ${to}::date - 30)::int AS d30_total,
            COUNT(*) FILTER (WHERE local_date > ${to}::date - 30 AND correct)::int AS d30_right,
            COUNT(*)::int AS all_total,
            COUNT(*) FILTER (WHERE correct)::int AS all_right
          FROM truco_answers WHERE player_id = ${id}
        `
  const [players, visits, device, events, poker, training, daily, drills, variants, truco] = (await sql.transaction([
    sql`SELECT id, name, access, created_at FROM players WHERE id = ${id}`,
    sql`
      SELECT visit_date, app, visits, first_at, last_at FROM app_visits
      WHERE player_id = ${id} ORDER BY visit_date DESC, app LIMIT 800
    `,
    sql`
      SELECT installed, platform, visit_date FROM app_visits
      WHERE player_id = ${id} AND platform IS NOT NULL ORDER BY last_at DESC LIMIT 1
    `,
    sql`
      SELECT app, kind, detail,
        COALESCE(SUM(count) FILTER (WHERE event_date > ${to}::date - 30), 0)::int AS last30,
        SUM(count)::int AS total
      FROM app_events WHERE player_id = ${id}
      GROUP BY app, kind, detail ORDER BY total DESC
    `,
    sql`
      SELECT
        COUNT(*) FILTER (WHERE NOT m.is_casual)::int AS tournament,
        COUNT(*) FILTER (WHERE m.is_casual)::int AS casual,
        COUNT(*) FILTER (WHERE NOT m.is_casual AND m.tournament_id = (
          SELECT t.id FROM tournaments t WHERE t.closed_at IS NULL ORDER BY t.created_at DESC LIMIT 1
        ))::int AS current_tournament,
        COUNT(*) FILTER (WHERE m.date > ${to}::date - 30)::int AS last30,
        MAX(m.date) AS last_date
      FROM match_players mp JOIN matches m ON m.id = mp.match_id
      WHERE mp.player_id = ${id}
    `,
    tally("training_answers"),
    sql`
      SELECT COUNT(*)::int AS count, COALESCE(AVG(score::float / NULLIF(total, 0)), 0)::float AS avg
      FROM training_daily WHERE player_id = ${id}
    `,
    sql`
      SELECT drill, COUNT(*)::int AS total FROM training_answers WHERE player_id = ${id}
      GROUP BY drill ORDER BY total DESC LIMIT 3
    `,
    sql`
      SELECT game || ':' || deck AS variant, COUNT(*)::int AS total FROM training_answers WHERE player_id = ${id}
      GROUP BY game, deck ORDER BY total DESC LIMIT 3
    `,
    tally("truco_answers"),
  ])) as Record<string, unknown>[][]
  const player = players[0] as UserDetail["player"] | undefined
  if (!player) throw new Error("No existe ese jugador")
  const windows = (r: Record<string, number>) => ({
    today: { total: r.today_total, right: r.today_right },
    last30: { total: r.d30_total, right: r.d30_right },
    all: { total: r.all_total, right: r.all_right },
  })
  const p = poker[0] as Record<string, number | string | null>
  const dl = daily[0] as { count: number; avg: number }
  return {
    player,
    visits: visits as UserDetail["visits"],
    device: (device[0] as unknown as UserDetail["device"]) ?? null,
    events: events as UserDetail["events"],
    poker: {
      tournament: Number(p.tournament),
      casual: Number(p.casual),
      currentTournament: Number(p.current_tournament),
      last30: Number(p.last30),
      lastDate: (p.last_date as string | null) ?? null,
    },
    training: {
      ...windows(training[0] as Record<string, number>),
      daily: { count: dl.count, avg: dl.avg },
      topDrills: drills as { drill: string; total: number }[],
      topVariants: variants as { variant: string; total: number }[],
    },
    truco: windows(truco[0] as Record<string, number>),
  }
}

/** Uso de los últimos `days` días hasta `today` (incluido). */
export async function getUsage(today: string, days = 30): Promise<UsageReport> {
  await requireAdmin()
  const to = DateSchema.parse(today)
  const span = z.number().int().min(1).max(365).parse(days)
  const [dayRows, peopleRows, totals] = (await sql.transaction([
    sql`
      SELECT visit_date AS date,
        COUNT(DISTINCT player_id)::int AS people,
        COUNT(DISTINCT player_id) FILTER (WHERE app = 'poker')::int AS poker,
        COUNT(DISTINCT player_id) FILTER (WHERE app = 'truco')::int AS truco
      FROM app_visits
      WHERE visit_date > ${to}::date - ${span}::int AND visit_date <= ${to}::date
      GROUP BY visit_date ORDER BY visit_date
    `,
    sql`
      WITH v AS (
        SELECT * FROM app_visits
        WHERE visit_date > ${to}::date - ${span}::int AND visit_date <= ${to}::date
      ), ex AS (
        SELECT player_id, COUNT(*)::int AS n FROM (
          SELECT player_id FROM training_answers
          WHERE local_date > ${to}::date - ${span}::int AND local_date <= ${to}::date
          UNION ALL
          SELECT player_id FROM truco_answers
          WHERE local_date > ${to}::date - ${span}::int AND local_date <= ${to}::date
        ) a GROUP BY player_id
      )
      SELECT p.id, p.name,
        MAX(v.visit_date) AS last_date,
        COUNT(DISTINCT v.visit_date)::int AS days,
        COUNT(DISTINCT v.visit_date) FILTER (WHERE v.app = 'poker')::int AS poker_days,
        COUNT(DISTINCT v.visit_date) FILTER (WHERE v.app = 'truco')::int AS truco_days,
        SUM(v.visits)::int AS visits,
        COALESCE(MAX(ex.n), 0)::int AS exercises
      FROM v JOIN players p ON p.id = v.player_id
      LEFT JOIN ex ON ex.player_id = v.player_id
      GROUP BY p.id, p.name
      ORDER BY MAX(v.last_at) DESC
    `,
    sql`
      SELECT COUNT(DISTINCT player_id)::int AS total,
        COUNT(DISTINCT player_id) FILTER (WHERE visit_date > ${to}::date - 7)::int AS last7
      FROM app_visits
      WHERE visit_date > ${to}::date - ${span}::int AND visit_date <= ${to}::date
    `,
  ])) as [UsageReport["days"], UsageReport["people"], { total: number; last7: number }[]]
  const from = new Date(Date.parse(`${to}T00:00:00Z`) - (span - 1) * 86_400_000).toISOString().slice(0, 10)
  return { from, to, days: dayRows, people: peopleRows, total: totals[0]?.total ?? 0, last7: totals[0]?.last7 ?? 0 }
}
