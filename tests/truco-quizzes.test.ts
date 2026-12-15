import { describe, expect, it } from "vitest"
import { seededRng } from "../lib/poker/cards"
import { compare, envidoPoints, sameCard } from "../lib/truco/engine"
import { MAKERS, makeEnvido, makeGana, makeSenas } from "../lib/truco/quizzes"
import { SENAS, senaOf } from "../lib/truco/senas"
import { rank } from "../lib/truco/engine"
import { TRUCO_QUIZ_IDS } from "../lib/truco/quiz-ids"
import { trucoLevelFor } from "../lib/truco/training"

describe("ejercicios de Practicar", () => {
  it("cada ejercicio tiene una sola opción correcta y opciones distintas", () => {
    const rng = seededRng(42)
    for (const id of TRUCO_QUIZ_IDS) {
      for (let i = 0; i < 600; i++) {
        const q = MAKERS[id](rng)
        expect(q.id).toBe(id)
        expect(q.options.filter((o) => o.ok)).toHaveLength(1)
        const keys = q.options.map((o) => o.label ?? `${o.card!.num}-${o.card!.suit}`)
        expect(new Set(keys).size).toBe(keys.length)
        if (id !== "gana") expect(q.options).toHaveLength(4)
      }
    }
  })

  it("¿Qué seña es? lee la seña correcta y pasa la de la mejor carta", () => {
    const rng = seededRng(11)
    let read = 0
    let pass = 0
    for (let i = 0; i < 600; i++) {
      const q = makeSenas(rng)
      const ok = q.options.find((o) => o.ok)!
      if (q.face) {
        read++
        expect(senaOf(ok.card!)?.gesture).toBe(q.face)
        // Cada opción es una carta con seña distinta.
        expect(new Set(q.options.map((o) => senaOf(o.card!)?.gesture)).size).toBe(4)
      } else {
        pass++
        const hand = q.cards!
        expect(hand).toHaveLength(3)
        const best = hand.reduce((a, b) => (rank(b) > rank(a) ? b : a))
        expect(hand.filter((x) => rank(x) === rank(best))).toHaveLength(1)
        expect(ok.sena).toBe(senaOf(best)!.gesture)
        expect(ok.label).toBe(senaOf(best)!.label)
      }
    }
    expect(read).toBeGreaterThan(200)
    expect(pass).toBeGreaterThan(200)
    expect(SENAS.map((x) => x.gesture)).toHaveLength(new Set(SENAS.map((x) => x.gesture)).size)
  })

  it("¿Qué carta gana? responde como la jerarquía, con pardas a veces", () => {
    const rng = seededRng(7)
    let pardas = 0
    for (let i = 0; i < 400; i++) {
      const q = makeGana(rng)
      const [a, b] = [q.options[0].card!, q.options[1].card!]
      expect(sameCard(a, b)).toBe(false)
      const w = compare(a, b)
      expect(q.options[w === -1 ? 2 : w].ok).toBe(true)
      if (w === -1) pardas++
    }
    expect(pardas).toBeGreaterThan(20)
  })

  it("¿Cuántos tantos? usa tres cartas distintas y la respuesta es su envido", () => {
    const rng = seededRng(9)
    for (let i = 0; i < 400; i++) {
      const q = makeEnvido(rng)
      const [a, b, c] = q.cards!
      expect(sameCard(a, b) || sameCard(a, c) || sameCard(b, c)).toBe(false)
      expect(Number(q.options.find((o) => o.ok)!.label)).toBe(envidoPoints(q.cards!))
    }
  })

  it("es repetible con la misma semilla", () => {
    expect(makeEnvido(seededRng(3))).toEqual(makeEnvido(seededRng(3)))
  })

  it("nivel por aciertos", () => {
    expect(trucoLevelFor(0)).toMatchObject({ level: 1, title: "Cuatro de copa", into: 0, span: 15 })
    expect(trucoLevelFor(15).level).toBe(2)
    expect(trucoLevelFor(700)).toMatchObject({ level: 10, title: "Ancho de espada" })
    expect(trucoLevelFor(900).level).toBe(11)
  })
})

describe("Practicar ahora (Truco)", () => {
  it("10 preguntas de los tres ejercicios, sin repetir dos seguidas", async () => {
    const { trucoQuickOrder } = await import("../lib/truco/training")
    const { TRUCO_QUIZ_IDS } = await import("../lib/truco/quiz-ids")
    const { seededRng } = await import("../lib/poker/cards")
    for (let seed = 1; seed <= 20; seed++) {
      const order = trucoQuickOrder(TRUCO_QUIZ_IDS, seededRng(seed))
      expect(order).toHaveLength(10)
      order.forEach((id, i) => {
        expect(TRUCO_QUIZ_IDS).toContain(id)
        if (i > 0) expect(id).not.toBe(order[i - 1])
      })
    }
  })
})
