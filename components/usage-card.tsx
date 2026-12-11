"use client";

import { useEffect, useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChipSpinner } from "@/components/poker-chip";
import { UserDetailDialog } from "@/components/user-detail";
import * as db from "@/lib/database";
import { getTodayLocalDate } from "@/lib/formatters";
import { fillDays, lastSeenLabel } from "@/lib/usage";
import type { UsageReport } from "@/lib/types";

const WINDOW_DAYS = 30;

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-lg border px-3 py-2 text-center">
      <div className="text-2xl font-bold tabular-nums">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

/**
 * Cuánto se usa La Cajita (solo admin): quién entró a Poker o Truco en los
 * últimos 30 días. Los datos salen de app_visits (ver hooks/use-record-visit.ts),
 * que se empezó a grabar el 11/12/2026: antes de eso no hay nada.
 */
export function UsageCard() {
  const [report, setReport] = useState<UsageReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    db.getUsage(getTodayLocalDate(), WINDOW_DAYS).then(setReport, (err) =>
      setError(err instanceof Error ? err.message : "No se pudo cargar el uso"),
    );
  }, []);

  const days = useMemo(() => (report ? fillDays(report.days, report.from, report.to) : []), [report]);
  const max = Math.max(1, ...days.map((d) => d.people));
  const today = days.at(-1)?.people ?? 0;

  return (
    <Card>
      <UserDetailDialog player={selected} onClose={() => setSelected(null)} />
      <CardHeader>
        <CardTitle className="text-xl">Uso</CardTitle>
        <p className="text-xs text-muted-foreground">
          Quién entró a Poker o Truco en los últimos {WINDOW_DAYS} días. Cuenta una entrada al abrir la app y otra al
          volver después de media hora. Se registra desde el 11/12/2026. Tocá a alguien para ver su ficha.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <p className="text-sm text-rose-500">{error}</p>}
        {!report && !error && <ChipSpinner className="w-5 h-5" />}
        {report && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <Stat label="hoy" value={today} />
              <Stat label="7 días" value={report.last7} />
              <Stat label={`${WINDOW_DAYS} días`} value={report.total} />
            </div>

            <div>
              <div className="mb-1 text-xs text-muted-foreground">Personas por día</div>
              <div className="flex h-20 items-end gap-[2px]" role="img" aria-label="Personas que entraron cada día">
                {days.map((d) => (
                  <div
                    key={d.date}
                    className="flex-1 rounded-t-sm bg-primary"
                    style={{ height: d.people ? `${(d.people / max) * 100}%` : "1px", opacity: d.people ? 1 : 0.25 }}
                    title={`${d.date.slice(8, 10)}/${d.date.slice(5, 7)}: ${d.people} (Poker ${d.poker}, Truco ${d.truco})`}
                  />
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-muted-foreground tabular-nums">
                <span>
                  {report.from.slice(8, 10)}/{report.from.slice(5, 7)}
                </span>
                <span>hoy</span>
              </div>
            </div>

            {report.people.length === 0 ? (
              <p className="text-sm text-muted-foreground">Todavía no entró nadie desde que se empezó a registrar.</p>
            ) : (
              <div className="-mx-2 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-muted-foreground">
                      <th className="px-2 py-1 text-left font-normal">Quién</th>
                      <th className="px-2 py-1 text-left font-normal">Última</th>
                      <th className="px-2 py-1 text-right font-normal" title="Días que entró">Días</th>
                      <th className="px-2 py-1 text-right font-normal" title="Días en Poker / en Truco">P / T</th>
                      <th className="px-2 py-1 text-right font-normal" title="Ejercicios en Entrenar y Practicar, últimos 30 días">Ejerc.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.people.map((p) => (
                      <tr
                        key={p.id}
                        className="cursor-pointer border-t hover:bg-muted/50"
                        onClick={() => setSelected({ id: p.id, name: p.name })}
                      >
                        <td className="max-w-[7rem] truncate px-2 py-1.5 font-medium">
                          <button type="button" className="underline decoration-dotted underline-offset-4">
                            {p.name}
                          </button>
                        </td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-muted-foreground">
                          {lastSeenLabel(p.last_date, report.to)}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{p.days}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-right tabular-nums">
                          {p.poker_days} / {p.truco_days}
                        </td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{p.exercises}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
