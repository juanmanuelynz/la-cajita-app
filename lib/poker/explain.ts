// Los "Ver por qué" de Entrenar: qué decide la mano, en qué se equivocó quien
// respondió y la cuenta en veces y pesos. Todo sale de comparar las cartas o de
// números que el ejercicio ya calculó: acá no se inventa ningún motivo. Puro,
// tests en tests/explain.test.ts.

import { RANK_LABELS, makeDeck, rankOf, type Card, type DeckType } from "./cards"
import { bestAnyFive, callEv, handTraits, type CompareDrill, type UsableDrill, type WhoWinsDrill } from "./drills"
import { Cat, bestHand, categoryOf, categoryOrder, combos, eval5, type BestHand } from "./evaluator"
import { GAMES, type Variant } from "./variants"

const THE: Record<Cat, string> = {
  [Cat.HighCard]: "la carta alta",
  [Cat.Pair]: "el par",
  [Cat.TwoPair]: "el doble par",
  [Cat.Trips]: "la pierna",
  [Cat.Straight]: "la escalera",
  [Cat.Flush]: "el color",
  [Cat.FullHouse]: "el full",
  [Cat.Quads]: "el póker",
  [Cat.StraightFlush]: "la escalera de color",
}
/** "el color". */
export const theCat = (c: Cat) => THE[c]
const toThe = (c: Cat) => `a ${THE[c]}`.replace("a el ", "al ")
const bare = (c: Cat) => THE[c].replace(/^(el|la) /, "")
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)
/** Nombre de la mano para usar en medio de una frase: "par de K". */
export const lower = (name: string) => name[0].toLowerCase() + name.slice(1)
const ORDINAL = ["", "segunda ", "tercera ", "cuarta ", "quinta "]
export const cards = (n: number) => (n === 1 ? "1 carta" : `${n} cartas`)

// ── Qué decide entre dos manos ─────────────────────────────────────────────

const key = (score: number, i: number) => (score >> (16 - 4 * i)) & 15

/** Por qué `win` le gana a `lose`, en una o dos frases. */
export function decider(win: BestHand, lose: BestHand, deck: DeckType): string {
  if (win.cat !== lose.cat) {
    const house = deck === "short" && win.cat === Cat.Flush && lose.cat === Cat.FullHouse ? " en Short" : ""
    return `${cap(THE[win.cat])} le gana ${toThe(lose.cat)}${house}.`
  }
  let i = 0
  while (i < 4 && key(win.score, i) === key(lose.score, i)) i++
  const versus = `${RANK_LABELS[key(win.score, i)]} contra ${RANK_LABELS[key(lose.score, i)]}`
  const kicker = (n: number) => `la ${ORDINAL[n]}carta que acompaña`
  const of = (k: number) => RANK_LABELS[key(win.score, k)]
  switch (win.cat) {
    case Cat.Pair:
    case Cat.Trips:
    case Cat.Quads:
      return i === 0
        ? `Los dos tienen ${bare(win.cat)}. Decide ${win.cat === Cat.Trips ? "la más alta" : "el más alto"}: ${versus}.`
        : `Los dos tienen ${bare(win.cat)} de ${of(0)}. Decide ${kicker(i - 1)}: ${versus}.`
    case Cat.TwoPair:
      if (i === 0) return `Los dos tienen doble par. Decide el par más alto: ${versus}.`
      if (i === 1) return `Los dos tienen doble par, con el de ${of(0)}. Decide el segundo par: ${versus}.`
      return `Los dos tienen doble par de ${of(0)} y ${of(1)}. Decide ${kicker(0)}: ${versus}.`
    case Cat.FullHouse:
      return i === 0
        ? `Los dos tienen full. Decide la pierna: ${versus}.`
        : `Los dos tienen full de ${of(0)}. Decide el par: ${versus}.`
    case Cat.Straight:
    case Cat.StraightFlush:
      return `Los dos tienen ${bare(win.cat)}. Decide hasta qué carta llega: ${versus}.`
    case Cat.Flush:
      return `Los dos tienen color. Decide la ${ORDINAL[i]}carta más alta: ${versus}.`
    default:
      return `Ninguno de los dos ligó nada. Decide la ${ORDINAL[i]}carta más alta: ${versus}.`
  }
}

const player = (i: number) => `Jugador ${i + 1}`

