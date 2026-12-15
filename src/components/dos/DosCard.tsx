import type {CSSProperties} from "react";
import {Ban,Repeat2,Eye,Bomb,ShieldOff,LockKeyhole,Link2,Scan,Sparkles,OctagonX,Hash} from "lucide-react";
import {cn} from "@/lib/utils";

// DOS Pro cards share the UNO Pro card frame (paper border, tilted oval) and
// add the exclusive faces: 10, colored +4, Trava, Hashtag, Interdição, Par and TRES.
const INNER:Record<string,string>={r:"bg-uno-r",y:"bg-uno-y",g:"bg-uno-g",b:"bg-uno-b"};
const INK:Record<string,string>={r:"text-uno-r",y:"text-uno-y",g:"text-uno-g",b:"text-uno-b"};
export type DosCardSize="xs"|"sm"|"md"|"lg";
const WIDTH:Record<DosCardSize,string>={xs:"w-7",sm:"w-11",md:"w-[4.1rem] sm:w-[5rem]",lg:"w-[5.4rem] sm:w-28"};
const COLOR_PT:Record<string,string>={r:"Vermelho",y:"Amarelo",g:"Verde",b:"Azul"};
const COLOR_EN:Record<string,string>={r:"Red",y:"Yellow",g:"Green",b:"Blue"};
export const dosColor=(c:string)=>/^[rygb]/.test(c)?c[0]!:null;
export const dosSymbol=(c:string)=>dosColor(c)?c.slice(1):c;
export function dosCardName(card:string,en=false):string{
  const s=dosSymbol(card),color=dosColor(card);
  const wilds:Record<string,[string,string]>={W:["Coringa","Wild"],W4:["Coringa +4","Wild +4"],W5:["Coringa +5","Wild +5"],WD:["Coringa Dobro","Double Wild"],X:["Coringa Detetive","Detective Wild"],B:["Coringa Bomba","Bomb Wild"],N:["Coringa Negação","Negation Wild"],Q:["Coringa Espelho","Mirror Wild"],WI:["Coringa Interdição","Interdiction Wild"],WP:["Coringa Par","Even Wild"],W3:["Coringa TRES","TRES Wild"]};
  if(!color)return (wilds[card]??[card,card])[en?1:0];
  const names:Record<string,[string,string]>={D:["+2","+2"],D4:["+4","+4"],S:["Bloqueio","Block"],R:["Inversão","Reverse"],T:["+2 Volta","+2 Reverse"],L:["Cadeado","Padlock"],K:["Trava","Chain Lock"],"#":["Hashtag","Hashtag"]};
  const n=(names[s]??[s,s])[en?1:0];
  return `${n} ${(en?COLOR_EN:COLOR_PT)[color]}`;
}
function Face({card,corner}:{card:string;corner?:boolean}){
  const s=dosSymbol(card);
  const icon=(big:string,small:string)=>corner?small:big;
  if(s==="S")return <Ban className={icon("size-[44cqw]","size-[16cqw]")} strokeWidth={3}/>;
  if(s==="R")return <Repeat2 className={icon("size-[46cqw]","size-[16cqw]")} strokeWidth={3}/>;
  if(s==="L")return <LockKeyhole className={icon("size-[46cqw]","size-[17cqw]")} strokeWidth={3}/>;
  if(s==="K")return <span className="relative flex items-center justify-center">
    <Link2 className={cn("absolute -rotate-45 opacity-80",icon("size-[64cqw]","size-[22cqw]"))} strokeWidth={2.4}/>
    <LockKeyhole className={cn("relative",icon("size-[38cqw]","size-[14cqw]"))} strokeWidth={3}/>
  </span>;
  if(s==="#")return <Hash className={icon("size-[50cqw]","size-[17cqw]")} strokeWidth={3.4}/>;
  if(s==="T")return <span className="flex flex-col items-center justify-center leading-none"><Repeat2 className={icon("size-[39cqw]","size-[15cqw]")} strokeWidth={3}/><span className={icon("text-[33cqw]","text-[14cqw]")}>+2</span></span>;
  const label=(text:string,Icon?:typeof Eye,size=12)=><span className="flex w-[88cqw] flex-col items-center justify-center leading-none">
    {Icon?<Icon className={icon("size-[42cqw]","size-[18cqw]")} strokeWidth={3}/>:null}
    {!corner&&<span className="mt-[3cqw] whitespace-nowrap font-display font-black not-italic tracking-[-.05em]" style={{fontSize:size+"cqw"}}>{text}</span>}
  </span>;
  if(s==="X")return label("DETETIVE",Eye,12.5);
  if(s==="B")return label("BOMBA",Bomb,16);
  if(s==="N")return label("NEGAÇÃO",ShieldOff,10.5);
  if(s==="WI")return label("INTERDIÇÃO",OctagonX,9.5);
  if(s==="WD")return <span className="flex w-[88cqw] flex-col items-center justify-center leading-none"><span className={icon("text-[43cqw]","text-[15cqw]")}>×2</span>{!corner&&<span className="mt-[2cqw] text-[13cqw] font-black not-italic tracking-tight">DOBRO</span>}</span>;
  if(s==="WP")return <span className="flex w-[88cqw] flex-col items-center justify-center leading-none"><span className={icon("text-[30cqw]","text-[13cqw]")}>2·4·6</span>{!corner&&<span className="mt-[3cqw] text-[16cqw] font-black not-italic tracking-tight">PAR</span>}</span>;
  if(s==="W3")return <span className="flex w-[88cqw] flex-col items-center justify-center leading-none"><span className={icon("text-[50cqw]","text-[17cqw]")}>3</span>{!corner&&<span className="mt-[1cqw] text-[16cqw] font-black not-italic tracking-tight">TRES</span>}</span>;
  const text=s==="D"?"+2":s==="D4"||s==="W4"?"+4":s==="W5"?"+5":s;
  return <span className={cn(corner?"text-[17cqw]":text.length>1?"text-[36cqw]":"text-[50cqw]",(s==="6"||s==="9")&&"underline decoration-[0.08em] underline-offset-[0.1em]")}>{text}</span>;
}
export function DosCard({card,size="md",className,mirrorAs,as,style,en=false}:{card:string;size?:DosCardSize;className?:string|undefined;mirrorAs?:string|null|undefined;as?:number|null|undefined;style?:CSSProperties|undefined;en?:boolean}){
  const mirror=card==="Q",face=mirror?(mirrorAs&&mirrorAs!=="Q"?mirrorAs:null):card;
  const color=face?dosColor(face):null,wild=!color;
  const hashAs=dosSymbol(card)==="#"&&as!=null;
  return <div role="img" aria-label={dosCardName(card,en)+(hashAs?` = ${as}`:"")} style={style}
    className={cn("@container relative aspect-[2/3] shrink-0 select-none rounded-[12%] bg-uno-paper p-[6%] shadow-card",WIDTH[size],mirror&&"uno-mirror-card",className)}>
    <div className={cn("relative flex h-full w-full items-center justify-center overflow-hidden rounded-[9%]",wild?"bg-uno-w dos-wild-bg":INNER[color!])}>
      <div className={cn("absolute left-1/2 top-1/2 h-[92%] w-[66%] -translate-x-1/2 -translate-y-1/2 rotate-[28deg] rounded-[50%]",wild?"bg-wild":"bg-uno-paper")}/>
      <div className={cn("relative z-10 flex items-center justify-center font-display font-black italic leading-none",wild?"text-uno-paper drop-shadow-[0_2px_0_var(--uno-ink)]":INK[color!])}>
        {size!=="xs"&&(mirror&&!face?<span className="relative flex flex-col items-center"><Scan className="size-[42cqw]" strokeWidth={2.5}/><Sparkles className="absolute -right-[14cqw] -top-[8cqw] size-[19cqw]"/></span>:face==="W"?null:<Face card={face??card}/>)}
      </div>
      {size!=="xs"&&<>
        <div className="absolute left-[7%] top-[5%] z-10 font-display font-black italic leading-none text-uno-paper drop-shadow-[0_1px_0_var(--uno-ink)]">{face==="W"?<span className="block size-[14cqw] rounded-full bg-wild ring-1 ring-uno-paper"/>:mirror&&!face?<Scan className="size-[16cqw]"/>:<Face card={face??card} corner/>}</div>
        <div className="absolute bottom-[5%] right-[7%] z-10 rotate-180 font-display font-black italic leading-none text-uno-paper drop-shadow-[0_1px_0_var(--uno-ink)]">{face==="W"?<span className="block size-[14cqw] rounded-full bg-wild ring-1 ring-uno-paper"/>:mirror&&!face?<Scan className="size-[16cqw]"/>:<Face card={face??card} corner/>}</div>
      </>}
      {hashAs&&<div key={as} className="dos-hash-morph absolute inset-0 z-20 flex items-center justify-center"><span className={cn("rounded-full bg-uno-paper px-[8cqw] font-display text-[44cqw] font-black italic leading-none shadow-lg",INK[color!])}>{as}</span></div>}
    </div>
    {mirror&&<div aria-hidden className="uno-mirror-sheen pointer-events-none absolute inset-[6%] z-20 rounded-[9%]"/>}
  </div>;
}
export function DosBack({size="md",className}:{size?:DosCardSize;className?:string}){
  return <div aria-hidden className={cn("@container relative aspect-[2/3] shrink-0 rounded-[12%] bg-uno-paper p-[6%] shadow-card",WIDTH[size],className)}>
    <div className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-[9%] bg-[#2a0d09]">
      <div className="absolute left-1/2 top-1/2 h-[92%] w-[66%] -translate-x-1/2 -translate-y-1/2 rotate-[28deg] rounded-[50%] bg-gradient-to-br from-orange-500 via-red-600 to-red-900"/>
      {size!=="xs"&&<img src="/logo-dos-pro.webp" alt="" draggable={false} className="relative z-10 w-[95%] object-contain drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]"/>}
    </div>
  </div>;
}
