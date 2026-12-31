"use client"

import { useEffect, useMemo, useState } from "react"
import { Check, Flame, Target, UserRound } from "lucide-react"
import { Button } from "@/components/ui/button"
import { DIFFICULTY_NAMES, difficultyForLevel, nextDifficultyAt } from "@/lib/poker/difficulty"
import { DAILY_GOAL, goalPoints, TABLE_GOAL_MAX } from "@/lib/poker/daily-goal"
import * as db from "@/lib/database"
import { getTodayLocalDate } from "@/lib/formatters"
import { loadProgress, onPendingChange, pendingFor, saveProgress, withPendingHands, withPendingTraining } from "@/lib/offline"
import {
  DRILL_IDS,
  DRILL_NAMES,
  isGameFree,
  SEATS,
  SEAT_NAMES,
  STREETS,
  STREET_NAMES,
  WEAK_MIN_ANSWERS,
  addDays,
  dayStreak,
  weekStart,
  levelFor,
  weakSpots,
  type WeakSpot,
} from "@/lib/poker/training"
import { GAMES, GAME_IDS, isOffered } from "@/lib/poker/variants"
import type { Player, TrainingProgress, TrainingTally } from "@/lib/types"
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer"
import { cn } from "@/lib/utils"
import { pct } from "./drill-shell"

/**
 * Progreso de quien entrena. `version` cambia con cada respuesta para
 * refrescar los números (con una pequeña demora: si responde varias
 * seguidas, una sola consulta).
 */
export function useTrainingProgress(playerId: string | null, version: number) {
  // Arranca con el último que llegó (sin señal se entrena igual con tu progreso).
  const [progress, setProgress] = useState<TrainingProgress | null>(null)
  const [pendingTick, setPendingTick] = useState(0)
  useEffect(() => onPendingChange(() => setPendingTick((n) => n + 1)), [])
  useEffect(() => {
    setProgress(playerId ? loadProgress<TrainingProgress>("poker", playerId) : null)
  }, [playerId])
  useEffect(() => {
    if (!playerId) return
    let cancelled = false
    const t = setTimeout(() => {
      db.getTrainingProgress(playerId, getTodayLocalDate()).then(
        (p) => {
          if (cancelled) return
          saveProgress("poker", playerId, p)
          setProgress(p)
        },
        () => {}, // sin conexión: se queda con lo último que tenía
      )
    }, 600)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [playerId, version])
  // Más las respuestas que todavía esperan señal para guardarse.
  return useMemo(
    () => {
      if (!playerId) return progress
      const today = getTodayLocalDate()
      return withPendingHands(withPendingTraining(progress, pendingFor("poker", playerId), today), pendingFor("mesa", playerId), today)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [progress, playerId, pendingTick],
  )
}

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("")
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary font-black text-primary-foreground",
        className,
      )}
    >
      {initials}
    </div>
  )
}

/** Anillo de la meta del día. */
function GoalRing({ done, goal }: { done: number; goal: number }) {
  const r = 19
  const c = 2 * Math.PI * r
  const ratio = Math.min(1, done / goal)
  const complete = done >= goal
  return (
    <div className="relative h-10 w-10" aria-label={`Meta del día: ${done} de ${goal} puntos`} title={`Meta del día: ${done} de ${goal} puntos`}>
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
          strokeDashoffset={c * (1 - ratio)}
          className={cn("transition-[stroke-dashoffset] duration-700", complete ? "stroke-amber-400" : "stroke-primary")}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        {complete ? (
          <Check className="h-5 w-5 text-amber-400" strokeWidth={3} />
        ) : (
          // Puntos de hoy sobre la meta: "10" solo no se entendía de dónde salía.
          <span className="flex flex-col items-center leading-none tabular-nums">
            <span className="text-[11px] font-bold">{done}</span>
            <span className="text-[8px] text-muted-foreground">/{goal}</span>
          </span>
        )}
      </div>
    </div>
  )
}

function TallyBar({ label, tally }: { label: string; tally?: TrainingTally }) {
  const total = tally?.total ?? 0
  const ratio = total ? tally!.right / total : 0
  return (
    <div>
      <div className="flex justify-between text-xs mb-0.5">
        <span>{label}</span>
        <span className="text-muted-foreground tabular-nums">
          {total ? `${pct(ratio, 0)} · ${tally!.right}/${total}` : "sin jugar"}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn("h-full", ratio >= 0.8 ? "bg-emerald-500" : ratio >= 0.5 ? "bg-amber-500" : "bg-rose-500")}
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
    </div>
  )
}

