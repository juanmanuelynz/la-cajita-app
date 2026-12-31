// Laboratorio de La Cajita: ¿en Par o Full cada nivel de bot le gana al anterior?
//
// Mesas de 6 solo de bots, tres de cada nivel alternados, con semilla fija; todos
// arrancan cada mano con una cajita. Cada reparto se juega dos veces con los
// asientos al revés. Mide luces ganadas cada 100 manos y cuánto se reparte de nuevo.
//
// Correr: npx tsx scripts/lab/par-full.ts <nivel> <nivel> [manos] [semilla]

import { seededRng } from "../../lib/poker/cards"
import { botSeatId, type BotLevel } from "../../lib/poker/bot"
import { actParFull, changeCards, createParFull, redeal, startParFull } from "../../lib/poker/par-full"
import { parFullChange, parFullDecide } from "../../lib/poker/par-full-bot"

const [a, b] = [process.argv[2] ?? "media", process.argv[3] ?? "facil"] as BotLevel[]
const hands = Number(process.argv[4] ?? 200)
const rng = seededRng(Number(process.argv[5] ?? 2026))
const T = 50
let sum = 0
let sq = 0
let again = 0
let showdowns = 0
let slow = 0
let most = 0
for (let i = 0; i < hands; i++) {
  const seed = Math.floor(rng() * 2 ** 31)
  let won = 0
  for (const swap of [0, 1]) {
    const isA = (k: number) => (k + swap) % 2 === 0
    const t = createParFull({ cajita: 2000, luz: 100 }, Array.from({ length: 6 }, (_, k) => ({ id: botSeatId(isA(k) ? a : b, k), name: `${k}` })))
    t.button = i % 6
    let s = startParFull(t, seededRng(seed))
    while (!s.table.hand!.result) {
      const t0 = performance.now()
      if (s.waiting) s = redeal(s, seededRng(seed + s.deals))
      else if (s.toChange !== null) s = changeCards(s, parFullChange(s, rng, T, true))
      else s = actParFull(s, parFullDecide(s, rng, T, true).action)
      slow = Math.max(slow, performance.now() - t0)
    }
    again += s.deals - 1
    most = Math.max(most, s.deals)
    if (s.table.hand!.result.showdown) showdowns++
    won += s.table.seats.reduce((x, seat, k) => x + (isA(k) ? seat.stack - 2000 : 0), 0) / 100 / 6
  }
  sum += won
  sq += won * won
}
const mean = sum / hands
const err = 1.96 * Math.sqrt((sq / hands - mean * mean) / hands)
console.log(`${a} vs ${b}: ${(mean * 100).toFixed(0)} ± ${(err * 100).toFixed(0)} luces/100 · se reparte de nuevo ${(again / hands / 2).toFixed(2)} veces por mano (máx. ${most} repartidas) · muestran ${Math.round((100 * showdowns) / hands / 2)}% · la jugada más lenta ${slow.toFixed(0)} ms`)
