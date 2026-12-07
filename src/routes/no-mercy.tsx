import {createFileRoute,Link} from "@tanstack/react-router";
import {useCallback,useEffect,useRef,useState} from "react";
import {ArrowLeft,Copy,Crown,X,Settings} from "lucide-react";
import {useReadyGuest,guestPortrait} from "@/lib/uno/guest";
import {useLanguage} from "@/lib/uno/i18n";
import {AppHeader} from "@/components/uno/AppHeader";
import {LobbyHero} from "@/components/uno/LobbyHero";
import {LobbyRoomList} from "@/components/uno/PublicRooms";
import {JoinByCode} from "@/components/uno/JoinByCode";
import {CreateRoomDialog,type MercyCreateSettings} from "@/components/uno/CreateRoomDialog";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {PlayerStatsButton} from "@/components/uno/PlayerStats";
import {Button} from "@/components/ui/button";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {MercyCard,cardName} from "@/components/mercy/MercyCard";
import {MercyTable,MercyManual,MercyRulesFields,SANDBOX_CARDS,type MercyParticipant} from "@/components/mercy/MercyTable";
import {start,act,tick,publicView,DEFAULT_RULES,type State,type Action,type MercyRules} from "../../server/noMercy.js";
import "@/components/mercy/mercy.css";
type Room={code:string;name:string;host:string;public:boolean;max:number;count:number;status:"waiting"|"playing";players:MercyParticipant[];rules:MercyRules};
type Online=Room&{me:string;game:ReturnType<typeof publicView>|null};
type Local={players:MercyParticipant[];game:State;me:string};
type LocalMode="offline"|"sandbox";
type Saves={offline:Local|null;sandbox:Local|null};
type Lists={rooms:Room[];mine:Room[]};
const secondary="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-semibold transition hover:bg-white/10 disabled:opacity-35";
const primary=secondary+" mercy-primary";
export const Route=createFileRoute("/no-mercy")({validateSearch:(s:Record<string,unknown>):{room?:string}=>typeof s["room"]==="string"&&/^M[A-F0-9]{6}$/i.test(s["room"])?{room:s["room"].toUpperCase()}:{},component:MercyPage,head:({match})=>{const title=match.search.room?"Você foi convidado para jogar UNO No Mercy!":"UNO No Mercy";return {meta:[{title},{name:"description",content:"Sem misericórdia. Enfrente seus amigos em uma batalha de cartas."},{property:"og:title",content:title}]}}});
async function rpc<T>(token:string,fn:string,args:Record<string,unknown>={}):Promise<T>{const response=await fetch("/api/rpc/mercy_"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_token:token,...args}),cache:"no-store",signal:AbortSignal.timeout(10000)});const data=await response.json();if(!response.ok||data.error)throw Error(data.error?.code??"NETWORK");return data.data as T;}
function readSaves(key:string):Saves{try{const s=JSON.parse(localStorage.getItem(key)??"null") as Saves|null;return s?{offline:s.offline?.game?.ids?s.offline:null,sandbox:s.sandbox?.game?.ids?s.sandbox:null}:{offline:null,sandbox:null};}catch{return {offline:null,sandbox:null}}}
function MercyPage(){
  const {guest,isDev}=useReadyGuest(),{language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const token=guest.token,search=Route.useSearch(),navigate=Route.useNavigate(),roomCode=search.room;
  const key="unopro.mercy.local.v1:"+guest.guest_id;
  const [saves,setSaves]=useState<Saves>(()=>readSaves(key)),[mode,setMode]=useState<LocalMode|null>(null);
  const [lists,setLists]=useState<Lists>({rooms:[],mine:[]}),[online,setOnline]=useState<Online|null>(null);
  const [creating,setCreating]=useState(false),[offlineCreate,setOfflineCreate]=useState(false),[settings,setSettings]=useState<MercyRules|null>(null);
  const [error,setError]=useState(""),[busy,setBusy]=useState(false),[copied,setCopied]=useState(false),[grant,setGrant]=useState("rD4");
  const request=useRef(0),busyRef=useRef(false),joinRef=useRef<HTMLInputElement>(null),roomsRef=useRef<HTMLDivElement>(null);
  const saved=mode?saves[mode]:null;
  useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(saves));}catch{/* local storage unavailable */}},[key,saves]);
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
  function newLocal(kind:LocalMode,rules:MercyRules={...DEFAULT_RULES},easy=0,hard=3){
    const me=guest.guest_id,players:MercyParticipant[]=[{id:me,name:guest.nickname,...guestPortrait(guest)},...Array.from({length:kind==="sandbox"?1:easy+hard},(_,i)=>({id:"mercy-local-"+i,name:kind==="sandbox"?t("Jogador 2","Player 2"):"Bot "+(i+1),bot:kind!=="sandbox",hard:i>=easy}))];
    save(kind,{players,game:start(players,rules),me});setMode(kind);setOnline(null);setError("");void navigate({search:{}});
  }
  function localAction(a:Action){if(!saved||!mode)return;try{save(mode,{...saved,game:act(saved.game,saved.me,a)});setError("");}catch(e){setError(e instanceof Error?e.message:"INVALID_ACTION");}}
  const live=roomCode&&online?.code===roomCode?online:null;
  const game=saved?publicView(saved.game,saved.me):live?.game??null;
  const players=saved?saved.players:live?.players??[];
  const me=saved?.me??guest.guest_id;
  const doAction=(a:Action)=>{if(saved)localAction(a);else if(live?.game)void call("action",{code:live.code,seq:live.game.seq,action:a});};
  const rematch=()=>{if(saved&&mode)save(mode,{...saved,game:start(saved.players,saved.game.rules),me:saved.me});else if(live)void call("rematch",{code:live.code});};
  const leave=()=>{if(live&&window.confirm(t("Sair desta sala?","Leave this room?")))void call("leave",{code:live.code});};
  const art=<>{["rD4","W10","b7"].map((card,i)=><div key={card} className="absolute top-6" style={{left:i*67,transform:"rotate("+(-16+i*17)+"deg)"}}><MercyCard card={card}/></div>)}</>;
  const shortError:Record<string,string>={ROOM_NOT_FOUND:t("Sala não encontrada.","Room not found."),ROOM_FULL:t("Sala cheia.","Room full."),GAME_STARTED:t("A partida já começou.","Match already started."),INVALID_CARD:t("Essa carta não pode ser jogada.","That card cannot be played."),NOT_YOUR_TURN:t("Não é sua vez.","Not your turn."),NETWORK:t("Sem conexão com o servidor.","Server connection unavailable.")};
  return <div className={game?"mercy-theme mercy-shell flex h-dvh min-h-0 flex-col overflow-hidden":"mercy-theme mercy-shell"}>
    <AppHeader game="mercy" manual={<MercyManual/>} onHome={back}/>
    <main className={game?"mx-auto flex w-full min-h-0 flex-1 flex-col overflow-hidden":"mx-auto max-w-6xl px-3 pb-16 pt-5 sm:px-6 sm:pt-10"}>
      {error&&<p role="alert" className="mb-3 rounded-xl border border-red-500/40 bg-red-950/70 p-3 text-sm">{shortError[error]??error}</p>}
      {game?<>{saved&&mode==="sandbox"&&<section className="mx-auto flex w-full max-w-[560px] shrink-0 flex-wrap items-center gap-1 border border-red-800/60 bg-black/40 p-1"><p className="text-xs font-bold uppercase tracking-wider text-red-200">Sandbox</p><div className="flex flex-wrap gap-2">{saved.players.map(p=><button key={p.id} className={p.id===me?primary:secondary} onClick={()=>save("sandbox",{...saved,me:p.id})}>{p.name}</button>)}</div><div className="flex flex-wrap items-center gap-2"><select className="min-w-0 flex-1 rounded-lg bg-[#281217] p-2 text-sm" value={grant} onChange={e=>setGrant(e.target.value)}>{SANDBOX_CARDS.map(c=><option key={c} value={c}>{cardName(c)}</option>)}</select><button className={secondary} disabled={saved.game.phase!=="turn"||!saved.game.hands[me]||(saved.game.hands[me]?.length??0)>=24} onClick={()=>{const hand=saved.game.hands[me]??[];save("sandbox",{...saved,game:{...saved.game,hands:{...saved.game.hands,[me]:[...hand,grant]},seq:saved.game.seq+1}})}}>{t("Adicionar carta","Add card")}</button></div></section>}
        <MercyTable game={game} players={players} me={me} act={doAction} busy={busy} canRematch={!!saved||live?.host===me} onRematch={rematch} onBack={back} online={!saved} sandbox={mode==="sandbox"}/>
        {live&&<div className="mx-auto flex w-full max-w-[560px] shrink-0 justify-end"><button className="glass rounded-lg px-2 py-1 text-xs" onClick={leave}>{t("Sair da sala","Leave room")}</button></div>}
      </>:roomCode?<section className="space-y-4 rounded-3xl border border-red-800/50 bg-black/35 p-5 sm:p-7">
        <button className={secondary} onClick={back}><ArrowLeft className="size-4"/>{t("Voltar","Back")}</button>
        {live?<><h1 className="text-3xl font-black">{live.name}</h1><p className="text-red-200">{live.code} · {live.count}/{live.max} · {t("7 cartas iniciais","7 starting cards")}</p>
          <div className="flex flex-wrap gap-2"><button className={secondary} onClick={()=>void navigator.clipboard.writeText(location.origin+"/no-mercy?room="+live.code).then(()=>{setCopied(true);setTimeout(()=>setCopied(false),1800)}).catch(()=>setError(t("Não foi possível copiar.","Could not copy.")))}><Copy className="size-4"/>{copied?t("Copiado!","Copied!"):t("Copiar convite","Copy invite")}</button>{live.host===me&&<button className={secondary} onClick={()=>setSettings({...live.rules})}><Settings className="size-4"/>{t("Configurações","Settings")}</button>}</div>
          <div className="grid gap-2 sm:grid-cols-2">{live.players.map(p=><div key={p.id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 p-3"><PlayerAvatar id={p.id} name={p.name} portrait={{avatar_index:p.avatar_index??0,avatar_url:p.avatar_url??null}}/><span className="min-w-0 flex-1 truncate font-semibold">{p.name}{p.spectator?" · "+t("Observador","Spectator"):""}</span>{p.id===live.host&&<Crown className="size-4 text-yellow-300"/>}{!p.bot&&p.online_stats&&<PlayerStatsButton name={p.name} stats={p.online_stats} wallet={p.wallet}/>}
            {p.bot&&live.host===me&&<button className="rounded-lg p-2 text-red-300 hover:bg-white/10" aria-label={t("Remover bot","Remove bot")} onClick={()=>void call("bot",{code:live.code,remove:p.id})}><X className="size-4"/></button>}</div>)}</div>
          {live.host===me&&<div className="flex flex-wrap gap-2"><button className={secondary} disabled={busy||live.count>=live.max} onClick={()=>void call("bot",{code:live.code,hard:false})}>{t("Bot fácil","Easy bot")}</button><button className={secondary} disabled={busy||live.count>=live.max} onClick={()=>void call("bot",{code:live.code,hard:true})}>{t("Bot difícil","Hard bot")}</button><button className={primary} disabled={busy||live.count<2} onClick={()=>void call("start",{code:live.code})}>{t("Começar partida","Start game")}</button></div>}
          <button className={secondary} onClick={leave}>{t("Sair da sala","Leave room")}</button>
        </>:<p>{t("Conectando à sala…","Connecting to room…")}</p>}
      </section>:<>
        <Link to="/" className={secondary+" mb-4"}><ArrowLeft className="size-4"/>{t("Escolher outro jogo","Choose another game")}</Link>
        <LobbyHero nickname={guest.nickname} art={art} onCreate={()=>setCreating(true)} onJoin={()=>{roomsRef.current?.scrollIntoView({behavior:"smooth",block:"start"});setTimeout(()=>joinRef.current?.focus({preventScroll:true}),350);}} onOffline={()=>saves.offline?setMode("offline"):setOfflineCreate(true)} onSandbox={()=>saves.sandbox?setMode("sandbox"):newLocal("sandbox")} offlineSaved={!!saves.offline} sandboxSaved={!!saves.sandbox} onDeleteOffline={()=>save("offline",null)} onDeleteSandbox={()=>save("sandbox",null)} activeRoom={lists.mine[0]?.code??null} onResume={()=>{const r=lists.mine[0];if(r)void navigate({search:{room:r.code}})}} onlineDisabled={!!guest.localOnly}/>
        <div ref={roomsRef} className="mt-7 grid scroll-mt-24 gap-6 lg:grid-cols-[1fr_22rem]">
          <LobbyRoomList rooms={lists.rooms.map(r=>({code:r.code,name:r.name,status:r.status,max_players:r.max,player_count:r.count,host_name:r.players.find(p=>p.id===r.host)?.name??"—"}))} recoverable={lists.mine.map(r=>({code:r.code,name:r.name,solo:r.players.filter(p=>!p.bot).length===1,recovery_until:null,player_count:r.count}))} offline={!!guest.localOnly||error==="NETWORK"} refresh={refresh} onCreate={()=>setCreating(true)} onlineDisabled={busy||!!guest.localOnly} allowFullJoin={isDev} onJoin={code=>void call("join",{code})} onDelete={isDev?async(code,name)=>{if(window.confirm(t("Excluir esta sala pública?","Delete this public room?")+" "+name))await call("delete",{code});}:undefined}/>
          <JoinByCode ref={joinRef} mercy disabled={busy||!!guest.localOnly} onJoin={code=>void call("join",{code})}/>
        </div>
      </>}
      <CreateRoomDialog open={creating} onOpenChange={setCreating} mercyCreate={async({name,max,isPublic,rules}:MercyCreateSettings)=>{if(!await call("create",{name,max,public:isPublic,rules}))throw Error(t("Não foi possível criar a sala.","Could not create room."));}}/>
      <CreateRoomDialog open={offlineCreate} onOpenChange={setOfflineCreate} offline mercyCreate={async({rules,easyBots,hardBots})=>newLocal("offline",rules,easyBots,hardBots)}/>
      <Dialog open={!!settings} onOpenChange={v=>{if(!v)setSettings(null)}}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Configurações avançadas","Advanced settings")}</DialogTitle><DialogDescription>{t("7 cartas iniciais fixas. Compra acumulativa obrigatória.","Fixed seven starting cards. Mandatory draw stacking.")}</DialogDescription></DialogHeader>{settings&&<><MercyRulesFields rules={settings} onChange={setSettings}/><button className={primary} disabled={busy} onClick={()=>{if(live)void call("settings",{code:live.code,rules:settings}).then(ok=>{if(ok)setSettings(null)})}}>{t("Salvar","Save")}</button></>}</DialogContent></Dialog>
    </main>
  </div>;
}
