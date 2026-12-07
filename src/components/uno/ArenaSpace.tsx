import {useId} from "react";
export function ArenaStars(){
  const id=useId();
  return <div className="uno-arena-stars" aria-hidden="true"><div className="uno-star-heading">
    <svg className="uno-star-field" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice">
      <defs><pattern id={id} width="80" height="80" patternUnits="userSpaceOnUse">
        <circle cx="9" cy="14" r=".62" fill="#e9e5ff" opacity=".65"/>
        <circle cx="52" cy="8" r=".35" fill="#d0bfff" opacity=".7"/>
        <circle cx="33" cy="48" r=".48" fill="#ddd6ff" opacity=".45"/>
        <path d="M65 63h2.5" stroke="#c9b5ff" strokeWidth=".7" opacity=".55"/>
        <circle cx="5" cy="73" r=".3" fill="#d6d4ff"/>
      </pattern></defs>
      <g><rect x="-80" y="0" width="960" height="800" fill={`url(#${id})`}/></g>
    </svg>
    <div className="uno-meteor-field">{[0,1,2,3].map(i=><span key={i} className="uno-meteor" style={{top:`${[19,43,67,82][i]}%`,left:`${[9,27,3,38][i]}%`,animationDelay:`${[-1,-5,-9,-3][i]}s`,animationDuration:`${[11,17,13,19][i]}s`}}/>)}</div>
  </div></div>;
}
const spiral=Array.from({length:5},(_,i)=>{
  const pts=Array.from({length:100},(_,j)=>{
    const t=j/99,angle=i*Math.PI*2/5+t*Math.PI*2.4,r=16+t*139;
    return `${160+r*Math.cos(angle)},${160+r*Math.sin(angle)}`;
  });
  return "M"+pts.join(" L");
});
export function DeckVortex(){
  const id=useId(),halo=id+"-halo",light=id+"-light";
  return <div className="uno-deck-vortex" aria-hidden="true"><svg viewBox="0 0 320 320">
    <defs>
      <radialGradient id={halo}><stop stopColor="#100921"/><stop offset=".38" stopColor="#32204d" stopOpacity=".8"/><stop offset=".72" stopColor="#6442a0" stopOpacity=".33"/><stop offset="1" stopColor="#7042b4" stopOpacity="0"/></radialGradient>
      <linearGradient id={light} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#7150a4" stopOpacity=".1"/><stop offset=".48" stopColor="#b39ae9" stopOpacity=".65"/><stop offset="1" stopColor="#7652bb" stopOpacity=".1"/></linearGradient>
    </defs>
    <circle cx="160" cy="160" r="158" fill={`url(#${halo})`}/>
    <g className="uno-vortex-spiral" fill="none" strokeLinecap="round">
      {spiral.map((d,i)=><g key={i}><path d={d} stroke="#9770e3" strokeWidth="9" opacity=".09"/><path d={d} stroke={`url(#${light})`} strokeWidth="2.2"/><path d={d} stroke="#d8c2ff" strokeWidth=".65" opacity=".24"/></g>)}
      <circle cx="160" cy="160" r="126" stroke="#8b6fc0" strokeDasharray="14 20 3 12" opacity=".18"/>
      <circle cx="160" cy="160" r="147" stroke="#b5a2df" strokeDasharray="2 28" opacity=".22"/>
    </g>
  </svg></div>;
}
