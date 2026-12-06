import { createFileRoute, Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, BookOpen, Copy, DoorOpen, FlaskConical, Plus, WifiOff, X } from "lucide-react";
import { guestPortrait, useReadyGuest } from "@/lib/uno/guest";
import { useLanguage } from "@/lib/uno/i18n";
import { PlayerAvatar } from "@/components/uno/PlayerAvatar";
import { ProfileDialog } from "@/components/uno/ProfileDialog";
import { PlayerStatsButton } from "@/components/uno/PlayerStats";
import type { OnlineStats } from "@/lib/uno/api";
import { Dialog } from "@/components/ui/dialog";
import { DosLogo } from "@/components/dos/DosLogo";
import { act, assignments, botAction, publicView, start, type Action, type Assignment, type Card, type State, type View } from "../../server/dos.js";

type Player={online_stats?:OnlineStats;id:string;name:string;bot?:boolean;hard?:boolean;avatar_index?:number;avatar_url?:string|null};
type Room={code:string;name:string;host:string;public:boolean;max:number;count:number;status:"waiting"|"playing";players:Player[]};
type Online=Room&{me:string;game:View|null};
type Local={game:State;players:Player[];sandbox:boolean;me:string};
const colors:Record<string,string>={r:"#df323b",y:"#e0ad18",g:"#17884e",b:"#2b69d2"};
const primary="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-orange-500 px-4 py-3 font-bold text-white shadow-lg transition hover:brightness-110 disabled:opacity-40";
const secondary="flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 font-semibold text-white transition hover:bg-white/10 disabled:opacity-40";
const panel="rounded-3xl border border-white/10 bg-white/[0.045] p-4 sm:p-6";
const input="w-full rounded-xl border border-white/15 bg-black/25 px-3 py-3 text-white outline-none focus:border-orange-400";
const nameOf=(players:Player[],id:string|null)=>players.find(p=>p.id===id)?.name??"—";
export const Route=createFileRoute("/dos")({validateSearch:(search:Record<string,unknown>):{room?:string}=>typeof search["room"]==="string"&&/^D[A-F0-9]{6}$/i.test(search["room"])?{room:search["room"].toUpperCase()}:{},component:DosPage,head:()=>({meta:[{title:"DOS Pro — Dobre as possibilidades"},{name:"description",content:"Jogue essa variante do UNO. Combine cartas, explore novas estratégias e surpreenda seus adversários."},{property:"og:title",content:"DOS Pro — Dobre as possibilidades"},{property:"og:description",content:"Jogue essa variante do UNO. Combine cartas, explore novas estratégias e surpreenda seus adversários."}]})});

