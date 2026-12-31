"use client"

import { useCallback, useContext, useEffect, useMemo, useState } from "react"
import { CalendarCheck, Trophy, X, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ChipSpinner } from "@/components/poker-chip"
import * as db from "@/lib/database"
import { getTodayLocalDate } from "@/lib/formatters"
import { playSound } from "@/lib/sounds"
import { DAILY_LENGTH, DAILY_REDRAWN, DRILL_NAMES, dailyChallenge, isGameFree, type DailyQuestion } from "@/lib/poker/training"
import { GAMES } from "@/lib/poker/variants"
import type { DailyResult } from "@/lib/types"
import { cn } from "@/lib/utils"
import { TrainingContext } from "./drill-shell"
import { useBackToClose } from "@/hooks/use-back-to-close"
import { UsableDrill } from "./usable-drill"
import { WhoWinsDrill } from "./who-wins-drill"
import { OutsDrill } from "./outs-drill"
import { PotOddsDrill } from "./pot-odds-drill"
import { PreflopDrill } from "./preflop"
import { CompareDrill } from "./compare-drill"
import { ChallengeResult } from "./challenge-result"
import { LuzDrill } from "./luz-drill"
import { BubbleDrill } from "./bubble-drill"
import { CallShoveDrill } from "./call-shove-drill"
import { GtoDrill } from "./gto-drill"
import { PreflopVsDrill } from "./preflop-vs-drill"
import { deckClass } from "./playing-card"
import { TableVariantContext } from "./table-view"
import { BetOrCheckDrill, CallDownDrill, SemiBluffDrill, ShoveDrill } from "./ev-drills"

// Si las preguntas de un día cambiaron (DAILY_REDRAWN), lo guardado con la clave vieja no sirve.
const storageKey = (playerId: string, date: string) =>
  `la-cajita:desafio:${playerId}:${date}${DAILY_REDRAWN.includes(date) ? ":v2" : ""}`

function loadAnswers(playerId: string, date: string): boolean[] {
  try {
    const v = JSON.parse(localStorage.getItem(storageKey(playerId, date)) ?? "[]")
    return Array.isArray(v) ? v.filter((x) => typeof x === "boolean") : []
  } catch {
    return []
  }
}

function saveAnswers(playerId: string, date: string, answers: boolean[]) {
  try {
    localStorage.setItem(storageKey(playerId, date), JSON.stringify(answers))
  } catch {
    // sin storage: si recarga, arranca de nuevo
  }
}

function Question({ q, onNext, last }: { q: DailyQuestion; onNext: () => void; last: boolean }) {
  const common = { variant: q.variant, onNext, nextLabel: last ? "Ver resultado" : "Siguiente" }
  switch (q.drill) {
    case "usable":
      return <UsableDrill {...common} preset={q.data} />
    case "whoWins":
      return <WhoWinsDrill {...common} preset={q.data} />
    case "outs":
      return <OutsDrill {...common} preset={q.data} />
    case "potOdds":
      return <PotOddsDrill {...common} preset={q.data} />
    case "compare":
      return <CompareDrill {...common} preset={q.data} />
    case "luz":
      return <LuzDrill {...common} preset={q.data} />
    case "preflop":
      return <PreflopDrill {...common} preset={q.data} />
    case "gto":
      return <GtoDrill {...common} preset={q.data} />
    case "preflopVs":
      return <PreflopVsDrill {...common} preset={q.data} />
    case "betOrCheck":
      return <BetOrCheckDrill {...common} preset={q.data} />
    case "semiBluff":
      return <SemiBluffDrill {...common} preset={q.data} />
    case "shove":
      return <ShoveDrill {...common} preset={q.data} />
    case "callDown":
      return <CallDownDrill {...common} preset={q.data} />
    case "bubble":
      return <BubbleDrill {...common} preset={q.data} />
    case "callShove":
      return <CallShoveDrill {...common} preset={q.data} />
    default: {
      // Si se agrega un ejercicio y falta acá, TypeScript lo marca.
      const missing: never = q
      return missing
    }
  }
}

