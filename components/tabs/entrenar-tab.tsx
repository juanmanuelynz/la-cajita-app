"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as db from "@/lib/database"
import { getTodayLocalDate } from "@/lib/formatters"
import { enqueue, flushPending } from "@/lib/offline"
import { sendPending } from "@/lib/offline-send"
import type { Player } from "@/lib/types"
import { DAILY_GOAL, goalPoints } from "@/lib/poker/daily-goal"
import { isGameFree, isMastered, ONLY_HOLDEM_LONG, levelFor, type DrillId, type TrainingSeat, type TrainingStreet, type WeakSpot } from "@/lib/poker/training"
import { difficultyForLevel, type Difficulty } from "@/lib/poker/difficulty"
import { LessonContext, TrainingContext } from "@/components/training/drill-shell"
import { LessonPeek, type PeekedLesson } from "@/components/training/lesson-peek"
import { TrainerCard, useTrainingProgress } from "@/components/training/progress-panel"
import { PracticeSession, QuickSession } from "@/components/training/practice-session"
import { BankSimulator } from "@/components/training/bank-simulator"
import { BankScene, DrillScene, Felt, FieldScene, QuickScene, TableScene } from "@/components/training/drill-scenes"
import { MasteryBadge, MasteryLegend, masteryLine } from "@/components/training/mastery"
import { PreflopVsDrill } from "@/components/training/preflop-vs-drill"
import { DailyChallenge } from "@/components/training/daily-challenge"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { IconTabsList } from "@/components/icon-tabs"
import { WhoWinsDrill } from "@/components/training/who-wins-drill"
import { UsableDrill } from "@/components/training/usable-drill"
import { PreflopDrill } from "@/components/training/preflop"
import { CompareDrill } from "@/components/training/compare-drill"
import { LuzDrill } from "@/components/training/luz-drill"
import { OutsDrill } from "@/components/training/outs-drill"
import { PotOddsDrill } from "@/components/training/pot-odds-drill"
import { EquityCalculator } from "@/components/training/equity-calculator"
import { PokerAprender } from "@/components/training/poker-aprender"
import { GameDeckPicker, ModeSwitch, VariantFilterButton } from "@/components/training/game-picker"
import { TableVariantContext } from "@/components/training/table-view"
import { deckClass } from "@/components/training/playing-card"
import { BubbleDrill } from "@/components/training/bubble-drill"
import { CallShoveDrill } from "@/components/training/call-shove-drill"
import { GtoDrill } from "@/components/training/gto-drill"
import { BetOrCheckDrill, CallDownDrill, SemiBluffDrill, ShoveDrill } from "@/components/training/ev-drills"
import { PlayerTypeCard } from "@/components/training/player-type-card"
import type { BotStyle } from "@/lib/poker/bot-styles"
import type { HandPlace, HandStats } from "@/lib/poker/player-type"
import { markNanoSeen, nanoSeen, NanoUnlock } from "@/components/training/nano-unlock"
import { BotTable, NANO_UNLOCK_LEVEL, savedTableInfo, type SavedTable } from "@/components/training/bot-table"
import type { DeckType } from "@/lib/poker/cards"
import { track } from "@/lib/track"
import { HOLDEM_LONG, matches, MIXED, MODES, pickVariant, POKER_MODES, validFilter, type PokerMode, type VariantFilter } from "@/lib/poker/modes"
import { decksOf, GAMES, type GameId, type Variant } from "@/lib/poker/variants"
import type { TrainingProgress } from "@/lib/types"
import { cn } from "@/lib/utils"
import { useBackToClose } from "@/hooks/use-back-to-close"
import { Button } from "@/components/ui/button"
import {
  Trophy,
  Zap,
  GraduationCap,
  ChevronLeft,
  Calculator,
  Dumbbell,
} from "lucide-react"

type Subtab = "ejercicios" | "calculadora" | "aprender"
/** Lo que se elige en el menú. Te suben / te resuben guardan sus respuestas como `preflopVs`. */
type DrillChoice = Exclude<DrillId, "preflopVs"> | "vsOpen" | "vs3bet"

const toDrillId = (id: DrillChoice): DrillId => (id === "vsOpen" || id === "vs3bet" ? "preflopVs" : id)

/**
 * Nombre de cada ejercicio. Cuáles se ven en el menú y en qué orden sale de
 * MODES (lib/poker/modes.ts); los demás (HIDDEN_DRILLS) se abren solo desde
 * donde los enlacen.
 */
