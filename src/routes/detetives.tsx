import {createFileRoute,Link} from "@tanstack/react-router";
import {useEffect,useRef,useState,useCallback} from "react";
import {ArrowLeft,FileSearch,BookOpen,SlidersHorizontal,WifiOff} from "lucide-react";
import {useReadyGuest,guestPortrait} from "@/lib/uno/guest";
import {AppHeader} from "@/components/uno/AppHeader";
import {LobbyHero} from "@/components/uno/LobbyHero";
import {LobbyRoomList} from "@/components/uno/PublicRooms";
import {JoinByCode} from "@/components/uno/JoinByCode";
import {CreateRoomDialog,type DetectiveCreateSettings} from "@/components/uno/CreateRoomDialog";
import {RoomAvatarProvider} from "@/components/uno/PlayerAvatar";
import {WaitingRoom} from "@/components/uno/WaitingRoom";
import {CopyInviteButton,LeaveButton} from "@/components/uno/RoomTopBar";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {DEFAULT_CARD_SETTINGS} from "@/lib/uno/cardSettings";
import {queueOfflineReward} from "@/lib/uno/offlineRewards";
import {DetectiveSettings} from "@/components/detetives/DetectiveSettings";
import {DetectiveTable} from "@/components/detetives/DetectiveTable";
import {newCase,defaultSettings,viewCase,tickCase,actCase,currentPlayer,normalizeSettings,restoreCaseTiming,type Participant,type Case,type View,type Settings,type Action} from "../../server/detetives.js";
// @ts-ignore Shared names are plain JS.
import {pickBotName} from "../../server/botNames.js";
import type {RoomState,OnlineStats,Wallet} from "@/lib/uno/api";
type Player=Participant&{online_stats?:OnlineStats;wallet?:Wallet};
type Room={code:string;name:string;host:string;public:boolean;max:number;count:number;status:"waiting"|"playing";players:Player[];settings:Settings};
type Online=Room&{me:string;game:View|null};
type Local={name:string;players:Player[];game:Case;me:string};
type Saves={offline:Local|null;sandbox:Local|null};
type Mode=keyof Saves;
type Lists={rooms:Room[];mine:Room[]};
const EMPTY:Saves={offline:null,sandbox:null};
export const Route=createFileRoute("/detetives")({validateSearch:(s:Record<string,unknown>):{room?:string}=>typeof s["room"]==="string"&&/^I[A-F0-9]{6}$/i.test(s["room"])?{room:s["room"].toUpperCase()}:{},component:DetectivePage,head:()=>({meta:[{title:"Detetives — UNO Universe"},{name:"description",content:"Investigue, reúna pistas e desvende o caso com seus amigos."}]})});
async function rpc<T>(token:string,fn:string,args:Record<string,unknown>={}):Promise<T>{
 const response=await fetch("/api/rpc/detective_"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({p_token:token,...args}),cache:"no-store",signal:AbortSignal.timeout(10000)});
 const data=await response.json();if(!response.ok||data.error)throw Error(data.error?.code??"NETWORK");return data.data as T;
}
function read(key:string):Saves{try{const s=JSON.parse(localStorage.getItem(key)??"null");
 const restore=(l:Local|null|undefined):Local|null=>l?.game?.ids&&Array.isArray(l.players)?{...l,game:restoreCaseTiming(l.game,l.players)}:null;
 return s?{offline:restore(s.offline),sandbox:restore(s.sandbox)}:EMPTY}catch{return EMPTY}}