function Leaderboard({ rows, playerId }: { rows: DailyResult[] | null; playerId: string | null }) {
  if (!rows) return <p className="text-xs text-muted-foreground">Cargando ranking…</p>
  if (rows.length === 0) return <p className="text-xs text-muted-foreground">Todavía nadie lo jugó hoy.</p>
  return (
    <ol className="space-y-1">
      {rows.map((r, i) => (
        <li
          key={r.player_id}
          className={cn(
            "flex items-center gap-2 rounded px-2 py-1 text-sm",
            r.player_id === playerId && "bg-primary/15 font-medium",
          )}
        >
          <span className="w-5 text-muted-foreground tabular-nums">{i + 1}</span>
          <span className="flex-1 truncate">{r.name}</span>
          {i === 0 && <Trophy className="w-3.5 h-3.5 text-amber-400" />}
          <span className="tabular-nums">
            {r.score}/{r.total}
          </span>
        </li>
      ))}
    </ol>
  )
}

/**
 * Desafío del día: 10 preguntas iguales para todo el grupo (salen de una
 * semilla con la fecha), un solo intento por jugador. Mientras se juega
 * ocupa toda la sección (`onActiveChange`).
 */
export function DailyChallenge({
  playerId,
  onActiveChange,
}: {
  playerId: string | null
  onActiveChange: (active: boolean) => void
}) {
  const [today] = useState(getTodayLocalDate)
  const [answers, setAnswers] = useState<boolean[]>([])
  const [running, setRunning] = useState(false)
  const [board, setBoard] = useState<DailyResult[] | null>(null)
  const [submitError, setSubmitError] = useState(false)
  const parent = useContext(TrainingContext)

  // Las preguntas se generan recién al empezar y FUERA del render: tardan un
  // poco (simulaciones) y, calculadas durante el render, en el celular se veía
  // la pantalla a medio dibujar. Mientras tanto se muestra un "cargando".
  const [questions, setQuestions] = useState<DailyQuestion[] | null>(null)
  const [showResult, setShowResult] = useState(false)
  const [showBoard, setShowBoard] = useState(false)
  useEffect(() => {
    if (!running || questions) return
    const t = setTimeout(() => setQuestions(dailyChallenge(today)), 50)
    return () => clearTimeout(t)
  }, [running, questions, today])

  const refreshBoard = useCallback(() => {
    db.getDailyLeaderboard(today).then(setBoard, () => setBoard((b) => b ?? []))
  }, [today])

  useEffect(() => {
    setAnswers(playerId ? loadAnswers(playerId, today) : [])
    refreshBoard()
  }, [playerId, today, refreshBoard])
  // Terminado sin señal: al volver la conexión se pide la tabla y, si falta, se guarda el resultado.
  useEffect(() => {
    window.addEventListener("online", refreshBoard)
    return () => window.removeEventListener("online", refreshBoard)
  }, [refreshBoard])

  useEffect(() => onActiveChange(running), [running, onActiveChange])
  // Jugando o viendo el resultado, el "atrás" del celular vuelve a Entrenar.
  const closeScreen = useCallback(() => {
    setRunning(false)
    setShowResult(false)
  }, [])
  useBackToClose(running || showResult, closeScreen, "desafio")

  const submitted = !!playerId && !!board?.some((r) => r.player_id === playerId)
  const mine = board?.find((r) => r.player_id === playerId)
  const finished = answers.length >= DAILY_LENGTH
  const score = answers.filter(Boolean).length

  const submit = useCallback(
    (all: boolean[]) => {
      if (!playerId) return
      setSubmitError(false)
      db.submitDailyResult({ playerId, date: today, score: all.filter(Boolean).length, total: DAILY_LENGTH }).then(
        refreshBoard,
        () => setSubmitError(true),
      )
    },
    [playerId, today, refreshBoard],
  )

  // Terminado y todavía sin guardar: guardar (también reintenta si al
  // terminar no había señal y después se vuelve a abrir la pestaña).
  useEffect(() => {
    if (finished && board && !submitted && playerId && !running) submit(answers)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, board, submitted, playerId, running])

  const onAnswer = useCallback(
    (...args: Parameters<NonNullable<typeof parent.onAnswer>>) => {
      parent.onAnswer?.(...args)
      if (!playerId) return
      setAnswers((prev) => {
        const next = [...prev, args[2]]
        saveAnswers(playerId, today, next)
        return next
      })
    },
    [parent, playerId, today],
  )
  const ctx = useMemo(() => ({ onAnswer }), [onAnswer])

  // ── Jugando ────────────────────────────────────────────────────────────
  if (running && !questions) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
        <ChipSpinner className="w-8 h-8" />
        Mezclando las cartas…
      </div>
    )
  }
  if (running && questions) {
    return (
      <QuestionSession
        title="Desafío del día"
        icon={CalendarCheck}
        accent="amber"
        questions={questions}
        answers={answers}
        startAt={Math.min(answers.length, DAILY_LENGTH - 1)}
        ctx={ctx}
        onFinish={() => {
          // El resultado lo guarda el efecto de "terminado sin guardar".
          setRunning(false)
          setShowResult(true)
          // 10/10: el jingle grande (el del cierre de torneo).
          playSound(answers.length >= DAILY_LENGTH && answers.every(Boolean) ? "jingleTournament" : "jingleMatch")
        }}
        onExit={() => setRunning(false)}
      />
    )
  }

  // Resultado a pantalla completa (al terminar, o con "Ver resultado").
  const result =
    showResult && questions && answers.length >= DAILY_LENGTH ? (
      <ChallengeResult
        date={today}
        questions={questions}
        answers={answers}
        board={board}
        playerId={playerId}
        onClose={() => setShowResult(false)}
      />
    ) : null

  // ── Tarjeta (una línea: el ejercicio tiene que quedar a la vista) ──────
  const done = submitted || finished
  const myPos = board ? board.findIndex((r) => r.player_id === playerId) : -1
  const status = !playerId
    ? "Sin jugador: no se puede jugar"
    : done
      ? `Sacaste ${mine ? mine.score : score}/${DAILY_LENGTH}${myPos >= 0 && board ? ` · ${myPos + 1}º de ${board.length}` : ""}`
      : answers.length > 0
        ? `Vas por la ${answers.length + 1} de ${DAILY_LENGTH}`
        : board && board.length > 0
          ? `${DAILY_LENGTH} preguntas`
          : `${DAILY_LENGTH} preguntas, iguales para todos`

  const cta = done ? (
    finished ? (
      <Button
        size="sm"
        variant="outline"
        className="h-10 rounded-full border-amber-400/70 bg-amber-400/15 px-5 text-base font-bold text-amber-300 hover:bg-amber-400/25 hover:text-amber-200"
        onClick={() => {
          setQuestions((q) => q ?? dailyChallenge(today))
          setShowResult(true)
        }}
      >
        Ver
      </Button>
    ) : null
  ) : (
    <Button
      size="sm"
      disabled={!playerId}
      className="rounded-full bg-amber-400 px-4 min-[360px]:px-5 h-10 text-base font-black text-black shadow-[0_3px_0_0] shadow-amber-700 hover:bg-amber-300 active:translate-y-0.5 active:shadow-none"
      onClick={() => setRunning(true)}
    >
      {answers.length > 0 ? "Seguir" : "Jugar"}
    </Button>
  )

  return (
    <div className="relative overflow-hidden rounded-2xl border-2 border-amber-400/60 bg-gradient-to-br from-amber-500/35 via-amber-500/10 to-card shadow-[0_4px_0_0] shadow-amber-700/40">
      {result}
      {/* Brillo dorado de fondo: el Desafío es lo que más tiene que llamar la atención.
          Degradé y no blur: en iPhone el blur dejaba un rectángulo negro detrás del botón "Ver". */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_0%,rgb(251_191_36/0.28),transparent_55%)]"
      />
      <div className="relative flex items-center gap-3 px-3 py-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 text-black shadow-[0_3px_0_0] shadow-amber-700">
          <CalendarCheck className="h-6 w-6" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-lg font-black leading-tight">Desafío del día</div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 truncate">{status}</span>
            {/* Cuántos jugaron hoy; tocando, el ranking. */}
            <button
              type="button"
              onClick={() => setShowBoard((b) => !b)}
              aria-label="Ranking del desafío"
              aria-expanded={showBoard}
              className="flex shrink-0 items-center gap-0.5 font-medium text-amber-500"
            >
              <Trophy className="h-3.5 w-3.5" />
              {board && board.length > 0 ? board.length : ""}
            </button>
          </div>
          {/* Cómo vas: solo con el desafío empezado. */}
          {answers.length > 0 && (
            <div className="mt-1.5 flex gap-0.5" aria-hidden>
              {Array.from({ length: DAILY_LENGTH }, (_, i) => (
                <div
                  key={i}
                  className={cn(
                    "h-1.5 flex-1 rounded-full",
                    i < answers.length ? (answers[i] ? "bg-emerald-500" : "bg-rose-500") : "bg-amber-500/20",
                  )}
                />
              ))}
            </div>
          )}
        </div>
        {cta}
      </div>
      {submitError && (
        <p className="px-3 pb-2 text-xs text-rose-500">
          No se pudo guardar tu resultado.{" "}
          <button type="button" className="underline" onClick={() => submit(answers)}>
            Reintentar
          </button>
        </p>
      )}
      {showBoard && (
        <div className="border-t border-amber-500/20 px-3 py-2">
          <Leaderboard rows={board} playerId={playerId} />
        </div>
      )}
    </div>
  )
}

