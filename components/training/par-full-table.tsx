"use client"

// Mesa de Par o Full contra bots (reglas en lib/poker/par-full.ts). Usa las
// piezas de la Mesa de práctica: la mesa redonda, los botones de apostar, los
// pozos y el resumen. Todo queda en el dispositivo; no cuenta para "Qué jugador
// sos" ni para la meta del día.

import { useEffect, useMemo, useRef, useState } from "react"
import { Bot, ChevronDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { track } from "@/lib/track"
import { playSound, preloadSounds } from "@/lib/sounds"
import { botLevelOf, botWantsCajita, makeBots } from "@/lib/poker/bot"
import { RANK_LABELS, rankOf, sortHigh, type Card } from "@/lib/poker/cards"
import { DIFFICULTY_NAMES, type Difficulty } from "@/lib/poker/difficulty"
import {
  actParFull,
  canOpen,
  changeCards,
  createParFull,
  flopShown,
  MAX_CHANGE,
  PF_MAX_SEATS,
  PHASE_NAMES,
  redeal,
  startParFull,
  winningParFull,
  type PFPhase,
  type PFState,
} from "@/lib/poker/par-full"
import { parFullChange, parFullDecide } from "@/lib/poker/par-full-bot"
import { canRequestCajita, potTotal, requestCajita, type Action } from "@/lib/poker/table"
import { cn } from "@/lib/utils"
import { ActionBar, Choice, Field, load, PotsResult, save, seatsFor, Stepper, Summary } from "./bot-table"
import { pesos } from "./drill-shell"
import { ParFullRules } from "./par-full-rules"
import { CardBack, CardRow, PlayingCard } from "./playing-card"
import { PotPill, RingTable, type RingSeat } from "./table-view"

const TABLE_KEY = "la-cajita:bots:par-full"
const SETUP_KEY = "la-cajita:bots:armado-par-full"
const HERO = 0
/** Pausa antes de la jugada de cada bot, y para leer que se reparte de nuevo si ya te fuiste. */
const BOT_DELAY_MS = 900
const REDEAL_DELAY_MS = 2200

/** Difícil no le ganó a Media en este juego (par-full-bot.ts): no se ofrece. */
type Level = Exclude<Difficulty, "dificil">
const LEVELS: Level[] = ["facil", "media"]
const levelOf = (s: Setup, difficulty: Difficulty): Level => (s.level !== "auto" ? s.level : difficulty === "facil" ? "facil" : "media")

interface Setup {
  bots: number
  level: Level | "auto"
  cajita: number
  luz: number
}
const DEFAULT_SETUP: Setup = { bots: 4, level: "auto", cajita: 2000, luz: 100 }

interface Thought {
  seat: number
  phase: PFPhase
  reason: string
}

/** Manos jugadas en la mesa que quedó abierta, o null si no hay. */
export function savedParFull(): number | null {
  const s = load<PFState>(TABLE_KEY)
  return s?.table?.hand ? s.table.handsPlayed : null
}

/** Reparto, fichas, golpe al pasar y el pozo, comparando con lo de antes. */
function useSounds(s: PFState | null) {
  const prev = useRef<PFState | null>(null)
  useEffect(() => preloadSounds(["cardDeal", "chipLay", "chipsTap", "chipsPush", "chipsStack"]), [])
  useEffect(() => {
    const before = prev.current
    prev.current = s
    if (!s || !before) return
    const h = s.table.hand!
    const cards = (n: number, delay = 0) => {
      for (let i = 0; i < n; i++) playSound("cardDeal", { delay: delay + i * 0.09 })
    }
    if (h.number !== before.table.hand!.number || s.deals !== before.deals) return cards(Math.min(8, h.players.length * 2))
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

function SetupScreen({ initial, difficulty, onStart }: { initial: Setup; difficulty: Difficulty; onStart: (s: Setup) => void }) {
  const [s, setS] = useState(initial)
  const [more, setMore] = useState(false)
  const [rules, setRules] = useState(false)
  const set = (patch: Partial<Setup>) => setS((prev) => ({ ...prev, ...patch }))
  const level = levelOf(s, difficulty)
  return (
    <div className="space-y-5">
      <div className="text-center">
        <h2 className="text-2xl font-black">Par o Full</h2>
        <p className="text-sm text-muted-foreground">Con luz y mazo Long. Para subir, hay que tener con qué abrir.</p>
      </div>
      <RulesToggle open={rules} onToggle={() => setRules((v) => !v)} />
      <Field title="Mesa">
        <Stepper label="Bots" value={s.bots} step={1} min={1} max={PF_MAX_SEATS - 1} money={false} onChange={(bots) => set({ bots })} />
      </Field>
      <Field title="Nivel de los bots">
        <Choice
          value={level}
          onChange={(v) => set({ level: v })}
          options={LEVELS.map((id) => ({ id, label: DIFFICULTY_NAMES[id] }))}
        />
      </Field>
      <Button className="h-12 w-full text-base font-bold" onClick={() => onStart(s)}>
        Sentarse a jugar
      </Button>
      <p className="text-center text-xs text-muted-foreground">
        Es de práctica: no se anota como partida ni cuenta para la meta del día.
      </p>
      <Button variant="ghost" className="w-full gap-1 text-muted-foreground" aria-expanded={more} onClick={() => setMore((v) => !v)}>
        {more ? "Menos opciones" : "Más opciones: cajita y luz"}
        <ChevronDown className={cn("h-4 w-4 transition-transform", more && "rotate-180")} />
      </Button>
      {more && (
        <Field title="Fichas">
          <Stepper
            label="Cajita"
            value={s.cajita}
            step={500}
            min={1000}
            max={50000}
            onChange={(cajita) => set({ cajita, luz: Math.min(s.luz, Math.floor(cajita / 400) * 100) })}
          />
          <Stepper label="Luz" value={s.luz} step={100} min={100} max={s.cajita / 4} onChange={(luz) => set({ luz })} />
          <p className="px-1 text-xs text-muted-foreground">
            La forma de jugar de los bots es nuestra: calculan su chance de ganar simulando, no hay una estrategia publicada de este juego.
          </p>
        </Field>
      )}
    </div>
  )
}

function RulesToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <div className="space-y-2">
      <Button variant="outline" size="sm" className="w-full" aria-expanded={open} onClick={onToggle}>
        {open ? "Ocultar reglas" : "Cómo se juega"}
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

export function ParFullTable({ heroName = "Vos", difficulty = "media" }: { heroName?: string; difficulty?: Difficulty }) {
  const [state, setState] = useState<PFState | null>(null)
  const [setup, setSetup] = useState<Setup>(DEFAULT_SETUP)
  const [loaded, setLoaded] = useState(false)
  const [ended, setEnded] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [rules, setRules] = useState(false)
  const [thoughts, setThoughts] = useState<Thought[]>([])
  const [showThoughts, setShowThoughts] = useState(false)
  const counted = useRef<number | null>(null)

  // Retomar la mesa guardada (en useEffect: el reparto es al azar y no puede salir en el servidor).
  useEffect(() => {
    const saved = load<PFState>(TABLE_KEY)
    if (saved?.table?.hand) {
      setState(saved)
      if (saved.table.hand.result) counted.current = saved.table.hand.number
    }
    setSetup({ ...DEFAULT_SETUP, ...load<Partial<Setup>>(SETUP_KEY) })
    setLoaded(true)
  }, [])
  useEffect(() => {
    if (loaded) save(TABLE_KEY, ended ? null : state)
  }, [state, ended, loaded])

  const finished = state?.table.hand?.result ? state.table.hand.number : null
  useEffect(() => {
    if (finished === null || counted.current === finished) return
    counted.current = finished
    track("poker", "bot_hand", "par-full")
  }, [finished])

  const table = state?.table ?? null
  const h = table?.hand ?? null
  const turn = state && h && !h.result ? (h.toAct ?? state.toChange) : null
  const heroIn = !!h?.players.some((p) => p.seat === HERO && !p.folded)

  // Los bots juegan (y cambian) solos. Con "¿Terminar la mesa?" abierto, queda en pausa.
  useEffect(() => {
    if (!state || turn === null || turn === HERO || confirmEnd) return
    const id = setTimeout(() => {
      if (state.toChange !== null) {
        setState(changeCards(state, parFullChange(state)))
        return
      }
      const d = parFullDecide(state)
      setThoughts((prev) => [...prev, { seat: turn, phase: state.phase, reason: d.reason }])
      setState(actParFull(state, d.action))
    }, BOT_DELAY_MS)
    return () => clearTimeout(id)
  }, [state, turn, confirmEnd])

  // Nadie abrió: si ya te habías ido, o nadie puede apostar más, se reparte solo (a veces hay que repartir varias veces).
  const autoRedeal = !heroIn || (h?.players.filter((p) => !p.folded && !p.allIn).length ?? 0) < 2
  useEffect(() => {
    if (!state?.waiting || !autoRedeal || confirmEnd) return
    const id = setTimeout(() => setState(redeal(state)), REDEAL_DELAY_MS)
    return () => clearTimeout(id)
  }, [state, autoRedeal, confirmEnd])

  useSounds(state)

  const winning = useMemo(() => (state?.table.hand?.result ? winningParFull(state) : null), [state])
  const seats = useMemo<RingSeat[]>(() => {
    if (!state) return []
    return seatsFor(state.table, heroName, HERO, winning).map((seat, i) => {
      const n = state.changed[i]
      const changing = state.toChange === i
      return {
        ...seat,
        acting: seat.acting || changing,
        // En el cambio y después, hasta que hable: cuántas cambió.
        action: seat.action ?? (n === undefined || state.table.hand!.result ? undefined : { kind: "check" as const, text: n === 0 ? "No cambia" : `Cambia ${n}` }),
      }
    })
  }, [state, heroName, winning])

  if (!loaded) return null

  const start = (s: Setup) => {
    save(SETUP_KEY, s)
    setSetup(s)
    const level = levelOf(s, difficulty)
    track("poker", "bot_table", "par-full")
    counted.current = null
    setEnded(false)
    setThoughts([])
    setShowThoughts(false)
    setState(startParFull(createParFull({ cajita: s.cajita, luz: s.luz }, [{ id: "vos", name: heroName }, ...makeBots(level, s.bots, false)])))
  }
  if (!state || !table || !h) return <SetupScreen initial={setup} difficulty={difficulty} onStart={start} />
  if (ended)
    return (
      <Summary
        t={table}
        heroName={heroName}
        onNew={() => {
          setState(null)
          setEnded(false)
        }}
      />
    )

  const r = h.result
  const name = (seat: number) => (seat === HERO ? heroName : table.seats[seat].name)
  const hero = h.players.find((p) => p.seat === HERO)
  const heroBroke = !!r && table.seats[HERO].stack + table.seats[HERO].pending === 0
  const canAsk = canRequestCajita(table, HERO)
  const askCajita = () => setState({ ...state, table: requestCajita(table, HERO) })
  const canSitOut = table.seats.filter((s, i) => i !== HERO && s.stack + s.pending > 0).length >= 2
  const note = turn === HERO && h.toAct !== null ? openingNote(state) : null
  const opener = state.phase === "full" || state.phase === "cambio" || state.phase === "final" ? state.opened[state.phase === "full" ? "par" : "full"][0] : undefined
  const waiting = state.waiting
  const botLevel = botLevelOf(table.seats[1].id)

  const nextHand = (sitOut = false) => {
    let t = table
    t.seats.forEach((_, i) => {
      if (i !== HERO && botWantsCajita(t, i)) t = requestCajita(t, i)
    })
    if (heroBroke) return
    setThoughts([])
    setShowThoughts(false)
    setState(startParFull(t, Math.random, sitOut ? [HERO] : []))
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Mano {h.number} · Par o Full · Luz {pesos(table.config.luz)}
        </span>
        <span className="flex items-center gap-1">
          <Bot className="h-3 w-3" /> Bots {botLevel === "nano" ? "" : DIFFICULTY_NAMES[botLevel]}
        </span>
      </div>

      <div className="text-center text-sm">
        <span className="font-bold text-primary">{PHASE_NAMES[state.phase]}</span>
        {state.deals > 1 && <span className="text-xs text-muted-foreground"> · repartida {state.deals}</span>}
        {opener !== undefined && !r && (
          <span className="text-xs text-muted-foreground">
            {" "}
            · abrió a {state.phase === "full" ? "par" : "full"} {name(opener)}
          </span>
        )}
      </div>

      <RingTable
        seats={seats}
        heroCardSize="sm"
        center={
          <>
            <CardRow cards={[state.up]} size="sm" used={winning ? winning.table.filter((c) => c === state.up) : undefined} />
            {flopShown(state) ? (
              <CardRow cards={state.flop} size="xs" deal={0} used={winning?.table} className="flex-nowrap justify-center" />
            ) : (
              <div className="flex gap-1">
                {state.flop.map((c) => (
                  <CardBack key={c} size="xs" />
                ))}
              </div>
            )}
            <PotPill>Pozo {pesos(r ? r.pots.reduce((sum, p) => sum + p.amount, 0) : potTotal(h))}</PotPill>
          </>
        }
      />

      {r ? (
        <div className="space-y-2 rounded-2xl border bg-card p-3 text-sm">
          <PotsResult t={table} name={name} />
          {r.showdown && hero && !hero.folded && !r.won[HERO] && r.handNames[HERO] && (
            <div className="text-xs text-muted-foreground">Vos: {r.handNames[HERO]}</div>
          )}
          <div className="flex gap-2 pt-1">
            {canAsk && (
              <Button variant="outline" className="flex-1" onClick={askCajita}>
                Pedir cajita
              </Button>
            )}
            {!heroBroke && canSitOut && (
              <Button variant="outline" className="flex-1" onClick={() => nextHand(true)}>
                No entro
              </Button>
            )}
            {!heroBroke && (
              <Button className="flex-1 font-bold" onClick={() => nextHand()}>
                Siguiente mano
              </Button>
            )}
          </div>
          {heroBroke && <p className="text-xs text-muted-foreground">Te quedaste sin fichas: pedí otra cajita o terminá.</p>}
          {table.seats[HERO].pending > 0 && <p className="text-xs text-muted-foreground">Tu cajita entra en la mano siguiente.</p>}
        </div>
      ) : waiting ? (
        <div className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-3 text-center text-sm">
          <p>
            <b>Nadie abrió a {waiting}.</b> Se reparte de nuevo y el pozo queda.
          </p>
          {!autoRedeal && (
            <Button className="w-full font-bold" onClick={() => setState(redeal(state))}>
              Repartir de nuevo
            </Button>
          )}
        </div>
      ) : turn === HERO && state.toChange !== null ? (
        <ChangePanel key={`${h.number}-${state.deals}`} hole={hero!.hole} onChange={(cards) => setState(changeCards(state, cards))} />
      ) : turn === HERO ? (
        <div className="space-y-2">
          {note && (
            <p className={cn("rounded-xl px-3 py-2 text-center text-xs font-semibold", note.ok ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground")}>
              {note.text}
            </p>
          )}
          <ActionBar key={state.log.length} t={table} onAct={(a: Action) => setState(actParFull(state, a))} />
        </div>
      ) : (
        <div className="flex h-[52px] items-center justify-center rounded-2xl border border-dashed text-sm text-muted-foreground">
          {!hero
            ? "No entraste a esta mano: miran los bots…"
            : hero.folded
              ? "Te fuiste: miran los bots…"
              : `${state.toChange !== null ? "Cambia" : "Piensa"} ${turn !== null ? name(turn) : ""}…`}
        </div>
      )}

      {r && thoughts.length > 0 && (
        <div className="space-y-2">
          <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setShowThoughts((v) => !v)}>
            {showThoughts ? "Ocultar" : "Ver cómo pensaron los bots"}
          </Button>
          {showThoughts && (
            <ol className="space-y-1.5 rounded-2xl border p-3 text-xs">
              {thoughts.map((th, k) => (
                <li key={k} className="flex gap-2">
                  <span className="w-20 shrink-0 text-muted-foreground">{PHASE_NAMES[th.phase]}</span>
                  <span>
                    <b>{name(th.seat)}</b> · {th.reason}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <RulesToggle open={rules} onToggle={() => setRules((v) => !v)} />

      <div className="flex items-center justify-between gap-2 pt-1">
        {!r && canAsk ? (
          <Button variant="ghost" size="sm" onClick={askCajita}>
            Pedir cajita
          </Button>
        ) : (
          <span />
        )}
        <Button
          variant="outline"
          size="sm"
          className="border-destructive/60 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setConfirmEnd(true)}
        >
          Terminar mesa
        </Button>
      </div>

      <AlertDialog open={confirmEnd} onOpenChange={setConfirmEnd}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Terminar la mesa?</AlertDialogTitle>
            <AlertDialogDescription>
              Vas a ver el resumen y la mesa se cierra. No vas a poder seguir jugando esta mesa.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Seguir jugando</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => setEnded(true)}>
              Terminar mesa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
