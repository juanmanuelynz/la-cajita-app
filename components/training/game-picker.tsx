"use client"

// Selector de juego y mazo de Entrenar (arriba de cada ejercicio y en las
// lecciones): una fila con los 3 juegos y otra con Long / Short, iguales, así
// se ve que el mazo también se elige (antes era una pastilla que alternaba y
// no se notaba).

import type { ReactNode } from "react"
import type { DeckType } from "@/lib/poker/cards"
import { GAMES, GAME_IDS, type GameId } from "@/lib/poker/variants"
import { cn } from "@/lib/utils"

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { id: T; label: ReactNode; active?: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full bg-muted/70 p-1 text-sm">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={value === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "flex-1 rounded-full px-2 py-1.5 transition-all whitespace-nowrap",
            value === o.id ? cn("bg-background shadow font-semibold text-foreground", o.active) : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

const DECKS: { id: DeckType; name: string; note: string }[] = [
  { id: "long", name: "Long", note: "52 cartas" },
  { id: "short", name: "Short", note: "sin 2 a 5" },
]

export function GameDeckPicker({
  game,
  deck,
  onGame,
  onDeck,
}: {
  game: GameId
  deck: DeckType
  onGame: (g: GameId) => void
  onDeck: (d: DeckType) => void
}) {
  return (
    <div className="space-y-1.5">
      <Segmented
        label="Juego"
        value={game}
        onChange={onGame}
        options={GAME_IDS.map((id) => ({ id, label: GAMES[id].name }))}
      />
      <Segmented
        label="Mazo"
        value={deck}
        onChange={onDeck}
        options={DECKS.map((d) => ({
          id: d.id,
          // El mismo dorado que la mesa y las cartas de Short.
          active: d.id === "short" ? "bg-[#f5b82e] text-[#1c1300]" : undefined,
          label: (
            <>
              {d.name} <span className="text-xs font-normal opacity-70">· {d.note}</span>
            </>
          ),
        }))}
      />
    </div>
  )
}
