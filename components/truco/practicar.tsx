"use client"

// Practicar (Truco): los tres ejercicios del artefacto, con progreso en la base
// (truco_answers). El jugador es el mismo que eligió en Entrenar (misma clave
// de localStorage); el nivel, la meta del día y la racha son propios de Truco.

import { useCallback, useEffect, useMemo, useState } from "react"
import { Check, ChevronLeft, ChevronRight, Flame, Star, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { AnswerButton, answerTone } from "@/components/training/drill-shell"
import { Avatar, NoPlayerCard } from "@/components/training/progress-panel"
import { useBackToClose } from "@/hooks/use-back-to-close"
import * as db from "@/lib/database"
import { getTodayLocalDate } from "@/lib/formatters"
import { enqueue, flushPending, loadMe, loadProgress, onPendingChange, pendingFor, saveMe, saveProgress, withPendingTruco } from "@/lib/offline"
import { sendPending } from "@/lib/offline-send"
import { MASTERY, dayStreak, isMastered } from "@/lib/poker/training"
import { MAKERS, QUIZ_TITLES, type Quiz } from "@/lib/truco/quizzes"
import { TRUCO_QUIZ_IDS, type TrucoQuizId } from "@/lib/truco/quiz-ids"
import { TRUCO_DAILY_GOAL, TRUCO_QUICK_LENGTH, trucoLevelFor, trucoQuickOrder } from "@/lib/truco/training"
import type { Player, TrucoProgress } from "@/lib/types"
import { cn } from "@/lib/utils"
import { SpanishCard } from "./spanish-card"
import { SenaFace } from "./sena-face"
import { QuickTrucoScene, QuizScene, TrucoFelt, VsMachineScene } from "./quiz-scenes"

/** La misma clave que Entrenar: el jugador se elige una vez por celular. */

const QUIZ_DESC: Record<TrucoQuizId, string> = {
  gana: "Dos cartas: ¿cuál gana la baza?",
  envido: "Contá el envido de tu mano.",
  puntos: "Cuánto vale lo que se cantó.",
  senas: "Leé la seña de tu compañero y pasá la tuya.",
}

/** Texto con partes en **negrita**. */
function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split("**").map((part, i) => (i % 2 ? <b key={i}>{part}</b> : <span key={i}>{part}</span>))}
    </>
  )
}

function GoalRing({ done, goal }: { done: number; goal: number }) {
  const r = 19
  const c = 2 * Math.PI * r
  const complete = done >= goal
  return (
    <div className="relative h-10 w-10" aria-label={`${done} de ${goal} hoy`}>
      <svg viewBox="0 0 48 48" className="h-10 w-10 -rotate-90">
        <circle cx="24" cy="24" r={r} fill="none" strokeWidth="5" className="stroke-muted" />
        <circle
          cx="24"
          cy="24"
          r={r}
          fill="none"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, done / goal))}
          className="stroke-primary transition-[stroke-dashoffset] duration-700"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {complete ? <Check className="h-5 w-5 text-primary" strokeWidth={3} /> : <span className="text-xs font-bold tabular-nums">{done}</span>}
      </div>
    </div>
  )
}

function TrainerCard({ player, progress }: { player: Player | null; progress: TrucoProgress | null }) {
  if (!player) return <NoPlayerCard />
  const right = progress ? Object.values(progress.byQuiz).reduce((a, t) => a + t.right, 0) : 0
  const lvl = trucoLevelFor(right)
  const streak = progress ? dayStreak(progress.days, getTodayLocalDate()) : 0
  return (
    <div className="flex items-center gap-3 rounded-2xl border bg-gradient-to-br from-primary/20 via-card to-card px-3 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <Avatar name={player.name} className="h-10 w-10" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1">
            <span className="min-w-0 truncate font-bold leading-tight">{player.name}</span>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <div className="h-1.5 min-w-6 flex-1 overflow-hidden rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary transition-[width] duration-700" style={{ width: `${(lvl.into / lvl.span) * 100}%` }} />
            </div>
            <span className="shrink-0 text-[11px] text-muted-foreground">
              Nivel {lvl.level} · {lvl.title}
            </span>
          </div>
        </div>
      </div>
      {streak > 0 && (
        <div className="flex shrink-0 items-center gap-0.5 text-sm font-bold text-primary" title={`${streak} días seguidos`}>
          <Flame className="size-4" />
          {streak}
        </div>
      )}
      <GoalRing done={progress?.today.total ?? 0} goal={TRUCO_DAILY_GOAL} />
    </div>
  )
}

