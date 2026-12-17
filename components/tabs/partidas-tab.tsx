"use client"

import { useEffect, useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent } from "@/components/ui/tabs"
import { IconTabsList } from "@/components/icon-tabs"
import { Globe, History, Spade } from "lucide-react"
import {
  Trash2,
  Plus,
  ChevronDown,
  ChevronUp,
  Lock,
  Sparkles,
  Zap,
} from "lucide-react"
import { ActiveMatchCard } from "@/components/active-match-card"
import { ChipSpinner } from "@/components/poker-chip"
import { HoleCards } from "@/components/hole-cards"
import { CasualBadge } from "@/components/casual-badge"
import { formatAmount, formatDate } from "@/lib/formatters"
import type { ActiveMatch, MatchWithPlayers } from "@/lib/types"
import { OnlineLobby } from "@/components/online/online-table"
import * as online from "@/lib/online-actions"
import type { OnlineTableSummary } from "@/lib/online-actions"

type PartidasSubtab = "partida" | "historial" | "sueltas" | "online"

interface PartidasTabProps {
  /** Partidas del torneo seleccionado (sin sueltas). */
  matches: MatchWithPlayers[]
  /** Partidas en curso del torneo (sin sueltas). */
  activeMatches: ActiveMatch[]
  /** Sueltas registradas: no pertenecen a ningún torneo. */
  casualMatches: MatchWithPlayers[]
  casualActiveMatches: ActiveMatch[]
  /** Invitado: solo ve y juega sueltas. */
  guest?: boolean
  expandedMatches: Set<string>
  loading: boolean
  isTournamentClosed: boolean
  onToggleExpand: (id: string) => void
  onCreateActive: () => void
  onCreateCasual: () => void
  onContinueActive: (id: string) => void
  onDeleteActive: (id: string) => void
  /** Sin esto no se muestra el botón de borrar (invitado). */
  onConfirmDeleteMatch?: (id: string) => void
  onShowSummary: (id: string) => void
  /** Arriba del contenido (no en Sueltas): el torneo, o el aviso de invitado. */
  header?: React.ReactNode
  /** Abre una mesa online a pantalla completa. */
  onOpenOnline: (id: string) => void
}

