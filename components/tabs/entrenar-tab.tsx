"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import * as db from "@/lib/database"
import { getTodayLocalDate } from "@/lib/formatters"
import { enqueue, flushPending } from "@/lib/offline"
import { sendPending } from "@/lib/offline-send"
import type { Player } from "@/lib/types"
import { DAILY_GOAL, goalPoints } from "@/lib/poker/daily-goal"
import { isGameFree, isHidden, isMastered, levelFor, type DrillId, type TrainingSeat, type TrainingStreet, type WeakSpot } from "@/lib/poker/training"
import { difficultyForLevel, type Difficulty } from "@/lib/poker/difficulty"
import { TrainingContext } from "@/components/training/drill-shell"
import { TrainerCard, useTrainingProgress } from "@/components/training/progress-panel"
import { PracticeSession, QuickSession } from "@/components/training/practice-session"
import { DrillScene, Felt, FieldScene, QuickScene, TableScene } from "@/components/training/drill-scenes"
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
import { pokerLessons } from "@/components/training/poker-lessons"
import { GameDeckPicker } from "@/components/training/game-picker"
import { deckClass } from "@/components/training/playing-card"
import { LessonsMenu } from "@/components/lessons-menu"
import { GtoDrill } from "@/components/training/gto-drill"
import { BetOrCheckDrill, CallDownDrill, SemiBluffDrill, ShoveDrill } from "@/components/training/ev-drills"
import { PlayerTypeCard } from "@/components/training/player-type-card"
import type { BotStyle } from "@/lib/poker/bot-styles"
import type { HandPlace, HandStats } from "@/lib/poker/player-type"
import { BotTable, savedTableInfo } from "@/components/training/bot-table"
import type { DeckType } from "@/lib/poker/cards"
import { GAMES, type GameId, type Variant } from "@/lib/poker/variants"
import type { TrainingProgress } from "@/lib/types"
import { cn } from "@/lib/utils"
import { useBackToClose } from "@/hooks/use-back-to-close"
import { Button } from "@/components/ui/button"
import {
  ArrowUp,
  Trophy,
  Zap,
  GraduationCap,
  ChevronLeft,
  ChevronsUp,
  DoorOpen,
  Filter,
  FlaskConical,
  Sigma,
  Calculator,
  Coins,
  Dumbbell,
  GitCompareArrows,
  Layers,
  Rocket,
  ShieldHalf,
  TrendingUp,
  Scale,
  Swords,
  Target,
  type LucideIcon,
} from "lucide-react"

type Subtab = "ejercicios" | "calculadora" | "aprender"
/** Cómo se pone plata antes de repartir: luz igual para todos (La Cajita) o ciegas (casino). */
/** Lo que se elige en el menú. Te suben / te resuben guardan sus respuestas como `preflopVs`. */
type DrillChoice = Exclude<DrillId, "preflopVs"> | "vsOpen" | "vs3bet"

interface DrillEntry {
  id: DrillChoice
  label: string
  icon: LucideIcon
  isNew?: boolean
  /** Todavía no está claro: etiqueta Beta y no entra al desafío (BETA_DRILLS). */
  isBeta?: boolean
}

const toDrillId = (id: DrillChoice): DrillId => (id === "vsOpen" || id === "vs3bet" ? "preflopVs" : id)

/** Escondido del menú (HIDDEN_DRILLS): sigue abriéndose desde las lecciones. */
const isHiddenEntry = (e: DrillEntry) => isHidden(toDrillId(e.id))

