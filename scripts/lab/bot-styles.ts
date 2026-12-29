// Laboratorio de las personalidades de los bots (lib/poker/bot-styles.ts).
// Sienta un jugador conocido contra 4 bots, todos del mismo estilo, y mide:
//   - cuánto gana o pierde (luces cada 100 manos, ± error estándar) contra cada
//     estilo y contra bots sin estilo del mismo nivel: cada estilo tiene que
//     sacarle más a la falla que castiga;
//   - cómo juega el estilo: parte de sus apuestas que son de bluff o con
//     chances, y cuántas veces se va cuando le apuestan;
//   - con un Difícil en el asiento 0, si "Qué jugador sos" lo sigue viendo bien.
//
// Correr: npx tsx scripts/lab/bot-styles.ts [manos] [nivel] [simulaciones] [juego] [mazo]
// Reparte el trabajo entre los núcleos, con semilla fija.

import { spawn } from "node:child_process"
import { cpus } from "node:os"
import { seededRng, type Rng } from "../../lib/poker/cards"
import { botAct, botSeatId, botStyleOf, botWantsCajita, type BotLevel } from "../../lib/poker/bot"
import { BOT_STYLES, STYLE_INFO, type BotStyle } from "../../lib/poker/bot-styles"
import { act, createTable, DEFAULT_CONFIG, legalActions, netResult, requestCajita, startHand, type Action, type TableState } from "../../lib/poker/table"
import { GAMES, type Variant } from "../../lib/poker/variants"
import { addHand, handStats, playStyle, type HandGroup } from "../../lib/poker/player-type"

const HEROES = ["pagador", "miedoso", "maniaco", "dificil"] as const
type Hero = (typeof HEROES)[number]
interface Job { hero: Hero; style: BotStyle | null; level: Exclude<BotLevel, "nano">; hands: number; trials: number; seed: number; variant: Variant }
interface Result { nets: number[]; bets: number; bluffs: number; faced: number; folds: number; groups: HandGroup[] }

function refAction(t: TableState, kind: Hero, rng: Rng): Action {
  const l = legalActions(t)!
  if (kind === "pagador") return l.canCheck ? { type: "check" } : { type: "call" }
  if (kind === "miedoso") return l.canCheck ? { type: "check" } : rng() < 0.7 ? { type: "fold" } : { type: "call" }
  const h = t.hand!
  const pot = h.players.reduce((s, p) => s + p.committed, 0)
  const to = Math.max(l.minTo, Math.min(l.maxTo, Math.round((h.currentBet + pot) / 100) * 100))
  if (l.canRaise && rng() < (l.canCheck ? 0.5 : 0.2)) return { type: "raise", to }
  if (l.canCheck) return { type: "check" }
  return rng() < 0.15 ? { type: "fold" } : { type: "call" }
}

function run(j: Job): Result {
  const rng = seededRng(j.seed)
  const players = Array.from({ length: 5 }, (_, i) => ({ id: i ? botSeatId(j.level, i, j.style) : j.hero === "dificil" ? botSeatId("dificil", 0) : "heroe", name: String(i) }))
  let t = createTable({ ...DEFAULT_CONFIG, variants: [j.variant] }, players)
  const out: Result = { nets: [], bets: 0, bluffs: 0, faced: 0, folds: 0, groups: [] }
  let before = 0
  for (let n = 0; n < j.hands; n++) {
    t.seats.forEach((_, i) => {
      if (botWantsCajita(t, i)) t = requestCajita(t, i)
    })
    t = startHand(t, rng)
    while (t.hand!.toAct !== null) {
      const seat = t.hand!.toAct
      if (seat === 0 && j.hero !== "dificil") {
        t = act(t, refAction(t, j.hero, rng))
        continue
      }
      const facing = !legalActions(t)!.canCheck
      const r = botAct(t, rng, { trials: j.trials })
      t = r.table
      if (seat === 0) continue
      const { action, reason } = r.decision
      if (facing) {
        out.faced++
        if (action.type === "fold") out.folds++
      }
      if (action.type === "raise") {
        out.bets++
        if (/bluff|con chances/.test(reason)) out.bluffs++
      }
    }
    const net = netResult(t, 0)
    out.nets.push((net - before) / t.config.luz)
    before = net
    if (j.hero === "dificil")
      out.groups = addHand(out.groups, { kind: "luz", ...j.variant, players: 5 },
        handStats(t.hand!, 0, "luz", 200, rng, j.trials * 2, (s) => { const st = botStyleOf(t.seats[s].id); return st ? STYLE_INFO[st].bluffMix : undefined }))
  }
  return out
}

