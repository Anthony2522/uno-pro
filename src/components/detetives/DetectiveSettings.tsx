import {Input} from "@/components/ui/input";
import {MG_LOCATIONS,CLASSIC_LOCATIONS,type Settings} from "../../../server/detetives.js";
export function DetectiveSettings({settings,onChange}:{settings:Settings;onChange:(s:Settings)=>void}){
 const pool=settings.theme==="mg"?MG_LOCATIONS:CLASSIC_LOCATIONS;
 return <div className="space-y-5">
   <fieldset className="space-y-2"><legend className="font-bold text-sm">Temática dos locais</legend>
      <select aria-label="Temática dos locais" className="h-11 w-full rounded-xl border border-glass-border bg-navy px-3" value={settings.theme} onChange={e=>{const theme=e.target.value as Settings["theme"];onChange({...settings,theme,locations:[...(theme==="mg"?MG_LOCATIONS:CLASSIC_LOCATIONS)]});}}><option value="classic">Clássica</option><option value="mg">Minas Gerais</option></select>
   </fieldset>
   <fieldset className="space-y-2"><legend className="text-sm font-bold">Locais ({settings.locations.length}/11)</legend><p className="text-xs text-muted-foreground">Selecione de 8 a 11 locais.</p>
      {pool.map(place=><label key={place} className="flex min-h-10 items-center gap-3 rounded-lg border border-glass-border bg-navy/30 px-3 py-2 text-sm"><input type="checkbox" className="size-4 accent-cyan" checked={settings.locations.includes(place)} disabled={settings.locations.includes(place)&&settings.locations.length===8} onChange={e=>onChange({...settings,locations:pool.filter(p=>p===place?e.target.checked:settings.locations.includes(p))})}/>{place}</label>)}
   </fieldset>
   {(["suspects","weapons"] as const).map(key=><fieldset key={key} className="space-y-2"><legend className="font-bold text-sm">{key==="suspects"?"Suspeitos (8)":"Armas (8)"}</legend>{settings[key].map((name,i)=><Input key={i} aria-label={(key==="suspects"?"Suspeito ":"Arma ")+(i+1)} maxLength={40} className="h-10 rounded-xl border-glass-border bg-navy/50" value={name} onChange={e=>onChange({...settings,[key]:settings[key].map((v,j)=>i===j?e.target.value:v)})}/>)}</fieldset>)}
 </div>
}
