import {colorOf,symbol,face,attack,type Color} from "../../../server/noMercy.js";
export const MERCY_COLORS:Record<Color,string>={r:"#cb1828",y:"#edb919",g:"#218847",b:"#1375be"};
const names:Record<string,string>={S:"Bloqueio",R:"Inversão",D2:"+2",R2:"Inversão +2",D4:"+4",A:"Descartar tudo",X:"Bloquear todos",W:"Curinga",WR4:"Inversão +4",W6:"+6",W8:"+8",W10:"+10",WA:"Curinga descartar tudo",WS:"Morte súbita"};
export function cardName(c:string){return (names[symbol(c)]??symbol(c))+(colorOf(c)?({r:" vermelho",y:" amarelo",g:" verde",b:" azul"}[colorOf(c)!]):"")+(c.includes("~")?" amaldiçoado +"+c.split("~")[1]:"");}
function Stack({wild=false,count=3}:{wild?:boolean;count?:number}){return <g transform="translate(36 53) rotate(-12)">{Array.from({length:Math.min(6,count)},(_,i)=><rect key={i} x={-19+(i%3)*13} y={-25+Math.floor(i/3)*17} width="21" height="30" rx="2.5" fill={wild?Object.values(MERCY_COLORS)[i%4]:"white"} stroke="#090909" strokeWidth="2.5"/>)}</g>}
function Reverse(){return <g fill="white" stroke="#090909" strokeWidth="3" strokeLinejoin="round"><path d="M18 47 46 24 46 16 62 30 48 49 48 39 28 57Z"/><path d="M54 55 26 78 26 86 10 72 24 53 24 63 44 45Z"/></g>}
function Skip(){return <g fill="none" stroke="#080808" strokeWidth="11"><circle cx="36" cy="52" r="19"/><path d="m23 65 26-26"/></g>}
function SkipWhite(){return <g><Skip/><g fill="none" stroke="white" strokeWidth="6"><circle cx="36" cy="52" r="19"/><path d="m23 65 26-26"/></g></g>}
function RingArrow(){return <g stroke="#090909" strokeWidth="9" fill="none"><path d="M54 45a19 19 0 1 0 0 15"/><path d="m46 44 13 4 4-14" strokeLinejoin="round"/><g stroke="white" strokeWidth="5"><path d="M54 45a19 19 0 1 0 0 15"/><path d="m46 44 13 4 4-14" strokeLinejoin="round"/></g></g>}
function Discard({wild}:{wild:boolean}){return <g><g transform="translate(18 20) rotate(-12)"><rect x="0" y="0" width="17" height="24" rx="2" fill={wild?"#1879c6":"white"} stroke="#111" strokeWidth="2"/><rect x="11" y="2" width="17" height="24" rx="2" fill={wild?"#e8c320":"white"} stroke="#111" strokeWidth="2"/><rect x="22" y="5" width="17" height="24" rx="2" fill={wild?"#c92329":"white"} stroke="#111" strokeWidth="2"/></g><path d="M49 47Q49 64 32 68" fill="none" stroke="#080808" strokeWidth="3" markerEnd="none"/><path d="m26 68 12-8-1 10Z" fill="#080808"/>{[4,2,0].map(n=><rect key={n} x="20" y={75+n} width="30" height="13" rx="2" fill="white" stroke="#111" strokeWidth="2"/>)}</g>}
export function MercyCard({card,small=false,onClick,disabled=false,selected=false,doubled=false,className="",size}:{card:string;small?:boolean;onClick?:()=>void;disabled?:boolean;selected?:boolean;doubled?:boolean;className?:string|undefined;size?:"xs"|"sm"|"md"|"lg"|undefined}){
  const s=symbol(card),col=colorOf(card),wild=!col,n=doubled?attack(card)*2:Number(card.split("~")[1]||attack(card)),cursed=doubled||card.includes("~");
  const label=attack(card)?(s.startsWith("R")||s==="WR4"?"↔":"")+"+"+n:(({S:"⊘",R:"↔",X:"↻",A:"▱",WA:"▱",WS:"24",W:"✦"} as Record<string,string>)[s]??s);
  const number=/^[0-9]$/.test(s);
  const graphic=<svg viewBox="0 0 72 106" className="block h-full w-full" aria-hidden="true">
    <rect x="1" y="1" width="70" height="104" rx="7" fill="#080808" stroke="#3c3636" strokeWidth="1"/>
    <rect x="5" y="5" width="62" height="96" rx="6" fill={col?MERCY_COLORS[col]:"#0a0a0b"}/>
    <ellipse cx="36" cy="53" rx="23" ry="40" transform="rotate(29 36 53)" fill={wild?"#f5f4ef":"none"} stroke={wild?"none":"#0a0a0a"} strokeWidth="3.8"/>
    <g opacity=".22" stroke="#fff" strokeWidth=".6"><path d="m8 14 7-2m41 4 5 10m-46 38 5-5m31 31 11-8m-50 13 4-3m38-56 9-4m-37 7 2-8m-14 45 3-3m34-11 6-2"/><path d="m6 5 13 23 8 1 4 10m34 63-10-16-7-3" fill="none"/></g>
    {number?<><text x="36" y="70" textAnchor="middle" fontFamily="Arial,sans-serif" fontWeight="900" fontSize="49" fill="white" stroke="#080808" strokeWidth="2.7" paintOrder="stroke">{s}</text>{s==="0"&&<path d="m21 80 30 0m-6-4 7 4-7 4" stroke="white" strokeWidth="2" fill="none"/>}{s==="7"&&<path d="m22 79 27 0m-22-4-6 4 6 4m16-8 6 4-6 4" stroke="white" strokeWidth="2" fill="none"/>}</>:
     s==="S"?<SkipWhite/>:s==="R"?<Reverse/>:s==="X"?<RingArrow/>:s==="A"||s==="WA"?<Discard wild={wild}/>:s==="W"?<g transform="translate(36 53) rotate(29)"><path d="M0 0V-28A17 28 0 0 1 17 0Z" fill="#e5bb16"/><path d="M0 0H17A17 28 0 0 1 0 28Z" fill="#218847"/><path d="M0 0V28A17 28 0 0 1-17 0Z" fill="#1375be"/><path d="M0 0H-17A17 28 0 0 1 0-28Z" fill="#cb1828"/><ellipse rx="17" ry="28" fill="none" stroke="#080808" strokeWidth="2"/></g>:
     s==="WS"?<g><path d="m36 24 19 12 6 19-12 20-13-6-13 6-12-20 6-19Z" fill="#c51626" stroke="#080808" strokeWidth="2.5"/><circle cx="27" cy="47" r="7" fill="#0b0b0b"/><circle cx="45" cy="47" r="7" fill="#0b0b0b"/><path d="m36 51-5 9h10Z" fill="#0b0b0b"/><text x="36" y="72" textAnchor="middle" fontSize="17" fontWeight="900" fill="white" stroke="#111" strokeWidth="1" paintOrder="stroke">24</text></g>:
     <><Stack wild={wild} count={n<=2?2:n<=4?4:6}/>{(s==="R2"||s==="WR4")&&<g transform="translate(14 20) scale(.62)"><Reverse/></g>}<text x="36" y="78" textAnchor="middle" fontSize="20" fontWeight="900" fill="white" stroke="#090909" strokeWidth="2.5" paintOrder="stroke">+{n}</text></>}
    <g fontFamily="Arial,sans-serif" fontWeight="900" fontSize={label.length>3?9:label.length>2?12:17} fill="white" stroke="#080808" strokeWidth="1.8" paintOrder="stroke"><text x="9" y="21">{label}</text><text x="9" y="21" transform="rotate(180 36 53)">{label}</text></g>
    {cursed&&<g><rect x="3" y="3" width="66" height="100" rx="7" fill="none" stroke="#000" strokeWidth="5"/><path d="M7 9 21 31 17 45 34 67 30 86M65 22 52 37 58 60 41 94" stroke="#0c0c0c" strokeWidth="3" opacity=".9" fill="none"/><text x="36" y="55" fontSize="27" fontWeight="900" textAnchor="middle" fill="#fff" stroke="#000" strokeWidth="4" paintOrder="stroke">+{n}</text></g>}
  </svg>;
  const cls="mercy-card "+(size?"mercy-size-"+size+" ":"")+className+" "+(small?"mercy-card-small ":"")+(selected?"mercy-card-selected ":"")+(cursed?"mercy-cursed ":"");
  return onClick?<button type="button" className={cls} disabled={disabled} onClick={onClick} aria-label={cardName(card)} aria-pressed={selected}>{graphic}</button>:<span className={cls}>{graphic}</span>;
}
export function MercyBack({className="",size}:{className?:string;size?:"xs"|"sm"|"md"|"lg"|undefined}={}){return <span className={"mercy-card mercy-back "+(size?"mercy-size-"+size+" ":"")+className}><span className="mercy-back-art"><img src="/logo-uno-no-mercy.webp" alt="" draggable={false}/></span></span>}
export function MercyToken({dark=false}:{dark?:boolean}){return <svg viewBox="0 0 80 80" className="h-full w-full" aria-hidden="true">
  <circle cx="40" cy="40" r="37" fill="#a80816" stroke="#ff4b42" strokeWidth="3"/>
  <circle cx="40" cy="40" r="30" fill="#171317" stroke="#5d111a" strokeWidth="3"/>
  <circle cx="40" cy="40" r="26" fill={dark?"#9c1726":"#330a10"} stroke="#d4d0c7" strokeWidth="1"/>
  <path d="M24 25Q40 15 56 25L55 47Q48 62 40 63 30 61 25 47Z" fill="#e9e3d9" stroke="#080808" strokeWidth="2"/>
  {dark?<g fill="none" stroke="#a41124" strokeWidth="4.5" strokeLinecap="round"><path d="m28 35 9 5m15-5-9 5M32 52q8-12 16 0"/></g>:<g fill="none" stroke="#161316" strokeWidth="4" strokeLinecap="round"><path d="M29 37q4-6 8 0m6 0q4-6 8 0M30 46q10 17 20 0"/></g>}
  <text x="40" y="15" fontSize="8" textAnchor="middle" fontWeight="900" fill="#e9c12b">UNO</text>
</svg>}