async function main() {
  if (process.argv[2] === "hijo") {
    let text = ""
    for await (const d of process.stdin) text += d
    process.stdout.write(JSON.stringify((JSON.parse(text) as [number, Job][]).map(([i, j]) => [i, run(j)])))
    return
  }
  const t0 = Date.now()
  const hands = Number(process.argv[2] ?? 2400)
  const level = (process.argv[3] ?? "media") as Job["level"]
  const trials = Number(process.argv[4] ?? 60)
  const variant = { game: process.argv[5] ?? "holdem", deck: process.argv[6] ?? "long" } as Variant
  const styles: (BotStyle | null)[] = [null, ...BOT_STYLES]
  // Cada caso se parte en 4 mesas con semillas distintas, una por proceso.
  const parts = 4
  const jobs: Job[] = []
  HEROES.forEach((hero, a) => styles.forEach((style, b) => {
    for (let k = 0; k < parts; k++) jobs.push({ hero, style, level, hands: Math.ceil((hero === "dificil" ? hands / 2 : hands) / parts), trials, variant, seed: 5000 + a * 100 + b * 10 + k })
  }))
  const n = Math.max(1, cpus().length)
  const got = (await Promise.all(Array.from({ length: n }, (_, w) => new Promise<[number, Result][]>((resolve, reject) => {
    const child = spawn(process.execPath, [...process.execArgv, process.argv[1], "hijo"], { stdio: ["pipe", "pipe", "inherit"] })
    let text = ""
    child.stdout.on("data", (d) => (text += d))
    child.on("close", (code) => (code === 0 ? resolve(JSON.parse(text)) : reject(new Error(`hijo ${code}`))))
    child.stdin.end(JSON.stringify(jobs.map((job, i) => [i, job]).filter((_, i) => i % n === w)))
  })))).flat()
  const of = (hero: Hero, style: BotStyle | null) => got.filter(([i]) => jobs[i].hero === hero && jobs[i].style === style).map(([, r]) => r)
  const pct = (x: number) => `${Math.round(x * 100)}%`
  console.log(`Nivel ${level}, ${GAMES[variant.game].name} ${variant.deck} con luz, 5 jugadores, ${hands} manos por caso. Luces cada 100 manos del jugador:`)
  for (const hero of HEROES) {
    const cells = styles.map((style) => {
      const nets = of(hero, style).flatMap((r) => r.nets)
      const m = nets.reduce((s, x) => s + x, 0) / nets.length
      const sd = Math.sqrt(nets.reduce((s, x) => s + (x - m) ** 2, 0) / (nets.length - 1))
      return `${style ?? "sin estilo"}: ${(m * 100).toFixed(0)} ±${((sd / Math.sqrt(nets.length)) * 100).toFixed(0)}`
    })
    console.log(`${hero.padEnd(8)} ${cells.join("  |  ")}`)
  }
  for (const style of styles) {
    const rs = HEROES.flatMap((h) => of(h, style))
    const sum = (k: "bets" | "bluffs" | "faced" | "folds") => rs.reduce((s, r) => s + r[k], 0)
    const groups = of("dificil", style).flatMap((r) => r.groups).reduce<HandGroup[]>((g, x) => {
      if (!g.length) return [{ ...x }]
      for (const k of ["hands", "played", "left", "raises", "calls", "judgedCalls", "badCalls", "judgedFolds", "badFolds"] as const) g[0][k] += x[k]
      return g
    }, [])
    const s = playStyle(groups)
    console.log(
      `${(style ?? "sin estilo").padEnd(10)} bluffs ${pct(sum("bluffs") / sum("bets"))} de sus apuestas · se va ${pct(sum("folds") / sum("faced"))} · un Difícil ahí sale ${s.type}: juega ${pct(s.playedRate)}, apuesta ${pct(s.raiseRate)}, paga mal ${s.badCalls}/${s.judgedCalls}, se va mal ${s.badFolds}/${s.judgedFolds}`,
    )
  }
  console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`)
}
main()
