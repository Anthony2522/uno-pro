// @ts-ignore shared bot names are plain JavaScript
import {pickBotName} from "../../server/botNames.js";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Copy, X } from "lucide-react";
import { guestPortrait, useReadyGuest } from "@/lib/uno/guest";
import { useLanguage } from "@/lib/uno/i18n";
import { PlayerAvatar } from "@/components/uno/PlayerAvatar";
import { AppHeader } from "@/components/uno/AppHeader";
import { LobbyHero } from "@/components/uno/LobbyHero";
import { CreateRoomDialog, type DosCreateSettings } from "@/components/uno/CreateRoomDialog";
import { JoinByCode } from "@/components/uno/JoinByCode";
import { LobbyRoomList } from "@/components/uno/PublicRooms";
import { Button } from "@/components/ui/button";
import { PlayerStatsButton } from "@/components/uno/PlayerStats";
import type { OnlineStats, Wallet } from "@/lib/uno/api";
import { Dialog, DialogTrigger, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { DosWildFace } from "@/components/dos/DosWildFace";
import { act, assignments, botAction, publicView, start, type Action, type Assignment, type Card, type State, type View } from "../../server/dos.js";

type Player={wallet?:Wallet;online_stats?:OnlineStats;id:string;name:string;bot?:boolean;hard?:boolean;avatar_index?:number;avatar_url?:string|null};
type Room={code:string;name:string;host:string;public:boolean;max:number;count:number;status:"waiting"|"playing";players:Player[]};
type Online=Room&{me:string;game:View|null};
type Local={game:State;players:Player[];sandbox:boolean;me:string};
const colors:Record<string,string>={r:"#df323b",y:"#e0ad18",g:"#17884e",b:"#2b69d2"};
const primary="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 px-4 py-3 font-bold text-white shadow-lg transition hover:brightness-110 disabled:opacity-40";
const secondary="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 font-semibold text-white transition hover:bg-white/10 disabled:opacity-40";
const panel="rounded-3xl border border-white/10 bg-white/[0.045] p-4 sm:p-6";
const input="w-full rounded-xl border border-white/15 bg-black/25 px-3 py-3 text-white outline-none focus:border-orange-400";
const nameOf=(players:Player[],id:string|null)=>players.find(p=>p.id===id)?.name??"—";
export const Route=createFileRoute("/dos")({validateSearch:(search:Record<string,unknown>):{room?:string}=>typeof search["room"]==="string"&&/^D[A-F0-9]{6}$/i.test(search["room"])?{room:search["room"].toUpperCase()}:{},component:DosAccessGate,head:({match})=>{
  const invite=!!match.search.room;
  const title=invite?"Você foi convidado para jogar DOS Pro!":"Jogue Dos pro";
  const description=invite?"Entre na sala e mostre sua estratégia nas cartas.":"Uma variante divertida do UNO";
  return {meta:[{title},{name:"description",content:description},{property:"og:title",content:title},{property:"og:description",content:description}]};
}});

function DosCard({card,onClick,selected=false,disabled=false,small=false,decorative=false}:{card:Card;onClick?:()=>void;selected?:boolean;disabled?:boolean;small?:boolean;decorative?:boolean}){
  const special=card.face==="W2"||card.face.endsWith("#"),n=card.face.slice(1),color=colors[card.face[0]!]??"#222";
  const graphic=special?<DosWildFace card={card}/>:<svg viewBox="0 0 70 100" className="block h-full w-full" aria-hidden>
    <rect x="2" y="2" width="66" height="96" rx="8" fill={color} stroke="white" strokeWidth="3"/>
    <ellipse cx="35" cy="50" rx="23" ry="38" transform="rotate(29 35 50)" fill="white"/>
    <text x="35" y="66" fontSize={n==="10"?31:43} fontWeight="900" textAnchor="middle" fill={color}>{n}</text>
    <text x="9" y="19" fill="white" fontSize="12" fontWeight="bold">{n}</text>
    <text x="61" y="81" fill="white" fontSize="12" fontWeight="bold" textAnchor="end" transform="rotate(180 58 83)">{n}</text>
  </svg>;
  const classes=(decorative?"block h-[68px] w-12":small?"h-14 w-10":"h-24 w-[68px] sm:h-32 sm:w-[90px]")+" shrink-0 rounded-lg transition "+(selected?"-translate-y-2 ring-4 ring-orange-300":"")+(disabled?" opacity-60":"");
  return onClick?<button className={classes} disabled={disabled} onClick={onClick} aria-label={card.face} aria-pressed={selected}>{graphic}</button>:<span className={classes}>{graphic}</span>;
}
async function rpc<T>(token:string,fn:string,args:Record<string,unknown>={}):Promise<T>{
  const response=await fetch("/api/rpc/dos_"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_token:token,...args}),cache:"no-store",signal:AbortSignal.timeout(10000)});
  const data=await response.json();if(!response.ok||data.error)throw Error(data.error?.message??"NETWORK");return data.data as T;
}
function DosAccessGate(){
  const {isDev}=useReadyGuest();
  const {language}=useLanguage();
  const en=language==="en";
  if(isDev)return <DosPage/>;
  return <div className="flex min-h-dvh items-center justify-center bg-[#150b0b] px-5 text-white">
    <section className={panel+" max-w-md text-center"}>
      <h1 className="text-3xl font-black">DOS Pro — {en?"Coming soon":"Em Breve"}</h1>
      <p className="mt-3 text-white/70">{en?"This game is currently in development.":"Este jogo está em desenvolvimento."}</p>
      <Link to="/" className={secondary+" mt-6"}>{en?"Back to the game hub":"Voltar ao hub de jogos"}</Link>
    </section>
  </div>;
}

