"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChipSpinner } from "@/components/poker-chip";
import * as db from "@/lib/database";
import { formatDate, getTodayLocalDate } from "@/lib/formatters";
import { DRILL_NAMES, levelFor } from "@/lib/poker/training";
import { GAMES, type GameId } from "@/lib/poker/variants";
import { trucoLevelFor } from "@/lib/truco/training";
import { joinEs, lastSeenLabel, percent, summarizeVisits } from "@/lib/usage";
import type { TallyWindows, TrainingTally, UserDetail } from "@/lib/types";

/** Desde cuándo se cuenta lo que hace cada uno adentro (pestañas, mesa, etc.). */
const EVENTS_SINCE = "11/12/2026";

const TAB_NAMES: Record<string, string> = {
  "poker:ranking": "Ranking",
  "poker:estadisticas": "Estadísticas",
  "poker:partidas": "Partidas",
  "poker:entrenar": "Entrenar",
  "poker:reglas": "Configuración",
  "truco:jugar": "Truco · Jugar",
  "truco:practicar": "Truco · Practicar",
  "truco:anotar": "Truco · Anotar",
  "truco:aprender": "Truco · Aprender",
  "truco:config": "Truco · Ajustes",
};

const ACCESS_NAMES = { player: "Jugador de torneo", guest: "Invitado" } as const;
const PLATFORM_NAMES = { ios: "iPhone", android: "Android", desktop: "Compu" } as const;

function variantLabel(key: string): string {
  const [game, deck] = key.split(":");
  const name = GAMES[game as GameId]?.name ?? game;
  return `${name} ${deck === "short" ? "short" : "long"}`;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
      {children}
    </section>
  );
}

function Line({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium tabular-nums">{value}</span>
    </div>
  );
}

function tallyText(t: TrainingTally): string {
  const p = percent(t.right, t.total);
  return p === null ? "—" : `${t.total} · ${p}%`;
}

/** Ejercicios y % de aciertos hoy, en 30 días y en total. */
function Windows({ w }: { w: TallyWindows }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      {(
        [
          ["Hoy", w.today],
          ["30 días", w.last30],
          ["Siempre", w.all],
        ] as const
      ).map(([label, t]) => (
        <div key={label} className="rounded-lg bg-muted px-2 py-1.5">
          <div className="text-[10px] text-muted-foreground">{label}</div>
          <div className="text-sm font-bold tabular-nums">{tallyText(t)}</div>
        </div>
      ))}
    </div>
  );
}

