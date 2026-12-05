import { useState } from "react";
// Prefer the supplied DOS logo. The text fallback is intentional if the asset is unavailable.
export function DosLogo({className=""}:{className?:string}){
  const [failed,setFailed]=useState(false);
  return failed?<span className={"flex items-center justify-center font-black italic tracking-tight text-white drop-shadow-[0_4px_12px_#f97316] "+className}><span className="text-5xl sm:text-7xl">DOS<span className="text-2xl"> Pro</span></span></span>:<img src="/logo-dos-pro.webp" alt="DOS Pro" draggable={false} className={"object-contain drop-shadow-[0_4px_12px_#c2410c] "+className} onError={()=>setFailed(true)}/>;
}