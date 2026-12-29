export interface Player {
  id: string
  name: string
  created_at: string
  /** Está o estuvo en el roster de algún torneo: es del grupo (solo en las listas para elegir jugador). */
  fixed?: boolean
  /** Se anotó desde Truco: no aparece en ninguna lista de Poker. */
  truco_only?: boolean
}

export interface Match {
  id: string
  date: string
  caji_value: number
  total_money: number
  player_count: number
  /** Partida suelta: no suma puntos ni cuenta para el ranking/estadísticas. */
  is_casual?: boolean
  /** Suelta jugada en la mesa online (solo en getCasualMatches). */
  is_online?: boolean
  created_at: string
}

export interface MatchPlayer {
  id: string
  match_id: string
  player_id: string
  cajitas: number
  final_chips: number
  money_won: number
  position: number
  points: number
  tie_break: number
  created_at: string
  player?: Player
}

export interface MatchWithPlayers extends Match {
  match_players: (MatchPlayer & { players: Player })[]
}

export interface PlayerStats {
  id: string
  name: string
  points: number
  matches: number
  cajitas: number
  moneyWon: number
  averagePerMatch: number
  tournaments?: number
}

export interface ActiveMatch {
  id: string
  date: string
  caji_value: number
  player_count: number
  /** null en las sueltas nuevas: no pertenecen a ningún torneo. */
  tournament_id: string | null
  is_casual?: boolean
  players: Array<{
    name: string
    cajitas: number
    finalChips: number
    moneyWon: number
    tieBreak?: number
  }>
  created_at: string
  updated_at: string
}

export interface Tournament {
  id: string
  name: string
  closed_at: string | null
  created_at: string
  points_config: number[]
}

export interface TrainingTally {
  right: number
  total: number
}

export interface TrainingProgress {
  /** Aciertos por ejercicio (clave: id del ejercicio). */
  byDrill: Record<string, TrainingTally>
  /** Aciertos por juego y mazo (clave: "holdem:long", etc.). */
  byVariant: Record<string, TrainingTally>
  /** Aciertos por ejercicio, juego y mazo juntos (clave: "potOdds:omaha:short"): para "Tus puntos débiles". */
  byDrillVariant: Record<string, TrainingTally>
  /** Aciertos por calle ("preflop", "flop", "turn", "river"). */
  byStreet?: Record<string, TrainingTally>
  /** Aciertos por lugar en la mesa (solo Antes del flop: "primero", "medio", "reparte", "ciega"). */
  bySeat?: Record<string, TrainingTally>
  /** Aciertos por semana (lunes, "YYYY-MM-DD"), las últimas 8 con respuestas. */
  byWeek?: (TrainingTally & { week: string })[]
  /** Fechas (YYYY-MM-DD) en que entrenó (ejercicios o Mesa de práctica), de la más nueva a la más vieja. */
  days: string[]
  /** Respuestas de hoy. */
  today: TrainingTally
  /** Manos de hoy en la Mesa de práctica que suman a la meta (`handCounts`), sin el tope. */
  handsToday?: number
}

/** Progreso de Practicar en La Cajita Truco (aparte del Entrenar de poker). */
export interface TrucoProgress {
  /** Aciertos por ejercicio (clave: id de lib/truco/quiz-ids.ts). */
  byQuiz: Record<string, TrainingTally>
  /** Fechas (YYYY-MM-DD) en que practicó, de la más nueva a la más vieja. */
  days: string[]
  /** Respuestas de hoy. */
  today: TrainingTally
}

export interface DailyResult {
  player_id: string
  name: string
  score: number
  total: number
}

/** Tipo de usuario de un jugador con PIN propio (el admin entra con APP_PIN). */
export type UserAccess = "player" | "guest"

/** Jugador visto desde Configuración → Usuarios (solo admin). Nunca trae el PIN. */
export interface UserRow {
  id: string
  name: string
  /** null: no puede entrar. */
  access: UserAccess | null
  has_pin: boolean
  /** Está o estuvo en el roster de algún torneo. */
  fixed: boolean
  truco_only: boolean
  /** Con qué app entra al poner el PIN (null = la que muestre la pantalla; Usuarios lo muestra como Poker). */
  home_app: CajitaAppName | null
}

/** Una de las dos apps de La Cajita. */
export type CajitaAppName = "poker" | "truco"

/** Uso de un día (Configuración → Uso, solo admin). */
export interface UsageDay {
  date: string
  /** Personas distintas que entraron ese día (a cualquiera de las dos apps). */
  people: number
  poker: number
  truco: number
}

/** Uso de una persona en la ventana pedida. */
export interface UsagePerson {
  id: string
  name: string
  /** Último día que entró (YYYY-MM-DD, fecha de su celular). */
  last_date: string
  /** Días distintos que entró. */
  days: number
  poker_days: number
  truco_days: number
  /** Entradas (abrir la app o volver después de un rato). */
  visits: number
  /** Ejercicios respondidos en Entrenar y en Truco → Practicar. */
  exercises: number
}

export interface UsageReport {
  /** Desde qué día cuenta (incluido) y hasta cuál. */
  from: string
  to: string
  /** Un elemento por día con al menos una entrada (los días sin nadie no vienen). */
  days: UsageDay[]
  /** Quienes entraron en la ventana, el último en entrar primero. */
  people: UsagePerson[]
  /** Personas distintas en la ventana y en los últimos 7 días. */
  total: number
  last7: number
}

/** Lo que se cuenta adentro de la app (tabla app_events, ver scripts/19-app-events.sql). */
export type AppEventKind = "tab" | "lesson" | "bot_table" | "bot_hand" | "truco_game" | "anotador"

/** Celular desde el que entra (se manda con cada entrada). */
export interface DeviceInfo {
  installed: boolean
  platform: "ios" | "android" | "desktop"
}

/** Aciertos en tres ventanas: hoy, últimos 30 días e histórico. */
export interface TallyWindows {
  today: TrainingTally
  last30: TrainingTally
  all: TrainingTally
}

/** Ficha de una persona (Configuración → Uso, solo admin). */
export interface UserDetail {
  player: { id: string; name: string; access: UserAccess | null; created_at: string }
  /** Entradas por día y app, de la más nueva a la más vieja (hasta ~1 año). */
  visits: { visit_date: string; app: CajitaAppName; visits: number; first_at: string; last_at: string }[]
  /** Último celular conocido. */
  device: (DeviceInfo & { visit_date: string }) | null
  /** Eventos por tipo y detalle: últimos 30 días y total. */
  events: { app: CajitaAppName; kind: AppEventKind; detail: string; last30: number; total: number }[]
  poker: { tournament: number; casual: number; currentTournament: number; last30: number; lastDate: string | null }
  training: TallyWindows & {
    daily: { count: number; avg: number }
    topDrills: { drill: string; total: number }[]
    topVariants: { variant: string; total: number }[]
  }
  truco: TallyWindows
}
