"use client"

// Pantalla completa con la intro de Nano (dibujo y música en lib/nano-intro.ts).
// Un toque la saltea; al final espera el toque para jugar.

import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { drawIntro, INTRO_WIDTH, playIntroSound, T } from "@/lib/nano-intro"
import { openSynth } from "@/lib/sounds"

/** Los primeros toques no cuentan: podría ser el doble toque de "Sentarse a jugar". */
const MIN_MS = 500
/** Hasta cuándo sigue la música si nadie toca. */
const MUSIC_END = 26

export function NanoIntro({ onDone }: { onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const openedAt = useRef(0)
  const done = useRef(onDone)
  done.current = onDone
  const [ready, setReady] = useState(false)

  useEffect(() => {
    openedAt.current = performance.now()
    const cv = canvas.current!
    const c = cv.getContext("2d", { willReadFrequently: true })
    let cancelled = false
    let raf = 0
    let timer: ReturnType<typeof setTimeout> | undefined
    let stop = () => {}
    const size = () => {
      cv.width = INTRO_WIDTH
      cv.height = Math.max(420, Math.min(640, Math.round((INTRO_WIDTH * cv.clientHeight) / cv.clientWidth)))
    }
    const img = new Image()
    // Sin el dibujo (primera vez sin señal) no hay intro: a jugar.
    img.onerror = () => !cancelled && done.current()
    img.onload = async () => {
      if (!c) return done.current()
      // Con "reducir movimiento", solo el cuadro final.
      const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      const synth = still ? null : await openSynth()
      if (cancelled) return synth?.stop()
      size()
      if (synth) {
        stop = synth.stop
        playIntroSound(synth.ctx, synth.ctx.currentTime + 0.03, synth.out, MUSIC_END)
      }
      const start = performance.now() - (still ? (T.ready + 0.6) * 1000 : 0)
      timer = setTimeout(() => setReady(true), still ? 0 : T.ready * 1000)
      const frame = () => {
        drawIntro(c, (performance.now() - start) / 1000, cv.height, img)
        if (!still) raf = requestAnimationFrame(frame)
      }
      frame()
    }
    img.src = "/nano-intro.png"
    window.addEventListener("resize", size)
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      clearTimeout(timer)
      window.removeEventListener("resize", size)
      stop()
    }
  }, [])

  return createPortal(
    <button
      type="button"
      autoFocus
      aria-label="Nano, el amo de los 3, se sienta a tu mesa. Tocá para jugar"
      className="fixed inset-0 z-[100] flex touch-none justify-center bg-black outline-none"
      onClick={() => performance.now() - openedAt.current > MIN_MS && onDone()}
    >
      <span className="relative block h-full w-full max-w-[60vh]">
        <canvas ref={canvas} className="block h-full w-full [image-rendering:pixelated]" />
        {/* Las líneas del monitor. */}
        <span className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(0deg,rgb(0_0_0/0.16)_0_1px,transparent_1px_3px)]" />
        {!ready && (
          <span className="absolute inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] text-center text-xs text-white/60">Tocá para saltear</span>
        )}
      </span>
    </button>,
    document.body,
  )
}
