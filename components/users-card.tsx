"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound, Plus } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ChipSpinner } from "@/components/poker-chip";
import * as db from "@/lib/database";
import type { CajitaAppName, UserAccess, UserRow } from "@/lib/types";
import { cn } from "@/lib/utils";

type AccessChoice = UserAccess | "none";

const ACCESS_LABEL: Record<AccessChoice, string> = {
  player: "Jugador de torneo",
  guest: "Invitado",
  none: "Sin acceso",
};

/** En la fila cerrada no entra "Jugador de torneo" al lado de Poker | Truco. */
const ACCESS_SHORT: Record<AccessChoice, string> = {
  player: "Jugador",
  guest: "Invitado",
  none: "Sin acceso",
};

/** El PIN recién generado: se muestra una sola vez (en la base queda cifrado). */
function PinReveal({ shown, onClose }: { shown: { name: string; pin: string } | null; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [shown]);
  return (
    <Dialog open={!!shown} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>PIN de {shown?.name}</DialogTitle>
          <DialogDescription>
            Pasáselo ahora: después no se puede volver a ver (si se pierde, se genera otro). Lo puede cambiar por uno
            propio en Configuración → Ajustes.
          </DialogDescription>
        </DialogHeader>
        <div className="py-2 text-center font-mono text-4xl font-bold tracking-[0.3em] tabular-nums">{shown?.pin}</div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="flex-1"
            onClick={() => {
              if (!shown) return;
              navigator.clipboard?.writeText(shown.pin).then(
                () => setCopied(true),
                () => {},
              );
            }}
          >
            <Copy className="w-4 h-4 mr-2" />
            {copied ? "Copiado" : "Copiar"}
          </Button>
          <Button className="flex-1" onClick={onClose}>
            Listo
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function AccessSelect({
  value,
  onChange,
  disabled,
  withNone = true,
}: {
  value: AccessChoice;
  onChange: (v: AccessChoice) => void;
  disabled?: boolean;
  withNone?: boolean;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as AccessChoice)} disabled={disabled}>
      <SelectTrigger className="min-w-0 flex-1">
        <SelectValue>{ACCESS_SHORT[value]}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        {(withNone ? (["player", "guest", "none"] as const) : (["player", "guest"] as const)).map((a) => (
          <SelectItem key={a} value={a}>
            {ACCESS_LABEL[a]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Con qué app entra al poner el PIN: Poker o Truco. */
function HomeAppToggle({
  value,
  onChange,
  disabled,
}: {
  value: CajitaAppName;
  onChange: (v: CajitaAppName) => void;
  disabled?: boolean;
}) {
  return (
    // Misma altura y radio que el selector de al lado (h-10, rounded-md); el
    // seleccionado lleva el radio de afuera menos el aire (p-1), así las curvas
    // quedan parejas.
    <div role="radiogroup" aria-label="Entra a" className="flex h-10 shrink-0 items-stretch rounded-md border border-input p-1 text-sm">
      {(["poker", "truco"] as const).map((a) => (
        <button
          key={a}
          type="button"
          role="radio"
          aria-checked={value === a}
          disabled={disabled}
          onClick={() => value !== a && onChange(a)}
          className={cn(
            "flex items-center rounded-[calc(var(--radius-md)-4px)] px-3 font-medium transition-colors disabled:opacity-50",
            value === a ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {a === "poker" ? "Poker" : "Truco"}
        </button>
      ))}
    </div>
  );
}

/**
 * Configuración → Ajustes, solo admin: quién puede entrar y con qué PIN.
 * Cada uno entra con el suyo y así la app sabe quién es (Entrenar y Practicar
 * graban a su nombre).
 */
export function UsersCard() {
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [shown, setShown] = useState<{ name: string; pin: string } | null>(null);
  const [newName, setNewName] = useState("");
  const [newAccess, setNewAccess] = useState<UserAccess>("player");
  const [newHome, setNewHome] = useState<CajitaAppName>("poker");
  const [showOthers, setShowOthers] = useState(false);
  /**
   * Lo que deja a alguien afuera (PIN nuevo o sacarle el acceso) se confirma
   * antes: el PIN que tenía deja de andar y se le cierran las sesiones.
   */
  const [confirm, setConfirm] = useState<{ user: UserRow; kind: "reset" | "remove" } | null>(null);

  const load = useCallback(async () => {
    try {
      setUsers(await db.getUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los usuarios");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const run = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setError(null);
    try {
      await fn();
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo");
    } finally {
      setBusyId(null);
    }
  };

  const changeAccess = (u: UserRow, choice: AccessChoice) =>
    run(u.id, async () => {
      const access = choice === "none" ? null : choice;
      await db.setUserAccess(u.id, access);
      // Recién habilitado y sin PIN: se le genera uno.
      if (access && !u.has_pin) setShown({ name: u.name, pin: await db.resetUserPin(u.id) });
    });

  const resetPin = (u: UserRow) =>
    run(u.id, async () => {
      setShown({ name: u.name, pin: await db.resetUserPin(u.id) });
    });

  const create = () => {
    const name = newName.trim();
    if (!name) return;
    void run("new", async () => {
      const { user, pin } = await db.createUser(name, newAccess, newHome);
      setNewName("");
      setNewHome("poker");
      setShown({ name: user.name, pin });
    });
  };

  const withAccess = (users ?? []).filter((u) => u.access);
  const others = (users ?? []).filter((u) => !u.access);

  const row = (u: UserRow) => (
    <div key={u.id} className="space-y-2 rounded-lg border py-2 pl-3 pr-2">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate font-medium">{u.name}</span>
        {busyId === u.id && <ChipSpinner className="w-4 h-4 shrink-0" />}
        {u.access && (
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setConfirm({ user: u, kind: "reset" })}
            disabled={busyId !== null}
            aria-label={`PIN nuevo para ${u.name}`}
            title="PIN nuevo"
          >
            <KeyRound className="w-4 h-4" />
          </Button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <AccessSelect
          value={u.access ?? "none"}
          onChange={(v) => (v === "none" && u.access ? setConfirm({ user: u, kind: "remove" }) : changeAccess(u, v))}
          disabled={busyId !== null}
        />
        {u.access && (
          <HomeAppToggle
            value={u.home_app ?? "poker"}
            onChange={(app) => run(u.id, () => db.setUserHomeApp(u.id, app))}
            disabled={busyId !== null}
          />
        )}
      </div>
    </div>
  );

  return (
    <Card>
      <PinReveal shown={shown} onClose={() => setShown(null)} />
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm?.kind === "reset" ? `¿PIN nuevo para ${confirm.user.name}?` : `¿Sacarle el acceso a ${confirm?.user.name}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.kind === "reset"
                ? "El PIN que tiene ahora deja de andar y se le cierra la sesión en todos sus celulares. Vas a tener que pasarle el nuevo."
                : "No va a poder entrar más y se le cierra la sesión. Su historial queda; lo podés habilitar de nuevo cuando quieras."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!confirm) return;
                if (confirm.kind === "reset") resetPin(confirm.user);
                else changeAccess(confirm.user, "none");
                setConfirm(null);
              }}
            >
              {confirm?.kind === "reset" ? "Generar PIN nuevo" : "Sacar acceso"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <CardHeader>
        <CardTitle className="text-xl">Usuarios</CardTitle>
        <p className="text-xs text-muted-foreground">
          Cada uno entra con su propio PIN. Jugador de torneo: ve todo y carga partidas. Invitado: sueltas y Entrenar.
          Todos usan Truco. Poker | Truco: con qué app entra al poner el PIN. La llave genera un PIN nuevo y cierra sus
          sesiones abiertas.
        </p>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && <p className="text-sm text-rose-500">{error}</p>}
        {users === null ? (
          <ChipSpinner className="w-5 h-5" />
        ) : (
          <>
            {withAccess.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nadie tiene PIN todavía.</p>
            ) : (
              <div className="space-y-2">{withAccess.map(row)}</div>
            )}

            <form
              className="space-y-2 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                create();
              }}
            >
              <div className="text-xs text-muted-foreground">Nuevo usuario</div>
              <div className="flex gap-2">
                <Input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Nombre"
                  maxLength={50}
                  aria-label="Nombre del nuevo usuario"
                />
              </div>
              <div className="flex items-center gap-2">
                <AccessSelect
                  value={newAccess}
                  onChange={(v) => v !== "none" && setNewAccess(v)}
                  withNone={false}
                />
                <HomeAppToggle value={newHome} onChange={setNewHome} />
              </div>
              <Button type="submit" variant="outline" className="w-full" disabled={!newName.trim() || busyId !== null}>
                {busyId === "new" ? <ChipSpinner className="w-4 h-4 mr-2" /> : <Plus className="w-4 h-4 mr-2" />}
                Crear y generar PIN
              </Button>
            </form>

            {others.length > 0 && (
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline"
                  onClick={() => setShowOthers((v) => !v)}
                >
                  {showOthers ? "Ocultar" : "Ver"} jugadores sin acceso ({others.length})
                </button>
                {showOthers && <div className="space-y-2">{others.map(row)}</div>}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
