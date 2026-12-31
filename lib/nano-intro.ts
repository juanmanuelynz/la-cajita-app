// Intro de Nano: cuando se sienta a la Mesa de práctica, como la entrada del
// jefe en una máquina de los 80/90. 256 puntos de ancho y todo en función del
// tiempo `t` (segundos). El dibujo está en public/nano-intro-5.png y las partes
// en nano-intro-atlas.json: se generaron fuera del repo a partir de una foto
// que no se publica. La música es propia: no copia la de ningún juego.
// La muestra components/training/nano-intro.tsx.

import ATLAS from "./nano-intro-atlas.json"

export const INTRO_WIDTH = 256
const W = INTRO_WIDTH
const F: Record<string, string> = {
  A: "0E11111F111111",
  B: "1E11111E11111E",
  C: "0E11101010110E",
  D: "1E11111111111E",
  E: "1F10101E10101F",
  F: "1F10101E101010",
  G: "0E11101711110F",
  H: "1111111F111111",
  I: "0E04040404040E",
  J: "0702020202120C",
  K: "11121418141211",
  L: "1010101010101F",
  M: "111B1515111111",
  N: "11191915131311",
  O: "0E11111111110E",
  P: "1E11111E101010",
  Q: "0E11111115120D",
  R: "1E11111E141211",
  S: "0F10100E01011E",
  T: "1F040404040404",
  U: "1111111111110E",
  V: "11111111110A04",
  W: "11111115151B11",
  X: "11110A040A1111",
  Y: "11110A04040404",
  Z: "1F01020408101F",
  ".": "00000000000C0C",
  "3": "1F02040201110E",
  "!": "04040404040004",
  "¡": "04000404040404",
  ",": "0000000C0C0408",
  " ": "00000000000000",
}
const ACC: Record<string, string> = { Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U" }
/** Letra de 5×7 píxeles, dibujada punto por punto. */
function text(c: CanvasRenderingContext2D, s: string, x: number | "c", y: number, col: string, k = 1, sh: string | null = "#100a12") {
  if (x === "c") x = Math.round((W - (s.length * 6 - 1) * k) / 2)
  const layers: [number, number, string][] = sh
    ? [
        [k, k, sh],
        [0, 0, col],
      ]
    : [[0, 0, col]]
  const x0 = x
  for (const [dx, dy, cc] of layers) {
    c.fillStyle = cc
    ;[...s].forEach((ch, i) => {
      const b = ACC[ch] || ch,
        g = F[b]
      if (!g) return
      const top = ACC[ch]
      for (let r = 0; r < 7; r++) {
        const v = parseInt(g.slice(r * 2, r * 2 + 2), 16)
        for (let q = 0; q < 5; q++) if (v & (16 >> q)) c.fillRect(x0 + dx + (i * 6 + q) * k, y + dy + r * k, k, k)
      }
      if (top) {
        c.fillRect(x0 + dx + (i * 6 + 3) * k, y + dy - 2 * k, k, k)
        c.fillRect(x0 + dx + (i * 6 + 2) * k, y + dy - k, k, k)
      }
    })
  }
}
const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)),
  seg = (t: number, a: number, b: number) => cl((t - a) / (b - a))