/** Aciertos por calle: 4 anillos (sin datos: guion). */
function StreetRings({ byStreet }: { byStreet: Record<string, TrainingTally> }) {
  return (
    <div className="grid grid-cols-4 gap-2">
      {STREETS.map((st) => {
        const t = byStreet[st]
        const ratio = t?.total ? t.right / t.total : null
        const r = 19
        const c = 2 * Math.PI * r
        return (
          <div key={st} className="flex flex-col items-center gap-1" title={t ? `${t.right} de ${t.total}` : "sin jugar"}>
            <div className="relative h-14 w-14">
              <svg viewBox="0 0 48 48" className="h-14 w-14 -rotate-90" aria-hidden>
                <circle cx="24" cy="24" r={r} fill="none" strokeWidth="4" className="stroke-muted" />
                {ratio !== null && (
                  <circle
                    cx="24"
                    cy="24"
                    r={r}
                    fill="none"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={c}
                    strokeDashoffset={c * (1 - ratio)}
                    className="stroke-primary transition-[stroke-dashoffset] duration-700"
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-sm font-bold tabular-nums">
                {ratio === null ? "—" : pct(ratio, 0)}
              </div>
            </div>
            <div className="text-center text-[11px] leading-tight">{STREET_NAMES[st]}</div>
            <div className="text-[10px] tabular-nums text-muted-foreground">{t ? `${t.right}/${t.total}` : "sin jugar"}</div>
          </div>
        )
      })}
    </div>
  )
}

/** % de aciertos de las últimas 8 semanas (una barra por semana; tocando, el detalle). */
function WeeklyBars({ byWeek }: { byWeek: (TrainingTally & { week: string })[] }) {
  const thisWeek = weekStart(getTodayLocalDate())
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(thisWeek, (i - 7) * 7))
  const map = new Map(byWeek.map((w) => [w.week, w]))
  const [sel, setSel] = useState<string>(thisWeek)
  const selT = map.get(sel)
  const label = (w: string) => `${Number(w.slice(8))}/${Number(w.slice(5, 7))}`
  return (
    <div className="space-y-2">
      <div className="flex h-24 items-end gap-1.5 border-b border-border">
        {weeks.map((w) => {
          const t = map.get(w)
          const ratio = t?.total ? t.right / t.total : 0
          return (
            <button
              key={w}
              type="button"
              onClick={() => setSel(w)}
              aria-label={`Semana del ${label(w)}: ${t ? `${pct(ratio, 0)} (${t.right} de ${t.total})` : "sin jugar"}`}
              className="flex h-full flex-1 items-end justify-center"
            >
              {t && (
                <span
                  className={cn("w-full max-w-5 rounded-t-[4px] transition-colors", sel === w ? "bg-primary" : "bg-primary/45")}
                  style={{ height: `${Math.max(4, ratio * 100)}%` }}
                />
              )}
            </button>
          )
        })}
      </div>
      <div className="flex gap-1.5 text-[10px] text-muted-foreground">
        {weeks.map((w) => (
          <span key={w} className={cn("flex-1 text-center tabular-nums", sel === w && "font-semibold text-foreground")}>
            {label(w)}
          </span>
        ))}
      </div>
      <p className="text-xs">
        Semana del {label(sel)}:{" "}
        {selT ? (
          <>
            <b>{pct(selT.right / selT.total, 0)}</b> bien ({selT.right} de {selT.total})
          </>
        ) : (
          <span className="text-muted-foreground">sin jugar</span>
        )}
      </p>
    </div>
  )
}

/** "¿Call o fold? · Omaha Short" (GTO vale igual para todos los juegos: sin juego). */
function spotName(s: WeakSpot) {
  if (isGameFree(s.drill)) return DRILL_NAMES[s.drill]
  return `${DRILL_NAMES[s.drill]} · ${GAMES[s.variant.game].name} ${s.variant.deck === "short" ? "Short" : "Long"}`
}

/** Tus puntos débiles: los 3 ejercicios × juego en que más fallás y el botón para practicarlos. */
function WeakSpots({ progress, onPractice }: { progress: TrainingProgress; onPractice: (spots: WeakSpot[]) => void }) {
  // `?? {}`: durante un deploy el servidor viejo todavía no lo manda.
  const spots = weakSpots(progress.byDrillVariant ?? {})
  return (
    <div className="space-y-2 rounded-2xl border border-rose-500/30 bg-rose-500/5 p-3">
      <div className="flex items-center gap-1.5 text-xs uppercase tracking-wide text-muted-foreground">
        <Target className="h-3.5 w-3.5" /> Tus puntos débiles
      </div>
      {spots.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          Todavía no hay datos suficientes: aparecen cuando tenés al menos {WEAK_MIN_ANSWERS} respuestas en un ejercicio
          con un mismo juego y alguna mal.
        </p>
      ) : (
        <>
          {spots.map((s) => (
            <div key={`${s.drill}:${s.variant.game}:${s.variant.deck}`}>
              <div className="mb-0.5 flex justify-between gap-2 text-xs">
                <span className="min-w-0 truncate">{spotName(s)}</span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  fallás {s.total - s.right} de {s.total}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-rose-500" style={{ width: `${s.miss * 100}%` }} />
              </div>
            </div>
          ))}
          <Button className="mt-1 w-full" onClick={() => onPractice(spots)}>
            <Target className="mr-1.5 h-4 w-4" /> Practicar lo que más fallo
          </Button>
        </>
      )}
    </div>
  )
}

