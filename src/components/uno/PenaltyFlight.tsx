import { useLayoutEffect, useRef } from "react";

export function PenaltyFlight({target,amount,at}:{target:string;amount:number;at:number}){
  const ref=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=ref.current;
    if(!el)return;
    const seat=Array.from(document.querySelectorAll<HTMLElement>("[data-player-seat]")).find(x=>x.dataset["playerSeat"]===target);
    const pile=document.querySelector<HTMLElement>("[data-discard-pile]");
    const dest=seat?.getBoundingClientRect(),origin=pile?.getBoundingClientRect();
    if(!dest){el.style.display="none";return;}
    const x=origin?origin.left+origin.width/2:window.innerWidth/2;
    const y=origin?origin.top+origin.height/2:window.innerHeight/2;
    const tx=dest.left+dest.width/2,ty=dest.top+dest.height/2;
    const w=el.offsetWidth/2,h=el.offsetHeight/2;
    const point=(a:number,b:number,s:number)=>`translate3d(${a-w}px,${b-h}px,0) scale(${s})`;
    const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frames=reduced?[{transform:point(tx,ty,.55),opacity:1},{transform:point(tx,ty,.55),opacity:0}]:[
      {transform:point(x,y,.7),opacity:0,offset:0},
      {transform:point(x,y,1.12),opacity:1,offset:.14},
      {transform:point(x,y,1),opacity:1,offset:.32},
      {transform:point(tx,ty,.32),opacity:1,offset:.84},
      {transform:point(tx,ty,.24),opacity:0,offset:1}
    ];
    const animation=el.animate(frames,{duration:2000,fill:"both",easing:"ease-in-out"});
    animation.currentTime=Math.min(2000,Math.max(0,Date.now()-at));
    return()=>animation.cancel();
  },[target,amount,at]);
  return <div ref={ref} className="uno-penalty-flight" role="status" aria-label={`+${amount}`}>+{amount}</div>;
}
