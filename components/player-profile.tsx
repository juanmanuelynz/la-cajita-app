import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { botIdea, MIN_MATCHES, stabilityText, styleText, type PlayerProfile, type ProfileReport } from "@/lib/profiles"

const num = (n: number) => n.toFixed(1).replace(".", ",")
const signed = (n: number) => `${n > 0 ? "+" : ""}${num(n)}`
/** 1,32 → "32% más". */
const versus = (risk: number) => {
  const pct = Math.round((risk - 1) * 100)
  return pct === 0 ? "igual" : `${Math.abs(pct)}% ${pct > 0 ? "más" : "menos"}`
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium tabular-nums">{value}</dd>
    </div>
  )
}

/** El perfil de uno, con todos los torneos. En la tarjeta del jugador (Estadísticas → Jugadores). */
export function ProfileBlock({ profile: p }: { profile: PlayerProfile }) {
  return (
    <div className="mb-3 space-y-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
      <div className="text-xs text-muted-foreground">Perfil · {p.matches} partidas de todos los torneos</div>
      {p.style ? (
        <>
          <div>
            <div className="text-lg font-bold leading-tight">{p.style.name}</div>
            <p className="text-xs text-muted-foreground first-letter:uppercase">{styleText(p.style)}.</p>
          </div>
          <dl className="space-y-1 text-xs">
            <Line label="Cajitas contra la mesa" value={versus(p.risk)} />
            <Line label="Terminó ganando" value={`${p.wins} de ${p.matches}`} />
            <Line label="Promedio por partida" value={`${signed(p.average)} cajitas`} />
            <Line label="Varía de una noche a otra" value={`± ${num(p.swing)} cajitas`} />
            {p.rebuys > 0 && <Line label="Remontó con 2 cajitas o más" value={`${p.comebacks} de ${p.rebuys}`} />}
            <Line label="Primero / último" value={`${p.firsts} / ${p.lasts}`} />
            {p.momentum !== null && <Line label="Últimas 5 contra las de antes" value={`${signed(p.momentum)} cajitas`} />}
          </dl>
          <p className="border-t pt-2 text-xs">
            <b>Como bot (suposición):</b> {botIdea(p.style)}.
          </p>
        </>
      ) : (
        <p className="text-xs">Falta jugar más: el estilo sale con {MIN_MATCHES} partidas.</p>
      )}
    </div>
  )
}

/** Todos juntos, para comparar y ver si alcanza para armar bots (Estadísticas → Análisis). */
export function ProfilesCard({ report }: { report: ProfileReport }) {
  const ready = report.profiles.filter((p) => p.style)
  const missing = report.profiles.length - ready.length
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-2xl">🎭 Perfiles</CardTitle>
        <p className="text-sm text-muted-foreground">Todos los torneos, sin sueltas. Por ahora los ves solo vos.</p>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {ready.length === 0 ? (
          <p className="text-muted-foreground">Nadie llegó a {MIN_MATCHES} partidas todavía.</p>
        ) : (
          <ul className="divide-y">
            {ready.map((p) => (
              <li key={p.id} className="py-2">
                <div className="flex justify-between gap-3">
                  <b>{p.name}</b>
                  <span className="text-right">{p.style!.name}</span>
                </div>
                <div className="text-xs text-muted-foreground">
                  {p.matches} partidas · cajitas: {versus(p.risk)} · varía ± {num(p.swing)} · promedio {signed(p.average)}
                </div>
              </li>
            ))}
          </ul>
        )}
        {missing > 0 && (
          <p className="text-xs text-muted-foreground">
            {missing} sin estilo por tener menos de {MIN_MATCHES} partidas.
          </p>
        )}
        <div className="space-y-1 rounded-lg bg-muted p-3 text-xs">
          <p className="font-semibold">¿Alcanza para armar bots?</p>
          <p>Comparo la mitad de las partidas de cada uno con la otra mitad. Si el rasgo es suyo, tiene que repetirse.</p>
          <p>
            <b>Cuántas cajitas pone:</b> {stabilityText(report.stability.risk)}
            {report.stability.risk !== null && ` (${report.stability.risk.toFixed(2).replace(".", ",")} de 1)`}.
          </p>
          <p>
            <b>Cuánto varía:</b> {stabilityText(report.stability.swing)}
            {report.stability.swing !== null && ` (${report.stability.swing.toFixed(2).replace(".", ",")} de 1)`}.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
