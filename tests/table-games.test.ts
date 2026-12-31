import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { gameForHand, startParFull } from "../lib/poker/par-full"
import { createTable, DEFAULT_CONFIG, startHand } from "../lib/poker/table"
import { gamesConfig, savedGames, TABLE_GAMES, tableGameName, type TableGame } from "../lib/poker/table-games"

describe("Juegos de la Mesa de La Cajita", () => {
  /** Los juegos que salen en 12 manos seguidas, repartiéndolas de verdad. */
  const played = (games: readonly TableGame[]) => {
    const t = createTable({ ...DEFAULT_CONFIG, ...gamesConfig(games) }, [0, 1, 2, 3].map((i) => ({ id: `j${i}`, name: `J${i}` })))
    return Array.from({ length: 12 }, (_, i) => {
      const g = gameForHand(t, i + 1)
      if (g === "parFull") return startParFull(t, seededRng(i)) && g
      startHand(t, seededRng(i), undefined, [], g)
      return `${g.game}:${g.deck}`
    })
  }
  it("salen solo los marcados, todos, y cambia en cada mano: cualquier combinación", () => {
    for (let mask = 1; mask < 1 << TABLE_GAMES.length; mask++) {
      const games = TABLE_GAMES.filter((_, i) => mask & (1 << i))
      const out = played(games)
      expect([...new Set(out)].sort()).toEqual([...games].sort())
      if (games.length > 1) out.slice(1).forEach((g, i) => expect(g).not.toBe(out[i]))
    }
  })
  it("lo guardado de antes sigue igual", () => {
    const mix = { game: "mix", deck: "mix" }
    expect(savedGames({ filter: mix, onlyParFull: false })).toEqual(TABLE_GAMES)
    expect(savedGames({ filter: mix, onlyParFull: true })).toEqual(["parFull"])
    expect(savedGames({ filter: { game: "omaha", deck: "mix" } })).toEqual(["omaha:long", "omaha:short"])
    expect(savedGames({ filter: { game: "mix", deck: "short" } })).toEqual(["holdem:short", "omaha:short"])
    expect(savedGames({})).toEqual(TABLE_GAMES)
    expect(savedGames({ games: ["parFull", "omaha:long", "x"] })).toEqual(["omaha:long", "parFull"])
    expect(savedGames({ games: [] })).toEqual(TABLE_GAMES)
  })
  it("nombres", () => {
    expect(TABLE_GAMES.map(tableGameName)).toEqual(["Hold'em Long", "Hold'em Short", "Omaha Long", "Omaha Short", "Manhattan", "Par o Full"])
  })
})
