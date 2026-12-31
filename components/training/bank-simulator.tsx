"use client"

// "La sequía" (Entrenar → Torneo): cuánto baja una banca solo por suerte,
// jugando siempre torneos del mismo precio. Las cuentas están en
// lib/poker/bankroll.ts. No guarda nada.

import { useEffect, useMemo, useState, type PointerEvent } from "react"
import { RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { formatAmount } from "@/lib/formatters"
import {
  bankPath,
  bustShare,
  FIELD_SIZES,
  PAYOUTS,
  playTournaments,
  quantile,
  RULE_ENTRIES,
  SKILLS,
  studyBank,
  type BankPath,
  type BankStudy,
  type FieldSize,
  type Skill,
} from "@/lib/poker/bankroll"
import { seededRng } from "@/lib/poker/cards"
import { cn } from "@/lib/utils"
import { Choice, Field } from "./bot-table"

const RUNS = 2000
const COUNTS = [100, 200, 500, 1000]
const COMPARE = [20, 50, 100, 150, 300]

const plural = (n: number, one: string, many: string) => `${formatAmount(n)} ${n === 1 ? one : many}`
const entries = (n: number) => plural(Math.round(n), "entrada", "entradas")

/** "23 de cada 100", sin prometer un 0 ni un 100 exactos. */
function outOf100(share: number): string {
  if (share === 0) return "casi nunca"
  if (share < 0.01) return "menos de 1 de cada 100"
  if (share > 0.99) return "casi siempre"
  return `${Math.round(share * 100)} de cada 100`
}

export function BankSimulator() {
  const [bankText, setBankText] = useState("1000")
  const [entryText, setEntryText] = useState("20")
  const [players, setPlayers] = useState<FieldSize>(45)
  const [skill, setSkill] = useState<Skill>("mejor")
  const [count, setCount] = useState(200)
  /** Cambia con "Otra vez": otra tanda al azar. */
  const [turn, setTurn] = useState(0)
  const [nets, setNets] = useState<Float64Array | null>(null)
  const [study, setStudy] = useState<BankStudy | null>(null)

  const bank = Number(bankText)
  const entry = Number(entryText)
  const start = bank > 0 && entry > 0 ? bank / entry : 0
  const valid = start >= 1
  const { roi } = SKILLS[skill]

  // Al azar: solo en el navegador (no en el servidor).
  useEffect(() => setNets(playTournaments(players, roi, count, Math.random)), [players, roi, count, turn])
  // Las 2.000 tandas van con semilla: el mismo caso da siempre el mismo número.
  useEffect(() => setStudy(studyBank(players, roi, count, RUNS, seededRng(1))), [players, roi, count])

  const path = useMemo(() => (nets && valid ? bankPath(start, nets) : null), [nets, valid, start])
  const paid = PAYOUTS[players].length

  return (
    <div className="space-y-4">
      <div className="px-0.5">
        <h2 className="text-xl font-bold">La sequía</h2>
        <p className="text-sm text-muted-foreground">Jugá cientos de torneos seguidos y mirá cuánto baja la banca solo por mala suerte.</p>
      </div>

      <Card>
        <CardContent className="space-y-4 pt-4">
          <div className="grid grid-cols-2 gap-3">
            <Money id="banca" label="Tu banca" value={bankText} onChange={setBankText} />
            <Money id="entrada" label="Cada entrada" value={entryText} onChange={setEntryText} />
          </div>
          <p className="text-sm" role="status">
            {valid ? (
              <>
                Tenés <b>{plural(Math.floor(start), "entrada", "entradas")}</b>.{" "}
                <span className="text-muted-foreground">
                  Con la regla de las {RULE_ENTRIES}, esta banca da para torneos de hasta ${ruleMax(bank)}.
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">Poné una banca que alcance por lo menos para una entrada.</span>
            )}
          </p>
          <Field title="Cuántos juegan cada torneo">
            <Choice value={players} options={FIELD_SIZES.map((n) => ({ id: n, label: String(n) }))} onChange={setPlayers} />
            <p className="px-0.5 text-xs text-muted-foreground">
              Cobran {paid} de {players}. El primero se lleva {formatAmount(PAYOUTS[players][0])}% del pozo.
            </p>
          </Field>
          <Field title="Cómo jugás contra ellos">
            <Choice
              value={skill}
              options={(Object.keys(SKILLS) as Skill[]).map((id) => ({ id, label: SKILLS[id].label }))}
              onChange={setSkill}
            />
            <p className="px-0.5 text-xs text-muted-foreground">
              A la larga, de cada $100 en entradas te vuelven ${Math.round(100 * (1 + roi))}.
              {skill === "parejo" && " Lo que falta es la comisión."}
            </p>
          </Field>
          <Field title="Cuántos torneos">
            <Choice value={count} options={COUNTS.map((n) => ({ id: n, label: formatAmount(n) }))} onChange={setCount} />
          </Field>
        </CardContent>
      </Card>

      {path && (
        <Card>
          <CardContent className="space-y-3 pt-4">
            <div className="flex items-start justify-between gap-3">
              <div role="status">
                <div className="text-xs text-muted-foreground">Una vez al azar</div>
                <div className="text-lg font-bold leading-tight">
                  {path.bustAt !== null
                    ? `Te fundiste en ${plural(path.bustAt, "torneo", "torneos")}`
                    : `Terminaste con $${formatAmount(path.bank[path.bank.length - 1] * entry)}`}
                </div>
              </div>
              <Button size="sm" className="shrink-0 gap-1.5 rounded-full" onClick={() => setTurn((n) => n + 1)}>
                <RotateCcw className="h-4 w-4" />
                Otra vez
              </Button>
            </div>
            <BankChart path={path} entry={entry} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Peor bajada" value={entries(path.drop)} hint={`$${formatAmount(path.drop * entry)}`} />
              <Stat label="Sin cobrar" value={plural(path.dry, "torneo", "torneos")} hint="seguidos, la vez más larga" />
              <div className="col-span-2">
                <Stat label="La sequía" value={plural(path.flat, "torneo", "torneos")} hint="seguidos sin superar tu mejor momento" />
              </div>
            </dl>
          </CardContent>
        </Card>
      )}

      {study && (
        <Card>
          <CardContent className="space-y-4 pt-4">
            {valid && (
              <div>
                <div className="text-xs text-muted-foreground">
                  Si lo repetís {formatAmount(RUNS)} veces, con tu banca te fundís
                </div>
                <div className="text-2xl font-black leading-tight">{outOf100(bustShare(study, start))}</div>
              </div>
            )}
            <div>
              <h3 className="text-sm font-semibold">¿Y con otra banca?</h3>
              <table className="mt-1 w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="py-1 font-normal">Arrancás con</th>
                    <th className="py-1 text-right font-normal">Te fundís</th>
                  </tr>
                </thead>
                <tbody>
                  {COMPARE.map((n) => (
                    <tr key={n} className="border-t">
                      <td className="py-1.5">
                        {entries(n)}
                        {entry > 0 && <span className="text-muted-foreground"> · ${formatAmount(n * entry)}</span>}
                      </td>
                      <td className="py-1.5 text-right font-semibold">{outOf100(bustShare(study, n))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-sm">
              Lo normal en {formatAmount(count)} torneos es pasar por una bajada de <b>{entries(quantile(study.drop, 0.5))}</b> y por{" "}
              <b>{quantile(study.dry, 0.5)} torneos seguidos</b> sin cobrar. La sequía, sin superar tu mejor momento, dura{" "}
              <b>{plural(quantile(study.flat, 0.5), "torneo", "torneos")}</b>. A 1 de cada 10 le toca una bajada de{" "}
              <b>{entries(quantile(study.drop, 0.9))}</b> o más.
            </p>
            <p className="rounded-lg border-l-4 border-primary bg-primary/10 px-3 py-2 text-sm">
              {skill === "parejo"
                ? "Jugando igual que el resto, la comisión te va comiendo: una banca más grande solo estira el final."
                : "Acá nunca bajás de precio, aunque te vaya mal. Pasar a torneos más baratos cuando la banca baja ayuda a no fundirse."}
            </p>
          </CardContent>
        </Card>
      )}

      <p className="px-0.5 text-xs text-muted-foreground">
        Es una simulación. Los premios son las tablas de PokerStars que publica PokerStrategy, con 10% de comisión ($10 + $1); «Mucho mejor» gana 20%, como en el video de Fabiano Ferreira. Los tres niveles
        de juego son nuestros: jugar mejor sube por igual la chance de cada puesto que cobra. Lo comparamos con una simulación
        publicada por PokerStrategy y da parecido.
      </p>
    </div>
  )
}

/** El 1% de la banca; con centavos si es poco. */
const ruleMax = (bank: number) => {
  const max = bank / RULE_ENTRIES
  return max >= 10 ? formatAmount(Math.floor(max)) : (Math.floor(max * 100) / 100).toLocaleString("es-AR")
}

function Money({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label htmlFor={id} className="block space-y-1 text-sm">
      <span>{label}</span>
      <span className="relative block">
        <span aria-hidden className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">
          $
        </span>
        <Input
          id={id}
          inputMode="numeric"
          autoComplete="off"
          className="pl-7"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 9))}
        />
      </span>
    </label>
  )
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-xl bg-muted px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-bold leading-tight">{value}</dd>
      <dd className="text-xs text-muted-foreground">{hint}</dd>
    </div>
  )
}

const W = 300
const H = 130

/** La banca torneo a torneo. Tocando o arrastrando se ve cuánto había en cada uno. */
function BankChart({ path, entry }: { path: BankPath; entry: number }) {
  const [at, setAt] = useState<number | null>(null)
  useEffect(() => setAt(null), [path])
  const { bank, bustAt } = path
  /** Los torneos que llegaste a jugar ocupan todo el ancho. */
  const count = bank.length - 1
  const top = Math.max(...bank) * 1.05
  const x = (i: number) => (i / count) * W
  const y = (b: number) => H - (Math.max(0, b) / top) * H
  const line = bank.map((b, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(b).toFixed(1)}`).join("")
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const i = Math.round(((e.clientX - box.left) / box.width) * count)
    setAt(Math.min(bank.length - 1, Math.max(0, i)))
  }
  const dot = at !== null && at < bank.length ? at : bank.length - 1
  return (
    <div>
      <div className="mb-1 flex h-4 justify-between text-xs text-muted-foreground">
        <span>{at === null ? "Tu banca, torneo a torneo" : at === 0 ? "Al empezar" : `Torneo ${dot}`}</span>
        {at !== null && <b className="text-foreground">${formatAmount(Math.max(0, bank[dot]) * entry)}</b>}
      </div>
      <div
        role="img"
        aria-label={`Arrancaste con $${formatAmount(bank[0] * entry)} y ${bustAt !== null ? `te fundiste en ${plural(bustAt, "torneo", "torneos")}` : `terminaste con $${formatAmount(bank[bank.length - 1] * entry)}`}.`}
        className="relative touch-pan-y"
        onPointerMove={move}
        onPointerDown={move}
        onPointerLeave={() => setAt(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block h-36 w-full overflow-visible">
          <line x1={0} x2={W} y1={H} y2={H} className="stroke-border" vectorEffect="non-scaling-stroke" />
          <line x1={0} x2={W} y1={y(bank[0])} y2={y(bank[0])} strokeDasharray="4 4" className="stroke-muted-foreground/60" vectorEffect="non-scaling-stroke" />
          {at !== null && <line x1={x(dot)} x2={x(dot)} y1={0} y2={H} className="stroke-muted-foreground/60" vectorEffect="non-scaling-stroke" />}
          <path d={line} fill="none" strokeWidth={2} strokeLinejoin="round" className="stroke-primary" vectorEffect="non-scaling-stroke" />
        </svg>
        <span
          aria-hidden
          className={cn(
            "absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card",
            bustAt !== null && dot === bank.length - 1 ? "bg-destructive" : "bg-primary",
          )}
          style={{ left: `${(x(dot) / W) * 100}%`, top: `${(y(bank[dot]) / H) * 100}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between gap-2 text-[11px] text-muted-foreground">
        <span>- - - Con lo que arrancaste: ${formatAmount(bank[0] * entry)}</span>
        <span>{plural(count, "torneo", "torneos")}</span>
      </div>
    </div>
  )
}
