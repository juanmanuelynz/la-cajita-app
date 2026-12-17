"use client"

import type { LucideIcon } from "lucide-react"
import { TabsList, TabsTrigger } from "@/components/ui/tabs"
import { cn } from "@/lib/utils"

/** Pestañas con ícono y texto, el mismo estilo en todas las pantallas. Va adentro de <Tabs>. */
export function IconTabsList({
  tabs,
  className,
}: {
  tabs: readonly { value: string; label: string; icon: LucideIcon; /** Puntito verde (hay algo en vivo). */ dot?: boolean }[]
  className?: string
}) {
  return (
    <TabsList
      className={cn("grid h-auto w-full rounded-2xl p-1", className)}
      style={{ gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` }}
    >
      {tabs.map(({ value, label, icon: Icon, dot }) => (
        <TabsTrigger key={value} value={value} className="relative gap-1.5 rounded-xl px-2 py-2 data-[state=active]:shadow">
          {dot && <span aria-hidden className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-emerald-500" />}
          <Icon className="size-4 shrink-0" />
          <span className="whitespace-nowrap">{label}</span>
        </TabsTrigger>
      ))}
    </TabsList>
  )
}
