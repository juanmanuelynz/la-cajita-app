"use client"

// Mesa online (docs/plan-mesa-online.md): la lista de mesas abiertas con
// "Crear mesa" (Partidas → Online) y la mesa en sí, a pantalla completa. La
// mesa la lleva el servidor (lib/online-actions.ts); este celular le pregunta
// cada POLL_MS cómo está y le manda lo que hacés. Reutiliza las piezas de la
// Mesa de práctica (bot-table.tsx): la mesa ovalada, los botones y los pozos.

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { ArrowLeft, Bot, Globe, Plus, Trash2, Users, WifiOff, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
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
import { CHIP_COLORS, ChipSpinner, PokerChip } from "@/components/poker-chip"
import { CardBack, CardRow, deckClass, PlayingCard } from "@/components/training/playing-card"
import { PotPill, RingTable } from "@/components/training/table-view"
import { pesos } from "@/components/training/drill-shell"
import { ActionBar, Choice, Field, PotsResult, seatsFor, Stepper, variantLabel } from "@/components/training/bot-table"
import { getTodayLocalDate } from "@/lib/formatters"
import { cn } from "@/lib/utils"
import * as online from "@/lib/online-actions"
import type { OnlineResult, OnlineTableSummary } from "@/lib/online-actions"
import { canAskCajita, isBotId, type OnlineBotLevel } from "@/lib/poker/online"
import { maxSeats, potTotal, winningCards, type Action, type BettingStreet, type Structure } from "@/lib/poker/table"
import { decksOf, GAMES, GAME_IDS, isOffered, type GameId, type Variant } from "@/lib/poker/variants"
import { parseCards, type DeckType } from "@/lib/poker/cards"
import { DIFFICULTY_NAMES } from "@/lib/poker/difficulty"

/** Cada cuánto se pregunta cómo está la mesa. */
const POLL_MS = 1500
const STREET_NAMES: Record<BettingStreet, string> = { preflop: "Preflop", flop: "Flop", turn: "Turn", river: "River" }
const LEVELS: OnlineBotLevel[] = ["facil", "media", "dificil"]

const errorText = (e: unknown) => (e instanceof Error ? e.message : "No se pudo")
/** Sin señal: no es un error de la mesa, se reintenta solo. */
const isNetwork = (e: unknown) => e instanceof TypeError

// ── Lista y armado ──────────────────────────────────────────────────────────

interface Setup {
  /** Un juego fijo, o los tres. */
  game: GameId | "todos"
  /** Un mazo fijo, o los dos. */
  deck: DeckType | "ambos"
  /** Si hay más de una combinación de juego y mazo: se rota o elige el que reparte. */
  change: "rota" | "elige"
  structure: Structure
  cajita: number
  luz: number
  small: number
  big: number
  bots: number
  botLevel: OnlineBotLevel
}

const DEFAULT_SETUP: Setup = {
  game: "holdem",
  deck: "long",
  change: "rota",
  structure: "luz",
  cajita: 2000,
  luz: 100,
  small: 100,
  big: 200,
  bots: 0,
  botLevel: "media",
}

/** Los juegos de la mesa (juego × mazo). Rotando con los dos mazos: primero una vuelta Long y después una Short. */
const variantsOf = (s: Setup): Variant[] => {
  const decks: DeckType[] = s.deck === "ambos" ? ["long", "short"] : [s.deck]
  const games: GameId[] = s.game === "todos" ? [...GAME_IDS] : [s.game]
  return decks.flatMap((deck) => games.map((game) => ({ game, deck }))).filter(isOffered)
}
const modeOf = (s: Setup) => (variantsOf(s).length > 1 ? s.change : "fijo")
const seatsFor8 = (s: Setup) => Math.min(8, ...variantsOf(s).map((v) => maxSeats(v)))

function CreateForm({ onCreated, onCancel }: { onCreated: (id: string) => void; onCancel: () => void }) {
  const [s, setS] = useState<Setup>(DEFAULT_SETUP)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (patch: Partial<Setup>) =>
    setS((prev) => {
      const next = { ...prev, ...patch }
      if (next.game !== "todos" && decksOf(next.game).length === 1) next.deck = "long"
      next.bots = Math.max(0, Math.min(next.bots, seatsFor8(next) - 1))
      if (next.big < next.small) next.big = next.small
      return next
    })
  const create = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await online.createOnlineTable({
        mode: modeOf(s),
        structure: s.structure,
        luz: s.luz,
        small: s.small,
        big: s.big,
        cajita: s.cajita,
        variants: variantsOf(s),
        bots: s.bots > 0 ? { level: s.botLevel, count: s.bots } : null,
      })
      onCreated(r.id)
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  const several = variantsOf(s).length > 1
  const what = [s.game === "todos" && "el juego", s.deck === "ambos" && "el mazo"].filter(Boolean).join(" y ")

  return (
    <div className="space-y-5">
      <Field title="Juego">
        <Choice
          value={s.game}
          onChange={(game) => set({ game })}
          options={[...GAME_IDS.map((id) => ({ id, label: GAMES[id].name })), { id: "todos" as const, label: "Los tres" }]}
        />
      </Field>
      <Field title="Mazo">
        {s.game !== "todos" && decksOf(s.game).length === 1 ? (
          <p className="px-1 text-sm text-muted-foreground">{GAMES[s.game].name} va solo con mazo Long.</p>
        ) : (
          <Choice
            value={s.deck}
            onChange={(deck) => set({ deck })}
            options={[
              { id: "long", label: "Long (52)" },
              { id: "short", label: "Short (36)" },
              { id: "ambos", label: "Los dos" },
            ]}
          />
        )}
        {s.game === "todos" && s.deck !== "long" && (
          <p className="px-1 text-xs text-muted-foreground">Manhattan va solo con mazo Long{s.deck === "short" ? ": con Short no entra" : ""}.</p>
        )}
      </Field>
      {several && (
        <Field title={`Cómo cambia ${what}`}>
          <Choice
            value={s.change}
            onChange={(change) => set({ change })}
            options={[
              { id: "rota", label: "Se rota" },
              { id: "elige", label: "Elige el que reparte" },
            ]}
          />
          <p className="px-1 text-xs text-muted-foreground">
            {s.change === "rota"
              ? `Una vuelta de la mesa con cada uno: ${variantsOf(s).map(variantLabel).join(", ")}.`
              : `Antes de cada mano, el que reparte elige ${what} (si no elige en 20 segundos, se repite el anterior).`}
          </p>
        </Field>
      )}

      <Field title="Para entrar a la mano">
        <Choice
          value={s.structure}
          onChange={(structure) => set({ structure })}
          options={[
            { id: "luz", label: "Con luz" },
            { id: "ciegas", label: "Con ciegas" },
          ]}
        />
        {s.structure === "luz" ? (
          <Stepper label="Luz" value={s.luz} step={100} min={100} max={s.cajita / 4} onChange={(luz) => set({ luz })} />
        ) : (
          <>
            <Stepper label="Ciega chica" value={s.small} step={100} min={100} max={s.cajita / 4} onChange={(small) => set({ small })} />
            <Stepper label="Ciega grande" value={s.big} step={100} min={s.small} max={s.cajita / 2} onChange={(big) => set({ big })} />
          </>
        )}
        <Stepper label="Cajita" value={s.cajita} step={500} min={1000} max={50000} onChange={(cajita) => set({ cajita })} />
      </Field>

      <Field title="Bots para completar">
        <Stepper label="Bots" value={s.bots} step={1} min={0} max={seatsFor8(s) - 1} money={false} onChange={(bots) => set({ bots })} />
        {s.bots > 0 && (
          <Choice value={s.botLevel} onChange={(botLevel) => set({ botLevel })} options={LEVELS.map((id) => ({ id, label: DIFFICULTY_NAMES[id] }))} />
        )}
        <p className="px-1 text-xs text-muted-foreground">
          Hasta {seatsFor8(s)} lugares con este juego, contando los bots. Los podés agregar o sacar después, entre manos.{" "}
          <b className="text-foreground">Con bots la mesa no se anota</b>; sin bots, al cerrarla queda como suelta.
        </p>
      </Field>

      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="flex gap-2">
        <Button variant="outline" className="h-12 flex-1" onClick={onCancel} disabled={busy}>
          Cancelar
        </Button>
        <Button className="h-12 flex-[2] text-base font-bold" onClick={create} disabled={busy}>
          {busy ? "Creando…" : "Crear mesa"}
        </Button>
      </div>
    </div>
  )
}

/** Partidas → Online: las mesas abiertas y "Crear mesa". */
export function OnlineLobby({ onOpen }: { onOpen: (id: string) => void }) {
  const [tables, setTables] = useState<OnlineTableSummary[] | null>(null)
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** Admin: la mesa que va a borrar (pide confirmación). */
  const [toDelete, setToDelete] = useState<OnlineTableSummary | null>(null)
  /** Sin señal: la mesa online es lo único de Partidas que no anda offline. */
  const [offline, setOffline] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setTables(await online.listOnlineTables())
      setError(null)
      setOffline(false)
    } catch (e) {
      if (isNetwork(e)) {
        setOffline(true)
        setError(null)
      } else setError(errorText(e))
    }
  }, [])
  useEffect(() => {
    if (!navigator.onLine) setOffline(true)
    refresh()
    const id = setInterval(() => {
      if (!document.hidden) refresh()
    }, 5000)
    const goOffline = () => setOffline(true)
    window.addEventListener("offline", goOffline)
    window.addEventListener("online", refresh)
    return () => {
      clearInterval(id)
      window.removeEventListener("offline", goOffline)
      window.removeEventListener("online", refresh)
    }
  }, [refresh])

  if (creating) {
    return (
      <div className="space-y-3">
        <h2 className="text-xl font-normal">Nueva mesa online</h2>
        <CreateForm
          onCancel={() => setCreating(false)}
          onCreated={(id) => {
            setCreating(false)
            refresh()
            onOpen(id)
          }}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h2 className="text-xl font-normal">Mesa online</h2>
        <p className="text-sm text-muted-foreground">Cada uno desde su celular, en la misma mano. Te sentás y te levantás entre manos.</p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {offline ? (
        <div className="rounded-2xl border-2 border-dashed border-muted-foreground/25 px-6 py-10 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
            <WifiOff className="h-7 w-7 text-muted-foreground" />
          </div>
          <p className="text-xl font-bold">Sin señal</p>
          <p className="mt-1 text-sm text-muted-foreground">
            La mesa online necesita conexión. Las partidas y las sueltas sí se pueden cargar sin señal.
          </p>
        </div>
      ) : tables === null ? (
        <div className="flex justify-center py-6">
          <ChipSpinner />
        </div>
      ) : (
        <>
          {tables.length > 0 && (
            <div className="space-y-2">
              {tables.map((t) => (
                <Card key={t.id} className="cursor-pointer transition-colors hover:bg-muted" onClick={() => onOpen(t.id)}>
                  <CardContent className="space-y-1 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 font-semibold">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Mesa de {t.hostName}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-muted-foreground">
                        <Users className="h-3.5 w-3.5" /> {t.people.length + t.bots}/{t.seatLimit}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t.games} · {t.structure} · Cajita {pesos(t.cajita)}
                    </div>
                    <div className="text-xs">
                      {t.people.join(", ") || "Nadie sentado"}
                      {t.bots > 0 && <span className="text-muted-foreground"> · {t.bots} bot{t.bots > 1 ? "s" : ""}</span>}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs font-semibold text-primary">{t.mine ? "Volver a la mesa" : "Ver / Sentarme"}</span>
                      {t.canDelete && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="-my-1 -mr-2 h-8 text-xs text-destructive hover:text-destructive"
                          onClick={(e) => {
                            e.stopPropagation()
                            setToDelete(t)
                          }}
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" /> Borrar
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
          {tables.some((t) => t.hosted) ? (
            <p className="text-center text-xs text-muted-foreground">Ya tenés una mesa abierta: cerrala para crear otra.</p>
          ) : (
            <NewOnlineButton compact={tables.length > 0} onClick={() => setCreating(true)} />
          )}
        </>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar la mesa de {toDelete?.hostName}?</AlertDialogTitle>
            <AlertDialogDescription>
              {toDelete && toDelete.people.length > 0
                ? `Están sentados: ${toDelete.people.join(", ")}. `
                : "No hay nadie sentado. "}
              Se borra sin anotar nada.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={async () => {
                const t = toDelete
                setToDelete(null)
                if (!t) return
                try {
                  await online.deleteOnlineTable(t.id)
                  setError(null)
                } catch (e) {
                  setError(isNetwork(e) ? "Sin señal: probá de nuevo" : errorText(e))
                }
                refresh()
              }}
            >
              Borrar mesa
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

/** Un celular con su pantalla de paño verde (para la tarjeta de Crear mesa). */
function Phone({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <div className={cn("absolute rounded-[16px] bg-zinc-900 p-[3px] shadow-[0_10px_24px_-6px_rgb(0_0_0/0.7)] ring-1 ring-white/15", className)}>
      <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[13px] bg-[radial-gradient(ellipse_at_50%_35%,#1f8a5b,#0d4a31_85%)]">
        <span className="absolute top-[3px] h-[4px] w-1/3 rounded-full bg-black/60" />
        {children}
      </div>
    </div>
  )
}

/**
 * Tres celulares en la misma mano: en el tuyo ves tus cartas, en los de los
 * otros solo el dorso (así funciona la mesa online: nadie ve las del otro).
 */
function OnlineScene() {
  return (
    <div className="relative h-36 w-64" aria-hidden>
      <Phone className="left-3 top-7 h-[104px] w-[60px] -rotate-[14deg]">
        <div className="flex">
          <CardBack size="xs" className="-rotate-6" />
          <CardBack size="xs" className="-ml-3 rotate-6" />
        </div>
      </Phone>
      <Phone className="right-3 top-7 h-[104px] w-[60px] rotate-[14deg]">
        <div className="flex">
          <CardBack size="xs" className="-rotate-6" />
          <CardBack size="xs" className="-ml-3 rotate-6" />
        </div>
      </Phone>
      <Phone className="left-1/2 top-0 z-10 h-[136px] w-[78px] -translate-x-1/2">
        <div className="flex flex-col items-center gap-1.5">
          <div className="flex">
            <PlayingCard card={parseCards("As")[0]} size="xs" className="-rotate-6" />
            <PlayingCard card={parseCards("Kh")[0]} size="xs" className="-ml-2 rotate-6" />
          </div>
          <span className="rounded-full bg-amber-400 px-1.5 py-[1px] text-[8px] font-bold leading-tight text-black">Tu turno</span>
        </div>
      </Phone>
      <PokerChip body={CHIP_COLORS[4].body} edge={CHIP_COLORS[4].edge} className="absolute bottom-0 left-[38%] z-20 h-9 w-9 -rotate-12 drop-shadow-lg" />
      <PokerChip body={CHIP_COLORS[1].body} edge={CHIP_COLORS[1].edge} className="absolute bottom-1 left-[52%] z-20 h-7 w-7 rotate-12 drop-shadow-lg" />
    </div>
  )
}

/**
 * "Crear mesa", con el mismo formato que Nueva partida y Nueva suelta: grande
 * cuando no hay mesas abiertas, una barra más chica cuando ya hay.
 */
function NewOnlineButton({ compact, onClick }: { compact: boolean; onClick: () => void }) {
  const note = "Una mesa sin movimiento por 12 horas se cierra sola"
  if (compact) {
    return (
      <div className="space-y-2">
        <button
          type="button"
          onClick={onClick}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-amber-500/40 bg-amber-500/5 py-3 text-sm font-semibold text-amber-300 transition-colors hover:bg-amber-500/10 active:scale-[0.98]"
        >
          <Plus className="h-4 w-4" /> Crear otra mesa
        </button>
        <p className="text-center text-xs text-muted-foreground">{note}.</p>
      </div>
    )
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative w-full overflow-hidden rounded-2xl border-2 border-amber-500/50 bg-gradient-to-b from-amber-500/15 via-amber-500/5 to-transparent px-6 py-10 text-center shadow-lg shadow-amber-500/20 transition-all duration-200 hover:border-amber-400 hover:shadow-xl hover:shadow-amber-500/30 active:scale-[0.98]"
    >
      <div aria-hidden className="pointer-events-none absolute -top-20 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-amber-500/25 blur-3xl" />
      <div className="relative flex flex-col items-center gap-4">
        <div className="transition-transform duration-200 group-hover:scale-105">
          <OnlineScene />
        </div>
        <p className="text-2xl font-bold tracking-tight">¿Cada uno desde su casa?</p>
        <span className="inline-flex items-center gap-2 rounded-full bg-amber-400 px-6 py-2.5 text-sm font-bold text-black shadow-md shadow-amber-500/30">
          <Globe className="h-4 w-4" /> Crear mesa
        </span>
        <span className="text-xs text-muted-foreground">{note}</span>
      </div>
    </button>
  )
}

// ── La mesa ─────────────────────────────────────────────────────────────────

/**
 * Antes de la primera mano: la mesa vacía vista desde arriba, con los que ya
 * se sentaron, los lugares libres punteados y cuántos faltan para repartir.
 */
function WaitingTable({
  people,
  seatLimit,
  started,
  hostName,
  host,
}: {
  people: { id: string; name: string }[]
  seatLimit: number
  /** Ya tocaron Arrancar (o es una mesa de antes, que arranca sola). */
  started: boolean
  hostName: string
  /** Sos el que la creó: arrancás vos. */
  host: boolean
}) {
  // Lugares a la vista: los ocupados y al menos uno libre, hasta 6 (o el
  // límite de la mesa); con más gente, uno por persona.
  const slots = Math.min(seatLimit, Math.max(people.length + 1, Math.min(6, seatLimit)))
  const missing = Math.max(0, 2 - people.length)
  return (
    <div className="relative mx-auto aspect-[4/3] w-full max-w-[380px]">
      {/* Paño con borde de madera, como la tarjeta de la Mesa de práctica. */}
      <div className="absolute inset-[14%_12%] rounded-[50%] border-[6px] border-amber-900/70 bg-[radial-gradient(ellipse_at_50%_40%,#1f8a5b,#0d4a31_80%)] shadow-[inset_0_4px_16px_rgb(0_0_0/0.55),0_8px_24px_rgb(0_0_0/0.35)]" />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-[26%] text-center text-white">
        <p className="text-sm font-semibold">{missing > 0 ? "Esperando jugadores" : started ? "Por repartir…" : "Listos para arrancar"}</p>
        <p className="text-xs text-white/70">
          {missing === 2
            ? "Faltan 2 para empezar"
            : missing === 1
              ? "Falta 1 para empezar"
              : started
                ? `${people.length} en la mesa`
                : host
                  ? "Arrancá cuando quieras"
                  : `Arranca ${hostName} cuando quiera`}
        </p>
      </div>
      {Array.from({ length: slots }, (_, i) => {
        // Sobre el borde, desde abajo al medio y en el sentido de las agujas del reloj.
        const a = Math.PI / 2 + (i * 2 * Math.PI) / slots
        const p = people[i]
        return (
          <div
            key={i}
            className="absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center"
            style={{ left: `${50 + 38 * Math.cos(a)}%`, top: `${50 + 36 * Math.sin(a)}%` }}
          >
            {p ? (
              <span
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-full border-2 text-base font-bold shadow-lg",
                  isBotId(p.id) ? "border-zinc-400 bg-zinc-700 text-zinc-200" : "border-emerald-300 bg-emerald-600 text-white",
                )}
              >
                {isBotId(p.id) ? <Bot className="h-5 w-5" /> : p.name.slice(0, 1).toUpperCase()}
              </span>
            ) : (
              <span className="h-11 w-11 animate-pulse rounded-full border-2 border-dashed border-white/40 bg-zinc-900" />
            )}
            <span
              className={cn(
                "-mt-1.5 max-w-20 truncate rounded-full px-2 py-px text-[11px] font-medium shadow",
                p ? "bg-background text-foreground" : "bg-background/80 text-muted-foreground",
              )}
            >
              {p ? p.name : "Libre"}
            </span>
          </div>
        )
      })}
    </div>
  )
}

function useNow(ms = 500) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

/** La mesa a pantalla completa. */
export function OnlineTableScreen({ id, onExit }: { id: string; onExit: () => void }) {
  const [res, setRes] = useState<OnlineResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [showThoughts, setShowThoughts] = useState(false)
  const [botLevel, setBotLevel] = useState<OnlineBotLevel>("media")
  /** Diferencia entre el reloj del servidor y el del celular. */
  const skew = useRef(0)
  const inFlight = useRef(false)
  const now = useNow()

  const take = useCallback((r: OnlineResult) => {
    skew.current = r.view.serverNow - Date.now()
    setRes((prev) => (prev && prev.version > r.version ? prev : r))
  }, [])

  const poll = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      take(await online.getOnlineTable(id))
      setError(null)
    } catch (e) {
      if (!isNetwork(e)) setError(errorText(e))
    } finally {
      inFlight.current = false
    }
  }, [id, take])

  useEffect(() => {
    poll()
    const t = setInterval(() => {
      if (!document.hidden) poll()
    }, POLL_MS)
    return () => clearInterval(t)
  }, [poll])

  const run = async (f: () => Promise<OnlineResult>) => {
    setBusy(true)
    try {
      take(await f())
      setError(null)
    } catch (e) {
      setError(isNetwork(e) ? "Sin señal: probá de nuevo" : errorText(e))
    } finally {
      setBusy(false)
    }
  }

  const v = res?.view
  const t = v?.table ?? null
  const h = t?.hand ?? null
  const me = v?.me ?? null
  const seats = useMemo(() => (t?.hand ? seatsFor(t, "Vos", me ?? -1) : []), [t, me])
  const onAct = useCallback(
    (a: Action) => {
      if (!h) return
      const at = { hand: h.number, log: h.log.length }
      run(() => online.onlineAct(id, a, at))
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [h, id],
  )

  const serverNow = now + skew.current
  const secondsLeft = (until: number | null) => (until === null ? null : Math.max(0, Math.ceil((until - serverNow) / 1000)))

  if (!v) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-3 p-6">
        {error ? <p className="text-sm text-destructive">{error}</p> : <ChipSpinner />}
        <Button variant="outline" onClick={onExit}>
          Volver
        </Button>
      </div>
    )
  }

  const joiningMe = v.waiting
  const seated = me !== null
  const away = seated && !!t!.seats[me].away
  const r = h?.result ?? null
  const myTurn = !!h && !r && me !== null && h.toAct === me
  const bots = t ? t.seats.map((s, i) => ({ s, i })).filter(({ s }) => isBotId(s.id) && !s.away) : []
  const pendingBots = v.joining.filter((p) => isBotId(p.id))
  const people = (t ? t.seats.filter((s) => !s.away).length : 0) + v.joining.length
  const full = people >= v.seatLimit
  const winning = h ? winningCards(h) : null
  const big = h ? GAMES[h.variant.game].holeCount >= 4 : false

  return (
    <div className={cn("mx-auto max-w-md space-y-3 p-4 pb-10", deckClass(h?.variant.deck))}>
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={onExit}>
          <ArrowLeft className="mr-1 h-4 w-4" /> Volver
        </Button>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <Globe className="h-3.5 w-3.5" /> Mesa online
        </span>
      </div>

      {t && (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            {h ? `Mano ${h.number} · ${variantLabel(h.variant)} · ` : ""}
            {t.config.structure === "luz" ? `Luz ${pesos(t.config.luz)}` : `Ciegas ${pesos(t.config.blinds.small)}/${pesos(t.config.blinds.big)}`}
          </span>
          <span>Cajita {pesos(t.config.cajita)}</span>
        </div>
      )}

      {v.closed ? (
        <Card>
          <CardContent className="space-y-2 p-4 text-sm">
            <p className="font-semibold">La mesa se cerró.</p>
            {res?.matchId ? (
              <p className="text-muted-foreground">Se anotó como suelta: la ves en Partidas → Sueltas.</p>
            ) : (
              <p className="text-muted-foreground">{v.hadBots ? "Hubo bots, así que no se anotó." : "No se anotó."}</p>
            )}
            {t && (
              <ul className="space-y-1 pt-1">
                {t.seats
                  .filter((s) => !isBotId(s.id))
                  .map((s) => {
                    const net = s.stack - s.cajitas * t.config.cajita
                    return (
                      <li key={s.id} className="flex justify-between">
                        <span>{s.name}</span>
                        <span className={cn("font-semibold tabular-nums", net >= 0 ? "text-emerald-500" : "text-rose-500")}>
                          {net >= 0 ? "+" : "−"}
                          {pesos(Math.abs(net))}
                        </span>
                      </li>
                    )
                  })}
              </ul>
            )}
            <Button className="mt-2 w-full" onClick={onExit}>
              Volver
            </Button>
          </CardContent>
        </Card>
      ) : v.choosing ? (
        <div className="space-y-3 rounded-2xl border p-4 text-center">
          {v.choosing.seat === me ? (
            <>
              <p className="font-semibold">Repartís vos: ¿qué se juega?</p>
              <div className={cn("grid gap-2", v.choosing.options.length > 3 && "grid-cols-2")}>
                {[...v.choosing.options]
                  .sort((a, b) => GAME_IDS.indexOf(a.game) - GAME_IDS.indexOf(b.game) || a.deck.localeCompare(b.deck))
                  .map((o) => (
                  <Button
                    key={`${o.game}:${o.deck}`}
                    className="h-11 font-bold"
                    disabled={busy}
                    onClick={() => run(() => online.onlineChooseGame(id, o))}
                  >
                    {variantLabel(o)}
                  </Button>
                  ))}
              </div>
              <p className="text-xs text-muted-foreground">Te quedan {secondsLeft(v.choosing.deadline)} s (si no, se repite el anterior)</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              Reparte <b className="text-foreground">{t!.seats[v.choosing.seat].name}</b> y está eligiendo el juego… {secondsLeft(v.choosing.deadline)} s
            </p>
          )}
        </div>
      ) : !h ? (
        <div className="space-y-3">
          <WaitingTable
            people={v.joining}
            seatLimit={v.seatLimit}
            started={v.started}
            host={v.host}
            hostName={v.joining.find((p) => p.id === v.hostId)?.name ?? "el que la creó"}
          />
          {v.host && !v.started && (
            <div className="space-y-1.5">
              <Button
                className="h-12 w-full text-base font-bold"
                disabled={busy || v.closing || v.joining.length < 2}
                onClick={() => run(() => online.onlineStart(id))}
              >
                Arrancar
              </Button>
              <p className="text-center text-xs text-muted-foreground">
                {v.joining.length < 2
                  ? "Esperá que se siente alguien o agregá un bot."
                  : "Podés esperar a que se sienten más: los que lleguen después entran en la mano siguiente."}
              </p>
            </div>
          )}
        </div>
      ) : (
        <>
          <RingTable
            seats={seats}
            heroCardSize={big ? "sm" : "md"}
            center={
              <>
                {h.board.length > 0 && <CardRow cards={h.board} size={big ? "xs" : "sm"} used={winning?.board} className="flex-nowrap justify-center" />}
                <PotPill>Pozo {pesos(r ? r.pots.reduce((s, p) => s + p.amount, 0) : potTotal(h))}</PotPill>
              </>
            }
          />

          {r ? (
            <div className="space-y-2 rounded-2xl border bg-card p-3 text-sm">
              <PotsResult t={t!} name={(seat) => (seat === me ? "Vos" : t!.seats[seat].name)} />
              <p className="text-xs text-muted-foreground">
                {v.closing ? "La mesa se cierra…" : v.nextHandAt !== null ? `Próxima mano en ${secondsLeft(v.nextHandAt)} s` : "Esperando jugadores para la próxima mano"}
              </p>
            </div>
          ) : myTurn ? (
            <div className="space-y-1">
              <ActionBar key={`${h.number}:${h.log.length}`} t={t!} onAct={onAct} />
              <p className={cn("text-center text-xs", (secondsLeft(v.deadline) ?? 99) <= 10 ? "font-semibold text-rose-500" : "text-muted-foreground")}>
                Te quedan {secondsLeft(v.deadline)} s (si no, pasás o te vas)
              </p>
            </div>
          ) : (
            <div className="flex h-[52px] items-center justify-center rounded-2xl border border-dashed text-sm text-muted-foreground">
              {h.toAct !== null && `Habla ${h.toAct === me ? "vos" : t!.seats[h.toAct].name}`}
              {h.toAct !== null && !isBotId(t!.seats[h.toAct].id) && ` · ${secondsLeft(v.deadline)} s`}
            </div>
          )}

          {r && v.thoughts.length > 0 && (
            <div className="space-y-2">
              <Button variant="ghost" size="sm" className="w-full text-muted-foreground" onClick={() => setShowThoughts((x) => !x)}>
                {showThoughts ? "Ocultar" : "Ver cómo pensaron los bots"}
              </Button>
              {showThoughts && (
                <ol className="space-y-1.5 rounded-2xl border p-3 text-xs">
                  {v.thoughts.map((th, k) => (
                    <li key={k} className="flex gap-2">
                      <span className="w-16 shrink-0 text-muted-foreground">{STREET_NAMES[th.street]}</span>
                      <span>
                        <b>{t!.seats[th.seat].name}</b> · {th.reason}
                      </span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </>
      )}

      {error && <p className="text-center text-sm text-destructive">{error}</p>}

      {!v.closed && (
        <div className="space-y-3 pt-1">
          {/* Sentarse / saltearse / cajita */}
          {!seated && !joiningMe ? (
            <Button className="h-11 w-full font-bold" disabled={busy || full || v.closing} onClick={() => run(() => online.onlineJoin(id))}>
              {full ? "La mesa está llena" : "Sentarme"}
            </Button>
          ) : !seated ? (
            <p className="text-center text-xs text-muted-foreground">Te sentás en la próxima mano.</p>
          ) : (
            <div className="flex gap-2">
              <Button variant={away ? "default" : "outline"} className="flex-1" disabled={busy} onClick={() => run(() => online.onlineSkip(id, !away))}>
                {away ? "Vuelvo" : "Me salteo"}
              </Button>
              {canAskCajita(v) && (
                <Button variant="outline" className="flex-1" disabled={busy} onClick={() => run(() => online.onlineCajita(id))}>
                  Pedir cajita
                </Button>
              )}
            </div>
          )}
          {away && <p className="text-center text-xs text-muted-foreground">Te estás salteando las manos: tocá Vuelvo para entrar en la próxima.</p>}
          {seated && t!.seats[me].pending > 0 && <p className="text-center text-xs text-muted-foreground">Tu cajita entra en la mano siguiente.</p>}
          {seated && t!.seats[me].stack === 0 && t!.seats[me].pending === 0 && !away && (
            <p className="text-center text-xs text-muted-foreground">Te quedaste sin fichas: pedí otra cajita para seguir.</p>
          )}

          {/* El que creó la mesa: bots y cerrar */}
          {v.host && (
            <div className="space-y-2 rounded-2xl border p-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                <Bot className="h-3.5 w-3.5" /> Bots
              </div>
              {[...bots.map(({ s }) => s), ...pendingBots].map((b) => (
                <div key={b.id} className="flex items-center justify-between text-sm">
                  <span>
                    {b.name} <span className="text-xs text-muted-foreground">· {DIFFICULTY_NAMES[b.id.split(":")[1] as OnlineBotLevel]}</span>
                  </span>
                  <Button variant="ghost" size="icon" className="h-7 w-7" disabled={busy} onClick={() => run(() => online.onlineRemoveBot(id, b.id))} aria-label={`Sacar a ${b.name}`}>
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <div className="flex gap-2">
                <div className="flex-1">
                  <Choice value={botLevel} onChange={setBotLevel} options={LEVELS.map((l) => ({ id: l, label: DIFFICULTY_NAMES[l] }))} />
                </div>
                <Button variant="outline" disabled={busy || full || v.closing} onClick={() => run(() => online.onlineAddBot(id, botLevel))}>
                  + Bot
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">Entran o se van en la próxima mano. Con bots la mesa no se anota.</p>
              <Button variant="outline" className="w-full" disabled={busy || v.closing} onClick={() => setConfirmClose(true)}>
                {v.closing ? "Se cierra al terminar la mano" : "Cerrar mesa"}
              </Button>
            </div>
          )}
        </div>
      )}

      <AlertDialog open={confirmClose} onOpenChange={setConfirmClose}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cerrar la mesa?</AlertDialogTitle>
            <AlertDialogDescription>
              Si hay una mano en juego, se cierra cuando termine.{" "}
              {v.hadBots ? "Como hubo bots, no se anota." : "Se anota como suelta con las fichas de cada uno."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Seguir jugando</AlertDialogCancel>
            <AlertDialogAction onClick={() => run(() => online.onlineClose(id, getTodayLocalDate()))}>Cerrar mesa</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
