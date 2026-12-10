import { memo, useEffect, useId, useMemo, useRef } from "react";
import { mountCurseAura } from "./curseFx";
import { attack, colorOf, symbol, type Color } from "../../../server/noMercy.js";

export const MERCY_COLORS: Record<Color, string> = {
  r: "#cf253c", y: "#f4bd21", g: "#36864b", b: "#237bbe",
};

const names: Record<string, string> = {
  S: "Bloqueio", R: "Inversão", D2: "+2", R2: "Inversão +2", D4: "+4",
  A: "Descartar tudo", X: "Bloquear todos", W: "Curinga", WR4: "Inversão +4",
  W6: "+6", W8: "+8", W10: "+10", WA: "Curinga descartar tudo", WS: "Morte súbita",
};
export function cardName(card: string) {
  const color = colorOf(card);
  const tint = color ? {r: " vermelho", y: " amarelo", g: " verde", b: " azul"}[color] : "";
  const power = card.split("~")[1];
  return (names[symbol(card)] ?? symbol(card)) + tint + (power ? " amaldiçoado +" + power : "");
}

const ink = "#161518";
const paper = "#fffcf2";
const wildInks = { ...MERCY_COLORS, k: ink };
type Mini = [number, number, keyof typeof wildInks];
// Coordinates are optical layouts. Each visible edge belongs to one printed card.
const spreads: Record<number, Mini[]> = {
  2: [[50,57,"b"],[40,70,"g"]],
  4: [[60,51,"y"],[47,60,"b"],[33,77,"g"],[48,70,"r"]],
  6: [[55,46,"b"],[66,57,"r"],[43,56,"y"],[55,73,"g"],[33,69,"r"],[43,80,"b"]],
  8: [[53,44,"y"],[65,49,"g"],[40,53,"b"],[54,60,"k"],[30,65,"y"],[64,68,"r"],[43,74,"g"],[52,82,"b"]],
  10: [[50,44,"y"],[63,48,"g"],[38,48,"b"],[47,57,"k"],[28,61,"y"],[59,60,"b"],[31,80,"r"],[39,70,"g"],[63,73,"r"],[48,82,"k"]],
};
function Reverse() {
  return <g fill={paper} stroke={ink} strokeWidth="2.8" strokeLinejoin="round">
    <path d="M25 0C24-11 28-20 37-27L46-34 42-39 65-38 61-15 55-21 43-13Q34-7 32 3Z" transform="translate(10 68) scale(.88)"/>
    <path d="M25 0C24-11 28-20 37-27L46-34 42-39 65-38 61-15 55-21 43-13Q34-7 32 3Z" transform="rotate(180 48 72) translate(10 68) scale(.88)"/>
  </g>;
}
function DrawMark({ count, wild, reverse }: { count: number; wild: boolean; reverse: boolean }) {
  const w = count <= 4 ? 22 : 17, h = count <= 4 ? 33 : 27;
  return <g>
    <g transform="translate(0 8)">
      {spreads[count]?.map(([x,y,c],i) => <g key={i} transform={`translate(${x-w/2} ${y-h/2})`}>
        <rect x="-1.2" y="1.5" width={w} height={h} rx="2.2" fill={ink}/>
        <rect width={w} height={h} rx="2" fill={wild ? wildInks[c] : paper} stroke={ink} strokeWidth="1.8"/>
        {wild && c==="k" ? <ellipse cx={w/2} cy={h/2} rx={w*.32} ry={h*.45} transform={`rotate(25 ${w/2} ${h/2})`} fill={paper}/> :
          <path d={`M2 ${h-4}V3Q2 2 4 2H${w-3}`} fill="none" stroke="white" opacity=".45" strokeWidth=".85"/>}
      </g>)}
    </g>
    {reverse && <g transform="translate(11 15) scale(.78)"><Reverse/></g>}
  </g>;
}
function DiscardMark({ wild }: { wild: boolean }) {
  return <g stroke={ink} strokeWidth="2.3" strokeLinejoin="round">
    {[[-24,"b"],[-9,"g"],[7,"y"],[21,"r"]].map(([angle,c]) =>
      <rect key={c} x="39" y="43" width="18" height="27" rx="2" transform={`rotate(${angle} 47 85)`} fill={wild?MERCY_COLORS[c as Color]:paper}/>)}
    <path d="M57 70q1 12-13 17l1-5-9 9 12 2-2-4q14-5 16-19Z" fill={ink} strokeWidth=".6"/>
    {[4,2,0].map(y=><path key={y} transform={`translate(0 ${y})`} d="m27 91 25-1-3 10-26 1Z" fill={paper}/>)}
  </g>;
}
function FaceMark({ value, count, wild }: { value: string; count: number; wild: boolean }) {
  if (count) return <DrawMark count={count} wild={wild} reverse={value==="R2"||value==="WR4"}/>;
  if (/^\d$/.test(value)) return <g fill={paper} stroke={ink} paintOrder="stroke" strokeLinejoin="round" textAnchor="middle">
    <text x="48" y="94" strokeWidth="4.5" fontSize="65">{value}</text>
    {(value==="6"||value==="9")&&<path d="M35 100h26" strokeWidth="4"/>}
  </g>;
  if (value==="R") return <Reverse/>;
  if (value==="A"||value==="WA") return <DiscardMark wild={wild}/>;
  if (value==="S") return <g fill="none">{[11,6.8].map((w,i)=><g key={w} stroke={i?paper:ink} strokeWidth={w}><circle cx="48" cy="72" r="19"/><path d="m35 86 26-28"/></g>)}</g>;
  if (value==="X") return <g strokeLinejoin="round">{[8,4.6].map((w,i)=><path key={w} d="M64 84a21 21 0 1 1 4-15m-14-3 14 10 10-14Z" fill="none" stroke={i?paper:ink} strokeWidth={w}/>)}</g>;
  if (value==="W") return <g transform="translate(48 72) rotate(29)" stroke={ink} strokeWidth="1.6">
    {(["r","y","g","b"] as const).map((c,i)=><path key={c} transform={`scale(1 1.48) rotate(${i*90})`} d="M0 0V-20A20 20 0 0 1 20 0Z" fill={MERCY_COLORS[c]}/>)}
  </g>;
  return <g stroke={ink} strokeLinejoin="round">
    <path d="M48 44c-14 0-24 11-23 25 0 10 5 14 11 17l2 9h20l2-9c8-4 12-11 12-20-1-13-10-22-24-22Z" fill={ink} strokeWidth="3"/>
    <path d="M30 62q7-17 24-12M33 71l10 4-1 6c-7 1-10-3-9-10Zm30 0-10 4 1 6c7 1 10-3 9-10Z" fill="#e96351" stroke="none"/>
    <path d="m48 78-3 7h6Z" fill={paper}/>
    <text x="48" y="100" textAnchor="middle" fontSize="21" fill={paper} strokeWidth="4" paintOrder="stroke">24</text>
  </g>;
}

