import { forwardRef, useState, type FormEvent } from "react";
import { useNavigate } from "@tanstack/react-router";
import { KeyRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { parseRoomCode } from "@/lib/uno/cards";

export const JoinByCode = forwardRef<HTMLInputElement,{dos?:boolean;mercy?:boolean;az?:boolean;detective?:boolean;onJoin?:(code:string)=>void;disabled?:boolean}>(function JoinByCode({dos=false,mercy=false,az=false,detective=false,onJoin,disabled}, ref) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const navigate = useNavigate();

  function submit(e: FormEvent) {
    e.preventDefault();
    let code:string|null=null;
    if(az){const text=value.trim();try{const url=new URL(text);if(url.pathname==="/apocalipse")code=url.searchParams.get("room");}catch{code=text;}code=code&&/^Z[A-F0-9]{6}$/i.test(code)?code.toUpperCase():null;}else if(detective){const text=value.trim();try{const url=new URL(text);if(url.pathname==="/detetives")code=url.searchParams.get("room");}catch{code=text;}code=code&&/^I[A-F0-9]{6}$/i.test(code)?code.toUpperCase():null;}else if(mercy){const text=value.trim();try{const url=new URL(text);if(url.pathname==="/no-mercy")code=url.searchParams.get("room");}catch{code=text;}code=code&&/^M[A-F0-9]{6}$/i.test(code)?code.toUpperCase():null;}else if(dos){const text=value.trim();try{const url=new URL(text);if(url.pathname==="/dos")code=url.searchParams.get("room");}catch{code=text;}code=code&&/^D[A-F0-9]{6}$/i.test(code)?code.toUpperCase():null;}else code=parseRoomCode(value);
    if (!code) {
      setError(az?"Digite um código ZABC123 ou cole o link do convite.":detective?"Digite um código IABC123 ou cole o link do convite.":mercy?"Digite um código MABC123 ou cole o link do convite.":dos?"Digite um código de sala válido (ex.: DABC123) ou cole o link do convite.":"Digite um código de sala válido (ex.: K7MX2P) ou cole o link do convite.");
      return;
    }
    if(onJoin)onJoin(code);else navigate({ to: "/sala/$code", params: { code } });
  }

  return (
    <section aria-labelledby="join-code-title" className="glass rounded-3xl p-4 sm:p-6">
      <div className="mb-3 flex items-center gap-2">
        <KeyRound className="size-5 text-cyan" aria-hidden />
        <h2 id="join-code-title" className="text-lg font-bold">Tem um código?</h2>
      </div>
      <p className="mb-4 text-sm text-muted-foreground">Salas privadas não aparecem na lista. Digite o código ou cole o link que seu amigo mandou.</p>
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row" noValidate>
        <label htmlFor="room-code" className="sr-only">Código ou link da sala</label>
        <Input
          id="room-code"
          ref={ref}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setError(null);
          }}
          placeholder="Código ou link"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error}
          className="h-12 rounded-xl border-glass-border bg-navy/60 font-display text-base tracking-widest placeholder:font-sans placeholder:tracking-normal"
        />
        <Button type="submit" disabled={disabled} variant="hero" className="h-12 rounded-xl px-6">Entrar</Button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
});