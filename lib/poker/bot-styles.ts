// Personalidades de los bots de la Mesa de práctica. El nivel (bot.ts) dice qué
// tan bien juega; el estilo, contra qué falla tuya te entrena. Son nuestros,
// sin fuente: que cada uno castigue lo suyo está medido en
// scripts/lab/bot-styles.ts (resultados en docs/plan-jugar-contra-bots.md).

import type { BotProfile } from "./bot"

export const BOT_STYLES = ["cobrador", "apretador", "trampero", "candado"] as const
export type BotStyle = (typeof BOT_STYLES)[number]

export interface BotStyleInfo {
  /** Nombre del estilo ("El cobrador"). */
  name: string
  /** Qué hace. */
  does: string
  /** Cómo se le gana: lo que se practica. */
  lesson: string
  /** Apodos (personajes, no gente del grupo). Con 7 alcanza para la mesa más grande. */
  nicknames: readonly string[]
  /**
   * Parte de sus apuestas que no son por valor, para juzgar tus pagos en el
   * Repaso (el `bluffMix` con que se le lee la mano). Sale de lo medido en
   * scripts/lab/bot-styles.ts, redondeado.
   */
  bluffMix: number
}

export const STYLE_INFO: Record<BotStyle, BotStyleInfo> = {
  cobrador: {
    name: "El cobrador",
    does: "Apuesta grande cuando tiene algo y casi no farolea.",
    lesson: "Cuando apuesta, creele: andate con las manos medias.",
    nicknames: ["El Cobrador", "La Cajera", "El Prestamista", "La Peajera", "El Inspector", "La Contadora", "El Tasador"],
    bluffMix: 0.05,
  },
  apretador: {
    name: "El apretador",
    does: "Farolea seguido para que te vayas.",
    lesson: "No te vayas siempre: pagale con manos medias.",
    nicknames: ["El Apretador", "La Topadora", "El Chamuyero", "La Tormenta", "El Patotero", "La Picante", "El Vendehumo"],
    bluffMix: 0.3,
  },
  trampero: {
    name: "El trampero",
    does: "Pasa con manos muy buenas y te deja apostar a vos.",
    lesson: "Que pase no quiere decir que no tenga nada: no le farolees seguido.",
    nicknames: ["El Trampero", "La Araña", "El Dormido", "La Mosquita Muerta", "El Pescador", "La Lechuza", "El Callado"],
    bluffMix: 0.05,
  },
  candado: {
    name: "El candado",
    does: "Juega pocas manos y se va fácil cuando le apuestan.",
    lesson: "Apostale más seguido: si te sigue, ahí sí tiene algo.",
    nicknames: ["El Candado", "La Tacaña", "El Miedoso", "La Prudente", "El Escribano", "La Alcancía", "El Tortuga"],
    bluffMix: 0.05,
  },
}

/** El nivel con el estilo encima. Lo que es saber jugar (leer, posición, rangos) queda como en el nivel. */
export function withStyle(p: BotProfile, style: BotStyle | null): BotProfile {
  switch (style) {
    case "cobrador":
      return { ...p, valueAt: Math.min(p.valueAt, 1.3), slowplay: 0, bluff: 0.03, riverBluff: 0.05, semiBluff: 0.03, bluffRaise: 0, betScale: 1.6 }
    case "apretador":
      return { ...p, bluff: 0.55, riverBluff: 0.9, semiBluff: 0.6, bluffRaise: 0.25, bluffVs: 3, slowplay: 0.05, betScale: 1.2 }
    case "trampero":
      return { ...p, slowplay: 0.7, trap: true, bluff: 0.03, riverBluff: 0.1, semiBluff: 0.05, bluffRaise: 0.02, callMargin: Math.min(p.callMargin, -0.04) }
    case "candado":
      return { ...p, callMargin: 0.14, bluff: 0.03, riverBluff: 0.05, semiBluff: 0.03, bluffRaise: 0, valueAt: Math.max(p.valueAt, 1.6) }
    default:
      return p
  }
}
