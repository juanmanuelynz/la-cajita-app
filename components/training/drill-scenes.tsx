import type { ReactNode } from "react"
import { parseCards } from "@/lib/poker/cards"
import type { DrillId } from "@/lib/poker/drill-ids"
import { cn } from "@/lib/utils"
import { CHIP_COLORS, PokerChip } from "@/components/poker-chip"
import { CardBack, PlayingCard } from "./playing-card"

/**
 * Mini escenas para las tarjetas del menú de Entrenar: cartas de verdad sobre
 * el paño, una por ejercicio. Cartas fijas (sin azar), así se pueden dibujar
 * en el servidor.
 */

const c = (text: string) => parseCards(text)

/** Paño verde con luz al medio, como la mesa de los ejercicios. */
export function Felt({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "relative flex items-center justify-center overflow-hidden",
        "bg-[radial-gradient(ellipse_at_50%_40%,color-mix(in_srgb,var(--primary)_30%,var(--card)),color-mix(in_srgb,var(--primary)_8%,var(--card))_80%)]",
        className,
      )}
    >
      {children}
    </div>
  )
}

function Fan({ cards, tilt = 8 }: { cards: string; tilt?: number }) {
  const list = c(cards)
  const mid = (list.length - 1) / 2
  return (
    <div className="flex">
      {list.map((card, i) => (
        // Abanico: las de los costados giran y bajan un poco.
        <div
          key={card}
          className={cn("origin-bottom", i > 0 && "-ml-3")}
          style={{ transform: `rotate(${(i - mid) * tilt}deg) translateY(${Math.abs(i - mid) * 2}px)` }}
        >
          <PlayingCard card={card} size="xs" />
        </div>
      ))}
    </div>
  )
}

function Row({ cards }: { cards: string }) {
  return (
    <div className="flex gap-0.5">
      {c(cards).map((card) => (
        <PlayingCard key={card} card={card} size="xs" />
      ))}
    </div>
  )
}

function Chips({ colors, className }: { colors: number[]; className?: string }) {
  return (
    <div className={cn("flex flex-col-reverse", className)}>
      {colors.map((k, i) => (
        <PokerChip
          key={i}
          body={CHIP_COLORS[k].body}
          edge={CHIP_COLORS[k].edge}
          className={cn("h-5 w-5", i > 0 && "-mb-[15px]")}
        />
      ))}
    </div>
  )
}

const Vs = () => <span className="px-1 text-[10px] font-black uppercase text-white/70">vs</span>

/** Lo que se dibuja para cada ejercicio del menú. */
export function DrillScene({ drill }: { drill: DrillId }) {
  switch (drill) {
    case "usable":
      // Una mano de Omaha: ¿qué armás con esto?
      return <Fan cards="Ah Kh Qs Js" />
    case "whoWins":
      return (
        <div className="flex items-center">
          <Fan cards="Ks Kd" tilt={6} />
          <Vs />
          <Fan cards="Ah Qh" tilt={6} />
        </div>
      )
    case "compare":
      return (
        <div className="flex items-center">
          <Fan cards="As Ks" tilt={6} />
          <span className="px-1 text-sm font-black text-amber-300">?</span>
          <Fan cards="Qd Qc" tilt={6} />
        </div>
      )
    case "luz":
      return (
        <div className="flex items-center gap-2">
          <Chips colors={[0, 0, 4]} />
          <Chips colors={[0, 4]} />
          <div className="flex">
            <CardBack size="xs" className="-rotate-6" />
            <CardBack size="xs" className="-ml-3 rotate-6" />
          </div>
        </div>
      )
    case "outs":
      return (
        <div className="flex items-center gap-0.5">
          <Row cards="9h Th 2c" />
          <div className="flex h-10 w-7 items-center justify-center rounded-[5px] border-2 border-dashed border-amber-300/80 text-sm font-black text-amber-300">
            ?
          </div>
        </div>
      )
    case "potOdds":
      return (
        <div className="flex items-end gap-2">
          <Chips colors={[2, 2, 1, 1, 0]} />
          <Chips colors={[1, 0, 4]} />
          <Fan cards="Jc Tc" tilt={6} />
        </div>
      )
    case "preflop":
      // Tu mano y tu lugar en la mesa.
      return (
        <div className="flex items-center gap-2">
          <div className="flex flex-col gap-0.5 text-center text-[9px] font-black leading-[14px]">
            {["HJ", "CO", "BTN"].map((p) => (
              <span key={p} className={cn("rounded px-1", p === "BTN" ? "bg-amber-400 text-black" : "bg-black/30 text-white/70")}>
                {p}
              </span>
            ))}
          </div>
          <Fan cards="Kd 9d" tilt={6} />
        </div>
      )
    case "callShove":
      // Todas sus fichas al medio, y tu mano.
      return (
        <div className="flex items-end gap-2">
          <span className="mb-0.5 rounded bg-rose-500 px-1 text-[9px] font-black uppercase leading-[14px] text-white">All-in</span>
          <Chips colors={[1, 1, 0, 4, 2, 2]} />
          <Fan cards="Ah Ts" tilt={6} />
        </div>
      )
    case "bubble":
      // Los que quedan por fichas, el corte de los que cobran, y tu mano.
      return (
        <div className="flex items-end gap-2.5">
          <div className="flex h-10 items-end gap-1 border-b border-amber-300/80">
            {[36, 26, 18, 13].map((h) => (
              <span key={h} className="w-2 rounded-t-sm bg-amber-300" style={{ height: h }} />
            ))}
            <span className="mx-0.5 h-10 border-l-2 border-dashed border-white/50" />
            <span className="h-[7px] w-2 rounded-t-sm bg-rose-400" />
          </div>
          <Fan cards="As Jd" tilt={6} />
        </div>
      )
    default:
      return <Fan cards="Ac Ad" tilt={6} />
  }
}

