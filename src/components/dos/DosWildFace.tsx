import type { Card } from "../../../server/dos.js";

// First-edition DOS wilds: upright circular center and white, black-outlined
// hash. The Wild DOS card has the original four fixed color quadrants.
const wildColors:Record<"r"|"y"|"g"|"b",string> & Record<string,string>={r:"#f83d26",y:"#ffe000",g:"#64c508",b:"#007fbd"};
function HashMark({x,y,scale=1,rotate=0}:{x:number;y:number;scale?:number;rotate?:number}){
  const d="M-5 -21 L-16 21 M11 -21 L0 21 M-20 -8 H19 M-24 8 H15";
  return <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`} fill="none" strokeLinejoin="round">
    <path d={d} stroke="#171717" strokeWidth="9"/>
    <path d={d} stroke="#fff" strokeWidth="5.5"/>
  </g>;
}
export function DosWildFace({card}:{card:Card}){
  const wild=card.face==="W2";
  return <svg viewBox="0 0 70 100" className="block h-full w-full" aria-hidden="true">
    <rect x="2" y="2" width="66" height="96" rx="4" fill={wild?"#202020":wildColors[card.face[0]!]??"#202020"} stroke="#fff" strokeWidth="1.5"/>
    {wild?<g>
      <path d="M35 50 L35 19 A31 31 0 0 0 4 50 Z" fill={wildColors.r}/>
      <path d="M35 50 L35 19 A31 31 0 0 1 66 50 Z" fill={wildColors.b}/>
      <path d="M35 50 L4 50 A31 31 0 0 0 35 81 Z" fill={wildColors.y}/>
      <path d="M35 50 L66 50 A31 31 0 0 1 35 81 Z" fill={wildColors.g}/>
      <circle cx="35" cy="50" r="31" stroke="#fff" strokeWidth="2.5" fill="none"/>
      <text x="35" y="68" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="48" fontWeight="900" fill="#fff" stroke="#171717" strokeWidth="3" paintOrder="stroke fill">2</text>
      <text x="10" y="17" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="15" fontWeight="bold" fill="#fff">2</text>
      <text x="10" y="17" textAnchor="middle" fontFamily="Arial, sans-serif" fontSize="15" fontWeight="bold" fill="#fff" transform="rotate(180 35 50)">2</text>
    </g>:<g>
      <circle cx="35" cy="50" r="32.5" fill="#fff"/>
      <HashMark x={37} y={50} scale={0.82}/>
      <HashMark x={12} y={12} scale={0.27}/>
      <HashMark x={58} y={88} scale={0.27} rotate={180}/>
    </g>}
  </svg>;
}
