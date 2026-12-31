"use client"

// Los selectores de Entrenar. Arriba de todo, La Cajita o Torneo (ModeSwitch),
// que decide casi todo. En los ejercicios los juegos vienen mezclados y el que
// quiera practicar uno solo lo elige en el botón chico (VariantFilterButton).
// GameDeckPicker es para donde hace falta un juego puntual: Calc y las lecciones.

import { useState, type ReactNode } from "react"
import { ChevronDown } from "lucide-react"
import type { DeckType } from "@/lib/poker/cards"
import { filterLabel, fixFilter, MIXED, MODES, POKER_MODES, type PokerMode, type VariantFilter } from "@/lib/poker/modes"
import { decksOf, GAMES, type GameId } from "@/lib/poker/variants"
import { cn } from "@/lib/utils"

export function ModeSwitch({ mode, onChange }: { mode: PokerMode; onChange: (m: PokerMode) => void }) {
  return (
    <div role="radiogroup" aria-label="Qué querés entrenar" className="flex rounded-2xl bg-muted/70 p-1">
      {POKER_MODES.map((m) => (
        <button
          key={m}
          type="button"
          role="radio"
          aria-checked={mode === m}
          onClick={() => onChange(m)}
          className={cn("flex-1 rounded-xl py-1.5 text-center transition-all", mode === m && "bg-background shadow")}
        >
          <span className={cn("block text-base font-bold leading-tight", mode === m ? "text-primary" : "text-muted-foreground")}>
            {MODES[m].label}
          </span>
          <span className="block text-[11px] leading-tight text-muted-foreground">{MODES[m].hint}</span>
        </button>
      ))}
    </div>
  )
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: { id: T; label: ReactNode }[]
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
            "flex-1 rounded-full px-1.5 py-1.5 transition-all whitespace-nowrap",
            value === o.id ? "bg-background shadow font-semibold text-foreground" : "text-muted-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

/** Para un juego que va con un solo mazo no hay nada que elegir. */
function OnlyDeck({ game }: { game: GameId }) {
  return <p className="px-1 py-1.5 text-center text-sm text-muted-foreground">{GAMES[game].name} va solo con mazo Long.</p>
}

const DECKS: { id: DeckType; name: string; note: string }[] = [
  { id: "long", name: "Long", note: "52 cartas" },
  { id: "short", name: "Short", note: "sin 2 a 5" },
]

export function GameDeckPicker({
  games,
  game,
  deck,
  onGame,
  onDeck,
}: {
  games: readonly GameId[]
  game: GameId
  deck: DeckType
  onGame: (g: GameId) => void
  onDeck: (d: DeckType) => void
}) {
  return (
    <div className="space-y-1.5">
      <Segmented label="Juego" value={game} onChange={onGame} options={games.map((id) => ({ id, label: GAMES[id].name }))} />
      {decksOf(game).length === 1 ? (
        <OnlyDeck game={game} />
      ) : (
        <Segmented
          label="Mazo"
          value={deck}
          onChange={onDeck}
          options={DECKS.map((d) => ({
            id: d.id,
            label: (
              <>
                {d.name} <span className="text-xs font-normal opacity-70">· {d.note}</span>
              </>
            ),
          }))}
        />
      )}
    </div>
  )
}

/** Juego y mazo, con "Todos" / "Los dos" para mezclarlos. */
export function VariantFilterPicker({
  games,
  value,
  onChange,
}: {
  games: readonly GameId[]
  value: VariantFilter
  onChange: (f: VariantFilter) => void
}) {
  return (
    <div className="space-y-1.5">
      <Segmented<VariantFilter["game"]>
        label="Juego"
        value={value.game}
        onChange={(game) => onChange(fixFilter({ ...value, game }))}
        options={[{ id: "mix", label: "Todos" }, ...games.map((id) => ({ id, label: GAMES[id].name }))]}
      />
      {value.game !== "mix" && decksOf(value.game).length === 1 ? (
        <OnlyDeck game={value.game} />
      ) : (
        <Segmented<VariantFilter["deck"]>
          label="Mazo"
          value={value.deck}
          onChange={(deck) => onChange({ ...value, deck })}
          options={[{ id: "mix", label: "Los dos" }, ...DECKS.map((d) => ({ id: d.id, label: d.name }))]}
        />
      )}
    </div>
  )
}

/** Botón chico de los ejercicios: dice "Mezclado" (o el juego elegido) y se abre al tocarlo. */
export function VariantFilterButton({
  games,
  value,
  onChange,
}: {
  games: readonly GameId[]
  value: VariantFilter
  onChange: (f: VariantFilter) => void
}) {
  const [open, setOpen] = useState(false)
  const mixed = value.game === MIXED.game && value.deck === MIXED.deck
  return (
    <div className="space-y-2">
      <button
        type="button"
        aria-expanded={open}
        aria-label={`Juegos: ${filterLabel(value)}. Cambiar`}
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex items-center gap-1 rounded-full border px-3 py-1.5 text-sm",
          mixed ? "text-muted-foreground" : "border-primary bg-primary/15 font-semibold text-primary",
        )}
      >
        {filterLabel(value)}
        <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
      </button>
      {open && <VariantFilterPicker games={games} value={value} onChange={onChange} />}
    </div>
  )
}
