import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Ban } from "lucide-react";
import { attack, colorOf, symbol, type View } from "../../../server/noMercy.js";
import { useLanguage } from "@/lib/uno/i18n";
import { MercyBack, MERCY_COLORS } from "./MercyCard";

// Non-blocking table feedback. It only reads public card moves and never changes the match.
type Move = NonNullable<View["cardMoves"]>[number];
type Point = { x: number; y: number };
type Flight = { from: Point; to: Point; delay: number; bend: number; spin: number };
type Fx = {
  id: number; kind: "attack" | "swap" | "rotate" | "dump" | "skip" | "skip-all";
  at: Point; label: string; color: string; power: number; flights: Flight[]; marks: Point[];
};
// The thrown card needs one second to reach the discard pile.
const LANDING = 950;
const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function centerOf(element: Element | null | undefined): Point | null {
  if (!element) return null;
  const r = element.getBoundingClientRect();
  return r.width ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}

export function MercyBattleFx({ game, me, nameOf }: { game: View; me: string; nameOf: (id: string) => string }) {
  const { language } = useLanguage(), en = language === "en";
  const [effects, setEffects] = useState<Fx[]>([]);
  const seen = useRef<number | null>(null);
  const timers = useRef(new Set<number>());
  useEffect(() => () => { for (const timer of timers.current) clearTimeout(timer); }, []);

  useLayoutEffect(() => {
    const moves = game.cardMoves ?? [];
    const newest = moves.at(-1)?.id ?? 0;
    // First render, rejoin or rematch: adopt the history without replaying it.
    if (seen.current === null || newest < seen.current) { seen.current = newest; setEffects([]); return; }
    const arrivals = moves.filter(m => m.id > seen.current!);
    seen.current = newest;
    const table = document.querySelector('[data-table-variant="mercy"]');
    const discard = centerOf(table?.querySelector("[data-discard-pile]"));
    if (!table || !discard) return;
    const seat = (id: string): Point | null => {
      if (id === me) return centerOf(table.querySelector("[data-my-hand]"));
      const el = Array.from(table.querySelectorAll<HTMLElement>("[data-player-seat]")).find(s => s.dataset["playerSeat"] === id);
      return centerOf(el?.querySelector(".uno-seat-avatar"));
    };
    const alive = game.ids.filter(id => !game.out.includes(id));
    const after = (id: string) => {
      const n = game.ids.length, start = game.ids.indexOf(id);
      for (let step = 1; step < n; step++) {
        const found = game.ids[(start + step * game.direction + n * n) % n]!;
        if (!game.out.includes(found)) return found;
      }
      return id;
    };
    const bundle = (from: Point | null, to: Point | null, count: number, bend: number, delay = 0): Flight[] =>
      from && to ? Array.from({ length: count }, (_, i) => ({ from, to, delay: delay + i * 85, bend, spin: -16 + i * 11 })) : [];

    for (const m of arrivals as Move[]) {
      const value = symbol(m.card), power = Number(m.card.split("~")[1]) || attack(m.card), color = colorOf(m.card);
      const base = { id: m.id, at: discard, color: color ? MERCY_COLORS[color] : "#e0405c", power, flights: [] as Flight[], marks: [] as Point[] };
      let fx: Fx | null = null;
      if (power) fx = { ...base, kind: "attack", label: "+" + power };
      else if (value === "7" && m.target) {
        const a = seat(m.by), b = seat(m.target);
        fx = { ...base, kind: "swap", label: nameOf(m.by) + " ⇄ " + nameOf(m.target), flights: [...bundle(a, b, 4, 70), ...bundle(b, a, 4, -70)] };
      } else if (value === "0") {
        fx = { ...base, kind: "rotate", label: en ? "Hands rotate!" : "Mãos giram!", flights: alive.flatMap(id => bundle(seat(id), seat(after(id)), 3, 44)) };
      } else if ((value === "A" || value === "WA") && m.dumped) {
        const from = seat(m.by);
        fx = { ...base, kind: "dump", label: "−" + m.dumped, flights: from ? Array.from({ length: Math.min(12, m.dumped) }, (_, i) => ({ from, to: discard, delay: i * 70, bend: (i % 2 ? 1 : -1) * (30 + i * 6), spin: i * 47 })) : [] };
      } else if (value === "S" || (value === "R" && alive.length === 2)) {
        const target = seat(after(m.by));
        fx = { ...base, kind: "skip", label: "", marks: target ? [target] : [] };
      } else if (value === "X") {
        fx = { ...base, kind: "skip-all", label: en ? "Everyone blocked" : "Todos bloqueados", marks: alive.filter(id => id !== m.by).map(seat).filter((p): p is Point => !!p) };
      }
      if (!fx) continue;
      const item = fx;
      setEffects(list => [...list.slice(-3), item]);
      const timer = window.setTimeout(() => { setEffects(list => list.filter(f => f.id !== item.id)); timers.current.delete(timer); }, LANDING + 1900);
      timers.current.add(timer);
      if (item.kind === "attack" && !reduced()) {
        const force = Math.min(11, 2 + item.power * .55);
        table.querySelector(".uno-photo-arena")?.animate(
          [0, -1, .85, -.65, .45, -.25, 0].map(v => ({ translate: `${v * force}px ${v * force * -.45}px` })),
          { duration: 430, delay: LANDING, easing: "linear" },
        );
      }
    }
  }, [game.cardMoves, game.ids, game.out, game.direction, me, en, nameOf]);

  // Fullscreen server sequences own the stage.
  if (game.event || !effects.length) return null;
  return createPortal(<div className="mercy-fx-layer" aria-hidden="true">
    {effects.map(fx => <div key={fx.id} className="mercy-fx" data-fx={fx.kind} style={{ "--fx-color": fx.color, "--fx-landing": LANDING + "ms" } as CSSProperties}>
      {fx.flights.map((f, i) => {
        const dx = f.to.x - f.from.x, dy = f.to.y - f.from.y, length = Math.hypot(dx, dy) || 1;
        return <span key={i} className="mercy-fx-card" style={{
          left: f.from.x, top: f.from.y, animationDelay: LANDING + f.delay + "ms",
          "--dx": dx + "px", "--dy": dy + "px",
          "--mx": dx / 2 - dy / length * f.bend + "px", "--my": dy / 2 + dx / length * f.bend + "px",
          "--spin": f.spin + "deg",
        } as CSSProperties}><MercyBack /></span>;
      })}
      {fx.marks.map((p, i) => <span key={i} className="mercy-fx-ban" style={{ left: p.x, top: p.y, animationDelay: LANDING + i * 110 + "ms" }}><Ban /></span>)}
      {fx.kind === "attack" && <span className="mercy-fx-blast" style={{ left: fx.at.x, top: fx.at.y }}><i /><i /></span>}
      {fx.label && <strong className="mercy-fx-label" data-heavy={fx.power >= 8 ? "true" : undefined} style={{ left: fx.at.x, top: fx.at.y }}>{fx.label}</strong>}
    </div>)}
  </div>, document.body);
}
