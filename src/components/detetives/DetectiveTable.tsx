import {useEffect,useState} from "react";
import {MapPin,BookOpen,FileSearch,ShieldCheck,Dices,Flag,Clock,CheckCircle2,FileText} from "lucide-react";
import {Button} from "@/components/ui/button";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {BOT_TURN_MS,currentPlayer,type Participant,type Action,type Event,type View} from "../../../server/detetives.js";
import "./detetives.css";
export function eventText(e:Event,g:View,players:Participant[]){
 const p=players.find(p=>p.id===e.id)?.name??"Detetive",loc=g.settings.locations[e.location??0]??"";
 switch(e.type){
  case "blocked":return p+" tirou "+e.die+" e perdeu a vez ao tentar se deslocar.";
  case "move":return p+" foi para "+loc+(e.die===null?" (proteção)": " · dado "+e.die)+".";
  case "stay":return p+" permaneceu em "+loc+".";
  case "investigate":return p+" coletou "+(e.kind==="trace"?"um vestígio":"um depoimento")+" em "+loc+".";
  case "incorrect":return p+" apresentou uma acusação incorreta.";
  case "solved":return p+" resolveu o caso!";
  default:return p+" passou a vez.";
 }
}
const TABS=[
 {id:"map",label:"Mapa",Icon:MapPin},
 {id:"notes",label:"Caderno",Icon:BookOpen},
 {id:"evidence",label:"Pistas",Icon:FileSearch},
 {id:"history",label:"Histórico",Icon:Clock},
] as const;
type Tab=typeof TABS[number]["id"];
const NOTE_GROUPS=[["suspects","Suspeitos"],["weapons","Armas"],["locations","Locais"]] as const;
type NoteGroup=typeof NOTE_GROUPS[number][0];
export function DetectiveTable({game:g,players,me,busy,act,onRematch,host,sandboxSwitch}:{game:View;players:Participant[];me:string;busy:boolean;act:(a:Action)=>void;onRematch:()=>void;host:boolean;sandboxSwitch?: (id:string)=>void}){
 const current=currentPlayer(g),mine=current===me,isFinished=g.phase==="finished",pos=g.positions[me]??0;
 const botDeadline=!isFinished&&players.some(p=>p.id===current&&p.bot)&&typeof g.deadline==="number"?g.deadline:null;
 const [tab,setTab]=useState<Tab>("map"),[noteGroup,setNoteGroup]=useState<NoteGroup>("suspects");
 useEffect(()=>{setTab("map");setNoteGroup("suspects")},[g.id]);
 useEffect(()=>{if(isFinished)setTab("map")},[isFinished]);
 const [selected,setSelected]=useState(pos),[suspect,setSuspect]=useState(""),[now,setNow]=useState(Date.now());
 useEffect(()=>{setSelected(pos);setSuspect("");},[g.id,me,pos]);
 useEffect(()=>{if(botDeadline===null)return;setNow(Date.now());const n=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(n)},[botDeadline]);
 const storageKey="universe.detetives.notes.v1:"+g.id+":"+me;
 const [marks,setMarks]=useState<string[]>([]);
 const [hypothesis,setHypothesis]=useState<{suspect:string;weapon:string;location:string}[]>([]),[hypSuspect,setHypSuspect]=useState(""),[hypWeapon,setHypWeapon]=useState("");
 useEffect(()=>{try{const h=JSON.parse(localStorage.getItem(storageKey+":hypotheses")??"[]");setHypothesis(Array.isArray(h)?h:[])}catch{setHypothesis([])}setHypSuspect("");setHypWeapon("")},[storageKey]);
 const recordHypothesis=()=>{if(hypSuspect===""||hypWeapon==="")return;const item={suspect:g.settings.suspects[Number(hypSuspect)]!,weapon:g.settings.weapons[Number(hypWeapon)]!,location:g.settings.locations[pos]!};const next=[item,...hypothesis].slice(0,25);setHypothesis(next);try{localStorage.setItem(storageKey+":hypotheses",JSON.stringify(next))}catch{}};
 useEffect(()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)??"[]");setMarks(Array.isArray(v)?v:[])}catch{setMarks([])}},[storageKey]);
 const toggle=(key:string)=>{const next=marks.includes(key)?marks.filter(x=>x!==key):[...marks,key];setMarks(next);try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{}};
 const fresh=(kind:"witness"|"trace")=>!g.dossier.some(e=>e.location===pos&&e.kind===kind);
 const playerName=(id:string|null)=>players.find(p=>p.id===id)?.name??"—";
 return <div className="det-case">
   <div className="det-heading"><div><h1 className="det-title">{isFinished?"Caso encerrado":mine?"Sua vez de investigar":`Investigação de ${playerName(current)}`}</h1><p className="det-subtitle">{g.settings.theme==="mg"?"Minas Gerais":"Clássica"} · Rodada {g.round} · {g.settings.locations.length} locais</p></div>
     {botDeadline!==null&&<div className="det-clock" aria-label="Tempo do bot"><Clock className="size-4"/> Bot · {Math.max(0,Math.min(BOT_TURN_MS/1000,Math.ceil((botDeadline-now)/1000)))}s</div>}
   </div>
   <div className="det-players" aria-label="Investigadores">{players.map(p=><button key={p.id} disabled={!sandboxSwitch} onClick={()=>sandboxSwitch?.(p.id)} className={"det-player "+(current===p.id?"det-active":"")}><PlayerAvatar id={p.id} name={p.name} size="sm" portrait={p}/><span className="text-left"><span className="block text-sm font-semibold">{p.name}{p.id===me?" (você)":""}</span><span className="block text-xs text-white/55">{g.evidenceCounts[p.id]??0} pistas {g.protection[p.id]?" · protegido":""}</span></span></button>)}</div>
   <div key={tab} id={"det-panel-"+tab} role="tabpanel" aria-labelledby={"det-tab-"+tab} className="det-tab-content">
   {tab==="map"&&isFinished&&<section className="det-panel space-y-3"><h2 className="text-xl font-bold text-amber-200">{playerName(g.winner)} venceu!</h2>{g.solution!==undefined&&<p>Responsável identificado: <strong>{g.settings.suspects[g.solution]}</strong>.</p>}<ol className="list-decimal pl-5 text-sm">{g.placement.map(id=><li key={id}>{playerName(id)}</li>)}</ol>{host&&<Button variant="hero" onClick={onRematch} disabled={busy}>Nova investigação</Button>}</section>}
   {tab==="map"&&<div className="det-map-layout">
     <section className="det-panel space-y-3">
       <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-bold"><MapPin className="size-5 text-amber-200"/> Mapa de investigação</h2><span className="text-xs text-white/55">Seu local: {g.settings.locations[pos]}</span></div>
       <div className="det-map" aria-label="Minimapa de locais">
        {g.settings.locations.map((loc,i)=><button type="button" key={loc} disabled={!mine||g.phase!=="move"||busy||isFinished} aria-pressed={selected===i} className={"det-site "+(selected===i?"det-selected ":"")+(i===pos?"det-here":"")} onClick={()=>setSelected(i)}>
          <MapPin className="size-4 shrink-0 text-amber-200/80"/><span className="text-xs font-bold sm:text-sm">{loc}</span>
          <span className="det-site-avatars">{players.filter(p=>g.positions[p.id]===i).map(p=><span key={p.id} title={p.name}><PlayerAvatar id={p.id} name={p.name} size="sm" portrait={p}/></span>)}</span>
          {i===pos&&<span className="text-[10px] font-bold uppercase tracking-wide text-amber-200">Você está aqui</span>}
        </button>)}
       </div>
     </section>
       {!isFinished&&<section className="det-panel det-actions space-y-3">
        <h3 className="font-bold text-amber-100">O que fazer agora?</h3>
        {g.protection[me]&&<p className="flex items-center gap-2 text-sm text-amber-200"><ShieldCheck className="size-4"/> Proteção ativa: você pode mudar de local sem dado nesta vez.</p>}
        {mine&&g.phase==="move"?<div className="grid gap-2 sm:grid-cols-2"><Button variant="glass" onClick={()=>act({type:"stay"})} disabled={busy}>Permanecer e investigar</Button><Button variant="hero" onClick={()=>act({type:"move",location:selected})} disabled={busy||selected===pos}><Dices className="size-4"/>{g.protection[me]?"Ir sem dado":"Jogar dado e mudar"}</Button><p className="text-xs text-white/55 sm:col-span-2">1–2: perde a vez. 3–6: vai ao local selecionado.</p></div>:mine&&g.phase==="investigate"?<div className="grid gap-2 sm:grid-cols-2"><Button variant="hero" disabled={busy||!fresh("witness")} onClick={()=>act({type:"investigate",kind:"witness"})}><FileText className="size-4"/> Colher depoimento</Button><Button variant="glass" disabled={busy||!fresh("trace")} onClick={()=>act({type:"investigate",kind:"trace"})}><FileSearch className="size-4"/> Analisar vestígio</Button><p className="text-xs text-white/55 sm:col-span-2">Cada local oferece um depoimento e um vestígio. A coleta encerra a vez.</p></div>:<p className="text-sm text-white/60">Aguarde sua vez. Você pode consultar suas pistas e anotações.</p>}
        {mine&&<Button variant="ghost" className="text-white/60" disabled={busy} onClick={()=>act({type:"pass"})}>Passar vez</Button>}
        <details className="det-accusation" open={mine&&g.canAccuse}>
         <summary><Flag className="size-4 text-amber-200"/> Acusação{mine&&g.canAccuse&&<span className="text-xs text-amber-200">Disponível</span>}</summary>
         <p className="mb-2 text-xs text-white/60">Com quatro depoimentos e dois vestígios, apresente sua conclusão. Se errar, reúna outra pista antes de tentar novamente.</p>
         <div className="flex flex-wrap gap-2"><select aria-label="Suspeito da acusação" value={suspect} onChange={e=>setSuspect(e.target.value)} disabled={!mine||!g.canAccuse||busy} className="h-11 min-w-0 flex-1 rounded-xl border border-white/15 bg-[#29251e] px-3 text-sm"><option value="">Escolher suspeito</option>{g.settings.suspects.map((name,i)=><option key={i} value={i} disabled={g.failed.includes(i)}>{name}</option>)}</select><Button variant="hero" disabled={!mine||!g.canAccuse||busy||suspect===""} onClick={()=>act({type:"accuse",suspect:Number(suspect)})}>Acusar</Button></div>
        </details>
       </section>}
   </div>}
   {tab==="notes"&&<div className="det-notebook-layout">
     <section className="det-panel space-y-3">
       <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="size-5 text-amber-200"/> Caderno de investigação</h2>
       <p className="text-xs text-white/60">Anotações privadas. Marque e desmarque as possibilidades; os itens riscados continuam legíveis.</p>
       <div className="det-note-picker" aria-label="Categoria do caderno">{NOTE_GROUPS.map(([key,title])=><button key={key} type="button" aria-pressed={noteGroup===key} onClick={()=>setNoteGroup(key)}>{title}</button>)}</div>
       <div className="det-note-grid">{NOTE_GROUPS.map(([key,title])=><fieldset key={key} className="det-notes" data-selected={noteGroup===key}><legend className="mb-1 font-bold text-amber-100">{title}</legend>{g.settings[key].map((name,i)=><label key={i} className="flex min-h-8 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-white/5"><input type="checkbox" checked={marks.includes(key+i)} onChange={()=>toggle(key+i)} className="size-4 accent-amber-400"/><span className={marks.includes(key+i)?"line-through text-white/65":"text-white/90"}>{name}</span></label>)}</fieldset>)}</div>
     </section>
     <div className="space-y-3">
       {!isFinished&&<div className="det-panel space-y-2"><h3 className="font-bold">Hipótese pessoal em {g.settings.locations[pos]}</h3><p className="text-xs text-white/55">Registre um palpite para cruzar com suas pistas. Ele não é uma acusação nem é revelado aos outros jogadores.</p><div className="grid gap-2 sm:grid-cols-2"><select aria-label="Suspeito da hipótese" className="h-10 rounded-xl border border-white/15 bg-[#29251e] px-2 text-sm" value={hypSuspect} onChange={e=>setHypSuspect(e.target.value)}><option value="">Suspeito</option>{g.settings.suspects.map((n,i)=><option key={i} value={i}>{n}</option>)}</select><select aria-label="Arma da hipótese" className="h-10 rounded-xl border border-white/15 bg-[#29251e] px-2 text-sm" value={hypWeapon} onChange={e=>setHypWeapon(e.target.value)}><option value="">Arma</option>{g.settings.weapons.map((n,i)=><option key={i} value={i}>{n}</option>)}</select></div><Button variant="glass" disabled={hypSuspect===""||hypWeapon===""} onClick={recordHypothesis}>Registrar hipótese</Button></div>}
       {hypothesis.length>0&&<section className="det-panel space-y-2"><h3 className="font-bold text-amber-100">Minhas hipóteses</h3><ul className="max-h-48 space-y-1 overflow-auto text-sm text-white/70">{hypothesis.map((h,i)=><li key={i}>{h.suspect} · {h.weapon} · {h.location}</li>)}</ul></section>}
     </div>
   </div>}
   {tab==="evidence"&&
     <section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><FileSearch className="size-5 text-amber-200"/> Minhas pistas ({g.dossier.length})</h2>{!g.dossier.length&&<p className="text-sm text-white/60">Investigue um local para começar a reunir evidências.</p>}<div className="grid gap-2 sm:grid-cols-2">{g.dossier.map(e=><article key={e.kind+e.location} className="det-evidence"><span className="text-xs font-bold uppercase tracking-wider text-amber-200">{e.kind==="witness"?"Depoimento":"Vestígio"}</span><strong className="text-sm">{g.settings.locations[e.location]}</strong><p className="text-sm leading-relaxed">{e.kind==="witness"?`O registro de presença confirma o álibi de ${g.settings.suspects[e.index]}.`:`Objeto catalogado: ${g.settings.weapons[e.index]}. O registro de custódia corrobora o álibi de ${g.settings.suspects[e.clears??0]}.`}</p></article>)}</div></section>}
   {tab==="history"&&<section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><Clock className="size-5 text-amber-200"/> Histórico</h2>{g.history.length===0?<p className="text-sm text-white/60">A investigação começou.</p>:<ol className="space-y-2">{[...g.history].reverse().map((e,i)=><li key={i} className="flex items-start gap-2 border-b border-white/10 pb-2 text-sm text-white/75"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-amber-200/70"/>{eventText(e,g,players)}</li>)}</ol>}</section>}
   </div>
   <nav className="det-tabs" role="tablist" aria-label="Interfaces da partida">
    {TABS.map(({id,label,Icon},index)=><button key={id} type="button" id={"det-tab-"+id} role="tab" aria-selected={tab===id} aria-controls={"det-panel-"+id} tabIndex={tab===id?0:-1} onClick={()=>setTab(id)} onKeyDown={e=>{
      const next=e.key==="ArrowRight"?(index+1)%TABS.length:e.key==="ArrowLeft"?(index+TABS.length-1)%TABS.length:e.key==="Home"?0:e.key==="End"?TABS.length-1:null;
      if(next!==null){e.preventDefault();const target=TABS[next]!.id;setTab(target);document.getElementById("det-tab-"+target)?.focus();}
    }}><Icon aria-hidden="true"/><span>{label}{id==="evidence"&&g.dossier.length>0?" ("+g.dossier.length+")":""}</span></button>)}
   </nav>
 </div>
}