const ERR:Record<string,string>={ROOM_NOT_FOUND:"Sala não encontrada.",ROOM_FULL:"Sala cheia.",GAME_STARTED:"A partida já começou.",INVALID_SETTINGS:"Confira os nomes e os locais.",INVALID_PLAYERS:"São necessários de 3 a 8 jogadores.",INVALID_ACTION:"Ação indisponível.",NOT_YOUR_TURN:"Não é sua vez.",NETWORK:"Sem conexão com o servidor.",ALREADY_INVESTIGATED:"Você já coletou essa pista.",NOT_MEMBER:"Você não está nesta sala.",UNKNOWN_FUNCTION:"O servidor ainda não está atualizado."};
function DetectivePage(){
 const {guest,isDev}=useReadyGuest(),token=guest.token,navigate=Route.useNavigate(),{room:code}=Route.useSearch();
 // Scope shared lobby components and portaled dialogs to the Detetives palette.
 useEffect(()=>{document.documentElement.classList.add("detetives-theme");return()=>document.documentElement.classList.remove("detetives-theme")},[]);
 const storage="universe.detetives.v1:"+guest.guest_id;
 const [saves,setSaves]=useState<Saves>(()=>read(storage)),[mode,setMode]=useState<Mode|null>(null),[online,setOnline]=useState<Online|null>(null),[lists,setLists]=useState<Lists>({rooms:[],mine:[]});
 const [create,setCreate]=useState(false),[offlineCreate,setOfflineCreate]=useState(false),[editing,setEditing]=useState<Settings|null>(null),[manual,setManual]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const codeRef=useRef<HTMLInputElement>(null),roomsRef=useRef<HTMLDivElement>(null),busyRef=useRef(false),epoch=useRef(0);
 const saved=mode?saves[mode]:null,live=online&&online.code===code?online:null,game=saved?viewCase(saved.game,saved.me):live?.game??null,players=saved?.players??live?.players??[],me=saved?.me??guest.guest_id;
 const save=(kind:Mode,next:Local|null)=>setSaves(old=>({...old,[kind]:next}));
 useEffect(()=>{try{localStorage.setItem(storage,JSON.stringify(saves))}catch{}},[storage,saves]);
 useEffect(()=>{const local=saves.offline;if(local?.game.phase==="finished"&&local.game.winner){const rank=local.game.placement.indexOf(guest.guest_id)+1;if(rank>0)queueOfflineReward(guest.guest_id,"detetives:"+local.game.id,"detetives",rank,local.players.length)}},[saves.offline,guest.guest_id]);
 const refresh=useCallback(async()=>{if(guest.localOnly)return;try{setLists(await rpc<Lists>(token,"list"));setError("")}catch(e){setError(e instanceof Error?e.message:"NETWORK")}},[token,guest.localOnly]);
 const call=useCallback(async(fn:string,args:Record<string,unknown>={})=>{
   if(busyRef.current)return false;busyRef.current=true;setBusy(true);setError("");const version=++epoch.current;
   try{const data=await rpc<Online|null>(token,fn,args);if(version!==epoch.current)return false;
    if(data){setOnline(data);setMode(null);if(data.code!==code)void navigate({search:{room:data.code}});}
    else if(fn==="leave"||(fn==="delete"&&args["code"]===code)){setOnline(null);void navigate({search:{}});}
    if(fn==="delete"||fn==="leave")void refresh();return true;
   }catch(e){setError(e instanceof Error?e.message:"NETWORK");return false}
   finally{busyRef.current=false;setBusy(false)}
 },[token,code,navigate,refresh]);
 useEffect(()=>{if(mode||guest.localOnly)return;let stopped=false,polling=false;const poll=async()=>{if(stopped||polling||busyRef.current)return;polling=true;const version=epoch.current;
 try{if(code){let data:Online;try{data=await rpc<Online>(token,"state",{code})}catch(e){if(e instanceof Error&&e.message==="NOT_MEMBER")data=await rpc<Online>(token,"join",{code});else throw e}if(!stopped&&version===epoch.current&&!busyRef.current){setOnline(data);setError("")}}
 else{const data=await rpc<Lists>(token,"list");if(!stopped&&version===epoch.current&&!busyRef.current){setLists(data);setError("")}}}catch(e){if(!stopped&&version===epoch.current)setError(e instanceof Error?e.message:"NETWORK")}finally{polling=false}};
 void poll();const timer=setInterval(()=>void poll(),1200);return()=>{stopped=true;clearInterval(timer)}},[mode,code,token,guest.localOnly]);
 useEffect(()=>{if(!mode)return;const timer=setInterval(()=>setSaves(s=>{const l=s[mode];if(!l)return s;const next=tickCase(l.game,l.players);return next===l.game?s:{...s,[mode]:{...l,game:next}}}),250);return()=>clearInterval(timer)},[mode]);
 function back(){++epoch.current;setMode(null);setOnline(null);setError("");void navigate({search:{}})}
 function newLocal(kind:Mode,config?:DetectiveCreateSettings){
   const settings=config?.settings??defaultSettings(),name=config?.name??"Sandbox Detetives",names=[guest.nickname],pts:Player[]=[{id:guest.guest_id,name:guest.nickname,...guestPortrait(guest)}];
   for(let i=0;i<(kind==="sandbox"?2:(config?.easyBots??0)+(config?.hardBots??2));i++){const name=kind==="sandbox"?"Investigador "+(i+2):pickBotName(names);names.push(name);pts.push({id:"det-local-"+i,name,bot:kind!=="sandbox",hard:i>=(config?.easyBots??0)});}
   const next=newCase(pts,settings);save(kind,{name,players:pts,game:next,me:kind==="sandbox"?next.ids[next.turn]!:guest.guest_id});setMode(kind);setError("");setOnline(null);void navigate({search:{}});
 }
 async function action(a:Action){if(saved&&mode){try{
   const next=actCase(saved.game,saved.me,a);
   const revealedTo=a.type==="show"?saved.game.history.find(e=>e.seq===saved.game.pending?.guessSeq)?.id:undefined;
   const nextMe=mode==="sandbox"?(a.type==="guess"||a.type==="final"?saved.me:revealedTo??currentPlayer(next)??saved.me):saved.me;
   save(mode,{...saved,game:next,me:nextMe});setError("");return true;
 }catch(e){setError(e instanceof Error?e.message:"INVALID_ACTION");return false}}else if(live?.game)return call("action",{code:live.code,seq:live.game.seq,action:a});return false;}
 function rematch(){if(saved&&mode){const next=newCase(saved.players,saved.game.settings);save(mode,{...saved,game:next,me:mode==="sandbox"?next.ids[next.turn]!:guest.guest_id})}else if(live)void call(live.game?"rematch":"start",{code:live.code});}
 const members:RoomState["members"]=players.map(p=>({id:p.id,nickname:p.name,online:true,is_host:p.id===(live?.host??guest.guest_id),card_count:0,uno_called:false,bot:!!p.bot,spectator:false,...(p.avatar_index===undefined?{}:{avatar_index:p.avatar_index}),...(p.avatar_url===undefined?{}:{avatar_url:p.avatar_url}),...(p.online_stats?{online_stats:p.online_stats}:{}),...(p.wallet?{wallet:p.wallet}:{}),...(p.bot?{difficulty:p.hard===false?"easy":"hard"}:{})}));
 const waiting:RoomState|null=live&&!game?{me,server_now:new Date().toISOString(),room:{id:live.code,code:live.code,name:live.name,is_public:live.public,max_players:live.max,host_id:live.host,status:"waiting",rules:{repeat:false,sequence:false,nine:false,cut:false,stack:false},cards_enabled:DEFAULT_CARD_SETTINGS,initial_cards:0,winners_target:1,local_only:false},members,game:null}:null;
 const remove=async(c:string,name:string)=>{if(window.confirm("Excluir a sala "+name+"?"))await call("delete",{code:c})};
 const art=<div className="flex h-full items-center justify-center"><img src="/logo-detetives.webp" alt="Detetives" className="h-auto w-full object-contain drop-shadow-[0_12px_25px_rgba(0,0,0,.55)]" draggable={false}/></div>;
 return <RoomAvatarProvider members={members}><div className={"det-shell"+(game?" det-playing":"")}>
 <AppHeader game="detetives" onHome={back} manual={<Button variant="glass" size="iconLg" title="Manual" aria-label="Manual" onClick={()=>setManual(true)}><BookOpen/></Button>}>
   {saved&&<span className="hidden items-center gap-1 text-xs text-amber-200 sm:flex"><WifiOff className="size-4"/> {mode==="sandbox"?"Sandbox":"Offline"}</span>}
   {live&&<CopyInviteButton code={live.code} invitePath={"/detetives?room="+live.code} compact/>}
   {(code||saved)&&<LeaveButton inGame={!!game&&game.phase!=="finished"} onConfirm={()=>{if(live)void call("leave",{code:live.code});else back()}}/>}
 </AppHeader>
 {error&&<p role="alert" className="mx-auto my-2 max-w-6xl rounded-xl border border-amber-500/40 bg-[#392a16] p-3 text-sm">{ERR[error]??error}</p>}
 {game?<DetectiveTable game={game} players={players} me={me} busy={busy} act={action} host={!!saved||live?.host===me} onRematch={rematch} {...(mode==="sandbox"&&saved?{sandboxSwitch:(id:string)=>save("sandbox",{...saved,me:id})}:{})}/>:
 waiting&&live?<WaitingRoom state={waiting} busy={busy} onStart={rematch} onAddBot={d=>{void call("bot",{code:live.code,hard:d==="hard"})}} onRemoveBot={id=>{void call("bot",{code:live.code,remove:id})}} onUpdateSettings={async()=>{}} onUpdateWinners={async()=>{}} variant={{minPlayers:3,hideWinners:true,summary:`8 suspeitos · 8 armas · ${live.settings.locations.length} locais · mínimo de 3 jogadores`,invitePath:"/detetives?room="+live.code,settings:<Button variant="glass" onClick={()=>setEditing(live.settings)}><SlidersHorizontal className="size-4"/> Configurações avançadas</Button>}}/>:
 code?<div className="mx-auto max-w-md p-10 text-center"><p>Conectando à sala {code}…</p><Button variant="glass" className="mt-4" onClick={back}>Voltar</Button></div>:
 <main className="mx-auto max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10">
   <Link to="/" className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-white/75"><ArrowLeft className="size-4"/>Escolher outro jogo</Link>
   <LobbyHero variant="pro" sandboxTitle="Criar sala Sandbox (teste de investigação)" sandboxDescription="Teste o caso controlando os três investigadores." localHelp="Partidas offline e Sandbox ficam neste aparelho. No Sandbox, você controla os três investigadores." nickname={guest.nickname} art={art} onCreate={()=>setCreate(true)} onJoin={()=>{roomsRef.current?.scrollIntoView({behavior:"smooth"});codeRef.current?.focus({preventScroll:true})}} offlineSaved={!!saves.offline} sandboxSaved={!!saves.sandbox} onOffline={()=>saves.offline?setMode("offline"):setOfflineCreate(true)} onSandbox={()=>saves.sandbox?setMode("sandbox"):newLocal("sandbox")} onDeleteOffline={()=>save("offline",null)} onDeleteSandbox={()=>save("sandbox",null)} activeRoom={lists.mine[0]?.code??null} onResume={()=>{if(lists.mine[0])void call("join",{code:lists.mine[0].code})}} onlineDisabled={busy||!!guest.localOnly}/>
   <div ref={roomsRef} className="pro-rooms mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
     <LobbyRoomList rooms={lists.rooms.map(r=>({code:r.code,name:r.name,status:r.status,max_players:r.max,player_count:r.count,host_name:r.players.find(p=>p.id===r.host)?.name??"—",mine:r.host===guest.guest_id}))} recoverable={lists.mine.map(r=>({code:r.code,name:r.name,solo:r.players.filter(p=>!p.bot).length===1,recovery_until:null,player_count:r.count,mine:r.host===guest.guest_id}))} offline={!!guest.localOnly} refresh={refresh} onCreate={()=>setCreate(true)} onJoin={c=>void call("join",{code:c})} onDelete={remove} deleteAll={isDev} onDeleteRecoverable={r=>remove(r.code,r.name)} onlineDisabled={busy||!!guest.localOnly} art={<FileSearch className="size-12 text-amber-200/60"/>}/>
     <div className="lg:sticky lg:top-24 lg:self-start"><JoinByCode detective ref={codeRef} disabled={busy||!!guest.localOnly} onJoin={c=>void call("join",{code:c})}/></div>
   </div>
 </main>}
 <CreateRoomDialog open={create} onOpenChange={setCreate} detectiveCreate={async s=>{if(!await call("create",{name:s.name,max:s.max,public:s.isPublic,settings:s.settings}))throw Error("Não foi possível criar a sala")}}/>
 <CreateRoomDialog open={offlineCreate} onOpenChange={setOfflineCreate} offline detectiveCreate={async s=>newLocal("offline",s)}/>
 <Dialog open={!!editing} onOpenChange={v=>{if(!v)setEditing(null)}}><DialogContent className="glass-strong max-h-[90dvh] overflow-auto rounded-3xl"><DialogHeader><DialogTitle>Configurações avançadas</DialogTitle><DialogDescription>Edite antes do início da partida.</DialogDescription></DialogHeader>{editing&&<><DetectiveSettings settings={editing} onChange={setEditing}/><Button variant="hero" disabled={busy} onClick={()=>{try{const settings=normalizeSettings(editing);void call("settings",{code:live?.code,settings}).then(ok=>{if(ok)setEditing(null)})}catch{setError("INVALID_SETTINGS")}}}>Salvar alterações</Button></>}</DialogContent></Dialog>
 <Dialog open={manual} onOpenChange={setManual}><DialogContent className="glass-strong max-h-[90dvh] overflow-auto rounded-3xl"><DialogHeader><DialogTitle>Como jogar Detetives</DialogTitle><DialogDescription>Um jogo original de investigação e dedução.</DialogDescription></DialogHeader><ol className="list-decimal space-y-3 pl-5 text-sm"><li>Descubra o suspeito, a arma e o local de um caso fictício. Todos começam na entrada, fora dos locais.</li><li>Escolha um local no mapa e jogue o dado: 1 ou 2 perde a vez; 3 a 6 permite entrar. Após falhar, você pode se deslocar sem dado na próxima vez. Se já estiver em um local, pode permanecer nele sem jogar o dado.</li><li>No início, uma carta de cada categoria fica em segredo. As demais são embaralhadas juntas e divididas igualmente. As cartas que sobrarem ficam públicas em Pistas.</li><li>Faça um palpite escolhendo somente suspeito e arma. O local é aquele em que você está. A partir do jogador à sua esquerda, o primeiro que possuir uma carta do palpite mostra apenas uma, em particular, para você. A aba Pistas acompanha cada jogador consultado. Quem tiver carta correspondente deve escolher e confirmar a revelação; quem não tiver é pulado automaticamente. Se ninguém tiver, todos são avisados. Palpites comuns não encerram a partida.</li><li>Quando tiver certeza, selecione suspeito e arma e toque em Dar palpite final no mapa; o local é automático. Confirme apenas se estiver seguro: acertar vence, errar elimina você sem revelar a solução. Os outros continuam; as cartas de eliminados são consultadas automaticamente. O último investigador sobrevivente vence por eliminação.</li><li>Veja suas cartas, as cartas públicas e as pistas que recebeu em Pistas. A mais recente fica destacada. O histórico guarda os palpites. Use o caderno para riscar possibilidades. Humanos não têm limite de tempo; os bots jogam em até cerca de 10 segundos.</li></ol></DialogContent></Dialog>
 </div></RoomAvatarProvider>
}
