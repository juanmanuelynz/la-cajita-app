import { beforeEach, describe, expect, it } from "vitest"
import { enqueue, flushPending, loadPending, mergeActiveMatches, pendingFor, withPendingHands, withPendingTraining, withPendingTruco } from "../lib/offline"
import { goalPoints, TABLE_GOAL_MAX } from "../lib/poker/daily-goal"
import type { ActiveMatch, TrainingProgress } from "../lib/types"

const P = "11111111-1111-4111-8111-111111111111"
const Q = "22222222-2222-4222-8222-222222222222"
const answer = (over: Partial<{ correct: boolean; localDate: string; playerId: string }> = {}) => ({
  playerId: P,
  drill: "potOdds" as const,
  game: "holdem" as const,
  deck: "long" as const,
  correct: true,
  localDate: "2026-12-14",
  street: "turn" as const,
  seat: null,
  ...over,
})

beforeEach(() => {
  const store = new Map<string, string>()
  globalThis.localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
    key: () => null,
    length: 0,
  } as Storage
})

describe("withPendingTraining", () => {
  it("suma lo pendiente al progreso de la base", () => {
    const base: TrainingProgress = {
      byDrill: { potOdds: { right: 3, total: 5 } },
      byVariant: {},
      byDrillVariant: {},
      byWeek: [{ week: "2026-12-14", right: 3, total: 5 }],
      days: ["2026-12-12"],
      today: { right: 0, total: 0 },
    }
    const p = withPendingTraining(base, [answer(), answer({ correct: false, localDate: "2026-12-13" })], "2026-12-14")!
    expect(p.byDrill.potOdds).toEqual({ right: 4, total: 7 })
    expect(p.byVariant["holdem:long"]).toEqual({ right: 1, total: 2 })
    expect(p.byDrillVariant["potOdds:holdem:long"]).toEqual({ right: 1, total: 2 })
    expect(p.byStreet?.turn).toEqual({ right: 1, total: 2 })
    expect(p.days).toEqual(["2026-12-14", "2026-12-13", "2026-12-12"])
    expect(p.today).toEqual({ right: 1, total: 1 })
    // 14/12/2026 es lunes; el 13 cae en la semana anterior.
    expect(p.byWeek).toEqual([
      { week: "2026-12-07", right: 0, total: 1 },
      { week: "2026-12-14", right: 4, total: 6 },
    ])
  })

  it("sin pendientes devuelve el mismo objeto, y sin base arranca de cero", () => {
    expect(withPendingTraining(null, [], "2026-12-14")).toBeNull()
    expect(withPendingTraining(null, [answer()], "2026-12-14")!.today).toEqual({ right: 1, total: 1 })
  })
})

describe("withPendingTruco", () => {
  it("suma por ejercicio, día y hoy", () => {
    const p = withPendingTruco(null, [{ playerId: P, quiz: "envido", correct: false, localDate: "2026-12-14" }], "2026-12-14")!
    expect(p.byQuiz.envido).toEqual({ right: 0, total: 1 })
    expect(p.days).toEqual(["2026-12-14"])
    expect(p.today).toEqual({ right: 0, total: 1 })
  })
})

describe("cola", () => {
  it("manda en orden las de esa persona y deja las de otra", async () => {
    enqueue({ kind: "poker", input: answer() })
    enqueue({ kind: "poker", input: answer({ playerId: Q }) })
    enqueue({ kind: "truco", input: { playerId: P, quiz: "gana", correct: true, localDate: "2026-12-14" } })
    const sent: string[] = []
    const n = await flushPending(P, async (p) => void sent.push(p.kind))
    expect(n).toBe(2)
    expect(sent).toEqual(["poker", "truco"])
    expect(loadPending().map((p) => p.input.playerId)).toEqual([Q])
    expect(pendingFor("poker", Q)).toHaveLength(1)
  })

  it("sin red queda siempre; si la base la rechaza se descarta a los 5 intentos", async () => {
    enqueue({ kind: "poker", input: answer() })
    const offline = async () => {
      throw new TypeError("Failed to fetch")
    }
    for (let i = 0; i < 10; i++) await flushPending(P, offline)
    expect(loadPending()).toHaveLength(1)
    const fail = async () => {
      throw new Error("No autorizado")
    }
    for (let i = 0; i < 4; i++) {
      expect(await flushPending(P, fail)).toBe(0)
      expect(loadPending()).toHaveLength(1)
    }
    await flushPending(P, fail)
    expect(loadPending()).toHaveLength(0)
  })
})