function DosCard({card,onClick,selected=false,disabled=false,small=false}:{card:Card;onClick?:()=>void;selected?:boolean;disabled?:boolean;small?:boolean}){
  const wild=card.face==="W2",n=wild?"2":card.face.slice(1),color=colors[card.face[0]!]??"#222";
  const graphic=<svg viewBox="0 0 70 100" className="block h-full w-full" aria-hidden>
    <rect x="2" y="2" width="66" height="96" rx="8" fill={color} stroke="white" strokeWidth="3"/>
    {wild?<g transform="rotate(-30 35 50)"><path d="M35 12 A23 38 0 0 0 12 50H35Z" fill="#df323b"/><path d="M35 12 A23 38 0 0 1 58 50H35Z" fill="#e0ad18"/><path d="M12 50 A23 38 0 0 0 35 88V50Z" fill="#17884e"/><path d="M58 50 A23 38 0 0 1 35 88V50Z" fill="#2b69d2"/></g>:<ellipse cx="35" cy="50" rx="23" ry="38" transform="rotate(29 35 50)" fill="white"/>}
    <text x="35" y="66" fontSize={n==="10"?31:43} fontWeight="900" textAnchor="middle" fill={wild?"white":color} stroke={wild?"#222":"none"} strokeWidth="1.3">{n}</text>
    <text x="9" y="19" fill="white" fontSize="12" fontWeight="bold">{n}</text>
    <text x="61" y="81" fill="white" fontSize="12" fontWeight="bold" textAnchor="end" transform="rotate(180 58 83)">{n}</text>
  </svg>;
  const classes=(small?"h-14 w-10":"h-24 w-[68px] sm:h-32 sm:w-[90px]")+" shrink-0 rounded-lg transition "+(selected?"-translate-y-2 ring-4 ring-orange-300":"")+(disabled?" opacity-60":"");
  return onClick?<button className={classes} disabled={disabled} onClick={onClick} aria-label={card.face} aria-pressed={selected}>{graphic}</button>:<span className={classes}>{graphic}</span>;
}
async function rpc<T>(token:string,fn:string,args:Record<string,unknown>={}):Promise<T>{
  const response=await fetch("/api/rpc/dos_"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_token:token,...args}),cache:"no-store",signal:AbortSignal.timeout(10000)});
  const data=await response.json();if(!response.ok||data.error)throw Error(data.error?.message??"NETWORK");return data.data as T;
}
function DosPage(){
  const {guest}=useReadyGuest();const {language,toggleLanguage}=useLanguage();
  const en=language==="en";const t=(pt:string,eng:string)=>en?eng:pt;
  const search=Route.useSearch(),navigate=Route.useNavigate();
  const key="dospro.local.v1:"+guest.guest_id;
  const [saved,setSaved]=useState<Local|null>(()=>{try{return JSON.parse(localStorage.getItem(key)??"null") as Local|null;}catch{return null;}});
  const [localOpen,setLocalOpen]=useState(false);
  const [online,setOnline]=useState<Online|null>(null);
  const [lists,setLists]=useState<{rooms:Room[];mine:Room[]}>({rooms:[],mine:[]});
  const [profile,setProfile]=useState(false),[manual,setManual]=useState(false),[creating,setCreating]=useState(false),[offline,setOffline]=useState(false);
  const [name,setName]=useState(guest.nickname+" · DOS"),[max,setMax]=useState(4),[isPublic,setPublic]=useState(true),[hard,setHard]=useState(true),[code,setCode]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState("");
  const request=useRef(0);const busyRef=useRef(false);
  const save=useCallback((next:Local|null)=>{setSaved(next);try{if(next)localStorage.setItem(key,JSON.stringify(next));else localStorage.removeItem(key);}catch{/* storage unavailable */}},[key]);
  const token=guest.token;
  const roomCode=search.room;
  const call=useCallback(async(fn:string,args:Record<string,unknown>={})=>{
    if(busyRef.current)return;
    busyRef.current=true;setBusy(true);setError("");const version=++request.current;
    try{
      const next=await rpc<Online|null>(token,fn,args);
      if(version!==request.current)return;
      if(next){setOnline(next);setLocalOpen(false);if(roomCode!==next.code)void navigate({search:{room:next.code}});}
      else if(fn==="leave"){setOnline(null);void navigate({search:{}});}
    }catch(e){setError(e instanceof Error?e.message:"NETWORK");}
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
  const openLocal=(sandbox:boolean)=>{
    if(saved&&!window.confirm(t("Substituir a partida DOS salva?","Replace the saved DOS match?")))return;
    const players:Player[]=[{id:guest.guest_id,name:guest.nickname,avatar_index:guestPortrait(guest).avatar_index,avatar_url:guestPortrait(guest).avatar_url},...Array.from({length:sandbox?1:max-1},(_,i)=>({id:"local-"+i,name:sandbox?t("Jogador 2","Player 2"):"Bot "+(i+1),bot:!sandbox,hard}))];
    save({game:start(players.map(p=>p.id)),players,sandbox,me:guest.guest_id});setLocalOpen(true);setOffline(false);setOnline(null);void navigate({search:{}});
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
  return <div className="min-h-dvh bg-[#150b0b] text-white" style={{backgroundImage:"radial-gradient(ellipse at 50% 0%,#491a12 0%,#1f0d0d 42%,#10090a 95%)"}}>
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#170b0be8] backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-3 sm:px-6">
        <button onClick={back} className="mr-auto" aria-label={t("Lobby DOS","DOS lobby")}><DosLogo className="h-12 w-28"/></button>
        <button onClick={toggleLanguage} className={secondary+" !p-2"}>{en?"PT":"EN"}</button>
        <button onClick={()=>setManual(true)} className={secondary+" !p-2"} aria-label={t("Manual DOS","DOS rulebook")}><BookOpen className="size-5"/></button>
        <button onClick={()=>setProfile(true)} className={secondary+" !p-1.5"} aria-label={t("Meu perfil","My profile")}><PlayerAvatar id={guest.guest_id} name={guest.nickname} size="sm" portrait={guestPortrait(guest)}/><span className="hidden max-w-24 truncate sm:block">{guest.nickname}</span></button>
      </div>
    </header>
    <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6">
      {error&&<p role="alert" className="mb-3 rounded-xl border border-orange-500/40 bg-orange-950/60 p-3 text-sm">{t("Não foi possível concluir: ","Could not complete: ")}{error}</p>}
      {game?<><button className={secondary+" mb-3"} onClick={back}><ArrowLeft className="size-4"/>{t("Voltar ao lobby","Back to lobby")}</button>
        {localOpen&&saved?.sandbox&&<div className="mb-3 flex flex-wrap gap-2">{players.map(p=><button key={p.id} className={p.id===me?primary:secondary} onClick={()=>save({...saved,me:p.id})}>{p.name}</button>)}</div>}
        <DosTable key={localOpen?"local":online?.code} game={game} players={players} me={me} act={action} en={en} disabled={busy} canNext={localOpen||online?.host===me} showStats={!localOpen}/>
      </>:roomCode?<section className={panel}>
        <button onClick={back} className={secondary+" mb-3"}><ArrowLeft className="size-4"/>{t("Voltar","Back")}</button>
        {online?<><h1 className="text-3xl font-black">{online.name}</h1>
          <p className="mt-2 text-orange-300">{online.code} · {online.count}/{online.max}</p>
          <button className={secondary+" mt-3"} onClick={()=>void navigator.clipboard.writeText(location.origin+"/dos?room="+online.code).then(()=>setError("")).catch(()=>setError(t("Não foi possível copiar","Unable to copy")))}><Copy className="size-4"/>{t("Copiar convite","Copy invite")}</button>
          <div className="my-5 grid gap-2 sm:grid-cols-2">{online.players.map(p=><div key={p.id} className="flex items-center justify-between rounded-xl border border-white/10 p-3"><span>{p.name}{p.id===online.host?" ♛":""}</span>{!p.bot&&p.online_stats&&<PlayerStatsButton name={p.name} stats={p.online_stats}/>}{p.bot&&online.host===me&&<button onClick={()=>void call("bot",{code:online.code,remove:p.id})} aria-label={t("Remover bot","Remove bot")}><X className="size-4"/></button>}</div>)}</div>
          {online.host===me&&<div className="flex flex-wrap gap-2"><button disabled={busy||online.count>=online.max} className={secondary} onClick={()=>void call("bot",{code:online.code,hard:false})}>{t("Bot fácil","Easy bot")}</button><button disabled={busy||online.count>=online.max} className={secondary} onClick={()=>void call("bot",{code:online.code,hard:true})}>{t("Bot difícil","Hard bot")}</button><button className={primary} disabled={busy||online.count<2} onClick={()=>void call("start",{code:online.code})}>{t("Começar partida","Start game")}</button></div>}
          <button className={secondary+" mt-4"} onClick={()=>void call("leave",{code:online.code})}>{t("Sair da sala","Leave room")}</button>
        </>:<p>{t("Conectando à sala…","Connecting to room…")}</p>}
      </section>:<>
        <Link to="/" className={secondary+" mb-4 inline-flex min-h-11 w-fit text-sm focus-visible:ring-2 focus-visible:ring-orange-300"}><ArrowLeft className="size-4" aria-hidden />{t("Escolher outro jogo","Choose another game")}</Link>
        <section className="relative overflow-hidden rounded-[2rem] border border-orange-400/20 bg-gradient-to-br from-[#321211] to-[#681d10] p-6 sm:p-10">
          <DosLogo className="pointer-events-none absolute right-5 top-1/2 hidden h-48 w-72 -translate-y-1/2 md:block"/>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-orange-300">{t("DOS original · 2018","Original DOS · 2018")}</p>
          <h1 className="mt-3 max-w-xl text-3xl font-black sm:text-5xl">{t("Bora jogar, ","Let's play, ")}<span className="text-orange-300">{guest.nickname}</span>?</h1>
          <p className="mt-3 max-w-md text-white/65">{t("Combine números, some cartas e chegue a 200 pontos.","Match numbers, add cards and reach 200 points.")}</p>
          <div className="mt-6 grid max-w-xl gap-3 sm:grid-cols-2">
            <button className={primary} disabled={guest.localOnly} onClick={()=>{setCreating(!creating);setOffline(false);}}><Plus/>{t("Criar sala","Create room")}</button>
            <button className={secondary} onClick={()=>{const field=document.getElementById("dos-join");field?.scrollIntoView({behavior:"smooth",block:"center"});field?.focus({preventScroll:true});}}><DoorOpen/>{t("Entrar em uma sala","Join room")}</button>
            <button className={secondary} onClick={()=>{if(saved)setLocalOpen(true);else{setOffline(!offline);setCreating(false);}}}><WifiOff/>{saved?t("Voltar à partida local","Resume local game"):t("Criar sala offline com bots","Play offline with bots")}</button>
            <button className={secondary} onClick={()=>openLocal(true)}><FlaskConical/>{t("Criar Sandbox local","Local sandbox")}</button>
          </div>
          {saved&&<button className="mt-3 text-sm text-orange-200 underline" onClick={()=>{if(window.confirm(t("Excluir partida local DOS?","Delete local DOS match?")))save(null);}}>{t("Excluir partida local salva","Delete saved local game")}</button>}
          {guest.localOnly&&<p className="mt-3 text-sm text-orange-200">{t("Você está offline; as salas online precisam de conexão.","You are offline; online rooms need a connection.")}</p>}
        </section>
        {(creating||offline)&&<section className={panel+" mt-4 grid gap-3"}>
          <h2 className="font-bold">{offline?t("Configurar partida offline","Set up offline match"):t("Criar sala DOS","Create DOS room")}</h2>
          {!offline&&<label>{t("Nome da sala","Room name")}<input className={input} value={name} maxLength={32} onChange={e=>setName(e.target.value)}/></label>}
          <label>{t("Participantes","Players")}<select className={input} value={max} onChange={e=>setMax(Number(e.target.value))}>{[2,3,4].map(n=><option key={n} value={n}>{n}</option>)}</select></label>
          {offline?<label className="flex gap-2"><input type="checkbox" checked={hard} onChange={e=>setHard(e.target.checked)}/>{t("Bots difíceis","Hard bots")}</label>:<label className="flex gap-2"><input type="checkbox" checked={isPublic} onChange={e=>setPublic(e.target.checked)}/>{t("Sala pública","Public room")}</label>}
          <button className={primary} disabled={busy} onClick={()=>{if(offline)openLocal(false);else void call("create",{name,max,public:isPublic});}}>{t("Criar","Create")}</button>
        </section>}
        <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_22rem]">
          <section className={panel}><h2 className="mb-3 text-xl font-bold">{t("Salas públicas","Public rooms")}</h2>
            {lists.rooms.length===0&&<p className="text-white/50">{t("Nenhuma sala aguardando jogadores.","No rooms waiting for players.")}</p>}
            {lists.rooms.map(r=><div key={r.code} className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-white/10 p-3"><div><p className="font-bold">{r.name}</p><p className="text-xs text-white/60">{r.count}/{r.max} · {t("Aguardando","Waiting")}</p></div><button className={secondary} disabled={busy||r.count>=r.max} onClick={()=>void call("join",{code:r.code})}>{t("Entrar","Join")}</button></div>)}
          </section>
          <section className={panel}><h2 className="mb-3 text-xl font-bold">{t("Entrar por código","Join by code")}</h2>
            <input id="dos-join" className={input+" uppercase"} value={code} placeholder="DABC123" maxLength={7} onChange={e=>setCode(e.target.value)}/>
            <button className={primary+" mt-3 w-full"} disabled={busy||guest.localOnly||!/^D[A-F0-9]{6}$/i.test(code)} onClick={()=>void call("join",{code})}>{t("Entrar","Join")}</button>
            {lists.mine.length>0&&<><h3 className="mt-5 font-bold">{t("Minhas salas","My rooms")}</h3>{lists.mine.map(r=><button className={secondary+" mt-2 w-full"} key={r.code} onClick={()=>void navigate({search:{room:r.code}})}>{r.name} · {r.code}</button>)}</>}
          </section>
        </div>
      </>}
    </main>
    <Dialog open={profile} onOpenChange={setProfile}>{profile&&<ProfileDialog onClose={()=>setProfile(false)}/>}</Dialog>
    {manual&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" onClick={()=>setManual(false)}><section role="dialog" aria-modal="true" aria-label="DOS" className="max-h-[85dvh] w-full max-w-lg overflow-y-auto rounded-3xl border border-orange-400/25 bg-[#251010] p-6" onClick={e=>e.stopPropagation()}>
      <div className="flex items-center justify-between"><h2 className="text-xl font-bold">{t("Como jogar DOS","How to play DOS")}</h2><button onClick={()=>setManual(false)} aria-label={t("Fechar","Close")}><X/></button></div>
      <div className="mt-4 space-y-3 text-sm text-white/80">
        <p>{t("2 a 4 jogadores, 7 cartas por pessoa. A primeira pessoa a alcançar 200 pontos vence.","2–4 players, 7 cards each. First to reach 200 points wins.")}</p>
        <p>{t("Combine uma carta com o mesmo número do centro ou duas cuja soma seja o número central. Cada carta central pode receber uma combinação por turno.","Match a center card with one equal number or two cards adding to it. Each center card can be matched once per turn.")}</p>
        <p>{t("Se todas as cores coincidirem, ganhe uma colocação extra no centro. Se forem duas cartas, cada rival também compra uma.","Matching all colors earns an extra center placement; a two-card color match also makes every rival draw one.")}</p>
        <p>{t("Sem jogar, compre uma carta; se não combinar, coloque uma carta da mão no centro. O centro volta a ter pelo menos duas cartas ao final do turno.","If not matching, draw one; if you cannot match, put one hand card in the center. Refill the center to at least two at turn end.")}</p>
        <div className="flex items-center gap-3"><DosCard card={{face:"W2",id:-1}} small/><p>{t("Coringa DOS: 2 de qualquer cor; vale 20 pontos.","Wild DOS: 2 of any color; worth 20 points.")}</p><DosCard card={{face:"r#",id:-2}} small/><p>{t("Coringa #: 1 a 10 da sua cor; vale 40.","Wild #: 1–10 in its own color; worth 40.")}</p></div>
        <p>{t("Declare DOS quando tiver exatamente duas cartas. Um rival pode denunciar antes de você e fazê-lo comprar duas. O vencedor da rodada soma o valor das cartas restantes dos rivais.","Call DOS at exactly two cards. A rival can catch you first for a two-card penalty. The round winner scores the value of all opponents' remaining cards.")}</p>
        <a className="text-orange-300 underline" href="https://service.mattel.com/instruction_sheets/FRM36-Eng.pdf" target="_blank" rel="noreferrer">{t("Manual original da Mattel","Original Mattel rulebook")}</a>
      </div>
    </section></div>}
  </div>;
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
      {showStats&&!p.bot&&p.online_stats&&<PlayerStatsButton name={p.name} stats={p.online_stats}/>}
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
