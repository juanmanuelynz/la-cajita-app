"use client"

// "¿Pagás el all-in?": uno va all-in con pocas ciegas y te toca a vos, en
// cualquier lugar y momento del torneo (lib/poker/call-shove.ts).

import { useState } from "react"
import { formatAmount } from "@/lib/formatters"
import { callShare, callsWith, pushShare } from "@/lib/poker/bubble"
import { BEHIND_EXTRA, CALL_BLINDS, CALL_SOURCE, makeCallShove, type CallShoveDrill as CallData } from "@/lib/poker/call-shove"
import { describeClass } from "@/lib/poker/preflop"
import { POSITION_INFO } from "@/lib/poker/positions"
import { explainCallPick } from "@/lib/poker/explain"
import { AnswerButton, DrillShell, LessonButton, More, Stats, answerTone, pct, useDrill, type DrillProps } from "./drill-shell"
import { HandGrid } from "./hand-grid"
import { PotPill, RingTable, type RingSeat } from "./table-view"

const make = () => makeCallShove()

function seatsOf(d: CallData): RingSeat[] {
  return d.stage.seats.map((pos, i) => ({
    key: pos,
    pos,
    label: pos === "BTN" ? "Reparte" : pos === "SB" ? "C. chica" : pos === "BB" ? "C. grande" : `${i + 1}º`,
    dealer: pos === "BTN",
    ...(i === d.hero
      ? { hero: true, cards: d.cards }
      : i === d.shover
        ? { action: { kind: "bet" as const, text: "All-in" } }
        : i < d.hero
          ? { action: { kind: "fold" as const, text: "Fold" } }
          : {}),
  }))
}

export function CallShoveDrill(props: DrillProps<CallData>) {
  const { drill: d, verdict, score, answer, next, inChallenge } = useDrill("callShove", props, make)
  const [picked, setPicked] = useState<boolean | null>(null)

  if (!d) return null
  const answered = verdict !== null
  const from = d.stage.seats[d.shover]
  const you = d.stage.seats[d.hero]
  const bigs = d.stack / CALL_BLINDS.big

  return (
    <DrillShell
      title="¿Pagás el all-in?"
      question={
        <>
          {d.stage.text} {from} va <b>all-in</b> con {Math.round(bigs)} ciegas y vos sos <b>{you}</b>, con fichas parecidas.{" "}
          {d.behind === 0 ? "Sos el último en hablar." : d.behind === 1 ? "Después de vos falta hablar uno." : `Después de vos faltan hablar ${d.behind}.`}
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
        <div className="space-y-2">
          <div className="text-2xl font-black leading-tight">
            {d.call ? "Call" : "Fold"}
            <div className="text-base font-semibold text-muted-foreground">
              {d.case === "trap"
                ? "Alcanzaba por las fichas, pero no por todo lo demás."
                : d.case === "call"
                  ? "Te alcanza hasta con lo que se suma por el torneo."
                  : "No te alcanza ni contando solo las fichas."}
            </div>
          </div>
          <Stats
            items={[
              { label: "Tu chance", value: pct(d.equity, 0), tone: d.call ? "good" : "bad" },
              { label: "Hace falta, por fichas", value: pct(d.needChips, 0) },
              { label: "Hace falta, en total", value: pct(d.needPrizes, 0) },
            ]}
          />
        </div>
      }
      yours={explainCallPick(picked, d.equity, d.needPrizes, "en total ")}
      feedback={
        <div className="space-y-3">
          <p>
            {from} ({POSITION_INFO[from].name.toLowerCase()}) va all-in con el {pct(pushShare(d), 0)} de las manos. Contra esas,{" "}
            <b>{describeClass(d.hand)}</b> gana el {pct(d.equity, 0)} de las veces.
          </p>
          <More>
            <p>Lo que hace falta ganar:</p>
            <ul className="mt-1 space-y-0.5 tabular-nums">
              <li>
                Por las fichas (pagás {formatAmount(d.toCall)} para un pozo de {formatAmount(d.pot + d.toCall)}): <b>{pct(d.needChips)}</b>
              </li>
              <li>
                Por los premios, con {d.stage.left} jugadores: <b>+{pct(d.stage.extra)}</b>
              </li>
              {d.behind > 0 && (
                <li>
                  Por los que faltan hablar ({d.behind}): <b>+{pct(d.behind * BEHIND_EXTRA)}</b>
                </li>
              )}
              <li>
                En total: <b>{pct(d.needPrizes)}</b>
              </li>
            </ul>
          </More>
          <More title="Con qué manos se paga">
            <p>
              En verde, las manos para pagar: el <b>{pct(callShare(d, "prizes"), 0)}</b>.
            </p>
            <HandGrid deck="long" inRange={(h) => callsWith(h, d, "prizes")} highlight={d.hand} />
          </More>
          <LessonButton id={22} variant={props.variant} />
          <p className="text-[11px] text-muted-foreground">
            La cuenta es la de{" "}
            <a href={CALL_SOURCE} target="_blank" rel="noreferrer" className="underline">
              PokerStrategy
            </a>
            , para un torneo de 180 con fichas parejas. Si tenés más fichas que el otro, hace falta un poco menos; si él tiene más, un poco
            más. Es para cuando no lo conocés: si va all-in con todo, pagá con más.
          </p>
        </div>
      }
    >
      <RingTable
        seats={seatsOf(d)}
        heroCardSize={d.stage.seats.length > 6 ? "sm" : "md"}
        center={
          <div className="flex flex-col items-center gap-1 text-center">
            <PotPill>Pozo {formatAmount(d.pot)}</PotPill>
            <div className="text-[11px] text-muted-foreground">
              Ciegas {formatAmount(CALL_BLINDS.small)}/{formatAmount(CALL_BLINDS.big)} · ante {CALL_BLINDS.ante}
            </div>
          </div>
        }
      />
      <p className="text-center text-sm">
        Pagar cuesta <b>{formatAmount(d.toCall)}</b>.
      </p>
      <div className="grid grid-cols-2 gap-3">
        {[false, true].map((call) => (
          <AnswerButton
            key={String(call)}
            tone={answerTone(answered, { correct: call === d.call, picked: picked === call, close: d.close })}
            onClick={() => {
              setPicked(call)
              answer(d.close ? "close" : call === d.call ? "right" : "wrong")
            }}
          >
            {call ? "Call" : "Fold"}
          </AnswerButton>
        ))}
      </div>
    </DrillShell>
  )
}
