import { useLayoutEffect, useMemo, useRef, useState, type ComponentType, type CSSProperties, type ReactNode } from "react";
import { Ban, Beer, Bomb, Crosshair, Eye, FlipHorizontal2, Shield, ShieldOff, Sword, ZapOff } from "lucide-react";
import { cardValue, isRoach, isWild } from "@/lib/uno/cards";
import { CockroachIcon } from "./CockroachIcon";
import { LockChainIcon } from "./LockChainIcon";
import "./table-fx.css";

/** Visual palette for a played card: the card color, or a four-color mix for wilds. */
export function fxColor(card: string): string {
  if (isWild(card)) return "wild";
  return card[0] === "r" || card[0] === "y" || card[0] === "g" || card[0] === "b" ? card[0] : "wild";
}

export type PowerKind =
  | "skip" | "reverse" | "draw2" | "draw2back" | "wild" | "draw4" | "draw5"
  | "bomb" | "detective" | "lock" | "powerless" | "machinegun" | "vortex" | "beer" | "shield" | "sword"
  | "negation" | "double" | "roach" | "mirror";

/** Maps a played card to its big table announcement; plain numbers return null. */
export function powerKind(card: string, mirrorAs?: string | null): PowerKind | null {
  const c = card === "Q" && mirrorAs ? mirrorAs : card;
  if (isRoach(c)) return "roach";
  const v = cardValue(c);
  switch (v) {
    case "S": return "skip";
    case "R": return "reverse";
    case "D": return "draw2";
    case "T": return "draw2back";
    case "W": return "wild";
    case "W4": return "draw4";
    case "W5": return "draw5";
    case "B": return "bomb";
    case "X": return "detective";
    case "L": return "lock";
    case "P": return "powerless";
    case "M": return "machinegun";
    case "V": return "vortex";
    case "C": return "beer";
    case "H": return "shield";
    case "E": return "sword";
    case "N": return "negation";
    case "WD": return "double";
    case "A": return "roach";
    case "Q": return "mirror";
    default: return null;
  }
}

type Copy = { title: string; sub: string };
const COPY: Record<PowerKind, { pt: Copy; en: Copy }> = {
  skip: { pt: { title: "BLOQUEIO!", sub: "O próximo perde a vez" }, en: { title: "SKIP!", sub: "Next player loses the turn" } },
  reverse: { pt: { title: "INVERTEU!", sub: "O sentido da mesa mudou" }, en: { title: "REVERSE!", sub: "Play direction changed" } },
  draw2: { pt: { title: "+2", sub: "Cartas de come na mesa" }, en: { title: "+2", sub: "Draw cards on the table" } },
  draw2back: { pt: { title: "+2 VOLTA", sub: "Inverte e acumula +2" }, en: { title: "+2 REVERSE", sub: "Reverses and stacks +2" } },
  wild: { pt: { title: "NOVA COR", sub: "Coringa na mesa" }, en: { title: "NEW COLOR", sub: "Wild card played" } },
  draw4: { pt: { title: "+4", sub: "Coringa de come" }, en: { title: "+4", sub: "Wild draw card" } },
  draw5: { pt: { title: "+5", sub: "Só outro +5 rebate" }, en: { title: "+5", sub: "Only another +5 counters" } },
  bomb: { pt: { title: "BOMBA!", sub: "Cada adversário compra 2" }, en: { title: "BOMB!", sub: "Each opponent draws 2" } },
  detective: { pt: { title: "DETETIVE", sub: "Espiando as cartas…" }, en: { title: "DETECTIVE", sub: "Peeking at cards…" } },
  lock: { pt: { title: "CADEADO", sub: "Os outros só jogam esta cor" }, en: { title: "LOCK", sub: "Others may only play this color" } },
  powerless: { pt: { title: "SEM PODERES", sub: "Só números na próxima vez" }, en: { title: "POWERLESS", sub: "Numbers only next turn" } },
  machinegun: { pt: { title: "METRALHADORA", sub: "Rajada de cartas!" }, en: { title: "MACHINE GUN", sub: "Card barrage!" } },
  vortex: { pt: { title: "VÓRTICE", sub: "Puxando cartas…" }, en: { title: "VORTEX", sub: "Pulling cards…" } },
  beer: { pt: { title: "CERVEJA", sub: "Alguém vai jogar no escuro" }, en: { title: "BEER", sub: "Someone plays blind" } },
  shield: { pt: { title: "ESCUDO", sub: "Proteção ativada" }, en: { title: "SHIELD", sub: "Protection armed" } },
  sword: { pt: { title: "ESPADA", sub: "Ataque preparado" }, en: { title: "SWORD", sub: "Attack ready" } },
  negation: { pt: { title: "NEGAÇÃO", sub: "Efeito anulado" }, en: { title: "NEGATION", sub: "Effect cancelled" } },
  double: { pt: { title: "×2 DOBRO", sub: "A dívida de comes dobrou" }, en: { title: "×2 DOUBLE", sub: "The draw debt doubled" } },
  roach: { pt: { title: "BARATA!", sub: "Cuidado com ela…" }, en: { title: "ROACH!", sub: "Watch out…" } },
  mirror: { pt: { title: "ESPELHO", sub: "Copiou a carta anterior" }, en: { title: "MIRROR", sub: "Copied the previous card" } },
};

