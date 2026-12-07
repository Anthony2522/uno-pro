import {useEffect,useRef,useState,type CSSProperties} from "react";
export function SeatName({name}:{name:string}){
  const viewportRef=useRef<HTMLSpanElement>(null);
  const textRef=useRef<HTMLSpanElement>(null);
  const [overflow,setOverflow]=useState(0);
  useEffect(()=>{
    const viewport=viewportRef.current,text=textRef.current;
    if(!viewport||!text)return;
    const measure=()=>setOverflow(Math.max(0,Math.ceil(text.scrollWidth-viewport.clientWidth)));
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(viewport);observer.observe(text);
    return ()=>observer.disconnect();
  },[name]);
  return <p className="uno-seat-name" title={name}>
    <span ref={viewportRef} className="uno-seat-name-window" data-overflow={overflow>0?"true":"false"}
      style={{"--name-travel":`-${overflow}px`,"--name-duration":`${Math.max(4,2+overflow/12)}s`} as CSSProperties}>
      <span ref={textRef} className="uno-seat-name-text">{name}</span>
    </span>
  </p>;
}

export function arenaSeats(ids:string[],spectator:boolean){return ids.map((id,i)=>{const angle=2*Math.PI*i/Math.max(1,ids.length)+(spectator?Math.PI:0);return {id,x:50-42*Math.sin(angle),y:50+40*Math.cos(angle)};});}
export function arenaSeatStyle(n:number):CSSProperties{return {"--seat-size":n<=4?"clamp(44px,13vw,64px)":n<=8?"clamp(35px,10vw,49px)":n<=12?"clamp(29px,8vw,40px)":"clamp(23px,6.7vw,32px)","--seat-width":n<=4?"76px":n<=8?"64px":n<=12?"53px":"42px"} as CSSProperties;}
export function arenaSeatTop(y:number,active:boolean){const t=(y-10)/80;const idleTop=`calc(${90*t}% + ${1-t} * var(--idle-seat-top))`;return active?`max(${idleTop}, calc(var(--safe-seat-size) * 1.1 + 56px))`:idleTop;}
export function TurnRing({progress}:{progress:number}){return <svg className="uno-turn-ring" viewBox="0 0 100 100" aria-hidden="true"><path className="uno-turn-ring-track" d="M50 7 H75 Q93 7 93 25 V75 Q93 93 75 93 H25 Q7 93 7 75 V25 Q7 7 25 7 Z"/><path className="uno-turn-ring-progress" d="M50 7 H75 Q93 7 93 25 V75 Q93 93 75 93 H25 Q7 93 7 75 V25 Q7 7 25 7 Z" pathLength={100} strokeDasharray="100 100" strokeDashoffset={100-progress}/></svg>}
export function TurnFlames({local=false}:{local?:boolean}){return <div className={local?"uno-local-flames":"uno-avatar-fire"} aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{"--flame-i":i,"--flame-delay":`-${(i%5)*.29}s`,"--flame-height":local?`${34+(i*17)%45}px`:`${70+(i*17)%45}%`} as CSSProperties}/>)}</div>}
