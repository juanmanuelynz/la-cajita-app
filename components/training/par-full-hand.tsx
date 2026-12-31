"use client"

// Las manos de Par o Full de la Mesa de La Cajita (reglas en
// lib/poker/par-full.ts): lo que tienen de distinto. La mesa, las fichas, los
// botones de apostar y el resultado son los de siempre (bot-table.tsx).

import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { playSound, preloadSounds } from "@/lib/sounds"
import { RANK_LABELS, rankOf, sortHigh, type Card } from "@/lib/poker/cards"
import { actParFull, canOpen, changeCards, flopShown, MAX_CHANGE, PHASE_NAMES, redeal, shownOpenings, type PFState } from "@/lib/poker/par-full"
import { parFullChange, parFullDecide } from "@/lib/poker/par-full-bot"
import { cn } from "@/lib/utils"
import { ParFullRules } from "./par-full-rules"
import { CardBack, CardRow, PlayingCard } from "./playing-card"
import type { RingSeat } from "./table-view"

const HERO = 0
/** Pausa antes de la jugada de cada bot, y para leer que se reparte de nuevo si ya te fuiste. */
const BOT_DELAY_MS = 900
const REDEAL_DELAY_MS = 2200
/** Si además hay una apertura para mirar. */
const REDEAL_SHOW_MS = 4000

/** A quién se espera: al que habla o al que cambia cartas. */
export const parFullTurn = (s: PFState): number | null => (s.table.hand!.result ? null : (s.table.hand!.toAct ?? s.toChange))

/** Si ya te fuiste, o nadie puede apostar más, se reparte de nuevo solo (a veces hace falta varias veces). */
function redealsAlone(s: PFState): boolean {
  const live = s.table.hand!.players.filter((p) => !p.folded)
  return !live.some((p) => p.seat === HERO) || live.filter((p) => !p.allIn).length < 2
}

/** Los bots juegan, cambian y se reparte de nuevo solo; con `paused`, espera. `s` null: la mano es de otro juego. */
export function useParFullHand(
  s: PFState | null,
  onChange: (s: PFState) => void,
  onThought: (t: { seat: number; stage: string; reason: string }) => void,
  paused: boolean,
) {
  const cb = useRef({ onChange, onThought })
  cb.current = { onChange, onThought }
  useEffect(() => {
    if (!s || paused) return
    if (s.waiting) {
      if (!redealsAlone(s)) return
      const id = setTimeout(() => cb.current.onChange(redeal(s)), shownOpenings(s).length > 0 ? REDEAL_SHOW_MS : REDEAL_DELAY_MS)
      return () => clearTimeout(id)
    }
    const turn = parFullTurn(s)
    if (turn === null || turn === HERO) return
    const id = setTimeout(() => {
      if (s.toChange !== null) return cb.current.onChange(changeCards(s, parFullChange(s)))
      const d = parFullDecide(s)
      cb.current.onThought({ seat: turn, stage: PHASE_NAMES[s.phase], reason: d.reason })
      cb.current.onChange(actParFull(s, d.action))
    }, BOT_DELAY_MS)
    return () => clearTimeout(id)
  }, [s, paused])
  useParFullSounds(s)
}

