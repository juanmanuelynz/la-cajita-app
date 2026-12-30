"use client"

// "Qué jugador sos" (Entrenar → Ejercicios): junta cómo jugás las manos en la
// Mesa de práctica con tu perfil de los torneos y propone qué practicar.
// La lógica está en lib/poker/player-type.ts y lib/profiles.ts.

import { useEffect, useMemo, useState } from "react"
import { ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getMyStyle } from "@/lib/database"
import { loadProgress, onPendingChange, pendingFor, saveProgress } from "@/lib/offline"
import { addHand, adviceFor, compareWithTournaments, playStyle, rivalFor, TYPE_MIN_HANDS, TYPE_NAMES, TYPE_TEXT, type Advice } from "@/lib/poker/player-type"
import { ownStyleText } from "@/lib/profiles"
import { STYLE_INFO, type BotStyle } from "@/lib/poker/bot-styles"
import { cn } from "@/lib/utils"

type MyStyle = Awaited<ReturnType<typeof getMyStyle>>

/** Lo último que llegó de la base más las manos que esperan señal. */
function useMyStyle(playerId: string, version: number): MyStyle | null {
  const [data, setData] = useState<MyStyle | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => onPendingChange(() => setTick((n) => n + 1)), [])
  useEffect(() => {
    let cancelled = false
    setData(loadProgress<MyStyle>("mesa", playerId))
    getMyStyle().then(
      (d) => {
        if (cancelled) return
        saveProgress("mesa", playerId, d)
        setData(d)
      },
      () => {}, // sin conexión: queda lo último
    )
    return () => {
      cancelled = true
    }
  }, [playerId, version])
  return useMemo(() => {
    const pending = pendingFor("mesa", playerId)
    if (!data && !pending.length) return null
    return { tour: data?.tour ?? null, groups: pending.reduce((g, h) => addHand(g, h, h), data?.groups ?? []) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, playerId, tick])
}

const pct = (x: number) => `${Math.round(x * 100)}%`

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">
        {value}
        {note && <span className="ml-1 font-normal text-muted-foreground">{note}</span>}
      </dd>
    </div>
  )
}

export function PlayerTypeCard({
  playerId,
  version,
  drillLabel,
  onDrill,
  onPlay,
  onQuick,
  tableOpen,
}: {
  playerId: string
  version: number
  drillLabel: (d: Advice["drills"][number]) => string
  onDrill: (d: Advice["drills"][number]) => void
  /** Con el estilo de bots que entrena tu falla, si hay uno. */
  onPlay: (rival: BotStyle | null) => void
  onQuick: () => void
  /** Hay una mesa sin terminar: se sigue esa. */
  tableOpen: boolean
}) {
  const data = useMyStyle(playerId, version)
  const [open, setOpen] = useState(false)
  if (!data) return null
  return <PlayerTypeView data={data} open={open} onToggle={() => setOpen((v) => !v)} {...{ drillLabel, onDrill, onPlay, onQuick, tableOpen }} />
}

/** Solo lo que se ve (separado para poder mirarlo con datos de ejemplo). */
export function PlayerTypeView({
  data,
  open,
  onToggle,
  drillLabel,
  onDrill,
  onPlay,
  onQuick,
  tableOpen,
}: Omit<Parameters<typeof PlayerTypeCard>[0], "playerId" | "version"> & { data: MyStyle; open: boolean; onToggle: () => void }) {
  const s = playStyle(data.groups)
  const tour = data.tour?.style ?? null
  const advice = adviceFor(s, tour?.risk ?? null)
  const versus = compareWithTournaments(s, tour?.risk ?? null)
  const rival = rivalFor(s)
  const missing = Math.max(0, TYPE_MIN_HANDS - s.hands)
  const title = s.type ? TYPE_NAMES[s.type] : tour ? tour.name : "Todavía no sé"

  return (
    <section className="rounded-2xl border-2 border-border bg-card">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
        <div className="min-w-0 flex-1">
          <div className="text-xs text-muted-foreground">Qué jugador sos{!s.type && tour ? " · pista de los torneos" : ""}</div>
          <div className="text-lg font-black leading-tight">{title}</div>
          {!s.type && (
            <div className="mt-1.5 space-y-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full bg-primary" style={{ width: pct(s.hands / TYPE_MIN_HANDS) }} />
              </div>
              <div className="text-xs text-muted-foreground">
                {missing === 1 ? "Falta 1 mano" : `Faltan ${missing} manos`} en la Mesa de La Cajita para saber tu tipo.
              </div>
            </div>
          )}
        </div>
        <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>

      {open && (
        <div className="space-y-3 border-t px-3 py-3 text-sm">
          {s.type && <p>{TYPE_TEXT[s.type]}</p>}

          {s.type && (
            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold text-muted-foreground">En la Mesa de La Cajita · {s.hands} manos</h4>
              <dl className="space-y-1 text-xs">
                <Row label="Manos que jugás" value={pct(s.playedRate)} note={`(bot Difícil: ${pct(s.playedRef)})`} />
                <Row label="Apostás en vez de pagar" value={pct(s.raiseRate)} note={`(bot Difícil: ${pct(s.raiseRef)})`} />
                {s.judgedCalls > 0 && <Row label="Pagaste de más" value={`${s.badCalls} de ${s.judgedCalls}`} />}
                {s.judgedFolds > 0 && <Row label="Te fuiste de más" value={`${s.badFolds} de ${s.judgedFolds}`} />}
              </dl>
            </div>
          )}

          {tour && data.tour && (
            <div className="space-y-1">
              <h4 className="text-xs font-semibold text-muted-foreground">En los torneos · {data.tour.matches} partidas</h4>
              <p className="text-xs">
                {s.type && <b>{tour.name}: </b>}
                <span className={cn(!s.type && "inline-block first-letter:uppercase")}>{ownStyleText(tour)}.</span>
              </p>
              {versus && <p className="text-xs">{versus}</p>}
            </div>
          )}

          <div className="space-y-2 rounded-xl bg-muted p-3">
            <p>{advice.text}</p>
            {rival && !tableOpen && (
              <p className="text-xs text-muted-foreground">
                En la mesa, contra {STYLE_INFO[rival].name.toLowerCase()}: {STYLE_INFO[rival].lesson.charAt(0).toLowerCase() + STYLE_INFO[rival].lesson.slice(1)}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {advice.drills.map((d) => (
                <Button key={d} size="sm" onClick={() => onDrill(d)}>
                  {drillLabel(d)}
                </Button>
              ))}
              {advice.drills.length === 0 && (
                <Button size="sm" onClick={onQuick}>
                  Entrenar ahora
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => onPlay(rival)}>
                {tableOpen ? "Seguir tu mesa" : rival ? `Mesa contra ${STYLE_INFO[rival].name.toLowerCase()}` : "Mesa de La Cajita"}
              </Button>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">
            Tus manos las ves solo vos. El tipo sale de tus últimas manos contra bots, que puede no ser como jugás con el grupo; las mesas de torneo
            cuentan solo para los errores.
          </p>
        </div>
      )}
    </section>
  )
}