/* Torn, burnt card stock. Generated per face (stable across renders): a ragged
   outline, a few deep tears that expose the dark aura behind the card, paper
   fibres on the torn lips and glowing fissures running inward. The two index
   corners are never torn so the card stays readable. */
function hash(text: string) { let h = 2166136261; for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; }
function rng(seed: number) { let s = seed || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
type Torn = { outline: string; lips: string; cracks: string };
const tornCache = new Map<string, Torn>();
function tornCard(face: string): Torn {
  const hit = tornCache.get(face); if (hit) return hit;
  const random = rng(hash(face));
  // rounded rectangle, sampled every unit of arc length, clockwise from the top edge
  const x0 = .8, y0 = .8, x1 = 95.2, y1 = 143.2, r = 9.2, pts: Array<[number, number, number, number]> = [];
  const edge = (ax: number, ay: number, bx: number, by: number, nx: number, ny: number) => {
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay)));
    for (let i = 0; i < n; i++) pts.push([ax + (bx - ax) * i / n, ay + (by - ay) * i / n, nx, ny]);
  };
  const arc = (cx: number, cy: number, from: number) => {
    for (let i = 0; i < 14; i++) { const a = (from + i / 14 * 90) * Math.PI / 180; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); }
  };
  edge(x0 + r, y0, x1 - r, y0, 0, -1); arc(x1 - r, y0 + r, -90);
  edge(x1, y0 + r, x1, y1 - r, 1, 0); arc(x1 - r, y1 - r, 0);
  edge(x1 - r, y1, x0 + r, y1, 0, 1); arc(x0 + r, y1 - r, 90);
  edge(x0, y1 - r, x0, y0 + r, -1, 0); arc(x0 + r, y0 + r, 180);
  const n = pts.length;
  // fine, slightly fibrous raggedness all around
  const lattice = Array.from({ length: Math.ceil(n / 3) + 2 }, random);
  const rough = (i: number) => { const f = i / 3, k = Math.floor(f), t = f - k, a = lattice[k % lattice.length]!, b = lattice[(k + 1) % lattice.length]!; return a + (b - a) * t * t * (3 - 2 * t); };
  const depth = pts.map((_, i) => .25 + rough(i) * .85 + random() * .45);
  // a few deep tears, never under the index corners
  const safe = (i: number) => { const [x, y] = pts[i]!; return Math.hypot(x, y) > 46 && Math.hypot(96 - x, 144 - y) > 46; };
  const tears: Array<{ at: number; deep: number }> = [];
  const want = 3 + Math.floor(random() * 2);
  for (let tries = 0; tears.length < want && tries < 120; tries++) {
    const at = Math.floor(random() * n);
    if (!safe(at) || tears.some(t => Math.min(Math.abs(t.at - at), n - Math.abs(t.at - at)) < 40)) continue;
    const half = 5 + random() * 5, deep = 7 + random() * 7;
    for (let d = -Math.ceil(half); d <= Math.ceil(half); d++) {
      const i = (at + d + n) % n, k = 1 - Math.pow(Math.abs(d) / half, 1.25);
      if (k > 0) depth[i] = Math.max(depth[i]!, deep * k * (.72 + random() * .5));
    }
    tears.push({ at, deep });
  }
  const pos = pts.map(([x, y, nx, ny], i) => [x - nx * depth[i]!, y - ny * depth[i]!] as const);
  const f = (v: number) => v.toFixed(1);
  const outline = "M" + pos.map(([x, y]) => f(x) + " " + f(y)).join("L") + "Z";
  // torn lips: the stretches of the outline that were actually ripped
  let lips = "", open = false;
  pos.forEach(([x, y], i) => {
    if (depth[i]! > 2.2) { lips += (open ? "L" : "M") + f(x) + " " + f(y); open = true; } else open = false;
  });
  // glowing fissures running inward from the two deepest tears
  let cracks = "";
  for (const tear of [...tears].sort((a, b) => b.deep - a.deep).slice(0, 2)) {
    const [, , nx, ny] = pts[tear.at]!;
    let [x, y] = pos[tear.at]!;
    let a = Math.atan2(-ny, -nx) + (random() - .5) * .8;
    const steps = 4 + Math.floor(random() * 3);
    let path = "M" + f(x) + " " + f(y);
    let branch = "";
    for (let s = 0; s < steps; s++) {
      a += (random() - .5) * 1.1;
      const len = 3 + random() * 4.5 * (1 - s / steps);
      x += Math.cos(a) * len; y += Math.sin(a) * len;
      path += "L" + f(x) + " " + f(y);
      if (s === 1) { const b = a + (random() > .5 ? 1 : -1) * (.7 + random() * .5); branch = "M" + f(x) + " " + f(y) + "L" + f(x + Math.cos(b) * 4) + " " + f(y + Math.sin(b) * 4) + "L" + f(x + Math.cos(b + .4) * 7) + " " + f(y + Math.sin(b + .4) * 7); }
    }
    cracks += path + branch;
  }
  const torn = { outline, lips, cracks };
  tornCache.set(face, torn);
  return torn;
}
/* The aura is drawn by curseFx: inside the card for the pile, flights and
   dialogs, or in a shared overlay for the scrolling hand. */