/** `picked`: el jugador elegido, -1 si eligió empate, null si no se sabe. */
export function explainWhoWins(d: WhoWinsDrill, v: Variant, picked: number | null): { yours: string | null; lines: string[] } {
  const tie = d.winners.length > 1
  const top = d.hands[d.winners[0]]
  const losers = d.hands.flatMap((_, i) => (d.winners.includes(i) ? [] : [i])).sort((a, b) => d.hands[b].score - d.hands[a].score)
  const lines: string[] = []
  let yours: string | null = null
  let told = -1

  if (picked === -1 && !tie) {
    told = losers[0]
    yours = `No empatan. ${decider(top, d.hands[told], v.deck)}`
  } else if (picked !== null && picked >= 0 && !d.winners.includes(picked)) {
    told = picked
    const hand = d.hands[picked]
    const any = bestAnyFive([...d.holes[picked], ...d.board], v.deck)
    yours =
      any.cat !== hand.cat && any.score >= top.score
        ? `El ${player(picked)} parece que tiene ${bare(any.cat)}, pero en ${GAMES[v.game].name} no puede usar esas cartas juntas: juega ${lower(hand.name)}.`
        : hand.cat === top.cat
          ? decider(top, hand, v.deck)
          : `El ${player(picked)} tiene ${lower(hand.name)}. ${decider(top, hand, v.deck)}`
  } else if (picked !== null && picked >= 0 && tie) {
    const other = d.winners.find((i) => i !== picked)!
    yours = `El ${player(picked)} no gana solo: el ${player(other)} tiene lo mismo.`
  }

  if (tie) {
    lines.push(
      d.winners.every((i) => d.hands[i].fromHole.length === 0)
        ? "La mejor jugada ya está en la mesa y nadie la mejora: juegan las mismas cinco cartas."
        : "Sus cinco cartas valen lo mismo, y los palos no desempatan.",
    )
  }
  for (const i of losers) {
    if (i === told) continue
    const has = d.hands[i].cat === top.cat ? "" : `, que tiene ${lower(d.hands[i].name)}`
    lines.push(`Contra el ${player(i)}${has}: ${lower(decider(top, d.hands[i], v.deck))}`)
  }
  return { yours, lines }
}

// ── ¿Qué tenés? ────────────────────────────────────────────────────────────

/** Jugadas que se pueden armar con 5 cartas; `legal`: solo las que permite el juego. */
function catsOf(hole: readonly Card[], board: readonly Card[], v: Variant, legal: boolean): Set<Cat> {
  const all = [...hole, ...board]
  const out = new Set<Cat>()
  for (const c of combos(all.length, 5)) {
    if (legal && !GAMES[v.game].holeUse.includes(c.filter((i) => i < hole.length).length)) continue
    out.add(categoryOf(eval5(all[c[0]], all[c[1]], all[c[2]], all[c[3]], all[c[4]], v.deck), v.deck))
  }
  return out
}

/** Qué pasa con la jugada que eligió (null si era la correcta). */
export function explainUsable(d: UsableDrill, v: Variant, picked: Cat | null): string | null {
  if (picked === null || picked === d.hand.cat) return null
  const order = categoryOrder(v.deck)
  if (order.indexOf(picked) > order.indexOf(d.hand.cat)) {
    return picked !== Cat.HighCard && catsOf(d.hole, d.board, v, true).has(picked)
      ? `${cap(THE[picked])} también se puede armar, pero ${THE[d.hand.cat]} vale más.`
      : `Tenés algo mejor que ${THE[picked]}.`
  }
  if (d.trap?.cat === picked) {
    const own = d.trap.cards.filter((c) => d.hole.includes(c)).length
    return `Parece que hay ${bare(picked)}, pero usarías ${cards(own)} de tu mano y ${cards(5 - own)} de la mesa, y en ${GAMES[v.game].name} no se puede.`
  }
  return catsOf(d.hole, d.board, v, false).has(picked)
    ? `Hay cartas para ${THE[picked]}, pero en ${GAMES[v.game].name} no las podés usar juntas.`
    : `Con estas cartas no se arma ${THE[picked]}.`
}

// ── Outs ───────────────────────────────────────────────────────────────────

/** Los outs separados por la jugada con la que ganás, de la más fuerte a la más floja. */
export function groupOuts(hero: readonly Card[], board: readonly Card[], outs: readonly Card[], v: Variant) {
  const by = new Map<Cat, Card[]>()
  for (const c of outs) {
    const { cat } = bestHand(hero, [...board, c], v.game, v.deck)!
    by.set(cat, [...(by.get(cat) ?? []), c])
  }
  return categoryOrder(v.deck).flatMap((cat) => (by.has(cat) ? [{ cat, name: bare(cat), cards: by.get(cat)! }] : []))
}

/** Cartas que te mejoran (repiten una tuya o te completan escalera o más) y aun así no alcanzan. */
export function falseOuts(d: {
  hero: readonly Card[]
  villain: readonly Card[]
  board: readonly Card[]
  heroHand: BestHand
  outs: readonly Card[]
  ties: readonly Card[]
}, v: Variant): Card[] {
  const out = new Set([...d.hero, ...d.villain, ...d.board, ...d.outs, ...d.ties])
  const order = categoryOrder(v.deck)
  const mine = new Set(d.hero.map(rankOf))
  return makeDeck(v.deck).filter((c) => {
    if (out.has(c)) return false
    const now = bestHand(d.hero, [...d.board, c], v.game, v.deck)!
    if (order.indexOf(now.cat) >= order.indexOf(d.heroHand.cat)) return false
    return now.fromHole.length > 0 && now.cards.includes(c) && (mine.has(rankOf(c)) || now.cat >= Cat.Straight)
  })
}

