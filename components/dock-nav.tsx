"use client"

import type { ComponentType } from "react"
import { cn } from "@/lib/utils"

// Hueco de la barra para el botón del centro: el botón (56px) asoma 36px por
// encima, así que su centro queda 8px arriba del borde de la barra. El hueco
// deja 4px de aire alrededor del botón y apenas muerde la barra.
const NOTCH = "radial-gradient(circle at 50% -8px, transparent 32px, #000 32.5px)"
const NOTCH_MASK = { maskImage: NOTCH, WebkitMaskImage: NOTCH } as const

export interface DockTab<T extends string> {
  id: T
  label: string
  short: string
  icon: ComponentType<{ className?: string }>
}

/**
 * Barra flotante de vidrio de abajo (Poker y Truco): íconos + nombre, y la
 * pestaña `centerId` como botón grande que sobresale. El contenido de cada
 * pantalla tiene que dejar `pb-[var(--dock-space)]` para que no lo tape.
 */
export function DockNav<T extends string>({
  tabs,
  active,
  centerId,
  onSelect,
}: {
  tabs: readonly DockTab<T>[]
  active: T
  centerId: T
  onSelect: (id: T) => void
}) {
  const renderTab = (tab: DockTab<T>, extraClass?: string) => {
    const isActive = active === tab.id
    const Icon = tab.icon
    const center = tab.id === centerId
    return (
      <button
        key={tab.id}
        onClick={() => onSelect(tab.id)}
        aria-label={tab.label}
        aria-current={isActive ? "page" : undefined}
        className={cn(
          "relative flex flex-1 flex-col items-center justify-center gap-1 transition-colors duration-200",
          extraClass,
          center && "justify-end pb-2",
          isActive ? "text-primary" : "text-muted-foreground hover:text-foreground",
        )}
      >
        {center ? (
          <span
            className={cn(
              "absolute -top-9 left-1/2 flex h-14 w-14 -translate-x-1/2 items-center justify-center rounded-full",
              "bg-primary text-primary-foreground ring-1 ring-white/25",
              "shadow-[0_8px_20px_-4px_color-mix(in_oklch,var(--primary)_60%,transparent),inset_0_1px_0_rgb(255_255_255/0.25)]",
              "transition-transform duration-200 active:scale-95",
              isActive && "scale-105",
            )}
          >
            <Icon className="h-8 w-8" />
          </span>
        ) : (
          <span
            className={cn(
              "flex h-8 w-12 items-center justify-center rounded-full transition-colors duration-200",
              isActive && "bg-primary/15",
            )}
          >
            <Icon className="h-6 w-6" />
          </span>
        )}
        <span className={cn("text-[11px] leading-none", isActive && "font-semibold")}>{tab.short}</span>
      </button>
    )
  }

  const centerIndex = tabs.findIndex((t) => t.id === centerId)
  const left = centerIndex >= 0 ? tabs.slice(0, centerIndex) : []
  const right = centerIndex >= 0 ? tabs.slice(centerIndex + 1) : []
  const asymmetric = centerIndex >= 0 && left.length !== right.length

  return (
    <nav className="pointer-events-none absolute inset-x-0 bottom-0 z-40 px-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
      <div className="pointer-events-auto relative isolate mx-auto flex h-16 max-w-md items-stretch justify-around px-1">
        {/* El vidrio y su sombra van en capas aparte, con un hueco recortado
            alrededor del botón del centro: queda aire entre la barra y el botón. */}
        <div
          aria-hidden
          style={NOTCH_MASK}
          className="absolute inset-x-5 top-6 -bottom-2 -z-10 rounded-[2rem] bg-black/12 blur-xl dark:bg-black/70"
        />
        <div
          aria-hidden
          style={NOTCH_MASK}
          className={cn(
            "absolute inset-0 -z-10 rounded-[2rem]",
            // Vidrio: tinte translúcido + desenfoque de lo que pasa por abajo +
            // un reflejo arriba. Ojo: en esta barra Chromium no desenfocaba nada
            // con blur-xl (24px) ni blur-lg (16px); con blur-sm (8px) sí.
            "border border-black/10 dark:border-white/12",
            "bg-secondary/70 dark:bg-[color-mix(in_oklch,var(--secondary)_85%,var(--foreground))]/55",
            "bg-linear-to-b from-white/35 via-white/5 to-transparent dark:from-white/12 dark:via-white/[0.02]",
            "backdrop-blur-sm backdrop-saturate-[1.8]",
            "shadow-[inset_0_1px_0_rgb(255_255_255/0.5),inset_0_-1px_0_rgb(0_0_0/0.06)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.18),inset_0_-1px_0_rgb(0_0_0/0.25)]",
          )}
        />
        {asymmetric ? (
          // Distinta cantidad de botones a cada lado (el invitado en Poker): cada
          // lado ocupa la mitad, así el botón del centro queda justo en el hueco.
          <>
            <div className="flex flex-1">{left.map((t) => renderTab(t))}</div>
            {renderTab(tabs[centerIndex], "w-18 flex-none")}
            <div className="flex flex-1">{right.map((t) => renderTab(t))}</div>
          </>
        ) : (
          tabs.map((t) => renderTab(t))
        )}
      </div>
    </nav>
  )
}
