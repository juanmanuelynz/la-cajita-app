"use client"

// Una lección de Aprender encima del ejercicio (botón "Ver la lección" de las
// explicaciones): se lee y se vuelve a la misma pregunta.

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useBackToClose } from "@/hooks/use-back-to-close"
import type { Variant } from "@/lib/poker/variants"
import { pokerLessons } from "./poker-lessons"

export interface PeekedLesson {
  id: number
  variant: Variant
}

export function LessonPeek({ peek, onClose }: { peek: PeekedLesson | null; onClose: () => void }) {
  useBackToClose(peek !== null, onClose, "entrenar-leccion")
  const lesson =
    peek &&
    pokerLessons({ picker: null, variant: peek.variant })
      .flatMap((p) => p.lessons)
      .find((l) => l.id === peek.id)
  return (
    <Dialog open={!!lesson} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto" onOpenAutoFocus={(e) => e.preventDefault()}>
        {lesson && (
          <>
            <DialogHeader>
              <DialogTitle>{lesson.title}</DialogTitle>
              <DialogDescription>{lesson.summary}</DialogDescription>
            </DialogHeader>
            <div className="min-w-0 space-y-3 leading-relaxed">{lesson.body()}</div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