let tmp: HTMLCanvasElement | undefined
/** Momentos de la intro, en segundos. */
export const T = {
  sign: 1.5,
  room: 7.7,
  door: 8.2,
  walk: 8.7,
  sit: 11.7,
  lamp: 12.6,
  arms: 13.7,
  look: 14.7,
  eyes: 15.8,
  back: 17.5,
  push: 18.5,
  logo: 19.0,
  ready: 21.5,
}
/** Los tiempos de la apertura, contados desde que cae el letrero (los usan el dibujo y el sonido). */
const OPEN = {
  letters: 0.45,
  letter: 0.06,
  cards: 1.4,
  cardGap: 0.25,
  cardTime: 0.5,
  arrives: 2.85,
  title1: 3.2,
  title2: 3.75,
}
const WK = 14
const RAMP = [
  [4, 14, 10],
  [14, 42, 30],
  [34, 84, 58],
  [92, 150, 98],
  [206, 232, 170],
]
const LUT = new Uint8Array(768)
for (let i = 0; i < 768; i++) {
  const v = Math.min(4, (Math.pow(i / 765, 0.8) * 5.2) | 0)
  LUT[i] = v
}
const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
/** Un solo tono fuera de un círculo de radio `r` (con borde tramado); dentro, el color. */
function mono(c: CanvasRenderingContext2D, H: number, r: number, cx: number, cy: number) {
  const im = c.getImageData(0, 0, W, H),
    d = new Uint32Array(im.data.buffer),
    pal = RAMP.map(([a, b, e]) => ((255 << 24) | (e << 16) | (b << 8) | a) >>> 0)
  for (let y = 0, k = 0; y < H; y++)
    for (let x = 0; x < W; x++, k++) {
      if (r > 0) {
        const q = Math.hypot(x - cx, (y - cy) * 0.85) + BAY[(y & 3) * 4 + (x & 3)] * 2.2
        if (q < r) continue
      }
      const p = d[k]
      d[k] = pal[LUT[(p & 255) + ((p >> 8) & 255) + ((p >> 16) & 255)]]
    }
  c.putImageData(im, 0, 0)
}
const DARK = "#040e0a"
const GREENS = ["#0e2a1e", "#22543a", "#5c9662", "#cee8aa", "#f2fadc"]
/** Un 3 que llega girando y se da vuelta. `q`: 0 (sale) a 1 (en su lugar, boca arriba). */
function three(c: CanvasRenderingContext2D, img: CanvasImageSource, i: number, x: number, y: number, q: number) {
  const flip = q < 0.6 ? 1 : Math.abs(1 - (q - 0.6) / 0.2),
    front = q > 0.8,
    w = Math.max(2, Math.round(50 * flip)),
    h = 72,
    l = Math.round(x - w / 2)
  c.fillStyle = DARK
  c.fillRect(l + 3, y + 4, w, h)
  c.fillRect(l - 1, y + 1, w + 2, h - 2)
  c.fillRect(l + 1, y - 1, w - 2, h + 2)
  c.fillStyle = GREENS[4]
  c.fillRect(l, y + 1, w, h - 2)
  if (!front) {
    c.fillStyle = GREENS[1]
    c.fillRect(l + 3, y + 4, w - 6, h - 8)
    const [px, py, pw, ph] = ATLAS.h3
    c.drawImage(img, px, py, pw, ph, Math.round(x - (pw * flip) / 2), y + 16, Math.max(1, Math.round(pw * flip)), ph)
  } else {
    const [px, py, pw, ph] = ATLAS[(["c0", "c1", "c2", "c3"] as const)[i]]
    c.drawImage(img, px, py, pw, ph, l, y, w, h)
  }
}

