import { useId, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { attack, colorOf, type Action, type MercyEvent } from "../../../server/noMercy.js";
import { galleryAvatar } from "../uno/PlayerAvatar";
import { useLanguage } from "@/lib/uno/i18n";
import { MERCY_COLORS, MercyBack, MercyCard, MercyToken } from "./MercyCard";

const branches = [
  "M15 0 34 -6 30 -14 56 -19 49 -26 80 -38 M49 -26 61 -41 73 -46",
  "M19 3 35 11 41 6 59 22 68 17 91 31 M59 22 65 33 76 36",
  "M8 22 16 36 12 42 28 51 26 61 45 80 M28 51 41 54 49 67",
  "M-7 24 -17 41 -13 52 -29 59 -31 78 M-17 41 -28 44 -33 51",
  "M-14 5 -32 12 -36 6 -56 22 -64 17 -85 29 M-56 22 -58 33 -74 40",
  "M-13 -12 -24 -21 -33 -18 -38 -33 -52 -36 -64 -61 M-38 -33 -35 -47 -47 -63",
  "M3 -22 4 -36 14 -41 10 -50 23 -62 21 -76",
];
// Rays leaving the card that has just countered a smaller attack. They flicker, then dissipate.
export function MercyDischarge({card}:{card:string}) {
  const id=useId(), color=colorOf(card), value=Number(card.split("~")[1])||attack(card);
  return <svg viewBox="-100 -90 200 180" className="mercy-discharge" aria-hidden="true"
    style={{"--arc-color":color?MERCY_COLORS[color]:"#e0405c","--arc-scale":value>=8?1.18:.98} as CSSProperties}>
    <defs><g id={id}>{branches.map(d=><path key={d} d={d} pathLength="1"/>)}</g></defs>
    <ellipse className="mercy-impact-ring" rx="24" ry="19"/>
    <ellipse className="mercy-impact-ring mercy-impact-ring-late" rx="24" ry="19"/>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <g className="mercy-arc-a">
        <use href={"#"+id} className="mercy-arc-envelope"/>
        <use href={"#"+id} className="mercy-arc-filament"/>
      </g>
      <g className="mercy-arc-b" transform="rotate(27) scale(.84)">
        <use href={"#"+id} className="mercy-arc-envelope"/>
        <use href={"#"+id} className="mercy-arc-filament"/>
      </g>
      <g className="mercy-impact-sparks" stroke="#ffe5ad" strokeWidth="1.8">
        <path d="m65-38 4-3m7 4 5-2m-50-29 2-4m-91 48-4-2m-7 13-3 1m35 56-3 3m76-2 2 3m18-39 5 1"/>
      </g>
    </g>
  </svg>;
}

// Wedges around an off-center impact point: every piece uses the same portrait and meets its neighbours.
const rim:[number,number][]=[[0,0],[31,0],[62,0],[100,0],[100,27],[100,66],[100,100],[68,100],[34,100],[0,100],[0,69],[0,36]];
const impactPoint:[number,number]=[47,51];
const shards=rim.map((a,i)=>{
  const b=rim[(i+1)%rim.length]!;
  const cx=(a[0]+b[0]+impactPoint[0])/3-impactPoint[0], cy=(a[1]+b[1]+impactPoint[1])/3-impactPoint[1];
  return {clip:[impactPoint,a,b].map(([x,y])=>x+"% "+y+"%").join(","),x:Math.round(cx*(3+i%3*.7)),y:Math.round(cy*(2.8+i%2)),r:(i%2?1:-1)*(35+i*11)};
});
// Three growth stages, so the portrait visibly gives way before it bursts.
const cracks=[
  "M47 51 55 38 52 29 62 17M47 51 34 57 27 55",
  "M62 17 58 8 62 0M52 29 38 20 31 0M27 55 14 66 0 69M47 51 61 58 77 55 100 66M47 51 44 70 34 82 34 100",
  "M55 38 74 33 100 27M27 55 15 39 0 36M44 70 57 80 68 100M61 58 74 78 100 100M38 20 20 17 0 0M62 17 80 11 100 0",
];
const embers=Array.from({length:26},(_,i)=>({
  "--ember-x":((i*37)%100)+"%","--ember-delay":-((i*.37)%3.4)+"s","--ember-time":2.6+(i%5)*.45+"s",
  "--ember-drift":((i%7)-3)*14+"px","--ember-size":2+(i%3)+"px",
} as CSSProperties));
export function MercyEmbers({count=26}:{count?:number}) {
  return <div className="mercy-embers" aria-hidden="true">{embers.slice(0,count).map((style,i)=><i key={i} style={style}/>)}</div>;
}
export function MercyCoin() {
  return <span className="mercy-coin">
    {[-3,-2,-1,0,1,2,3].map(z=><i key={z} className="mercy-coin-edge" style={{transform:`translateZ(${z}px)`}}/>)}
    <span className="mercy-coin-face"><MercyToken/></span>
    <span className="mercy-coin-face mercy-coin-reverse"><MercyToken/></span>
  </span>;
}

type Point = {x:number;y:number};
type Seat = Point & {id:string};
type Geometry = { seats:Seat[]; deck:Point; focus:Point; hand:Point };
function center(element:Element|null, fallback:Point):Point {
  if(!element)return fallback;
  const r=element.getBoundingClientRect();
  return {x:r.left+r.width/2,y:r.top+r.height/2};
}
function CardFlight({from,to,delay,angle=0}:{from:Point;to:Point;delay:number;angle?:number}) {
  return <span className="mercy-route-card" style={{
    left:from.x,top:from.y,"--fly-x":to.x-from.x+"px","--fly-y":to.y-from.y+"px",
    "--angle":angle+"deg","--start":delay+"ms",
  } as CSSProperties}><MercyBack/></span>;
}
type EventProps = {
  event:MercyEvent; choice:boolean; name:string; portrait:{avatar_index:number;avatar_url:string|null};
  out:string[]; me:string; act:(action:Action)=>void; busy:boolean; now:number;
};
export function MercyEventOverlay({event,choice,name,portrait,out,me,act,busy,now}:EventProps) {
  const {language}=useLanguage(), t=(pt:string,en:string)=>language==="en"?en:pt;
  const stage=useRef<HTMLDivElement>(null);
  const [layout,setLayout]=useState<Geometry|null>(null);
  // Late polling and reconnects join the authoritative timeline at its current frame.
  const [startOffset]=useState(()=>Math.max(0,Date.now()-event.at));
  const [source,setSource]=useState(portrait.avatar_url||galleryAvatar(portrait.avatar_index));
  const type=choice?"choice":event.type;
  useLayoutEffect(()=>{
    function measure(){
      const table=document.querySelector('[data-table-variant="mercy"]');
      if(!table||!stage.current)return;
      const focus=center(stage.current,{x:innerWidth/2,y:innerHeight/2});
      const deck=center(table.querySelector("[data-draw-pile]"),focus);
      const hand=center(table.querySelector("[data-my-hand]"),focus);
      const seats=Array.from(table.querySelectorAll<HTMLElement>("[data-player-seat]"),s=>({
        id:s.dataset["playerSeat"]!,...center(s.querySelector(".uno-seat-avatar"),focus),
      }));
      setLayout({seats,deck,focus,hand});
    }
    measure();
    const observer=new ResizeObserver(measure);
    if(stage.current)observer.observe(stage.current);
    const arena=document.querySelector(".mercy-photo-game .uno-photo-arena");
    if(arena)observer.observe(arena);
    window.addEventListener("resize",measure);
    return ()=>{observer.disconnect();window.removeEventListener("resize",measure);};
  },[]);
  const owner=layout?.seats.find(s=>s.id===event.id)??layout?.hand;
  const recipients=layout?.seats.filter(s=>!out.includes(s.id))??[];
  const title=event.type==="eliminated"?name+" "+t("eliminado","eliminated"):
    event.type==="revived"?name+" "+t("ressuscitou","returned"):
    event.type==="mercy"?name+" "+t("recebeu misericórdia","received mercy"):t("Morte súbita","Sudden death");
  const detail=event.type==="eliminated"?t("Com","With")+" "+(event.count??25)+" "+t("cartas na mão","cards in hand"):
    event.type==="sudden"?t("Todos compram até ficar com 24 cartas.","Everyone draws up to 24 cards."):t("7 cartas novas","7 new cards");
  const revival=type==="revived", showAvatar=revival||type==="eliminated"||choice;
  const phaseDuration=choice?12000:event.until-event.at;
  const left=Math.max(0,Math.min(1,(event.until-now)/phaseDuration));
  return <Dialog.Root open><Dialog.Portal>
    <Dialog.Overlay className="mercy-event-shade"/>
    <Dialog.Content className="mercy-scene" data-scene={type}
      onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()}
      style={{
        "--elapsed":-startOffset+"ms","--duration":phaseDuration+"ms",
        "--seat-x":(owner&&layout?owner.x-layout.focus.x:0)+"px",
        "--seat-y":(owner&&layout?owner.y-layout.focus.y:0)+"px",
      } as CSSProperties}>
      <div className="mercy-scene-backdrop" aria-hidden="true"><MercyEmbers/></div>
      <div className="mercy-scene-content">
        <div className="mercy-stage" ref={stage} aria-hidden="true">
          <span className="mercy-rays"/>
          <span className="mercy-stage-ring"/>
          <span className="mercy-shockwave"/><span className="mercy-shockwave mercy-shockwave-late"/>
          {showAvatar&&<div className="mercy-stage-avatar">
            <div className="mercy-quake">
              <div className="mercy-spirit">
                <svg className="mercy-spirit-tail" viewBox="0 0 100 60" preserveAspectRatio="none">
                  <path d="M8 0H92C90 20 80 24 82 36S70 52 60 42 52 58 44 48 30 46 34 36 12 22 8 0Z"/>
                </svg>
                <img className="mercy-id-photo" src={source} alt="" onError={()=>setSource(galleryAvatar(portrait.avatar_index))}/>
              </div>
              {!choice&&<><div className="mercy-shards">{shards.map(({clip,x,y,r})=>
                <img key={clip} src={source} alt="" style={{clipPath:"polygon("+clip+")","--shard-x":x+"%","--shard-y":y+"%","--shard-r":r+"deg"} as CSSProperties}/>)}</div>
                <svg className="mercy-fissures" viewBox="0 0 100 100">{cracks.map((d,i)=><g key={d} className={"mercy-crack mercy-crack-"+i}>
                  <path d={d} pathLength="1" stroke="#17070c" strokeWidth="3.4"/><path d={d} pathLength="1" stroke="#ffb08a" strokeWidth="1.1"/>
                </g>)}</svg></>}
            </div>
            {revival&&<i className="mercy-return-halo"/>}
          </div>}
          {(type==="mercy"||revival)&&<div className="mercy-stage-token"><MercyCoin/></div>}
          {type==="sudden"&&<div className="mercy-stage-card"><MercyCard card="WS"/></div>}
          <span className="mercy-flash"/>
        </div>
        <Dialog.Title className="mercy-scene-title">{title}</Dialog.Title>
        <Dialog.Description className="mercy-scene-detail">{detail}</Dialog.Description>
        {choice&&<div className="mercy-decision">{event.id===me?
          <><p>{t("Retorne e busque vingança","Return and seek revenge")}</p><div>
            <button className="mercy-primary mercy-revive-button" disabled={busy} onClick={()=>act({type:"revive"})}><span className="size-8"><MercyToken/></span>Mercy</button>
            <button disabled={busy} onClick={()=>act({type:"decline"})}>{t("Desistir","Decline")}</button>
          </div></>:<p>{t("Aguardando decisão…","Waiting for a decision…")}</p>}</div>}
        <div className="mercy-scene-time" aria-hidden="true"><i style={{transform:`scaleX(${left})`}}/></div>
      </div>
      {layout&&owner&&<div className="mercy-route-layer" aria-hidden="true">
        {type==="mercy"&&Array.from({length:7},(_,i)=><CardFlight key={"in"+i} from={event.id===me?layout.hand:owner} to={layout.deck} delay={900+i*90} angle={-30+i*10}/>)}
        {(type==="mercy"||revival)&&Array.from({length:7},(_,i)=><CardFlight key={"out"+i} from={layout.deck} to={event.id===me?layout.hand:owner} delay={2500+i*173} angle={-18+i*6}/>)}
        {type==="sudden"&&Array.from({length:5},(_,wave)=>recipients.map((seat,i)=>
          <CardFlight key={wave+seat.id} from={layout.deck} to={seat.id===me?layout.hand:seat}
            delay={900+wave*680+560*i/recipients.length} angle={((i+wave)%5-2)*11}/>))}
      </div>}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