describe("mergeActiveMatches", () => {
  const m = (id: string, over: Partial<ActiveMatch> = {}): ActiveMatch => ({
    id,
    date: "2026-12-14",
    caji_value: 2000,
    player_count: 4,
    tournament_id: "t",
    is_casual: false,
    players: [],
    created_at: "",
    updated_at: "",
    ...over,
  })
  it("lo del celular reemplaza a la del servidor y suma las nuevas que correspondan", () => {
    const local = {
      a: { match: m("a", { caji_value: 3000 }), isNew: false, dirty: true, register: false },
      b: { match: m("b"), isNew: true, dirty: true, register: true },
      c: { match: m("c", { is_casual: true, tournament_id: null }), isNew: true, dirty: true, register: false },
    }
    const out = mergeActiveMatches([m("a"), m("z")], local, (x) => !x.is_casual)
    expect(out.map((x) => [x.id, x.offline])).toEqual([
      ["b", "registrar"],
      ["a", "sin-subir"],
      ["z", undefined],
    ])
    expect(out[1].caji_value).toBe(3000)
  })
})

describe("manos de la Mesa de práctica", () => {
  it("esperan en la misma cola y se mandan solo las de quien entró", async () => {
    const hand = (id: string, playerId: string) => ({
      id, playerId, kind: "luz" as const, game: "holdem" as const, deck: "long" as const, players: 5, played: true, raises: 1, calls: 0,
      judgedCalls: 0, badCalls: 0, judgedFolds: 0, badFolds: 0, localDate: "2026-12-29",
    })
    enqueue({ kind: "mesa", input: hand(P, P) })
    enqueue({ kind: "mesa", input: hand(Q, Q) })
    expect(pendingFor("mesa", P)).toHaveLength(1)
    expect(await flushPending(P, async () => {})).toBe(1)
    expect(pendingFor("mesa", P)).toHaveLength(0)
    expect(pendingFor("mesa", Q)).toHaveLength(1)
  })

  it("suman a la meta con tope y a la racha de días, sin tocar los aciertos", () => {
    const hand = (over: Partial<Parameters<typeof withPendingHands>[1][number]> = {}) => ({
      id: P, playerId: P, kind: "luz" as const, game: "holdem" as const, deck: "long" as const, players: 5, played: true, raises: 1, calls: 0,
      judgedCalls: 0, badCalls: 0, judgedFolds: 0, badFolds: 0, localDate: "2026-12-29", ...over,
    })
    // No entró, y todos pasaron: no cuentan. Se fue ante una apuesta: cuenta.
    const none = [hand({ played: false }), hand({ played: null })]
    expect(withPendingHands(null, none, "2026-12-29")).toBeNull()
    const base = withPendingHands(withPendingTraining(null, [answer({ localDate: "2026-12-29" })], "2026-12-29"),
      [...none, hand(), hand({ played: false, judgedFolds: 1 }), hand({ localDate: "2026-12-28" })], "2026-12-29")!
    expect(base.handsToday).toBe(2)
    expect(goalPoints(base)).toBe(3)
    expect(base.days).toEqual(["2026-12-29", "2026-12-28"])
    expect(base.byDrill.potOdds).toEqual({ right: 1, total: 1 })
    expect(goalPoints(withPendingHands(base, Array.from({ length: 30 }, () => hand()), "2026-12-29")!)).toBe(1 + TABLE_GOAL_MAX)
    // Una respuesta sin subir no borra las manos.
    expect(withPendingTraining(base, [answer()], "2026-12-14")!.handsToday).toBe(2)
  })
})