function CurseAura({ card }: { card: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, host = canvas?.parentElement;
    if (!canvas || !host) return;
    return mountCurseAura(host, canvas, card);
  }, [card]);
  return <canvas ref={ref} className="mercy-curse-aura" aria-hidden="true" />;
}
type CardProps = {
  card: string; small?: boolean; onClick?: () => void; disabled?: boolean; selected?: boolean;
  doubled?: boolean; swapHands?: boolean; className?: string | undefined; size?: "xs"|"sm"|"md"|"lg"|undefined;
};
export const MercyCard = memo(function MercyCard({card,small,onClick,disabled,selected,doubled,swapHands=false,className="",size}: CardProps) {
  const id=useId(), color=colorOf(card), value=symbol(card), base=attack(card);
  const power=Number(card.split("~")[1]) || base*(doubled?2:1);
  const cursed=power>base, numeric=/^\d$/.test(value), reverse=value==="R2"||value==="WR4";
  const torn=useMemo(()=>cursed?tornCard(card.split("~")[0]!):null,[cursed,card]);
  const corner = base || numeric ? <g fill={paper} stroke={ink} strokeWidth="2.1" paintOrder="stroke">
    {reverse && <use href={`#${id}-reverse`} transform="translate(-3 1) scale(.32)"/>}
    <text x={reverse?22:8} y="25" fontSize={reverse?17:21} letterSpacing="-.9">{base?"+"+power:value}</text>
    {(value==="6"||value==="9")&&<path d="M9 28h11" stroke={paper} strokeWidth="1.5"/>}
    {swapHands&&value==="7"&&<path d="M9 31h13m-10-3-3 3 3 3m7-6 3 3-3 3" fill="none" stroke={paper} strokeWidth="1.5"/>}
    {swapHands&&value==="0"&&<path d="M19 29a5 4 0 1 0 0 4m-3-3 4 1 1-4" fill="none" stroke={paper} strokeWidth="1.5"/>}
  </g> : <use href={`#${id}-mark`} transform="translate(-6 -18) scale(.48)"/>;
  const graphic=<svg viewBox="0 0 96 144" className="mercy-print" data-swap-mark={swapHands&&(value==="0"||value==="7")?"true":"false"} aria-hidden="true" fontFamily="Arial, sans-serif" fontWeight="900">
    <defs>
      <linearGradient id={id+"-sheen"} x2=".85" y2="1" gradientUnits="objectBoundingBox">
        <stop stopColor="white" stopOpacity=".18"/><stop offset=".38" stopColor="white" stopOpacity="0"/>
        <stop offset="1" stopColor="#110b11" stopOpacity=".26"/>
      </linearGradient>
      <clipPath id={id+"-trim"}><rect x="5" y="5" width="86" height="134" rx="7"/></clipPath>
      {torn&&<><clipPath id={id+"-curse-cut"}><path d={torn.outline}/></clipPath><radialGradient id={id+"-scorch"} cx=".5" cy=".46" r=".72"><stop offset=".42" stopColor="#130508" stopOpacity="0"/><stop offset=".78" stopColor="#1a0409" stopOpacity=".3"/><stop offset="1" stopColor="#0c0205" stopOpacity=".9"/></radialGradient></>}
      <g id={id+"-mark"}><FaceMark value={value} count={base} wild={!color}/></g>
      {reverse&&<g id={id+"-reverse"}><Reverse/></g>}
      <g id={id+"-index"}>{corner}</g>
    </defs>
    <g clipPath={torn?`url(#${id}-curse-cut)`:undefined}>
    <rect x=".8" y=".8" width="94.4" height="142.4" rx="9.2" fill="#111013" stroke="#575052" strokeWidth="1.6"/>
    <g clipPath={`url(#${id}-trim)`}>
      <rect x="5" y="5" width="86" height="134" fill={color?MERCY_COLORS[color]:"#171619"}/>
      <rect x="5" y="5" width="86" height="134" fill={`url(#${id}-sheen)`}/>
      <ellipse cx="48" cy="72" rx={color?33:34} ry="59" transform="rotate(28 48 72)" fill={color?"none":"#f5f1e7"} stroke={ink} strokeWidth={color?3.6:1.6}/>
      <g fill="none" stroke="#fff4d9" opacity=".25" strokeWidth=".65"><path d="m4 37 10-6m-9 9 5-3m60 81 9-3m-5 4 12-4M63 5l11 9m-2-3 4 2M9 121l5 6 4 1m66-85 9-3"/><path d="m5 8 14-2m60 130 12-4" strokeWidth="1.4"/></g>
      {torn&&<rect x="5" y="5" width="86" height="134" fill={`url(#${id}-scorch)`}/>}
      <use href={`#${id}-mark`}/>
      {cursed&&<g transform="translate(48 109)"><path d="M-22-7-17-11H22l-3 18-4 3h-38Z" fill="#201720" stroke="#c08c78" strokeWidth="1.2"/><text y="5" textAnchor="middle" fontSize="17" fill={paper}>+{power}</text></g>}
      <use href={`#${id}-index`}/><use href={`#${id}-index`} transform="rotate(180 48 72)"/>
    </g>
    {torn&&<g fill="none" strokeLinejoin="round" strokeLinecap="round">
      {/* charred rim fading inward, torn paper fibres, then the live embers */}
      <path d={torn.outline} stroke="#0b0205" strokeWidth="9" opacity=".22"/>
      <path d={torn.outline} stroke="#0b0205" strokeWidth="5" opacity=".38"/>
      <path d={torn.lips} stroke="#e6d6c0" strokeWidth="1.6" opacity=".7"/>
      <path d={torn.lips} stroke="#130307" strokeWidth="4.2" opacity=".55" transform="translate(48 72) scale(.985) translate(-48 -72)"/>
      <path d={torn.outline} stroke="#1a0409" strokeWidth="1.8"/>
      <path d={torn.cracks} stroke="#0c0206" strokeWidth="3"/>
      <path d={torn.cracks} className="mercy-curse-fissure" stroke="#e0354d" strokeWidth="1"/>
      <path d={torn.outline} className="mercy-curse-smoulder" pathLength="100" stroke="#ff4a5c" strokeWidth="1.5"/>
    </g>}
    </g>
  </svg>;
  const contents=<>{cursed&&<><span className="mercy-curse-core" aria-hidden="true"/><CurseAura card={card}/></>}{graphic}</>;
  const classes=["mercy-card",size&&"mercy-size-"+size,small&&"mercy-card-small",selected&&"mercy-card-selected",cursed&&"mercy-cursed",className].filter(Boolean).join(" ");
  return onClick?<button type="button" className={classes} disabled={disabled} onClick={onClick} aria-label={cardName(card)} aria-pressed={selected} data-cursed={cursed||undefined}>{contents}</button>:<span className={classes} data-cursed={cursed||undefined}>{contents}</span>;
});