export function PartidasTab({
  matches,
  activeMatches,
  casualMatches,
  casualActiveMatches,
  guest = false,
  expandedMatches,
  loading,
  isTournamentClosed,
  onToggleExpand,
  onCreateActive,
  onCreateCasual,
  onContinueActive,
  onDeleteActive,
  onConfirmDeleteMatch,
  onShowSummary,
  header,
  onOpenOnline,
}: PartidasTabProps) {
  const [subtab, setSubtab] = useState<PartidasSubtab>("partida")
  // Mesas online abiertas: para el puntito y el aviso. Se pregunta al abrir y al
  // volver a la app (no cada tanto: cada consulta despierta la base).
  const [onlineTables, setOnlineTables] = useState<OnlineTableSummary[]>([])
  useEffect(() => {
    const load = () => {
      if (!document.hidden) online.listOnlineTables().then(setOnlineTables).catch(() => {})
    }
    load()
    document.addEventListener("visibilitychange", load)
    return () => document.removeEventListener("visibilitychange", load)
  }, [subtab])
  const liveTable = onlineTables[0]

  const renderMatch = (match: MatchWithPlayers) => {
    const isExpanded = expandedMatches.has(match.id)
    const winner = match.match_players.find((mp) => mp.position === 1)

    return (
      <Card key={match.id}>
        <CardContent className="p-4">
          <div
            className="flex justify-between items-start cursor-pointer hover:bg-muted rounded p-2 -m-2 transition-colors"
            onClick={() => onToggleExpand(match.id)}
          >
            <div className="flex-1">
              <div className="flex items-center gap-2">
                <span className="text-lg font-semibold">{formatDate(match.date)}</span>
                {match.is_casual && <CasualBadge />}
              </div>
              <div className="text-sm text-muted-foreground">
                {match.player_count} jugadores - ${formatAmount(match.total_money)}
              </div>
              {winner && (
                <div className="text-sm mt-1">🏆 Ganador: {winner.players?.name}</div>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isExpanded ? (
                <ChevronUp className="w-5 h-5" />
              ) : (
                <ChevronDown className="w-5 h-5" />
              )}
            </div>
          </div>

          {isExpanded && (
            <div className="mt-4 space-y-3">
              <div className="flex justify-between items-center">
                <div className="text-sm">
                  Dinero total jugado:{" "}
                  <span className="font-semibold">
                    ${formatAmount(match.total_money)}
                  </span>
                </div>
                {onConfirmDeleteMatch && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      onConfirmDeleteMatch(match.id)
                    }}
                    disabled={loading}
                  >
                    {loading ? (
                      <ChipSpinner className="w-4 h-4" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                  </Button>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
                {match.match_players
                  .sort((a, b) => a.position - b.position)
                  .map((mp) => (
                    <div
                      key={mp.id}
                      className="flex items-center justify-between p-2 bg-muted rounded"
                    >
                      <div className="flex items-center gap-2">
                        <div
                          className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                            mp.position === 1
                              ? "bg-yellow-500 text-black"
                              : mp.position === 2
                                ? "bg-slate-400 text-black"
                                : mp.position === 3
                                  ? "bg-orange-500 text-black"
                                  : "bg-muted-foreground text-muted"
                          }`}
                        >
                          {mp.position}
                        </div>
                        <span className="text-sm">{mp.players?.name}</span>
                      </div>
                      <span
                        className={`text-sm font-semibold ${
                          mp.money_won >= 0 ? "text-emerald-500" : "text-rose-500"
                        }`}
                      >
                        ${formatAmount(mp.money_won)}{" "}
                        <span className="text-xs text-muted-foreground font-normal">
                          ({mp.cajitas} cjt{mp.cajitas !== 1 ? "s" : ""})
                        </span>
                      </span>
                    </div>
                  ))}
              </div>
              <Button
                className="w-full"
                onClick={(e) => {
                  e.stopPropagation()
                  onShowSummary(match.id)
                }}
              >
                <Sparkles className="w-4 h-4 mr-2" />
                Ver resumen
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    )
  }


  return (
    <Tabs
      value={subtab}
      onValueChange={(v) => setSubtab(v as PartidasSubtab)}
      className="w-full"
    >
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur-sm pt-3 pb-2 -mx-1 px-1">
        <IconTabsList
          tabs={[
            { value: "partida", label: "Partida", icon: Spade },
            ...(guest ? [] : [{ value: "historial", label: "Historial", icon: History }]),
            { value: "sueltas", label: "Sueltas", icon: Zap },
            { value: "online", label: "Online", icon: Globe, dot: onlineTables.length > 0 },
          ]}
        />
      </div>

      {header && (guest || (subtab !== "sueltas" && subtab !== "online")) && <div className="pt-3">{header}</div>}

      <TabsContent value="partida" className="pt-4 pb-8 mt-0">
        <div className="space-y-4">
          {liveTable && (
            <button
              type="button"
              onClick={() => onOpenOnline(liveTable.id)}
              className="flex w-full items-center gap-3 rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-left text-sm"
            >
              <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-emerald-500" />
              <span className="flex-1">
                Hay una mesa online abierta ({liveTable.people.length + liveTable.bots}/{liveTable.seatLimit})
              </span>
              <span className="font-semibold text-emerald-500">{liveTable.mine ? "Volver" : "Sentarme"}</span>
            </button>
          )}
          {!guest && (activeMatches.length === 0 ? (
            isTournamentClosed ? (
              <div className="rounded-2xl border-2 border-dashed border-muted-foreground/25 px-6 py-12 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-muted">
                  <Lock className="h-7 w-7 text-muted-foreground" />
                </div>
                <p className="text-xl font-bold">Torneo finalizado</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  No se pueden crear partidas nuevas
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={onCreateActive}
                disabled={loading}
                className="group relative w-full overflow-hidden rounded-2xl border-2 border-primary/50 bg-gradient-to-b from-primary/15 via-primary/5 to-transparent px-6 py-12 text-center shadow-lg shadow-primary/20 transition-all duration-200 hover:border-primary hover:shadow-xl hover:shadow-primary/30 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-70"
              >
                <div
                  aria-hidden
                  className="pointer-events-none absolute -top-20 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-primary/25 blur-3xl"
                />

                <div className="relative flex flex-col items-center gap-5">
                  <div className="flex h-40 items-center justify-center transition-transform duration-200 group-hover:scale-105">
                    <HoleCards shuffling={loading} />
                  </div>

                  <p className="text-2xl font-bold tracking-tight">¿Sale?</p>

                  <span className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground shadow-md shadow-primary/30">
                    {loading ? (
                      <>
                        <ChipSpinner className="h-4 w-4" />
                        Creando...
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4" />
                        Nueva partida
                      </>
                    )}
                  </span>
                </div>
              </button>
            )
          ) : (
            activeMatches.map((match) => (
              <ActiveMatchCard
                key={match.id}
                match={match}
                loading={loading}
                onContinue={onContinueActive}
                onDelete={onDeleteActive}
              />
            ))
          ))}
          {!guest && activeMatches.length > 0 && !isTournamentClosed && (
            <Button
              onClick={onCreateActive}
              disabled={loading}
              className="w-full mt-2"
              variant="outline"
            >
              {loading ? (
                <ChipSpinner className="w-4 h-4 mr-2" />
              ) : (
                <Plus className="w-4 h-4 mr-2" />
              )}
              Nueva partida
            </Button>
          )}
          {/* Sueltas en curso: no son del torneo, se ven siempre. */}
          {casualActiveMatches.map((match) => (
            <ActiveMatchCard
              key={match.id}
              match={match}
              loading={loading}
              onContinue={onContinueActive}
              onDelete={onDeleteActive}
            />
          ))}
          {/* Suelta: para seguir jugando después de la fecha del torneo.
              Se anota igual pero no suma, así que va aunque el torneo esté cerrado. */}
          <Button
            onClick={onCreateCasual}
            disabled={loading}
            className="w-full h-auto py-3 mt-2 flex-col gap-0.5 border-dashed"
            variant="outline"
          >
            <span className="flex items-center font-semibold">
              {loading ? (
                <ChipSpinner className="w-4 h-4 mr-2" />
              ) : (
                <Zap className="w-4 h-4 mr-2" />
              )}
              Partida suelta
            </span>
            <span className="text-xs font-normal text-muted-foreground">
              {guest ? "Se anota igual, pero no es de ningún torneo" : "Se anota igual, pero no suma al torneo"}
            </span>
          </Button>
        </div>
      </TabsContent>

      {!guest && (
        <TabsContent value="historial" className="pt-4 pb-8 mt-0">
          <div className="space-y-1">
            <h2 className="text-xl font-normal mb-4">Historial de Partidas</h2>
            <div className="space-y-2">
              {matches.length === 0 ? (
                <p className="text-sm text-muted-foreground">Todavía no hay partidas en este torneo.</p>
              ) : (
                matches.map(renderMatch)
              )}
            </div>
          </div>
        </TabsContent>
      )}

      <TabsContent value="online" className="pt-4 pb-8 mt-0">
        <OnlineLobby onOpen={onOpenOnline} />
      </TabsContent>

      <TabsContent value="sueltas" className="pt-4 pb-8 mt-0">
        <div className="space-y-1">
          <h2 className="text-xl font-normal mb-1">Partidas sueltas</h2>
          <p className="text-sm text-muted-foreground mb-4">No son de ningún torneo: no suman puntos.</p>
          <div className="space-y-2">
            {casualMatches.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no hay sueltas registradas.</p>
            ) : (
              casualMatches.map(renderMatch)
            )}
          </div>
        </div>
      </TabsContent>
    </Tabs>
  )
}

