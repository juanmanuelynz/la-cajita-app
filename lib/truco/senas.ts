// Las señas del truco en parejas: la lista de la lección "Las señas" (texto
// del artefacto "Truco argentino", no confirmada por el grupo: cada mesa
// acuerda las suyas). La usan la lección (caras animadas) y el ejercicio
// "¿Qué seña es?" de Practicar.

import type { TrucoCard } from "./engine"

/** El gesto que dibuja la cara (components/truco/sena-face.tsx). */
export type SenaGesture = "cejas" | "guino" | "boca-der" | "boca-izq" | "labio" | "beso"

export interface Sena {
  gesture: SenaGesture
  /** Qué se hace ("Levantar las cejas"). */
  label: string
  /** Qué carta avisa ("Ancho de espada", "Un tres"). */
  name: string
  /** La carta exacta, o null si vale cualquier palo (los 3 y los 2). */
  card: TrucoCard | null
  /** Número de la carta (para los de cualquier palo). */
  num: number
}

export const SENAS: readonly Sena[] = [
  { gesture: "cejas", label: "Levantar las cejas", name: "Ancho de espada", card: { num: 1, suit: "espada" }, num: 1 },
  { gesture: "guino", label: "Guiñar un ojo", name: "Ancho de basto", card: { num: 1, suit: "basto" }, num: 1 },
  { gesture: "boca-der", label: "Correr la boca a la derecha", name: "Siete de espada", card: { num: 7, suit: "espada" }, num: 7 },
  { gesture: "boca-izq", label: "Correr la boca a la izquierda", name: "Siete de oro", card: { num: 7, suit: "oro" }, num: 7 },
  { gesture: "labio", label: "Morderse el labio", name: "Un tres", card: null, num: 3 },
  { gesture: "beso", label: "Tirar un beso", name: "Un dos", card: null, num: 2 },
]

/** La seña de una carta, o null si esa carta no tiene. */
export function senaOf(c: TrucoCard): Sena | null {
  return SENAS.find((s) => (s.card ? s.card.num === c.num && s.card.suit === c.suit : s.num === c.num)) ?? null
}

export const senaByGesture = (g: SenaGesture): Sena => SENAS.find((s) => s.gesture === g)!
