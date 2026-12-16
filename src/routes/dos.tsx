import {queueOfflineReward} from "@/lib/uno/offlineRewards";
import {sfx} from "@/lib/uno/sound";
// @ts-ignore shared bot names are plain JavaScript
import {pickBotName} from "../../server/botNames.js";
import {createFileRoute,Link} from "@tanstack/react-router";
import {useCallback,useEffect,useRef,useState,type CSSProperties} from "react";
import {ArrowLeft,SlidersHorizontal,WifiOff} from "lucide-react";
import {useReadyGuest,guestPortrait} from "@/lib/uno/guest";
import {useLanguage} from "@/lib/uno/i18n";
import {AppHeader} from "@/components/uno/AppHeader";
import {LobbyHero} from "@/components/uno/LobbyHero";
import {LobbyRoomList} from "@/components/uno/PublicRooms";
import {JoinByCode} from "@/components/uno/JoinByCode";
import {CreateRoomDialog,type DosCreateSettings} from "@/components/uno/CreateRoomDialog";
import {RoomAvatarProvider} from "@/components/uno/PlayerAvatar";
import {WaitingRoom} from "@/components/uno/WaitingRoom";
import {WinnerOverlay} from "@/components/uno/WinnerOverlay";
import {CopyInviteButton,LeaveButton} from "@/components/uno/RoomTopBar";
import type {RoomState} from "@/lib/uno/api";
import {DEFAULT_CARD_SETTINGS} from "@/lib/uno/cardSettings";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {DosCard} from "@/components/dos/DosCard";
import {DosTable,type DosParticipant} from "@/components/dos/DosTable";
import {DosManual} from "@/components/dos/DosManual";
import {DosRulesFields} from "@/components/dos/DosRulesFields";
import {start,beginDeal,act,tick,publicView,winnersFor,deck,DEFAULT_RULES,MAX_PLAYERS,REVEAL_MS,type State,type Action,type DosRules} from "../../server/dos.js";
type Room={code:string;name:string;host:string;public:boolean;max:number;count:number;status:"waiting"|"playing";players:DosParticipant[];rules:DosRules;winnersTarget?:number};
type Online=Room&{me:string;game:ReturnType<typeof publicView>|null};
type Local={players:DosParticipant[];game:State;me:string;rewardId?:string;winnersTarget?:number;rules?:DosRules};
type LocalMode="offline"|"sandbox";
type Saves={offline:Local|null;sandbox:Local|null};
type Lists={rooms:Room[];mine:Room[]};
const SANDBOX_FACES=[...new Set(deck())];
export const Route=createFileRoute("/dos")({validateSearch:(s:Record<string,unknown>):{room?:string}=>typeof s["room"]==="string"&&/^D[A-F0-9]{6}$/i.test(s["room"])?{room:s["room"].toUpperCase()}:{},component:DosPage,head:({match})=>{
  const invite=!!match.search.room;
  const title=invite?"Você foi convidado para jogar DOS Pro!":"Jogue DOS Pro";
  const description=invite?"Entre na sala e mostre sua estratégia nas cartas.":"Dois descartes, somas e ataques combinados. Uma variante do UNO Pro.";
  return {meta:[{title},{name:"description",content:description},{property:"og:title",content:title},{property:"og:description",content:description}]};
}});
async function rpc<T>(token:string,fn:string,args:Record<string,unknown>={}):Promise<T>{
  const response=await fetch("/api/rpc/dos_"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_token:token,...args}),cache:"no-store",signal:AbortSignal.timeout(10000)});
  const data=await response.json();if(!response.ok||data.error)throw Error(data.error?.code??data.error?.message??"NETWORK");return data.data as T;
}
// Saves from the retired first-edition DOS engine have no discard piles.
function readSaves(key:string):Saves{try{const s=JSON.parse(localStorage.getItem(key)??"null") as Saves|null;const ok=(l:Local|null|undefined)=>!!l?.game?.ids&&Array.isArray((l.game as unknown as {piles?:unknown}).piles);return s?{offline:ok(s.offline)?s.offline:null,sandbox:ok(s.sandbox)?s.sandbox:null}:{offline:null,sandbox:null};}catch{return {offline:null,sandbox:null};}}
function DosPage(){
  const {guest,isDev}=useReadyGuest(),{language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const token=guest.token,search=Route.useSearch(),navigate=Route.useNavigate(),roomCode=search.room;
  const key="dospro.local.v2:"+guest.guest_id;
  const [saves,setSaves]=useState<Saves>(()=>readSaves(key)),[mode,setMode]=useState<LocalMode|null>(null);
  const [lists,setLists]=useState<Lists>({rooms:[],mine:[]}),[online,setOnline]=useState<Online|null>(null);
  const [creating,setCreating]=useState(false),[offlineCreate,setOfflineCreate]=useState(false),[settings,setSettings]=useState<DosRules|null>(null);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false),[winnerDismissed,setWinnerDismissed]=useState(false);
  const request=useRef(0),busyRef=useRef(false),joinRef=useRef<HTMLInputElement>(null),roomsRef=useRef<HTMLDivElement>(null);
  const saved=mode?saves[mode]:null;
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(saves));}catch{/* local storage unavailable */}},[key,saves]);
  useEffect(()=>{
    const match=saves.offline;if(!match||match.game.phase!=="finished"||!match.game.winner||match.me!==guest.guest_id||!match.players.every(p=>p.id===match.me||p.bot))return;
    const rank=match.game.placement.indexOf(match.me)+1;
    if(rank>0)queueOfflineReward(guest.guest_id,"dos:"+(match.rewardId??String(match.game.dealEndsAt??match.game.deadline)),"dos",rank,match.game.ids.length);
  },[saves.offline,guest.guest_id]);
  const save=useCallback((kind:LocalMode,next:Local|null)=>setSaves(s=>({...s,[kind]:next})),[]);
  const refresh=useCallback(async()=>{if(guest.localOnly)return;try{setLists(await rpc<Lists>(token,"list"));setError("");}catch(e){setError(e instanceof Error?e.message:"NETWORK");}},[token,guest.localOnly]);
  const call=useCallback(async(fn:string,args:Record<string,unknown>={})=>{
    if(busyRef.current)return false;
    busyRef.current=true;setBusy(true);setError("");const version=++request.current;
    try{const next=await rpc<Online|null>(token,fn,args);if(version!==request.current)return false;
      if(next){setOnline(next);setMode(null);if(next.code!==roomCode)void navigate({search:{room:next.code}});}
      else if(fn==="leave"){setOnline(null);void navigate({search:{}});}
      else if(fn==="delete")await refresh();
      return true;
    }catch(e){const message=e instanceof Error?e.message:"NETWORK";if(message!=="STALE_STATE")setError(message);return false;}
    finally{busyRef.current=false;setBusy(false);}
  },[token,roomCode,navigate,refresh]);
  useEffect(()=>{
    if(guest.localOnly||mode)return;
    let stopped=false,running=false;
    const poll=async()=>{if(stopped||running||busyRef.current)return;running=true;const version=request.current;
      try{if(roomCode){
        let data:Online;try{data=await rpc<Online>(token,"state",{code:roomCode});}catch(e){if(e instanceof Error&&e.message==="NOT_MEMBER")data=await rpc<Online>(token,"join",{code:roomCode});else throw e;}
        if(!stopped&&!busyRef.current&&version===request.current){setOnline(data);setError("");}
      }else{const data=await rpc<Lists>(token,"list");if(!stopped&&!busyRef.current&&version===request.current){setLists(data);setError("");}}}
      catch(e){if(!stopped&&version===request.current)setError(e instanceof Error?e.message:"NETWORK");}
      finally{running=false;}
    };
    void poll();const interval=window.setInterval(()=>void poll(),900);return()=>{stopped=true;clearInterval(interval);};
  },[token,roomCode,guest.localOnly,mode]);
  // Local matches run the same engine clock in the browser (bots, timers, races).
  useEffect(()=>{
    if(!mode)return;
    const timer=window.setInterval(()=>setSaves(s=>{const l=s[mode];if(!l||l.game.phase==="finished")return s;let g=l.game;
      if(mode==="sandbox"){g={...g,deadline:Math.max(g.deadline,Date.now()+60_000)};}
      const next=tick(g,Date.now());return next===l.game?s:{...s,[mode]:{...l,game:next}};}),250);
    return()=>clearInterval(timer);
  },[mode]);
  function back(){++request.current;setMode(null);setOnline(null);setError("");void navigate({search:{}});}
  function newLocal(kind:LocalMode,rules:DosRules={...DEFAULT_RULES},easy=0,hard=3,winners=2){
    const names=[guest.nickname],me=guest.guest_id;
    const players:DosParticipant[]=[{id:me,name:guest.nickname,...guestPortrait(guest)},...Array.from({length:kind==="sandbox"?1:easy+hard},(_,i)=>({id:"dos-local-"+i,name:kind==="sandbox"?t("Jogador 2","Player 2"):(()=>{const name=pickBotName(names);names.push(name);return name;})(),bot:kind!=="sandbox",hard:i>=easy}))];
    const winnersTarget=winnersFor(winners,players.length);const game=start(players,rules,Date.now(),Math.random,winnersTarget);
    save(kind,{players,winnersTarget,rules,rewardId:crypto.randomUUID(),game:kind==="sandbox"?game:beginDeal(game),me});setMode(kind);setOnline(null);setError("");void navigate({search:{}});
  }
  function localAction(a:Action){if(!saved||!mode)return;try{save(mode,{...saved,game:act(saved.game,saved.me,a)});setError("");}catch(e){setError(e instanceof Error?e.message:"INVALID_ACTION");}}
  const live=roomCode&&online?.code===roomCode?online:null;
  const game=saved?publicView(saved.game,saved.me):live?.game??null;
  const players:DosParticipant[]=saved?saved.players:live?.players??[];
  const finished=game?.phase==="finished";
  // UNO Pro nuance: the last card stays on the table for five seconds before the result.
  const [,refreshReveal]=useState(0);
  const revealUntil=finished&&game?.finishedAt?game.finishedAt+REVEAL_MS:0;
  const revealing=finished&&Date.now()<revealUntil;
  useEffect(()=>{if(!revealing)return;const id=window.setTimeout(()=>refreshReveal(n=>n+1),Math.max(0,revealUntil-Date.now())+60);return()=>clearTimeout(id);},[revealing,revealUntil]);
  const showResult=finished&&!revealing;
  useEffect(()=>{if(showResult)sfx("win");},[showResult]);
  const playing=!!game&&(!finished||revealing);
  useEffect(()=>{if(!finished)setWinnerDismissed(false);},[finished]);
  const me=saved?.me??guest.guest_id;
  const spectating=!!live&&!!players.find(p=>p.id===me)?.spectator;
  const doAction=(a:Action)=>{if(saved)localAction(a);else if(live?.game)void call("action",{code:live.code,seq:live.game.seq,action:a});};
  const rules=live?.rules??saved?.rules??saved?.game.rules??{...DEFAULT_RULES};
  const rematch=()=>{if(saved&&mode){const next=start(saved.players,rules,Date.now(),Math.random,saved.winnersTarget??2);save(mode,{...saved,rewardId:crypto.randomUUID(),game:mode==="sandbox"?next:beginDeal(next)});}else if(live)void call(live.game?"rematch":"start",{code:live.code});};
  const leave=()=>{if(live)void call("leave",{code:live.code});else back();};
  const members:RoomState["members"]=players.map(p=>({id:p.id,nickname:p.name,online:true,is_host:p.id===(live?.host??guest.guest_id),card_count:game?.counts[p.id]??0,uno_called:false,bot:!!p.bot,spectator:!!p.spectator,...(p.avatar_index!==undefined?{avatar_index:p.avatar_index}:{}),...(p.avatar_url!==undefined?{avatar_url:p.avatar_url}:{}),...(p.online_stats?{online_stats:p.online_stats}:{}),...(p.wallet?{wallet:p.wallet}:{}),...(p.bot?{difficulty:p.hard===false?"easy":"hard"}:{})}));
  const seenPlayers=useRef(players.length);
  useEffect(()=>{if(!playing&&players.length>seenPlayers.current)sfx("join");seenPlayers.current=players.length;},[players.length,playing]);
  const maxPlayers=live?.max??(mode==="sandbox"?2:MAX_PLAYERS);
  const placements=game?.placement.map((id,i)=>({id,name:members.find(p=>p.id===id)?.nickname??"Jogador",rank:i+1}))??[];
  const waiting:RoomState|null=live||saved?{me,server_now:new Date().toISOString(),room:{id:live?.code??"dos-local",code:live?.code??"OFFLINE",name:live?.name??"DOS Pro",is_public:live?.public??false,max_players:maxPlayers,host_id:live?.host??me,status:"waiting",rules:{repeat:rules.repeat,sequence:rules.sequence,nine:rules.nine,cut:false,stack:rules.stack},cards_enabled:DEFAULT_CARD_SETTINGS,initial_cards:rules.initialCards,winners_target:live?.winnersTarget??saved?.winnersTarget??2,local_only:!!saved},members,game:finished&&game?{status:"finished",top_card:game.piles[0]?.top??"W",current_color:game.piles[0]?.color??"r",direction:1,current_player:null,turn_order:game.ids,draw_count:game.deckCount,discard_count:1,has_drawn:false,drawn_card:null,winner_id:game.winner,last_action:null,round:1,seq:game.seq,turn_started_at:new Date().toISOString(),my_hand:game.hand,pending_uncounterable:false,effects:[],last_draw:null,turn_cards:[],pending_draw:0,can_catch_uno:false,nine:null,placements}:null}:null;
  const art=<>{["r7","g#","W3","bK","y10"].map((card,i)=><div key={card} className="pro-fan-card" style={{"--i":i-2} as CSSProperties}><DosCard card={card} size="lg" className="animate-float"/></div>)}</>;
  const shortError:Record<string,string>={ROOM_NOT_FOUND:t("Sala não encontrada.","Room not found."),ROOM_FULL:t("Sala cheia.","Room full."),GAME_STARTED:t("A partida já começou.","Match already started."),NOT_YOUR_TURN:t("Não é sua vez.","Not your turn."),NETWORK:t("Sem conexão com o servidor.","Server connection unavailable."),DEALING:t("Aguarde a distribuição das cartas.","Wait for the deal to finish.")};
  const sandboxControls=saved&&mode==="sandbox"?<>
    <select aria-label={t("Pegar qualquer carta","Take any card")} className="h-9 max-w-[9rem] rounded-xl border border-white/15 bg-black/40 px-2 text-xs" value="" onChange={e=>{const card=e.target.value;if(!card)return;const hand=saved.game.hands[saved.me]??[];if(hand.length>=40)return;save("sandbox",{...saved,game:{...saved.game,hands:{...saved.game.hands,[saved.me]:[...hand,card]},seq:saved.game.seq+1}});}}>
      <option value="">{t("Pegar qualquer carta","Take any card")}</option>{SANDBOX_FACES.map(c=><option key={c} value={c}>{c}</option>)}
    </select>
  </>:undefined;
  return <RoomAvatarProvider members={members}><div className={playing?"dos-theme flex h-dvh min-h-0 flex-col overflow-hidden bg-[#150b0b] text-white":"dos-theme min-h-dvh bg-[#150b0b] text-white"} style={playing?undefined:{backgroundImage:"radial-gradient(ellipse at 50% 0%,#491a12 0%,#1f0d0d 42%,#10090a 95%)"}}>
    <AppHeader game="dos" manual={<DosManual en={en}/>} onHome={back}>{(game||roomCode)&&<>
      <div className="mr-1 hidden min-w-0 flex-col items-end text-right md:flex"><span className="max-w-[14rem] truncate text-sm font-semibold">{live?.name??"DOS Pro"}</span><span className="font-display text-xs tracking-widest text-cyan">{live?.code??""}</span></div>
      {saved&&<span className="inline-flex items-center gap-1 rounded-full border border-cyan/40 bg-cyan/10 px-2 py-1 text-xs font-bold text-cyan"><WifiOff className="size-3.5"/> {mode==="sandbox"?"Sandbox":"Offline"}</span>}
      {playing&&live&&<CopyInviteButton code={live.code} invitePath={"/dos?room="+live.code} compact/>}
      <LeaveButton inGame={playing} onConfirm={leave}/>
    </>}</AppHeader>
    <main className={playing?"flex w-full min-h-0 flex-1 flex-col overflow-hidden":roomCode||saved?"flex-1":"mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10"}>
      {error&&<p role="alert" className="mx-3 mb-2 rounded-xl border border-orange-500/40 bg-orange-950/70 p-3 text-sm">{shortError[error]??error}</p>}
      {playing&&game?<DosTable game={game} players={players} me={me} act={doAction} busy={busy} sandbox={mode==="sandbox"} sandboxControls={sandboxControls} sandboxSwitch={saved&&mode==="sandbox"?id=>save("sandbox",{...saved,me:id}):undefined} spectating={spectating}/>
      :roomCode||saved?waiting?<WaitingRoom state={waiting} busy={busy} onStart={rematch}
        onAddBot={difficulty=>{if(live)void call("bot",{code:live.code,hard:difficulty==="hard"});else if(saved&&mode&&saved.players.length<maxPlayers){const id="dos-local-"+Date.now();save(mode,{...saved,players:[...saved.players,{id,name:pickBotName(saved.players.map(p=>p.name)),bot:true,hard:difficulty==="hard"}]});}}}
        onRemoveBot={id=>{if(live)void call("bot",{code:live.code,remove:id});else if(saved&&mode)save(mode,{...saved,players:saved.players.filter(p=>p.id!==id)});}}
        onUpdateWinners={async winners=>{if(live)await call("winners",{code:live.code,winners});else if(saved&&mode)save(mode,{...saved,winnersTarget:winnersFor(winners,saved.players.length)});}}
        onUpdateSettings={async()=>{}}
        variant={{allowWinners:true,invitePath:live?"/dos?room="+live.code:"/dos",settings:<Button variant="glass" className="mt-3 h-11 w-full rounded-xl sm:w-auto" onClick={()=>setSettings({...rules})}><SlidersHorizontal className="size-4"/>{t("Configurações avançadas","Advanced settings")}</Button>}}/>
        :<p className="pt-24 text-center text-muted-foreground">{t("Conectando à sala…","Connecting to room…")}</p>
      :<>
        <Link to="/" className="group mb-5 inline-flex min-h-11 items-center gap-2.5 rounded-full py-1 pr-3 text-sm font-semibold text-white/70 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan"><span className="grid size-8 place-items-center rounded-full border border-white/15 bg-white/5 transition group-hover:-translate-x-0.5 group-hover:border-white/30" aria-hidden><ArrowLeft className="size-4"/></span>{t("Escolher outro jogo","Choose another game")}</Link>
        <LobbyHero nickname={guest.nickname} variant="pro" art={art} onCreate={()=>setCreating(true)} onJoin={()=>{roomsRef.current?.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>joinRef.current?.focus({preventScroll:true}),350);}} onOffline={()=>saves.offline?setMode("offline"):setOfflineCreate(true)} onSandbox={()=>saves.sandbox?setMode("sandbox"):newLocal("sandbox")} offlineSaved={!!saves.offline} sandboxSaved={!!saves.sandbox} onDeleteOffline={()=>save("offline",null)} onDeleteSandbox={()=>save("sandbox",null)} activeRoom={lists.mine[0]?.code??null} onResume={()=>{const r=lists.mine[0];if(r)void navigate({search:{room:r.code}});}} onlineDisabled={!!guest.localOnly}/>
        <div ref={roomsRef} className="pro-rooms mt-6 grid scroll-mt-24 grid-cols-1 gap-6 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <LobbyRoomList rooms={lists.rooms.map(r=>({code:r.code,name:r.name,status:r.status,max_players:r.max,player_count:r.count,host_name:r.players.find(p=>p.id===r.host)?.name??"—",mine:r.host===guest.guest_id}))} recoverable={lists.mine.map(r=>({code:r.code,name:r.name,solo:r.players.filter(p=>!p.bot).length===1,recovery_until:null,player_count:r.count,mine:r.host===guest.guest_id}))} offline={!!guest.localOnly||error==="NETWORK"} refresh={refresh} onCreate={()=>setCreating(true)} onlineDisabled={busy||!!guest.localOnly} allowFullJoin={isDev} onJoin={code=>void call("join",{code})} onDelete={async(code,name)=>{const mine=[...lists.rooms,...lists.mine].some(r=>r.code===code&&r.host===guest.guest_id);if(window.confirm((mine?t("Excluir sua sala?","Delete your room?"):t("Excluir esta sala pública?","Delete this public room?"))+" "+name))await call("delete",{code});}} deleteAll={isDev} onDeleteRecoverable={async r=>{if(window.confirm(t("Excluir sua sala?","Delete your room?")+" "+r.name))await call("delete",{code:r.code});}}
            art={<>{["W3","r#","bK"].map((face,i)=><DosCard key={face} card={face} size="sm" className="absolute top-1" style={{left:16+i*24,rotate:`${-14+i*14}deg`}}/>)}</>}/>
          <div className="lg:sticky lg:top-24 lg:self-start"><JoinByCode ref={joinRef} dos disabled={busy||!!guest.localOnly} onJoin={code=>void call("join",{code})}/></div>
        </div>
      </>}
      <CreateRoomDialog open={creating} onOpenChange={setCreating} dosCreate={async({name,max,isPublic,rules,winners}:DosCreateSettings)=>{if(!await call("create",{name,max,public:isPublic,rules,winners}))throw Error(t("Não foi possível criar a sala.","Could not create room."));}}/>
      <CreateRoomDialog open={offlineCreate} onOpenChange={setOfflineCreate} offline dosCreate={async({rules,easyBots,hardBots,winners})=>newLocal("offline",rules,easyBots,hardBots,winners)}/>
      <Dialog open={!!settings} onOpenChange={v=>{if(!v)setSettings(null);}}><DialogContent className="dos-theme glass-strong flex max-h-[90dvh] flex-col overflow-hidden rounded-3xl border-glass-border sm:max-w-lg"><DialogHeader className="shrink-0"><DialogTitle className="font-display text-xl">{t("Configurações avançadas","Advanced settings")}</DialogTitle><DialogDescription>{t("Estas alterações valem para a próxima partida, inclusive na revanche.","Changes apply to the next match, including rematches.")}</DialogDescription></DialogHeader>{settings&&<><div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y pr-2"><DosRulesFields rules={settings} onChange={setSettings}/></div><Button variant="hero" className="h-11 w-full shrink-0 rounded-xl" disabled={busy||(!!live&&live.host!==me)} onClick={()=>{if(live)void call("settings",{code:live.code,rules:settings}).then(ok=>{if(ok)setSettings(null);});else if(saved&&mode){save(mode,{...saved,rules:settings});setSettings(null);}}}>{t("Salvar alterações","Save changes")}</Button></>}</DialogContent></Dialog>
    </main>
    {showResult&&game&&<WinnerOverlay open={!!game.winner&&!winnerDismissed} winnerName={members.find(p=>p.id===game.winner)?.nickname??"Jogador"} isMe={game.winner===me} secondWinnerName={members.find(p=>p.id===game.winners[1])?.nickname??""} secondIsMe={game.winners[1]===me} isHost={!!saved||live?.host===me} canRematch={members.filter(p=>!p.spectator).length>=2} busy={busy} onRematch={rematch} onClose={()=>setWinnerDismissed(true)} viewerId={me} winnerCount={game.winners.length} placements={placements} themeClass="dos-theme" art={<><DosCard card="W3" size="sm" className="animate-float [--rot:-20deg]"/><DosCard card="g#" size="sm" className="animate-float [--rot:8deg] [animation-delay:0.5s]"/><DosCard card="rK" size="sm" className="animate-float [--rot:22deg] [animation-delay:1s]"/></>}/>}
  </div></RoomAvatarProvider>;
}