/** Apertura: el letrero de un salón de póker de los 80, los cuatro 3 y a quién se viene. */
function drawAttention(c: CanvasRenderingContext2D, now: number, H: number, f: number, img: CanvasImageSource) {
  // primero la hoja sola; `t` cuenta desde que cae el letrero
  const t = now - T.sign
  // rayos que giran desde el centro
  const cy = Math.round(H * 0.45)
  for (let y = 0; y < H; y += 2)
    for (let x = 0; x < W; x += 2) {
      const a = Math.atan2(y - cy, x - 128) / Math.PI + now * 0.06,
        near = 1 - Math.hypot(x - 128, y - cy) / 330
      if ((((a * 9) % 1) + 1) % 1 < 0.5 && near * 16 > BAY[((y >> 1) & 3) * 4 + ((x >> 1) & 3)]) {
        c.fillStyle = GREENS[0]
        c.fillRect(x, y, 2, 2)
      }
    }
  const leaf = (n: "h1" | "h2" | "h4" | "h5", x: number, y: number, k = 1) => {
    const [px, py, w, h] = ATLAS[n]
    c.drawImage(img, px, py, w, h, Math.round(x - (w * k) / 2), Math.round(y - (h * k) / 2), Math.round(w * k), Math.round(h * k))
  }
  // hojitas que caen meciéndose
  for (let i = 0; i < 14; i++) {
    const far = i % 2 === 0,
      y = ((i * 89 + now * (far ? 26 : 48)) % (H + 40)) - 20
    leaf(far ? "h5" : "h4", ((i * 67) % W) + Math.sin(now * 1.6 + i) * 9, y)
  }
  // la hoja: crece a los saltos, brilla y queda de fondo cuando cae el letrero
  if (t > 0.33) leaf("h2", 128, cy + 8)
  else if (now > 0.08) {
    leaf("h1", 128, cy, Math.min(1, Math.ceil(seg(now, 0.08, 0.38) * 5) / 5))
    if (now > 0.38 && now < 0.42) {
      c.fillStyle = "rgba(242,250,220,.3)"
      c.fillRect(0, 0, W, H)
    }
  }
  // letrero: baja, rebota y se prenden las letras
  const q = seg(t, 0.05, 0.35),
    top = Math.round(H * 0.11) - 4 - Math.round((1 - q * q) * 150) - (t > 0.35 && t < 0.45 ? 4 : 0),
    bx = 8,
    bw = W - 16,
    bh = 64
  c.fillStyle = GREENS[1]
  for (const x of [52, 202]) c.fillRect(x, 0, 2, Math.max(0, top))
  c.fillStyle = DARK
  c.fillRect(bx - 2, top - 2, bw + 4, bh + 8)
  c.fillStyle = GREENS[2]
  c.fillRect(bx, top, bw, bh)
  c.fillStyle = GREENS[1]
  c.fillRect(bx + 1, top + 1, bw - 2, bh - 2)
  c.fillStyle = DARK
  c.fillRect(bx + 11, top + 11, bw - 22, bh - 22)
  // lamparitas que corren
  const bulbs: [number, number][] = []
  for (let i = 0; i < 24; i++) bulbs.push([bx + 5 + i * 10, top + 5])
  for (let i = 1; i < 6; i++) bulbs.push([bx + bw - 5, top + 5 + i * 9])
  for (let i = 23; i >= 0; i--) bulbs.push([bx + 5 + i * 10, top + bh - 5])
  for (let i = 5; i > 0; i--) bulbs.push([bx + 5, top + 5 + i * 9])
  bulbs.forEach(([x, y], i) => {
    const on = (i + (f >> 3)) % 3 === 0
    c.fillStyle = on ? GREENS[4] : GREENS[2]
    c.fillRect(x - 2, y - 1, 4, 2)
    c.fillRect(x - 1, y - 2, 2, 4)
    if (on) {
      c.fillStyle = GREENS[3]
      for (const [dx, dy] of [
        [-3, 0],
        [2, 0],
        [0, -3],
        [0, 2],
      ])
        c.fillRect(x + dx, y + dy, 1, 1)
    }
  })
  const word = "¡ATENCIÓN!",
    lit = Math.floor((t - OPEN.letters) / OPEN.letter)
  for (let i = 0; i < word.length; i++) {
    const on = i <= lit && (t < 1.15 || (f >> 4) % 4 !== 3)
    text(c, word[i], 39 + i * 18, top + 23, on ? GREENS[4] : GREENS[0], 3, on ? GREENS[1] : null)
  }
  // los 3, de a uno y desde los costados
  const cardY = Math.round(H * 0.3) - 2
  for (let i = 0; i < 4; i++) {
    const p = seg(t, OPEN.cards + i * OPEN.cardGap, OPEN.cards + i * OPEN.cardGap + OPEN.cardTime)
    if (p <= 0) continue
    const go = 1 - (1 - seg(p, 0, 0.6)) ** 2,
      x = 41 + i * 58
    three(c, img, i, Math.round((i < 2 ? -40 : W + 40) * (1 - go) + x * go), cardY + (i === 0 || i === 3 ? 6 : 0), p)
  }
  // las fichas suben al pie
  const pile = ATLAS.pilas
  c.drawImage(img, pile[0], pile[1], pile[2], pile[3], 0, H - Math.round((pile[3] - 6) * (1 - (1 - seg(t, 0.3, 0.8)) ** 2)), pile[2], pile[3])
  // a quién se viene: dos golpes
  const y0 = cardY + 92
  if (t > OPEN.arrives) {
    text(c, "LLEGA", "c", y0, GREENS[3], 2, DARK)
    const line = (part: "t1" | "t2", at: number, y: number) => {
      if (t < at) return
      const [px, py, w, h] = ATLAS[part],
        k = 1 + Math.round((1 - seg(t, at, at + 0.1)) * 2)
      c.drawImage(img, px, py, w, h, Math.round((W - w * k) / 2), Math.round(y + (h * (1 - k)) / 2), w * k, h * k)
    }
    line("t1", OPEN.title1, y0 + 19)
    line("t2", OPEN.title2, y0 + 84)
  }
  if ([OPEN.title1, OPEN.title2].some((at) => t > at + 0.09 && t < at + 0.13)) {
    c.fillStyle = "rgba(242,250,220,.35)"
    c.fillRect(0, 0, W, H)
  }
  // se cierra como un telón
  const shut = Math.round((H / 2) * seg(now, T.room - 0.2, T.room - 0.02))
  c.fillStyle = DARK
  c.fillRect(0, 0, W, shut)
  c.fillRect(0, H - shut, W, shut)
}