/**
 * Una tanda de preguntas seguidas (Desafío del día, Practicar lo que más
 * fallo): barra con el progreso y salir, qué juego toca y el ejercicio.
 */
export function QuestionSession({
  title,
  icon: Icon,
  accent,
  questions,
  answers,
  startAt,
  ctx,
  onFinish,
  onExit,
}: {
  title: string
  icon: LucideIcon
  /** Dorado para el desafío; verde para la práctica. */
  accent: "amber" | "primary"
  questions: DailyQuestion[]
  answers: boolean[]
  startAt: number
  ctx: { onAnswer: NonNullable<React.ContextType<typeof TrainingContext>["onAnswer"]> }
  onFinish: () => void
  onExit: () => void
}) {
  // Índice de la pregunta en pantalla. Avanza solo con "Siguiente", así la
  // explicación queda visible después de responder.
  const [current, setCurrent] = useState(startAt)
  const q = questions[current]
  const last = current === questions.length - 1
  const right = answers.filter(Boolean).length

  return (
    <div className="space-y-3">
      {/* Barra del desafío: progreso y salir */}
      <div
        className={cn(
          "rounded-lg border px-3 py-2 space-y-2",
          accent === "amber" ? "border-amber-500/40 bg-amber-500/5" : "border-primary/40 bg-primary/5",
        )}
      >
        <div className="flex items-center gap-2">
          <Icon className={cn("w-4 h-4", accent === "amber" ? "text-amber-500" : "text-primary")} />
          <span className="flex-1 text-sm font-semibold">{title}</span>
          <span className="text-sm tabular-nums">
            <b>{current + 1}</b>
            <span className="text-muted-foreground">/{questions.length}</span>
          </span>
          <Button size="icon" variant="ghost" className="h-8 w-8 -mr-1" onClick={onExit} aria-label={`Salir: ${title}`}>
            <X className="w-4 h-4" />
          </Button>
        </div>
        <div className="flex gap-1" aria-label={`${right} bien de ${answers.length}`}>
          {questions.map((_, i) => (
            <div
              key={i}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                i < answers.length ? (answers[i] ? "bg-emerald-500" : "bg-rose-500") : "bg-muted",
                i === current && i >= answers.length && (accent === "amber" ? "bg-amber-400" : "bg-primary"),
              )}
            />
          ))}
        </div>
      </div>

      {/* Qué se juega en esta pregunta */}
      <div key={`v${current}`} className="animate-fade-in flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="text-lg font-bold leading-tight">
            {isGameFree(q.drill) ? DRILL_NAMES[q.drill] : GAMES[q.variant.game].name}
          </div>
          <div className="text-xs text-muted-foreground">
            {isGameFree(q.drill) ? "Vale igual para todos los juegos" : GAMES[q.variant.game].short}
          </div>
        </div>
        <div className={cn("flex flex-col items-end gap-1", isGameFree(q.drill) && "hidden")}>
          <span
            className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground"
          >
            {q.variant.deck === "short" ? "Short · sin 2 a 5" : "Long · 52 cartas"}
          </span>
          {(q.drill === "luz" || q.drill === "preflop" || q.drill === "bubble" || q.drill === "callShove") && (
            <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-500">
              {q.drill === "luz" ? "Con luz" : "Con ciegas"}
            </span>
          )}
        </div>
      </div>

      <TrainingContext.Provider value={ctx}>
        {/* El juego también en el paño: mirando la mesa no se ve el cartel de arriba. */}
        <TableVariantContext.Provider
          value={
            isGameFree(q.drill)
              ? null
              : { label: `${GAMES[q.variant.game].name} · ${q.variant.deck === "short" ? "Short" : "Long"}`, accent }
          }
        >
          <div key={current} className={cn("animate-fade-in", !isGameFree(q.drill) && deckClass(q.variant.deck))}>
            <Question q={q} last={last} onNext={() => (last ? onFinish() : setCurrent((c) => c + 1))} />
          </div>
        </TableVariantContext.Provider>
      </TrainingContext.Provider>
    </div>
  )
}
