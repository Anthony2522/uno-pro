import {useCallback,useEffect,useLayoutEffect,useRef,useState} from "react";
import {MapPin,BookOpen,FileSearch,ShieldCheck,Dices,Clock,Fingerprint,UserRound,Target,DoorOpen,ArrowRight,CheckCircle2,LoaderCircle,MinusCircle,Scale} from "lucide-react";
import {Button} from "@/components/ui/button";
import {AlertDialog,AlertDialogContent,AlertDialogHeader,AlertDialogTitle,AlertDialogDescription,AlertDialogFooter,AlertDialogCancel,AlertDialogAction} from "@/components/ui/alert-dialog";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {BOT_TURN_MS,OUTSIDE,currentPlayer,type Participant,type Action,type Category,type Card,type DiceRoll,type View} from "../../../server/detetives.js";
import {DetectiveMap} from "./DetectiveMap";
import {DetectiveDice} from "./DetectiveDice";
import {initialNotebookMarks,loadNotebookMarks} from "./notebook.js";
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
const CARD_TITLE:Record<Category,string>={suspect:"Suspeito",weapon:"Arma",location:"Local"};
const CARD_ICON={suspect:UserRound,weapon:Target,location:MapPin};
const cardName=(card:Card,g:View)=>g.settings[CATEGORY[card.category]][card.index]??"Carta";
const cardKey=(card:Card)=>card.category+":"+card.index;
function CardFace({card,game}:{card:Card;game:View}){
 const Icon=CARD_ICON[card.category];
 return <div className="det-card-face" data-category={card.category}><span className="det-card-category">{CARD_TITLE[card.category]}</span><Icon aria-hidden="true"/><strong>{cardName(card,game)}</strong></div>;
}
export function DetectiveTable({game:g,players,me,busy,act,onRematch,host,sandboxSwitch}:{game:View;players:Participant[];me:string;busy:boolean;act:(a:Action)=>Promise<boolean>;onRematch:()=>void;host:boolean;sandboxSwitch?: (id:string)=>void}){
 const [animatedRoll,setAnimatedRoll]=useState<DiceRoll|null>(null);
 const seenRoll=useRef({caseId:g.id,seq:g.diceRoll?.seq??0});
 const rollQueue=useRef<DiceRoll[]>([]);
 const finishRoll=useCallback(()=>{setAnimatedRoll(rollQueue.current.shift()??null)},[]);
 // Ignore an old roll on initial mount/rematch; replay each fresh committed
 // roll once even when polling delivers the same game several times.
 useLayoutEffect(()=>{
  if(seenRoll.current.caseId!==g.id){
   seenRoll.current={caseId:g.id,seq:g.diceRoll?.seq??0};rollQueue.current=[];setAnimatedRoll(null);return;
  }
  const roll=g.diceRoll;
  if(!roll||roll.seq<=seenRoll.current.seq)return;
  seenRoll.current.seq=roll.seq;
  if(animatedRoll)rollQueue.current.push(roll);else setAnimatedRoll(roll);
 },[g.id,g.diceRoll?.seq,animatedRoll]);
 const mapGame=animatedRoll?{...g,positions:{...g.positions,[animatedRoll.id]:animatedRoll.from}}:g;
 const current=currentPlayer(g),mine=current===me,isFinished=g.phase==="finished",pos=g.positions[me]??OUTSIDE;
 const isEliminated=(g.eliminated??[]).includes(me);
 const botDeadline=!isFinished&&players.some(p=>p.id===current&&p.bot)&&typeof g.deadline==="number"?g.deadline:null;
 const [tab,setTab]=useState<Tab>("map"),[noteGroup,setNoteGroup]=useState<NoteGroup>("suspects");
 useEffect(()=>{setTab("map");setNoteGroup("suspects")},[g.id]);
 const responding=g.phase==="refute",mustShow=responding&&mine&&!isEliminated&&g.responseOptions.length>0;
 const pendingGuess=g.history.find(e=>e.seq===g.pending?.guessSeq);
 const latestGuess=[...g.history].reverse().find(e=>e.id===me&&e.type==="guess"&&!e.final);
 const [submittingGuess,setSubmittingGuess]=useState(false);
 const myPending=responding&&pendingGuess?.id===me;
 useEffect(()=>{if(mustShow||myPending)setTab("evidence")},[mustShow,myPending,g.pending?.guessSeq,me]);
 useEffect(()=>{if(isFinished&&g.winner!==me)setTab("map")},[isFinished,g.winner,me]);
 const [selected,setSelected]=useState(pos),[suspect,setSuspect]=useState(""),[weapon,setWeapon]=useState(""),[now,setNow]=useState(Date.now());
 const [confirmFinal,setConfirmFinal]=useState(false);
 useEffect(()=>{setSelected(pos);setSuspect("");setWeapon("");setConfirmFinal(false)},[g.id,me,pos,current]);
 useEffect(()=>{if(isEliminated||isFinished){setConfirmFinal(false);setTab("map")}},[isEliminated,isFinished]);
 useEffect(()=>{if(botDeadline===null)return;setNow(Date.now());const n=setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(n)},[botDeadline]);
 const storageKey="universe.detetives.notes.v1:"+g.id+":"+me;
 const [marks,setMarks]=useState<string[]>([]),[legacyNotes,setLegacyNotes]=useState<{suspect:string;weapon:string;location:string}[]>([]);
 useEffect(()=>{try{const v=JSON.parse(localStorage.getItem(storageKey+":hypotheses")??"[]");setLegacyNotes(Array.isArray(v)?v:[])}catch{setLegacyNotes([])}},[storageKey]);
 // Only initialize once per case and investigator, before the notebook is
 // painted. Polling, receiving clues and newly public cards never re-run it.
 useLayoutEffect(()=>{try{setMarks(loadNotebookMarks(localStorage,storageKey,g.hand,g.initialPublicCards))}catch{setMarks(initialNotebookMarks(g.hand,g.initialPublicCards))}},[storageKey]);
 const toggle=(key:string)=>{const next=marks.includes(key)?marks.filter(x=>x!==key):[...marks,key];setMarks(next);try{localStorage.setItem(storageKey,JSON.stringify(next))}catch{}};
 const playerName=(id:string|null)=>players.find(p=>p.id===id)?.name??g.history.flatMap(e=>e.checks??[]).find(c=>c.id===id)?.name??"Detetive";
 const location=pos===OUTSIDE?"Entrada":g.settings.locations[pos]??"Entrada";
 const changing=g.phase==="move"&&selected!==pos&&selected!==OUTSIDE,choosingDestination=pos===OUTSIDE||changing;
 const latestClue=latestGuess&&g.shownCards.find(e=>e.guessSeq===latestGuess.seq);
 const recentGuess=g.history.at(-1);
 const seats=g.ids.flatMap(id=>players.filter(p=>p.id===id));
 const lastRoll=g.last?.id===me&&(g.last.type==="move"||g.last.type==="blocked")?g.last:null;
 const suspects=g.settings.suspects,weapons=g.settings.weapons;
 const canFinal=mine&&!isEliminated&&!isFinished&&!responding&&!busy&&!animatedRoll&&!choosingDestination&&pos!==OUTSIDE&&suspect!==""&&weapon!=="";
 const submitFinal=async()=>{
  if(!canFinal)return;
  setConfirmFinal(false);setTab("map");
  await act({type:"final",suspect:Number(suspect),weapon:Number(weapon)});
 };
 const submitGuess=async()=>{
  setTab("evidence");setSubmittingGuess(true);
  try{await act({type:"guess",suspect:Number(suspect),weapon:Number(weapon)})}finally{setSubmittingGuess(false)}
 };
 const received=[...g.shownCards].reverse();
 const displayGuess=responding&&mine?pendingGuess:latestGuess;
 const guessed=(category:Category,i:number)=>[...g.hand,...g.publicCards,...g.shownCards.map(r=>r.card)].some(c=>c.category===category&&c.index===i);
 const inHand=(category:Category,i:number)=>g.hand.some(c=>c.category===category&&c.index===i);
 const guessOption=(category:"suspect"|"weapon",name:string,i:number)=>{
  const own=inHand(category,i);
  // A native option's colors/weight are controlled partly by the OS.
  // The diamond and explicit label also distinguish the card on mobile.
  return <option key={i} value={i} data-in-hand={own}>{own?"◆ "+name+" — Você tem esta carta":name+(guessed(category,i)?category==="suspect"?" — descartado":" — descartada":"")}</option>;
 };
 return <div className="det-case">
   <div className="det-heading" inert={!!animatedRoll}><div><h1 className="det-title">{isEliminated?"Você foi eliminado":isFinished?g.winner===me?"Você venceu!":"Caso encerrado":responding?mustShow?"Sua vez de mostrar uma carta":`${mine?"Conferindo suas cartas":playerName(current)+" está pensando"}`:mine?"Sua vez de investigar":`Investigação de ${playerName(current)}`}</h1><p className="det-subtitle">{g.settings.theme==="mg"?"Minas Gerais":"Clássica"} · Rodada {g.round}</p></div>
     {botDeadline!==null&&<div className="det-clock" aria-label="Tempo do bot"><Clock className="size-4"/> Bot · {Math.max(0,Math.min(BOT_TURN_MS/1000,Math.ceil((botDeadline-now)/1000)))}s</div>}
   </div>
   <div className="det-players" inert={!!animatedRoll} aria-label="Investigadores">{seats.map(p=>{const out=(g.eliminated??[]).includes(p.id);return <button key={p.id} disabled={!sandboxSwitch} onClick={()=>sandboxSwitch?.(p.id)} className={"det-player "+(current===p.id&&!out?"det-active":"")} data-eliminated={out}><PlayerAvatar id={p.id} name={p.name} size="sm" portrait={p}/><span className="text-left"><span className="block text-sm font-semibold">{p.name}{p.id===me?" (você)":""}</span><span className="block text-xs text-white/55">{out?"Eliminado":<>{g.positions[p.id]===OUTSIDE?"Na entrada":g.settings.locations[g.positions[p.id]??OUTSIDE]}{g.protection[p.id]?" · protegido":""}</>}</span></span></button>})}</div>
   {isEliminated&&<div role="status" className="det-final-loss"><MinusCircle className="size-5 shrink-0"/><div><strong>Você não acertou o chute e perdeu.</strong><p>{isFinished?"A investigação terminou.":"Os outros investigadores continuam jogando."}</p></div></div>}
   {recentGuess?.response==="none"&&!recentGuess.correct&&<p role="status" className="det-response-banner">Ninguém tinha uma carta para mostrar no palpite de {playerName(recentGuess.id)}.</p>}
   <div key={tab} id={"det-panel-"+tab} role="tabpanel" inert={!!animatedRoll} aria-labelledby={"det-tab-"+tab} className="det-tab-content">
   {tab==="map"&&isFinished&&<section className="det-panel space-y-3"><h2 className="text-xl font-bold text-amber-200">{g.winner===me?"Você venceu!":playerName(g.winner)+" venceu!"}</h2>{!isEliminated&&g.solution!==undefined&&<div className="det-solution"><span><UserRound/> {suspects[g.solution]}</span>{g.solutionWeapon!==undefined&&<span><Target/> {weapons[g.solutionWeapon]}</span>}{g.solutionLocation!==undefined&&<span><MapPin/> {g.settings.locations[g.solutionLocation]}</span>}</div>}<ol className="list-decimal pl-5 text-sm">{g.placement.map(id=><li key={id}>{playerName(id)}</li>)}</ol>{host&&<Button variant="hero" onClick={onRematch} disabled={busy}>Nova investigação</Button>}</section>}
   {tab==="map"&&<div className="det-map-layout">
     <section className="det-panel det-map-panel">
       <div className="det-map-heading"><h2 className="flex items-center gap-2 text-lg font-bold"><MapPin className="size-5 text-amber-200"/> Mapa</h2><span className="det-location-chip">{pos===OUTSIDE?<DoorOpen/>:<MapPin/>}{location}</span></div>
       <DetectiveMap game={mapGame} players={players} me={me} selected={selected} canSelect={mine&&!isEliminated&&g.phase==="move"&&!busy&&!isFinished&&!animatedRoll} onSelect={setSelected}/>
     </section>
     {!isFinished&&!isEliminated&&<section className="det-panel det-actions space-y-3">
       <div className="det-action-title"><Fingerprint className="size-6 text-amber-200"/><h2 className="font-bold">{responding?mustShow?"Mostre uma carta":"Aguardando resposta":!mine?"Aguarde sua vez":choosingDestination?"Escolha um destino":"Faça seu palpite"}</h2></div>
       {responding?<div className="space-y-3">
         <p className="text-sm text-white/70">{mustShow?"Você precisa mostrar uma carta correspondente.":`${playerName(current)} está pensando…`}</p>
         <Button variant="hero" className="det-main-action" onClick={()=>setTab("evidence")}>Acompanhar em Pistas <ArrowRight/></Button>
       </div>:!mine?<p className="text-sm text-white/65">Você pode consultar suas pistas e o caderno enquanto espera.</p>:choosingDestination?<>
         <div className="det-destination"><MapPin className="size-5"/><div><span>Destino</span><strong>{selected===OUTSIDE?"Toque em um local do mapa":g.settings.locations[selected]}</strong></div></div>
         <Button variant="hero" className="det-main-action" disabled={busy||selected===OUTSIDE||selected===pos} onClick={()=>act({type:"move",location:selected})}><Dices/>{g.protection[me]?"Ir sem dado":"Jogar dado e ir"}</Button>
         <p className="det-action-hint">{g.protection[me]?"Proteção ativa: você não precisa jogar o dado.":"1 ou 2: perde a vez. 3 a 6: entra no destino."}</p>
         {pos!==OUTSIDE&&<Button variant="glass" className="w-full" onClick={()=>setSelected(pos)}>Ficar em {location}</Button>}
       </>:<>
         <div className="det-destination"><MapPin className="size-5"/><div><span>Local automático</span><strong>{location}</strong></div></div>
         {lastRoll?.type==="move"&&<p className="det-roll-feedback"><CheckCircle2 className="size-4"/>{lastRoll.die===null?"Você chegou sem dado.":`Você tirou ${lastRoll.die} e chegou ao destino.`}</p>}
         <div className="det-guess-fields">
          <label><span><UserRound/> Suspeito</span><select aria-label="Suspeito do palpite" data-in-hand={suspect!==""&&inHand("suspect",Number(suspect))} value={suspect} onChange={e=>setSuspect(e.target.value)} disabled={busy}><option value="">Escolha o suspeito</option>{suspects.map((name,i)=>guessOption("suspect",name,i))}</select></label>
          <label><span><Target/> Arma</span><select aria-label="Arma do palpite" data-in-hand={weapon!==""&&inHand("weapon",Number(weapon))} value={weapon} onChange={e=>setWeapon(e.target.value)} disabled={busy}><option value="">Escolha a arma</option>{weapons.map((name,i)=>guessOption("weapon",name,i))}</select></label>
         </div>
         <Button variant="hero" className="det-main-action" disabled={busy||suspect===""||weapon===""} onClick={submitGuess}><Fingerprint/> Dar palpite</Button>
         <p className="det-action-hint">{g.phase==="move"?"Para mudar de local, toque em outro ponto do mapa.":"Investigue para receber pistas. Use o palpite final quando tiver certeza."}</p>
         {g.protection[me]&&<p className="det-roll-feedback"><ShieldCheck className="size-4"/> Se mudar de local nesta vez, não precisa de dado.</p>}
         <Button variant="ghost" className="det-pass" disabled={busy} onClick={()=>act({type:"pass"})}>Passar vez</Button>
       </>}
       {lastRoll?.type==="blocked"&&<p className="det-roll-feedback"><Dices className="size-4"/> Você tirou {lastRoll.die}. Na próxima vez, poderá ir sem dado.</p>}
       {latestGuess&&!latestGuess.correct&&latestGuess.response!=="pending"&&<div className="det-private-feedback"><FileSearch className="size-5 shrink-0"/><div><strong>{latestClue?"Carta mostrada só para você":latestGuess.response==="none"?"Ninguém tinha uma carta":"Seu último palpite"}</strong><p>{latestClue?playerName(latestClue.from)+" mostrou: "+cardName(latestClue.card,g)+" ("+CARD_TITLE[latestClue.card.category]+").":latestGuess.response==="none"?"Nenhum outro jogador tinha uma carta correspondente.":"Consulte o histórico de palpites."}</p></div><button type="button" aria-label="Ver minhas pistas" onClick={()=>setTab("evidence")}><ArrowRight/></button></div>}

     </section>}
   </div>}
   {tab==="map"&&!isFinished&&!isEliminated&&<div className="det-final-footer">
     <Button variant="hero" className="det-final-cta" disabled={!canFinal} onClick={()=>setConfirmFinal(true)}><Scale className="size-5"/> Dar palpite final</Button>
   </div>}
   {tab==="notes"&&<section className="det-panel space-y-3">
       <h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="size-5 text-amber-200"/> Caderno de investigação</h2>
       <p className="text-xs text-white/60">Risque as possibilidades que deseja descartar.</p>
       <div className="det-note-picker" aria-label="Categoria do caderno">{NOTE_GROUPS.map(([key,title])=><button key={key} type="button" aria-pressed={noteGroup===key} onClick={()=>setNoteGroup(key)}>{title}</button>)}</div>
       <div className="det-note-grid">{NOTE_GROUPS.map(([key,title])=><fieldset key={key} className="det-notes" data-selected={noteGroup===key}><legend className="mb-1 font-bold text-amber-100">{title}</legend>{g.settings[key].map((name,i)=><label key={i} className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-2 py-1 hover:bg-white/5"><input type="checkbox" checked={marks.includes(key+i)} onChange={()=>toggle(key+i)} className="size-4 accent-amber-400"/><span className={marks.includes(key+i)?"line-through text-white/65":"text-white/90"}>{name}</span></label>)}</fieldset>)}</div>
       {legacyNotes.length>0&&<details className="det-legacy-notes"><summary>Hipóteses privadas anteriores</summary>{legacyNotes.map((h,i)=><p key={i}>{h.suspect} · {h.weapon} · {h.location}</p>)}</details>}
   </section>}
   {tab==="evidence"&&<div className="det-card-sections">
     {(submittingGuess||displayGuess||responding&&mine)&&<section className="det-panel det-consult-panel space-y-3" aria-live="polite">
       <div className="det-consult-title"><Fingerprint className="size-5 text-amber-200"/><h2>{mustShow?"Mostre uma carta":submittingGuess||myPending?"Aguardando respostas":responding&&mine?"Conferindo suas cartas":"Resultado do seu palpite"}</h2></div>
       {submittingGuess?<p className="det-consult-loading"><LoaderCircle/> Enviando seu palpite…</p>:displayGuess?<>
        <div className="det-history-triple"><span><UserRound/>{suspects[displayGuess.suspect??0]}</span><span><Target/>{weapons[displayGuess.weapon??0]}</span><span><MapPin/>{g.settings.locations[displayGuess.location??0]}</span></div>
        {mustShow?<><p className="text-sm text-white/75"><strong>{playerName(displayGuess.id)}</strong> fez este palpite. Escolha uma das suas cartas correspondentes para revelar somente a essa pessoa. É obrigatório mostrar uma.</p>
          <div className="det-show-options">{g.responseOptions.map(card=><button key={cardKey(card)} className="det-show-card" aria-label={"Mostrar "+cardName(card,g)} disabled={busy} onClick={()=>void act({type:"show",card})}><CardFace card={card} game={g}/><span>Mostrar</span></button>)}</div>
        </>:<>
         {displayGuess.checks&&displayGuess.checks.length>0&&<ol className="det-consult-list" aria-label="Jogadores consultados">{displayGuess.checks.map(check=>{
           const p=players.find(p=>p.id===check.id);
           return <li key={check.id} data-status={check.status}><PlayerAvatar id={check.id} name={check.name} size="sm" {...(p?{portrait:p}:{})}/><div><strong>{check.name}</strong><span>{check.status==="thinking"?"Está pensando…":check.status==="none"?"Não tinha nenhuma carta do palpite.":check.status==="shown"?"Mostrou uma carta.":"Saiu da partida."}</span></div>{check.status==="thinking"?<LoaderCircle className="det-consult-spin"/>:check.status==="shown"?<CheckCircle2/>:<MinusCircle/>}</li>;
         })}</ol>}
         {displayGuess.response==="pending"?<p className="det-action-hint">Aguardando {playerName(displayGuess.responder??null)}. O primeiro jogador que tiver uma carta deve mostrá-la.</p>:displayGuess.correct?<div className="det-consult-outcome"><CheckCircle2/> Você resolveu o caso! <Button variant="glass" onClick={()=>setTab("map")}>Ver resultado</Button></div>:displayGuess.response==="none"?<div className="det-consult-outcome"><MinusCircle/> Ninguém tinha uma carta para mostrar.</div>:latestClue?<div className="det-consult-outcome"><ShieldCheck/> {latestClue.fromName??playerName(latestClue.from)} te mostrou <strong>{cardName(latestClue.card,g)}</strong>.</div>:displayGuess.response==="cancelled"?<p className="det-action-hint">Consulta cancelada.</p>:null}
        </>}
       </>:<p className="det-consult-loading"><LoaderCircle/> Conferindo as cartas…</p>}
       {sandboxSwitch&&current&&current!==me&&<Button variant="glass" onClick={()=>sandboxSwitch(current)}>Controlar {playerName(current)} (Sandbox)</Button>}
       {!responding&&mine&&!isFinished&&<Button variant="hero" onClick={()=>setTab("map")}>Voltar ao mapa</Button>}
     </section>}
     <section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="size-5 text-amber-200"/> Pistas recebidas ({received.length})</h2>{received.length?<ul className="det-received-list">{received.map((clue,i)=><li key={clue.guessSeq} data-latest={i===0}><CardFace card={clue.card} game={g}/><div className="det-received-detail">{i===0&&<span className="det-latest-clue">Última pista</span>}<strong>{clue.fromName??playerName(clue.from)} te mostrou {cardName(clue.card,g)}</strong><span>{CARD_TITLE[clue.card.category]}{clue.round?" · Rodada "+clue.round:""}</span><small>Vista apenas por você</small></div></li>)}</ul>:<p className="text-sm text-white/60">As cartas que outros investigadores mostrarem aparecerão aqui.</p>}</section>
     <section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><FileSearch className="size-5 text-amber-200"/> Minhas cartas ({g.hand.length})</h2><p className="text-xs text-white/60">Somente você vê estas cartas.</p>{g.hand.length?<div className="det-card-grid">{[...g.hand].sort((a,b)=>NOTE_GROUPS.findIndex(([k])=>k===CATEGORY[a.category])-NOTE_GROUPS.findIndex(([k])=>k===CATEGORY[b.category])||a.index-b.index).map(card=><CardFace key={cardKey(card)} card={card} game={g}/>)}</div>:<p className="text-sm text-white/60">Nenhuma carta na sua mão.</p>}</section>
     <section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><BookOpen className="size-5 text-amber-200"/> Cartas de todos ({g.publicCards.length})</h2><p className="text-xs text-white/60">Cartas públicas, visíveis para todos os investigadores.</p>{g.publicCards.length?<div className="det-card-grid">{g.publicCards.map(card=><CardFace key={cardKey(card)} card={card} game={g}/>)}</div>:<p className="text-sm text-white/60">Não sobraram cartas na distribuição.</p>}</section>
   </div>}
   {tab==="history"&&<section className="det-panel space-y-3"><h2 className="flex items-center gap-2 text-lg font-bold"><Clock className="size-5 text-amber-200"/> Histórico de palpites</h2>{!g.history.length?<p className="text-sm text-white/60">Nenhum palpite foi feito ainda.</p>:<ul className="det-guess-history">{[...g.history].reverse().filter(e=>e.type==="guess").map((e,i)=>{
      const p=players.find(p=>p.id===e.id),reveal=g.shownCards.find(r=>r.guessSeq===e.seq);
      return <li key={e.seq??i} className="det-history-item"><div className="det-history-person"><PlayerAvatar id={e.id} name={p?.name??"Detetive"} size="sm" {...(p?{portrait:p}:{})}/><strong>{p?.name??e.name??"Detetive"}</strong><span>{e.round?"Rodada "+e.round:""}</span>{e.final&&<span className="det-won">Palpite final · {e.correct?"Acertou":"Eliminado"}</span>}{!e.final&&e.correct&&<span className="det-won">Acertou</span>}</div>{!(isEliminated&&e.final&&e.correct)&&<div className="det-history-triple"><span><UserRound/> {g.settings.suspects[e.suspect??0]}</span><span><Target/> {g.settings.weapons[e.weapon??0]}</span><span><MapPin/> {g.settings.locations[e.location??0]}</span></div>}{e.response&&<p className="det-guess-result">{e.response==="none"?"Ninguém tinha uma carta para mostrar.":e.response==="pending"?`Aguardando ${playerName(e.responder??null)}.`:e.response==="cancelled"?"Resposta cancelada.":reveal?<><ShieldCheck className="size-4"/> {playerName(reveal.from)} mostrou só para você: <strong>{cardName(reveal.card,g)}</strong> ({CARD_TITLE[reveal.card.category]}).</>:`${playerName(e.responder??null)} mostrou uma carta em particular.`}</p>}</li>
    })}</ul>}</section>}
   </div>
   <nav className="det-tabs" inert={!!animatedRoll} role="tablist" aria-label="Interfaces da partida">
    {TABS.map(({id,label,Icon},index)=><button key={id} type="button" id={"det-tab-"+id} role="tab" aria-selected={tab===id} aria-controls={"det-panel-"+id} tabIndex={tab===id?0:-1} onClick={()=>setTab(id)} onKeyDown={e=>{
      const next=e.key==="ArrowRight"?(index+1)%TABS.length:e.key==="ArrowLeft"?(index+TABS.length-1)%TABS.length:e.key==="Home"?0:e.key==="End"?TABS.length-1:null;
      if(next!==null){e.preventDefault();const target=TABS[next]!.id;setTab(target);document.getElementById("det-tab-"+target)?.focus();}
    }}><Icon aria-hidden="true"/><span>{label}{id==="evidence"&&g.shownCards.length>0?" ("+g.shownCards.length+")":""}</span></button>)}
   </nav>
   <AlertDialog open={confirmFinal&&canFinal} onOpenChange={setConfirmFinal}>
     <AlertDialogContent className="glass-strong w-[calc(100%_-_2rem)] max-w-md rounded-2xl border-amber-400/40">
       <AlertDialogHeader><AlertDialogTitle>Tem certeza que quer dar o palpite final?</AlertDialogTitle><AlertDialogDescription>Se você errar, perderá o jogo e será eliminado da investigação.</AlertDialogDescription></AlertDialogHeader>
       <div className="det-final-summary"><span><UserRound/> {suspects[Number(suspect)]}</span><span><Target/> {weapons[Number(weapon)]}</span><span><MapPin/> {location}</span></div>
       <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction className="det-final-confirm" onClick={()=>void submitFinal()}>Sim, dar palpite final</AlertDialogAction></AlertDialogFooter>
     </AlertDialogContent>
   </AlertDialog>
   {animatedRoll&&<DetectiveDice key={animatedRoll.seq} roll={animatedRoll} me={me} destination={g.settings.locations[animatedRoll.target]??"Destino"} onDone={finishRoll}/>}
 </div>
}
