"use client"

// Posiciones en torneo (Hold'em Long): all-in o fold con pocas ciegas, subir o
// fold con más. Números de PokerStrategy (lib/poker/tourney.ts).

import { useCallback, useState } from "react"
import { describeClass } from "@/lib/poker/preflop"
import { POSITION_INFO } from "@/lib/poker/positions"
import {
  makeTourney,
  TOURNEY_SEATS,
  TOURNEY_SOURCE,
  tourneyLimit,
  tourneyPercent,
  tourneyPlays,
  type TourneyDrill as TourneyData,
  type TourneyGroup,
  type TourneyMode,
} from "@/lib/poker/tourney"
import { cn } from "@/lib/utils"
import { AnswerButton, DrillShell, LessonButton, answerTone, pct, useDrill, type DrillProps } from "./drill-shell"
import { HandGrid } from "./hand-grid"
import { RingTable, type RingSeat } from "./table-view"

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-16 shrink-0 text-muted-foreground">{label}</span>
      <div className="flex flex-1 rounded-md bg-muted p-0.5" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={cn(
              "min-h-8 flex-1 rounded px-1",
              value === o.value ? "bg-background font-medium shadow-sm" : "text-muted-foreground",
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

function TourneySource({ mode }: { mode: TourneyMode }) {
  return (
    <p className="text-[11px] text-muted-foreground">
      Fuente:{" "}
      <a href={TOURNEY_SOURCE[mode]} target="_blank" rel="noreferrer" className="underline">
        PokerStrategy.com
      </a>
      , tablas de torneo con ante. Suponen que los de antes hicieron fold, que no conocés a los rivales y que los premios
      todavía no pesan. Son un punto de partida, no una ley.
    </p>
  )
}

/** "all-in con menos de 8 ciegas" / "subir con más de 20 ciegas" / "nunca". */
function limitText(mode: TourneyMode, group: TourneyGroup, hand: string): string {
  const limit = tourneyLimit(mode, group, hand)
  if (limit === null) return mode === "push" ? "es fold: no entra ni con 4 ciegas" : "es fold: no entra ni con muchas ciegas"
  if (mode === "push") return `es all-in con menos de ${limit} ciegas`
  return limit === 0 ? "se sube siempre" : `se sube con más de ${limit} ciegas`
}

function seatsOf(d: TourneyData): RingSeat[] {
  const seats = [...TOURNEY_SEATS[d.table].map((s) => s.pos), "BB"] as const
  const me = seats.indexOf(d.pos)
  return seats.map((s, i) => ({
    key: s,
    label: s === "BTN" ? "Reparte" : s === "SB" ? "C. chica" : s === "BB" ? "C. grande" : `${i + 1}º`,
    pos: s,
    dealer: s === "BTN",
    chip: s === "SB" || s === "BB" ? (true as const) : undefined,
    ...(i === me ? { hero: true, cards: d.cards } : i < me ? { action: { kind: "fold" as const, text: "Fold" } } : {}),
  }))
}

export function TourneyDrill(props: DrillProps<TourneyData>) {
  const [table, setTable] = useState<6 | 8>(6)
  const [mode, setMode] = useState<TourneyMode | "mix">("mix")
  const make = useCallback(() => makeTourney(Math.random, { table, mode: mode === "mix" ? undefined : mode }), [table, mode])
  const { drill, verdict, score, answer, next, inChallenge } = useDrill("preflop", props, make)
  const [picked, setPicked] = useState<boolean | null>(null)

  if (!drill) return null
  const answered = verdict !== null
  const push = drill.mode === "push"
  const yes = push ? "All-in" : "Subo"
  const share = pct(tourneyPercent(drill.mode, drill.group, drill.stack), 0)
  const strong = push && drill.stack >= 10 && (drill.hand === "AA" || drill.hand === "KK")

  return (
    <div className="space-y-3">
      {!inChallenge && (
        <div className="space-y-1.5 pt-2">
          <Segmented
            label="Te quedan"
            value={mode}
            onChange={setMode}
            options={[
              { value: "mix", label: "Mezclado" },
              { value: "push", label: "Menos de 14" },
              { value: "raise", label: "15 o más" },
            ]}
          />
          <Segmented
            label="Mesa"
            value={table}
            onChange={setTable}
            options={[
              { value: 6, label: "6 jugadores" },
              { value: 8, label: "8 jugadores" },
            ]}
          />
        </div>
      )}
      <DrillShell
        title="Posiciones · torneo"
        question={
          <>
            Te quedan <b>{drill.stack} ciegas</b> y sos <b>{drill.pos}</b> ({POSITION_INFO[drill.pos].name.toLowerCase()}).
            {drill.pos !== "UTG" && " Los de antes hicieron fold."} ¿{push ? "All-in" : "Subís"} o fold?
          </>
        }
        score={inChallenge ? undefined : score}
        nextLabel={props.nextLabel}
        verdict={verdict}
        onNext={() => {
          setPicked(null)
          next()
        }}
        headline={
          <div className="text-2xl font-black leading-tight">
            {drill.play ? yes : "Fold"}
            <div className="text-base font-semibold text-muted-foreground">
              {drill.pos} con {drill.stack} ciegas: se juega el {share} de las manos
            </div>
          </div>
        }
        yours={
          picked !== null &&
          `${picked ? (push ? "Fuiste all-in" : "Subiste") : "Hiciste fold"}, pero desde ${drill.pos} ${describeClass(drill.hand)} ${limitText(drill.mode, drill.group, drill.hand)}. Tenés ${drill.stack}.`
        }
        feedback={
          <div className="space-y-2">
            {picked === drill.play && (
              <p>
                Desde {drill.pos}, <b>{describeClass(drill.hand)}</b> {limitText(drill.mode, drill.group, drill.hand)}. Tenés{" "}
                {drill.stack}.
              </p>
            )}
            {strong && (
              <p>
                Con una mano así y 10 ciegas o más, la fuente prefiere subir chico para que te paguen; entre all-in y fold,
                es all-in.
              </p>
            )}
            <p className="text-muted-foreground">
              <b className="text-foreground">
                {drill.pos} · {POSITION_INFO[drill.pos].name}.
              </b>{" "}
              {POSITION_INFO[drill.pos].hint}
            </p>
            <p>
              En verde, las manos para {push ? "ir all-in" : "subir"} desde ahí: el <b>{share}</b>. La tuya, con borde dorado.
            </p>
            <HandGrid
              deck="long"
              inRange={(h) => tourneyPlays(drill.mode, drill.group, h, drill.stack)}
              highlight={drill.hand}
            />
            <LessonButton id={push ? 16 : 8} variant={props.variant} />
            <TourneySource mode={drill.mode} />
          </div>
        }
      >
        <RingTable
          seats={seatsOf(drill)}
          center={
            <div className="text-center">
              <div className="text-2xl font-black leading-none tabular-nums">{drill.stack}</div>
              <div className="text-[10px] font-medium uppercase tracking-[0.15em] text-muted-foreground">ciegas te quedan</div>
            </div>
          }
        />
        <p className="-mt-2 text-[11px] text-muted-foreground">
          Con ante. Los que faltan hablar tienen las mismas fichas que vos o más.
        </p>
        <div className="grid grid-cols-2 gap-3">
          {[false, true].map((play) => (
            <AnswerButton
              key={String(play)}
              tone={answerTone(answered, { correct: play === drill.play, picked: picked === play })}
              onClick={() => {
                setPicked(play)
                answer(play === drill.play ? "right" : "wrong")
              }}
            >
              {play ? yes : "Fold"}
            </AnswerButton>
          ))}
        </div>
      </DrillShell>
    </div>
  )
}

const GROUP_LABELS: { value: TourneyGroup; label: string; seats: string }[] = [
  { value: "EP", label: "Primeros", seats: "UTG y UTG+1 en mesa de 8 (en mesa de 6 no hay)" },
  { value: "MP", label: "Medio", seats: "LJ y HJ en mesa de 8; UTG y HJ en mesa de 6" },
  { value: "CO", label: "CO", seats: "CO, justo antes del botón" },
  { value: "BU", label: "BTN", seats: "BTN, el que reparte" },
  { value: "SB", label: "SB", seats: "SB, la ciega chica" },
]

/** Para las lecciones: la tabla, eligiendo lugar y ciegas. */
export function TourneyRanges({ mode }: { mode: TourneyMode }) {
  const [group, setGroup] = useState<TourneyGroup>("CO")
  const [stack, setStack] = useState(mode === "push" ? 9 : 21)
  const stacks =
    mode === "push"
      ? [13, 11, 9, 7, 5, 4].map((s, i) => ({ value: s, label: `<${[14, 12, 10, 8, 6, 5][i]}` }))
      : [
          { value: 15, label: "15 a 20" },
          { value: 21, label: "21 a 25" },
          { value: 26, label: "Más de 25" },
        ]
  return (
    <div className="space-y-2">
      <Segmented label="Tu lugar" options={GROUP_LABELS} value={group} onChange={setGroup} />
      <Segmented label="Te quedan" options={stacks} value={stack} onChange={setStack} />
      <p className="text-xs text-muted-foreground">
        {GROUP_LABELS.find((g) => g.value === group)!.seats}. En verde, las manos para {mode === "push" ? "ir all-in" : "subir"}:
        el <b className="text-foreground">{pct(tourneyPercent(mode, group, stack), 0)}</b>. Arriba a la derecha las del mismo
        palo, abajo a la izquierda las de distinto palo y en la diagonal los pares.
      </p>
      <HandGrid deck="long" inRange={(h) => tourneyPlays(mode, group, h, stack)} />
      <TourneySource mode={mode} />
    </div>
  )
}
