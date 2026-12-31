// Laboratorio de La Cajita: ¿los bots juegan mejor un torneo con las tablas
// según las ciegas (tourneyDecision) que como jugaban antes?
//
// Método: mesas de 6 u 8 solo de bots, Hold'em Long con ciegas y ante, con
// semilla fija. En cada mano todos arrancan con las mismas ciegas y los
// asientos se alternan entre "tablas" y otro bot; cada reparto se juega dos
// veces, con los asientos al revés, para que la suerte de las cartas se
// cancele. Se miden las ciegas que gana cada 100 manos (y el error). Solo fichas: no cuenta premios ni la burbuja.
//
// Correr: npx tsx scripts/lab/tourney-bots.ts <carpeta con la versión a comparar> [manos] [nivel] [jugadores] [semilla] [ciegas]
// La otra versión sale de git: `git worktree add /tmp/vieja <commit>`.

import { seededRng } from "../../lib/poker/cards"
import { botAct, botSeatId, type BotLevel } from "../../lib/poker/bot"
import { createTable, DEFAULT_CONFIG, startHand, type TableConfig } from "../../lib/poker/table"

async function main() {
  const other: typeof import("../../lib/poker/bot") = await import(`${process.argv[2]}/lib/poker/bot`)
  const hands = Number(process.argv[3] ?? 1000)
  const level = (process.argv[4] ?? "dificil") as BotLevel
  const n = Number(process.argv[5] ?? 6)
  const seed = Number(process.argv[6] ?? 2026)
  for (const bbs of (process.argv[7] ?? "5,8,11,13,16,20,30,50").split(",").map(Number)) {
    const rng = seededRng(seed + bbs)
    const config: TableConfig = { ...DEFAULT_CONFIG, structure: "ciegas", variants: [{ game: "holdem", deck: "long" }], blinds: { small: 50, big: 100 }, ante: 12, chip: 1, betStep: 50, cajita: bbs * 100 }
    let sum = 0
    let sq = 0
    for (let i = 0; i < hands; i++) {
      const deal = Math.floor(rng() * 2 ** 31)
      const button = Math.floor(rng() * n)
      let won = 0
      for (const swap of [0, 1]) {
        let t = createTable(config, Array.from({ length: n }, (_, s) => ({ id: botSeatId(level, s), name: `${s}` })))
        t.button = button
        t = startHand(t, seededRng(deal))
        const isNew = (seat: number) => (seat + swap) % 2 === 0
        while (t.hand!.toAct !== null) t = (isNew(t.hand!.toAct) ? botAct : other.botAct)(t, rng, 80).table
        won += t.seats.reduce((a, s, k) => a + (isNew(k) ? s.stack - bbs * 100 : 0), 0) / 100 / n
      }
      sum += won
      sq += won * won
    }
    const mean = sum / hands
    const err = Math.sqrt((sq / hands - mean * mean) / hands)
    console.log(`${n} jugadores, ${level}, ${bbs} ciegas: ${(mean * 100).toFixed(1)} ± ${(err * 196).toFixed(1)} ciegas/100`)
  }
}
void main()
