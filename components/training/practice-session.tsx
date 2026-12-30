"use client"

import { useCallback, useContext, useEffect, useMemo, useState } from "react"
import { Target, type LucideIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ChipSpinner } from "@/components/poker-chip"
import { playSound } from "@/lib/sounds"
import { practiceSession, quickSession, type DailyQuestion, type WeakSpot } from "@/lib/poker/training"
import type { Difficulty } from "@/lib/poker/difficulty"
import { MODES, type PokerMode } from "@/lib/poker/modes"
import { TrainingContext } from "./drill-shell"
import { QuestionSession } from "./daily-challenge"

/**
 * "Practicar lo que más fallo": 10 preguntas sacadas de tus puntos débiles (con
 * más chances el que más fallás). Al azar, no es igual para todos; cada
 * respuesta suma al progreso como cualquier ejercicio.
 */
export function PracticeSession({ spots, onExit }: { spots: WeakSpot[]; onExit: () => void }) {
  const build = useCallback((difficulty: Difficulty) => practiceSession(spots, Math.random, difficulty), [spots])
  return (
    <SessionRunner
      title="Lo que más fallás"
      icon={Target}
      build={build}
      loading="Armando tu práctica…"
      good="¡Muy bien! Si seguís así, esto deja de ser un punto débil."
      bad="Cada respuesta cuenta: tus puntos débiles se recalculan con lo que practicás."
      onExit={onExit}
    />
  )
}

/** "Entrenar ahora": 10 preguntas mezcladas del modo elegido, sin elegir nada más. */
export function QuickSession({ mode, icon, onExit }: { mode: PokerMode; icon: LucideIcon; onExit: () => void }) {
  const build = useCallback((difficulty: Difficulty) => quickSession(mode, Math.random, difficulty), [mode])
  return (
    <SessionRunner
      title={`Entrenar ahora · ${MODES[mode].label}`}
      icon={icon}
      build={build}
      loading="Mezclando las cartas…"
      good="¡Muy bien! ¿Otra tanda?"
      bad="Cada respuesta suma a tu nivel. Fijate en Tu progreso lo que más fallás."
      onExit={onExit}
    />
  )
}

/** Una tanda de 10 preguntas al azar (no es igual para todos como el desafío); cada respuesta suma al progreso. */
function SessionRunner({
  title,
  icon,
  build,
  loading,
  good,
  bad,
  onExit,
}: {
  title: string
  icon: LucideIcon
  build: (difficulty: Difficulty) => DailyQuestion[]
  loading: string
  good: string
  bad: string
  onExit: () => void
}) {
  const Icon = icon
  const parent = useContext(TrainingContext)
  const difficulty = parent.difficulty ?? "media"
  const [round, setRound] = useState(0)
  const [questions, setQuestions] = useState<DailyQuestion[] | null>(null)
  const [answers, setAnswers] = useState<boolean[]>([])
  const [done, setDone] = useState(false)

  // Fuera del render: generar tarda un poco (simulaciones), como en el desafío.
  useEffect(() => {
    setQuestions(null)
    setAnswers([])
    setDone(false)
    const t = setTimeout(() => setQuestions(build(difficulty)), 50)
    return () => clearTimeout(t)
    // La dificultad se toma al armar la tanda (no rearma si cambia en el medio).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [build, round])

  const onAnswer = useCallback(
    (...args: Parameters<NonNullable<typeof parent.onAnswer>>) => {
      parent.onAnswer?.(...args)
      setAnswers((prev) => [...prev, args[2]])
    },
    [parent],
  )
  const ctx = useMemo(() => ({ onAnswer }), [onAnswer])

  if (!questions) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
        <ChipSpinner className="h-8 w-8" />
        {loading}
      </div>
    )
  }

  if (done) {
    const right = answers.filter(Boolean).length
    return (
      <div className="animate-fade-in space-y-4 rounded-2xl border border-primary/40 bg-primary/5 p-4 text-center">
        <Icon className="mx-auto h-8 w-8 text-primary" />
        <div>
          <div className="text-sm text-muted-foreground">{title}: terminado</div>
          <div className="text-4xl font-black tabular-nums">
            {right}/{answers.length}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          {right >= answers.length * 0.8 ? good : bad}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={onExit}>
            Volver
          </Button>
          <Button onClick={() => setRound((r) => r + 1)}>Otra tanda</Button>
        </div>
      </div>
    )
  }

  return (
    <QuestionSession
      title={title}
      icon={icon}
      accent="primary"
      questions={questions}
      answers={answers}
      startAt={0}
      ctx={ctx}
      onFinish={() => {
        setDone(true)
        playSound("jingleMatch")
      }}
      onExit={onExit}
    />
  )
}
