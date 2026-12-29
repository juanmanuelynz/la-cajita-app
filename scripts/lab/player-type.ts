// Laboratorio de "Qué jugador sos" (lib/poker/player-type.ts). Dos modos:
//
//   npx tsx scripts/lab/player-type.ts ref [manos] [simulaciones]
//     Qué parte de las manos juegan y cuánto apuestan los bots Difícil en mesas
//     alternadas con bots Media, por juego, mazo, luz/ciegas y cantidad de jugadores. Escribe
//     lib/poker/player-type-data.ts (no editarlo a mano).
//   npx tsx scripts/lab/player-type.ts tipos [manos] [simulaciones]
//     Sienta jugadores conocidos (los bots y los de referencia de
//     bot-levels.ts) con bots Media y mide qué tipo les sale, con cuántas
//     manos se repite y cuánto se equivocan según el Repaso.
//
// Reparte el trabajo entre los núcleos de la máquina, con semilla fija.

import { writeFileSync } from "node:fs"
import { spawn } from "node:child_process"
import { cpus } from "node:os"
import { seededRng, type DeckType, type Rng } from "../../lib/poker/cards"
import { botAct, botSeatId, botWantsCajita, type BotLevel } from "../../lib/poker/bot"
import { act, createTable, DEFAULT_CONFIG, legalActions, maxSeats, requestCajita, startHand, type Action, type Structure, type TableState } from "../../lib/poker/table"
import { addHand, handActions, handStats, playStyle, type HandGroup, type HandStats } from "../../lib/poker/player-type"
import type { GameId } from "../../lib/poker/variants"

type Ref = "pagador" | "miedoso" | "maniaco"
type Kind = Exclude<BotLevel, "nano"> | Ref
interface Job {
  kind: Kind
  structure: Structure
  game: GameId
  deck: DeckType
  players: number
  hands: number
  trials: number
  seed: number
  review: boolean
}

