import type {CSSProperties} from "react";
import {Anchor,Building2,DoorOpen,FerrisWheel,GraduationCap,Hotel,Landmark,LibraryBig,MapPin,Mountain,Palette,ShoppingBasket,Telescope,Theater,TrainFront,Trees,Waves,Wrench,PawPrint} from "lucide-react";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {OUTSIDE,type Participant,type View} from "../../../server/detetives.js";

const LANDMARKS={
 "Arquivo Municipal":Landmark,"Hotel Colonial":Hotel,"Galeria de Arte":Palette,"Biblioteca":LibraryBig,
 "Teatro":Theater,"Jardim de Inverno":Trees,"Estação":TrainFront,"Mercado":ShoppingBasket,
 "Observatório":Telescope,"Oficina":Wrench,"Cais":Anchor,
 "Pedro Leopoldo":Building2,"Parque Guanabara":FerrisWheel,"Lagoa da Pampulha":Waves,
 "Zoológico":PawPrint,"Inhotim":Palette,"IF":GraduationCap,"UFMG":GraduationCap,
 "Centro":Landmark,"Contagem":Building2,"Lagoa Santa":Waves,"São Benedito":Mountain,
} as const;
const LANDSCAPES=new Set(["Jardim de Inverno","Parque Guanabara","Lagoa da Pampulha","Zoológico","Inhotim","Lagoa Santa","Cais"]);
// Irregular building footprints on three connected streets. The map is
// illustrative, not a geographic representation or a movement restriction.
const THREE=[
 [[1,7],[7,13],[13,19]],
 [[1,6],[6,13],[13,19]],
 [[1,8],[8,13],[13,19]],
] as const;
const TWO=[[1,10],[10,19]] as const;
function footprints(count:number){
 const bands=count===8?[THREE[0],THREE[1],TWO]:count===9?THREE:count===10?[THREE[0],TWO,THREE[2],TWO]:[...THREE,TWO];
 return bands.flatMap((band,row)=>band.map(([start,end])=>({start,end,row})));
}
export function DetectiveMap({game,players,me,selected,canSelect,onSelect}:{game:View;players:Participant[];me:string;selected:number;canSelect:boolean;onSelect:(i:number)=>void}){
 const pos=game.positions[me]??OUTSIDE,rows=Math.ceil(game.settings.locations.length/3),slots=footprints(game.settings.locations.length);
 const avatars=(index:number)=>players.filter(p=>game.positions[p.id]===index&&!(game.eliminated??[]).includes(p.id)).map(p=><span key={p.id} title={p.name} aria-label={p.name}><PlayerAvatar id={p.id} name={p.name} size="sm" portrait={p}/></span>);
 return <div className="det-map-board">
  <div className="det-map" data-theme={game.settings.theme} style={{"--map-rows":rows} as CSSProperties} aria-label="Minimapa de locais">
   {Array.from({length:rows},(_,i)=><div className="det-map-street" key={"street"+i} style={{gridRow:i*2+2}} aria-hidden="true"/>)}
   {game.settings.locations.map((loc,i)=>{
    const Icon=LANDMARKS[loc as keyof typeof LANDMARKS]??MapPin,{start,end,row}=slots[i]!;
    return <button type="button" key={loc} disabled={!canSelect} aria-label={loc+(i===pos?" — seu local":"")} aria-pressed={selected===i}
      className={"det-site "+(LANDSCAPES.has(loc)?"det-landscape ":"det-building ")+(selected===i?"det-selected ":"")+(i===pos?"det-here":"")}
      style={{gridColumn:start+"/"+end,gridRow:row*2+1}} onClick={()=>onSelect(i)}>
      <span className="det-site-top"><Icon className="det-landmark" aria-hidden="true"/><span className="det-site-label">{loc}</span></span>
      {i===pos&&<span className="det-here-badge">Você</span>}
      <span className="det-site-avatars">{avatars(i)}</span>
    </button>
   })}
  </div>
  <div className={"det-entrance "+(pos===OUTSIDE?"det-entrance-here":"")}>
    <DoorOpen className="size-5 shrink-0" aria-hidden="true"/>
    <div className="min-w-0"><strong>Entrada</strong><span>Fora dos locais</span></div>
    <span className="det-site-avatars">{avatars(OUTSIDE)}</span>
  </div>
 </div>
}