function StatsDrawer({
  open,
  onOpenChange,
  progress,
  streak,
  onPractice,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  progress: TrainingProgress | null
  streak: number
  onPractice: (spots: WeakSpot[]) => void
}) {
  const all = progress
    ? Object.values(progress.byDrill).reduce((a, t) => ({ right: a.right + t.right, total: a.total + t.total }), {
        right: 0,
        total: 0,
      })
    : null
  const lvl = levelFor(all?.right ?? 0)
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle>Tu progreso</DrawerTitle>
          <DrawerDescription>
            {progress && <>Nivel {lvl.level} · {lvl.title}: te faltan {lvl.span - lvl.into} aciertos para el {lvl.level + 1}. </>}
            Meta del día: {DAILY_GOAL} puntos. Suma 1 cada respuesta y 1 cada mano que jugás contra los bots (hasta{" "}
            {TABLE_GOAL_MAX} por día; no suben el nivel).
            {progress && (
              <span className="mt-1 block">
                Dificultad de los ejercicios: <b>{DIFFICULTY_NAMES[difficultyForLevel(lvl.level)]}</b>
                {nextDifficultyAt(difficultyForLevel(lvl.level)) !== null &&
                  ` (sube en el nivel ${nextDifficultyAt(difficultyForLevel(lvl.level))})`}
                . El Desafío del día es igual para todos.
              </span>
            )}
          </DrawerDescription>
        </DrawerHeader>
        <div className="px-4 pb-8 space-y-5 max-h-[65vh] overflow-y-auto">
          {!progress ? (
            <p className="text-xs text-muted-foreground">Cargando…</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                {[
                  { v: String(all?.total ?? 0), l: "respuestas" },
                  { v: all?.total ? pct(all.right / all.total, 0) : "—", l: "aciertos" },
                  { v: String(streak), l: "días seguidos" },
                ].map((s) => (
                  <div key={s.l} className="rounded-xl bg-muted/60 py-2">
                    <div className="text-xl font-black tabular-nums">{s.v}</div>
                    <div className="text-[10px] uppercase text-muted-foreground">{s.l}</div>
                  </div>
                ))}
              </div>
              <WeakSpots
                progress={progress}
                onPractice={(spots) => {
                  onOpenChange(false)
                  onPractice(spots)
                }}
              />
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Por semana</div>
                <WeeklyBars byWeek={progress.byWeek ?? []} />
              </div>
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Por calle</div>
                <StreetRings byStreet={progress.byStreet ?? {}} />
                <p className="text-[11px] text-muted-foreground">
                  Outs y ¿Call o fold? cuentan solo las respuestas nuevas (antes no se guardaba si era flop o turn).
                </p>
              </div>
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Antes del flop, por lugar</div>
                {SEATS.map((st) => (
                  <TallyBar key={st} label={SEAT_NAMES[st]} tally={progress.bySeat?.[st]} />
                ))}
                <p className="text-[11px] text-muted-foreground">Cuenta solo las respuestas nuevas.</p>
              </div>
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Por ejercicio</div>
                {DRILL_IDS.map((d) => (
                  <TallyBar key={d} label={DRILL_NAMES[d]} tally={progress.byDrill[d]} />
                ))}
              </div>
              <div className="space-y-2">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Por juego</div>
                {GAME_IDS.flatMap((g) =>
                  // Lo que ya no se ofrece (Manhattan Short) solo si respondiste alguna.
                  (["long", "short"] as const).filter((d) => isOffered({ game: g, deck: d }) || progress.byVariant[`${g}:${d}`]).map((d) => (
                    <TallyBar
                      key={`${g}:${d}`}
                      label={`${GAMES[g].name} · ${d === "long" ? "Long" : "Short"}`}
                      tally={progress.byVariant[`${g}:${d}`]}
                    />
                  )),
                )}
              </div>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  )
}

/** Aviso cuando la sesión no tiene jugador (el admin, si ADMIN_PLAYER no está en la base). */
export function NoPlayerCard() {
  return (
    <div className="flex w-full items-center gap-3 rounded-2xl border border-dashed p-3">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted">
        <UserRound className="h-6 w-6 text-muted-foreground" />
      </div>
      <div className="min-w-0 flex-1 text-sm text-muted-foreground">
        Tu usuario no tiene jugador asociado, así que el progreso no se guarda.
      </div>
    </div>
  )
}

/**
 * Tarjeta de quien entrena (el que entró con su PIN): avatar y nombre, nivel
 * con su barra, racha de días y el anillo de la meta de hoy (tocando cualquier
 * parte, el detalle).
 */
export function TrainerCard({
  player,
  progress,
  onPractice,
}: {
  player: Player | null
  progress: TrainingProgress | null
  /** "Practicar lo que más fallo" (desde el panel de progreso). */
  onPractice: (spots: WeakSpot[]) => void
}) {
  const [statsOpen, setStatsOpen] = useState(false)

  if (!player) return <NoPlayerCard />

  const right = progress ? Object.values(progress.byDrill).reduce((a, t) => a + t.right, 0) : 0
  const lvl = levelFor(right)
  const streak = progress ? dayStreak(progress.days, getTodayLocalDate()) : 0
  const today = progress ? goalPoints(progress) : 0

  return (
    <>
      <StatsDrawer
        open={statsOpen}
        onOpenChange={setStatsOpen}
        progress={progress}
        streak={streak}
        onPractice={onPractice}
      />
      {/* Toda la tarjeta abre el progreso (antes solo la racha y el anillo). */}
      <button
        type="button"
        onClick={() => setStatsOpen(true)}
        aria-label="Ver tu progreso"
        className="relative block w-full overflow-hidden rounded-2xl border bg-gradient-to-br from-primary/20 via-card to-card px-3 py-2 text-left transition-transform active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <div className="flex items-center gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3 text-left">
            <Avatar name={player.name} className="h-10 w-10" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="min-w-0 truncate font-bold leading-tight">{player.name}</span>
              </div>
              {/* El nivel, una sola vez: al lado de la barra que muestra cuánto falta para el próximo. */}
              <div className="mt-1 flex items-center gap-2">
                <div className="h-1.5 min-w-6 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500 transition-[width] duration-700"
                    style={{ width: `${(lvl.into / lvl.span) * 100}%` }}
                  />
                </div>
                <span className="shrink-0 whitespace-nowrap text-[11px] font-semibold text-amber-500">
                  Nv {lvl.level} · {lvl.title}
                </span>
              </div>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2 px-1 py-0.5">
            <div className="flex items-center gap-0.5 leading-none">
              <Flame
                className={cn("h-5 w-5", streak > 0 ? "fill-amber-500/30 text-amber-500" : "text-muted-foreground")}
              />
              <span
                className={cn("text-sm font-black tabular-nums", streak > 0 ? "text-amber-500" : "text-muted-foreground")}
              >
                {streak}
              </span>
            </div>
            <GoalRing done={today} goal={DAILY_GOAL} />
          </div>
        </div>
      </button>
    </>
  )
}
