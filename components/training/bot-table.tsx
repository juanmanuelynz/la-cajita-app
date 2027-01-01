"use client"

// "Mesa de práctica" (docs/plan-jugar-contra-bots.md): armar la mesa, jugar
// manos completas contra bots y ver cómo terminaste. Todo corre en el celular;
// la mesa se guarda en localStorage para seguir en la misma mano si se cierra.
// Es de práctica: no se anota como partida. De cada mano se guarda solo cómo
// jugaste (`onHand`), para "Qué jugador sos" (lib/poker/player-type.ts).

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { Bot, Check, ChevronDown, Crown, Minus, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { cn } from "@/lib/utils"
import {
  dealTo,
  FIELD_MAX,
  fieldStacks,
  newField,
  nextRound,
  playersLeft,
  roundDone,
  settleRound,
  standings,
  stepOther,
  type FieldStacks,
  type FieldState,
} from "@/lib/poker/field"
import { track } from "@/lib/track"
import { playSound, preloadSounds } from "@/lib/sounds"
import { addHandToReads, BOT_TRIALS, botAct, botLevelOf, botStyleOf, botWantsCajita, EMPTY_READS, makeBots, NANO_NAME, type PlayerReads, type StyleChoice } from "@/lib/poker/bot"
import { BOT_STYLES, STYLE_INFO, type BotStyle } from "@/lib/poker/bot-styles"
import type { Card } from "@/lib/poker/cards"
import { DIFFICULTY_NAMES, type Difficulty } from "@/lib/poker/difficulty"
import { handStats, type HandPlace, type HandStats } from "@/lib/poker/player-type"
import { POSITION_INFO, positionsOf, type PositionName } from "@/lib/poker/positions"
import { PRIZES, prizeOf, prizeTableFor, type PrizeTable } from "@/lib/poker/payouts"
import { reviewHand, reviewSpots, startStacks, type ReviewedSpot, type ReviewPrizes } from "@/lib/poker/review"
import {
  canRequestCajita,
  createTable,
  DEFAULT_CONFIG,
  legalActions,
  maxSeats,
  netResult,
  potTotal,
  requestCajita,
  startHand,
  winningCards,
  act,
  type Action,
  type BettingStreet,
  type HandState,
  type Structure,
  type TableConfig,
  type TableState,
} from "@/lib/poker/table"
import { GAMES, isOffered, type Variant } from "@/lib/poker/variants"
import { MIXED, MODES, modeVariants, validFilter, type PokerMode, type VariantFilter } from "@/lib/poker/modes"
import { gamesConfig, savedGames, TABLE_GAMES, tableGameName, type TableGame } from "@/lib/poker/table-games"
import { gameForHand, PF_MAX_SEATS, shownOpenings, startParFull, winningParFull, actParFull, type PFState } from "@/lib/poker/par-full"
import { OpeningNote, ParFullBoard, ParFullOpenings, ParFullPanel, ParFullPhase, parFullSeats, parFullTurn, useParFullHand } from "./par-full-hand"
import { NanoIntro } from "./nano-intro"
import { CardRow, deckClass } from "./playing-card"
import { PotPill, RingTable, type RingSeat } from "./table-view"
import { pesos } from "./drill-shell"
import {
  alive,
  eliminate,
  inBB,
  levelIndex,
  nanoTournamentResult,
  newTournament,
  scenarioStacks,
  structureById,
  tournamentOver,
  untilNextLevel,
  withLevel,
  GG_PLO_HYPER,
  STRUCTURES,
  type LevelBy,
  type StackScenario,
  type TournamentState,
} from "@/lib/poker/tournament"

/** La mesa guardada de cada modo: se puede tener una de La Cajita y un torneo abiertos a la vez. */
const TABLE_KEYS: Record<PokerMode, string> = { cajita: "la-cajita:bots:mesa", torneo: "la-cajita:bots:mesa-torneo" }
/** El torneo guardado (niveles y puestos). */
const TOUR_KEY = "la-cajita:bots:torneo"
/** Las otras mesas, si es un torneo de "últimos 20" (lib/poker/field.ts). */
const FIELD_KEY = "la-cajita:bots:campo"
/** La mano de Par o Full en curso de la mesa de La Cajita (lo que no entra en TableState). */
const PF_KEY = "la-cajita:bots:mesa-par-full"
/** La mesa propia que tuvo Par o Full el 31/12/2026, antes de sumarse a la de La Cajita. */
const OLD_PF_KEY = "la-cajita:bots:par-full"

interface Thought {
  seat: number
  /** En qué momento de la mano. */
  stage: string
  reason: string
}
const STREET_NAMES: Record<BettingStreet, string> = { preflop: "Preflop", flop: "Flop", turn: "Turn", river: "River" }
const SETUP_KEYS: Record<PokerMode, string> = { cajita: "la-cajita:bots:armado-cajita", torneo: "la-cajita:bots:armado-torneo" }
/** Lo que Nano viene aprendiendo de cómo jugás en la mesa guardada. */
const READS_KEYS: Record<PokerMode, string> = { cajita: "la-cajita:bots:lectura", torneo: "la-cajita:bots:lectura-torneo" }
/** Nivel de Entrenar desde el que se puede desafiar a Nano (Leyenda). */
export const NANO_UNLOCK_LEVEL = 9
const HERO = 0
/** Pausa entre jugadas de los bots, para poder seguirlas. */
const BOT_DELAY_MS = 900

/** Lo que se elige al armar. La Cajita usa cajita y luz; Torneo, lo que empieza con `t` y `f`. */
interface Setup {
  /** Torneo: juego y mazo, siempre uno. */
  filter: VariantFilter
  /** La Cajita: los juegos marcados (varios van cambiando en cada mano). */
  games: TableGame[]
  bots: number
  cajita: number
  luz: number
  /** Qué tan fuertes juegan los bots: "auto" = según tu nivel de Entrenar. */
  botLevel: "auto" | Difficulty
  /** Personalidad de los bots: mezclados, todos de una, o null (sin estilo). */
  style: StyleChoice
  /** Desafiar a Nano (solo desde el nivel NANO_UNLOCK_LEVEL). */
  nano: boolean
  /** Torneo: de qué torneo real son las ciegas (`STRUCTURES`). */
  tStructure: string
  /** Torneo: nivel con el que arranca (índice: 0 = nivel 1). */
  tLevel: number
  tLevelBy: LevelBy
  tEveryHands: number
  tEveryMinutes: number
  tScenario: StackScenario
  /** Fichas promedio al arrancar (10.000 por defecto, las iniciales de los torneos copiados). */
  tAvg: number
  /** Fichas de cada asiento (0 = vos): el escenario, editable. */
  tChips: number[]
  /** Últimos 20: cuántos quedan, en qué nivel y las fichas de referencia. */
  f: FieldSetup
}

/** `seats`: lugares por mesa (6 entra entera en el celular; 8 como en la mesa final). */
type FieldSetup = FieldStacks & { level: number; seats: 6 | 8 }

/** Las fichas de arranque se eligen de a 500 (de a más cuando son muchas). */
const CHIP_STEP = 500
const chipStep = (n: number) => (n >= 1_000_000 ? 100_000 : n >= 100_000 ? 10_000 : n >= 20_000 ? 1_000 : CHIP_STEP)

/** Con menos entran todos en una mesa: para eso está la mesa final. */
const FIELD_MIN = 9

/**
 * Punto de partida de "últimos 20" (nuestro, para editar): el promedio con 20
 * ciegas grandes en el Hyper y 10 en el Speed Racer, que es más corto.
 */
function fieldDefaults(structureId: string, left = 20): FieldSetup {
  const st = structureById(structureId)
  const hyper = st.id === GG_PLO_HYPER.id
  const level = hyper ? 20 : st.levels.length - 1
  const average = st.levels[level].big * (hyper ? 20 : 10)
  const round = (x: number) => Math.round(x / CHIP_STEP) * CHIP_STEP
  return { left, level, seats: 6, average, first: average * 3, last: round(average / 4), own: average }
}

/** El promedio queda entre el último y el primero, y vos también. */
function fixField(f: FieldSetup, patch: Partial<FieldSetup>): FieldSetup {
  const n = { ...f, ...patch }
  if (patch.average !== undefined) {
    n.first = Math.max(n.first, n.average)
    n.last = Math.min(n.last, n.average)
  }
  n.first = Math.max(n.first, n.average)
  n.last = Math.min(n.last, n.average)
  n.own = Math.min(n.first, Math.max(n.last, n.own))
  return n
}

const variantsOf = (s: Setup, mode: PokerMode): Variant[] =>
  mode === "cajita" ? gamesConfig(s.games).variants : modeVariants(mode, s.filter)

/** Cuánto queda a la vista el cartel del juego nuevo. */
const ANNOUNCE_MS = 1800
type HandGame = Variant | "parFull"
const gameName = (g: HandGame) => (g === "parFull" ? "Par o Full" : variantLabel(g))
const gameRule = (g: HandGame) => (g === "parFull" ? "Hasta 5 cartas · se abre con par y con full" : GAMES[g.game].short)
/** Si la mesa cambia de juego en cada mano. */
const rotates = (c: TableConfig) => c.parFull !== "solo" && c.variants.length + (c.parFull ? 1 : 0) > 1

/** Par o Full en La Cajita: sumado a otros juegos o solo. */
const parFullOf = (s: Setup, mode: PokerMode): TableConfig["parFull"] => (mode === "cajita" ? gamesConfig(s.games).parFull : undefined)

/** Bots que entran en la mesa con ese armado (el juego más justo manda). */
const maxBots = (s: Setup, mode: PokerMode) =>
  Math.min(...variantsOf(s, mode).map((v) => maxSeats(v)), parFullOf(s, mode) ? PF_MAX_SEATS : Infinity) - 1

/** Lugares por mesa en "últimos 20". */
const fieldCap = (s: Setup) => Math.min(s.f.seats, maxBots(s, "torneo") + 1)

function defaultSetup(mode: PokerMode): Setup {
  const s: Setup = {
    filter: mode === "torneo" ? { game: "holdem", deck: "long" } : MIXED,
    games: [...TABLE_GAMES],
    bots: 4,
    cajita: 2000,
    luz: 100,
    botLevel: "auto",
    style: "mezcla",
    nano: false,
    tStructure: GG_PLO_HYPER.id,
    // Nivel 1 con 10.000 fichas para todos: como arranca el torneo de verdad.
    tLevel: 0,
    tLevelBy: "hands",
    tEveryHands: 6,
    tEveryMinutes: GG_PLO_HYPER.minutesPerLevel,
    tScenario: "parejos",
    tAvg: GG_PLO_HYPER.startStack,
    tChips: [],
    f: fieldDefaults(GG_PLO_HYPER.id),
  }
  // Mesa final completa por defecto (los que entren con este juego).
  if (mode === "torneo") s.bots = maxBots(s, mode)
  s.tChips = scenarioStacks(s.tScenario, s.bots + 1, s.tAvg, CHIP_STEP)
  return s
}

/** El último armado de este modo en este dispositivo, o el de fábrica. */
function loadSetup(mode: PokerMode): Setup {
  const base = defaultSetup(mode)
  const s = load<Setup>(SETUP_KEYS[mode])
  if (!s) return base
  const filter = validFilter(mode, s.filter)
  const merged: Setup = {
    ...base,
    ...s,
    filter: mode === "torneo" && (filter.game === "mix" || filter.deck === "mix") ? base.filter : filter,
    games: savedGames(s),
    f: { ...base.f, ...s.f },
  }
  merged.bots = Math.max(1, Math.min(merged.bots, maxBots(merged, mode)))
  if (merged.tChips.length !== merged.bots + 1) merged.tChips = scenarioStacks(merged.tScenario, merged.bots + 1, merged.tAvg, CHIP_STEP)
  return merged
}

/** Fichas de torneo: sin el signo de pesos. */
export const fichas = (n: number) => n.toLocaleString("es-AR")
/** Cómo se muestran los montos de esta mesa (pesos, o fichas en un torneo). */
export const moneyOf = (t: TableState) => (t.config.unit === "fichas" ? fichas : pesos)

export const variantLabel = (v: Variant) => `${GAMES[v.game].name} ${v.deck === "short" ? "Short" : "Long"}`

export function load<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null
  } catch {
    return null
  }
}
/** Hasta el 30/12/2026 había una sola mesa guardada: si era un torneo, pasa a su lugar. */
function moveOldTournament() {
  const t = load<TableState>(TABLE_KEYS.cajita)
  if (t?.config?.unit !== "fichas") return
  if (!load(TABLE_KEYS.torneo)) {
    save(TABLE_KEYS.torneo, t)
    save(READS_KEYS.torneo, load(READS_KEYS.cajita))
  }
  save(TABLE_KEYS.cajita, null)
  save(READS_KEYS.cajita, null)
}
/** La mesa que quedó abierta cuando Par o Full tenía la suya: pasa a ser la de La Cajita, si no hay otra. */
function moveOldParFull() {
  const s = load<PFState>(OLD_PF_KEY)
  if (!s || load(TABLE_KEYS.cajita)) return
  if (s.table?.hand) {
    s.table.config.parFull = "solo"
    save(TABLE_KEYS.cajita, s.table)
    save(PF_KEY, s)
  }
  save(OLD_PF_KEY, null)
}

