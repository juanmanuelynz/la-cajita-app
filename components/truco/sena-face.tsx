import type { SenaGesture } from "@/lib/truco/senas"
import { cn } from "@/lib/utils"

/**
 * Una cara haciendo una seña del truco. Animada en bucle (cara quieta → seña →
 * quieta; keyframes `sena-*` al final de app/globals.css) o, con `still`, fija
 * en la seña. "Derecha" e "izquierda" son las de quien hace la seña: como la
 * cara te mira, su derecha queda a tu izquierda.
 */
export function SenaFace({
  gesture,
  still,
  className,
}: {
  gesture: SenaGesture | null
  still?: boolean
  className?: string
}) {
  // Cada parte de la cara se mueve solo en su seña.
  const anim = (on: boolean, name: string) => (on ? cn("sena-part", still ? `${name}-still` : name) : undefined)
  const pucker = gesture === "beso"
  const bite = gesture === "labio"
  return (
    <svg viewBox="0 0 100 100" className={cn("size-24", className)} aria-hidden>
      {/* Cabeza */}
      <circle cx="50" cy="52" r="40" className="fill-[#e9c39b] stroke-[#7a5235]" strokeWidth="2.5" />
      {/* Pelo */}
      <path d="M12 46 C14 18 40 8 58 12 C78 15 90 30 88 46 C80 30 62 24 46 26 C32 28 20 34 12 46 Z" className="fill-[#3b2a1e]" />
      {/* Cejas */}
      <g className={anim(gesture === "cejas", "sena-brows")}>
        <path d="M27 37 Q35 32 43 36" fill="none" className="stroke-[#3b2a1e]" strokeWidth="3.5" strokeLinecap="round" />
        <path d="M57 36 Q65 32 73 37" fill="none" className="stroke-[#3b2a1e]" strokeWidth="3.5" strokeLinecap="round" />
      </g>
      {/* Ojos: el que guiña es el derecho de la cara (a tu izquierda). */}
      <ellipse cx="35" cy="47" rx="4.5" ry="5.5" className={cn("fill-[#2a1d14]", anim(gesture === "guino", "sena-wink"))} />
      <ellipse cx="65" cy="47" rx="4.5" ry="5.5" className="fill-[#2a1d14]" />
      {/* Cachetes */}
      <circle cx="26" cy="62" r="5" className="fill-[#e79b84]" opacity="0.5" />
      <circle cx="74" cy="62" r="5" className="fill-[#e79b84]" opacity="0.5" />
      {/* Boca: corrida a su derecha (tu izquierda) o a su izquierda (tu derecha). */}
      <g className={anim(gesture === "boca-der", "sena-mouth-r") ?? anim(gesture === "boca-izq", "sena-mouth-l")}>
        <path
          d="M39 69 Q50 76 61 69"
          fill="none"
          className={cn("stroke-[#7a3b2c]", anim(pucker || bite, "sena-hide"))}
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        {pucker && (
          <g className={anim(true, "sena-show")}>
            <ellipse cx="50" cy="71" rx="5" ry="4.5" className="fill-[#c95b5b] stroke-[#7a3b2c]" strokeWidth="2" />
            <path d="M70 60 c0-3 4-4 5-1 c1-3 5-2 5 1 c0 3-5 6-5 6 s-5-3-5-6 Z" className="fill-rose-500" />
          </g>
        )}
        {bite && (
          <g className={anim(true, "sena-show")}>
            <path d="M39 70 Q50 74 61 70" fill="none" className="stroke-[#c95b5b]" strokeWidth="5" strokeLinecap="round" />
            <rect x="43" y="66" width="14" height="5" rx="1.5" className="fill-white stroke-[#b9a99a]" strokeWidth="0.8" />
            <path d="M50 66 v5" className="stroke-[#b9a99a]" strokeWidth="0.8" />
          </g>
        )}
      </g>
    </svg>
  )
}
