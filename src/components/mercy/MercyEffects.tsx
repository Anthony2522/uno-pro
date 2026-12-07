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
export function MercyDischarge({card}:{card:string}) {
  const id=useId(), color=colorOf(card), value=Number(card.split("~")[1])||attack(card);
  return <svg viewBox="-100 -90 200 180" className="mercy-discharge" aria-hidden="true"
    style={{"--arc-color":color?MERCY_COLORS[color]:"#d3546c","--arc-scale":value>=8?1.1:.93} as CSSProperties}>
    <defs><g id={id}>{branches.map(d=><path key={d} d={d} pathLength="1"/>)}</g></defs>
    <ellipse className="mercy-impact-ring" rx="24" ry="19"/>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <use href={"#"+id} className="mercy-arc-envelope"/>
      <use href={"#"+id} className="mercy-arc-filament"/>
      <g className="mercy-impact-sparks" stroke="#ffe5ad" strokeWidth="1.5">
        <path d="m65-38 4-3m7 4 5-2m-50-29 2-4m-91 48-4-2m-7 13-3 1m35 56-3 3m76-2 2 3m18-39 5 1"/>
      </g>
    </g>
  </svg>;
}

// All pieces use the same image and meet along the same fracture lines.
const split = [
  ["0 0,56% 0,50% 23%,57% 36%,46% 52%,20% 42%,0 48%",-62,-53,-23],
  ["56% 0,100% 0,100% 32%,67% 39%,46% 52%,57% 36%,50% 23%",48,-72,27],
  ["100% 32%,100% 72%,73% 61%,63% 65%,46% 52%,67% 39%",83,-4,34],
  ["100% 72%,100% 100%,53% 100%,59% 79%,46% 52%,63% 65%,73% 61%",56,76,25],
  ["53% 100%,0 100%,0 84%,28% 73%,34% 61%,46% 52%,59% 79%",-34,84,-22],
  ["0 84%,0 48%,20% 42%,46% 52%,34% 61%,28% 73%",-86,20,-32],
] as const;
const cracks = "M56 0 50 23 57 36 46 52 20 42 0 48M46 52 67 39 100 32M46 52 63 65 73 61 100 72M46 52 59 79 53 100M46 52 34 61 28 73 0 84";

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
  return <Dialog.Root open><Dialog.Portal>
    <Dialog.Overlay className="mercy-event-shade"/>
    <Dialog.Content className="mercy-scene" data-scene={type}
      onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()}
      style={{
        "--elapsed":-startOffset+"ms","--duration":phaseDuration+"ms",
        "--seat-x":(owner&&layout?owner.x-layout.focus.x:0)+"px",
        "--seat-y":(owner&&layout?owner.y-layout.focus.y:0)+"px",
      } as CSSProperties}>
      <div className="mercy-scene-content">
        <div className="mercy-stage" ref={stage} aria-hidden="true">
          <span className="mercy-stage-ring"/>
          {showAvatar&&<div className="mercy-stage-avatar">
            <span className="mercy-spirit-tail"/>
            <img className="mercy-id-photo" src={source} alt="" onError={()=>setSource(galleryAvatar(portrait.avatar_index))}/>
            {!choice&&<><div className="mercy-shards">{split.map(([clip,x,y,r])=>
              <img key={clip} src={source} alt="" style={{clipPath:"polygon("+clip+")","--shard-x":x+"%","--shard-y":y+"%","--shard-r":r+"deg"} as CSSProperties}/>)}</div>
              <svg className="mercy-fissures" viewBox="0 0 100 100"><path d={cracks} fill="none" stroke="#281622" strokeWidth="2.7"/><path d={cracks} fill="none" stroke="#ffcf9d" strokeWidth="1"/></svg></>}
            {revival&&<i className="mercy-return-halo"/>}
          </div>}
          {(type==="mercy"||revival)&&<div className="mercy-stage-token"><MercyToken/></div>}
          {type==="sudden"&&<div className="mercy-stage-card"><MercyCard card="WS"/></div>}
        </div>
        <Dialog.Title className="mercy-scene-title">{title}</Dialog.Title>
        <Dialog.Description className="mercy-scene-detail">{detail}</Dialog.Description>
        {choice&&<div className="mercy-decision">{event.id===me?
          <><p>{t("Retorne e busque vingança","Return and seek revenge")}</p><div>
            <button className="mercy-primary" disabled={busy} onClick={()=>act({type:"revive"})}>Mercy</button>
            <button disabled={busy} onClick={()=>act({type:"decline"})}>{t("Desistir","Decline")}</button>
          </div></>:<p>{t("Aguardando decisão…","Waiting for a decision…")}</p>}</div>}
        <div className="mercy-scene-time" aria-hidden="true"><i style={{transform:`scaleX(${Math.max(0,Math.min(1,(event.until-now)/phaseDuration))})`}}/></div>
      </div>
      {layout&&owner&&<div className="mercy-route-layer" aria-hidden="true">
        {type==="mercy"&&Array.from({length:5},(_,i)=><CardFlight key={"in"+i} from={event.id===me?layout.hand:owner} to={layout.deck} delay={900+i*100} angle={-14+i*5}/>)}
        {(type==="mercy"||revival)&&Array.from({length:7},(_,i)=><CardFlight key={"out"+i} from={layout.deck} to={event.id===me?layout.hand:owner} delay={2500+i*173} angle={-18+i*6}/>)}
        {type==="sudden"&&Array.from({length:3},(_,wave)=>recipients.map((seat,i)=>
          <CardFlight key={wave+seat.id} from={layout.deck} to={seat.id===me?layout.hand:seat}
            delay={650+wave*1100+900*i/recipients.length} angle={(i%5-2)*7}/>))}
      </div>}
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}