function refAction(t: TableState, kind: Ref, rng: Rng): Action {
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

const isRef = (k: Kind): k is Ref => k === "pagador" || k === "miedoso" || k === "maniaco"

/** Con `review`, asiento 0 es el jugador medido y el resto bots Media; sin él, asientos alternados y se miden todos. */
function run(j: Job): HandStats[] {
  const rng = seededRng(j.seed)
  const measured = Array.from({ length: j.players }, (_, i) => i).filter((i) => (j.review ? i === 0 : i % 2 === 0))
  const seats = Array.from({ length: j.players }, (_, i) => ({
    id: measured.includes(i) && !isRef(j.kind) ? botSeatId(j.kind, i) : botSeatId("media", i),
    name: String(i),
  }))
  let t = createTable({ ...DEFAULT_CONFIG, structure: j.structure, variants: [{ game: j.game, deck: j.deck }] }, seats)
  const out: HandStats[] = []
  for (let n = 0; n < j.hands; n++) {
    t.seats.forEach((_, i) => {
      if (botWantsCajita(t, i)) t = requestCajita(t, i)
    })
    t = startHand(t, rng)
    while (t.hand!.toAct !== null) {
      t = t.hand!.toAct === 0 && isRef(j.kind) ? act(t, refAction(t, j.kind, rng)) : botAct(t, rng, { trials: j.trials }).table
    }
    for (const seat of measured)
      out.push(
        j.review
          ? handStats(t.hand!, seat, j.structure, t.config.blinds.big, rng, j.trials * 2)
          : { ...handActions(t.hand!, seat), judgedCalls: 0, badCalls: 0, judgedFolds: 0, badFolds: 0 },
      )
  }
  return out
}

/** Cada proceso hijo toma los trabajos que le tocan y devuelve sus resultados por stdout. */
async function runAll(jobs: Job[]): Promise<HandStats[][]> {
  const n = Math.max(1, cpus().length)
  const parts = await Promise.all(
    Array.from({ length: n }, (_, w) => new Promise<[number, HandStats[]][]>((resolve, reject) => {
      const child = spawn(process.execPath, [...process.execArgv, process.argv[1], "hijo"], { stdio: ["pipe", "pipe", "inherit"] })
      let text = ""
      child.stdout.on("data", (d) => (text += d))
      child.on("close", (code) => (code === 0 ? resolve(JSON.parse(text)) : reject(new Error(`hijo ${code}`))))
      child.stdin.end(JSON.stringify(jobs.map((job, i) => [i, job]).filter((_, i) => i % n === w)))
    })),
  )
  const out: HandStats[][] = []
  for (const [i, r] of parts.flat()) out[i] = r
  return out
}

const GAMES_: GameId[] = ["holdem", "omaha", "manhattan"]
const DECKS: DeckType[] = ["long", "short"]
const STRUCTURES: Structure[] = ["luz", "ciegas"]
const MAX = 6

async function main() {
  const mode = process.argv[2]
  if (mode === "hijo") {
    let text = ""
    for await (const d of process.stdin) text += d
    process.stdout.write(JSON.stringify((JSON.parse(text) as [number, Job][]).map(([i, j]) => [i, run(j)])))
    return
  }
  const t0 = Date.now()
  if (mode === "ref") {
    const hands = Number(process.argv[3] ?? 160)
    const trials = Number(process.argv[4] ?? 80)
    const jobs: Job[] = []
    for (const structure of STRUCTURES)
      for (const game of GAMES_)
        for (const deck of DECKS)
          for (let players = 2; players <= Math.min(MAX, maxSeats({ game, deck }, true)); players++)
            jobs.push({ kind: "dificil", structure, game, deck, players, hands, trials, seed: 2026 + jobs.length, review: false })
    const results = await runAll(jobs)
    const table: Record<string, string[]> = {}
    results.forEach((r, i) => {
      const j = jobs[i]
      const played = r.filter((x) => x.played === true).length
      const left = r.filter((x) => x.played === false).length
      const raises = r.reduce((s, x) => s + x.raises, 0)
      const calls = r.reduce((s, x) => s + x.calls, 0)
      ;(table[`${j.structure}:${j.game}:${j.deck}`] ??= []).push(`[${(played / (played + left)).toFixed(2)}, ${(raises / (raises + calls)).toFixed(2)}]`)
    })
    const lines = Object.entries(table).map(([k, v]) => `  "${k}": [${v.join(", ")}],`)
    writeFileSync(
      "lib/poker/player-type-data.ts",
      `// Generado por scripts/lab/player-type.ts (ref ${hands} ${trials}): no editar a mano.\n// Bots Difícil en mesas alternadas con bots Media. Por cantidad de jugadores (2, 3, 4…): [parte de las\n// manos que juega, parte de las veces que pone fichas apostando o subiendo].\nexport const PLAYER_TYPE_REF: Record<string, readonly (readonly [number, number])[]> = {\n${lines.join("\n")}\n}\n`,
    )
    console.log(lines.join("\n"))
  } else {
    const hands = Number(process.argv[3] ?? 900)
    const trials = Number(process.argv[4] ?? 80)
    const kinds: Kind[] = ["dificil", "media", "facil", "pagador", "miedoso", "maniaco"]
    const jobs: Job[] = kinds.flatMap((kind, k) =>
      STRUCTURES.map((structure, s): Job => ({ kind, structure, game: "holdem", deck: "long", players: 5, hands, trials, seed: 77 + k * 10 + s, review: true })),
    )
    const results = await runAll(jobs)
    const pct = (x: number) => `${Math.round(x * 100)}%`
    results.forEach((r, i) => {
      const j = jobs[i]
      const place = { kind: j.structure, game: j.game, deck: j.deck, players: j.players }
      const style = (xs: HandStats[]) => playStyle(xs.reduce<HandGroup[]>((g, x) => addHand(g, place, x), []))
      const all = style(r)
      const agree = [40, 60, 100, 150].map((n) => {
        let same = 0
        let total = 0
        for (let a = 0; a + n <= r.length; a += n) {
          // El tipo de un pedazo, como si alcanzaran las manos (se repite para llegar al mínimo).
          const part = r.slice(a, a + n)
          const s = style([...part, ...part, ...part])
          total++
          if (s.type === all.type) same++
        }
        return `${n}: ${pct(same / total)}`
      })
      console.log(
        `${j.kind.padEnd(8)} ${j.structure.padEnd(6)} → ${String(all.type).padEnd(9)} juega ${pct(all.playedRate)} (dif. ${pct(all.playedRef)}) apuesta ${pct(all.raiseRate)} (${pct(all.raiseRef)}) · paga mal ${pct(all.badCalls / Math.max(1, all.judgedCalls))} de ${all.judgedCalls} · se va mal ${pct(all.badFolds / Math.max(1, all.judgedFolds))} de ${all.judgedFolds} · se repite ${agree.join(" ")}`,
      )
    })
  }
  console.log(`[${((Date.now() - t0) / 1000).toFixed(0)}s]`)
}
main()
