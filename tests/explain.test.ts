import { describe, expect, it } from "vitest"
import { seededRng, parseCards } from "../lib/poker/cards"
import { callEv, makeCompare, makeOuts, makePotOdds, makeUsable, makeWhoWins, type CompareDrill } from "../lib/poker/drills"
import { bestHand } from "../lib/poker/evaluator"
import {
  callCounts, decider, explainCallPick, explainCompare, explainOutsPick, explainUsable, explainWhoWins, falseOuts, groupOuts, traitDiff,
} from "../lib/poker/explain"
import { GAMES, type Variant } from "../lib/poker/variants"

const LONG: Variant = { game: "holdem", deck: "long" }
const ALL: Variant[] = [LONG, { game: "holdem", deck: "short" }, { game: "omaha", deck: "long" }, { game: "omaha", deck: "short" }, { game: "manhattan", deck: "long" }]
const hand = (hole: string, board: string, v = LONG) => bestHand(parseCards(hole), parseCards(board), v.game, v.deck)!
const why = (a: string, b: string, board: string, v = LONG) => decider(hand(a, board, v), hand(b, board, v), v.deck)

describe("Qué decide la mano", () => {
  it("jugadas distintas", () => {
    expect(why("Ah Kh", "9s 9d", "2h 7h 3h 9c Jd")).toBe("El color le gana a la pierna.")
    expect(why("Ah Kh", "9s 9d", "7h 8h 6h 9c 8d", { game: "holdem", deck: "short" })).toBe("El color le gana al full en Short.")
  })
  it("la misma jugada: dice la carta que desempata", () => {
    expect(why("Kh As", "Kd 9s", "Kc 7d 2s 4h 8c")).toBe("Los dos tienen par de K. Decide la carta que acompaña: A contra 9.")
    expect(why("Kh Qs", "9d 9s", "Kc 7d 2s 4h 3c")).toBe("Los dos tienen par. Decide el más alto: K contra 9.")
    expect(why("Ah 2s", "Kd 3s", "Jc Jd 8h 8s 5c")).toBe("Los dos tienen doble par de J y 8. Decide la carta que acompaña: A contra K.")
    expect(why("Ah 2h", "Kh 3h", "Qh 9h 5h 8s Jc")).toBe("Los dos tienen color. Decide la carta más alta: A contra K.")
    expect(why("Ah Qs", "Ad Js", "Kc 9d 7h 4s 2c")).toBe("Ninguno de los dos ligó nada. Decide la tercera carta más alta: Q contra J.")
  })
})

describe("¿Qué mano gana?", () => {
  it("cada perdedor tiene su explicación, y la del elegido va aparte", () => {
    for (const v of ALL)
      for (let i = 0; i < 150; i++) {
        const d = makeWhoWins(v, seededRng(i))
        const tie = d.winners.length > 1
        for (const picked of [-1, ...d.holes.keys()]) {
          const ok = picked === -1 ? tie : !tie && d.winners[0] === picked
          const { yours, lines } = explainWhoWins(d, v, picked)
          expect(yours === null).toBe(ok)
          const told = !ok && (picked === -1 || !d.winners.includes(picked)) ? 1 : 0
          expect(lines.length).toBe(d.holes.length - d.winners.length - told + (tie ? 1 : 0))
          expect(`${yours} ${lines}`).not.toMatch(/undefined|NaN/)
        }
      }
  })
  it("en Omaha avisa si la mano elegida solo parece mejor", () => {
    const v: Variant = { game: "omaha", deck: "long" }
    const board = parseCards("Th 7h 2h 9h 4s")
    const holes = [parseCards("Ah Ks Qd Jc"), parseCards("9s 9d 3c 5d")]
    const hands = holes.map((h) => bestHand(h, board, v.game, v.deck)!)
    const { yours } = explainWhoWins({ kind: "whoWins", holes, board, hands, winners: [1] }, v, 0)
    expect(yours).toContain("parece que tiene color, pero en Omaha")
  })
})

