import { describe, expect, it } from "vitest"
import { BOT_NAMES, BOT_PROFILES, botLevelOf, botSeatId, botStyleOf, decide, makeBots, NANO_NAME, type Situation } from "../lib/poker/bot"
import { BOT_STYLES, STYLE_INFO, withStyle, type BotStyle } from "../lib/poker/bot-styles"
import { seededRng } from "../lib/poker/cards"
import { playStyle, rivalFor } from "../lib/poker/player-type"

const legal = (over: Partial<Situation["legal"]> = {}): Situation["legal"] => ({
  seat: 1, toCall: 0, canCheck: true, canRaise: true, minTo: 100, maxTo: 20000, ...over,
})
const sit = (over: Partial<Situation>): Situation => ({ legal: legal(), pot: 1000, opponents: 1, equity: 0.5, chip: 100, street: "river", ...over })
const profile = (s: BotStyle | null) => withStyle(BOT_PROFILES.media, s)
/** Parte de las veces que hace `type`. */
const rate = (s: Situation, style: BotStyle | null, type: string) => {
  const rng = seededRng(9)
  let n = 0
  for (let i = 0; i < 400; i++) if (decide(s, rng, profile(style)).action.type === type) n++
  return n / 400
}
const avgBet = (s: Situation, style: BotStyle | null) => {
  const rng = seededRng(9)
  const tos = Array.from({ length: 200 }, () => decide(s, rng, profile(style)).action).flatMap((a) => (a.type === "raise" ? [a.to] : []))
  return tos.reduce((a, b) => a + b, 0) / tos.length
}

describe("personalidades de los bots", () => {
  it("el estilo va en el id sin romper el nivel, y los ids de antes no tienen", () => {
    for (const style of BOT_STYLES) {
      const id = botSeatId("dificil", 2, style)
      expect(botLevelOf(id)).toBe("dificil")
      expect(botStyleOf(id)).toBe(style)
    }
    for (const id of ["bot1", "nano", "vos", botSeatId("media", 1)]) expect(botStyleOf(id)).toBeNull()
  })

  it("sin estilo juegan igual que siempre, y el estilo no toca lo que es saber jugar", () => {
    expect(withStyle(BOT_PROFILES.dificil, null)).toEqual(BOT_PROFILES.dificil)
    for (const style of BOT_STYLES) {
      const { reads, position, ranges, sizing, adapts } = withStyle(BOT_PROFILES.dificil, style)
      expect({ reads, position, ranges, sizing, adapts }).toMatchObject({ reads: 1, position: true, ranges: true, sizing: "parejo", adapts: false })
    }
  })

  it("mezclados: los cuatro estilos, sin nombres repetidos, y Nano sin estilo", () => {
    const bots = makeBots("media", 7, false, seededRng(1), "mezcla")
    expect(new Set(bots.map((b) => botStyleOf(b.id))).size).toBe(4)
    expect(new Set(bots.map((b) => b.name)).size).toBe(7)
    const withNano = makeBots("media", 4, true, seededRng(2), "candado")
    expect(withNano[0]).toEqual({ id: "nano", name: NANO_NAME })
    expect(withNano.slice(1).every((b) => botStyleOf(b.id) === "candado" && STYLE_INFO.candado.nicknames.includes(b.name))).toBe(true)
  })

  it("apodos: alcanzan para la mesa más grande y no se repiten entre estilos ni niveles", () => {
    const all = [...BOT_STYLES.flatMap((s) => STYLE_INFO[s].nicknames), ...Object.values(BOT_NAMES).flat()]
    for (const s of BOT_STYLES) expect(STYLE_INFO[s].nicknames.length).toBeGreaterThanOrEqual(7)
    expect(new Set(all).size).toBe(all.length)
    expect(all).not.toContain(NANO_NAME)
  })

  it("cada uno hace lo suyo", () => {
    const good = sit({ equity: 0.8 })
    const nothing = sit({ equity: 0.1 })
    expect(avgBet(good, "cobrador")).toBeGreaterThan(avgBet(good, null) * 1.3)
    expect(rate(nothing, "cobrador", "raise")).toBeLessThan(rate(nothing, null, "raise"))
    expect(rate(nothing, "apretador", "raise")).toBeGreaterThan(0.7)
    expect(rate({ ...nothing, opponents: 3 }, "apretador", "raise")).toBeGreaterThan(0.7)
    expect(rate({ ...nothing, opponents: 3 }, null, "raise")).toBe(0)
    expect(rate(good, "trampero", "check")).toBeGreaterThan(0.5)
    // …y cuando le apuestan en el river, siempre sube.
    const bet = sit({ equity: 0.95, legal: legal({ canCheck: false, toCall: 500, minTo: 1000 }), pot: 1500 })
    expect(rate(bet, "trampero", "raise")).toBe(1)
    // Necesita 25% y tiene 32%: el común paga, el candado se va.
    const thin = sit({ equity: 0.32, legal: legal({ canCheck: false, toCall: 500, minTo: 1000 }), pot: 1500 })
    expect(rate(thin, null, "call")).toBeGreaterThan(0.9)
    expect(rate(thin, "candado", "fold")).toBe(1)
  })
})

it("rivalFor: el error medido manda; sin error, el tipo; sin manos, mezclados", () => {
  const s = playStyle([])
  expect(rivalFor(s)).toBeNull()
  expect(rivalFor({ ...s, type: "solido" })).toBeNull()
  expect(rivalFor({ ...s, type: "roca" })).toBe("candado")
  expect(rivalFor({ ...s, type: "pagador" })).toBe("cobrador")
  expect(rivalFor({ ...s, type: "agresivo" })).toBe("trampero")
  expect(rivalFor({ ...s, type: "agresivo", leak: "pagaDeMas" })).toBe("cobrador")
  expect(rivalFor({ ...s, type: "pagador", leak: "seVaDeMas" })).toBe("apretador")
})