function QuizScreen({
  id: fixedId,
  order,
  onClose,
  onAnswer,
  onAgain,
}: {
  /** Un solo ejercicio, sin fin. */
  id?: TrucoQuizId
  /** "Practicar ahora": una tanda con este orden y pantalla final. */
  order?: TrucoQuizId[]
  onClose: () => void
  onAnswer: (quiz: TrucoQuizId, correct: boolean) => void
  /** "Otra tanda" (solo con `order`). */
  onAgain?: () => void
}) {
  const [step, setStep] = useState(0)
  const id = order ? order[Math.min(step, order.length - 1)] : fixedId!
  const [quiz, setQuiz] = useState<Quiz | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [session, setSession] = useState({ right: 0, total: 0, streak: 0 })
  const finished = !!order && step >= order.length

  // Se genera en el navegador (las cartas al azar no pueden salir del servidor).
  useEffect(() => setQuiz(MAKERS[id]()), [id, step])

  if (finished) {
    return (
      <div className="animate-fade-in space-y-4 pt-4 pb-8">
        <div className="space-y-4 rounded-2xl border border-primary/40 bg-primary/5 p-4 text-center">
          <Zap className="mx-auto h-8 w-8 text-primary" />
          <div>
            <div className="text-sm text-muted-foreground">Practicar ahora: terminado</div>
            <div className="text-4xl font-black tabular-nums">
              {session.right}/{session.total}
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {session.right >= session.total * 0.8
              ? "¡Muy bien! ¿Otra tanda?"
              : "Cada respuesta suma a tu nivel. Probá de nuevo cada ejercicio por separado."}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" onClick={onClose}>
              Volver
            </Button>
            <Button onClick={onAgain}>Otra tanda</Button>
          </div>
        </div>
      </div>
    )
  }
  if (!quiz) return null
  const answered = picked !== null
  const ok = answered && quiz.options[picked].ok
  const cardOptions = quiz.options.some((o) => o.card)
  // Cuatro cartas o cuatro caras: de a dos por fila.
  const twoCols = !cardOptions || quiz.options.length === 4

  const answer = (i: number) => {
    if (answered) return
    setPicked(i)
    const right = quiz.options[i].ok
    setSession((s) => ({ right: s.right + (right ? 1 : 0), total: s.total + 1, streak: right ? s.streak + 1 : 0 }))
    onAnswer(id, right)
  }
  const next = () => {
    setPicked(null)
    if (order) setStep((n) => n + 1)
    else setQuiz(MAKERS[id]())
  }

  return (
    <div className="animate-fade-in space-y-3 pt-3 pb-8">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" className="-ml-2 gap-1 px-2" onClick={onClose}>
          <ChevronLeft className="h-4 w-4" />
          Volver
        </Button>
        <div className="min-w-0 flex-1 truncate text-right text-xs text-muted-foreground">
          {order ? `Practicar ahora · ${step + 1}/${order.length} · ${QUIZ_TITLES[id]}` : QUIZ_TITLES[id]}
        </div>
      </div>
      {order && (
        <div className="flex gap-1" aria-hidden>
          {order.map((_, i) => (
            <div key={i} className={cn("h-1.5 flex-1 rounded-full", i < step + (answered ? 1 : 0) ? "bg-primary" : "bg-muted")} />
          ))}
        </div>
      )}
      <Card>
        <CardContent className="space-y-4 pt-5">
          <div className="flex gap-4 text-xs text-muted-foreground">
            <span>
              Aciertos <b className="text-foreground tabular-nums">{session.right}/{session.total}</b>
            </span>
            <span>
              Racha <b className="text-foreground tabular-nums">{session.streak}</b>
            </span>
          </div>
          <p className="text-lg leading-snug">
            <Rich text={quiz.prompt} />
          </p>
          {quiz.face && (
            <div className="flex justify-center">
              <SenaFace gesture={quiz.face} className="size-36" />
            </div>
          )}
          {quiz.cards && (
            <div className="flex justify-center gap-2">
              {quiz.cards.map((c) => (
                <SpanishCard key={`${c.num}-${c.suit}`} card={c} size="lg" />
              ))}
            </div>
          )}
          <div className={cn("grid gap-3", twoCols ? "grid-cols-2" : "grid-cols-3 items-center")}>
            {quiz.options.map((o, i) => (
              <AnswerButton
                key={i}
                tone={answerTone(answered, { correct: o.ok, picked: picked === i })}
                onClick={() => answer(i)}
                className={cn((o.card || o.sena) && "flex h-auto flex-col items-center justify-center gap-1 py-2")}
                aria-label={o.card ? `${o.card.num} de ${o.card.suit}` : o.label}
              >
                {o.card ? (
                  <SpanishCard card={o.card} size="lg" />
                ) : o.sena ? (
                  <>
                    {/* La cara fija: con cuatro animadas a la vez no se entiende nada. */}
                    <SenaFace gesture={o.sena} still className="size-16" />
                    <span className="text-sm leading-tight">{o.label}</span>
                  </>
                ) : (
                  o.label
                )}
              </AnswerButton>
            ))}
          </div>
          {answered && (
            <div className="animate-fade-in space-y-3">
              <p
                className={cn(
                  "rounded-xl px-3 py-2 text-sm",
                  ok ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-200" : "bg-rose-500/15 text-rose-700 dark:text-rose-200",
                )}
              >
                <b>{ok ? "¡Bien!" : "No."}</b> {quiz.explain}
              </p>
              <Button className="w-full" size="lg" onClick={next}>
                {order ? (step === order.length - 1 ? "Ver resultado" : "Siguiente") : "Otra"}
                <ChevronRight className="ml-1 h-4 w-4" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export function Practicar({ onPlay }: { onPlay?: () => void }) {
  /** Quién entró con su PIN: el progreso va a su nombre. */
  const [me, setMe] = useState<Player | null>(null)
  const playerId = me?.id ?? null
  const [progress, setProgress] = useState<TrucoProgress | null>(null)
  const [open, setOpen] = useState<TrucoQuizId | null>(null)

  useEffect(() => {
    db.getMe()
      .then((m) => {
        saveMe(m)
        setMe(m.player)
      })
      // Sin señal: quien entró la última vez en este celular (se guarda al volver la señal).
      .catch(() => setMe(loadMe()?.player ?? null))
  }, [])

  // El último progreso que llegó (para tenerlo sin señal) y una forma de pedirlo de nuevo.
  const [version, setVersion] = useState(0)
  useEffect(() => {
    setProgress(playerId ? loadProgress<TrucoProgress>("truco", playerId) : null)
  }, [playerId])
  useEffect(() => {
    if (!playerId) return
    let cancelled = false
    db.getTrucoProgress(playerId, getTodayLocalDate())
      .then((p) => {
        if (cancelled) return
        saveProgress("truco", playerId, p)
        setProgress(p)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [playerId, version])

  // Respuestas que esperan señal: cuentan en pantalla y se mandan al volver la conexión.
  const [pendingTick, setPendingTick] = useState(0)
  useEffect(() => onPendingChange(() => setPendingTick((n) => n + 1)), [])
  const flush = useCallback(() => {
    if (!playerId) return
    flushPending(playerId, sendPending).then((n) => n && setVersion((v) => v + 1))
  }, [playerId])
  useEffect(() => {
    flush()
    window.addEventListener("online", flush)
    return () => window.removeEventListener("online", flush)
  }, [flush])
  const shown = useMemo(
    () => (playerId ? withPendingTruco(progress, pendingFor("truco", playerId), getTodayLocalDate()) : progress),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progress, playerId, pendingTick],
  )

  // Cada respuesta se guarda y se suma al progreso en pantalla sin esperar a
  // la base. Sin señal queda en la cola del celular.
  const onAnswer = useCallback(
    (quiz: TrucoQuizId, correct: boolean) => {
      if (!playerId) return
      const today = getTodayLocalDate()
      const input = { playerId, quiz, correct, localDate: today }
      db.recordTrucoAnswer(input).then(
        () => {
          setProgress((p) => {
            if (!p) return p
            const t = p.byQuiz[quiz] ?? { right: 0, total: 0 }
            return {
              byQuiz: { ...p.byQuiz, [quiz]: { right: t.right + (correct ? 1 : 0), total: t.total + 1 } },
              days: p.days.includes(today) ? p.days : [today, ...p.days],
              today: { right: p.today.right + (correct ? 1 : 0), total: p.today.total + 1 },
            }
          })
          flush()
        },
        () => enqueue({ kind: "truco", input }),
      )
    },
    [playerId, flush],
  )

  const close = useCallback(() => setOpen(null), [])
  useBackToClose(open !== null, close, "truco-practica")
  // "Practicar ahora": el orden de la tanda (null: no está abierta). Cambia en cada tanda nueva.
  const [quick, setQuick] = useState<TrucoQuizId[] | null>(null)
  const closeQuick = useCallback(() => setQuick(null), [])
  useBackToClose(quick !== null, closeQuick, "truco-practicar-ahora")
  const startQuick = () => setQuick(trucoQuickOrder(TRUCO_QUIZ_IDS))

  if (quick) {
    return <QuizScreen key={quick.join()} order={quick} onClose={closeQuick} onAnswer={onAnswer} onAgain={startQuick} />
  }
  if (open) {
    return <QuizScreen id={open} onClose={close} onAnswer={onAnswer} />
  }

  return (
    <div className="space-y-4 pt-4 pb-8">
      <TrainerCard player={me} progress={shown} />
      <section className="space-y-2">
        <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Jugar</h3>
        {/* Jugar contra la máquina: la tarjeta grande (lleva a la pestaña Jugar). */}
        {onPlay && (
          <button
            type="button"
            onClick={onPlay}
            className="relative block w-full overflow-hidden rounded-2xl border-2 border-primary/60 bg-card text-left shadow-[0_4px_0_0] shadow-primary/30 transition-all active:translate-y-0.5 active:shadow-none"
          >
            <TrucoFelt className="h-[124px]">
              <VsMachineScene />
            </TrucoFelt>
            <div className="flex items-center gap-3 px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-lg font-black leading-tight">Contra la máquina</div>
                <div className="text-xs text-muted-foreground">Un partido mano a mano, con envido, truco y flor si querés.</div>
              </div>
              <span className="flex h-10 shrink-0 items-center rounded-full bg-primary px-5 text-base font-black text-primary-foreground shadow-[0_3px_0_0] shadow-primary/40">
                Jugar
              </span>
            </div>
          </button>
        )}
        {/* Practicar ahora: sin elegir nada, una tanda mezclada. */}
        <button
          type="button"
          onClick={startQuick}
          className="flex w-full items-center gap-3 overflow-hidden rounded-2xl border-2 border-border bg-card py-2 pl-3 pr-2 text-left transition-all active:scale-[0.98] active:bg-muted"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 font-bold">
              <Zap className="h-4 w-4 fill-primary/30 text-primary" />
              Practicar ahora
            </div>
            <div className="text-xs text-muted-foreground">{TRUCO_QUICK_LENGTH} preguntas mezcladas de los tres ejercicios.</div>
          </div>
          <div className="mr-1 shrink-0 scale-90">
            <QuickTrucoScene />
          </div>
        </button>
      </section>
      <section className="space-y-2">
        <h3 className="px-0.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ejercicios</h3>
        <div className="grid grid-cols-2 gap-2">
          {TRUCO_QUIZ_IDS.map((id, i) => {
            const t = shown?.byQuiz[id]
            const ratio = t?.total ? t.right / t.total : 0
            const mastered = isMastered(t)
            // Si son impares, el último ocupa toda la fila: escena al costado.
            const wide = TRUCO_QUIZ_IDS.length % 2 === 1 && i === TRUCO_QUIZ_IDS.length - 1
            return (
              <button
                key={id}
                type="button"
                onClick={() => setOpen(id)}
                className={cn(
                  "relative flex overflow-hidden rounded-2xl border-2 bg-card text-left transition-all active:scale-[0.97] active:bg-muted",
                  mastered ? "border-amber-400/70" : "border-border",
                  wide ? "col-span-2 flex-row" : "flex-col",
                )}
              >
                <TrucoFelt className={wide ? "w-[46%] shrink-0 py-3" : "h-[84px]"}>
                  <QuizScene quiz={id} />
                  {mastered && (
                    <span
                      title={`Dominado: ${MASTERY.min}+ respuestas con ${MASTERY.ratio * 100}% o más`}
                      className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 shadow-[0_2px_0_0] shadow-amber-700"
                    >
                      <Star className="h-3.5 w-3.5 fill-black text-black" />
                    </span>
                  )}
                </TrucoFelt>
                <div className={cn("min-w-0 flex-1 px-2.5 pb-3", wide ? "flex flex-col justify-center pt-2" : "pt-1.5")}>
                  <div className="text-sm font-bold leading-tight">{QUIZ_TITLES[id]}</div>
                  <div className="mt-0.5 text-[11px] leading-tight text-muted-foreground">{QUIZ_DESC[id]}</div>
                  <div className="mt-0.5 flex items-center justify-between gap-1 text-[11px] leading-tight text-muted-foreground">
                    <span className="truncate">{mastered ? "Dominado" : t?.total ? `${t.total} respuestas` : "Sin jugar"}</span>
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
    </div>
  )
}