describe("¿Qué tenés?", () => {
  it("dice qué pasa con cada opción equivocada", () => {
    for (const v of ALL)
      for (let i = 0; i < 80; i++) {
        const d = makeUsable(v, seededRng(i))
        for (const c of d.options) expect(explainUsable(d, v, c) === null).toBe(c === d.hand.cat)
        if (v.game === "holdem") for (const c of d.options) expect(explainUsable(d, v, c) ?? "").not.toMatch(/Hold'em no/)
        if (d.trap) expect(explainUsable(d, v, d.trap.cat)).toContain(`en ${GAMES[v.game].name} no se puede`)
      }
  })
})

describe("Outs", () => {
  it("los grupos suman todos los outs y los falsos nunca son outs", () => {
    for (const v of ALL)
      for (let i = 0; i < 25; i++) {
        const d = makeOuts(v, seededRng(i))
        expect(groupOuts(d.hero, d.board, d.outs, v).flatMap((g) => g.cards).sort()).toEqual([...d.outs].sort())
        for (const c of falseOuts(d, v)) {
          expect([...d.outs, ...d.ties]).not.toContain(c)
          const b = [...d.board, c]
          expect(bestHand(d.villain, b, v.game, v.deck)!.score).toBeGreaterThan(bestHand(d.hero, b, v.game, v.deck)!.score)
        }
      }
  })
  it("separa color y par", () => {
    const g = groupOuts(parseCards("Ah 9h"), parseCards("Kh 7h 2s 4c"), parseCards("3h Ad"), LONG)
    expect(g.map((x) => [x.name, x.cards.length])).toEqual([["color", 1], ["par", 1]])
  })
  it("de más y de menos", () => {
    expect(explainOutsPick(12, 9)).toBe("Contaste 3 de más: son 9.")
    expect(explainOutsPick(8, 9)).toBe("Te faltó 1: son 9.")
    expect(explainOutsPick(9, 9)).toBeNull()
  })
})

describe("Pagar o no", () => {
  it("el ejemplo: pozo 1.000, apuesta 500, ganás 20%", () => {
    expect(callCounts(1000, 500, 0.2)).toEqual({ n: 10, wins: 2, losses: 8, won: 3000, lost: 4000, total: -1000 })
  })
  it("las veces redondeadas nunca contradicen la respuesta", () => {
    for (const v of ALL)
      for (let i = 0; i < 60; i++) {
        const d = makePotOdds(v, seededRng(i))
        if (d.close) continue
        const c = callCounts(d.pot, d.bet, d.equity)
        expect(c.total > 0).toBe(d.shouldCall)
        expect(Math.sign(c.total)).toBe(Math.sign(callEv(d.pot, d.bet, d.equity)))
      }
  })
  it("cuánto faltaba o sobraba", () => {
    expect(explainCallPick(true, 0.2, 0.25)).toBe("Pagaste, pero ganás el 20% y hacía falta el 25%: te faltaban 5 puntos.")
    expect(explainCallPick(false, 0.4, 0.25)).toBe("Hiciste fold, pero ganás el 40% y alcanzaba con el 25%: te sobraban 15 puntos.")
    expect(explainCallPick(true, 0.4, 0.25)).toBeNull()
  })
})

describe("¿Cuál es mejor?", () => {
  const d = (a: string, b: string, better: 0 | 1): CompareDrill => ({ kind: "compare", hands: [parseCards(a), parseCards(b)], equity: better ? [0.4, 0.6] : [0.6, 0.4], better, samples: 1 })
  it("quién arranca adelante", () => {
    expect(explainCompare(d("9s 9d", "Ah 5c", 0), LONG)).toBe("La Mano A ya tiene par; la otra tiene que ligar, con una carta más alta que el par.")
    expect(explainCompare(d("Kh 9s", "As Kd", 1), LONG)).toBe("Las dos tienen K. Si sale otra, decide la carta que acompaña: A contra 9, a favor de la Mano B.")
    expect(explainCompare(d("Qh 9s", "As 4d", 1), LONG)).toContain("A contra Q, a favor de la Mano B.")
  })
  it("las diferencias no repiten lo que tienen las dos", () => {
    for (let i = 0; i < 12; i++) {
      const x = makeCompare(ALL[i % ALL.length], seededRng(i))
      const [a, b] = traitDiff(x)
      expect(a.filter((t) => b.includes(t))).toEqual([])
    }
  })
})