/** "Entrenar ahora": un poco de cada juego, cartas de varios ejercicios. */
export function QuickScene() {
  return (
    <div className="flex items-center gap-1.5">
      <Chips colors={[4, 0, 1]} />
      <Fan cards="As Ks Qh Jd Tc" tilt={7} />
    </div>
  )
}

/** Últimos 20: las fichas de cada uno, del primero al último, y vos en dorado. */
export function FieldScene() {
  return (
    <div aria-hidden className="flex h-10 items-end gap-1">
      {[40, 30, 24, 19, 15, 12, 8, 5].map((h, i) => (
        <span key={h} className={cn("w-2 rounded-t-sm", i === 5 ? "bg-primary" : "bg-muted-foreground/35")} style={{ height: h }} />
      ))}
    </div>
  )
}

/** La sequía: una banca que sube y baja. */
export function BankScene() {
  return (
    <svg aria-hidden viewBox="0 0 84 40" className="h-10 w-[84px]">
      <line x1="0" x2="84" y1="20" y2="20" strokeDasharray="3 3" className="stroke-muted-foreground/50" />
      <path
        d="M2 20 L12 25 L15 11 L30 20 L33 15 L56 34 L59 22 L68 27 L71 6 L80 11"
        fill="none"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-primary"
      />
    </svg>
  )
}

/** La Mesa de práctica: el óvalo con jugadores alrededor y el pozo al medio. */
export function TableScene() {
  const seats = [
    "left-1/2 top-0 -translate-x-1/2",
    "right-1 top-1/2 -translate-y-1/2",
    "left-1 top-1/2 -translate-y-1/2",
  ]
  return (
    <div aria-hidden className="relative h-[72px] w-[120px]">
      <div className="absolute inset-x-3 inset-y-3 rounded-[50%] border-[3px] border-amber-900/60 bg-[radial-gradient(ellipse_at_50%_40%,#1f8a5b,#0d4a31_80%)] shadow-[inset_0_2px_8px_rgb(0_0_0/0.5)]" />
      {seats.map((pos, i) => (
        <div key={i} className={cn("absolute flex", pos)}>
          <CardBack size="mini" className="-rotate-6" />
          <CardBack size="mini" className="-ml-2 rotate-6" />
        </div>
      ))}
      <div className="absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 items-end gap-0.5">
        <Chips colors={[0, 4]} className="[&>span]:h-4 [&>span]:w-4" />
        <Chips colors={[1]} className="[&>span]:h-4 [&>span]:w-4" />
      </div>
      <div className="absolute bottom-0 left-1/2 flex -translate-x-1/2">
        <CardBack size="mini" className="-rotate-6" />
        <CardBack size="mini" className="-ml-2 rotate-6" />
      </div>
    </div>
  )
}