/** `prompt`: el "Tocá para jugar" del final (no va si abajo hay botones). */
export function drawIntro(c: CanvasRenderingContext2D, t: number, H: number, img: CanvasImageSource, prompt = true) {
  const P: Record<string, number[]> = ATLAS
  /** Una pieza del dibujo en su lugar. */
  const D = (n: string, x: number, y: number) => {
    const p = P[n]
    c.drawImage(img, p[0], p[1], p[2], p[3], Math.round(x), Math.round(y), p[2], p[3])
  }
  c.imageSmoothingEnabled = false
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.globalAlpha = 1
  c.fillStyle = "#08100c"
  c.fillRect(0, 0, W, H)
  const f = Math.floor(t * 60),
    mid = H >> 1
  if (t < T.room) return drawAttention(c, t, H, f, img)
  if (t >= T.eyes && t < T.back) {
    const a = t - T.eyes,
      o = t > T.back - 0.15 ? 1 - seg(t, T.back - 0.15, T.back) : seg(a, 0, 0.12),
      hh = Math.round(48 * o)
    c.fillStyle = "#0a2018"
    c.fillRect(0, 0, W, H)
    for (let i = 0; i < 60; i++) {
      const y = (i * 37) % H,
        l = 40 + ((i * 53) % 110),
        s = 7 + ((i * 7) % 9),
        x = W + 60 - ((f * s + i * 71) % (W + 220))
      c.fillStyle = i % 4 === 0 ? "#c8902c" : i % 2 ? "#1a6444" : "#12452f"
      c.fillRect(x, y, l, i % 5 ? 1 : 2)
    }
    c.fillStyle = "#f0c050"
    c.fillRect(0, mid - hh - 4, W, 2)
    c.fillRect(0, mid + hh + 2, W, 2)
    c.save()
    c.beginPath()
    c.rect(0, mid - hh, W, hh * 2)
    c.clip()
    c.fillStyle = "#1a422e"
    c.fillRect(0, mid - hh, W, hh * 2)
    D(a < 0.62 ? "eyes0" : "eyes1", Math.round((1 - seg(a, 0, 0.16)) * 150), mid - 48)
    if (a < 0.18 && f % 4 < 2) {
      c.fillStyle = "#fffbe0"
      c.fillRect(0, mid - hh, W, hh * 2)
    }
    if (a > 0.8 && a < 1.04) {
      const k = a - 0.8,
        x = 189,
        y = mid + 6,
        r = Math.round((k < 0.12 ? k : 0.24 - k) * 220)
      c.fillStyle = "#fff"
      c.fillRect(x - r, y, r * 2 + 1, 1)
      c.fillRect(x, y - r, 1, r * 2 + 1)
      c.fillRect(x - 2, y - 2, 5, 5)
    }
    c.restore()
    return
  }
  const yT = Math.min(Math.round(H * 0.53), H - 226),
    color = t >= T.lamp + 0.27,
    flick = (t >= T.lamp && t < T.lamp + 0.09) || (t >= T.lamp + 0.16 && t < T.lamp + 0.22),
    lit = color || flick
  let sh = 0
  for (const [k, d, n] of [
    [T.sit + 0.24, 0.2, 2],
    [T.logo + 0.14, 0.3, 4],
  ])
    if (t >= k && t < k + d) sh = (f >> 1) % 2 ? n : -n
  c.setTransform(1, 0, 0, 1, 0, sh)
  // pared hasta arriba
  const ry = yT - 262
  D(t >= T.door ? "room1" : "room0", 0, ry)
  if (ry > 0) {
    const p = P.room0
    for (let y = ry; y > -20; y -= 60) c.drawImage(img, p[0], p[1], W, 60, 0, y - 60, W, 60)
    c.fillStyle = "rgba(6,14,10,.45)"
    c.fillRect(0, -20, W, ry + 20)
  }
  const gasp = (t > T.door + 0.1 && t < T.walk + 1.2) || (t > T.logo && t < T.logo + 1)
  const w = (t - T.walk) / (T.sit - T.walk),
    wi = Math.min(WK - 1, Math.floor(w * WK))
  // la gente de los costados va delante de él al principio
  const walk =
    w >= 0 && w < 1
      ? () => {
          const p = P["w" + wi],
            k = wi / (WK - 1),
            q = p[2],
            kk = (0.105 * Math.pow(0.92 / 0.105, k) - 0.105) / 0.815
          const x = 128 - q / 2 + (wi % 2 ? 0 : wi % 4 < 2 ? -1 : 1) * (1 + k * 3),
            y = yT - 129 + (-206 + 129) * kk + (wi % 2 ? -1 - k * 3 : 0)
          c.drawImage(img, p[0], p[1], p[2], p[3], Math.round(x), Math.round(y), p[2], p[3])
        }
      : null
  if (walk && wi < 8) walk()
  D(gasp ? "crowd1" : "crowd0", 0, yT - 122 + (!gasp && (f >> 5) % 2 ? 1 : 0))
  if (walk && wi >= 8) walk()
  // sentado
  const si = seg(t, T.sit, T.sit + 0.24),
    by = yT - 200 - 24 * (1 - si * si) + (si >= 1 && t < T.sit + 0.38 ? 2 : 0),
    bre = t > T.arms + 0.4 && f % 170 < 85 ? 1 : 0
  let face = "open"
  if (t < T.lamp + 0.65 || (t >= T.look + 0.1 && t < T.eyes)) face = "down"
  else if (t >= T.back && t < T.logo) face = "brow"
  else if (t >= T.logo && t < T.ready) face = "grin"
  if (face === "open" && (f % 190 < 7 || (f % 430 > 200 && f % 430 < 207))) face = "shut"
  if (lit) {
    c.save()
    for (let r = 0; r < 190; r++) {
      const hw = 42 + r * 0.62
      c.fillStyle = r % 2 ? "rgba(255,232,150,.12)" : "rgba(255,232,150,.07)"
      c.fillRect(Math.round(128 - hw), yT - 188 + r, Math.round(hw * 2), 1)
    }
    c.restore()
  }
  if (w >= 1) D("b_" + face, 0, by + bre)
  // los brazos cuelgan de los hombros; suben por detrás del borde y se apoyan por delante
  const AT = T.arms + 0.625,
    ai = Math.max(0, Math.min(4, Math.floor((t - T.arms) * 8))),
    ay = yT - 59 + (by - yT + 200)
  if (w >= 1 && t < AT && ai <= 2) D("in" + ai, 0, ay)
  D("table", 0, yT)
  // brazos y manos
  let a = "a_0"
  if (t >= T.look && t < T.eyes) a = t < T.look + 0.12 ? "a_l1" : "a_l2"
  else if (t >= T.back && t < T.push) a = ["a_0", "a_r1", "a_r2", "a_r1"][(f >> 3) % 4]
  else if (t >= T.push) a = t < T.push + 0.12 ? "a_p1" : "a_p2"
  if (w >= 1 && t < AT) D("chips", 0, yT - 59)
  if (t >= AT) D(a, 0, yT - 59 + bre)
  else if (w >= 1 && ai > 2) D("in" + ai, 0, ay)
  if (!lit) {
    c.fillStyle = "rgba(2,8,6,.45)"
    c.fillRect(0, yT + (w >= 1 ? -262 : 26), W, H + 262)
  }
  const sw = t < T.sit + 0.2 ? 0 : Math.round(Math.sin(t * 3) * 2 * Math.max(0, 1 - (t - T.sit) / 2.5)),
    ly = Math.max(-30, yT - 246)
  c.fillStyle = "#786032"
  c.fillRect(127 + sw, -20, 2, ly + 22)
  D(lit ? "lamp1" : "lamp0", 53 + sw, ly)
  if (t >= T.lamp + 0.27 && t < T.lamp + 0.32) {
    c.fillStyle = "rgba(255,250,220,.7)"
    c.fillRect(0, -8, W, H + 16)
  }
  c.setTransform(1, 0, 0, 1, 0, 0)
  const R = color ? ((t - T.lamp - 0.27) / 0.75) * 620 : 0
  if (R < 600) mono(c, H, R, 128, ly + 50)
  c.setTransform(1, 0, 0, 1, 0, sh)
  const ny = yT + 100
  if (t >= T.logo) {
    const p = P.logo,
      q = seg(t, T.logo, T.logo + 0.14),
      k = 1 + Math.round((1 - q) * 3),
      lw = p[2] * k,
      lh = p[3] * k
    c.drawImage(img, p[0], p[1], p[2], p[3], Math.round((W - lw) / 2), Math.round(ny + p[3] / 2 - lh / 2), lw, lh)
    if (q >= 1 && t < T.logo + 0.19) {
      c.fillStyle = "rgba(255,250,220,.85)"
      c.fillRect(0, -8, W, H + 16)
    }
    const g = (t - T.logo - 0.6) % 3.2
    if (g > 0 && g < 0.4) {
      const x0 = Math.round((W - p[2]) / 2 - 10 + (g / 0.4) * (p[2] + 20))
      tmp ??= document.createElement("canvas")
      tmp.width = p[2]
      tmp.height = p[3]
      const k2 = tmp.getContext("2d")!
      k2.drawImage(img, p[0], p[1], p[2], p[3], 0, 0, p[2], p[3])
      k2.globalCompositeOperation = "source-in"
      k2.fillStyle = "#fff"
      const lx = x0 - Math.round((W - p[2]) / 2)
      k2.save()
      k2.beginPath()
      k2.moveTo(lx + 16, 0)
      k2.lineTo(lx + 26, 0)
      k2.lineTo(lx + 10, p[3])
      k2.lineTo(lx, p[3])
      k2.clip()
      k2.fillRect(0, 0, p[2], p[3])
      k2.restore()
      c.save()
      c.beginPath()
      c.moveTo(x0 + 16, ny)
      c.lineTo(x0 + 26, ny)
      c.lineTo(x0 + 10, ny + p[3])
      c.lineTo(x0, ny + p[3])
      c.clip()
      c.globalAlpha = 0.65
      c.drawImage(tmp, Math.round((W - p[2]) / 2), ny)
      c.restore()
    }
    if (t > T.logo + 0.3) {
      const u = seg(t, T.logo + 0.3, T.logo + 0.42),
        hw = Math.round(76 * u),
        y = ny + 66
      c.fillStyle = "#0e0908"
      c.fillRect(128 - hw - 1, y - 1, hw * 2 + 2, 17)
      c.fillStyle = "#a82822"
      c.fillRect(128 - hw, y, hw * 2, 15)
      c.fillStyle = "#f0c050"
      c.fillRect(128 - hw, y, hw * 2, 1)
      c.fillRect(128 - hw, y + 14, hw * 2, 1)
      if (u >= 1) text(c, "EL AMO DE LOS 3", "c", y + 4, "#fff6d6")
    }
  }
  if (prompt && t > T.ready && (f >> 5) % 2) text(c, "TOCÁ PARA JUGAR", "c", ny + 92, "#f0c050")
}
// ── Sonido: ondas cuadradas y ruido, como un chip de los 80/90 ──
/** Programa toda la música y los efectos desde `t0`; la música termina en el segundo `end`. */
export function playIntroSound(a: BaseAudioContext, t0: number, out: AudioNode, end: number) {
  const g0 = a.createGain()
  const cp = a.createDynamicsCompressor()
  cp.threshold.value = -14
  cp.ratio.value = 6
  cp.attack.value = 0.003
  cp.release.value = 0.12
  g0.gain.value = 0.34
  g0.connect(cp)
  cp.connect(out)
  const nb = a.createBuffer(1, a.sampleRate, a.sampleRate),
    nd = nb.getChannelData(0)
  let h = 1
  for (let i = 0, s = 7; i < nd.length; i++) {
    if (i % 3 === 0) {
      s = (s * 16807) % 2147483647
      h = s / 1073741823 - 1
    }
    nd[i] = h
  }
  const note = (t: number, f: number, d: number, v = 0.5, type: OscillatorType = "square", f2?: number) => {
    const o = a.createOscillator(),
      g = a.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t0 + t)
    if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + t + d)
    g.gain.setValueAtTime(v, t0 + t)
    g.gain.setValueAtTime(v, t0 + t + d * 0.6)
    g.gain.linearRampToValueAtTime(0, t0 + t + d)
    o.connect(g).connect(g0)
    o.start(t0 + t)
    o.stop(t0 + t + d + 0.02)
  }
  const noise = (t: number, d: number, v: number, f: number, f2?: number) => {
    const s = a.createBufferSource(),
      b = a.createBiquadFilter(),
      g = a.createGain()
    s.buffer = nb
    b.type = "lowpass"
    b.frequency.setValueAtTime(f, t0 + t)
    b.frequency.exponentialRampToValueAtTime(f2 || f, t0 + t + d)
    g.gain.setValueAtTime(v, t0 + t)
    g.gain.linearRampToValueAtTime(0, t0 + t + d)
    s.connect(b).connect(g).connect(g0)
    s.start(t0 + t)
    s.stop(t0 + t + d)
  }
  // la hoja: sube en cinco saltos y estalla en un acorde
  for (let i = 0; i < 5; i++) note(0.08 + i * 0.06, [294, 349, 440, 587, 698][i], 0.06, 0.24)
  for (const n of [147, 440, 587, 880]) note(0.38, n, 1.05, 0.15, "triangle")
  noise(0.38, 0.35, 0.5, 7000, 800)
  // apertura: el letrero que cae, las letras que se prenden, los 3 y los dos golpes
  const A = T.sign
  noise(A + 0.33, 0.12, 1, 1400, 200)
  for (let i = 0; i < 10; i++) note(A + OPEN.letters + i * OPEN.letter, i % 2 ? 1175 : 880, 0.035, 0.22)
  for (let i = 0; i < 4; i++) {
    const at = A + OPEN.cards + i * OPEN.cardGap
    noise(at, 0.07, 0.6, 6000)
    note(at + OPEN.cardTime * 0.8, [587, 698, 880, 1175][i], 0.12, 0.28)
  }
  for (const [at, f] of [
    [A + OPEN.title1 + 0.07, 73],
    [A + OPEN.title2 + 0.07, 73],
  ]) {
    note(at, f * 2.4, 0.3, 0.8, "square", f * 0.6)
    noise(at, 0.25, 1.2, 3000, 100)
    for (const n of [294, 440, 587]) note(at, n, 0.22, 0.16)
  }
  for (let i = 0; i < 12; i++) noise(T.room - 0.65 + i * 0.05, 0.04, 0.12 + i * 0.045, 4000, 900)
  note(T.door, 196, 0.5, 0.12, "sawtooth", 330)
  noise(T.door, 0.4, 0.4, 1400, 300)
  for (let i = 0; i < 7; i++) noise(T.walk + 0.12 + (i * (T.sit - T.walk)) / 7, 0.11, 0.55 + i * 0.09, 420, 90)
  // Tema propio, arcade de los 80: re menor, Dm-Bb-C-Dm/A7, bajo saltando en octavas, acordes
  // arpegiados rápido (como los chips de pocas voces) y melodía con onda de pulso. S = una semicorchea.
  const S = 0.11,
    HZ = (n: number) => 440 * 2 ** ((n - 69) / 12)
  const N = 24,
    re = new Float32Array(N),
    im = new Float32Array(N)
  for (let n = 1; n < N; n++) im[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25)
  const pulse = a.createPeriodicWave(re, im)
  const tone = (t: number, n: number, d: number, v: number, vib = false) => {
    const o = a.createOscillator(),
      g = a.createGain(),
      f = HZ(n)
    o.setPeriodicWave(pulse)
    o.frequency.setValueAtTime(f, t0 + t)
    if (vib && d > 0.25) for (let k = 0, x = 0.15; x < d; x += 0.03, k++) o.frequency.setValueAtTime(f * (k % 2 ? 1.008 : 0.993), t0 + t + x)
    g.gain.setValueAtTime(v, t0 + t)
    g.gain.linearRampToValueAtTime(v * 0.55, t0 + t + d * 0.8)
    g.gain.linearRampToValueAtTime(0, t0 + t + d)
    o.connect(g).connect(g0)
    o.start(t0 + t)
    o.stop(t0 + t + d + 0.02)
  }
  const ROOT = [38, 34, 36, 38],
    CHORD = [
      [62, 65, 69, 74],
      [62, 65, 70, 74],
      [60, 64, 67, 72],
      [62, 65, 69, 74],
    ],
    TURN = [61, 64, 67, 69]
  const LEAD = [74, 0, 77, 0, 81, 0, 79, 77, 77, 0, 0, 74, 70, 0, 74, 0, 76, 0, 79, 0, 84, 0, 82, 79, 81, 0, 0, 0, 0, 0, 73, 76]
  const groove = (from: number, to: number, { lead = 0, arp = 0.1, bass = 0.42, drums = true } = {}) => {
    for (let k = 0; from + k * S < to - 0.05; k++) {
      const t = from + k * S,
        b = (k >> 3) & 3,
        turn = b === 3 && k % 8 >= 4,
        n = LEAD[k % 32]
      note(t, HZ((turn ? 33 : ROOT[b]) + (k % 2 ? 12 : 0)), S * 0.85, bass, "triangle")
      if (arp) for (let q = 0; q < 2; q++) tone(t + (q * S) / 2, (turn ? TURN : CHORD[b])[(k * 2 + q) % 4], S * 0.5, arp)
      if (drums) {
        if (k % 4 === 0) note(t, 160, 0.09, 0.6, "sine", 45)
        if (k % 8 === 4) noise(t, 0.1, 0.55, 4500, 900)
        if (k % 4 === 2) noise(t, 0.03, 0.2, 9000)
      }
      if (lead && n) {
        let d = 1
        while (d < 6 && (k % 32) + d < 32 && !LEAD[(k % 32) + d]) d++
        tone(t, n, S * d * 0.95, lead, true)
      }
    }
  }
  // mientras se lee el título
  groove(A + OPEN.title2 + 0.35, T.room - 0.7, { arp: 0.12 })
  groove(T.walk, T.sit, { arp: 0, drums: false, bass: 0.5 })
  groove(T.lamp + 0.3, T.eyes, { lead: 0.26 })
  groove(T.back, T.logo, { arp: 0.14 })
  groove(T.logo + 1.75, end - 0.5, { lead: 0.28 })
  for (const n of [38, 50, 62, 65, 69, 74]) tone(end - 0.5, n, 0.48, 0.14)
  noise(T.sit + 0.2, 0.22, 1.2, 900, 80)
  noise(T.lamp, 0.05, 0.9, 6000)
  noise(T.lamp + 0.16, 0.05, 0.7, 6000)
  noise(T.lamp + 0.27, 0.08, 1, 7000)
  note(T.lamp + 0.28, 120, 0.7, 0.1, "sawtooth")
  noise(T.eyes, 0.4, 0.9, 400, 7000)
  for (const f of [147, 220, 294, 349]) note(T.eyes + 0.12, f, 0.55, 0.22, "square")
  note(T.eyes + 0.8, 2093, 0.09, 0.25)
  note(T.eyes + 0.89, 2637, 0.2, 0.25)
  noise(T.arms + 0.6, 0.08, 0.5, 700, 90)
  noise(T.look, 0.09, 0.7, 5000)
  noise(T.look + 0.07, 0.09, 0.6, 6500)
  const riffle = Math.floor((T.push - T.back - 0.15) / 0.06)
  for (let i = 0; i < riffle + 8; i++) {
    const t = i < riffle ? T.back + 0.1 + i * 0.06 : T.push + 0.02 + (i - riffle) * 0.035
    note(t, 2400 + ((i * 631) % 1500), 0.03, 0.2)
    noise(t, 0.03, 0.4, 8000)
  }
  noise(T.logo + 0.12, 0.5, 1.6, 3000, 60)
  note(T.logo + 0.12, 180, 0.4, 0.8, "square", 40)
  ;[
    [0, 294],
    [0.12, 294],
    [0.24, 294],
    [0.36, 440],
    [0.6, 392],
    [0.72, 440],
    [0.84, 587],
  ].forEach(([t, f], i) => {
    const d = i === 6 ? 0.6 : i === 3 ? 0.22 : 0.11
    note(T.logo + 0.25 + t, f, d, 0.35)
    note(T.logo + 0.25 + t, f / 2, d, 0.45, "triangle")
  })
}