const ICONS: Partial<Record<PowerKind, ReactNode>> = {
  skip: <Ban strokeWidth={2.6} />,
  bomb: <Bomb strokeWidth={2.4} />,
  detective: <Eye strokeWidth={2.4} />,
  lock: <LockChainIcon />,
  powerless: <ZapOff strokeWidth={2.4} />,
  machinegun: <Crosshair strokeWidth={2.4} />,
  vortex: <img src="/vortice.svg" alt="" draggable={false} />,
  beer: <Beer strokeWidth={2.4} />,
  shield: <Shield strokeWidth={2.4} />,
  sword: <Sword strokeWidth={2.4} />,
  negation: <ShieldOff strokeWidth={2.4} />,
  roach: <CockroachIcon style={{ "--cockroach-wing-line": "white" } as CSSProperties} />,
  mirror: <FlipHorizontal2 strokeWidth={2.4} />,
};

function ReverseArrows({ direction }: { direction: number }) {
  return (
    <svg viewBox="0 0 160 160" aria-hidden="true">
      <g transform={direction === 1 ? undefined : "translate(160 0) scale(-1 1)"}>
        {[0, 180].map((angle) => (
          <g key={angle} transform={`rotate(${angle} 80 80)`}>
            <path d="M80 18 A62 62 0 0 1 142 80" fill="none" stroke="white" strokeWidth="14" strokeLinecap="round" />
            <path d="M80 18 A62 62 0 0 1 142 80" fill="none" stroke="var(--fx-main)" strokeWidth="9" strokeLinecap="round" />
            <path d="M128 70 L142 98 L156 70 Z" fill="var(--fx-main)" stroke="white" strokeWidth="3" strokeLinejoin="round" />
          </g>
        ))}
      </g>
    </svg>
  );
}

export type Splash = { id: number; card: string; kind: PowerKind; name: string; mine: boolean; x: number; y: number };

/** Big, non-blocking announcement of a special card, centered on the discard pile. */
export function PowerSplash({ splash, language, direction }: { splash: Splash; language: string; direction: number }) {
  const copy = COPY[splash.kind][language === "en" ? "en" : "pt"];
  const who = splash.mine ? (language === "en" ? "You" : "Você") : splash.name;
  const big = splash.kind === "double" || splash.kind === "draw2" || splash.kind === "draw2back" || splash.kind === "draw4" || splash.kind === "draw5";
  const number = splash.kind === "draw4" ? "+4" : splash.kind === "draw5" ? "+5" : splash.kind === "double" ? "×2" : "+2";
  return (
    <div className="uno-power-splash" data-kind={splash.kind} data-color={fxColor(splash.card)} aria-hidden="true"
      style={{ "--fx-x": splash.x + "px", "--fx-y": splash.y + "px" } as CSSProperties}>
      <div className="uno-power-flash" />
      <div className="uno-power-rays" />
      <div className="uno-power-ring" />
      <div className="uno-power-ring uno-power-ring-2" />
      {Array.from({ length: 14 }, (_, i) => (
        <i key={i} className="uno-power-spark" style={{ "--a": `${i * (360 / 14)}deg`, "--d": `${70 + (i * 37) % 60}px`, "--s": `${5 + (i % 3) * 2}px` } as CSSProperties} />
      ))}
      <div className="uno-power-core">
        {splash.kind === "reverse" || splash.kind === "draw2back"
          ? <div className="uno-power-reverse"><ReverseArrows direction={direction} /></div>
          : null}
        {splash.kind === "wild" || splash.kind === "draw4" || splash.kind === "draw5" || splash.kind === "double"
          ? <div className="uno-power-wheel" /> : null}
        {big
          ? <span className="uno-power-number">{number}</span>
          : splash.kind === "reverse" || splash.kind === "wild" ? null
          : <span className="uno-power-icon">{ICONS[splash.kind]}</span>}
        {splash.kind === "skip" && <span className="uno-power-crack" />}
      </div>
      <div className="uno-power-caption">
        <strong>{copy.title}</strong>
        <span><b>{who}</b> · {copy.sub}</span>
      </div>
    </div>
  );
}

