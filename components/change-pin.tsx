"use client";

import { useState } from "react";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { changeMyPin } from "@/app/login/actions";

const onlyDigits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

function PinField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        type="password"
        inputMode="numeric"
        autoComplete="off"
        maxLength={6}
        value={value}
        onChange={(e) => onChange(onlyDigits(e.target.value))}
        className="tracking-[0.4em]"
      />
    </div>
  );
}

/** "Cambiar mi PIN": cada uno reemplaza el PIN que le dio el admin por uno propio. */
export function ChangePinButton() {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);

  const reset = (o: boolean) => {
    setOpen(o);
    if (!o) {
      setCurrent("");
      setNext("");
      setRepeat("");
      setError(null);
      setDone(false);
    }
  };

  const submit = async () => {
    if (next !== repeat) return setError("El PIN nuevo no coincide");
    setSaving(true);
    setError(null);
    try {
      const res = await changeMyPin(current, next);
      if (res.error) setError(res.error);
      else setDone(true);
    } catch {
      setError("No se pudo cambiar, probá de nuevo");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" className="w-full" onClick={() => setOpen(true)}>
        <KeyRound className="w-4 h-4 mr-2" />
        Cambiar mi PIN
      </Button>
      <Dialog open={open} onOpenChange={reset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cambiar mi PIN</DialogTitle>
            <DialogDescription>
              {done
                ? "Listo. Desde ahora entrás con tu PIN nuevo; en los otros celulares se cierra la sesión."
                : "Elegí 6 números que te acuerdes. Es solo tuyo: no se lo pases a nadie."}
            </DialogDescription>
          </DialogHeader>
          {done ? (
            <Button onClick={() => reset(false)}>Listo</Button>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                void submit();
              }}
            >
              <PinField id="pin-actual" label="PIN actual" value={current} onChange={setCurrent} />
              <PinField id="pin-nuevo" label="PIN nuevo" value={next} onChange={setNext} />
              <PinField id="pin-repetir" label="Repetí el PIN nuevo" value={repeat} onChange={setRepeat} />
              {error && <p className="text-sm text-rose-500">{error}</p>}
              <Button
                type="submit"
                className="w-full"
                disabled={saving || current.length !== 6 || next.length !== 6 || repeat.length !== 6}
              >
                {saving ? "Guardando..." : "Cambiar"}
              </Button>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