/** El menú de ejercicios, por tema y de lo más simple a lo más avanzado. */
const GROUPS: { title: string; drills: DrillEntry[] }[] = [
  {
    title: "Leer la mano",
    drills: [
      { id: "usable", label: "¿Qué tenés?", icon: Layers },
      { id: "whoWins", label: "¿Quién gana?", icon: Swords },
      { id: "compare", label: "¿Cuál es mejor?", icon: GitCompareArrows },
    ],
  },
  {
    title: "Antes del flop",
    drills: [
      { id: "preflop", label: "Abrir (ciegas)", icon: DoorOpen },
      { id: "vsOpen", label: "Te suben", icon: ArrowUp },
      { id: "vs3bet", label: "Te resuben", icon: ChevronsUp },
    ],
  },
  {
    title: "Pagar o no",
    drills: [
      { id: "luz", label: "Con luz", icon: Coins },
      { id: "outs", label: "Outs", icon: Target },
      { id: "potOdds", label: "¿Call o fold?", icon: Scale },
      { id: "shove", label: "¿All-in o fold?", icon: Rocket, isBeta: true },
    ],
  },
  {
    title: "Cuentas GTO",
    drills: [
      { id: "gto", label: "GTO river", icon: Sigma },
      { id: "betOrCheck", label: "¿Apostar o pasar?", icon: TrendingUp, isBeta: true },
      { id: "semiBluff", label: "Bluffs con chances", icon: ShieldHalf, isBeta: true },
      { id: "callDown", label: "¿Qué le queda?", icon: Filter, isBeta: true },
    ],
  },
]
const ENTRIES = GROUPS.flatMap((g) => g.drills)
/** Lo que muestra el menú: sin los escondidos ni los grupos que quedan vacíos. */
const VISIBLE_GROUPS = GROUPS.map((g) => ({ ...g, drills: g.drills.filter((d) => !isHiddenEntry(d)) })).filter(
  (g) => g.drills.length > 0,
)

const STORAGE_KEY = "la-cajita:entrenar"

/** Aciertos de un ejercicio (Te suben y Te resuben se guardan juntos). */
function drillTally(p: TrainingProgress | null, id: DrillChoice) {
  const t = p?.byDrill[toDrillId(id)]
  return t ? { right: t.right, total: t.total } : null
}

/**
 * Menú de ejercicios: una grilla por tema. Cada tarjeta muestra cómo te va
 * (% de aciertos y la barrita) y si vale para todos los juegos.
 */