function DosPage(){
  const {guest}=useReadyGuest();const {language}=useLanguage();
  const en=language==="en";const t=(pt:string,eng:string)=>en?eng:pt;
  const search=Route.useSearch(),navigate=Route.useNavigate();
  const key="dospro.local.v1:"+guest.guest_id;
  const [saved,setSaved]=useState<Local|null>(()=>{try{return JSON.parse(localStorage.getItem(key)??"null") as Local|null;}catch{return null;}});
  const [localOpen,setLocalOpen]=useState(false);
  const [online,setOnline]=useState<Online|null>(null);
  const [lists,setLists]=useState<{rooms:Room[];mine:Room[]}>({rooms:[],mine:[]});
  const [creating,setCreating]=useState(false),[offline,setOffline]=useState(false);
  const codeRef=useRef<HTMLInputElement>(null),roomsRef=useRef<HTMLDivElement>(null);
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const request=useRef(0);const busyRef=useRef(false);
  const save=useCallback((next:Local|null)=>{setSaved(next);try{if(next)localStorage.setItem(key,JSON.stringify(next));else localStorage.removeItem(key);}catch{/* storage unavailable */}},[key]);
  const token=guest.token;
  const roomCode=search.room;
  const call=useCallback(async(fn:string,args:Record<string,unknown>={})=>{
    if(busyRef.current)return false;
    busyRef.current=true;setBusy(true);setError("");const version=++request.current;
    try{
      const next=await rpc<Online|null>(token,fn,args);
      if(version!==request.current)return false;
      if(next){setOnline(next);setLocalOpen(false);if(roomCode!==next.code)void navigate({search:{room:next.code}});}
      else if(fn==="leave"){setOnline(null);void navigate({search:{}});}
      return true;
    }catch(e){setError(e instanceof Error?e.message:"NETWORK");return false;}
    finally{busyRef.current=false;setBusy(false);}
  },[token,roomCode,navigate]);
  useEffect(()=>{
    if(guest.localOnly||localOpen)return;
    let stopped=false;
    const tick=async()=>{
      if(busyRef.current)return;
      const version=request.current;
      try{
        if(roomCode){
          let next:Online;try{next=await rpc<Online>(token,"state",{code:roomCode});}
          catch(e){if(e instanceof Error&&e.message==="NOT_MEMBER")next=await rpc<Online>(token,"join",{code:roomCode});else throw e;}
          if(!stopped&&!busyRef.current&&version===request.current){setOnline(next);setError("");}
        }else{
          const next=await rpc<{rooms:Room[];mine:Room[]}>(token,"list");
          if(!stopped&&!busyRef.current&&version===request.current){setLists(next);setError("");}
        }
      }catch(e){if(!stopped&&version===request.current)setError(e instanceof Error?e.message:"NETWORK");}
    };
    void tick();const timer=window.setInterval(()=>void tick(),1800);
    return()=>{stopped=true;clearInterval(timer);};
  },[token,roomCode,guest.localOnly,localOpen]);
  useEffect(()=>{if(!roomCode)setOnline(null);},[roomCode]);
  useEffect(()=>{
    if(!localOpen||!saved||saved.sandbox)return;
    const game=saved.game;
    if(game.phase==="finished"||game.phase==="round-end")return;
    const bot=saved.players.find(p=>p.bot&&game.dos[p.id]==="open")??saved.players.find(p=>p.bot&&p.id===game.turn)??(game.ids.some(id=>game.dos[id]==="open")?saved.players.find(p=>p.bot):undefined);
    if(!bot)return;
    const a=botAction(game,bot.id,bot.hard);if(!a)return;
    const timer=window.setTimeout(()=>save({...saved,game:act(game,bot.id,a)}),1100);
    return()=>clearTimeout(timer);
  },[localOpen,saved,save]);
  const openLocal=(sandbox:boolean,easy=0,hard=3)=>{
    if(saved&&!window.confirm(t("Substituir a partida DOS salva?","Replace the saved DOS match?")))return false;
    const names=[guest.nickname];const players:Player[]=[{id:guest.guest_id,name:guest.nickname,avatar_index:guestPortrait(guest).avatar_index,avatar_url:guestPortrait(guest).avatar_url},...Array.from({length:sandbox?1:easy+hard},(_,i)=>({id:"local-"+i,name:sandbox?t("Jogador 2","Player 2"):(()=>{const name=pickBotName(names);names.push(name);return name;})(),bot:!sandbox,hard:!sandbox&&i>=easy}))];
    save({game:start(players.map(p=>p.id)),players,sandbox,me:guest.guest_id});setLocalOpen(true);setOffline(false);setOnline(null);void navigate({search:{}});return true;
  };
  const back=()=>{++request.current;setLocalOpen(false);setOnline(null);setError("");void navigate({search:{}});};
  const game=localOpen&&saved?publicView(saved.game,saved.me):roomCode?online?.game??null:null;
  const players=localOpen&&saved?saved.players:online?.players??[];
  const me=localOpen&&saved?saved.me:guest.guest_id;
  function action(a:Action){
    setError("");
    if(localOpen&&saved){try{save({...saved,game:act(saved.game,saved.me,a)});}catch(e){setError(e instanceof Error?e.message:"INVALID_ACTION");}}
    else if(online?.game)void call("action",{code:online.code,seq:online.game.seq,action:a});
  }
  return <div className="dos-theme min-h-dvh bg-[#150b0b] text-white" style={{backgroundImage:"radial-gradient(ellipse at 50% 0%,#491a12 0%,#1f0d0d 42%,#10090a 95%)"}}>
    <AppHeader game="dos" onHome={back} manual={<DosManual en={en}/>}/>
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      {error&&<p role="alert" className="mb-3 rounded-xl border border-orange-500/40 bg-orange-950/60 p-3 text-sm">{t("Não foi possível concluir: ","Could not complete: ")}{error}</p>}
      {game?<><button className={secondary+" mb-3"} onClick={back}><ArrowLeft className="size-4"/>{t("Voltar ao lobby","Back to lobby")}</button>
        {localOpen&&saved?.sandbox&&<div className="mb-3 flex flex-wrap gap-2">{players.map(p=><button key={p.id} className={p.id===me?primary:secondary} onClick={()=>save({...saved,me:p.id})}>{p.name}</button>)}</div>}
        <DosTable key={localOpen?"local":online?.code} game={game} players={players} me={me} act={action} en={en} disabled={busy} canNext={localOpen||online?.host===me} showStats={!localOpen}/>
      </>:roomCode?<section className={panel}>
        <button onClick={back} className={secondary+" mb-3"}><ArrowLeft className="size-4"/>{t("Voltar","Back")}</button>
        {online?<><h1 className="text-3xl font-black">{online.name}</h1>
          <p className="mt-2 text-orange-300">{online.code} · {online.count}/{online.max}</p>
          <button className={secondary+" mt-3"} onClick={()=>void navigator.clipboard.writeText(location.origin+"/dos?room="+online.code).then(()=>setError("")).catch(()=>setError(t("Não foi possível copiar","Unable to copy")))}><Copy className="size-4"/>{t("Copiar convite","Copy invite")}</button>
          <div className="my-5 grid gap-2 sm:grid-cols-2">{online.players.map(p=><div key={p.id} className="flex items-center justify-between rounded-xl border border-white/10 p-3"><span>{p.name}{p.id===online.host?" ♛":""}</span>{!p.bot&&p.online_stats&&<PlayerStatsButton name={p.name} stats={p.online_stats} wallet={p.wallet}/>}{p.bot&&online.host===me&&<button onClick={()=>void call("bot",{code:online.code,remove:p.id})} aria-label={t("Remover bot","Remove bot")}><X className="size-4"/></button>}</div>)}</div>
          {online.host===me&&<div className="flex flex-wrap gap-2"><button disabled={busy||online.count>=online.max} className={secondary} onClick={()=>void call("bot",{code:online.code,hard:false})}>{t("Bot fácil","Easy bot")}</button><button disabled={busy||online.count>=online.max} className={secondary} onClick={()=>void call("bot",{code:online.code,hard:true})}>{t("Bot difícil","Hard bot")}</button><button className={primary} disabled={busy||online.count<2} onClick={()=>void call("start",{code:online.code})}>{t("Começar partida","Start game")}</button></div>}
          <button className={secondary+" mt-4"} onClick={()=>void call("leave",{code:online.code})}>{t("Sair da sala","Leave room")}</button>
        </>:<p>{t("Conectando à sala…","Connecting to room…")}</p>}
      </section>:<>
        <Link to="/" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-glass-border bg-white/5 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan"><ArrowLeft className="size-4" aria-hidden />{t("Escolher outro jogo","Choose another game")}</Link>
        <LobbyHero nickname={guest.nickname} art={<>{[{face:"W2",id:-1},{face:"r#",id:-2},{face:"b7",id:-3}].map((card,i)=><div key={card.id} className="absolute top-6 animate-float" style={{left:i*80,rotate:`${-16+i*17}deg`,animationDelay:`${i*.8}s`}}><DosCard card={card}/></div>)}</>}
          onCreate={()=>setCreating(true)} onJoin={()=>{roomsRef.current?.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>codeRef.current?.focus({preventScroll:true}),350);}}
          offlineSaved={!!saved&&!saved.sandbox} sandboxSaved={!!saved?.sandbox}
          onOffline={()=>{if(saved&&!saved.sandbox)setLocalOpen(true);else setOffline(true);}}
          onSandbox={()=>{if(saved?.sandbox)setLocalOpen(true);else openLocal(true);}}
          onDeleteOffline={()=>save(null)} onDeleteSandbox={()=>save(null)}
          activeRoom={lists.mine[0]?.code??null} onResume={()=>{const room=lists.mine[0];if(room)void navigate({search:{room:room.code}});}} onlineDisabled={!!guest.localOnly}/>
        <div ref={roomsRef} className="mt-8 grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_22rem]">
          <LobbyRoomList rooms={lists.rooms.map(r=>({code:r.code,name:r.name,status:r.status,max_players:r.max,player_count:r.count,host_name:r.players.find(p=>p.id===r.host)?.name??"—"}))}
            recoverable={lists.mine.map(r=>({code:r.code,name:r.name,solo:false,recovery_until:null,player_count:r.count}))}
            offline={!!guest.localOnly||error==="NETWORK"} onlineDisabled={busy||!!guest.localOnly} onCreate={()=>setCreating(true)}
            refresh={async()=>{if(guest.localOnly)return;try{setLists(await rpc<{rooms:Room[];mine:Room[]}>(token,"list"));setError("");}catch{setError("NETWORK");}}}
            onJoin={code=>void call("join",{code})} art={<>{["W2","r#","b7"].map((face,i)=><div key={face} className="absolute" style={{left:16+i*16,top:i===1?0:4,rotate:`${-14+i*14}deg`}}><DosCard card={{face,id:-10-i}} decorative/></div>)}</>}/>
          <div className="lg:sticky lg:top-24 lg:self-start"><JoinByCode ref={codeRef} dos disabled={busy||!!guest.localOnly} onJoin={code=>void call("join",{code})}/></div>
        </div>
        <CreateRoomDialog open={creating} onOpenChange={setCreating} dosCreate={async({name,max,isPublic}:DosCreateSettings)=>{if(!await call("create",{name,max,public:isPublic}))throw Error("Não foi possível criar a sala.");}}/>
        <CreateRoomDialog open={offline} onOpenChange={setOffline} offline dosCreate={async({easyBots,hardBots})=>{if(!openLocal(false,easyBots,hardBots))throw Error("Partida anterior preservada.");}}/>
      </>}
    </main>
  </div>;
}
function DosManual({en}:{en:boolean}){
  const t=(pt:string,eng:string)=>en?eng:pt;
  return <Dialog>
    <DialogTrigger asChild><Button variant="glass" size="sm" className="h-10 rounded-xl"><BookOpen className="size-5"/>{en?"How to play":"Como jogar"}</Button></DialogTrigger>
    <DialogContent className="dos-theme glass-strong flex max-h-[88dvh] flex-col overflow-hidden rounded-3xl border-glass-border sm:max-w-xl">
      <DialogHeader className="shrink-0"><DialogTitle className="font-display text-2xl">{t("Manual de regras","DOS Pro rulebook")}</DialogTitle><DialogDescription>{t("Regras do DOS original.","Original DOS rules.")}</DialogDescription></DialogHeader>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain pr-2 text-sm text-muted-foreground">
        <p>{t("2 a 4 jogadores, 7 cartas por pessoa. A primeira pessoa a alcançar 200 pontos vence.","2–4 players, 7 cards each. First to reach 200 points wins.")}</p>
        <p>{t("Combine uma carta com o mesmo número do centro ou duas cuja soma seja o número central. Cada carta central pode receber uma combinação por turno.","Match a center card with one equal number or two cards adding to it. Each center card can be matched once per turn.")}</p>
        <p>{t("Se todas as cores coincidirem, ganhe uma colocação extra no centro. Se forem duas cartas, cada rival também compra uma.","Matching all colors earns an extra center placement; a two-card color match also makes every rival draw one.")}</p>
        <p>{t("Sem jogar, compre uma carta; se não combinar, coloque uma carta da mão no centro. O centro volta a ter pelo menos duas cartas ao final do turno.","If not matching, draw one; if you cannot match, put one hand card in the center. Refill the center to at least two at turn end.")}</p>
        <div className="flex items-center gap-3"><DosCard card={{face:"W2",id:-1}} small/><p>{t("Coringa DOS: 2 de qualquer cor; vale 20 pontos.","Wild DOS: 2 of any color; worth 20 points.")}</p><DosCard card={{face:"r#",id:-2}} small/><p>{t("Coringa #: 1 a 10 da sua cor; vale 40.","Wild #: 1–10 in its own color; worth 40.")}</p></div>
        <p>{t("Declare DOS quando tiver exatamente duas cartas. Um rival pode denunciar antes de você e fazê-lo comprar duas. O vencedor da rodada soma o valor das cartas restantes dos rivais.","Call DOS at exactly two cards. A rival can catch you first for a two-card penalty. The round winner scores the value of all opponents' remaining cards.")}</p>
        <a className="text-orange-300 underline" href="https://service.mattel.com/instruction_sheets/FRM36-Eng.pdf" target="_blank" rel="noreferrer">{t("Manual original da Mattel","Original Mattel rulebook")}</a>
      </div>
    </DialogContent>
  </Dialog>;
}
function DosTable({game,players,me,act:apply,en,disabled,canNext,showStats}:{game:View;players:Player[];me:string;act:(a:Action)=>void;en:boolean;disabled:boolean;canNext:boolean;showStats:boolean}){
  const t=(pt:string,eng:string)=>en?eng:pt;
  const [selected,setSelected]=useState<number[]>([]),[target,setTarget]=useState<number|null>(null),[choice,setChoice]=useState(0);
  useEffect(()=>{setSelected([]);setTarget(null);setChoice(0);},[game.seq,me]);
  const mine=game.turn===me,ready=mine&&!disabled;
  const slot=game.center.find(s=>s.card.id===target&&!s.played.length);
  const cards=selected.map(id=>game.hand.find(c=>c.id===id)).filter((c):c is Card=>!!c);
  const possible=slot?assignments(slot.card,cards):[];
  const assignment=possible[choice];
  const finished=game.phase==="finished"||game.phase==="round-end";
  const hand=[...game.hand].sort((a,b)=>{const n=(c:Card)=>c.face==="W2"?2:c.face.endsWith("#")?11:Number(c.face.slice(1));return n(a)-n(b)||a.face.localeCompare(b.face);});
  const select=(id:number)=>{setChoice(0);setSelected(prev=>prev.includes(id)?prev.filter(n=>n!==id):prev.length===2?[id]:[...prev,id]);};
  const colorNames:Record<string,string>={r:t("vermelho","red"),y:t("amarelo","yellow"),g:t("verde","green"),b:t("azul","blue")};
  const describe=(a:Assignment)=>a.played.map(p=>p.n+" "+(colorNames[p.color]??p.color)).join(" + ")+" = "+a.target.n+" · "+(colorNames[a.target.color]??a.target.color)+(a.colorBonus?" ★":"");
  return <section className="mx-auto max-w-4xl space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/20 p-3"><span className="font-bold">{t("Rodada","Round")} {game.round}</span><span className="text-sm text-orange-200">{t("Meta: 200 pontos","Goal: 200 points")}</span><span className="text-sm">{finished?t("Rodada encerrada","Round finished"):mine?t("Sua vez","Your turn"):nameOf(players,game.turn)}</span></div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{players.map(p=><div key={p.id} className={"rounded-2xl border p-3 "+(game.turn===p.id&&!finished?"border-orange-400 bg-orange-500/20 shadow-[0_0_25px_#f973163b]":"border-white/10 bg-white/5")}>
      <div className="flex items-center gap-2"><PlayerAvatar id={p.id} name={p.name} size="sm" portrait={{...(p.avatar_index===undefined?{}:{avatar_index:p.avatar_index}),avatar_url:p.avatar_url??null}}/><span className="truncate text-sm font-bold">{p.name}</span></div>
      {showStats&&!p.bot&&p.online_stats&&<PlayerStatsButton name={p.name} stats={p.online_stats} wallet={p.wallet}/>}
      <p className="mt-2 text-sm">{game.counts[p.id]} {t("cartas","cards")} · {game.scores[p.id]} pts</p>
      {game.dos[p.id]==="called"&&<p className="font-black text-orange-300">DOS!</p>}
      {p.id!==me&&game.dos[p.id]==="open"&&!finished&&<button disabled={disabled} className="mt-2 rounded bg-orange-600 px-2 py-1 text-xs font-bold" onClick={()=>apply({type:"catch",target:p.id})}>{t("Denunciar DOS","Catch DOS")}</button>}
    </div>)}</div>
    <div className="rounded-[2rem] border border-orange-500/20 bg-[radial-gradient(ellipse_at_center,#76251a,#301211_70%)] p-4 shadow-inner sm:p-6">
      <p className="mb-3 text-center text-xs font-bold uppercase tracking-widest text-orange-200">{t("Fileira central","Center row")}</p>
      <div className="flex min-h-32 flex-wrap items-center justify-center gap-3">{game.center.map(s=><div key={s.card.id} className="flex flex-col items-center gap-1">
        <DosCard card={s.card} onClick={()=>{setTarget(s.card.id);setChoice(0);}} disabled={!ready||game.phase!=="play"||s.played.length>0} selected={target===s.card.id}/>
        {s.played.length>0&&<div className="flex gap-1">{s.played.map(c=><DosCard key={c.id} card={c} small/>)}</div>}
        {s.choice&&<span className="text-xs text-orange-200">{describe(s.choice)}</span>}
      </div>)}</div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {ready&&game.phase==="play"&&<><button className={secondary} disabled={game.drawn||game.center.some(s=>s.played.length)} onClick={()=>apply({type:"draw"})}>{t("Comprar","Draw")}</button><button className={primary} disabled={!assignment||!slot} onClick={()=>{if(assignment&&slot)apply({type:"match",target:slot.card.id,cards:selected,choice:assignment});}}>{t("Combinar","Match")}</button><button className={secondary} disabled={!game.drawn&&!game.center.some(s=>s.played.length)} onClick={()=>apply({type:"finish"})}>{t("Finalizar vez","End turn")}</button></>}
        {ready&&(game.phase==="place"||game.phase==="bonus")&&<><button className={primary} disabled={selected.length!==1} onClick={()=>{if(selected[0]!==undefined)apply({type:"place",card:selected[0]});}}>{t("Colocar no centro","Place in center")}</button>{game.phase==="bonus"&&<button className={secondary} onClick={()=>apply({type:"skip-bonus"})}>{t("Dispensar bônus","Skip bonus")}</button>}</>}
        {game.dos[me]==="open"&&!finished&&<button className={primary+" !bg-orange-500 text-lg"} disabled={disabled} onClick={()=>apply({type:"dos"})}>DOS!</button>}
      </div>
      {!finished&&ready&&<p className="mt-3 text-center text-sm text-white/75">{game.phase==="bonus"?t("Bônus de cor: coloque uma carta extra por combinação premiada.","Color bonus: place one extra card per earned match."):game.phase==="place"?t("Escolha uma carta para adicionar à fileira central.","Select a card to add to the center row."):t("Selecione 1 ou 2 cartas da sua mão e uma carta central.","Select 1 or 2 hand cards and a center card.")}</p>}
      {ready&&possible.length>1&&<label className="mx-auto mt-3 block max-w-sm text-xs">{t("Escolha os valores e cores dos coringas","Choose wild numbers and colors")}<select className={input+" mt-1"} value={choice} onChange={e=>setChoice(Number(e.target.value))}>{possible.map((a,i)=><option key={i} value={i}>{describe(a)}</option>)}</select></label>}
      {finished&&<div className="mt-5 rounded-2xl bg-black/30 p-5 text-center"><h2 className="text-2xl font-black">{nameOf(players,game.winner??game.roundWinner)} {game.winner?t("venceu a partida!","won the game!"):t("venceu a rodada!","won the round!")}</h2>{game.phase==="round-end"&&canNext&&<button className={primary+" mx-auto mt-4"} disabled={disabled} onClick={()=>apply({type:"next"})}>{t("Próxima rodada","Next round")}</button>}</div>}
    </div>
    <div className="rounded-2xl border border-white/10 bg-black/25 p-3"><p className="mb-3 text-xs font-bold uppercase tracking-widest text-white/60">{t("Sua mão","Your hand")} · {hand.length}</p><div className="flex min-h-32 items-center gap-2 overflow-x-auto px-2 pt-3 pb-4">{hand.map(c=><DosCard key={c.id} card={c} selected={selected.includes(c.id)} disabled={!ready||finished} onClick={()=>select(c.id)}/>)}</div></div>
  </section>;
}
