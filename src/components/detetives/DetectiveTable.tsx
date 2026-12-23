import {useEffect,useState} from "react";
import {MapPin,BookOpen,FileSearch,ShieldCheck,Dices,Clock,Fingerprint,UserRound,Target,DoorOpen,ArrowRight,CheckCircle2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {BOT_TURN_MS,OUTSIDE,currentPlayer,type Participant,type Action,type Category,type Evidence,type View} from "../../../server/detetives.js";
import {DetectiveMap} from "./DetectiveMap";
import "./detetives.css";

const TABS=[
 {id:"map",label:"Mapa",Icon:MapPin},
 {id:"notes",label:"Caderno",Icon:BookOpen},
 {id:"evidence",label:"Pistas",Icon:FileSearch},
 {id:"history",label:"Histórico",Icon:Clock},
] as const;
type Tab=typeof TABS[number]["id"];
const NOTE_GROUPS=[["suspects","Suspeitos"],["weapons","Armas"],["locations","Locais"]] as const;
type NoteGroup=typeof NOTE_GROUPS[number][0];
const CATEGORY:Record<Category,NoteGroup>={suspect:"suspects",weapon:"weapons",location:"locations"};
const evidenceTitle=(e:Evidence,g:View)=>e.kind==="exclusion"?g.settings[CATEGORY[e.category]][e.index]??"Possibilidade":e.kind==="witness"?g.settings.suspects[e.index]??"Suspeito":g.settings.suspects[e.clears??0]??"Suspeito";
const evidenceText=(e:Evidence,g:View)=>e.kind==="exclusion"?(e.category==="suspect"?"Não é o responsável.":e.category==="weapon"?"Não é a arma utilizada.":"Não é o local do caso."):e.kind==="witness"?"O depoimento confirma o álibi.":"O registro do vestígio confirma o álibi.";
export function DetectiveTable({game:g,players,me,busy,act,onRematch,host,sandboxSwitch}:{game:View;players:Participant[];me:string;busy:boolean;act:(a:Action)=>void;onRematch:()=>void;host:boolean;sandboxSwitch?: (id:string)=>void}){
 const current=currentPlayer(g),mine=current===me,isFinished=g.phase==="finished",pos=g.positions[me]??OUTSIDE;
 const botDeadline=!isFinished&&players.some(p=>p.id===current&&p.bot)&&typeof g.deadline==="number"?g.deadline:null;
 const [tab,setTab]=useState<Tab>("map"),[noteGroup,setNoteGroup]=useState<NoteGroup>("suspects");
 useEffect(()=>{setTab("map");setNoteGroup("suspects")},[g.id]);
 useEffect(()=>{if(isFinished)setTab("map")},[isFinished]);
 const [selected,setSelected]=useState(pos),[suspect,setSuspect]=useState(""),[weapon,setWeapon]=useState(""),[now,setNow]=useState(Date.now());
 useEffect(()=>{setSelected(pos);setSuspect("");setWeapon("")},[g.id,me,pos,current]);
 useEffect(()=>{if(botDeadline===null)return;setNow(Date.now());const n=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(n)},[botDeadline]);
 const storageKey="universe.detetives.notes.v1:"+g.id+":"+me;
 const [marks,setMarks]=useState<string[]>([]),[legacyNotes,setLegacyNotes]=useState<{suspect:string;weapon:string;location:string}[]>([]);
 useEffect(()=>{try{const v=JSON.parse(localStorage.getItem(storageKey+":hypotheses")??"[]");setLegacyNotes(Array.isArray(v)?v:[])}catch{setLegacyNotes([])}},[storageKey]);
 useEffect(()=>{try{const v=JSON.parse(localStorage.getItem(storageKey)??"[]");setMarks(Array.isArray(v)?v:[])}catch{setMarks([])}},[storageKey]);
 const toggle=(key:string)=>{const next=marks.includes(key)?marks.filter(x=>x!==key):[...marks,key];setMarks(next);try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{}};
 const playerName=(id:string|null)=>players.find(p=>p.id===id)?.name??"Detetive";
 const location=pos===OUTSIDE?"Entrada":g.settings.locations[pos]??"Entrada";
 const changing=g.phase==="move"&&selected!==pos&&selected!==OUTSIDE,choosingDestination=pos===OUTSIDE||changing;
 const latestGuess=[...g.history].reverse().find(e=>e.id===me&&e.type==="guess");
 const latestClue=latestGuess&&g.dossier.find(e=>e.kind==="exclusion"&&e.guessSeq===latestGuess.seq);
 const lastRoll=g.last?.id===me&&(g.last.type==="move"||g.last.type==="blocked")?g.last:null;
 const suspects=g.settings.suspects,weapons=g.settings.weapons;
 const guessed=(category:Category,i:number)=>g.dossier.some(e=>e.kind==="exclusion"?e.category===category&&e.index===i:category==="suspect"&&(e.kind==="witness"?e.index:e.clears)===i);
 return <div className="det-case">
   <div className="det-heading"><div><h1 className="det-title">{isFinished?"Caso encerrado":mine?"Sua vez de investigar":`Investigação de ${playerName(current)}`}</h1><p className="det-subtitle">{g.settings.theme==="mg"?"Minas Gerais":"Clássica"} · Rodada {g.round}</p></div>
     {botDeadline!==null&&<div className="det-clock" aria-label="Tempo do bot"><Clock className="size-4"/> Bot · {Math.max(0,Math.min(BOT_TURN_MS/1000,Math.ceil((botDeadline-now)/1000)))}s</div>}
   </div>
   <div className="det-players" aria-label="Investigadores">{players.map(p=><button key={p.id} disabled={!sandboxSwitch} onClick={()=>sandboxSwitch?.(p.id)} className={"det-player "+(current===p.id?"det-active":"")}><PlayerAvatar id={p.id} name={p.name} size="sm" portrait={p}/><span className="text-left"><span className="block text-sm font-semibold">{p.name}{p.id===me?" (você)":""}</span><span className="block text-xs text-white/55">{g.positions[p.id]===OUTSIDE?"Na entrada":(g.evidenceCounts[p.id]??0)+" pistas"}{g.protection[p.id]?" · protegido":""}</span></span></button>)}</div>
   <div key={tab} id={"det-panel-"+tab} role="tabpanel" aria-labelledby={"det-tab-"+tab} className="det-tab-content">
   {tab==="map"&&isFinished&&<section className="det-panel space-y-3"><h2 className="text-xl font-bold text-amber-200">{playerName(g.winner)} venceu!</h2>{g.solution!==undefined&&<div className="det-solution"><span><UserRound/> {suspects[g.solution]}</span>{g.solutionWeapon!==undefined&&<span><Target/> {weapons[g.solutionWeapon]}</span>}{g.solutionLocation!==undefined&&<span><MapPin/> {g.settings.locations[g.solutionLocation]}</span>}</div>}<ol className="list-decimal pl-5 text-sm">{g.placement.map(id=><li key={id}>{playerName(id)}</li>)}</ol>{host&&<Button variant="hero" onClick={onRematch} disabled={busy}>Nova investigação</Button>}</section>}
   {tab==="map"&&<div className="det-map-layout">
     <section className="det-panel det-map-panel">
       <div className="det-map-heading"><h2 className="flex items-center gap-2 text-lg font-bold"><MapPin className="size-5 text-amber-200"/> Mapa</h2><span className="det-location-chip">{pos===OUTSIDE?<DoorOpen/>:<MapPin/>}{location}</span></div>
       <DetectiveMap game={g} players={players} me={me} selected={selected} canSelect={mine&&g.phase==="move"&&!busy&&!isFinished} onSelect={setSelected}/>
     </section>
     {!isFinished&&<section className="det-panel det-actions space-y-3">
       <div className="det-action-title"><Fingerprint className="size-6 text-amber-200"/><h2 className="font-bold">{!mine?"Aguarde sua vez":choosingDestination?"Escolha um destino":"Faça seu palpite"}</h2></div>
       {!mine?<p className="text-sm text-white/65">Você pode consultar suas pistas e o caderno enquanto espera.</p>:choosingDestination?<>
         <div className="det-destination"><MapPin className="size-5"/><div><span>Destino</span><strong>{selected===OUTSIDE?"Toque em um local do mapa":g.settings.locations[selected]}</strong></div></div>
         <Button variant="hero" className="det-main-action" disabled={busy||selected===OUTSIDE||selected===pos} onClick={()=>act({type:"move",location:selected})}><Dices/>{g.protection[me]?"Ir sem dado":"Jogar dado e ir"}</Button>
         <p className="det-action-hint">{g.protection[me]?"Proteção ativa: você não precisa jogar o dado.":"1 ou 2: perde a vez. 3 a 6: entra no destino."}</p>
         {pos!==OUTSIDE&&<Button variant="glass" className="w-full" onClick={()=>setSelected(pos)}>Ficar em {location}</Button>}
       </>:<>
         <div className="det-destination"><MapPin className="size-5"/><div><span>Local automático</span><strong>{location}</strong></div></div>
         {lastRoll?.type==="move"&&<p className="det-roll-feedback"><CheckCircle2 className="size-4"/>{lastRoll.die===null?"Você chegou sem dado.":`Você tirou ${lastRoll.die} e chegou ao destino.`}</p>}
         <div className="det-guess-fields">
          <label><span><UserRound/> Suspeito</span><select aria-label="Suspeito do palpite" value={suspect} onChange={e=>setSuspect(e.target.value)} disabled={busy}><option value="">Escolha o suspeito</option>{suspects.map((name,i)=><option key={i} value={i}>{name}{guessed("suspect",i)?" — descartado":""}</option>)}</select></label>
          <label><span><Target/> Arma</span><select aria-label="Arma do palpite" value={weapon} onChange={e=>setWeapon(e.target.value)} disabled={busy}><option value="">Escolha a arma</option>{weapons.map((name,i)=><option key={i} value={i}>{name}{guessed("weapon",i)?" — descartada":""}</option>)}</select></label>
         </div>
         <Button variant="hero" className="det-main-action" disabled={busy||suspect===""||weapon===""} onClick={()=>act({type:"guess",suspect:Number(suspect),weapon:Number(weapon)})}><Fingerprint/> Dar palpite</Button>
         <p className="det-action-hint">{g.phase==="move"?"Para mudar de local, toque em outro ponto do mapa.":"Acerte os três elementos para resolver o caso."}</p>
         {g.protection[me]&&<p className="det-roll-feedback"><ShieldCheck className="size-4"/> Se mudar de local nesta vez, não precisa de dado.</p>}
         <Button variant="ghost" className="det-pass" disabled={busy} onClick={()=>act({type:"pass"})}>Passar vez</Button>
       </>}
       {lastRoll?.type==="blocked"&&<p className="det-roll-feedback"><Dices className="size-4"/> Você tirou {lastRoll.die}. Na próxima vez, poderá ir sem dado.</p>}
       {latestGuess&&!latestGuess.correct&&<div className="det-private-feedback"><FileSearch className="size-5 shrink-0"/><div><strong>{latestClue?"Última pista privada":"Seu último palpite não acertou"}</strong><p>{latestClue?evidenceTitle(latestClue,g)+" — "+evidenceText(latestClue,g):"Nenhuma possibilidade nova foi descartada."}</p></div><button type="button" aria-label="Ver minhas pistas" onClick={()=>setTab("evidence")}><ArrowRight/></button></div>}
     </section>}
   </div>}
   {tab==="notes"&&<section className="det-panel space-y-3">
       <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="size-5 text-amber-200"/> Caderno de investigação</h2>
       <p className="text-xs text-white/60">Risque as possibilidades que deseja descartar.</p>
       <div className="det-note-picker" aria-label="Categoria do caderno">{NOTE_GROUPS.map(([key,title])=><button key={key} type="button" aria-pressed={noteGroup===key} onClick={()=>setNoteGroup(key)}>{title}</button>)}</div>
       <div className="det-note-grid">{NOTE_GROUPS.map(([key,title])=><fieldset key={key} className="det-notes" data-selected={noteGroup===key}><legend className="mb-1 font-bold text-amber-100">{title}</legend>{g.settings[key].map((name,i)=><label key={i} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-white/5"><input type="checkbox" checked={marks.includes(key+i)} onChange={()=>toggle(key+i)} className="size-4 accent-amber-400"/><span className={marks.includes(key+i)?"line-through text-white/65":"text-white/90"}>{name}</span></label>)}</fieldset>)}</div>
       {legacyNotes.length>0&&<details className="det-legacy-notes"><summary>Hipóteses privadas anteriores</summary>{legacyNotes.map((h,i)=><p key={i}>{h.suspect} · {h.weapon} · {h.location}</p>)}</details>}
   </section>}
   {tab==="evidence"&&<section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><FileSearch className="size-5 text-amber-200"/> Minhas pistas ({g.dossier.length})</h2>{!g.dossier.length?<p className="text-sm text-white/60">Se um palpite estiver errado, você pode receber uma pista privada.</p>:<div className="grid gap-2 sm:grid-cols-2">{[...g.dossier].reverse().map((e,i)=><article key={i} className="det-evidence"><span className="text-xs font-bold uppercase tracking-wider text-amber-200">{e.kind==="exclusion"?e.category==="suspect"?"Suspeito":e.category==="weapon"?"Arma":"Local":e.kind==="witness"?"Depoimento":"Vestígio"}</span><strong className="text-sm">{evidenceTitle(e,g)}</strong><p className="text-sm leading-relaxed">{evidenceText(e,g)}</p></article>)}</div>}</section>}
   {tab==="history"&&<section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><Clock className="size-5 text-amber-200"/> Histórico de palpites</h2>{!g.history.length?<p className="text-sm text-white/60">Nenhum palpite foi feito ainda.</p>:<ul className="det-guess-history">{[...g.history].reverse().filter(e=>e.type==="guess").map((e,i)=>{
      const p=players.find(p=>p.id===e.id);
      return <li key={e.seq??i} className="det-history-item"><div className="det-history-person"><PlayerAvatar id={e.id} name={p?.name??"Detetive"} size="sm" {...(p?{portrait:p}:{})}/><strong>{p?.name??e.name??"Detetive"}</strong><span>{e.round?"Rodada "+e.round:""}</span>{e.correct&&<span className="det-won">Acertou</span>}</div><div className="det-history-triple"><span><UserRound/> {g.settings.suspects[e.suspect??0]}</span><span><Target/> {g.settings.weapons[e.weapon??0]}</span><span><MapPin/> {g.settings.locations[e.location??0]}</span></div></li>
    })}</ul>}</section>}
   </div>
   <nav className="det-tabs" role="tablist" aria-label="Interfaces da partida">
    {TABS.map(({id,label,Icon},index)=><button key={id} type="button" id={"det-tab-"+id} role="tab" aria-selected={tab===id} aria-controls={"det-panel-"+id} tabIndex={tab===id?0:-1} onClick={()=>setTab(id)} onKeyDown={e=>{
      const next=e.key==="ArrowRight"?(index+1)%TABS.length:e.key==="ArrowLeft"?(index+TABS.length-1)%TABS.length:e.key==="Home"?0:e.key==="End"?TABS.length-1:null;
      if(next!==null){e.preventDefault();const target=TABS[next]!.id;setTab(target);document.getElementById("det-tab-"+target)?.focus();}
    }}><Icon aria-hidden="true"/><span>{label}{id==="evidence"&&g.dossier.length>0?" ("+g.dossier.length+")":""}</span></button>)}
   </nav>
 </div>
}