const LABELS: Record<DrillChoice, string> = {
  usable: "¿Qué tenés?",
  whoWins: "¿Quién gana?",
  compare: "¿Cuál es mejor?",
  luz: "Con luz",
  preflop: "Posiciones",
  vsOpen: "Te suben",
  vs3bet: "Te resuben",
  outs: "Outs",
  potOdds: "¿Call o fold?",
  shove: "¿All-in o fold?",
  gto: "GTO river",
  betOrCheck: "¿Apostar o pasar?",
  semiBluff: "Bluffs con chances",
  callDown: "¿Qué le queda?",
  bubble: "La burbuja",
  callShove: "¿Pagás el all-in?",
}

/** El juego elegido en Calc y en las lecciones. */
const STORAGE_KEY = "la-cajita:entrenar"
/** La Cajita o Torneo, y con qué juegos practicar en cada uno. */
const MODE_KEY = "la-cajita:entrenar:modo"

/** Aciertos de un ejercicio (Te suben y Te resuben se guardan juntos). */
function drillTally(p: TrainingProgress | null, id: DrillChoice) {
  const t = p?.byDrill[toDrillId(id)]
  return t ? { right: t.right, total: t.total } : null
}

/** El menú de un modo: jugar una mesa, una tanda mezclada, o un ejercicio (cada tarjeta muestra cómo te va). */
function DrillMenu({
  mode,
  onOpen,
  onPlay,
  onLastTwenty,
  onQuick,
  onBank,
  progress,
}: {
  mode: PokerMode
  onOpen: (d: DrillChoice) => void
  /** Sentarse a la mesa del modo (o seguir la que quedó abierta). */
  onPlay: (open: SavedTable | null) => void
  onLastTwenty: () => void
  onQuick: () => void
  /** La sequía (simulador de banca). */
  onBank: () => void
  progress: TrainingProgress | null
}) {
  // Se lee en el navegador (localStorage); el menú se vuelve a montar al cerrar la mesa.
  const [openTable, setOpenTable] = useState<SavedTable | null>(null)
  useEffect(() => setOpenTable(savedTableInfo(mode)), [mode])
  const tour = mode === "torneo"
  return (
    <div className="space-y-4 pt-1">
      <section className="space-y-2">
        <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jugar</h3>
        {/* La mesa del modo: la tarjeta grande, con la mesa a lo ancho. */}
        <button
          type="button"
          onClick={() => onPlay(openTable)}
          className="relative block w-full overflow-hidden rounded-2xl border-2 border-primary/60 bg-card text-left shadow-[0_4px_0_0] shadow-primary/30 transition-all active:translate-y-0.5 active:shadow-none"
        >
          <Felt className="h-[112px]">
            <div className="scale-[1.35]">
              <TableScene />
            </div>
            {openTable && (
              <span className="absolute left-2 top-2 rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold uppercase leading-4 text-primary-foreground">
                Abierta
              </span>
            )}
          </Felt>
          <div className="flex items-center gap-3 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-lg font-black leading-tight">
                {!tour ? "Mesa de La Cajita" : openTable?.field ? "Últimos 20" : "Mesa final"}
              </div>
              <div className="text-xs text-muted-foreground">
                {openTable
                  ? `${tour ? "Sigue tu torneo" : "Sigue abierta tu mesa"}${openTable.handsPlayed > 0 ? ` (${openTable.handsPlayed} ${openTable.handsPlayed === 1 ? "mano jugada" : "manos jugadas"})` : ""}. Tocá para seguir.`
                  : tour
                    ? "Contra bots, con ciegas que suben. El que se queda sin fichas, afuera."
                    : "Con luz, contra bots. El juego va cambiando y entra Par o Full."}
              </div>
            </div>
            <span className="flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-base font-black text-primary-foreground shadow-[0_3px_0_0] shadow-primary/40">
              {openTable ? "Seguir" : "Jugar"}
            </span>
          </div>
        </button>
        {/* Últimos 20: el torneo avanzado, con varias mesas. */}
        {tour && !openTable && (
          <button
            type="button"
            onClick={onLastTwenty}
            className="flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 border-border bg-card py-2 pl-3 pr-2 text-left transition-all active:scale-[0.98] active:bg-muted"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 font-bold">
                <Trophy className="h-4 w-4 fill-primary/30 text-primary" />
                Últimos 20
              </div>
              <div className="text-xs text-muted-foreground">Elegí con cuántas fichas entrás y llegá a la mesa final.</div>
            </div>
            <div className="mr-2 shrink-0">
              <FieldScene />
            </div>
          </button>
        )}
        {/* Entrenar ahora: sin elegir nada, una tanda mezclada. */}
        <button
          type="button"
          onClick={onQuick}
          className="flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 border-border bg-card py-2 pl-3 pr-2 text-left transition-all active:scale-[0.98] active:bg-muted"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 font-bold">
              <Zap className="h-4 w-4 fill-primary/30 text-primary" />
              Entrenar ahora
            </div>
            <div className="text-xs text-muted-foreground">{tour ? "10 preguntas mezcladas de torneo." : "10 preguntas mezcladas de nuestros juegos."}</div>
          </div>
          <div className="mr-1 shrink-0 scale-90">
            <QuickScene />
          </div>
        </button>
      </section>
      <section className="space-y-2">
        <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ejercicios</h3>
        <div className="grid grid-cols-2 gap-2">
          {(MODES[mode].drills as readonly Exclude<DrillId, "preflopVs">[]).map((id) => {
              const t = drillTally(progress, id)
              const ratio = t?.total ? t.right / t.total : 0
              const mastered = isMastered(t)
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onOpen(id)}
                  className={cn(
                    "relative flex flex-col overflow-hidden rounded-2xl border-2 bg-card text-left transition-all active:scale-[0.97] active:bg-muted",
                    mastered ? "border-amber-400/70" : "border-border",
                  )}
                >
                  <Felt className="h-[76px]">
                    <DrillScene drill={id} />
                  </Felt>
                  <div className="min-w-0 flex-1 px-2.5 pb-3 pt-1.5">
                    <div className="text-sm font-bold leading-tight">{LABELS[id]}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] leading-tight text-muted-foreground">
                      <span className="flex min-w-0 items-center gap-1">
                        {mastered && <MasteryBadge />}
                        <span className="truncate">
                          {masteryLine(t) ?? "Sin jugar"}
                        </span>
                      </span>
                      {t && t.total > 0 && (
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            ratio >= 0.8 ? "text-emerald-500" : ratio >= 0.5 ? "text-amber-500" : "text-rose-500",
                          )}
                        >
                          {Math.round(ratio * 100)}%
                        </span>
                      )}
                    </div>
                  </div>
                  {/* Cómo te va: una línea fina abajo de la tarjeta. */}
                  <div className="absolute inset-x-0 bottom-0 h-1 overflow-hidden bg-muted">
                    {t && t.total > 0 && (
                      <div
                        className={cn("h-full", ratio >= 0.8 ? "bg-emerald-500" : ratio >= 0.5 ? "bg-amber-500" : "bg-rose-500")}
                        style={{ width: `${ratio * 100}%` }}
                      />
                    )}
                  </div>
                </button>
              )
          })}
        </div>
      </section>
      <MasteryLegend />
      {/* No es un ejercicio (no hay respuesta): va aparte, solo en Torneo. */}
      {tour && (
        <section className="space-y-2">
          <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tu banca</h3>
          <button
            type="button"
            onClick={onBank}
            className="flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 border-border bg-card py-2 pl-3 pr-2 text-left transition-all active:scale-[0.98] active:bg-muted"
          >
            <div className="min-w-0 flex-1">
              <div className="font-bold">La sequía</div>
              <div className="text-xs text-muted-foreground">Cuánto aguanta tu banca una mala racha.</div>
            </div>
            <div className="mr-2 shrink-0">
              <BankScene />
            </div>
          </button>
        </section>
      )}
    </div>
  )
}