/** Reparto, fichas, golpe al pasar y el pozo, comparando con lo de antes. */
function useParFullSounds(s: PFState | null) {
  const prev = useRef<PFState | null>(null)
  useEffect(() => preloadSounds(["cardDeal", "chipLay", "chipsTap", "chipsPush", "chipsStack"]), [])
  useEffect(() => {
    const before = prev.current
    prev.current = s
    if (!s) return
    const h = s.table.hand!
    // Al entrar a la mesa no suena; al llegar a este juego, sí.
    if (!before && s.log.length > 0) return
    const cards = (n: number, delay = 0) => {
      for (let i = 0; i < n; i++) playSound("cardDeal", { delay: delay + i * 0.09 })
    }
    if (!before || h.number !== before.table.hand!.number || s.deals !== before.deals) return cards(Math.min(8, h.players.length * 2))
    for (const a of s.log.slice(before.log.length)) {
      if (a.action === "check") playSound("chipsTap", { volume: 0.5 })
      else if (a.action !== "fold") playSound("chipLay")
    }
    if (flopShown(s) && !flopShown(before)) cards(3, 0.25)
    else if (s.phase !== before.phase && (s.phase === "tres" || s.phase === "cuatro" || s.phase === "par")) cards(2, 0.25)
    else if (before.toChange !== null) cards(s.changed[before.toChange] ?? 0)
    if (h.result && !before.table.hand!.result) {
      const mine = !!h.result.won[HERO]
      playSound(mine ? "chipsPush" : "chipsStack", { delay: 0.3, volume: mine ? 0.8 : 0.5 })
    }
  }, [s])
}

/** Los asientos de la mesa con lo propio del juego: quién está cambiando y cuántas cambió. */
export function parFullSeats(s: PFState, seats: RingSeat[]): RingSeat[] {
  return seats.map((seat, i) => {
    const n = s.changed[i]
    return {
      ...seat,
      acting: seat.acting || s.toChange === i,
      // En el cambio y después, hasta que hable: cuántas cambió.
      action: seat.action ?? (n === undefined || s.table.hand!.result ? undefined : { kind: "check" as const, text: n === 0 ? "No cambia" : `Cambia ${n}` }),
    }
  })
}

/** En qué va la mano y quién abrió. */
export function ParFullPhase({ s, name }: { s: PFState; name: (seat: number) => string }) {
  const last = s.phase === "full" ? "par" : s.phase === "cambio" || s.phase === "final" ? "full" : null
  const opener = last && s.opened[last][0]
  return (
    <div className="text-center text-sm">
      <span className="font-bold text-primary">{PHASE_NAMES[s.phase]}</span>
      {s.deals > 1 && <span className="text-xs text-muted-foreground"> · repartida {s.deals}</span>}
      {typeof opener === "number" && !s.table.hand!.result && (
        <span className="text-xs text-muted-foreground">
          {" "}
          · abrió a {last} {name(opener)}
        </span>
      )}
    </div>
  )
}

/** Las cartas del medio: una a la vista y las tres de abajo. */
export function ParFullBoard({ s, winning }: { s: PFState; winning: { table: Card[] } | null }) {
  return (
    <>
      <CardRow cards={[s.up]} size="sm" used={winning ? winning.table.filter((c) => c === s.up) : undefined} />
      {flopShown(s) ? (
        <CardRow cards={s.flop} size="xs" deal={0} used={winning?.table} className="flex-nowrap justify-center" />
      ) : (
        <div className="flex gap-1">
          {s.flop.map((c) => (
            <CardBack key={c} size="xs" />
          ))}
        </div>
      )}
    </>
  )
}

/** Lo que reemplaza a los botones de apostar: repartir de nuevo o cambiar cartas (null: se apuesta normal). */
export function ParFullPanel({ s, onChange, name }: { s: PFState; onChange: (s: PFState) => void; name: (seat: number) => string }) {
  if (s.waiting)
    return (
      <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-center text-sm">
        <p>
          <b>Nadie abrió a {s.waiting}.</b> Se reparte de nuevo y el pozo queda.
        </p>
        <ParFullOpenings s={s} name={name} />
        {!redealsAlone(s) && (
          <Button className="w-full font-bold" onClick={() => onChange(redeal(s))}>
            Repartir de nuevo
          </Button>
        )}
      </div>
    )
  if (s.toChange !== HERO) return null
  const hole = s.table.hand!.players.find((p) => p.seat === HERO)!.hole
  return <ChangePanel key={`${s.table.hand!.number}-${s.deals}`} hole={hole} onChange={(cards) => onChange(changeCards(s, cards))} />
}

