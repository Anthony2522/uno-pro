import {useEffect,useState,type CSSProperties} from "react";
import type {DiceRoll} from "../../../server/detetives.js";

// Real cube faces: opposite sides sum to seven. The terminal orientation
// comes solely from the committed server roll (never from a visual RNG).
const FACES=[
 {value:1,side:"front",pips:[4],x:0,y:0},
 {value:2,side:"top",pips:[0,8],x:-90,y:0},
 {value:3,side:"right",pips:[0,4,8],x:0,y:-90},
 {value:4,side:"left",pips:[0,2,6,8],x:0,y:90},
 {value:5,side:"bottom",pips:[0,2,4,6,8],x:90,y:0},
 {value:6,side:"back",pips:[0,2,3,5,6,8],x:0,y:180},
] as const;
const ROLL_MS=1150,HOLD_MS=700;
export function DetectiveDice({roll,me,destination,onDone}:{roll:DiceRoll;me:string;destination:string;onDone:()=>void}){
 const [landed,setLanded]=useState(false);
 const face=FACES.find(f=>f.value===roll.value)!;
 const mine=roll.id===me;
 useEffect(()=>{
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const duration=reduced?80:ROLL_MS;
  const land=window.setTimeout(()=>setLanded(true),duration);
  const finish=window.setTimeout(onDone,duration+HOLD_MS);
  return()=>{window.clearTimeout(land);window.clearTimeout(finish)};
 },[onDone]);
 const style={"--die-x":face.x+"deg","--die-y":face.y+"deg","--die-duration":ROLL_MS+"ms"} as CSSProperties;
 return <div className="det-dice-overlay" aria-live="polite" aria-atomic="true" role="status">
  <div className="det-dice-card" data-landed={landed} style={style}>
   <div className="det-dice-person">{mine?"Você":roll.name}</div>
   <div className="det-dice-stage" aria-hidden="true">
    <div className="det-dice-shadow"/>
    <div className="det-dice-flight"><div className="det-dice-view"><div className="det-dice-cube">
     {FACES.map(f=><div key={f.value} className={"det-dice-face det-dice-"+f.side} data-value={f.value}>
      {Array.from({length:9},(_,i)=><span key={i} className={f.pips.some(p=>p===i)?"det-dice-pip":""}/>)}
     </div>)}
    </div></div></div>
   </div>
   <div className="det-dice-result">
    {landed?<><strong className="det-dice-number">{roll.value}</strong><span>{roll.success?(mine?"Você chegou ao destino.":"Chegou ao destino."):(mine?"Você perdeu a vez.":"Perdeu a vez.")}</span></>:<strong>Jogando o dado…</strong>}
    <small>{destination}</small>
   </div>
  </div>
 </div>;
}
