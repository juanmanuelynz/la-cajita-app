// Nombre de la posición de cada uno en la mesa (solo se muestra en torneo).
// Los nombres son los de Upswing Poker (upswingpoker.com/poker-positions, 9
// lugares: UTG, UTG+1, UTG+2, LJ, HJ, CO, BTN, SB, BB). Con menos gente se
// sacan las primeras, y el primero en hablar es UTG desde 6 jugadores (la
// fuente lo dice para 6; en 7 y 8 seguimos la misma idea).

import type { Seat6 } from "./preflop-vs"
import type { HandState } from "./table"

export type PositionName = "UTG" | "UTG+1" | "LJ" | "HJ" | "CO" | "BTN" | "SB" | "BB"

/** El nombre que se muestra para un lugar de los rangos: PokerStrategy les dice MP y BU a HJ y BTN. */
export const shownPos = (p: Seat6): PositionName => (p === "MP" ? "HJ" : p === "BU" ? "BTN" : p)

/** En el orden en que hablan antes del flop. */
export const POSITION_INFO: Record<PositionName, { name: string; hint: string }> = {
  UTG: { name: "Primero en hablar", hint: "Quedan todos por hablar después: entrá con pocas manos y buenas." },
  "UTG+1": { name: "Segundo en hablar", hint: "Casi como el primero: también con pocas manos." },
  LJ: { name: "Lojack", hint: "Posición media: todavía quedan varios por hablar." },
  HJ: { name: "Hijack", hint: "Dos antes del botón: ya podés abrir algunas manos más." },
  CO: { name: "Cutoff", hint: "Justo antes del botón: podés abrir bastantes más." },
  BTN: { name: "Botón, el que reparte", hint: "Habla último desde el flop: el mejor lugar y donde más manos se juegan." },
  SB: { name: "Ciega chica", hint: "Desde el flop habla primero: el lugar más incómodo." },
  BB: { name: "Ciega grande", hint: "Ya puso una apuesta y antes del flop habla último, pero después habla de los primeros." },
}

const EARLY: Record<number, PositionName[]> = {
  3: ["BTN"],
  4: ["CO", "BTN"],
  5: ["HJ", "CO", "BTN"],
  6: ["UTG", "HJ", "CO", "BTN"],
  7: ["UTG", "LJ", "HJ", "CO", "BTN"],
  8: ["UTG", "UTG+1", "LJ", "HJ", "CO", "BTN"],
}

/** Posición de cada asiento en una mano con ciegas. Mano a mano, el botón es también la ciega chica: se muestra BTN. */
export function positionsOf(h: HandState): Map<number, PositionName> {
  const n = h.players.length
  // `players` arranca a la izquierda del botón: chica, grande, …, botón.
  const names: PositionName[] = n === 2 ? ["BB", "BTN"] : ["SB", "BB", ...(EARLY[n] ?? [])]
  return new Map(h.players.flatMap((p, i) => (names[i] ? [[p.seat, names[i]] as const] : [])))
}
