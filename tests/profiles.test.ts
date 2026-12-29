import { describe, expect, it } from "vitest"
import { buildProfiles, correlation, MIN_MATCHES, ownStyleText, type ProfileRow } from "../lib/profiles"

/** Partidas armadas a mano: por noche, [jugador, cajitas, resultado en cajitas]. El puesto sale del resultado. */
function rows(nights: [string, number, number][][], cajiValue: (i: number) => number = () => 1000): ProfileRow[] {
  return nights.flatMap((night, i) => {
    const order = [...night].sort((a, b) => b[2] - a[2])
    return night.map((n) => ({
      match_id: `m${i}`,
      date: "2026-01-01",
      caji_value: cajiValue(i),
      player_id: n[0],
      name: n[0],
      cajitas: n[1],
      money_won: n[2] * cajiValue(i),
      position: order.indexOf(n) + 1,
    }))
  })
}

const base = (n: number) =>
  Array.from({ length: n }, (_, i): [string, number, number][] => {
    const s = i % 2 ? 1 : -1
    return [["Roca", 1, 0.5 * s], ["Medio", 2, -s], ["Loco", 3, 3 * s], ["Otro", 2, -2.5 * s]]
  })
const find = (r: ReturnType<typeof buildProfiles>, name: string) => r.profiles.find((p) => p.name === name)!

describe("buildProfiles", () => {
  it("compara las cajitas con las del resto de la mesa y cuenta remontadas, primeros y últimos", () => {
    const loco = find(buildProfiles(rows(base(8))), "Loco")
    expect(loco.risk).toBeCloseTo(3 / (5 / 3))
    expect(loco).toMatchObject({ matches: 8, wins: 4, rebuys: 8, comebacks: 4, firsts: 4, lasts: 4 })
    expect(loco.average).toBeCloseTo(0)
  })

  it("el estilo sale de riesgo y variación, y solo con el mínimo de partidas", () => {
    const r = buildProfiles(rows(base(MIN_MATCHES)))
    expect(find(r, "Loco").style?.name).toBe("Todo o nada")
    expect(find(r, "Roca").style?.name).toBe("La roca")
    expect(buildProfiles(rows(base(MIN_MATCHES - 1))).profiles.every((p) => p.style === null && p.momentum === null)).toBe(true)
  })

  it("el valor de la cajita no cambia el perfil", () => {
    expect(buildProfiles(rows(base(10), (i) => 1000 * (i + 1)))).toEqual(buildProfiles(rows(base(10))))
  })

  it("no muestra el momento de quien hace mucho que no juega", () => {
    const later = Array.from({ length: 10 }, (): [string, number, number][] => [["Medio", 1, 1], ["Otro", 1, -1]])
    const r = buildProfiles(rows([...base(8), ...later]))
    expect(find(r, "Loco").momentum).toBeNull()
    expect(find(r, "Medio").momentum).not.toBeNull()
  })

  it("la estabilidad pide 5 perfiles", () => {
    expect(buildProfiles(rows(base(8))).stability).toEqual({ risk: null, swing: null })
    const five = base(8).map((n): [string, number, number][] => [...n, ["Quinto", 1, 0]])
    expect(buildProfiles(rows(five)).stability.risk).toBeCloseTo(1)
  })

  it("sin partidas no falla", () => {
    expect(buildProfiles([])).toEqual({ profiles: [], stability: { risk: null, swing: null } })
  })
})

it("correlation", () => {
  expect(correlation([1, 2, 3], [2, 4, 6])).toBeCloseTo(1)
  expect(correlation([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1)
  expect(correlation([1, 1, 1], [1, 2, 3])).toBeNull()
})

it("ownStyleText le habla a la persona", () => {
  const levels = ["bajo", "medio", "alto"] as const
  for (const risk of levels)
    for (const swing of levels) expect(ownStyleText({ name: "", risk, swing })).not.toMatch(/\b(pone|sus|tiene)\b/)
})