/** Ring and sparks where the flying card hits the discard pile. */
export function DiscardImpact({ card, special }: { card: string; special: boolean }) {
  return (
    <span className="uno-discard-impact" data-color={fxColor(card)} data-special={special ? "true" : "false"} aria-hidden="true">
      <span className="uno-discard-impact-ring" />
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={{ "--a": `${i * 36 + 8}deg` } as CSSProperties} />
      ))}
    </span>
  );
}

/** UNO Pro opening timeline, in milliseconds from the start of the deal. */
export const PRO_DEAL = { total: 6000, dealStart: 1100, dealEnd: 5000, flight: 520 } as const;

type BackProps = { size?: "xs" | "sm" | "md" | "lg"; className?: string };

/**
 * Six-second opening: the deck riffles, cards sweep out in arcs to every seat,
 * then the first discard flips over with a short "let's go" banner.
 * Every card is a CSS animation scheduled once, so it stays smooth on phones.
 */
export function ProDealShow({ dealEnd, total, step, targets, elapsed, language, Back }: {
  dealEnd: number; total: number; step: number; targets: Array<{ x: number; y: number }>;
  elapsed: number; language: string; Back: ComponentType<BackProps>;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [deck, setDeck] = useState<{ x: number; y: number } | null>(null);
  // Fixed once per deal: animation delays never change while cards are flying.
  const mountedAt = useMemo(() => Date.now(), [dealEnd]);
  const startAt = dealEnd - PRO_DEAL.total;
  useLayoutEffect(() => {
    const arena = ref.current?.parentElement?.getBoundingClientRect();
    const pile = document.querySelector<HTMLElement>("[data-draw-pile]")?.getBoundingClientRect();
    if (arena && pile && arena.width && arena.height)
      setDeck({ x: (pile.left + pile.width / 2 - arena.left) / arena.width * 100, y: (pile.top + pile.height / 2 - arena.top) / arena.height * 100 });
    else setDeck({ x: 38, y: 50 });
  }, []);
  const phase = elapsed < PRO_DEAL.dealStart ? "shuffle" : elapsed < PRO_DEAL.dealEnd ? "deal" : "reveal";
  const dealt = Math.max(0, Math.min(total, Math.floor((elapsed - PRO_DEAL.dealStart - PRO_DEAL.flight) / step) + 1));
  const en = language === "en";
  return (
    <div ref={ref} className="uno-pro-deal" data-phase={phase} aria-hidden="true"
      style={deck ? { "--deck-x": deck.x + "%", "--deck-y": deck.y + "%" } as CSSProperties : undefined}>
      {deck && <>
        <div className="uno-pro-deal-halo" />
        <div className="uno-pro-deal-shuffle" style={{ animationDelay: `${startAt - mountedAt}ms` } as CSSProperties}>
          {[0, 1, 2].map(i => <div key={"l" + i} className="uno-pro-deal-half uno-pro-deal-left" style={{ "--k": i, animationDelay: `${startAt - mountedAt + i * 40}ms` } as CSSProperties}><Back size="sm" /></div>)}
          {[0, 1, 2].map(i => <div key={"r" + i} className="uno-pro-deal-half uno-pro-deal-right" style={{ "--k": i, animationDelay: `${startAt - mountedAt + i * 40}ms` } as CSSProperties}><Back size="sm" /></div>)}
        </div>
        {targets.map((t, i) => {
          const delay = startAt + PRO_DEAL.dealStart + i * step - mountedAt;
          const dx = t.x - deck.x, dy = t.y - deck.y;
          return <div key={i} className="uno-pro-deal-card" style={{
            "--to-x": t.x + "%", "--to-y": t.y + "%",
            "--mid-x": deck.x + dx * .5 + (dy > 0 ? -1 : 1) * Math.min(14, Math.abs(dy) * .25) + "%",
            "--mid-y": deck.y + dy * .5 - 8 - Math.abs(dx) * .12 + "%",
            "--spin": (dx >= 0 ? 1 : -1) * (300 + (i * 47) % 120) + "deg",
            animationDelay: `${delay}ms`,
          } as CSSProperties}><Back size="sm" /></div>;
        })}
      </>}
      <div className="uno-pro-deal-caption">
        {phase === "shuffle" ? (en ? "Shuffling" : "Embaralhando")
          : phase === "deal" ? <>{en ? "Dealing" : "Distribuindo"} <b>{dealt}/{total}</b></>
          : <strong>{en ? "LET'S GO!" : "VALENDO!"}</strong>}
      </div>
    </div>
  );
}
