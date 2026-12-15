import type { CSSProperties, ReactNode } from "react";
import { Ban, Beer, Bomb, Crosshair, Eye, LockKeyhole, Shield, Sword, ZapOff } from "lucide-react";
import { cardValue, isRoach, isWild } from "@/lib/uno/cards";
import "./table-fx.css";

/** Visual palette for a played card: the card color, or a four-color mix for wilds. */
export function fxColor(card: string): string {
  if (isWild(card)) return "wild";
  return card[0] === "r" || card[0] === "y" || card[0] === "g" || card[0] === "b" ? card[0] : "wild";
}

export type PowerKind =
  | "skip" | "reverse" | "draw2" | "draw2back" | "wild" | "draw4" | "draw5"
  | "bomb" | "detective" | "lock" | "powerless" | "machinegun" | "vortex" | "beer" | "shield" | "sword";

/**
 * Maps a played card to its big table announcement. Cards that already have a
 * dedicated full-screen animation (roach, negation, double) return null.
 */
export function powerKind(card: string, mirrorAs?: string | null): PowerKind | null {
  const c = card === "Q" && mirrorAs ? mirrorAs : card;
  if (isRoach(c)) return null;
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
  lock: { pt: { title: "CADEADO", sub: "A cor está trancada" }, en: { title: "LOCK", sub: "The color is locked" } },
  powerless: { pt: { title: "SEM PODERES", sub: "Só números na próxima vez" }, en: { title: "POWERLESS", sub: "Numbers only next turn" } },
  machinegun: { pt: { title: "METRALHADORA", sub: "Rajada de cartas!" }, en: { title: "MACHINE GUN", sub: "Card barrage!" } },
  vortex: { pt: { title: "VÓRTICE", sub: "Puxando cartas…" }, en: { title: "VORTEX", sub: "Pulling cards…" } },
  beer: { pt: { title: "CERVEJA", sub: "Alguém vai jogar no escuro" }, en: { title: "BEER", sub: "Someone plays blind" } },
  shield: { pt: { title: "ESCUDO", sub: "Proteção ativada" }, en: { title: "SHIELD", sub: "Protection armed" } },
  sword: { pt: { title: "ESPADA", sub: "Ataque preparado" }, en: { title: "SWORD", sub: "Attack ready" } },
};

const ICONS: Partial<Record<PowerKind, ReactNode>> = {
  skip: <Ban strokeWidth={2.6} />,
  bomb: <Bomb strokeWidth={2.4} />,
  detective: <Eye strokeWidth={2.4} />,
  lock: <LockKeyhole strokeWidth={2.4} />,
  powerless: <ZapOff strokeWidth={2.4} />,
  machinegun: <Crosshair strokeWidth={2.4} />,
  vortex: <img src="/vortice.svg" alt="" draggable={false} />,
  beer: <Beer strokeWidth={2.4} />,
  shield: <Shield strokeWidth={2.4} />,
  sword: <Sword strokeWidth={2.4} />,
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
  const big = splash.kind === "draw2" || splash.kind === "draw2back" || splash.kind === "draw4" || splash.kind === "draw5";
  const number = splash.kind === "draw4" ? "+4" : splash.kind === "draw5" ? "+5" : "+2";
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
        {splash.kind === "wild" || splash.kind === "draw4" || splash.kind === "draw5"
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
