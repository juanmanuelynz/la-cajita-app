import { beforeEach, describe, expect, it, vi } from "vitest"
// vi.mock se sube arriba de los imports: offline-send ve la base de mentira.
import { syncLocalMatches } from "../lib/offline-send"
import { loadLocalMatches, putLocalMatch } from "../lib/offline"

const { calls, state } = vi.hoisted(() => ({ calls: [] as string[], state: { offline: false, registeredBefore: false } }))
vi.mock("../lib/database", () => {
  const net = () => {
    if (state.offline) throw new TypeError("Failed to fetch")
  }
  return {
    createActiveMatch: async (m: { id: string }) => (net(), calls.push(`create:${m.id}`)),
    updateActiveMatch: async (id: string) => (net(), calls.push(`update:${id}`)),
    registerActiveMatch: async (id: string) => {
      net()
      if (state.registeredBefore) throw new Error(`Active match ${id} not found`)
      calls.push(`register:${id}`)
      return { id: `real-${id}` }
    },
    recordTrainingAnswer: async () => {},
    recordTrucoAnswer: async () => {},
  }
})


const match = (id: string) => ({
  id,
  date: "2026-12-14",
  caji_value: 2000,
  player_count: 4,
  tournament_id: null,
  is_casual: true,
  players: [],
  created_at: "",
  updated_at: "",
})

beforeEach(() => {
  calls.length = 0
  state.offline = false
  state.registeredBefore = false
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

describe("syncLocalMatches", () => {
  it("crea, registra y saca del celular la partida registrada sin señal", async () => {
    putLocalMatch({ match: match("m1"), isNew: true, dirty: true, register: true })
    putLocalMatch({ match: match("m2"), isNew: false, dirty: true, register: false })
    expect(await syncLocalMatches()).toEqual(["real-m1"])
    expect(calls).toEqual(["create:m1", "register:m1", "update:m2"])
    expect(loadLocalMatches()).toEqual({})
  })

  it("sin red no toca nada", async () => {
    state.offline = true
    putLocalMatch({ match: match("m1"), isNew: true, dirty: true, register: true })
    expect(await syncLocalMatches()).toEqual([])
    expect(loadLocalMatches().m1).toMatchObject({ isNew: true, register: true })
  })

  it("si ya se había registrado (se cortó justo después), no la vuelve a crear", async () => {
    state.registeredBefore = true
    putLocalMatch({ match: match("m1"), isNew: false, dirty: false, register: true })
    expect(await syncLocalMatches()).toEqual([])
    expect(calls).toEqual([])
    expect(loadLocalMatches()).toEqual({})
  })
})
