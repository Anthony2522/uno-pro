import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { errorMessage } from "@/lib/uno/errors";

export function cleanNickname(value: string) {
  return value.replace(/[\u0000-\u001F\u007F-\u009F]/g, "").replace(/\s+/g, " ").trim();
}

export function NicknameForm({ initial = "", onSubmit, google }: {
  initial?: string;
  onSubmit: (nickname: string) => Promise<void>;
  google: (nickname: string, busy: boolean) => ReactNode;
}) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const nickname = cleanNickname(value);
  const length = [...nickname].length;
  const valid = length >= 2 && length <= 18;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(nickname);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3" noValidate>
      <label htmlFor="nickname" className="sr-only">Apelido</label>
      <div className="relative">
        <Input id="nickname" autoFocus autoComplete="nickname" maxLength={36} value={value}
          onChange={event => { setValue(event.target.value); setError(null); }}
          placeholder="Seu apelido" aria-invalid={!!error || length > 18} aria-describedby="nickname-hint"
          className="h-14 rounded-2xl border-glass-border bg-navy/60 pr-16 text-lg font-semibold placeholder:text-muted-foreground/70 focus-visible:ring-2" />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs tabular-nums text-muted-foreground">{length}/18</span>
      </div>
      <p id="nickname-hint" role={error ? "alert" : undefined} className={error ? "text-sm text-destructive" : "text-sm text-muted-foreground"}>
        {error ?? "De 2 a 18 caracteres. Seus amigos vão ver esse nome."}
      </p>
      {google(nickname, busy)}
      <Button type="submit" variant="hero" size="xl" className="w-full" disabled={busy || !valid}>
        {busy && <Loader2 className="animate-spin" />}
        Entrar como visitante
      </Button>
    </form>
  );
}
