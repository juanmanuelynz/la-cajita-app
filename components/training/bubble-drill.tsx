"use client"

// "La burbuja": falta uno para cobrar, alguien va all-in y sos el último en
// hablar. La cuenta en fichas contra la de los premios (lib/poker/bubble.ts).

import { useState } from "react"
import { formatAmount } from "@/lib/formatters"
import {
  BUBBLE_CLOSE,
  callShare,
  callsWith,
  makeBubble,
  pushShare,
  type BubbleDrill as BubbleData,
} from "@/lib/poker/bubble"
import { ICM_SOURCE } from "@/lib/poker/icm"
import { describeClass } from "@/lib/poker/preflop"
import { POSITION_INFO } from "@/lib/poker/positions"
import { TOURNEY_SOURCE } from "@/lib/poker/tourney"
import { explainCallPick } from "@/lib/poker/explain"
import { AnswerButton, DrillShell, LessonButton, More, Stats, answerTone, pct, useDrill, type DrillProps } from "./drill-shell"
import { HandGrid } from "./hand-grid"
import { PotPill, RingTable, type RingSeat } from "./table-view"

const make = () => makeBubble()

function seatsOf(d: BubbleData): RingSeat[] {
  const { seats, big } = d.field
  return seats.map((pos, i) => {
    const me = i === seats.length - 1
    return {
      key: pos,
      pos,
      label: me ? "C. grande" : pos === "BTN" ? "Reparte" : pos === "SB" ? "C. chica" : `${i + 1}º`,
      // Las fichas de los que se fueron también importan: que se lean.
      readable: true,
      sub: `${formatAmount(d.stacks[i])} · ${Math.round(d.stacks[i] / big)} BB`,
      dealer: pos === "BTN",
      ...(me
        ? { hero: true, cards: d.cards }
        : { action: i === d.shover ? { kind: "bet" as const, text: "All-in" } : { kind: "fold" as const, text: "Fold" } }),
    }
  })
}

const Src = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className="underline">
    {children}
  </a>
)

export function BubbleDrill(props: DrillProps<BubbleData>) {
  const { drill: d, verdict, score, answer, next, inChallenge } = useDrill("bubble", props, make)
  const [picked, setPicked] = useState<boolean | null>(null)

  if (!d) return null
  const answered = verdict !== null
  const { prizes, seats } = d.field
  const pos = seats[d.shover]
  const prize = (x: number) => pct(x / 100, 1)

  return (
    <DrillShell
      title="La burbuja"
      question={
        <>
          Quedan <b>{seats.length}</b> y cobran <b>{prizes.length}</b>: el próximo que se va no cobra. {pos} va <b>all-in</b> y sos el
          último en hablar. ¿Pagás {formatAmount(d.toCall)}?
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
                ? "Por las fichas era call. Por los premios, no."
                : d.case === "call"
                  ? "Te alcanza hasta contando los premios."
                  : "No te alcanza ni contando solo las fichas."}
            </div>
          </div>
          <Stats
            items={[
              { label: "Tu chance", value: pct(d.equity, 0), tone: d.call ? "good" : "bad" },
              { label: "Hace falta, por fichas", value: pct(d.needChips, 0) },
              { label: "Hace falta, por premios", value: pct(d.needPrizes, 0) },
            ]}
          />
        </div>
      }
      yours={explainCallPick(picked, d.equity, d.needPrizes, "por los premios ")}
      feedback={
        <div className="space-y-3">
          <p>
            {pos} ({POSITION_INFO[pos].name.toLowerCase()}) va all-in con el {pct(pushShare(d), 0)} de las manos. Contra esas,{" "}
            <b>{describeClass(d.hand)}</b> gana el {pct(d.equity, 0)} de las veces.
          </p>
          <p>
            En premios, las fichas que arriesgás valen más que las que podés ganar. Por eso hace falta {pct(d.needPrizes, 0)} y no{" "}
            {pct(d.needChips, 0)}.
          </p>
          <More>
            <p>Lo que valen tus fichas, en parte del total de premios:</p>
            <ul className="mt-1 space-y-0.5 tabular-nums">
              <li>
                Si te vas: <b>{prize(d.value.fold)}</b>
              </li>
              <li>
                Si pagás y ganás: <b>{prize(d.value.win)}</b> (+{prize(d.value.win - d.value.fold)})
              </li>
              <li>
                Si pagás y perdés: <b>{prize(d.value.lose)}</b> (−{prize(d.value.fold - d.value.lose)})
              </li>
            </ul>
          </More>
          <More title="Con qué manos se paga">
            <p>
              En verde, las manos para pagar: el <b>{pct(callShare(d, "prizes"), 0)}</b>. Contando solo fichas sería el{" "}
              {pct(callShare(d, "chips"), 0)}.
            </p>
            <HandGrid deck="long" inRange={(h) => callsWith(h, d, "prizes")} highlight={d.hand} />
          </More>
          <LessonButton id={21} variant={props.variant} />
          <p className="text-[11px] text-muted-foreground">
            Los premios se cuentan con <Src href={ICM_SOURCE.model}>ICM</Src>, que supone que todos juegan igual de bien y no mira las
            ciegas que vienen: con muy pocas fichas a veces hay que jugársela antes. Las manos del all-in son las{" "}
            <Src href={TOURNEY_SOURCE.push}>tablas de PokerStrategy</Src>, que no tienen en cuenta la burbuja. Si el otro tiene muchas
            fichas y aprieta, va con más manos y podés pagar con alguna más. A menos de {Math.round(BUBBLE_CLOSE * 100)} puntos, las dos
            valen. Las fichas de cada uno son al azar.
          </p>
        </div>
      }
    >
      <RingTable
        seats={seatsOf(d)}
        heroCardSize={seats.length > 6 ? "sm" : "md"}
        center={
          <div className="flex flex-col items-center gap-1 text-center">
            <PotPill>Pozo {formatAmount(d.pot)}</PotPill>
            <div className="text-[11px] text-muted-foreground">
              Ciegas {formatAmount(d.field.small)}/{formatAmount(d.field.big)} · ante {d.field.ante}
            </div>
          </div>
        }
      />
      <p className="text-center text-xs text-muted-foreground">
        Torneo de {d.field.players}. Premios: {prizes.map((p) => `${p}%`).join(" · ")}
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
