// Genera lib/poker/bubble-data.ts: la chance de cada mano de Hold'em Long
// contra las manos que van all-in según las tablas de PokerStrategy
// (tourney.ts), para cada lugar y cantidad de ciegas. Con semilla.
//
// Uso: npx tsx scripts/gen-bubble-equity.ts       (4 procesos, unos minutos)

import { execFile } from "node:child_process"
import { writeFileSync } from "node:fs"
import { makeCard, remainingDeck, seededRng } from "../lib/poker/cards"
import { bestScore } from "../lib/poker/evaluator"
import { gridClasses, handClass, type HandClass } from "../lib/poker/preflop"
import { PUSH_BELOW, tourneyPlays, type TourneyGroup } from "../lib/poker/tourney"

const GROUPS: TourneyGroup[] = ["EP", "MP", "CO", "BU", "SB"]
const CLASSES = gridClasses("long").flat()
const TRIALS = 240_000
const WORKERS = 4
const R = "23456789TJQKA"

function cardsOf(cls: HandClass) {
  const hi = R.indexOf(cls[0]) + 2
  const lo = R.indexOf(cls[1]) + 2
  return [makeCard(hi, 0), makeCard(lo, cls.endsWith("s") ? 0 : 1)]
}

/** Por clase del rival: cuántas veces salió y cuánto ganaste (empate, la mitad). */
function versusAll(cls: HandClass, seed: number) {
  const rng = seededRng(seed)
  const hero = cardsOf(cls)
  const deck = remainingDeck("long", hero)
  const seen = new Map<HandClass, [number, number]>()
  for (let t = 0; t < TRIALS; t++) {
    for (let i = 0; i < 7; i++) {
      const j = i + Math.floor(rng() * (deck.length - i))
      const x = deck[i]
      deck[i] = deck[j]
      deck[j] = x
    }
    const board = deck.slice(2, 7)
    const a = bestScore(hero, board, "holdem", "long")
    const b = bestScore(deck.slice(0, 2), board, "holdem", "long")
    const v = handClass(deck[0], deck[1])
    const e = seen.get(v) ?? [0, 0]
    e[0]++
    e[1] += a > b ? 1 : a === b ? 0.5 : 0
    seen.set(v, e)
  }
  return seen
}

/** 30 números por mano: 5 lugares × 6 límites de ciegas, en milésimos. */
function row(cls: HandClass, seed: number) {
  const seen = versusAll(cls, seed)
  return GROUPS.flatMap((g) =>
    PUSH_BELOW.map((below) => {
      let n = 0
      let won = 0
      for (const [v, [k, w]] of seen)
        if (tourneyPlays("push", g, v, below - 0.5)) {
          n += k
          won += w
        }
      return Math.round((won / n) * 1000)
    }),
  )
}

const part = process.argv[2]
if (part !== undefined) {
  const out: Record<string, number[]> = {}
  CLASSES.forEach((c, i) => {
    if (i % WORKERS === Number(part)) out[c] = row(c, i + 1)
  })
  process.stdout.write(JSON.stringify(out))
} else {
  const run = (p: number) =>
    new Promise<Record<string, number[]>>((ok, no) =>
      execFile("npx", ["tsx", __filename, String(p)], { maxBuffer: 1 << 26 }, (e, out) => (e ? no(e) : ok(JSON.parse(out)))),
    )
  Promise.all(Array.from({ length: WORKERS }, (_, p) => run(p))).then((parts) => {
    const all = Object.assign({}, ...parts) as Record<string, number[]>
    writeFileSync(
      new URL("../lib/poker/bubble-data.ts", `file://${__filename}`),
      `// Generado por scripts/gen-bubble-equity.ts (${TRIALS.toLocaleString("es-AR")} repartos por mano). No editar a mano.\n` +
        `// Chance de cada mano, en milésimos, contra las que van all-in: EP, MP, CO, BU y SB,\n// cada uno con menos de ${PUSH_BELOW.join(", ")} ciegas.\n\n` +
        `export const PUSH_EQUITY: Record<string, readonly number[]> = {\n${CLASSES.map((c) => `  "${c}": [${all[c].join(",")}],`).join("\n")}\n}\n`,
    )
  })
}