export function EntrenarTab({
  me,
  active = true,
}: {
  /** Quién entró con su PIN: el progreso y el Desafío van a su nombre. */
  me: Player | null
  /** Si la pestaña está a la vista (están todas montadas): el aviso de nivel 9 espera a que lo esté. */
  active?: boolean
}) {
  const playerId = me?.id ?? null
  const [mode, setMode] = useState<PokerMode>("cajita")
  /** Con qué juegos practicar en cada modo (de fábrica, mezclados). */
  const [filters, setFilters] = useState<Record<PokerMode, VariantFilter>>({ cajita: MIXED, torneo: MIXED })
  const filter = filters[mode]
  /** El juego de la pregunta que está en pantalla. */
  const [asked, setAsked] = useState<Variant>(HOLDEM_LONG)
  const [game, setGame] = useState<GameId>("holdem")
  const [deck, setDeck] = useState<DeckType>("long")
  const [subtab, setSubtab] = useState<Subtab>("ejercicios")
  /** Ejercicio abierto en pantalla propia (null: el menú). */
  const [drill, setDrill] = useState<DrillChoice | null>(null)
  const topRef = useRef<HTMLDivElement>(null)
  /** Lección abierta en Aprender (se sacan las pestañas de arriba). */
  const [inLesson, setInLesson] = useState(false)
  /** Práctica de "lo que más fallo" en curso (reemplaza la pantalla de ejercicios). */
  const [practice, setPractice] = useState<WeakSpot[] | null>(null)
  const [version, setVersion] = useState(0)
  const [challengeActive, setChallengeActive] = useState(false)

  // Recordar el modo y los juegos elegidos, en este dispositivo.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(MODE_KEY) ?? "null")
      if (POKER_MODES.includes(saved?.mode)) setMode(saved.mode)
      setFilters({ cajita: validFilter("cajita", saved?.cajita), torneo: validFilter("torneo", saved?.torneo) })
    } catch {
      // sin storage: arrancamos en La Cajita
    }
  }, [])
  const saveMode = (nextMode: PokerMode, nextFilters: Record<PokerMode, VariantFilter>) => {
    setMode(nextMode)
    setFilters(nextFilters)
    try {
      localStorage.setItem(MODE_KEY, JSON.stringify({ mode: nextMode, ...nextFilters }))
    } catch {
      // ignorar
    }
  }
  const changeMode = (m: PokerMode) => m !== mode && saveMode(m, filters)
  const changeFilter = (f: VariantFilter) => {
    saveMode(mode, { ...filters, [mode]: f })
    // La pregunta en pantalla se cambia solo si no es de lo que elegiste.
    if (!matches(asked, f)) setAsked(pickVariant(mode, f))
  }
  /** "Siguiente": otro juego de los elegidos (el ejercicio arma la pregunta al cambiar). */
  const nextAsked = useCallback(() => setAsked(pickVariant(mode, filter)), [mode, filter])

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null")
      if (saved?.game in GAMES) setGame(saved.game)
      if (saved?.deck === "long" || saved?.deck === "short") setDeck(saved.deck)
    } catch {
      // sin storage: arrancamos con Hold'em Long
    }
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ game, deck }))
    } catch {
      // ignorar
    }
  }, [game, deck])

  // Cada respuesta se guarda a tu nombre. Sin señal queda en una cola en el
  // celular (y ya cuenta en tu progreso) y se manda cuando vuelve la conexión.
  const flush = useCallback(() => {
    if (!playerId) return
    flushPending(playerId, sendPending).then((n) => n && setVersion((v) => v + 1))
  }, [playerId])
  useEffect(() => {
    flush()
    window.addEventListener("online", flush)
    return () => window.removeEventListener("online", flush)
  }, [flush])
  const onAnswer = useCallback(
    (drillId: DrillId, v: Variant, correct: boolean, where?: { street: string | null; seat: string | null }) => {
      if (!playerId) return
      const input = {
        playerId,
        drill: drillId,
        game: v.game,
        deck: v.deck,
        correct,
        localDate: getTodayLocalDate(),
        street: (where?.street ?? null) as TrainingStreet | null,
        seat: (where?.seat ?? null) as TrainingSeat | null,
      }
      db.recordTrainingAnswer(input).then(
        () => {
          setVersion((n) => n + 1)
          flush()
        },
        () => enqueue({ kind: "poker", input }),
      )
    },
    [playerId, flush],
  )
  // Cada mano de la Mesa de práctica también (para "Qué jugador sos" y la meta del día).
  const onHand = useCallback(
    (place: HandPlace, stats: HandStats) => {
      if (!playerId) return
      const input = { id: crypto.randomUUID(), playerId, ...place, ...stats, localDate: getTodayLocalDate() }
      db.recordPracticeHand(input).then(() => {
        setVersion((n) => n + 1)
        flush()
      }, () => enqueue({ kind: "mesa", input }))
    },
    [playerId, flush],
  )
  const progress = useTrainingProgress(playerId, version)
  // Tu nivel (aciertos acumulados; null sin nombre elegido) y la dificultad que le toca (sin nivel: media).
  // El nivel también desbloquea a Nano en "Mesa de práctica".
  const playerLevel = useMemo(() => {
    if (!playerId || !progress) return null
    return levelFor(Object.values(progress.byDrill).reduce((a, t) => a + t.right, 0)).level
  }, [playerId, progress])
  const difficulty: Difficulty = playerLevel === null ? "media" : difficultyForLevel(playerLevel)
  const ctx = useMemo(() => ({ onAnswer, difficulty }), [onAnswer, difficulty])
  // "Ver la lección" en una explicación: se abre encima, sin perder el ejercicio.
  const [peek, setPeek] = useState<PeekedLesson | null>(null)
  const lessons = useMemo(
    () => ({
      mode,
      open: (id: number, variant: Variant) => {
        setPeek({ id, variant })
        track("poker", "lesson", String(id))
      },
    }),
    [mode],
  )

  // En Calc y las lecciones hay un juego puntual; Manhattan no está en Torneo.
  const calcGame = MODES[mode].games.includes(game) ? game : "holdem"
  const calcDeck = decksOf(calcGame).includes(deck) ? deck : "long"
  const variant = useMemo<Variant>(() => ({ game: calcGame, deck: calcDeck }), [calcGame, calcDeck])

  // Cada ejercicio es una pantalla propia: el "atrás" del celular vuelve al menú.
  const closeDrill = useCallback(() => setDrill(null), [])
  useBackToClose(drill !== null, closeDrill, "entrenar-ejercicio")
  // "Lo que más fallás" también: atrás vuelve a Entrenar.
  const closePractice = useCallback(() => setPractice(null), [])
  useBackToClose(practice !== null, closePractice, "entrenar-practica")
  // "Entrenar ahora" también.
  const [quick, setQuick] = useState(false)
  const closeQuick = useCallback(() => setQuick(false), [])
  useBackToClose(quick, closeQuick, "entrenar-ahora")
  // "La sequía" también.
  const [bank, setBank] = useState(false)
  const closeBank = useCallback(() => setBank(false), [])
  useBackToClose(bank, closeBank, "entrenar-banca")
  // "Mesa de práctica" también (la mesa queda guardada: al volver se retoma).
  const [bots, setBots] = useState(false)
  /** Estilo de bots para tu falla, si entraste desde "Qué jugador sos". */
  const [rival, setRival] = useState<BotStyle | null>(null)
  /** Torneo de varias mesas ("Últimos 20"). */
  const [lastTwenty, setLastTwenty] = useState(false)
  /** Desafío a Nano desde el aviso de nivel 9: se sienta directo. */
  const [vsNano, setVsNano] = useState(false)
  const closeBots = useCallback(() => {
    setBots(false)
    setLastTwenty(false)
    setRival(null)
    setVsNano(false)
  }, [])
  useBackToClose(bots, closeBots, "entrenar-bots")
  // Al llegar al nivel 9: aviso e intro de Nano. En un ejercicio sale después de
  // ver si acertaste; en el Desafío o en una mesa espera a que termines. `unlock`
  // es a qué mesa se sienta: la del modo elegido o, si quedó una abierta, la otra.
  const [unlock, setUnlock] = useState<PokerMode | null>(null)
  const answering = drill !== null || quick || practice !== null
  const canTell = active && subtab === "ejercicios" && !bots && !challengeActive && !bank
  useEffect(() => {
    if (!playerId || (playerLevel ?? 0) < NANO_UNLOCK_LEVEL || !canTell || nanoSeen(playerId)) return
    const free = [mode, ...POKER_MODES].find((m) => savedTableInfo(m) === null)
    if (!free) return // las dos con una mesa abierta: cuando cierre alguna
    const id = setTimeout(() => setUnlock(free), answering ? 1800 : 500)
    return () => clearTimeout(id)
  }, [playerId, playerLevel, canTell, answering, mode])
  const closeUnlock = () => {
    if (playerId) markNanoSeen(playerId)
    setUnlock(null)
  }
  const challenge = (m: PokerMode) => {
    closeUnlock()
    const sit = () => {
      changeMode(m)
      setLastTwenty(false)
      setVsNano(true)
      setBots(true)
    }
    if (!answering) return sit()
    // Primero se cierra el ejercicio: su "atrás" llega después y cerraría la mesa (como en lessons-menu.tsx).
    if (history.state?.backToClose) window.addEventListener("popstate", sit, { once: true })
    else setTimeout(sit)
    setDrill(null)
    setQuick(false)
    setPractice(null)
  }
  // Al entrar o salir de un ejercicio, arrancar desde arriba.
  const firstScroll = useRef(true)
  useEffect(() => {
    if (firstScroll.current) {
      firstScroll.current = false
      return
    }
    topRef.current?.scrollIntoView({ block: "start" })
  }, [drill, bots, quick, bank])

  const inExercise =
    (subtab === "ejercicios" && (!!drill || !!practice || quick || bank || challengeActive || bots)) || (subtab === "aprender" && inLesson)
  const heroName = me?.name ?? "Vos"
  const vsSituation = drill === "vsOpen" || drill === "vs3bet" ? drill : null
  /** Solo en Hold'em Long: es lo que tiene tablas publicadas. */
  const onlyHoldemLong = drill !== null && ONLY_HOLDEM_LONG.includes(toDrillId(drill))
  const shown = onlyHoldemLong ? HOLDEM_LONG : asked
  /** Se elige con qué juegos (los de cuentas valen igual para todos). */
  const picksGames = !!drill && !onlyHoldemLong && !isGameFree(toDrillId(drill))

  const picker = <GameDeckPicker games={MODES[mode].games} game={calcGame} deck={calcDeck} onGame={setGame} onDeck={setDeck} />

  /** Abrir un ejercicio; Con luz y los de Hold'em Long (torneo) son de un solo modo, así que lo cambian. */
  const openDrill = (id: DrillChoice) => {
    const m: PokerMode = id === "luz" ? "cajita" : ONLY_HOLDEM_LONG.includes(toDrillId(id)) ? "torneo" : mode
    changeMode(m)
    setAsked(pickVariant(m, filters[m]))
    setSubtab("ejercicios")
    setDrill(id)
  }

  return (
    <LessonContext.Provider value={lessons}>
    <TrainingContext.Provider value={ctx}>
      <LessonPeek peek={peek} onClose={() => setPeek(null)} />
      {unlock && (
        <NanoUnlock
          onAccept={() => challenge(unlock)}
          onClose={closeUnlock}
        />
      )}
      <Tabs value={subtab} onValueChange={(v) => setSubtab(v as Subtab)} className="w-full">
        {!inExercise && (
          <div className="pt-3">
            <ModeSwitch mode={mode} onChange={changeMode} />
          </div>
        )}
        {/* Dentro de un ejercicio (o el Desafío, o "Lo que más fallás") se sacan las pestañas: de lleno en el ejercicio; se vuelve con "Volver". */}
        {!inExercise && (
          <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm pt-3 pb-2 -mx-1 px-1">
            <IconTabsList
              tabs={[
                { value: "ejercicios", label: "Ejercicios", icon: Dumbbell },
                { value: "calculadora", label: "Calc", icon: Calculator },
                { value: "aprender", label: "Aprender", icon: GraduationCap },
              ]}
            />
          </div>
        )}

        <TabsContent value="ejercicios" className={cn("pb-8 space-y-3 mt-0", inExercise ? "pt-3" : "pt-1")}>
          <div ref={topRef} className="scroll-mt-24" />
          {practice ? (
            <PracticeSession spots={practice} onExit={closePractice} />
          ) : quick ? (
            <QuickSession mode={mode} icon={Zap} onExit={closeQuick} />
          ) : bank ? (
            <div className="animate-fade-in space-y-3">
              <Button variant="ghost" size="sm" className="-ml-2 gap-1 px-2" onClick={closeBank}>
                <ChevronLeft className="h-4 w-4" />
                Volver
              </Button>
              <BankSimulator />
            </div>
          ) : bots ? (
            <div className="animate-fade-in space-y-3">
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" className="-ml-2 gap-1 px-2" onClick={closeBots}>
                  <ChevronLeft className="h-4 w-4" />
                  Volver
                </Button>
                <div className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
                  {progress ? `Meta de hoy: ${goalPoints(progress)}/${DAILY_GOAL}` : MODES[mode].label}
                </div>
              </div>
              <BotTable mode={mode} heroName={heroName} difficulty={difficulty} level={playerLevel} suggested={rival} lastTwenty={lastTwenty} challengeNano={vsNano} onHand={onHand} />
            </div>
          ) : (
            <>
              {drill ? (
                <div className={cn("animate-fade-in space-y-3", !isGameFree(toDrillId(drill)) && deckClass(shown.deck))}>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" className="-ml-2 gap-1 px-2" onClick={closeDrill}>
                      <ChevronLeft className="h-4 w-4" />
                      Volver
                    </Button>
                    <div className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
                      {MODES[mode].label}
                    </div>
                  </div>
                  {picksGames && <VariantFilterButton games={MODES[mode].games} value={filter} onChange={changeFilter} />}
                  {/* El juego va escrito en el paño: cambia en cada pregunta. */}
                  <TableVariantContext.Provider
                    value={isGameFree(toDrillId(drill)) ? null : { label: `${GAMES[shown.game].name} · ${shown.deck === "short" ? "Short" : "Long"}`, accent: "primary" }}
                  >
                    {drill === "usable" && <UsableDrill variant={shown} onNext={nextAsked} />}
                    {drill === "whoWins" && <WhoWinsDrill variant={shown} onNext={nextAsked} />}
                    {drill === "outs" && <OutsDrill variant={shown} onNext={nextAsked} />}
                    {drill === "potOdds" && <PotOddsDrill variant={shown} onNext={nextAsked} />}
                    {drill === "compare" && <CompareDrill variant={shown} onNext={nextAsked} />}
                    {drill === "luz" && <LuzDrill variant={shown} onNext={nextAsked} />}
                    {drill === "preflop" && <PreflopDrill variant={shown} />}
                    {drill === "callShove" && <CallShoveDrill variant={shown} />}
                    {drill === "bubble" && <BubbleDrill variant={shown} />}
                    {vsSituation && <PreflopVsDrill variant={shown} situation={vsSituation} />}
                  </TableVariantContext.Provider>
                  {drill === "gto" && <GtoDrill variant={shown} />}
                  {drill === "betOrCheck" && <BetOrCheckDrill variant={shown} />}
                  {drill === "semiBluff" && <SemiBluffDrill variant={shown} />}
                  {drill === "shove" && <ShoveDrill variant={shown} />}
                  {drill === "callDown" && <CallDownDrill variant={shown} />}
                </div>
              ) : (
                <>
                  {!challengeActive && (
                    <TrainerCard
                      player={me}
                      progress={progress}
                      onPractice={setPractice}
                    />
                  )}
                  <DailyChallenge playerId={playerId} onActiveChange={setChallengeActive} />
                  {!challengeActive && playerId && (
                    <PlayerTypeCard
                      playerId={playerId}
                      version={version}
                      onPlay={(style) => {
                        // El tipo sale de las manos con luz: siempre la mesa de La Cajita.
                        changeMode("cajita")
                        setRival(style)
                        setBots(true)
                      }}
                      tableOpen={savedTableInfo("cajita") !== null}
                      onQuick={() => setQuick(true)}
                      drillLabel={(d) => LABELS[d]}
                      onDrill={openDrill}
                    />
                  )}
                  {!challengeActive && (
                    <DrillMenu
                      mode={mode}
                      onOpen={openDrill}
                      onPlay={(open) => {
                        setLastTwenty(open?.field ?? false)
                        setBots(true)
                      }}
                      onLastTwenty={() => {
                        setLastTwenty(true)
                        setBots(true)
                      }}
                      onQuick={() => setQuick(true)}
                      onBank={() => setBank(true)}
                      progress={progress}
                    />
                  )}
                </>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="calculadora" className={cn("pt-1 pb-8 space-y-3 mt-0", deckClass(deck))}>
          {picker}
          <EquityCalculator variant={variant} />
        </TabsContent>

        <TabsContent value="aprender" className="pt-1 pb-8 mt-0">
          <PokerAprender
            mode={mode}
            picker={picker}
            variant={variant}
            onPractice={(what) => {
              if (what !== "banca") return openDrill(what)
              setSubtab("ejercicios")
              setBank(true)
            }}
            onFinish={() => setSubtab("ejercicios")}
            onOpenChange={setInLesson}
          />
        </TabsContent>
      </Tabs>
    </TrainingContext.Provider>
    </LessonContext.Provider>
  )
}
