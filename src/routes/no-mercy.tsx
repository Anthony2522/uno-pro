import {queueOfflineReward} from "@/lib/uno/offlineRewards";
// @ts-ignore shared bot names are plain JavaScript
import {pickBotName} from "../../server/botNames.js";
import {createFileRoute,Link} from "@tanstack/react-router";
import {useCallback,useEffect,useRef,useState} from "react";
import {ArrowLeft,SlidersHorizontal,WifiOff} from "lucide-react";
import {useReadyGuest,guestPortrait} from "@/lib/uno/guest";
import {useLanguage} from "@/lib/uno/i18n";
import {AppHeader} from "@/components/uno/AppHeader";
import {LobbyHero} from "@/components/uno/LobbyHero";
import {LobbyRoomList} from "@/components/uno/PublicRooms";
import {JoinByCode} from "@/components/uno/JoinByCode";
import {CreateRoomDialog,type MercyCreateSettings} from "@/components/uno/CreateRoomDialog";
import {RoomAvatarProvider} from "@/components/uno/PlayerAvatar";
import {WaitingRoom} from "@/components/uno/WaitingRoom";
import {WinnerOverlay} from "@/components/uno/WinnerOverlay";
import {CopyInviteButton,LeaveButton} from "@/components/uno/RoomTopBar";
import type {RoomState} from "@/lib/uno/api";
import {DEFAULT_CARD_SETTINGS} from "@/lib/uno/cardSettings";
import {Button} from "@/components/ui/button";
import {SandboxCardPicker} from "@/components/uno/SandboxCardPicker";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {MercyCard,cardName} from "@/components/mercy/MercyCard";
import {MercyTable,MercyManual,MercyRulesFields,SANDBOX_CARDS,type MercyParticipant} from "@/components/mercy/MercyTable";
import {COLORS,colorOf,symbol,start,beginDeal,act,tick,publicView,winnersFor,DEFAULT_RULES,type State,type Action,type MercyRules} from "../../server/noMercy.js";
import "@/components/mercy/mercy.css";
type Room={code:string;name:string;host:string;public:boolean;max:number;count:number;status:"waiting"|"playing";players:MercyParticipant[];rules:MercyRules;winnersTarget?:number};
type Online=Room&{me:string;game:ReturnType<typeof publicView>|null};
type Local={players:MercyParticipant[];game:State;me:string;rewardId?:string;winnersTarget?:number};
type LocalMode="offline"|"sandbox";
type Saves={offline:Local|null;sandbox:Local|null};
type Lists={rooms:Room[];mine:Room[]};
const secondary="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-35";
const primary=secondary+" mercy-primary";
export const Route=createFileRoute("/no-mercy")({validateSearch:(s:Record<string,unknown>):{room?:string}=>typeof s["room"]==="string"&&/^M[A-F0-9]{6}$/i.test(s["room"])?{room:s["room"].toUpperCase()}:{},component:MercyPage,head:({match})=>{const title=match.search.room?"Você foi desafiado no UNO No Mercy!":"UNO No Mercy — o UNO do caos";const description=match.search.room?"Entre na sala e prepare-se para a discórdia. Aqui, amizade não garante misericórdia.":"Ataques implacáveis, combos e eliminações. Desafie seus amigos ou bots e sobreviva ao caos.";return {meta:[{title},{name:"description",content:description},{property:"og:title",content:title},{property:"og:description",content:description}]}}});
async function rpc<T>(token:string,fn:string,args:Record<string,unknown>={}):Promise<T>{const response=await fetch("/api/rpc/mercy_"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_token:token,...args}),cache:"no-store",signal:AbortSignal.timeout(10000)});const data=await response.json();if(!response.ok||data.error)throw Error(data.error?.code??"NETWORK");return data.data as T;}
function readSaves(key:string):Saves{try{const s=JSON.parse(localStorage.getItem(key)??"null") as Saves|null;return s?{offline:s.offline?.game?.ids?s.offline:null,sandbox:s.sandbox?.game?.ids?s.sandbox:null}:{offline:null,sandbox:null};}catch{return {offline:null,sandbox:null}}}
function MercyPage(){
  const {guest,isDev}=useReadyGuest(),{language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const token=guest.token,search=Route.useSearch(),navigate=Route.useNavigate(),roomCode=search.room;
  const key="unopro.mercy.local.v1:"+guest.guest_id;
  const [saves,setSaves]=useState<Saves>(()=>readSaves(key)),[mode,setMode]=useState<LocalMode|null>(null);
  const [lists,setLists]=useState<Lists>({rooms:[],mine:[]}),[online,setOnline]=useState<Online|null>(null);
  const [creating,setCreating]=useState(false),[offlineCreate,setOfflineCreate]=useState(false),[settings,setSettings]=useState<MercyRules|null>(null);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false),[winnerDismissed,setWinnerDismissed]=useState(false);
  const request=useRef(0),busyRef=useRef(false),joinRef=useRef<HTMLInputElement>(null),roomsRef=useRef<HTMLDivElement>(null);
  const saved=mode?saves[mode]:null;
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(saves));}catch{/* local storage unavailable */}},[key,saves]);
  useEffect(()=>{
    const match=saves.offline;if(!match||match.game.phase!=="finished"||!match.game.winner||match.me!==guest.guest_id||!match.players.every(p=>p.id===match.me||p.bot))return;
    const rank=publicView(match.game,match.me).placement.indexOf(match.me)+1;
    queueOfflineReward(guest.guest_id,"mercy:"+(match.rewardId??String(match.game.dealEndsAt??match.game.deadline)),"mercy",rank,match.game.ids.length);
  },[saves.offline,guest.guest_id]);
  const save=useCallback((kind:LocalMode,next:Local|null)=>setSaves(s=>({...s,[kind]:next})),[]);
  const refresh=useCallback(async()=>{if(guest.localOnly)return;try{const l=await rpc<Lists>(token,"list");setLists(l);setError("");}catch(e){setError(e instanceof Error?e.message:"NETWORK");}},[token,guest.localOnly]);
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
  const deleteRoom=async(code:string,name:string)=>{
    const mine=[...lists.rooms,...lists.mine].some(r=>r.code===code&&r.host===guest.guest_id);
    if(window.confirm((mine?t("Excluir sua sala?","Delete your room?"):t("Excluir esta sala pública?","Delete this public room?"))+" "+name))await call("delete",{code});
  };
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
    void poll();const interval=window.setInterval(()=>void poll(),1000);return()=>{stopped=true;clearInterval(interval)};
  },[token,roomCode,guest.localOnly,mode]);
  useEffect(()=>{
    if(!mode)return;const timer=window.setInterval(()=>setSaves(s=>{const l=s[mode];if(!l||l.game.phase==="finished"||(mode==="sandbox"&&l.game.phase==="turn"))return s;const next=tick(l.game);return next===l.game?s:{...s,[mode]:{...l,game:next}};}),250);
    return()=>clearInterval(timer);
  },[mode]);
  function back(){++request.current;setMode(null);setOnline(null);setError("");void navigate({search:{}});}
  function newLocal(kind:LocalMode,rules:MercyRules={...DEFAULT_RULES},easy=0,hard=3,winners=1){
    const names=[guest.nickname];const me=guest.guest_id,players:MercyParticipant[]=[{id:me,name:guest.nickname,...guestPortrait(guest)},...Array.from({length:kind==="sandbox"?1:easy+hard},(_,i)=>({id:"mercy-local-"+i,name:kind==="sandbox"?t("Jogador 2","Player 2"):(()=>{const name=pickBotName(names);names.push(name);return name;})(),bot:kind!=="sandbox",hard:i>=easy}))];
    const winnersTarget=winnersFor(winners,players.length);const nextGame=start(players,rules,Date.now(),Math.random,winnersTarget);
    save(kind,{players,winnersTarget,rewardId:crypto.randomUUID(),game:kind==="sandbox"?nextGame:beginDeal(nextGame),me});setMode(kind);setOnline(null);setError("");void navigate({search:{}});
  }
  function localAction(a:Action){if(!saved||!mode)return;try{save(mode,{...saved,game:act(saved.game,saved.me,a)});setError("");}catch(e){setError(e instanceof Error?e.message:"INVALID_ACTION");}}
  const live=roomCode&&online?.code===roomCode?online:null;
  const game=saved?publicView(saved.game,saved.me):live?.game??null;
  const players=saved?saved.players:live?.players??[];
  const finished=game?.phase==="finished",playing=!!game&&!finished;
  useEffect(()=>{if(!finished)setWinnerDismissed(false)},[finished]);
  const me=saved?.me??guest.guest_id;
  const doAction=(a:Action)=>{if(saved)localAction(a);else if(live?.game)void call("action",{code:live.code,seq:live.game.seq,action:a});};
  const rematch=()=>{if(saved&&mode){const next=start(saved.players,saved.game.rules,Date.now(),Math.random,saved.winnersTarget??saved.game.winnersTarget??1);save(mode,{...saved,rewardId:crypto.randomUUID(),game:mode==="sandbox"?next:beginDeal(next),me:saved.me});}else if(live)void call(live.game?"rematch":"start",{code:live.code});};
  const leave=()=>{if(live)void call("leave",{code:live.code});else back();};
  const members:RoomState["members"]=players.map(p=>({id:p.id,nickname:p.name,online:true,is_host:p.id===(live?.host??guest.guest_id),card_count:game?.counts[p.id]??0,uno_called:!!game?.uno[p.id],bot:!!p.bot,spectator:!!p.spectator,...(p.avatar_index!==undefined?{avatar_index:p.avatar_index}:{}),...(p.avatar_url!==undefined?{avatar_url:p.avatar_url}:{}),...(p.online_stats?{online_stats:p.online_stats}:{}),...(p.wallet?{wallet:p.wallet}:{}),...(p.bot?{difficulty:p.hard===false?"easy":"hard"}:{})}));
  const waiting:RoomState|null=live||saved?{me,server_now:new Date().toISOString(),room:{id:live?.code??"mercy-local",code:live?.code??"OFFLINE",name:live?.name??"UNO No Mercy",is_public:live?.public??false,max_players:live?.max??(mode==="sandbox"?2:20),host_id:live?.host??me,status:"waiting",rules:{...(live?.rules??saved!.game.rules),stack:true},cards_enabled:DEFAULT_CARD_SETTINGS,initial_cards:7,winners_target:live?.winnersTarget??saved?.winnersTarget??saved?.game.winnersTarget??1,local_only:!!saved},members,game:finished&&game?{status:"finished",top_card:game.top,current_color:game.color,direction:game.direction===-1?-1:1,current_player:null,turn_order:game.ids,draw_count:game.deckCount,discard_count:1,has_drawn:false,drawn_card:null,winner_id:game.winner,last_action:null,round:1,seq:game.seq,turn_started_at:new Date(game.deadline-20000).toISOString(),my_hand:game.hand,pending_uncounterable:false,effects:[],last_draw:null,turn_cards:[],pending_draw:0,can_catch_uno:false,nine:null,placements:game.placement.map((id,i)=>({id,name:members.find(p=>p.id===id)?.nickname??"Jogador",rank:i+1}))}:null}:null;
  const art=<><MercyCard card="W10" size="lg" className="absolute left-0 top-6 animate-float [--rot:-16deg]"/><MercyCard card="bR" size="lg" className="absolute left-20 top-0 animate-float [--rot:2deg] [animation-delay:0.8s]"/><MercyCard card="r7" size="lg" className="absolute left-40 top-8 animate-float [--rot:18deg] [animation-delay:1.6s]"/></>;
  const shortError:Record<string,string>={ROOM_NOT_FOUND:t("Sala não encontrada.","Room not found."),ROOM_FULL:t("Sala cheia.","Room full."),GAME_STARTED:t("A partida já começou.","Match already started."),INVALID_CARD:t("Essa carta não pode ser jogada.","That card cannot be played."),NOT_YOUR_TURN:t("Não é sua vez.","Not your turn."),NETWORK:t("Sem conexão com o servidor.","Server connection unavailable.")};
  return <RoomAvatarProvider members={members}><div className={playing?"mercy-theme mercy-shell flex h-dvh min-h-0 flex-col overflow-hidden":roomCode||saved?"mercy-theme mercy-shell flex min-h-dvh flex-col":"mercy-theme mercy-shell min-h-dvh"}>
    <AppHeader game="mercy" manual={<MercyManual {...(live||saved?{rules:live?.rules??saved!.game.rules}:{})}/> } onHome={back}>{(game||roomCode)&&<>
      <div className="mr-1 hidden min-w-0 flex-col items-end text-right md:flex"><span className="max-w-[14rem] truncate text-sm font-semibold">{live?.name??"UNO No Mercy"}</span><span className="font-display text-xs tracking-widest text-cyan">{live?.code??""}{game?" · "+t("rodada","round")+" 1":""}</span></div>
      {saved&&<span className="inline-flex items-center gap-1 rounded-full border border-cyan/40 bg-cyan/10 px-2 py-1 text-xs font-bold text-cyan"><WifiOff className="size-3.5"/> Offline</span>}
      {playing&&live&&!saved&&<CopyInviteButton code={live.code} invitePath={"/no-mercy?room="+live.code} compact/>}
      <LeaveButton inGame={playing} onConfirm={leave}/>
    </>}</AppHeader>
    <main className={playing?"flex w-full min-h-0 flex-1 flex-col overflow-hidden":roomCode||saved?"flex-1":"mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12"}>
      {error&&<p role="alert" className="mb-3 rounded-xl border border-red-500/40 bg-red-950/70 p-3 text-sm">{shortError[error]??error}</p>}
      {playing&&game?<><MercyTable game={game} players={players} me={me} act={doAction} busy={busy} online={!saved} sandbox={mode==="sandbox"} sandboxSwitch={saved&&mode==="sandbox"?id=>save("sandbox",{...saved,me:id}):undefined} sandboxControls={saved&&mode==="sandbox"?<SandboxCardPicker disabled={saved.game.phase!=="turn"||(saved.game.hands[me]?.length??0)>=24} variant={{colored:[...new Set(SANDBOX_CARDS.filter(c=>colorOf(c)&&!/^\\d$/.test(symbol(c))).map(symbol))].map(k=>[k,cardName("b"+k)] as const),wilds:SANDBOX_CARDS.filter(c=>!colorOf(c)).map(c=>[c,cardName(c)] as const),preview:k=><MercyCard card={SANDBOX_CARDS.includes(k)?k:"b"+k} swapHands={!!game.rules.swapHands} small className="!w-8"/>}} onGrant={kind=>{const color=COLORS[Math.floor(Math.random()*COLORS.length)]!;const card=kind==="NUMBER"?color+Math.floor(Math.random()*10):SANDBOX_CARDS.includes(kind)?kind:color+kind;const hand=saved.game.hands[me]??[];if(hand.length>=24)return;save("sandbox",{...saved,game:{...saved.game,hands:{...saved.game.hands,[me]:[...hand,card]},seq:saved.game.seq+1}})}}/>:undefined}/>
      
      </>:roomCode||saved?waiting?<WaitingRoom state={waiting} busy={busy} onStart={rematch} onAddBot={difficulty=>{if(live)void call("bot",{code:live.code,hard:difficulty==="hard"});else if(saved&&mode&&saved.players.length<waiting.room.max_players){const id="mercy-local-"+Date.now();save(mode,{...saved,players:[...saved.players,{id,name:pickBotName(saved.players.map(p=>p.name)),bot:true,hard:difficulty==="hard"}]});}}} onRemoveBot={id=>{if(live)void call("bot",{code:live.code,remove:id});else if(saved&&mode)save(mode,{...saved,players:saved.players.filter(p=>p.id!==id)});}} onUpdateWinners={async winners=>{if(live)await call("winners",{code:live.code,winners});else if(saved&&mode)save(mode,{...saved,winnersTarget:winnersFor(winners,mode==="sandbox"?2:20)});}} onUpdateSettings={async()=>{}} variant={{allowWinners:true,invitePath:live?"/no-mercy?room="+live.code:"/no-mercy",settings:<Button variant="glass" className="mt-3 h-11 w-full rounded-xl sm:w-auto" onClick={()=>setSettings({...live?.rules??saved!.game.rules})}><SlidersHorizontal className="size-4"/>{t("Configurações avançadas","Advanced settings")}</Button>}}/>:<p className="pt-24 text-center text-muted-foreground">{t("Conectando à sala…","Connecting to room…")}</p>:<>

        <Link to="/" className="mb-4 inline-flex min-h-11 items-center gap-2 rounded-xl border border-glass-border bg-white/5 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-cyan"><ArrowLeft className="size-4"/>{t("Escolher outro jogo","Choose another game")}</Link>
        <LobbyHero nickname={guest.nickname} art={art} onCreate={()=>setCreating(true)} onJoin={()=>{roomsRef.current?.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>joinRef.current?.focus({preventScroll:true}),350);}} onOffline={()=>saves.offline?setMode("offline"):setOfflineCreate(true)} onSandbox={()=>saves.sandbox?setMode("sandbox"):newLocal("sandbox")} offlineSaved={!!saves.offline} sandboxSaved={!!saves.sandbox} onDeleteOffline={()=>save("offline",null)} onDeleteSandbox={()=>save("sandbox",null)} activeRoom={lists.mine[0]?.code??null} onResume={()=>{const r=lists.mine[0];if(r)void navigate({search:{room:r.code}})}} onlineDisabled={!!guest.localOnly}/>
        <div ref={roomsRef} className="mt-8 grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_22rem]">
          <LobbyRoomList rooms={lists.rooms.map(r=>({code:r.code,name:r.name,status:r.status,max_players:r.max,player_count:r.count,host_name:r.players.find(p=>p.id===r.host)?.name??"—",mine:r.host===guest.guest_id}))} recoverable={lists.mine.map(r=>({code:r.code,name:r.name,solo:r.players.filter(p=>!p.bot).length===1,recovery_until:null,player_count:r.count,mine:r.host===guest.guest_id}))} offline={!!guest.localOnly||error==="NETWORK"} refresh={refresh} onCreate={()=>setCreating(true)} onlineDisabled={busy||!!guest.localOnly} allowFullJoin={isDev} onJoin={code=>void call("join",{code})} onDelete={deleteRoom} deleteAll={isDev} onDeleteRecoverable={r=>deleteRoom(r.code,r.name)}/>
          <div className="lg:sticky lg:top-24 lg:self-start"><JoinByCode ref={joinRef} mercy disabled={busy||!!guest.localOnly} onJoin={code=>void call("join",{code})}/></div>
        </div>
      </>}
      <CreateRoomDialog open={creating} onOpenChange={setCreating} mercyCreate={async({name,max,isPublic,rules,winners}:MercyCreateSettings)=>{if(!await call("create",{name,max,public:isPublic,rules,winners}))throw Error(t("Não foi possível criar a sala.","Could not create room."));}}/>
      <CreateRoomDialog open={offlineCreate} onOpenChange={setOfflineCreate} offline mercyCreate={async({rules,easyBots,hardBots,winners})=>newLocal("offline",rules,easyBots,hardBots,winners)}/>
      <Dialog open={!!settings} onOpenChange={v=>{if(!v)setSettings(null)}}><DialogContent className="mercy-theme glass-strong flex max-h-[90dvh] flex-col overflow-hidden rounded-3xl border-glass-border sm:max-w-lg"><DialogHeader className="shrink-0"><DialogTitle className="font-display text-xl">{t("Configurações avançadas","Advanced settings")}</DialogTitle><DialogDescription>{t("Estas alterações valem para a próxima partida, inclusive na revanche. Não é possível alterá-las durante uma partida.","Changes apply to the next match, including rematches. Settings cannot be changed during play.")}</DialogDescription></DialogHeader>{settings&&<><div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y pr-2"><MercyRulesFields rules={settings} onChange={setSettings}/></div><Button variant="hero" className="h-11 w-full shrink-0 rounded-xl" disabled={busy} onClick={()=>{if(live)void call("settings",{code:live.code,rules:settings}).then(ok=>{if(ok)setSettings(null)});else if(saved&&mode){save(mode,{...saved,game:{...saved.game,rules:settings}});setSettings(null);}}}>{t("Salvar alterações","Save changes")}</Button></>}</DialogContent></Dialog>
    </main>
    {finished&&game&&<WinnerOverlay open={!!game.winner&&!winnerDismissed} winnerName={members.find(p=>p.id===game.winner)?.nickname??"Jogador"} isMe={game.winner===me} secondWinnerName={members.find(p=>p.id===game.winners[1])?.nickname??""} secondIsMe={game.winners[1]===me} isHost={!!saved||live?.host===me} canRematch={members.filter(p=>!p.spectator).length>=2} busy={busy} onRematch={rematch} onClose={()=>setWinnerDismissed(true)} viewerId={me} winnerCount={game.winners.length} placements={game.placement.map((id,i)=>({id,name:members.find(p=>p.id===id)?.nickname??"Jogador",rank:i+1}))} themeClass="mercy-theme" art={<><MercyCard card="W6" size="sm" className="animate-float [--rot:-20deg]"/><MercyCard card="y7" swapHands={!!game.rules.swapHands} size="sm" className="animate-float [--rot:8deg] [animation-delay:0.5s]"/><MercyCard card="gS" size="sm" className="animate-float [--rot:22deg] [animation-delay:1s]"/></>}/>}
  </div></RoomAvatarProvider>;
}
