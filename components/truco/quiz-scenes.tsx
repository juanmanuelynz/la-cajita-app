import type { ReactNode } from "react"
import type { TrucoCard } from "@/lib/truco/engine"
import type { TrucoQuizId } from "@/lib/truco/quiz-ids"
import { cn } from "@/lib/utils"
import { Fosforos } from "./fosforos"
import { SpanishCard, SpanishCardBack } from "./spanish-card"
import { SenaFace } from "./sena-face"

/**
 * Mini escenas para el menú de Practicar (Truco): cartas españolas sobre el
 * paño azul de la mesa (.truco-felt). Cartas fijas, sin azar.
 */

export function TrucoFelt({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div aria-hidden className={cn("truco-felt relative flex items-center justify-center overflow-hidden", className)}>
      {children}
    </div>
  )
}

function Fan({ cards, tilt = 8 }: { cards: TrucoCard[]; tilt?: number }) {
  const mid = (cards.length - 1) / 2
  return (
    <div className="flex">
      {cards.map((card, i) => (
        <div
          key={`${card.num}-${card.suit}`}
          className={cn("origin-bottom", i > 0 && "-ml-3")}
          style={{ transform: `rotate(${(i - mid) * tilt}deg) translateY(${Math.abs(i - mid) * 2}px)` }}
        >
          <SpanishCard card={card} size="sm" />
        </div>
      ))}
    </div>
  )
}

const Badge = ({ children }: { children: ReactNode }) => (
  <span className="rounded-full bg-amber-300 px-2 py-0.5 text-xs font-black text-black shadow-[0_2px_0_0] shadow-amber-700">
    {children}
  </span>
)

export function QuizScene({ quiz }: { quiz: TrucoQuizId }) {
  switch (quiz) {
    case "gana":
      return (
        <div className="flex items-center gap-1.5">
          <SpanishCard card={{ num: 1, suit: "espada" }} size="sm" className="-rotate-6" />
          <span className="text-[10px] font-black uppercase text-white/75">vs</span>
          <SpanishCard card={{ num: 7, suit: "oro" }} size="sm" className="rotate-6" />
        </div>
      )
    case "envido":
      return (
        <div className="flex items-center gap-2">
          <Fan cards={[{ num: 7, suit: "copa" }, { num: 6, suit: "copa" }, { num: 1, suit: "basto" }]} />
          <Badge>33</Badge>
        </div>
      )
    case "puntos":
      return (
        <div className="flex items-center gap-2">
          <Fosforos n={3} groupClassName="size-12" />
          <span className="rounded-xl rounded-bl-sm bg-white px-2 py-1 text-[11px] font-black leading-tight text-black shadow">
            ¡Retruco!
          </span>
        </div>
      )
    case "senas":
      return (
        <div className="flex items-center gap-2">
          <SenaFace gesture="cejas" still className="size-16" />
          <SpanishCard card={{ num: 1, suit: "espada" }} size="sm" className="rotate-6" />
        </div>
      )
  }
}

/** "Practicar ahora": un poco de cada ejercicio. */
export function QuickTrucoScene() {
  return <Fan cards={[{ num: 3, suit: "basto" }, { num: 7, suit: "espada" }, { num: 1, suit: "basto" }, { num: 12, suit: "oro" }]} tilt={7} />
}

/** Jugar contra la máquina: dos manos boca abajo y las tuyas boca arriba. */
export function VsMachineScene() {
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="flex">
        {[0, 1, 2].map((i) => (
          <SpanishCardBack key={i} size="xs" className={cn(i > 0 && "-ml-2", i === 0 ? "-rotate-6" : i === 2 ? "rotate-6" : "")} />
        ))}
      </div>
      <Fan cards={[{ num: 1, suit: "espada" }, { num: 7, suit: "oro" }, { num: 3, suit: "copa" }]} tilt={9} />
    </div>
  )
}