export function explainOutsPick(picked: number | null, correct: number): string | null {
  if (picked === null || picked === correct) return null
  const n = Math.abs(picked - correct)
  return picked > correct ? `Contaste ${n} de más: son ${correct}.` : `Te ${n === 1 ? "faltó" : "faltaron"} ${n}: son ${correct}.`
}

// ── Pagar o no ─────────────────────────────────────────────────────────────

/**
 * La cuenta en veces: de cada `n` que pagás, cuántas ganás y cuánta plata va y
 * viene. Usa 10; si al redondear daría lo contrario de la cuenta exacta (o
 * ninguna ganada), 20, y si no 100.
 */
export function callCounts(pot: number, bet: number, equity: number) {
  const exact = callEv(pot, bet, equity)
  let r = { n: 0, wins: 0, losses: 0, won: 0, lost: 0, total: 0 }
  for (const n of [10, 20, 100]) {
    const wins = Math.round(equity * n)
    const losses = n - wins
    const won = wins * (pot + bet)
    const lost = losses * bet
    r = { n, wins, losses, won, lost, total: won - lost }
    if (wins > 0 && losses > 0 && Math.sign(r.total) === Math.sign(exact)) break
  }
  return r
}

/** Qué pasó con lo que eligió, en puntos (null si estuvo bien). `reason`: "por los premios ", etc. */
export function explainCallPick(call: boolean | null, equity: number, needed: number, reason = ""): string | null {
  if (call === null || call === equity >= needed) return null
  const have = Math.round(equity * 100)
  const need = Math.round(needed * 100)
  const gap = Math.max(1, Math.abs(have - need))
  const points = gap === 1 ? "1 punto" : `${gap} puntos`
  return call
    ? `Pagaste, pero ganás el ${have}% y ${reason}hacía falta el ${need}%: ${gap === 1 ? "te faltaba" : "te faltaban"} ${points}.`
    : `Hiciste fold, pero ganás el ${have}% y ${reason}alcanzaba con el ${need}%: ${gap === 1 ? "te sobraba" : "te sobraban"} ${points}.`
}

// ── ¿Cuál es mejor? ────────────────────────────────────────────────────────

/** Lo que tiene cada mano y la otra no. */
export function traitDiff(d: CompareDrill): [string[], string[]] {
  const [a, b] = d.hands.map(handTraits)
  return [a.filter((t) => !b.includes(t)), b.filter((t) => !a.includes(t))]
}

/** En Hold'em, quién arranca adelante y qué necesita el otro. Solo lógica de las cartas, sin decir cuánto pesa. */
export function explainCompare(d: CompareDrill, v: Variant): string | null {
  if (v.game !== "holdem") return null
  const ranks = d.hands.map((h) => h.map(rankOf).sort((x, y) => y - x))
  const pair = ranks.map(([x, y]) => x === y)
  const name = (i: number) => `la Mano ${i === 0 ? "A" : "B"}`
  const R = (r: number) => RANK_LABELS[r]
  if (pair[0] && pair[1]) {
    if (ranks[0][0] === ranks[1][0]) return null
    const hi = ranks[0][0] > ranks[1][0] ? 0 : 1
    return `Las dos son par. ${cap(name(hi))} arranca adelante con el más alto, y la otra tiene que mejorar para pasarla.`
  }
  if (pair[0] || pair[1]) {
    const p = pair[0] ? 0 : 1
    const over = ranks[1 - p].filter((r) => r > ranks[p][0]).length
    const start = `${cap(name(p))} ya tiene par; la otra tiene que ligar`
    const overs = over === 0 ? ", y no tiene ninguna carta más alta que el par" : over === 1 ? ", con una carta más alta que el par" : ", con dos cartas más altas que el par"
    return d.better === p ? `${start}${overs}.` : `${start}${overs}. Arranca atrás, pero liga tan seguido que gana más veces.`
  }
  const shared = ranks[0].find((r) => ranks[1].includes(r))
  if (shared !== undefined) {
    const side = ranks.map((rs) => rs.find((r) => r !== shared)!)
    if (side[0] === side[1]) return null
    const hi = side[0] > side[1] ? 0 : 1
    return `Las dos tienen ${R(shared)}. Si sale otra, decide la carta que acompaña: ${R(side[hi])} contra ${R(side[1 - hi])}, a favor de ${name(hi)}.`
  }
  const hi = ranks[0][0] > ranks[1][0] ? 0 : 1
  const start = `Ninguna tiene par: si nadie liga, gana la carta más alta, ${R(ranks[hi][0])} contra ${R(ranks[1 - hi][0])}, a favor de ${name(hi)}`
  return d.better === hi ? `${start}.` : `${start}. Aun así, la otra liga más seguido y gana más veces.`
}
