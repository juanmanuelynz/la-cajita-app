import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

/** AudioContext de mentira: `stuck` no reanuda nunca (iOS después de una llamada); `frozen` dice que anda con el reloj parado. */
const made: FakeContext[] = []
let next: "ok" | "stuck" | "frozen" = "ok"
class FakeContext {
  state = "suspended"
  mode = next
  played = 0
  closed = false
  onstatechange: (() => void) | null = null
  since = 0
  destination = {}
  constructor() {
    made.push(this)
  }
  get currentTime() {
    return this.state === "running" && this.mode !== "frozen" ? (Date.now() - this.since) / 1000 : 0
  }
  resume() {
    if (this.mode === "stuck") return new Promise<void>(() => {})
    this.state = "running"
    this.since = Date.now() - 1
    return Promise.resolve()
  }
  close() {
    this.closed = true
    this.state = "closed"
    return Promise.resolve()
  }
  createBuffer() {
    return { silent: true }
  }
  createGain() {
    return { gain: { value: 1 }, connect: (x: unknown) => x }
  }
  createBufferSource() {
    const node = { buffer: null as unknown, connect: (x: unknown) => x, start: () => void ((node.buffer as { silent?: boolean }).silent || this.played++) }
    return node
  }
}

const doc = { visibilityState: "visible", addEventListener: (t: string, h: (e: Event) => void) => void (handlers[t] = h) }
const show = (v: "visible" | "hidden") => {
  doc.visibilityState = v
  handlers.visibilitychange({ type: "visibilitychange" } as Event)
}
const handlers: Record<string, (e: Event) => void> = {}
const tap = async () => {
  for (const type of ["pointerdown", "touchend", "click"]) handlers[type]({ type } as Event)
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
let fetchFile: () => Promise<unknown>

async function app() {
  vi.resetModules()
  return import("../lib/sounds")
}

beforeEach(() => {
  vi.useFakeTimers()
  made.length = 0
  next = "ok"
  fetchFile = () => Promise.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })
  vi.stubGlobal("window", { AudioContext: FakeContext, addEventListener: (t: string, h: (e: Event) => void) => (handlers[t] = h) })
  doc.visibilityState = "visible"
  vi.stubGlobal("document", doc)
  vi.stubGlobal("navigator", {})
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} })
  vi.stubGlobal("fetch", vi.fn(() => fetchFile()))
  vi.stubGlobal("OfflineAudioContext", class { decodeAudioData = async () => ({}) })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe("El sonido se recupera solo", () => {
  it("andando bien, se usa siempre el mismo motor", async () => {
    const { playSound } = await app()
    for (let i = 0; i < 4; i++) {
      await tap()
      playSound("chipsBurst")
      await wait(1000)
    }
    expect(made).toHaveLength(1)
    expect(made[0].played).toBe(4)
  })
  for (const bad of ["stuck", "frozen"] as const)
    it(`si se traba (${bad}), el toque siguiente arma uno nuevo y suena`, async () => {
      next = bad
      const { playSound } = await app()
      await tap()
      await wait(1000)
      next = "ok"
      await tap()
      playSound("chipsBurst")
      await wait(100)
      expect(made).toHaveLength(2)
      expect(made[0].closed).toBe(true)
      expect(made[1].played).toBe(1)
    })
  it("si al abrir arranca lento pero despierta solo, no se rehace", async () => {
    next = "stuck"
    await app()
    await tap()
    await wait(1000)
    made[0].mode = "ok"
    await made[0].resume()
    await wait(200)
    await tap()
    expect(made).toHaveLength(1)
  })
  it("los archivos se cargan al abrir, sin esperar el primer toque", async () => {
    await app()
    await wait(500)
    expect(fetch).toHaveBeenCalled()
    expect(made).toHaveLength(0)
  })
  it("al salir y volver se arma uno nuevo, aunque el viejo parezca andar bien", async () => {
    const { playSound } = await app()
    await tap()
    await wait(1000)
    show("hidden")
    expect(made[0].closed).toBe(true)
    playSound("chipsBurst") // un bot que juega con la app cerrada
    await wait(1000)
    expect(made).toHaveLength(1)
    show("visible")
    await tap()
    playSound("chipsBurst")
    await wait(100)
    expect(made).toHaveLength(2)
    expect(made[0].played).toBe(0)
    expect(made[1].played).toBe(1)
  })
  it("una llamada sin salir de la app también lo rehace", async () => {
    const { playSound } = await app()
    await tap()
    made[0].state = "interrupted"
    made[0].onstatechange?.()
    await tap()
    playSound("chipsBurst")
    await wait(100)
    expect(made).toHaveLength(2)
    expect(made[1].played).toBe(1)
  })
  it("una carga que se cuelga se vuelve a intentar", async () => {
    fetchFile = () => new Promise(() => {})
    const { playSound } = await app()
    await tap()
    playSound("chipsBurst")
    await wait(9000)
    fetchFile = () => Promise.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) })
    playSound("chipsBurst")
    await wait(100)
    expect(made[0].played).toBe(1)
  })
})
