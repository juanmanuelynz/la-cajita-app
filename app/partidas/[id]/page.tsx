"use client";

import { useParams, useRouter } from "next/navigation";
import { ActiveMatchEditor } from "@/components/active-match-editor";

/** Link directo a una partida en vivo (adentro de la app se abre sin navegar). */
export default function EditActiveMatchPage() {
  const params = useParams<{ id: string | string[] }>();
  const rawId = params?.id;
  const matchId = Array.isArray(rawId) ? rawId[0] : (rawId as string);
  const router = useRouter();
  return (
    <ActiveMatchEditor
      matchId={matchId}
      onExit={(r) => router.push(r?.registeredId ? `/?tab=partidas&resumen=${r.registeredId}` : "/?tab=partidas")}
    />
  );
}