function DrillMenu({
  onOpen,
  onPlay,
  onLastTwenty,
  onQuick,
  progress,
}: {
  onOpen: (d: DrillChoice) => void
  onPlay: () => void
  onLastTwenty: () => void
  onQuick: () => void
  progress: TrainingProgress | null
}) {
  // Se lee en el navegador (localStorage); el menú se vuelve a montar al cerrar la mesa.
  const [openTable, setOpenTable] = useState<{ handsPlayed: number } | null>(null)
  useEffect(() => setOpenTable(savedTableInfo()), [])
  return (
    <div className="space-y-4 pt-1">
      <section className="space-y-2">
        <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jugar</h3>
        {/* Mesa de práctica: la tarjeta grande, con la mesa a lo ancho. */}
        <button
          type="button"
          onClick={onPlay}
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
              <div className="text-lg font-black leading-tight">Mesa de práctica</div>
              <div className="text-xs text-muted-foreground">
                {openTable
                  ? `Sigue abierta tu mesa${openTable.handsPlayed > 0 ? ` (${openTable.handsPlayed} ${openTable.handsPlayed === 1 ? "mano jugada" : "manos jugadas"})` : ""}. Tocá para seguir.`
                  : "Manos completas contra bots, con luz o ciegas. Cuenta para ver qué jugador sos."}
              </div>
            </div>
            <span className="flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-base font-black text-primary-foreground shadow-[0_3px_0_0] shadow-primary/40">
              {openTable ? "Seguir" : "Jugar"}
            </span>
          </div>
        </button>
        {/* Últimos 20: la misma Mesa de práctica, en un torneo avanzado. */}
        {!openTable && (
          <button
            type="button"
            onClick={onLastTwenty}
            className="flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 border-border bg-card py-2 pl-3 pr-2 text-left transition-all active:scale-[0.98] active:bg-muted"
          >
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 font-bold">
                <Trophy className="h-4 w-4 fill-primary/30 text-primary" />
                Últimos 20 de un torneo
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
            <div className="text-xs text-muted-foreground">10 preguntas mezcladas de todo el menú, en todos los juegos.</div>
          </div>
          <div className="mr-1 shrink-0 scale-90">
            <QuickScene />
          </div>
        </button>
      </section>
      {VISIBLE_GROUPS.map((g) => (
        <section key={g.title} className="space-y-2">
          <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g.title}</h3>
          <div className="grid grid-cols-2 gap-2">
            {g.drills.map((d, i) => {
              const t = drillTally(progress, d.id)
              const ratio = t?.total ? t.right / t.total : 0
              const free = isGameFree(toDrillId(d.id))
              const mastered = isMastered(t)
              // Si el grupo es impar, la última ocupa toda la fila (sin hueco): escena al costado.
              const wide = g.drills.length % 2 === 1 && i === g.drills.length - 1
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onOpen(d.id)}
                  className={cn(
                    "relative flex overflow-hidden rounded-2xl border-2 bg-card text-left transition-all active:scale-[0.97] active:bg-muted",
                    mastered ? "border-amber-400/70" : "border-border",
                    wide ? "col-span-2 flex-row" : "flex-col",
                  )}
                >
                  <Felt className={wide ? "w-[46%] shrink-0 py-3" : "h-[76px]"}>
                    <DrillScene drill={toDrillId(d.id)} />
                  </Felt>
                  <div className={cn("min-w-0 flex-1 px-2.5 pb-3", wide ? "flex flex-col justify-center pt-2" : "pt-1.5")}>
                    <div className="text-sm font-bold leading-tight">{d.label}</div>
                    <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] leading-tight text-muted-foreground">
                      <span className="flex min-w-0 items-center gap-1">
                        {d.isNew && (
                          <span className="shrink-0 rounded-full bg-primary px-1.5 text-[9px] font-black uppercase leading-4 text-primary-foreground">
                            Nuevo
                          </span>
                        )}
                        {d.isBeta && (
                          <span className="flex shrink-0 items-center gap-0.5 rounded-full bg-muted px-1.5 text-[9px] font-black uppercase leading-4 text-muted-foreground">
                            <FlaskConical className="h-2.5 w-2.5" /> Beta
                          </span>
                        )}
                        {mastered && <MasteryBadge />}
                        <span className="truncate">
                          {masteryLine(t) ??
                            (free ? "Todos los juegos" : d.id === "vsOpen" || d.id === "vs3bet" ? "Solo Hold'em Long" : "Sin jugar")}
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
      ))}
      <MasteryLegend />
    </div>
  )
}

export function EntrenarTab({
  me,
}: {
  /** Quién entró con su PIN: el progreso y el Desafío van a su nombre. */
  me: Player | null
}) {
  const playerId = me?.id ?? null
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

  // Recordar el último juego elegido, en este dispositivo.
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

  const variant = useMemo<Variant>(() => ({ game, deck }), [game, deck])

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
  // "Mesa de práctica" también (la mesa queda guardada: al volver se retoma).
  const [bots, setBots] = useState(false)
  /** Estilo de bots para tu falla, si entraste desde "Qué jugador sos". */
  const [rival, setRival] = useState<BotStyle | null>(null)
  /** Entraste por "Últimos 20 de un torneo". */
  const [lastTwenty, setLastTwenty] = useState(false)
  const closeBots = useCallback(() => {
    setBots(false)
    setLastTwenty(false)
    setRival(null)
  }, [])
  useBackToClose(bots, closeBots, "entrenar-bots")
  // Al entrar o salir de un ejercicio, arrancar desde arriba.
  const firstScroll = useRef(true)
  useEffect(() => {
    if (firstScroll.current) {
      firstScroll.current = false
      return
    }
    topRef.current?.scrollIntoView({ block: "start" })
  }, [drill, bots, quick])

  const entry = drill ? ENTRIES.find((e) => e.id === drill)! : null
  const inExercise =
    (subtab === "ejercicios" && (!!drill || !!practice || quick || challengeActive || bots)) || (subtab === "aprender" && inLesson)
  const heroName = me?.name ?? "Vos"
  const vsSituation = drill === "vsOpen" || drill === "vs3bet" ? drill : null

  /** Juego en una fila y mazo en otra (ver game-picker.tsx). */
  const picker = <GameDeckPicker game={game} deck={deck} onGame={setGame} onDeck={setDeck} />

  const lessons = pokerLessons({ picker, variant })
  const openPractice = (id: DrillChoice) => {
    setSubtab("ejercicios")
    setDrill(id)
  }

  return (
    <TrainingContext.Provider value={ctx}>
      <Tabs value={subtab} onValueChange={(v) => setSubtab(v as Subtab)} className="w-full">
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
            <QuickSession icon={Zap} onExit={closeQuick} />
          ) : bots ? (
            <div className="animate-fade-in space-y-3">
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" className="-ml-2 gap-1 px-2" onClick={closeBots}>
                  <ChevronLeft className="h-4 w-4" />
                  Volver
                </Button>
                <div className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
                  {progress ? `Meta de hoy: ${goalPoints(progress)}/${DAILY_GOAL}` : "Mesa de práctica"}
                </div>
              </div>
              <BotTable heroName={heroName} difficulty={difficulty} level={playerLevel} suggested={rival} lastTwenty={lastTwenty} onHand={onHand} />
            </div>
          ) : (
            <>
              {drill && entry ? (
                <div className={cn("animate-fade-in space-y-3", !isGameFree(toDrillId(drill)) && deckClass(deck))}>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="sm" className="-ml-2 gap-1 px-2" onClick={closeDrill}>
                      <ChevronLeft className="h-4 w-4" />
                      Volver
                    </Button>
                    <div className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
                      {GROUPS.find((g) => g.drills.includes(entry))!.title}
                    </div>
                  </div>
                  {!isGameFree(toDrillId(drill)) && picker}
                  {drill === "usable" && <UsableDrill variant={variant} />}
                  {drill === "whoWins" && <WhoWinsDrill variant={variant} />}
                  {drill === "outs" && <OutsDrill variant={variant} />}
                  {drill === "potOdds" && <PotOddsDrill variant={variant} />}
                  {drill === "compare" && <CompareDrill variant={variant} />}
                  {drill === "luz" && <LuzDrill variant={variant} />}
                  {drill === "preflop" && <PreflopDrill variant={variant} />}
                  {vsSituation &&
                    (game === "holdem" && deck === "long" ? (
                      <PreflopVsDrill variant={variant} situation={vsSituation} />
                    ) : (
                      // Sin fuente para otros juegos y no inventamos (ver preflop-vs.ts).
                      <p className="rounded-xl border border-dashed p-4 text-sm text-muted-foreground">
                        Pagar y resubir solo está para <b>Hold&apos;em Long</b>: es la única fuente publicada que encontramos
                        (PokerStrategy.com) y no queremos inventar rangos para {GAMES[game].name}
                        {deck === "short" ? " Short" : ""}. Cambiá el juego arriba para practicarlo.
                      </p>
                    ))}
                  {drill === "gto" && <GtoDrill variant={variant} />}
                  {drill === "betOrCheck" && <BetOrCheckDrill variant={variant} />}
                  {drill === "semiBluff" && <SemiBluffDrill variant={variant} />}
                  {drill === "shove" && <ShoveDrill variant={variant} />}
                  {drill === "callDown" && <CallDownDrill variant={variant} />}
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
                        setRival(style)
                        setBots(true)
                      }}
                      tableOpen={savedTableInfo() !== null}
                      onQuick={() => setQuick(true)}
                      drillLabel={(d) => ENTRIES.find((e) => e.id === d)!.label}
                      onDrill={setDrill}
                    />
                  )}
                  {!challengeActive && <DrillMenu onOpen={setDrill} onPlay={() => setBots(true)} onLastTwenty={() => { setLastTwenty(true); setBots(true) }} onQuick={() => setQuick(true)} progress={progress} />}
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
          <LessonsMenu
            lessons={lessons}
            app="poker"
            storageKey="la-cajita:poker:lecciones-leidas"
            backKey="poker-leccion"
            title="Aprender a jugar"
            subtitle="Las reglas del póker con ciegas: Hold'em, Omaha y Manhattan."
            finish={{ label: "A practicar", onClick: () => setSubtab("ejercicios") }}
            practice={(i) => {
              const p = lessons[i].practice
              return p ? { label: p.label, onClick: () => openPractice(p.drill) } : null
            }}
            onOpenChange={setInLesson}
          />
        </TabsContent>
      </Tabs>
    </TrainingContext.Provider>
  )
}