export interface SavedTable {
  handsPlayed: number
  /** Es un torneo de varias mesas ("últimos 20"). */
  field: boolean
}

/** La mesa guardada de ese modo en este dispositivo (sigue abierta hasta "Terminar mesa"), o null. */
export function savedTableInfo(mode: PokerMode): SavedTable | null {
  moveOldTournament()
  moveOldParFull()
  const t = load<TableState>(TABLE_KEYS[mode])
  return t?.seats?.length ? { handsPlayed: t.handsPlayed ?? 0, field: mode === "torneo" && !!load(FIELD_KEY) } : null
}

export function save(key: string, value: unknown) {
  try {
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // sin storage: se juega igual, pero no se retoma
  }
}

// ── Armado ────────────────────────────────────────────────────────────────

export function Choice<T extends string | number>({
  value,
  options,
  onChange,
}: {
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <div className="flex rounded-full bg-muted/70 p-1 text-sm">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          onClick={() => onChange(o.id)}
          className={cn(
            "flex-1 whitespace-nowrap rounded-full px-2 py-1.5 transition-all",
            value === o.id ? "bg-background font-semibold text-foreground shadow" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Stepper({
  label,
  value,
  step,
  min,
  max,
  money = true,
  format,
  onChange,
}: {
  label: string
  value: number
  step: number
  min: number
  max: number
  money?: boolean
  /** Cómo se muestra el número (si no: pesos, o tal cual con money=false). */
  format?: (n: number) => string
  onChange: (v: number) => void
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm">{label}</span>
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8 rounded-full"
          disabled={value - step < min}
          onClick={() => onChange(value - step)}
          aria-label={`Menos ${label}`}
        >
          <Minus className="h-4 w-4" />
        </Button>
        <span className="w-16 text-center font-semibold tabular-nums">{format ? format(value) : money ? pesos(value) : value}</span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-8 w-8 rounded-full"
          disabled={value + step > max}
          onClick={() => onChange(value + step)}
          aria-label={`Más ${label}`}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}

export function Field({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  )
}

/** Si los bots usan las tablas de torneo de PokerStrategy o nuestra cuenta. */
function usesRanges(structure: Structure, variants: Variant[]) {
  return structure === "ciegas" && variants.some((v) => v.game === "holdem" && v.deck === "long")
}

function BotsNote({ structure, variants }: { structure: Structure; variants: Variant[] }) {
  const ranges = usesRanges(structure, variants)
  return (
    <p className="flex gap-2 rounded-xl border border-dashed p-3 text-xs text-muted-foreground">
      <Bot className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <span>
        <b className="text-foreground">Cómo juegan:</b> deciden con su chance de ganar contra lo que tienen que pagar,
        teniendo en cuenta lo que apostaste (cuenta nuestra, medida en simulaciones).
        {ranges
          ? " En Hold'em Long, si nadie entró, siguen las mismas tablas que Posiciones: con menos de 14 ciegas van all-in o se van."
          : structure === "ciegas"
            ? " Los rangos de PokerStrategy solo se usan en Hold'em Long con ciegas."
            : " Con luz no usan rangos: los de PokerStrategy son para mesas con ciegas."}
        {ranges && " Los de nivel Fácil no los siguen: entran con cualquier cosa."}
      </span>
    </p>
  )
}

const LEVEL_HINTS: Record<Difficulty, string> = {
  facil: "Pagan casi todo y casi nunca bluffean: apostales tus buenas manos y no los bluffees.",
  media: "Juegan razonable: leen a medias lo que les apostás y el tamaño de su apuesta sigue a su mano.",
  dificil: "Leen lo que les apostás, apuestan con proyectos, usan la posición y apuestan igual con valor y con bluff.",
}

/** Con qué personalidad juegan los bots. */
function StylePicker({ value, onChange, suggested }: { value: StyleChoice; onChange: (s: StyleChoice) => void; suggested: BotStyle | null }) {
  const options: { id: StyleChoice; label: string }[] = [
    { id: "mezcla", label: "Mezclados" },
    ...BOT_STYLES.map((id) => ({ id, label: STYLE_INFO[id].name })),
    { id: null, label: "Sin estilo" },
  ]
  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Estilo de los bots">
        {options.map((o) => (
          <button
            key={o.id ?? "ninguno"}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={cn(
              "rounded-full border px-3 py-1.5 text-sm transition-colors",
              value === o.id ? "border-primary bg-primary/15 font-semibold" : "border-border text-muted-foreground",
            )}
          >
            {o.label}
            {o.id !== null && o.id === suggested && <span className="ml-1 text-xs font-semibold text-primary">· para vos</span>}
          </button>
        ))}
      </div>
      <p className="px-1 text-xs text-muted-foreground">
        {value === "mezcla"
          ? "Cada bot tiene su estilo. En la mesa podés ver cómo juega cada uno."
          : value
            ? `${STYLE_INFO[value].does} ${STYLE_INFO[value].lesson}`
            : "Todos los del mismo nivel juegan igual."}
      </p>
    </div>
  )
}

/** Torneo: qué quiere decir cada sigla de la mesa, en el orden en que hablan; la tuya, marcada. */
function PositionsHelp({ h }: { h: HandState }) {
  const [open, setOpen] = useState(false)
  const positions = positionsOf(h)
  const mine = positions.get(HERO)
  const present = new Set(positions.values())
  return (
    <div className="space-y-2">
      <Button variant="ghost" size="sm" className="w-full text-muted-foreground" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "Ocultar posiciones" : mine ? `Tu posición: ${mine} · ${POSITION_INFO[mine].name}` : "Qué es cada posición"}
      </Button>
      {open && (
        <ul className="space-y-1.5 rounded-2xl border p-3 text-xs">
          {(Object.keys(POSITION_INFO) as PositionName[])
            .filter((p) => present.has(p))
            .map((p) => (
              <li key={p} className={cn("flex gap-2 rounded-lg px-1.5 py-1", p === mine && "bg-primary/10")}>
                <b className="w-12 shrink-0">{p}</b>
                <span>
                  <b>{POSITION_INFO[p].name}</b>
                  {p === mine && <span className="font-semibold text-primary"> · vos</span>}
                  <span className="block text-muted-foreground">
                    {positions.size === 2 && p === "BTN" ? "Mano a mano también pone la ciega chica: habla primero antes del flop y último después." : POSITION_INFO[p].hint}
                  </span>
                </span>
              </li>
            ))}
        </ul>
      )}
    </div>
  )
}

/** Cómo juega cada bot de la mesa y cómo se le gana. */
function WhoIsWho({ t }: { t: TableState }) {
  const [open, setOpen] = useState(false)
  const bots = t.seats.map((s, i) => ({ key: i, name: s.name, style: botStyleOf(s.id) })).filter((b) => b.style !== null)
  if (bots.length === 0) return null
  return (
    <div className="space-y-2">
      <Button variant="ghost" size="sm" className="w-full text-muted-foreground" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "Ocultar" : "Cómo juega cada uno"}
      </Button>
      {open && (
        <ul className="space-y-2 rounded-2xl border p-3 text-xs">
          {bots.map((b) => {
            const info = STYLE_INFO[b.style!]
            return (
              <li key={b.key}>
                <b>{b.name}</b>
                {b.name.toLowerCase() !== info.name.toLowerCase() && <span className="text-muted-foreground"> · como {info.name.toLowerCase()}</span>}
                <span className="block">{info.does}</span>
                <span className="block text-muted-foreground">{info.lesson}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}

/** Cuánto farolea cada asiento según su estilo (para el Repaso). */
const bluffMixAt = (t: TableState) => (seat: number) => {
  const style = botStyleOf(t.seats[seat]?.id ?? "")
  return style ? STYLE_INFO[style].bluffMix : undefined
}

/** Botones para elegir una de pocas opciones (los que se ven siempre). */
function Pills({ options }: { options: { label: string; on: boolean; onPick: () => void }[] }) {
  return (
    <div className="flex gap-1.5">
      {options.map((o) => (
        <button
          key={o.label}
          type="button"
          aria-pressed={o.on}
          onClick={o.onPick}
          className={cn(
            "flex-1 whitespace-nowrap rounded-full border px-2 py-2 text-sm",
            o.on ? "border-primary bg-primary/15 font-semibold text-primary" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Casillas con los juegos de la mesa: varias van cambiando; una sola es siempre esa. */
function GamesPicker({ value, onChange }: { value: TableGame[]; onChange: (games: TableGame[]) => void }) {
  const all = value.length === TABLE_GAMES.length
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-2 gap-1.5">
        {TABLE_GAMES.map((g) => {
          const on = value.includes(g)
          return (
            <button
              key={g}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => onChange(TABLE_GAMES.filter((x) => (x === g ? !on : value.includes(x))))}
              className={cn(
                "flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm transition-colors",
                on ? "border-primary bg-primary/10 font-semibold" : "text-muted-foreground",
              )}
            >
              <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-md border-2", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50")}>
                {on && <Check className="size-3.5" strokeWidth={3.5} />}
              </span>
              <span className="min-w-0 truncate">{tableGameName(g)}</span>
            </button>
          )
        })}
      </div>
      <div className="flex items-center justify-between gap-3 px-1 text-xs">
        <span className={value.length === 0 ? "font-semibold text-destructive" : "text-muted-foreground"} role="status">
          {value.length === 0 ? "Marcá al menos un juego." : value.length === 1 ? `Se juega siempre ${tableGameName(value[0])}.` : "Van cambiando en cada mano."}
        </span>
        <button type="button" className="shrink-0 py-1 font-semibold text-primary" onClick={() => onChange(all ? [] : [...TABLE_GAMES])}>
          {all ? "Desmarcar todos" : "Marcar todos"}
        </button>
      </div>
    </div>
  )
}

/** Armar la mesa: dos o tres decisiones y a jugar; el resto, en "Más opciones". */
function SetupScreen({
  mode,
  field,
  initial,
  onStart,
  playerDifficulty,
  nanoUnlocked,
  suggested,
}: {
  mode: PokerMode
  /** Torneo de varias mesas ("Últimos 20"). */
  field: boolean
  initial: Setup
  onStart: (s: Setup) => void
  playerDifficulty: Difficulty
  nanoUnlocked: boolean
  /** El estilo que entrena tu falla ("Qué jugador sos"). */
  suggested: BotStyle | null
}) {
  const [s, setS] = useState<Setup>(initial)
  const [more, setMore] = useState(false)
  const set = (patch: Partial<Setup>) =>
    setS((prev) => {
      const next = { ...prev, ...patch }
      // Otro torneo: arranca en su nivel 1 y con su duración de nivel.
      if (patch.tStructure !== undefined && patch.tStructure !== prev.tStructure) {
        const st = structureById(patch.tStructure)
        next.tLevel = 0
        next.tEveryMinutes = st.minutesPerLevel
        next.f = { ...fieldDefaults(st.id, prev.f.left), seats: prev.f.seats }
      }
      next.tLevel = Math.min(next.tLevel, structureById(next.tStructure).levels.length - 1)
      // Otro juego en un torneo: si la mesa estaba completa, sigue completa.
      if (patch.filter && mode === "torneo" && prev.bots === maxBots(prev, mode)) next.bots = maxBots(next, mode)
      next.bots = Math.max(1, Math.min(next.bots, maxBots(next, mode)))
      // Cambió el escenario, el promedio o cuántos son: se vuelven a armar las fichas.
      if (patch.tScenario !== undefined || patch.tAvg !== undefined || next.tChips.length !== next.bots + 1) {
        next.tChips = scenarioStacks(next.tScenario, next.bots + 1, next.tAvg, CHIP_STEP)
      }
      return next
    })
  const limit = maxBots(s, mode)

  const tour = mode === "torneo"
  const setF = (patch: Partial<FieldSetup>) => set({ f: fixField(s.f, patch) })
  const fieldChips = field ? fieldStacks(s.f, CHIP_STEP) : null
  const fieldError = fieldChips && "error" in fieldChips ? fieldChips.error : null
  const tStruct = structureById(s.tStructure)
  const levelNow = field ? s.f.level : s.tLevel
  const tLevel = tStruct.levels[levelNow]
  const variants = variantsOf(s, mode)
  const onlyParFull = parFullOf(s, mode) === "solo"
  const noGames = !tour && s.games.length === 0
  const own = field ? s.f.own : s.tChips[HERO]
  /** Cuántos arrancan (de eso depende cuántos cobran). */
  const left = field ? s.f.left : s.bots + 1

  const botsStepper = (
    <>
      <Stepper label="Bots" value={s.bots} step={1} min={1} max={limit} money={false} onChange={(bots) => set({ bots })} />
      {s.bots === limit && (
        <p className="px-1 text-xs text-muted-foreground">
          Es el máximo {variants.length > 1 ? "con estos juegos" : "con este juego"} (no dan las cartas para más).
        </p>
      )}
    </>
  )

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-black leading-tight">{!tour ? "Mesa de La Cajita" : field ? `Últimos ${s.f.left}` : "Mesa final"}</h2>
        <p className="text-sm text-muted-foreground">
          {!tour
            ? `Con luz. ${s.games.length > 1 ? "El juego cambia en cada mano." : s.games.length === 1 ? `Siempre ${tableGameName(s.games[0])}.` : ""} Si te quedás sin fichas, pedís otra cajita.`
            : field
              ? "Entrás con el torneo avanzado. Las otras mesas juegan a la par: van cayendo jugadores hasta la mesa final."
              : "Las ciegas suben y no hay recompra: el que se queda sin fichas queda afuera."}
        </p>
      </div>

      {tour ? (
        <>
          <Field title="Juego">
            <Pills
              options={MODES.torneo.games.map((game) => ({
                label: GAMES[game].name,
                on: s.filter.game === game,
                onPick: () => set({ filter: { ...s.filter, game } }),
              }))}
            />
            <Pills
              options={(["long", "short"] as const).map((deck) => ({
                label: deck === "long" ? "Long · 52 cartas" : "Short · sin 2 a 5",
                on: s.filter.deck === deck,
                onPick: () => set({ filter: { ...s.filter, deck } }),
              }))}
            />
          </Field>
          <Field title="Con cuántas fichas arrancás">
            {field ? (
              <Pills
                options={(
                  [
                    ["last", "Último"],
                    ["average", "Promedio"],
                    ["first", "Primero"],
                  ] as const
                ).map(([k, label]) => ({ label, on: s.f.own === s.f[k], onPick: () => setF({ own: s.f[k] }) }))}
              />
            ) : (
              <Pills
                options={(
                  [
                    ["corto", "Pocas"],
                    ["parejos", "Parejos"],
                    ["vosLider", "Muchas"],
                  ] as const
                ).map(([k, label]) => ({ label, on: s.tScenario === k, onPick: () => set({ tScenario: k }) }))}
              />
            )}
            <p className="px-1 text-xs text-muted-foreground">
              Vos: {fichas(own)} fichas ({inBB(own, tLevel.big)}). Ciegas {fichas(tLevel.small)}/{fichas(tLevel.big)}.
            </p>
            <p className="px-1 text-xs text-muted-foreground">
              Cobran {PRIZES[prizeTableFor(left)].length} de los {left} que arrancan.
            </p>
          </Field>
        </>
      ) : (
        <Field title="Mesa">{botsStepper}</Field>
      )}

      <Field title="Rivales">
        <Choice
          value={s.botLevel}
          onChange={(botLevel) => set({ botLevel })}
          options={[
            { id: "auto", label: "Tu nivel" },
            { id: "facil", label: DIFFICULTY_NAMES.facil },
            { id: "media", label: DIFFICULTY_NAMES.media },
            { id: "dificil", label: DIFFICULTY_NAMES.dificil },
          ]}
        />
        <p className="px-1 text-xs text-muted-foreground">
          {s.botLevel === "auto" && <>Según tu nivel en Entrenar: <b className="text-foreground">{DIFFICULTY_NAMES[playerDifficulty]}</b>. </>}
          {LEVEL_HINTS[s.botLevel === "auto" ? playerDifficulty : s.botLevel]}
        </p>
        {s.style && s.style !== "mezcla" && (
          <p className="px-1 text-xs font-semibold text-primary">
            Todos con el estilo de {STYLE_INFO[s.style].name.toLowerCase()}
            {s.style === suggested ? ", el que más te sirve practicar" : ""}.
          </p>
        )}
        {/* Nano no se anuncia: aparece de sorpresa al llegar al nivel NANO_UNLOCK_LEVEL. */}
        {nanoUnlocked && (
          <button
            type="button"
            onClick={() => set({ nano: !s.nano })}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition-colors",
              s.nano ? "border-amber-400/70 bg-amber-400/10" : "border-border",
            )}
            aria-pressed={s.nano}
          >
            <Crown className={cn("h-5 w-5 shrink-0", s.nano ? "text-amber-400" : "text-muted-foreground")} />
            <span className="flex-1">
              <b>Desafiar a {NANO_NAME}</b>
              <span className="block text-xs text-muted-foreground">
                El final boss: juega como Difícil y además te estudia durante la mesa (si te vas mucho, te bluffea; si pagás todo, no).
              </span>
            </span>
            <span className={cn("text-xs font-semibold", s.nano ? "text-amber-400" : "text-muted-foreground")}>{s.nano ? "Sí" : "No"}</span>
          </button>
        )}
      </Field>

      {fieldError && (
        <p className="px-1 text-xs font-semibold text-destructive" role="alert">
          {fieldError}
        </p>
      )}
      <Button className="h-12 w-full text-base font-bold" disabled={!!fieldError || noGames} onClick={() => onStart(s)}>
        {tour ? "Arrancar el torneo" : "Sentarse a jugar"}
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Es de práctica: no se anota como partida.{" "}
        {onlyParFull
          ? "Par o Full no cuenta para la meta del día ni para ver qué jugador sos."
          : `${tour ? "Tus errores cuentan" : "Cuenta"} para ver qué jugador sos${parFullOf(s, mode) ? ", menos las manos de Par o Full" : ""}.`}
      </p>

      <Button variant="ghost" className="w-full gap-1 text-muted-foreground" aria-expanded={more} onClick={() => setMore((v) => !v)}>
        {more ? "Menos opciones" : tour ? "Más opciones: ciegas, fichas, bots" : "Más opciones: juego, luz, cajita, bots"}
        <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} />
      </Button>

      {more && (
        <div className="space-y-5">
          {!tour && (
            <>
              <Field title="Juegos">
                <GamesPicker value={s.games} onChange={(games) => set({ games })} />
                {parFullOf(s, mode) && (
                  <p className="px-1 text-xs text-muted-foreground">
                    En Par o Full los bots de Difícil{nanoUnlocked && ` y ${NANO_NAME}`} juegan como Media, y el estilo de cada uno no cuenta.
                  </p>
                )}
              </Field>
              <Field title="Fichas">
                <Stepper
                  label="Cajita"
                  value={s.cajita}
                  step={500}
                  min={1000}
                  max={50000}
                  onChange={(cajita) => set({ cajita, luz: Math.min(s.luz, Math.floor(cajita / 400) * 100) })}
                />
                <Stepper label="Luz" value={s.luz} step={100} min={100} max={s.cajita / 4} onChange={(luz) => set({ luz })} />
              </Field>
            </>
          )}

          {tour && (
            <>
              <Field title="Mesa">
                {field ? (
                  <>
            <Stepper label="Quedan" value={s.f.left} step={1} min={FIELD_MIN} max={FIELD_MAX} money={false} onChange={(left) => setF({ left })} />
            <Choice
              value={s.f.seats}
              onChange={(seats) => setF({ seats })}
              options={[
                { id: 6 as const, label: "Mesas de 6" },
                { id: 8 as const, label: `Mesas de ${limit + 1 < 8 ? limit + 1 : 8}` },
              ]}
            />
            <p className="px-1 text-xs text-muted-foreground">
              Vos y {s.f.left - 1} bots en {Math.ceil(s.f.left / fieldCap(s))} mesas. La mesa final empieza cuando quedan {fieldCap(s)}.
            </p>
                  </>
                ) : (
                  botsStepper
                )}
              </Field>

          <Field title="Ciegas">
            <Choice
              value={s.tStructure}
              onChange={(tStructure) => set({ tStructure })}
              options={STRUCTURES.map((x) => ({ id: x.id, label: x.name.replace("GGPoker ", "") }))}
            />
            <Stepper
              label="Arranca en el nivel"
              value={levelNow + 1}
              step={1}
              min={1}
              max={tStruct.levels.length}
              money={false}
              onChange={(n) => (field ? setF({ level: n - 1 }) : set({ tLevel: n - 1 }))}
            />
            <p className="px-1 text-xs text-muted-foreground">
              Ciegas {fichas(tLevel.small)}/{fichas(tLevel.big)} · ante {fichas(tLevel.ante)}
            </p>
            <Choice
              value={s.tLevelBy}
              onChange={(tLevelBy) => set({ tLevelBy })}
              options={[
                { id: "hands", label: "Suben por manos" },
                { id: "minutes", label: "Suben por minutos" },
              ]}
            />
            {s.tLevelBy === "hands" ? (
              <Stepper label="Cada" value={s.tEveryHands} step={1} min={1} max={30} money={false} onChange={(tEveryHands) => set({ tEveryHands })} />
            ) : (
              <Stepper label="Cada (minutos)" value={s.tEveryMinutes} step={1} min={1} max={20} money={false} onChange={(tEveryMinutes) => set({ tEveryMinutes })} />
            )}
            <p className="px-1 text-xs text-muted-foreground">
              {s.tLevelBy === "hands"
                ? `Pasa al nivel siguiente cada ${s.tEveryHands} ${s.tEveryHands === 1 ? "mano" : "manos"}, aunque pienses mucho.`
                : `Corre el reloj aunque pienses o salgas de la app. En el torneo original, cada ${tStruct.minutesPerLevel} minutos${tStruct.id === "gg-speed-racer" ? " (el nivel 1, 20)" : ""}.`}{" "}
              Montos de {tStruct.source}. Allá es {tStruct.originalGame}; acá se juega sin límite, como en la casa.
              {levelNow === tStruct.levels.length - 1 && " Es el último nivel que tenemos: las ciegas no suben más."}
            </p>
          </Field>

              {field ? (
                <Field title="Fichas al arrancar">
                  <div className="space-y-1.5 rounded-xl border p-3">
                {(
                  [
                    ["first", "El primero"],
                    ["average", "Promedio"],
                    ["last", "El último"],
                    ["own", "Vos"],
                  ] as const
                ).map(([k, label]) => (
                  <div key={k} className={cn("space-y-0.5", k === "own" && "border-t pt-2")}>
                    <Stepper
                      label={label}
                      value={s.f[k]}
                      step={chipStep(s.f[k])}
                      min={k === "average" || k === "last" ? CHIP_STEP : k === "own" ? s.f.last : s.f.average}
                      max={k === "last" ? s.f.average : k === "own" ? s.f.first : 5_000_000}
                      format={fichas}
                      onChange={(v) => setF({ [k]: v })}
                    />
                    <p className="text-right text-[11px] text-muted-foreground">{inBB(s.f[k], tLevel.big)}</p>
                  </div>
                ))}
                  </div>
                  <p className="px-1 text-xs text-muted-foreground">
                    Los demás quedan escalonados entre el último y el primero, para que el promedio dé justo. Estos números son un punto de
                    partida nuestro: poné los del torneo que quieras practicar.
                  </p>
                </Field>
              ) : (
                <Field title="Fichas al arrancar">
                  <Pills
                    options={[
                      { label: "Un bot con muchas más que el resto", on: s.tScenario === "lider", onPick: () => set({ tScenario: "lider" }) },
                    ]}
                  />
            <Stepper label="Promedio" value={s.tAvg} step={chipStep(s.tAvg)} min={CHIP_STEP} max={5_000_000} format={fichas} onChange={(tAvg) => set({ tAvg })} />
            <div className="space-y-1.5 rounded-xl border p-3">
              {s.tChips.map((chips, i) => (
                <div key={i} className="space-y-0.5">
                  <Stepper
                    label={i === HERO ? "Vos" : `Bot ${i}`}
                    value={chips}
                    step={chipStep(chips)}
                    min={CHIP_STEP}
                    max={50_000_000}
                    format={fichas}
                    onChange={(v) => set({ tChips: s.tChips.map((x, j) => (j === i ? v : x)) })}
                  />
                  <p className="text-right text-[11px] text-muted-foreground">{inBB(chips, tLevel.big)}</p>
                </div>
              ))}
            </div>
                  <p className="px-1 text-xs text-muted-foreground">Son puntos de partida nuestros: cambiá las fichas de quien quieras.</p>
                </Field>
              )}
            </>
          )}

          {!onlyParFull && (
            <Field title="Cómo son los bots">
              <StylePicker value={s.style} onChange={(style) => set({ style })} suggested={suggested} />
            </Field>
          )}
          <BotsNote
            structure={tour ? "ciegas" : "luz"}
            variants={variants}
          />
          {tour && (
            <p className="px-1 text-xs text-muted-foreground">
              Los bots juegan contando solo fichas: no aflojan cerca de los premios. El repaso de la mano sí los cuenta.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

// ── Mesa ──────────────────────────────────────────────────────────────────

/** Cómo se dice lo último que hizo cada uno en la calle. */
function actionText(t: TableState, seat: number): RingSeat["action"] | undefined {
  const h = t.hand!
  const p = h.players.find((x) => x.seat === seat)
  if (!p) return { kind: "fold", text: t.seats[seat].stack > 0 ? "No entró" : "Afuera" }
  if (p.folded) return { kind: "fold", text: "Se fue" }
  const last = [...h.log].reverse().find((x) => x.seat === seat && x.street === h.street)
  if (!last) return undefined
  switch (last.action) {
    case "check":
      return { kind: "check", text: "Pasa" }
    case "call":
      return { kind: "check", text: "Paga" }
    case "raise": {
      // Con ciegas, antes del flop ya hay apuesta (la grande): siempre es subir.
      const before = h.log.slice(0, h.log.indexOf(last)).some((x) => x.street === h.street && x.to !== undefined)
      const blindsBet = h.street === "preflop" && t.config.structure === "ciegas"
      return { kind: "bet", text: before || blindsBet ? "Sube" : "Apuesta" }
    }
    case "allIn":
      return { kind: "bet", text: "All-in" }
    default:
      return undefined
  }
}

/** Los lugares para RingTable. `hero`: tu asiento (-1 si mirás sin jugar). `winning`: si no es la mano del juego de la mesa (Par o Full). */
export function seatsFor(t: TableState, heroName: string, hero: number = HERO, winning: { hole: Record<number, Card[]> } | null = winningCards(t.hand!)): RingSeat[] {
  const h = t.hand!
  const r = h.result
  const m = moneyOf(t)
  const positions = t.config.unit === "fichas" ? positionsOf(h) : null
  // En torneo, cada stack también en ciegas grandes.
  const stack = (n: number) => (t.config.unit === "fichas" ? `${m(n)} (${inBB(n, t.config.blinds.big)})` : m(n))
  return t.seats.map((s, i) => {
    const p = h.players.find((x) => x.seat === i)
    const shown = (i === hero && !!p?.hole.length) || (!!r && r.showdown && !!p && !p.folded)
    // Lo ganado de verdad (sin lo que le devuelven porque nadie lo pagó).
    const won = r?.pots.filter((pot) => pot.winners.includes(i) && (pot.eligible.length > 1 || !r.showdown)).reduce((sum, pot) => sum + pot.amount / pot.winners.length, 0)
    const name = i === hero ? heroName : s.name
    return {
      key: s.id,
      // Torneo: el eliminado queda sentado, sin fichas: solo el nombre.
      // Con las fichas y las BB en el mismo renglón, dos vecinos no entran a lo ancho: van abajo del nombre.
      label: i === hero ? (s.away && t.config.unit === "fichas" ? name : stack(s.stack)) : t.config.unit === "fichas" ? name : `${name} · ${stack(s.stack)}`,
      sub: i !== hero && !s.away && t.config.unit === "fichas" ? stack(s.stack) : undefined,
      hero: i === hero,
      cards: p && shown ? p.hole : undefined,
      used: winning?.hole[i],
      action: r && won ? { kind: "bet", text: `Gana ${m(won)}` } : actionText(t, i),
      chip: p && !r && p.streetBet > 0 ? m(p.streetBet) : undefined,
      pos: positions?.get(i),
      dealer: h.button === i,
      acting: !r && h.toAct === i,
    }
  })
}

/**
 * Sonidos de la mesa, comparando la mano con la de antes: reparto al empezar,
 * fichas al apostar o pagar, una carta por cada una que sale a la mesa y el
 * pozo al ganador. `off`: la mano tiene sus propios sonidos (Par o Full). Respeta el silencio de Ajustes (lo mira playSound).
 */
export function useTableSounds(hand: HandState | null | undefined, hero: number, off = false) {
  const prev = useRef<HandState | null>(null)
  useEffect(() => preloadSounds(["cardDeal", "chipLay", "chipsTap", "chipsPush", "chipsStack"]), [])
  useEffect(() => {
    const before = prev.current
    prev.current = hand ?? null
    if (!hand || !before || off) return
    if (hand.number !== before.number) {
      const cards = Math.min(8, hand.players.length * 2)
      for (let i = 0; i < cards; i++) playSound("cardDeal", { delay: i * 0.09 })
      return
    }
    for (const a of hand.log.slice(before.log.length)) {
      if (a.action === "raise" || a.action === "call" || a.action === "allIn") playSound("chipLay")
      else if (a.action === "check") playSound("chipsTap", { volume: 0.5 })
    }
    const dealt = hand.board.length - before.board.length
    for (let i = 0; i < dealt; i++) playSound("cardDeal", { delay: 0.25 + i * 0.12 })
    if (hand.result && !before.result) {
      playSound(hand.result.won[hero] ? "chipsPush" : "chipsStack", { delay: 0.3, volume: hand.result.won[hero] ? 0.8 : 0.5 })
    }
  }, [hand, hero, off])
}

/** Montos rápidos para apostar o subir: fracciones del pozo, recortadas a lo permitido. */
function quickSizes(t: TableState): { label: string; to: number }[] {
  const l = legalActions(t)!
  const h = t.hand!
  const pot = potTotal(h)
  const chip = t.config.betStep ?? t.config.chip
  const base = h.currentBet
  const out: { label: string; to: number }[] = []
  const add = (label: string, raw: number) => {
    const to = Math.min(l.maxTo, Math.max(l.minTo, Math.round(raw / chip) * chip))
    if (!out.some((o) => o.to === to)) out.push({ label, to })
  }
  add("Mínimo", l.minTo)
  add("½ pozo", base + (pot + l.toCall) / 2)
  add("Pozo", base + pot + l.toCall)
  add("All-in", l.maxTo)
  return out
}

/** Botón con la palabra arriba y el monto abajo: "Apostar $2.200" no entraba en una línea. */
const TWO_LINE = "h-auto min-h-11 flex-col gap-0 px-1 py-1 leading-tight"

export function ActionBar({ t, onAct }: { t: TableState; onAct: (a: Action) => void }) {
  const l = legalActions(t)!
  const sizes = quickSizes(t)
  // Arranca en "½ pozo" (se vuelve a montar en cada jugada: ver la key en BotTable).
  const [to, setTo] = useState(sizes[Math.min(1, sizes.length - 1)]?.to ?? l.minTo)
  const chip = t.config.betStep ?? t.config.chip
  const m = moneyOf(t)
  const raiseWord = t.hand!.currentBet === 0 ? "Apostar" : "Subir a"

  return (
    <div className="space-y-2 rounded-2xl border bg-card p-3">
      {l.canRaise && (
        <>
          <div className="flex gap-1.5">
            {sizes.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => setTo(s.to)}
                className={cn(
                  "flex-1 rounded-full border px-1 py-1 text-xs",
                  to === s.to ? "border-primary bg-primary/15 font-semibold text-primary" : "text-muted-foreground",
                )}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" disabled={to - chip < l.minTo} onClick={() => setTo(to - chip)} aria-label="Menos">
              <Minus className="h-4 w-4" />
            </Button>
            <input
              type="range"
              min={l.minTo}
              max={l.maxTo}
              step={chip}
              value={to}
              onChange={(e) => {
                const v = Number(e.target.value)
                setTo(v >= l.maxTo - chip / 2 ? l.maxTo : v)
              }}
              className="flex-1 accent-[var(--primary)]"
              aria-label="Cuánto"
            />
            <Button variant="outline" size="icon" className="h-8 w-8 rounded-full" disabled={to + chip > l.maxTo} onClick={() => setTo(Math.min(l.maxTo, to + chip))} aria-label="Más">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </>
      )}
      <div className="grid grid-cols-3 gap-2">
        <Button variant="outline" className="h-auto min-h-11" disabled={l.canCheck} onClick={() => onAct({ type: "fold" })}>
          Me voy
        </Button>
        {l.canCheck ? (
          <Button variant="outline" className="h-auto min-h-11" onClick={() => onAct({ type: "check" })}>
            Paso
          </Button>
        ) : (
          <Button variant="outline" className={TWO_LINE} onClick={() => onAct({ type: "call" })}>
            <span className="text-xs font-normal">Pago</span>
            <span className="font-semibold tabular-nums">{m(l.toCall)}</span>
          </Button>
        )}
        <Button className={cn(TWO_LINE, "font-bold")} disabled={!l.canRaise} onClick={() => onAct({ type: "raise", to })}>
          {to === l.maxTo && l.canRaise ? (
            <>
              <span className="text-xs font-normal">All-in</span>
              <span className="tabular-nums">{m(to)}</span>
            </>
          ) : (
            <>
              <span className="text-xs font-normal">{raiseWord}</span>
              <span className="tabular-nums">{m(to)}</span>
            </>
          )}
        </Button>
      </div>
    </div>
  )
}

/** Cómo se repartieron los pozos al terminar la mano. */
/** `shows`: aunque se hayan ido todos, se muestra con qué abrieron (Par o Full). */
export function PotsResult({ t, name, shows = false }: { t: TableState; name: (seat: number) => string; shows?: boolean }) {
  const r = t.hand!.result!
  const m = moneyOf(t)
  return (
    <>
      {r.pots.map((pot, k) => {
        // Un "pozo" con un solo candidato es lo que apostó de más y nadie pagó: se le devuelve.
        if (pot.eligible.length === 1 && r.showdown) {
          return (
            <div key={k} className="flex justify-between text-muted-foreground">
              <span>
                A <b className="text-foreground">{name(pot.eligible[0])}</b> le vuelven lo que nadie pagó
              </span>
              <span className="tabular-nums">{m(pot.amount)}</span>
            </div>
          )
        }
        const contested = r.pots.filter((p) => p.eligible.length > 1)
        const title = contested.length > 1 ? (contested.indexOf(pot) === 0 ? "Pozo principal" : "Pozo aparte") : null
        return (
          <div key={k} className="space-y-0.5">
            {title && (
              <div className="text-[11px] uppercase tracking-wide text-muted-foreground">
                {title} · {m(pot.amount)}
              </div>
            )}
            {pot.winners.map((w, j) => (
              <div key={w} className="flex justify-between">
                <span>
                  <b>{name(w)}</b>
                  {r.showdown && r.handNames[w] ? ` · ${r.handNames[w]}` : ""}
                </span>
                {pot.winners.length === 1 ? (
                  <span className="font-semibold text-emerald-500">+{m(pot.amount)}</span>
                ) : (
                  j === 0 && <span className="text-xs font-semibold text-emerald-500">reparten {m(pot.amount)}</span>
                )}
              </div>
            ))}
          </div>
        )
      })}
      {r.pots.filter((p) => p.eligible.length > 1).length > 1 && (
        <div className="text-xs text-muted-foreground">
          Hubo pozo aparte: el que fue all-in con menos fichas solo juega por lo que puso.
        </div>
      )}
      {!r.showdown && <div className="text-xs text-muted-foreground">{shows ? "Se fueron todos: solo se muestra la apertura." : "Se fueron todos: gana sin mostrar."}</div>}
    </>
  )
}

/** Con Nano en la mesa: si terminaste mejor que él (null: empataron). */
function NanoResult({ won }: { won: boolean | null }) {
  return (
    <div className={cn("flex items-center gap-2 rounded-2xl border p-3 text-sm", won && "border-amber-400/70 bg-amber-400/10")}>
      <Crown className={cn("h-5 w-5 shrink-0", won ? "text-amber-400" : "text-muted-foreground")} />
      {won ? (
        <span>
          <b>¡Le ganaste a {NANO_NAME}!</b> Terminaste mejor que el final boss.
        </span>
      ) : won === null ? (
        <span>
          <b>Empataste con {NANO_NAME}.</b> Queda para la revancha.
        </span>
      ) : (
        <span>
          <b>{NANO_NAME} te ganó esta vez.</b> Queda para la revancha.
        </span>
      )}
    </div>
  )
}

export function Summary({ t, heroName, onNew }: { t: TableState; heroName: string; onNew: () => void }) {
  const rows = t.seats
    .map((s, i) => ({ seat: i, name: i === HERO ? heroName : s.name, cajitas: s.cajitas, net: netResult(t, i), hero: i === HERO, nano: botLevelOf(s.id) === "nano" }))
    .sort((a, b) => b.net - a.net)
  const nano = rows.find((r) => r.nano)
  const heroRow = rows.find((r) => r.hero)!
  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="text-xl font-bold">Fin de la mesa</div>
        <div className="text-sm text-muted-foreground">{t.handsPlayed} {t.handsPlayed === 1 ? "mano jugada" : "manos jugadas"}</div>
      </div>
      {nano && <NanoResult won={heroRow.net === nano.net ? null : heroRow.net > nano.net} />}
      <div className="divide-y rounded-2xl border">
        {rows.map((r) => (
          <div key={r.seat} className={cn("flex items-center justify-between px-3 py-2", r.hero && "bg-primary/10")}>
            <span className={cn("flex items-center gap-1", r.hero && "font-semibold")}>
              {r.nano && <Crown className="h-3.5 w-3.5 text-amber-400" />}
              {r.name}
            </span>
            <span className="flex items-center gap-3 text-sm">
              <span className="text-muted-foreground">
                {r.cajitas} {r.cajitas === 1 ? "cajita" : "cajitas"}
              </span>
              <span className={cn("w-20 text-right font-semibold tabular-nums", r.net >= 0 ? "text-emerald-500" : "text-rose-500")}>
                {r.net < 0 ? `−${pesos(-r.net)}` : `+${pesos(r.net)}`}
              </span>
            </span>
          </div>
        ))}
      </div>
      <Button className="h-12 w-full text-base font-bold" onClick={onNew}>
        Nueva mesa
      </Button>
    </div>
  )
}

/** Los premios del torneo y las fichas de las otras mesas, para el repaso (null: sin premios). */
const reviewPrizes = (tour: TournamentState | null, field: FieldState | null): ReviewPrizes | null =>
  tour?.prizes ? { prizes: PRIZES[tour.prizes], others: (field?.others ?? []).flatMap((t) => Object.values(startStacks(t))) } : null

const share = (x: number) => `${x.toLocaleString("es-AR")}%`

/** Cuánto falta para cobrar y, al tocarlo, lo que cobra cada puesto. */
function PrizesBar({ table, left }: { table: PrizeTable; left: number }) {
  const [open, setOpen] = useState(false)
  const prizes: readonly number[] = PRIZES[table]
  const missing = left - prizes.length
  const bubble = missing === 1
  return (
    <div className={cn("rounded-xl border text-xs", bubble ? "border-rose-500/60 bg-rose-500/10" : "border-border")}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left">
        <span>
          {bubble ? (
            <>
              <b className="text-rose-500">Burbuja:</b> el próximo que se va no cobra.
            </>
          ) : missing > 1 ? (
            `Cobran ${prizes.length}: faltan ${missing} para cobrar.`
          ) : left > 1 ? (
            <>
              <b>Ya cobrás.</b> El próximo que se va se lleva {share(prizeOf(table, left))}.
            </>
          ) : (
            "Terminó el torneo."
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-muted-foreground">
          Premios
          <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <div className="space-y-1.5 border-t px-3 py-2">
          <ol className="grid grid-cols-3 gap-x-3 gap-y-0.5 tabular-nums">
            {prizes.map((x, i) => (
              <li key={i} className="flex justify-between">
                <span className="text-muted-foreground">{i + 1}º</span> <b>{share(x)}</b>
              </li>
            ))}
          </ol>
          <p className="text-muted-foreground">Del total de premios. {prizesNote(table)}</p>
        </div>
      )}
    </div>
  )
}

/** De dónde sale la tabla: no es la del torneo del que copiamos las ciegas. */
const prizesNote = (table: PrizeTable) =>
  `Es la tabla de ${table === 9 ? "una mesa de 9" : `un torneo de ${table} de PokerStars`}, publicada por PokerStrategy, no la del torneo de GGPoker.`

/** En la lista del final: lo que cobró cada uno. */
const outText = (tour: TournamentState, place: number) => (tour.prizes && prizeOf(tour.prizes, place) > 0 ? share(prizeOf(tour.prizes, place)) : "Afuera")
const champion = (tour: TournamentState) => (tour.prizes ? `Campeón · ${share(prizeOf(tour.prizes, 1))}` : "Campeón")

/** Lo que se cobra por terminar en ese puesto. */
const prizeText = (tour: TournamentState, place: number) => {
  if (!tour.prizes) return null
  const prize = prizeOf(tour.prizes, place)
  return prize > 0 ? `Cobrás ${share(prize)} de los premios.` : `No cobraste: faltaban ${place - PRIZES[tour.prizes].length} ${place - PRIZES[tour.prizes].length === 1 ? "puesto" : "puestos"}.`
}

/** Fin de "últimos 20": tu puesto, desde dónde arrancaste y los demás. */
function FieldSummary({ t, tour, field, heroName, onNew }: { t: TableState; tour: TournamentState; field: FieldState; heroName: string; onNew: () => void }) {
  const place = tour.places[HERO] ?? null
  const big = t.config.blinds.big
  // A Nano lo pueden cambiar de mesa y, si cae, queda solo su puesto (los nombres no se repiten).
  const nano = nanoTournamentResult(
    place,
    field.out.find((o) => o.name === NANO_NAME && o.place !== place)?.place ?? null,
    [t, ...field.others].some((x) => x.seats.some((seat) => botLevelOf(seat.id) === "nano")),
  )
  const rows = [
    ...standings(t, field).map((x) => ({ name: x.hero ? heroName : x.name, hero: x.hero, place: place === 1 ? 1 : null, right: place === 1 ? champion(tour) : inBB(x.chips, big) })),
    ...field.out.map((o) => ({ name: o.place === place ? heroName : o.name, hero: o.place === place, place: o.place as number | null, right: outText(tour, o.place) })),
  ]
  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="text-xl font-bold">{place === 1 ? "¡Ganaste el torneo!" : place ? `Terminaste ${place}º de ${field.total}` : "Dejaste el torneo"}</div>
        <div className="text-sm text-muted-foreground">
          Arrancaste {field.startRank}º en fichas{!place && `, ibas ${field.rank}º de ${playersLeft(field)}`} · {t.handsPlayed} {t.handsPlayed === 1 ? "mano" : "manos"}
        </div>
        {place && prizeText(tour, place) && <div className="text-sm font-semibold">{prizeText(tour, place)}</div>}
      </div>
      {nano !== undefined && <NanoResult won={nano} />}
      <div className="divide-y rounded-2xl border">
        {rows.map((r) => (
          <div key={r.name} className={cn("flex items-center justify-between px-3 py-1.5 text-sm", r.hero && "bg-primary/10 font-semibold")}>
            <span className="flex items-center gap-2">
              <span className="w-8 text-muted-foreground">{r.place ? `${r.place}º` : "—"}</span>
              {r.name}
            </span>
            <span className="text-muted-foreground">{r.right}</span>
          </div>
        ))}
      </div>
      <Button className="h-12 w-full text-base font-bold" onClick={onNew}>
        Nuevo torneo
      </Button>
    </div>
  )
}

/** Fin del torneo: los puestos (los que siguen en juego, por fichas). */
function TournamentSummary({ t, tour, heroName, onNew }: { t: TableState; tour: TournamentState; heroName: string; onNew: () => void }) {
  const playing = t.seats.map((_, i) => i).filter((i) => !(i in tour.places)).sort((a, b) => t.seats[b].stack - t.seats[a].stack)
  const rows = [
    ...playing.map((seat) => ({ seat, place: null as number | null })),
    ...Object.entries(tour.places)
      .map(([seat, place]) => ({ seat: Number(seat), place }))
      .sort((a, b) => a.place - b.place),
  ].sort((a, b) => (a.place ?? 0) - (b.place ?? 0))
  const heroPlace = tour.places[HERO] ?? null
  const nanoSeat = t.seats.findIndex((x) => botLevelOf(x.id) === "nano")
  const nano = nanoTournamentResult(heroPlace, tour.places[nanoSeat] ?? null, nanoSeat >= 0)
  return (
    <div className="space-y-4">
      <div className="text-center">
        <div className="text-xl font-bold">
          {heroPlace === 1 ? "¡Ganaste el torneo!" : heroPlace ? `Terminaste ${heroPlace}º` : "Dejaste el torneo"}
        </div>
        <div className="text-sm text-muted-foreground">
          {t.handsPlayed} {t.handsPlayed === 1 ? "mano" : "manos"} · nivel {Math.max(0, structureById(tour.structureId).levels.findIndex((l) => l.big === t.config.blinds.big)) + 1}
        </div>
        {heroPlace && prizeText(tour, heroPlace) && <div className="text-sm font-semibold">{prizeText(tour, heroPlace)}</div>}
      </div>
      {nano !== undefined && <NanoResult won={nano} />}
      <div className="divide-y rounded-2xl border">
        {rows.map((r) => (
          <div key={r.seat} className={cn("flex items-center justify-between px-3 py-2", r.seat === HERO && "bg-primary/10")}>
            <span className={cn("flex items-center gap-2", r.seat === HERO && "font-semibold")}>
              <span className="w-7 text-muted-foreground">{r.place ? `${r.place}º` : "—"}</span>
              {r.seat === HERO ? heroName : t.seats[r.seat].name}
            </span>
            <span className="text-sm text-muted-foreground">
              {r.place === 1 ? champion(tour) : r.place ? outText(tour, r.place) : `Sigue con ${inBB(t.seats[r.seat].stack, t.config.blinds.big)}`}
            </span>
          </div>
        ))}
      </div>
      <Button className="h-12 w-full text-base font-bold" onClick={onNew}>
        Nuevo torneo
      </Button>
    </div>
  )
}

const VERDICT_STYLE: Record<ReviewedSpot["verdict"], { icon: string; tone: string }> = {
  bien: { icon: "✓", tone: "text-emerald-500" },
  mal: { icon: "✗", tone: "text-rose-500" },
  justo: { icon: "≈", tone: "text-amber-500" },
}

function verdictText(s: ReviewedSpot): string {
  if (s.verdict === "justo") return "da casi lo mismo pagar o irte"
  const did = s.played === "fold" ? "irte" : s.played === "raise" ? "seguir (subiste)" : "pagar"
  if (s.verdict === "bien") return `${did} estuvo bien`
  return s.played === "fold" ? "te alcanzaba para pagar" : "te convenía irte"
}

/** Repaso de la mano: en cada momento en que te apostaron, pagar o irte. */
function HandReview({ spots, m = pesos }: { spots: ReviewedSpot[]; m?: (n: number) => string }) {
  const pct = (x: number) => `${Math.round(x * 100)}%`
  return (
    <div className="space-y-2 rounded-2xl border p-3 text-xs">
      <ol className="space-y-2">
        {spots.map((s) => {
          const v = VERDICT_STYLE[s.verdict]
          return (
            <li key={s.index} className="flex gap-2">
              <span className="w-12 shrink-0 text-muted-foreground">{STREET_NAMES[s.street]}</span>
              <span className="min-w-0 flex-1 space-y-0.5">
                <span className="block">
                  Pagabas {m(s.toCall)} para un pozo de {m(s.pot + s.toCall)}: necesitabas <b>{pct(s.needed)}</b>
                  {s.neededPrizes !== undefined && (
                    <>
                      {" "}
                      por las fichas y <b>{pct(s.neededPrizes)}</b> por los premios
                    </>
                  )}
                  , tenías <b className={s.equity >= (s.neededPrizes ?? s.needed) ? "text-emerald-500" : "text-rose-500"}>{pct(s.equity)}</b>.
                </span>
                <span className={cn("block font-semibold", v.tone)}>
                  {v.icon} {verdictText(s)}
                </span>
                {s.actual !== null && (
                  <span className="block text-muted-foreground">Contra sus cartas (se vieron al final): {pct(s.actual)}.</span>
                )}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="text-muted-foreground">
        Tu chance se calcula con lo que sabías: contra las manos que podía tener cada uno según cómo apostó y cuánto farolea su estilo. Como en
        &quot;¿Call o fold?&quot;, no cuenta lo que puedas ganar después.
        {spots.some((s) => s.neededPrizes !== undefined) &&
          " En torneo vale lo que hace falta por los premios (ICM), que supone que todos juegan igual de bien."}
      </p>
    </div>
  )
}

/** "Difícil", "Difícil + Nano"… según los bots sentados. */
function tableLevelLabel(t: TableState): string {
  const levels = t.seats.slice(1).map((s) => botLevelOf(s.id))
  const rest = levels.find((l): l is Difficulty => l !== "nano")
  const base = rest ? DIFFICULTY_NAMES[rest] : ""
  return levels.includes("nano") ? (base ? `${base} + ${NANO_NAME}` : NANO_NAME) : base
}

/** Pantalla completa de la mesa contra bots: la de La Cajita o la de Torneo. */
export function BotTable({
  mode,
  heroName = "Vos",
  difficulty = "media",
  level = null,
  suggested = null,
  lastTwenty = false,
  challengeNano = false,
  onHand,
}: {
  /** La Cajita (con luz) o Torneo (ciegas que suben). */
  mode: PokerMode
  heroName?: string
  /** Dificultad de Entrenar según tu nivel (la de los bots por defecto). */
  difficulty?: Difficulty
  /** Tu nivel de Entrenar (null sin nombre elegido): desbloquea a Nano. */
  level?: number | null
  /** Estilo que entrena tu falla: la mesa nueva arranca con ese. */
  suggested?: BotStyle | null
  /** Torneo: "Últimos 20" (varias mesas) en vez de la mesa final. */
  lastTwenty?: boolean
  /** Al terminar cada mano: dónde fue y cómo la jugaste. */
  /** Sentarse directo con Nano (desde el aviso de nivel 9, que ya mostró su intro). */
  challengeNano?: boolean
  onHand?: (place: HandPlace, stats: HandStats) => void
}) {
  const nanoUnlocked = (level ?? 0) >= NANO_UNLOCK_LEVEL
  const [table, setTable] = useState<TableState | null>(null)
  /** Si la mano es de Par o Full, lo suyo (cartas de la mesa, aperturas, cambio). Las fichas y la mano son las de `table`. */
  const [pfHand, setPfHand] = useState<PFState | null>(null)
  const pf = useMemo(() => (pfHand && table ? { ...pfHand, table } : null), [pfHand, table])
  const setPf = useCallback((s: PFState) => {
    setPfHand(s)
    setTable(s.table)
  }, [])
  /** Torneo en curso (null: mesa de la casa). */
  const [tour, setTour] = useState<TournamentState | null>(null)
  /** Las otras mesas del torneo (null: hay una sola). */
  const [field, setField] = useState<FieldState | null>(null)
  const [setup, setSetup] = useState<Setup>(() => defaultSetup(mode))
  const [ended, setEnded] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [loaded, setLoaded] = useState(false)
  /**
   * Por qué jugó así cada bot en la mano. Se muestra recién al terminar la
   * mano: durante la mano sería ver sus cartas ("bluff con 30%").
   */
  const [thoughts, setThoughts] = useState<Thought[]>([])
  const [showThoughts, setShowThoughts] = useState(false)
  /** Repaso de la mano: se calcula al tocar el botón (simula, así que no en cada render). */
  const [review, setReview] = useState<ReviewedSpot[] | null>(null)
  const [showReview, setShowReview] = useState(false)
  /** Cómo venís jugando en esta mesa (Nano lo usa para adaptarse). */
  const [reads, setReads] = useState<PlayerReads>(EMPTY_READS)
  /** Número de la última mano ya contada en Uso (para no contarla dos veces). */
  const countedHand = useRef<number | null>(null)
  /** Mientras se anuncia el juego de la mano, al repartir. */
  const [announce, setAnnounce] = useState(false)
  /** Mesa con Nano recién armada: primero su intro y después se reparte. */
  const [intro, setIntro] = useState<Setup | null>(null)

  // Retomar la mesa guardada (en useEffect: el reparto es al azar y no puede salir en el servidor).
  useEffect(() => {
    moveOldTournament()
    moveOldParFull()
    let saved = load<TableState>(TABLE_KEYS[mode])
    if (saved?.hand && mode === "cajita") {
      // Lo guardado aparte dice si la mano es de Par o Full (null en los demás juegos).
      const s = load<PFState>(PF_KEY)
      if (s?.table?.hand?.number === saved.hand.number) setPfHand(s)
      // Sin lo suyo la mano no se puede seguir: la mesa se arma de nuevo.
      else if (saved.config.parFull === "solo") saved = null
    }
    // Una mesa que rotaba con Manhattan Short sigue sin él (si era el único juego, se termina así).
    if (saved && saved.config.variants.some(isOffered)) saved.config.variants = saved.config.variants.filter(isOffered)
    if (saved?.hand) setTable(saved)
    // Una mano que ya había terminado antes de cerrar no se cuenta de nuevo.
    if (saved?.hand?.result) countedHand.current = saved.hand.number
    if (saved?.hand && mode === "torneo") {
      setTour(load<TournamentState>(TOUR_KEY))
      setField(load<FieldState>(FIELD_KEY))
    }
    setSetup(loadSetup(mode))
    const r = load<PlayerReads>(READS_KEYS[mode])
    if (saved?.hand && r) setReads({ ...EMPTY_READS, ...r })
    setLoaded(true)
  }, [mode])
  useEffect(() => {
    if (loaded) save(TABLE_KEYS[mode], ended ? null : table)
  }, [table, ended, loaded, mode])
  useEffect(() => {
    if (loaded && mode === "cajita") save(PF_KEY, ended ? null : pfHand)
  }, [pfHand, ended, loaded, mode])
  useEffect(() => {
    if (loaded) save(READS_KEYS[mode], ended ? null : reads)
  }, [reads, ended, loaded, mode])
  useEffect(() => {
    if (loaded && mode === "torneo") save(TOUR_KEY, ended ? null : tour)
  }, [tour, ended, loaded, mode])
  useEffect(() => {
    if (loaded && mode === "torneo") save(FIELD_KEY, ended ? null : field)
  }, [field, ended, loaded, mode])
  // Al terminar cada mano, sumar lo que hiciste (addHandToReads no cuenta dos veces la misma).
  const finished = table?.hand?.result ? table.hand : null
  useEffect(() => {
    // Par o Full no: las rondas son otras y nadie apuesta sin tener con qué abrir.
    if (finished && table && !pfHand) setReads((prev) => addHandToReads(prev, finished, HERO, table.config.structure))
  }, [finished, table, pfHand])
  // Contar cada mano terminada (Configuración → Uso).
  useEffect(() => {
    if (!finished || !table || countedHand.current === finished.number) return
    countedHand.current = finished.number
    track("poker", "bot_hand", pfHand ? "par-full" : table.config.structure)
    // Par o Full no tiene con qué compararse en "Qué jugador sos".
    if (!onHand || pfHand) return
    const inHand = finished.players.some((p) => p.seat === HERO)
    const { structure, blinds } = table.config
    const place: HandPlace = {
      kind: tour ? "torneo" : structure,
      ...finished.variant,
      players: finished.players.length + (inHand ? 0 : 1),
    }
    // Simula para juzgar tus decisiones: después de mostrar el resultado, sin
    // trabar la pantalla. No se cancela si pasás rápido a la mano siguiente.
    setTimeout(() => onHand(place, handStats(finished, HERO, structure, blinds.big, Math.random, BOT_TRIALS[finished.variant.game], bluffMixAt(table), startStacks(table), reviewPrizes(tour, field))), 400)
  }, [finished, table, tour, field, onHand, pfHand])

  // Torneo: al terminar cada mano, los que se quedaron sin fichas quedan afuera con su puesto.
  useEffect(() => {
    if (!tour || field || !finished || !table) return
    const r = eliminate(table, tour)
    if (r.tour === tour) return
    setTour(r.tour)
    setTable(r.table)
  }, [finished, table, tour, field])

  // Últimos 20: las otras mesas juegan su mano mientras jugás la tuya, de a
  // ratitos para no trabar la pantalla. Se guarda al terminar cada mesa.
  const waiting = !ended && field ? field.others.findIndex((t) => t.hand && !t.hand.result) : -1
  useEffect(() => {
    if (!field || waiting < 0) return
    let t = field.others[waiting]
    let id: ReturnType<typeof setTimeout>
    const tick = () => {
      const until = performance.now() + 10
      do t = stepOther(t)
      while (!t.hand!.result && performance.now() < until)
      if (t.hand!.result) setField({ ...field, others: field.others.map((x, i) => (i === waiting ? t : x)) })
      else id = setTimeout(tick, 25)
    }
    id = setTimeout(tick, 25)
    return () => clearTimeout(id)
  }, [field, waiting])
  // Cuando terminaron todas las mesas: quiénes cayeron y en qué puesto.
  useEffect(() => {
    if (!field || !tour || !table?.hand || !roundDone(table, field) || field.settled === table.hand.number) return
    const r = settleRound(table, field)
    setTable(r.hero)
    setField(r.field)
    if (r.heroPlace !== null) setTour({ ...tour, places: { [HERO]: r.heroPlace } })
  }, [field, table, tour])

  const start = (s: Setup) => {
    save(SETUP_KEYS[mode], s)
    setSetup(s)
    const config: TableConfig = {
      ...DEFAULT_CONFIG,
      cajita: s.cajita,
      structure: "luz",
      luz: s.luz,
      variants: variantsOf(s, mode),
      ...(parFullOf(s, mode) && { parFull: parFullOf(s, mode) }),
    }
    const botLevel = s.botLevel === "auto" ? difficulty : s.botLevel
    track("poker", "bot_table", s.nano && nanoUnlocked ? "nano" : botLevel)
    const chips = mode === "torneo" && lastTwenty ? fieldStacks(s.f, CHIP_STEP) : null
    if (chips && "error" in chips) return
    const players = [{ id: "vos", name: heroName }, ...makeBots(botLevel, chips ? s.f.left - 1 : s.bots, s.nano && nanoUnlocked, Math.random, s.style)]
    setReads(EMPTY_READS)
    countedHand.current = null // las manos vuelven a empezar en 1
    setEnded(false)
    setThoughts([])
    setShowThoughts(false)
    setReview(null)
    setShowReview(false)
    setField(null)
    if (mode === "torneo") {
      const st = structureById(s.tStructure)
      const startLevel = chips ? s.f.level : s.tLevel
      const level = st.levels[startLevel]
      const tConfig: TableConfig = {
        ...config,
        structure: "ciegas",
        unit: "fichas",
        chip: 1,
        cajita: st.startStack,
        blinds: { small: level.small, big: level.big },
        ante: level.ante,
        betStep: level.small,
      }
      setTour(newTournament(st.id, startLevel, s.tLevelBy, s.tLevelBy === "hands" ? s.tEveryHands : s.tEveryMinutes, Date.now(), chips ? s.f.left : s.bots + 1))
      if (chips) {
        const cap = fieldCap(s)
        const made = newField(tConfig, players, chips.stacks, cap)
        const r = nextRound(made.hero, made.field, level)
        setField(r.field)
        setTable(dealTo(r.hero, cap))
        return
      }
      const t = createTable(tConfig, players)
      t.seats.forEach((seat, i) => (seat.stack = s.tChips[i] ?? s.tAvg))
      setTable(startHand(t))
      return
    }
    setTour(null)
    dealCajita(createTable(config, players))
  }

  // Desde el aviso de nivel 9: con lo último que armaste, y Nano sentado. Una sola vez.
  const challenged = useRef(false)
  useEffect(() => {
    if (!challengeNano || !loaded || table || challenged.current) return
    challenged.current = true
    start({ ...setup, nano: true, games: gamesConfig(setup.games).parFull === "solo" || setup.games.length === 0 ? [...TABLE_GAMES] : setup.games })
    // `start` cambia en cada render; solo importa cuándo terminó de cargar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [challengeNano, loaded, table])

  /** La mano siguiente de la mesa de La Cajita, con el juego que toca. */
  const dealCajita = (t: TableState, sitOut: number[] = []) => {
    const game = gameForHand(t, t.handsPlayed + 1)
    // Si la mesa cambia de juego, se anuncia y los bots esperan.
    setAnnounce(rotates(t.config))
    if (game === "parFull") return setPf(startParFull(t, Math.random, sitOut))
    setPfHand(null)
    setTable(startHand(t, Math.random, undefined, sitOut, game))
  }

  useEffect(() => {
    if (!announce) return
    const id = setTimeout(() => setAnnounce(false), ANNOUNCE_MS)
    return () => clearTimeout(id)
  }, [announce])
  const paused = confirmEnd || announce

  // Los bots juegan solos, con una pausa para poder seguirlos.
  // Mientras está abierto "¿Terminar la mesa?" la mesa queda en pausa.
  const toAct = table?.hand?.toAct ?? null
  const busy = useRef(false)
  useEffect(() => {
    if (!table || pfHand || toAct === null || toAct === HERO || paused) return
    const id = setTimeout(() => {
      if (busy.current) return
      busy.current = true
      try {
        const h = table.hand!
        const r = botAct(table, Math.random, { reads: { [HERO]: reads } })
        setThoughts((prev) => [...prev, { seat: toAct, stage: STREET_NAMES[h.street], reason: r.decision.reason }])
        setTable(r.table)
      } finally {
        busy.current = false
      }
    }, BOT_DELAY_MS)
    return () => clearTimeout(id)
  }, [table, pfHand, toAct, reads, paused])
  useParFullHand(pf, setPf, (t) => setThoughts((prev) => [...prev, t]), paused)

  const onAct = (a: Action) => (pf ? setPf(actParFull(pf, a)) : setTable((t) => (t ? act(t, a) : t)))
  useTableSounds(table?.hand, HERO, !!pfHand)

  /** `sitOut`: con luz, no entrás a la mano (no ponés la luz y mirás). Los bots entran siempre. */
  const nextHand = (sitOut = false) => {
    if (!table) return
    let t = table
    if (tour && field) {
      if (tournamentOver(tour, HERO) || field.settled !== t.hand?.number) return
      const level = structureById(tour.structureId).levels[levelIndex(tour, t.handsPlayed, Date.now())]
      const r = nextRound(t, field, level)
      setThoughts([])
      setShowThoughts(false)
      setReview(null)
      setShowReview(false)
      setField(r.field)
      setTable(dealTo(r.hero, field.cap))
      return
    }
    if (tour) {
      // Torneo: sin recompra; las ciegas del nivel que toca.
      if (tournamentOver(tour, HERO) || t.seats.filter((_, i) => alive(t, i)).length < 2) return
      t = withLevel(t, structureById(tour.structureId).levels[levelIndex(tour, t.handsPlayed, Date.now())])
    }
    t.seats.forEach((_, i) => {
      if (!tour && i !== HERO && botWantsCajita(t, i)) t = requestCajita(t, i)
    })
    const withChips = t.seats.filter((s) => s.stack + s.pending > 0)
    if (t.seats[HERO].stack === 0 && t.seats[HERO].pending === 0) return // tiene que pedir cajita o terminar
    if (withChips.length < (sitOut ? 3 : 2)) return
    setThoughts([])
    setShowThoughts(false)
    setReview(null)
    setShowReview(false)
    if (tour) setTable(startHand(t))
    else dealCajita(t, sitOut ? [HERO] : [])
  }

  const pfWinning = useMemo(() => (pf?.table.hand?.result ? winningParFull(pf) : null), [pf])
  const seats = useMemo(() => {
    if (!table?.hand) return []
    return pf ? parFullSeats(pf, seatsFor(table, heroName, HERO, pfWinning)) : seatsFor(table, heroName)
  }, [table, heroName, pf, pfWinning])
  // Momentos en que te apostaron (sin chances: es rápido). Sin ninguno no hay repaso.
  const spotCount = useMemo(
    () => (table?.hand?.result && !pfHand ? reviewSpots(table.hand, HERO, table.config.structure, table.config.blinds.big, startStacks(table)).length : 0),
    [table, pfHand],
  )
  const openReview = () => {
    if (!table?.hand) return
    if (!review) setReview(reviewHand(table.hand, HERO, table.config.structure, table.config.blinds.big, Math.random, undefined, true, bluffMixAt(table), startStacks(table), reviewPrizes(tour, field)))
    setShowReview((v) => !v)
  }

  // Torneo por minutos: un reloj para mostrar cuánto falta para que suban las ciegas.
  const [clock, setClock] = useState(() => Date.now())
  const ticking = tour?.levelBy === "minutes" && !ended
  useEffect(() => {
    if (!ticking) return
    const id = setInterval(() => setClock(Date.now()), 1000)
    return () => clearInterval(id)
  }, [ticking])

  if (!loaded || (challengeNano && !table && !challenged.current)) return null
  if (!table)
    return loaded ? (
      <>
      <SetupScreen
        mode={mode}
        field={lastTwenty}
        initial={{ ...setup, ...(suggested && { style: suggested }) }}
        onStart={(s) => (s.nano && nanoUnlocked ? setIntro(s) : start(s))} playerDifficulty={difficulty} nanoUnlocked={nanoUnlocked} suggested={suggested} />
        {intro && (
          <NanoIntro
            onDone={() => {
              setIntro(null)
              start(intro)
            }}
          />
        )}
      </>
    ) : null
  const newTable = () => {
    setTable(null)
    setPfHand(null)
    setTour(null)
    setField(null)
    setEnded(false)
  }
  if (ended && tour && field) return <FieldSummary t={table} tour={tour} field={field} heroName={heroName} onNew={newTable} />
  if (ended && tour) return <TournamentSummary t={table} tour={tour} heroName={heroName} onNew={newTable} />
  if (ended) return <Summary t={table} heroName={heroName} onNew={newTable} />

  const h = table.hand!
  const r = h.result
  const heroTurn = toAct === HERO && !r
  const heroBroke = !!r && table.seats[HERO].stack === 0 && table.seats[HERO].pending === 0
  const canAsk = !tour && canRequestCajita(table, HERO)
  const m = moneyOf(table)
  // Torneo: tu puesto si ya terminó para vos (eliminado o campeón).
  const heroPlace = tour && tournamentOver(tour, HERO) ? tour.places[HERO] : null
  // El nivel de la mano en juego: el de sus ciegas (con minutos, el reloj puede ir adelante).
  const levelNow = tour ? Math.max(0, structureById(tour.structureId).levels.findIndex((l) => l.big === table.config.blinds.big)) : 0
  const levelNext = tour ? levelIndex(tour, table.handsPlayed, clock) : 0
  const untilNext = tour ? untilNextLevel(tour, table.handsPlayed, clock) : null
  /** Últimos 20: tu mano terminó pero en alguna mesa siguen jugando. */
  const othersPlaying = !!field && !!r && field.settled !== h.number
  const heroPlayer = h.players.find((p) => p.seat === HERO)
  const winners = r ? Object.keys(r.won).map(Number) : []
  const winning = pf ? null : winningCards(h)
  /** A quién se espera (en Par o Full también puede ser al que cambia cartas). */
  const waitingFor = pf ? parFullTurn(pf) : toAct
  const game = pf ? "parFull" as const : h.variant
  const rotating = !tour && rotates(table.config)
  const seatName = (seat: number) => (seat === HERO ? heroName : table.seats[seat].name)
  const smallCards = !!pf || GAMES[h.variant.game].holeCount >= 4
  // Con luz podés no entrar a la mano siguiente, si quedan al menos dos bots con fichas.
  const canSitOut =
    table.config.structure === "luz" && table.seats.filter((s, i) => i !== HERO && s.stack + s.pending > 0).length >= 2

  return (
    <div className={cn("space-y-3", deckClass(h.variant.deck))}>
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Mano {h.number} ·{" "}
          {!rotating && `${gameName(game)} · `}
          {table.config.structure === "luz"
            ? `Luz ${m(table.config.luz)}`
            : `Ciegas ${m(table.config.blinds.small)}/${m(table.config.blinds.big)}${table.config.ante ? ` · ante ${m(table.config.ante)}` : ""}`}
        </span>
        <span className="flex items-center gap-1">
          <Bot className="h-3 w-3" /> Bots {tableLevelLabel(table)}
        </span>
      </div>

      {tour && (
        <div className="flex items-center justify-between rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs">
          <span className="font-semibold">
            Nivel {levelNow + 1}
            <span className="font-normal text-muted-foreground"> · quedan {field ? `${playersLeft(field)} · vas ${field.rank}º` : table.seats.filter((_, i) => alive(table, i)).length}</span>
          </span>
          <span className="text-muted-foreground">
            {levelNext > levelNow
              ? "Suben en la mano siguiente"
              : untilNext === null
                ? "Último nivel"
                : tour.levelBy === "hands"
                  ? `Suben en ${untilNext} ${untilNext === 1 ? "mano" : "manos"}`
                  : `Suben en ${Math.floor(untilNext / 60_000)}:${String(Math.floor((untilNext % 60_000) / 1000)).padStart(2, "0")}`}
          </span>
        </div>
      )}

      {tour?.prizes && (
        <PrizesBar table={tour.prizes} left={field ? playersLeft(field) : table.seats.filter((_, i) => alive(table, i)).length} />
      )}

      {rotating && (
        <div key={h.number} className="animate-bubble-pop rounded-xl border border-primary/40 bg-primary/10 px-3 py-1.5 text-center">
          <div className="text-lg font-black leading-tight">{gameName(game)}</div>
          <div className="text-xs text-muted-foreground">{gameRule(game)}</div>
        </div>
      )}
      {pf && <ParFullPhase s={pf} name={seatName} />}
      {field?.news && !r && <p className="px-1 text-center text-xs font-semibold text-primary">{field.news}</p>}

      <div className="relative">
        <RingTable
          seats={seats}
          // Con manos de 4–5 cartas y la mesa en el medio no entra todo en tamaño grande.
          heroCardSize={smallCards ? "sm" : "md"}
          center={
            <>
              {pf && <ParFullBoard s={pf} winning={pfWinning} />}
              {h.board.length > 0 && (
                <CardRow
                  cards={h.board}
                  size={GAMES[h.variant.game].holeCount >= 4 ? "xs" : "sm"}
                  used={winning?.board}
                  className="flex-nowrap justify-center"
                />
              )}
              <PotPill>Pozo {m(r ? r.pots.reduce((s, p) => s + p.amount, 0) : potTotal(h))}</PotPill>
            </>
          }
        />
        {announce && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center" role="status">
            <div className="animate-bubble-pop rounded-2xl border-2 border-primary bg-background px-6 py-4 text-center shadow-2xl">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{h.number === 1 ? "Arrancamos con" : "Ahora se juega"}</div>
              <div className="text-3xl font-black leading-tight text-primary">{gameName(game)}</div>
              <div className="text-sm">{gameRule(game)}</div>
            </div>
          </div>
        )}
      </div>

      {r ? (
        <div className="space-y-2 rounded-2xl border bg-card p-3 text-sm">
          <PotsResult t={table} name={seatName} shows={!!pf && shownOpenings(pf).length > 0} />
          {pf && <ParFullOpenings s={pf} name={seatName} />}
          {r.showdown && heroPlayer && !heroPlayer.folded && !winners.includes(HERO) && r.handNames[HERO] && (
            <div className="text-xs text-muted-foreground">Vos: {r.handNames[HERO]}</div>
          )}
          {heroPlace !== null ? (
            <div className="space-y-2 pt-1">
              <p className={cn("text-center font-semibold", heroPlace === 1 ? "text-amber-400" : "")}>
                {heroPlace === 1 ? "¡Ganaste el torneo!" : `Quedaste afuera: terminaste ${heroPlace}º${field ? ` de ${field.total}` : ""}.`}
                {prizeText(tour!, heroPlace) && <span className="block text-sm">{prizeText(tour!, heroPlace)}</span>}
              </p>
              <Button className="w-full font-bold" onClick={() => setEnded(true)}>
                Ver cómo terminó
              </Button>
            </div>
          ) : (
          <>
          {rotating && (
            <p className="pt-1 text-center text-sm">
              Sigue: <b className="text-primary">{gameName(gameForHand(table, table.handsPlayed + 1))}</b>
            </p>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {canAsk && (
              <Button variant="outline" className="flex-1" onClick={() => setTable(requestCajita(table, HERO))}>
                Pedir cajita
              </Button>
            )}
            {!heroBroke && canSitOut && (
              <Button variant="outline" className="flex-1" onClick={() => nextHand(true)}>
                No entro
              </Button>
            )}
            {(!heroBroke || othersPlaying) && (
              <Button className="flex-1 font-bold" disabled={othersPlaying} onClick={() => nextHand()}>
                {othersPlaying ? "Terminan las otras mesas…" : "Siguiente mano"}
              </Button>
            )}
          </div>
          </>
          )}
          {field && !othersPlaying && field.outElsewhere > 0 && (
            <p className="text-center text-xs text-muted-foreground">
              {field.outElsewhere === 1 ? "Cayó uno" : `Cayeron ${field.outElsewhere}`} en las otras mesas.
            </p>
          )}
          {heroBroke && !tour && <p className="text-xs text-muted-foreground">Te quedaste sin fichas: pedí otra cajita o terminá.</p>}
          {table.seats[HERO].pending > 0 && <p className="text-xs text-muted-foreground">Tu cajita entra en la mano siguiente.</p>}
        </div>
      ) : pf && (pf.waiting || pf.toChange === HERO) ? (
        <ParFullPanel s={pf} onChange={setPf} name={seatName} />
      ) : heroTurn ? (
        <div className="space-y-2">
          {pf && <OpeningNote s={pf} />}
          <ActionBar key={pf ? pf.log.length : h.log.length} t={table} onAct={onAct} />
        </div>
      ) : (
        <div className="flex h-[52px] items-center justify-center rounded-2xl border border-dashed text-sm text-muted-foreground">
          {!heroPlayer ? "No entraste a esta mano: miran los bots…" : heroPlayer.folded ? "Te fuiste: miran los bots…" : `${pf && pf.toChange !== null ? "Cambia" : "Piensa"} ${table.seats[waitingFor ?? 0]?.name ?? ""}…`}
        </div>
      )}

      {r && spotCount > 0 && (
        <div className="space-y-2">
          <Button variant="outline" size="sm" className="w-full" onClick={openReview}>
            {showReview ? "Ocultar repaso" : "Repaso de la mano"}
          </Button>
          {showReview && review && <HandReview spots={review} m={m} />}
        </div>
      )}

      {r && thoughts.length > 0 && (
        <div className="space-y-2">
          <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setShowThoughts((v) => !v)}>
            {showThoughts ? "Ocultar" : "Ver cómo pensaron los bots"}
          </Button>
          {showThoughts && (
            <ol className="space-y-1.5 rounded-2xl border p-3 text-xs">
              {thoughts.map((th, k) => (
                <li key={k} className="flex gap-2">
                  <span className={cn("shrink-0 text-muted-foreground", pf ? "w-20" : "w-16")}>{th.stage}</span>
                  <span>
                    <b>{table.seats[th.seat].name}</b> · {th.reason}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      {tour && <PositionsHelp h={h} />}
      {/* En Par o Full el estilo de cada bot no cuenta; las reglas están en Aprender. */}
      {!pf && <WhoIsWho t={table} />}

      <div className="flex items-center justify-between gap-2 pt-1">
        {!r && canAsk ? (
          <Button variant="ghost" size="sm" onClick={() => setTable(requestCajita(table, HERO))}>
            Pedir cajita
          </Button>
        ) : (
          <span />
        )}
        <Button
          variant="outline"
          size="sm"
          className="border-destructive/60 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setConfirmEnd(true)}
        >
          {tour ? "Dejar el torneo" : "Terminar mesa"}
        </Button>
      </div>

      <AlertDialog open={confirmEnd} onOpenChange={setConfirmEnd}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tour ? "¿Dejar el torneo?" : "¿Terminar la mesa?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {tour
                ? "Vas a ver cómo iba cada uno y el torneo se cierra. No vas a poder seguirlo."
                : "Vas a ver el resumen y la mesa se cierra. No vas a poder seguir jugando esta mesa."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Seguir jugando</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => setEnded(true)}>{tour ? "Dejar el torneo" : "Terminar mesa"}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
