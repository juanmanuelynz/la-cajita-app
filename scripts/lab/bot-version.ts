// Laboratorio de La Cajita: ¿los bots de ahora juegan mejor que los de otra
// versión, con fichas desparejas? (tourney-bots.ts mide con fichas iguales.)
//
// Método: mesas de 6 solo de bots del mismo nivel. Cada reparto se juega dos
// veces, con las mismas cartas, fichas y azar en cada decisión: una con todos de
// la otra versión y otra cambiando a uno solo por el de ahora. Las dos son
// idénticas hasta que ese bot decide distinto, así que lo que cambia es solo por
// eso. Las fichas son al azar: de 3 a 40 ciegas (torneo) o de 5 a 60 luces.
// Se mide cuánto más gana ese bot, en ciegas o luces cada 100 manos (± 95%), y
// en cuántas manos cambió algo.
//
// Correr: npx tsx scripts/lab/bot-version.ts <carpeta de la otra versión> [repartos] [semilla] [simulaciones] [torneo|luz]
// La otra versión sale de git: `git worktree add /tmp/vieja <commit>`. Usa todos los núcleos.

import { spawn } from "node:child_process"
import { cpus } from "node:os"
import { seededRng } from "../../lib/poker/cards"
import { botAct, botSeatId, type BotLevel } from "../../lib/poker/bot"
import { createTable, DEFAULT_CONFIG, startHand, type TableConfig } from "../../lib/poker/table"

const SEATS = 6
const CASES = (["torneo", "luz"] as const).flatMap((kind) => (["facil", "media", "dificil"] as const).map((level) => ({ kind, level })))

async function run(folder: string, kind: "torneo" | "luz", level: BotLevel, hands: number, seed: number, trials: number) {
  const other: typeof import("../../lib/poker/bot") = await import(`${folder}/lib/poker/bot`)
  const rng = seededRng(seed)
  const config: TableConfig =
    kind === "torneo"
      ? { ...DEFAULT_CONFIG, structure: "ciegas", blinds: { small: 50, big: 100 }, ante: 12, chip: 1, betStep: 50 }
      : DEFAULT_CONFIG
  const [min, max] = kind === "torneo" ? [3, 40] : [5, 60]
  let sum = 0
  let sq = 0
  let changed = 0
  for (let i = 0; i < hands; i++) {
    const deal = Math.floor(rng() * 2 ** 31)
    const button = Math.floor(rng() * SEATS)
    const stacks = Array.from({ length: SEATS }, () => Math.round(min * (max / min) ** rng()) * 100)
    const seat = Math.floor(rng() * SEATS)
    const play = (withNew: boolean) => {
      let t = createTable(config, stacks.map((_, s) => ({ id: botSeatId(level, s), name: `${s}` })))
      t.seats.forEach((s, k) => (s.stack = stacks[k]))
      t.button = button
      t = startHand(t, seededRng(deal))
      for (let n = 1; t.hand!.toAct !== null; n++) {
        const act = withNew && t.hand!.toAct === seat ? botAct : other.botAct
        t = act(t, seededRng(deal + n * 7919), trials).table
      }
      return t.seats[seat].stack
    }
    const won = (play(true) - play(false)) / 100
    if (won !== 0) changed++
    sum += won
    sq += won * won
  }
  return { sum, sq, hands, changed }
}

async function main() {
  const [, , folder, ...rest] = process.argv
  if (rest[0] === "hijo") {
    const [, kind, level, hands, seed, trials] = rest
    process.stdout.write(JSON.stringify(await run(folder, kind as "torneo", level as BotLevel, Number(hands), Number(seed), Number(trials))))
    return
  }
  const hands = Number(rest[0] ?? 2000)
  const seed = Number(rest[1] ?? 2026)
  const trials = Number(rest[2] ?? 80)
  const cores = Math.max(1, cpus().length)
  const only = rest[3]
  for (const { kind, level } of CASES.filter((c) => !only || c.kind === only)) {
    const parts = await Promise.all(
      Array.from({ length: cores }, (_, w) => new Promise<{ sum: number; sq: number; hands: number; changed: number }>((resolve, reject) => {
        const args = [folder, "hijo", kind, level, Math.ceil(hands / cores), seed + w * 1000, trials].map(String)
        const child = spawn(process.execPath, [...process.execArgv, process.argv[1], ...args], { stdio: ["ignore", "pipe", "inherit"] })
        let text = ""
        child.stdout.on("data", (d) => (text += d))
        child.on("close", (code) => (code === 0 ? resolve(JSON.parse(text)) : reject(new Error(`hijo ${code}`))))
      })),
    )
    const n = parts.reduce((a, p) => a + p.hands, 0)
    const mean = parts.reduce((a, p) => a + p.sum, 0) / n
    const err = Math.sqrt((parts.reduce((a, p) => a + p.sq, 0) / n - mean * mean) / n)
    console.log(`${kind} ${level}: ${(mean * 100).toFixed(1)} ± ${(err * 196).toFixed(1)} cada 100 manos (${n} repartos, cambió en ${parts.reduce((a, p) => a + p.changed, 0)})`)
  }
}
void main()
