import {useEffect,useRef,useState} from "react";
import {ShieldAlert} from "lucide-react";
import {useLanguage} from "@/lib/uno/i18n";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {PenaltyFlight} from "@/components/uno/PenaltyFlight";
import {playUnoVoice,sfx} from "@/lib/uno/sound";
import type {GameState,Member} from "@/lib/uno/api";
export function MercyCommonEffects({effects,members,clock}:{effects:GameState["effects"];members:Member[];clock:number}){
  const {language}=useLanguage();
  const [dismissedEffects,setDismissedEffects]=useState<Set<string>>(()=>new Set());
  const last=useRef(0);
  const max=effects.at(-1)?.id??0;
  useEffect(()=>{if(max<last.current){last.current=0;setDismissedEffects(new Set());}for(const e of effects.filter(e=>e.id>last.current&&Date.now()-e.at<3000)){if(e.type==="uno")playUnoVoice();if(e.type==="penalty"||e.type==="catch")sfx("draw");}last.current=max;},[max]);
  const visible=(e:GameState["effects"][number],duration:number)=>clock>=e.show_at&&clock<e.show_at+duration&&!dismissedEffects.has(String(e.id));
  const unoEffects=effects.filter(e=>e.type==="uno"&&visible(e,3200)).slice(-1);
  const catchEffects=effects.filter(e=>e.type==="catch"&&e.target&&visible(e,5000));
  const penaltyEffects=effects.filter(e=>(e.type==="catch"||e.type==="penalty")&&e.target&&e.n&&clock>=e.show_at&&clock<e.show_at+2200);
  return <>
      {(unoEffects.length>0||catchEffects.length>0)&&<div className="pointer-events-none fixed inset-0 z-[78] flex flex-col items-center justify-center gap-2 px-4">
      {unoEffects.map(e=>(
        <div key={String(e.id)} role="status" aria-live="assertive" className="flex items-center justify-center">
          <div className="uno-voice-banner relative flex max-w-[92vw] items-center gap-3 rounded-3xl border-2 border-amber-400/70 bg-navy/95 p-4 shadow-[0_0_60px_#fbbf2488]">
            <div className="rounded-full border-[4px] border-amber-400 p-1 shadow-[0_0_20px_#f59e0b]">
              <PlayerAvatar id={e.by} name={e.name} size="lg"/>
            </div>
            <div className="min-w-0">
              <p className="mb-1 max-w-[13rem] truncate text-sm font-black text-amber-200">{e.name}</p>
              <div className="relative flex min-h-16 items-center justify-center rounded-3xl border-[3px] border-amber-200 bg-white px-4 py-2 shadow-xl">
                <span className="font-display text-5xl font-black italic leading-none tracking-tight text-violet-900">UNO</span>
                <span className="absolute -bottom-2 left-3 size-4 rotate-45 border-b-[3px] border-r-[3px] border-amber-200 bg-white"/>
              </div>
            </div>
          </div>
        </div>
      ))}
      {catchEffects.map(e=>{
        const targetName=e.target_name??members.find(m=>m.id===e.target)?.nickname??(language==="en"?"Player":"Jogador");
        return <div key={String(e.id)} role="status" aria-live="assertive" className="uno-catch-banner pointer-events-auto w-full max-w-[340px] rounded-3xl border-2 border-rose-400/80 p-3 text-center shadow-[0_0_35px_#fb718566]">
          <div className="mx-auto mb-2 flex w-fit items-center justify-center gap-2 rounded-2xl border-2 border-amber-200 bg-white px-4 py-1.5 shadow-lg">
            <ShieldAlert className="size-6 text-rose-700" aria-hidden="true"/>
            <span className="font-display text-3xl font-black italic leading-none tracking-tight text-violet-900">DESUNO!</span>
          </div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
            <div className="flex min-w-0 flex-col items-center gap-1">
              <div className="rounded-full border-[3px] border-amber-300 p-1 shadow-[0_0_12px_#fbbf2477]">
                <PlayerAvatar id={e.by} name={e.name} size="lg"/>
              </div>
              <span className="w-full break-words text-sm font-black leading-tight text-amber-100">{e.name}</span>
            </div>
            <span className="text-[11px] font-bold text-white/90">{language==="en"?"caught":"denunciou"}<span aria-hidden="true" className="block text-2xl leading-none text-rose-300">→</span></span>
            <div className="flex min-w-0 flex-col items-center gap-1">
              <div className="rounded-full border-[3px] border-rose-400 p-1 shadow-[0_0_12px_#fb718566]">
                <PlayerAvatar id={e.target!} name={targetName} size="lg"/>
              </div>
              <span className="w-full break-words text-sm font-black leading-tight text-rose-100">{targetName}</span>
            </div>
          </div>
          <p className="mt-2 text-xs font-bold text-rose-200">{language==="en"?`+${e.n??2} cards for ${targetName}`:`+${e.n??2} cartas para ${targetName}`}</p>
          <button type="button" onClick={()=>setDismissedEffects(prev=>new Set([...prev,String(e.id)]))} className="mt-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-white/65 focus-visible:ring-2 focus-visible:ring-rose-300">{language==="en"?"Tap to dismiss":"Toque para fechar"}</button>
        </div>;
      })}
      </div>}
      {penaltyEffects.map(e=><PenaltyFlight key={String(e.id)} target={e.target!} amount={e.n!} at={e.show_at}/>)}

  </>;
}