export function MercyBack({className="",size}: Pick<CardProps,"size"|"className"> = {}) {
  return <span className={`mercy-card mercy-back ${size?"mercy-size-"+size:""} ${className}`} aria-hidden="true"><span className="mercy-back-art"><img src="/logo-uno-no-mercy.webp" alt="" draggable={false}/></span></span>;
}
export function MercyToken({dark=false}:{dark?:boolean}) {
  const id=useId();
  return <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
    <defs><linearGradient id={id} x2=".7" y2="1"><stop stopColor={dark?"#ff927e":"#fff0bd"}/><stop offset=".43" stopColor={dark?"#cf3341":"#ba905b"}/><stop offset=".58" stopColor={dark?"#621725":"#715338"}/><stop offset="1" stopColor={dark?"#e55b58":"#ddc297"}/></linearGradient></defs>
    <circle cx="40" cy="41" r="36" fill="#2d1920" stroke="#1b1417" strokeWidth="3"/>
    <circle cx="40" cy="39" r="35" fill={`url(#${id})`}/>
    <circle cx="40" cy="39" r="31" fill="none" stroke="#161013" strokeDasharray="1.3 3.6" strokeWidth="3"/>
    <circle cx="40" cy="39" r="27.5" fill={dark?"#39151e":"#342d29"} stroke="#160f13" strokeWidth="2"/>
    <path d="m26 23 14 3 14-3v18c0 10-7 16-14 20-8-4-14-10-14-20Z" fill={dark?"#e9c6b1":"#f3dfb9"} stroke={`url(#${id})`} strokeWidth="2"/>
    <path d={dark?"m29 34 9 5-6 2Zm22 0-9 5 6 2ZM32 51q8-17 16 0-8-6-16 0Z":"M29 39q4-11 9-2-5-2-9 2Zm13-2q5-9 9 2-5-4-9-2ZM31 44q9 6 18 0-7 20-18 0Z"} fill={dark?"#811623":"#322728"}/>
  </svg>;
}
