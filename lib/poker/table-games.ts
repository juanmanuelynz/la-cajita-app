// Los juegos de la Mesa de La Cajita: se marcan los que uno quiera, Par o Full
// incluido. Con varios van cambiando en cada mano (gameForHand en par-full.ts);
// con uno solo, es siempre ese. Antes Par o Full se elegía aparte, y confundía.

import { HOLDEM_LONG, modeVariants, validFilter } from "./modes"
import type { TableConfig } from "./table"
import { GAMES, type Variant } from "./variants"

/** "holdem:long", "omaha:short"… o "parFull". */
export type TableGame = `${Variant["game"]}:${Variant["deck"]}` | "parFull"

const keyOf = (v: Variant): TableGame => `${v.game}:${v.deck}`
/** En el orden en que se muestran. */
export const TABLE_GAMES: readonly TableGame[] = ["holdem:long", "holdem:short", "omaha:long", "omaha:short", "manhattan:long", "parFull"]

export function tableGameName(g: TableGame): string {
  if (g === "parFull") return "Par o Full"
  const [game, deck] = g.split(":") as [Variant["game"], Variant["deck"]]
  // Manhattan se juega solo en Long: no hace falta aclararlo.
  return game === "manhattan" ? GAMES[game].name : `${GAMES[game].name} ${deck === "short" ? "Short" : "Long"}`
}

/** Lo que va en la mesa. Van en el orden de la rotación, que alterna juego y mazo. */
export function gamesConfig(games: readonly TableGame[]): Pick<TableConfig, "variants" | "parFull"> {
  const variants = modeVariants("cajita").filter((v) => games.includes(keyOf(v)))
  const parFull = games.includes("parFull")
  // Sola, Par o Full usa las cartas de Hold'em Long (la mesa siempre tiene algún juego).
  if (variants.length === 0) return { variants: [HOLDEM_LONG], ...(parFull && { parFull: "solo" }) }
  return { variants, ...(parFull && { parFull: "suma" }) }
}

/** Lo guardado en el celular; antes eran un filtro de juego y mazo, y aparte "Solo Par o Full". */
export function savedGames(s: { games?: unknown; filter?: unknown; onlyParFull?: unknown }): TableGame[] {
  if (Array.isArray(s.games)) {
    const known = TABLE_GAMES.filter((g) => (s.games as unknown[]).includes(g))
    return known.length > 0 ? known : [...TABLE_GAMES]
  }
  if (s.onlyParFull === true) return ["parFull"]
  const filter = validFilter("cajita", s.filter)
  const chosen = modeVariants("cajita", filter).map(keyOf)
  const withParFull = filter.game === "mix" && filter.deck !== "short"
  return TABLE_GAMES.filter((g) => (g === "parFull" ? withParFull : chosen.includes(g)))
}