// Animate only the public routes, never the contents of anyone's hand.
export function MercySwapAnimation({event,me}:{event:MercyEvent;me:string}){
  const layer=useRef<HTMLDivElement>(null);
  const {language}=useLanguage();
  useLayoutEffect(()=>{
    if(!layer.current)return;
    const fallback={x:innerWidth/2,y:innerHeight/2};
    const table=document.querySelector('[data-table-variant="mercy"]');
    if(!table)return;
    const point=(id:string)=>id===me?center(table.querySelector("[data-my-hand]"),fallback):center(Array.from(table.querySelectorAll<HTMLElement>("[data-player-seat]")).find(s=>s.dataset["playerSeat"]===id)?.querySelector(".uno-seat-avatar")??null,fallback);
    const animations:Animation[]=[];
    for(const el of Array.from(layer.current.querySelectorAll<HTMLElement>("[data-swap-from]"))){
      const from=point(el.dataset["swapFrom"]!),to=point(el.dataset["swapTo"]!),i=Number(el.dataset["index"]);
      el.style.left=from.x+"px";el.style.top=from.y+"px";
      const dx=to.x-from.x,dy=to.y-from.y,bend=(i-1)*22+25;
      const a=el.animate([
        {transform:"translate(-50%,-50%) scale(.65)",opacity:0},
        {transform:"translate(-50%,-50%) scale(1)",opacity:1,offset:.12},
        {transform:"translate(calc(-50% + "+dx*.5+"px),calc(-50% + "+(dy*.5-bend)+"px)) rotate("+bend+"deg)",opacity:1,offset:.52},
        {transform:"translate(calc(-50% + "+dx+"px),calc(-50% + "+dy+"px)) scale(.6)",opacity:0}
      ],{duration:1500,delay:150+i*125,easing:"ease-in-out",fill:"both"});
      a.currentTime=Math.max(0,Date.now()-event.at);animations.push(a);
    }
    return()=>animations.forEach(a=>a.cancel());
  },[event.at,me]);
  return <div ref={layer} className="mercy-swap-layer" data-involved={(event.transfers??[]).some(x=>x.from===me)} role="status" aria-label={language==="en"?"Swapping hands":"Trocando mãos"}>
    <span className="mercy-swap-label">{language==="en"?"Swapping hands…":"Trocando mãos…"}</span>
    {(event.transfers??[]).flatMap(({from,to})=>Array.from({length:3},(_,i)=><span className="mercy-swap-card" key={from+":"+to+":"+i} data-swap-from={from} data-swap-to={to} data-index={i}><MercyBack/></span>))}
  </div>;
}
