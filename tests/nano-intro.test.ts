import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import ATLAS from "../lib/nano-intro-atlas.json"

describe("Intro de Nano", () => {
  it("las partes del dibujo entran en la imagen", () => {
    const png = readFileSync("public/nano-intro-5.png")
    const [w, h] = [png.readUInt32BE(16), png.readUInt32BE(20)]
    for (const [x, y, pw, ph] of Object.values(ATLAS)) {
      expect(x + pw).toBeLessThanOrEqual(w)
      expect(y + ph).toBeLessThanOrEqual(h)
    }
  })
  it("la imagen se puede bajar sin sesión: si no, el service worker guardaría el login en su lugar", () => {
    expect(readFileSync("middleware.ts", "utf8")).toContain("nano-intro-)")
  })
})