/** Arriba de tus botones, en las aperturas: si podés apostar o no, y por qué. */
export function OpeningNote({ s }: { s: PFState }) {
  const note = openingNote(s)
  if (!note) return null
  return (
    <p className={cn("rounded-xl px-3 py-2 text-center text-xs font-semibold", note.ok ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
      {note.text}
    </p>
  )
}

/** Con qué abrió cada uno: no se puede mentir con la apertura. */
export function ParFullOpenings({ s, name }: { s: PFState; name: (seat: number) => string }) {
  const openings = shownOpenings(s)
  if (openings.length === 0) return null
  return (
    <div className="space-y-2 rounded-xl bg-muted px-3 py-2 text-left">
      <div className="text-xs font-semibold text-muted-foreground">Con qué abrieron</div>
      {openings.map((o) => (
        <div key={`${o.phase}-${o.seat}`} className="flex items-center justify-between gap-3">
          <span className="min-w-0 text-sm">
            <b>{name(o.seat)}</b> a {o.phase}
            <span className="block text-xs text-muted-foreground">
              {o.name}
              {o.board.length > 0 && (o.board.length === 1 ? ", con la carta de la mesa" : ", con las de la mesa")}
            </span>
          </span>
          {o.hole.length > 0 && <CardRow sort cards={o.hole} size="xs" className="shrink-0 flex-nowrap" />}
        </div>
      ))}
    </div>
  )
}

export function ParFullHelp() {
  const [open, setOpen] = useState(false)
  return (
    <div className="space-y-2">
      <Button variant="outline" size="sm" className="w-full" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? "Ocultar reglas" : "Cómo se juega Par o Full"}
      </Button>
      {open && (
        <div className="rounded-2xl border p-3">
          <ParFullRules />
        </div>
      )}
    </div>
  )
}

/** Elegir qué cartas cambiar: se tocan (hasta 2) y se confirma. */
function ChangePanel({ hole, onChange }: { hole: Card[]; onChange: (cards: Card[]) => void }) {
  const [out, setOut] = useState<Card[]>([])
  const toggle = (c: Card) => setOut((prev) => (prev.includes(c) ? prev.filter((x) => x !== c) : prev.length < MAX_CHANGE ? [...prev, c] : prev))
  return (
    <div className="space-y-3 rounded-2xl border bg-card p-3">
      <p className="text-center text-sm">
        Tocá <b>hasta {MAX_CHANGE} cartas</b> para cambiarlas
      </p>
      <div className="flex justify-center gap-1.5 pt-1">
        {sortHigh(hole).map((c) => {
          const on = out.includes(c)
          return (
            <button key={c} type="button" aria-pressed={on} onClick={() => toggle(c)} className={cn("transition-transform", on && "-translate-y-2")}>
              <PlayingCard card={c} size="md" dim={on} />
              <span className={cn("block pt-1 text-center text-[10px] font-semibold", on ? "text-amber-400" : "invisible")}>Se va</span>
            </button>
          )
        })}
      </div>
      <Button className="h-11 w-full font-bold" onClick={() => onChange(out)}>
        {out.length === 0 ? "Me quedo con estas" : out.length === 1 ? "Cambiar 1 carta" : `Cambiar ${out.length} cartas`}
      </Button>
    </div>
  )
}

/** Si tenés o no con qué abrir, para que se entienda por qué no podés subir. */
function openingNote(s: PFState): { ok: boolean; text: string } | null {
  if (s.phase !== "par" && s.phase !== "full") return null
  const ok = canOpen(s, HERO)
  const r = rankOf(s.up)
  const need = s.phase === "par" ? `un par de ${RANK_LABELS[r]}${r < 14 ? " o mejor" : ", doble par o mejor"}` : "full o mejor, o que te falte una para escalera de color"
  if (ok) return { ok, text: s.opened[s.phase].length > 0 ? "Tenés con qué abrir: también podés subir." : `Tenés para abrir a ${s.phase}.` }
  return { ok, text: `No podés apostar ni subir: hace falta ${need}.` }
}