/** Ficha de una persona: se abre tocándola en la tabla de Uso. */
export function UserDetailDialog({
  player,
  onClose,
}: {
  player: { id: string; name: string } | null;
  onClose: () => void;
}) {
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const today = getTodayLocalDate();

  useEffect(() => {
    setDetail(null);
    setError(null);
    if (!player) return;
    let cancelled = false;
    db.getUserDetail(player.id, today).then(
      (d) => !cancelled && setDetail(d),
      (err) => !cancelled && setError(err instanceof Error ? err.message : "No se pudo cargar la ficha"),
    );
    return () => {
      cancelled = true;
    };
  }, [player, today]);

  const visits = useMemo(() => (detail ? summarizeVisits(detail.visits, today) : null), [detail, today]);

  /** Suma de un tipo de evento (opcionalmente de un detalle o una app). */
  const sum = (kind: string, field: "last30" | "total", filter?: (e: UserDetail["events"][number]) => boolean) =>
    (detail?.events ?? []).filter((e) => e.kind === kind && (!filter || filter(e))).reduce((a, e) => a + e[field], 0);
  const distinct = (kind: string, app: string) =>
    new Set((detail?.events ?? []).filter((e) => e.kind === kind && e.app === app).map((e) => e.detail)).size;

  const tabs = (detail?.events ?? [])
    .filter((e) => e.kind === "tab" && e.last30 > 0)
    .map((e) => ({ name: TAB_NAMES[`${e.app}:${e.detail}`] ?? e.detail, n: e.last30 }))
    .sort((a, b) => b.n - a.n);
  const maxTab = Math.max(1, ...tabs.map((t) => t.n));

  return (
    <Dialog open={!!player} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{player?.name}</DialogTitle>
          <DialogDescription>
            {detail
              ? `${detail.player.access ? ACCESS_NAMES[detail.player.access] : "Sin PIN propio"} · en La Cajita desde ${formatDate(detail.player.created_at.slice(0, 10))}`
              : " "}
          </DialogDescription>
        </DialogHeader>

        {error && <p className="text-sm text-rose-500">{error}</p>}
        {!detail && !error && <ChipSpinner className="w-5 h-5" />}

        {detail && visits && (
          <div className="space-y-5">
            <Section title="Uso">
              <Line
                label="Última entrada"
                value={detail.visits[0] ? lastSeenLabel(detail.visits[0].visit_date, today) : "—"}
              />
              <Line label="Días que entró (30 días)" value={visits.days30} />
              <Line label="Entradas (30 días)" value={visits.visits30} />
              {visits.topDayPart && <Line label="Suele entrar" value={visits.topDayPart} />}
              {visits.topWeekdays.length > 0 && (
                <Line label="Días que más entra" value={joinEs(visits.topWeekdays)} />
              )}
              <Line
                label="Celular"
                value={
                  detail.device
                    ? `${PLATFORM_NAMES[detail.device.platform]} · ${detail.device.installed ? "app instalada" : "en el navegador"}`
                    : "—"
                }
              />
              {visits.firstDate && <Line label="Primera entrada registrada" value={formatDate(visits.firstDate)} />}
            </Section>

            <Section title="Qué mira (30 días)">
              {tabs.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nada todavía (se cuenta desde el {EVENTS_SINCE}).</p>
              ) : (
                <div className="space-y-1">
                  {tabs.map((t) => (
                    <div key={t.name} className="flex items-center gap-2 text-sm">
                      <span className="w-32 shrink-0 truncate">{t.name}</span>
                      <div className="h-2 flex-1 rounded-full bg-muted">
                        <div className="h-2 rounded-full bg-primary" style={{ width: `${(t.n / maxTab) * 100}%` }} />
                      </div>
                      <span className="w-7 text-right tabular-nums text-muted-foreground">{t.n}</span>
                    </div>
                  ))}
                </div>
              )}
            </Section>

            <Section title="Poker">
              <Line label="Partidas de torneo" value={detail.poker.tournament} />
              <Line label="En el torneo actual" value={detail.poker.currentTournament} />
              <Line label="Sueltas" value={detail.poker.casual} />
              <Line label="Partidas (30 días)" value={detail.poker.last30} />
              <Line label="Última partida" value={detail.poker.lastDate ? formatDate(detail.poker.lastDate) : "—"} />
            </Section>

            <Section title="Entrenar">
              <Windows w={detail.training} />
              <Line
                label="Nivel"
                value={`${levelFor(detail.training.all.right).level} · ${levelFor(detail.training.all.right).title}`}
              />
              <Line
                label="Desafíos del día"
                value={
                  detail.training.daily.count
                    ? `${detail.training.daily.count} · promedio ${Math.round(detail.training.daily.avg * 100)}%`
                    : "—"
                }
              />
              {detail.training.topDrills.length > 0 && (
                <Line
                  label="Lo que más hace"
                  value={joinEs(
                    detail.training.topDrills.map((d) => DRILL_NAMES[d.drill as keyof typeof DRILL_NAMES] ?? d.drill),
                  )}
                />
              )}
              {detail.training.topVariants.length > 0 && (
                <Line label="Juego" value={joinEs(detail.training.topVariants.map((v) => variantLabel(v.variant)))} />
              )}
              <Line label="Lecciones abiertas" value={distinct("lesson", "poker")} />
              <Line
                label="Mesas contra bots: manos"
                value={`${sum("bot_hand", "last30")} en 30 días · ${sum("bot_hand", "total")} en total`}
              />
            </Section>

            <Section title="Truco">
              <Windows w={detail.truco} />
              <Line
                label="Nivel"
                value={`${trucoLevelFor(detail.truco.all.right).level} · ${trucoLevelFor(detail.truco.all.right).title}`}
              />
              <Line
                label="Contra la máquina"
                value={`${sum("truco_game", "total", (e) => e.detail === "gano")} ganadas · ${sum("truco_game", "total", (e) => e.detail === "perdio")} perdidas`}
              />
              <Line
                label="Anotador"
                value={`${sum("anotador", "total", (e) => e.detail === "uso")} usos · ${sum("anotador", "total", (e) => e.detail === "partida")} partidas`}
              />
              <Line label="Lecciones abiertas" value={distinct("lesson", "truco")} />
            </Section>

            <p className="text-xs text-muted-foreground">
              Ejercicios: cantidad y % de aciertos. Pestañas, lecciones, mesas contra bots, partidas contra la máquina,
              anotador y celular se cuentan desde el {EVENTS_SINCE}.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
