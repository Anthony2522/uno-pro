import {useEffect,useState,type ReactNode} from "react";
import {MercyCommonEffects} from "./MercyCommonEffects";
import { MercyDischarge, MercyEventOverlay, MercySwapAnimation } from "./MercyEffects";
import {GameTable,type GameActions,type TableVariant} from "@/components/uno/GameTable";
import type {RoomState} from "@/lib/uno/api";
import {DEFAULT_CARD_SETTINGS} from "@/lib/uno/cardSettings";
import {Skull} from "lucide-react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {MercyHandGuide} from "./MercyManual";
export {MercyManual} from "./MercyManual";
import {ColorPicker} from "@/components/uno/ColorPicker";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {useLanguage} from "@/lib/uno/i18n";
import type {OnlineStats,Wallet} from "@/lib/uno/api";
import {preferredAvatar} from "../../../server/avatars.js";
import {colorOf,symbol,attack,deck,type Action,type Color,type MercyPlayer,type View,type MercyRules} from "../../../server/noMercy.js";
import {MercyCard,MercyBack,MercyToken,cardName} from "./MercyCard";
export type MercyParticipant=MercyPlayer&{online_stats?:OnlineStats;wallet?:Wallet;spectator?:boolean};
const secondary="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed";
const primary=secondary+" mercy-primary !border-red-400/30";
const portrait=(p:MercyParticipant|undefined,id:string)=>({avatar_index:p?.avatar_index??preferredAvatar(id),avatar_url:p?.avatar_url??null});
const nameOf=(players:MercyParticipant[],id:string|null)=>players.find(p=>p.id===id)?.name??"Jogador";
export function MercyRulesFields({rules,onChange}:{rules:MercyRules;onChange:(r:MercyRules)=>void}){
  const {language}=useLanguage(),en=language==="en";
  const labels:[keyof MercyRules,string,string][]=[["repeat","Cartas repetidas","Repeated cards"],["sequence","Sequência numérica","Number sequences"],["nine","Regra do 9","Nine rule"],["cut","Corte","Jump-in"],["coins","Fichas Mercy / No Mercy","Mercy / No Mercy tokens"]];
  return <div className="grid gap-2">{labels.map(([key,pt,eng])=><label key={key} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 p-3 text-sm"><span>{en?eng:pt}</span><input type="checkbox" checked={rules[key]} onChange={e=>onChange({...rules,[key]:e.target.checked})} className="size-5 accent-red-500"/></label>)}</div>;
}
type Pick={card:string;double:boolean};
export function MercyTable({game,players,me,act,busy,online=false,sandbox=false,sandboxSwitch,sandboxControls}:{game:View;players:MercyParticipant[];me:string;act:(a:Action)=>void;busy:boolean;online?:boolean;sandbox?:boolean;sandboxSwitch?:((id:string)=>void)|undefined;sandboxControls?:ReactNode}){
  const {language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const [now,setNow]=useState(Date.now()),[double,setDouble]=useState(false),[pick,setPick]=useState<Pick|null>(null),[confirm,setConfirm]=useState(false);
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(id)},[]);
  const mine=game.turn===me&&game.phase==="turn"&&now>=(game.dealEndsAt??0)&&!game.out.includes(me),alive=game.ids.includes(me)&&!game.out.includes(me);
  const canDouble=mine&&game.coins.noMercy&&game.doubleLegal.some(Boolean)&&!game.combo;
  useEffect(()=>{if(!canDouble)setDouble(false);if(game.phase!=="turn"){setPick(null);setConfirm(false);}},[canDouble,game.phase]);
  const go=(card:string,boost:boolean,color?:Color,target?:string)=>{
    const a:Action={type:"play",card,double:boost,...(color?{color}:{}),...(target?{target}:{})};setDouble(false);setPick(null);act(a);
  };
  const choose=(card:string)=>{if(!colorOf(card)||symbol(card)==="7")setPick({card,double});else go(card,double);};
  const count=game.counts[me]??0;
  const canCatch=(id:string)=>alive&&game.phase==="turn"&&!game.out.includes(id)&&id!==me&&game.counts[id]===1&&!game.uno[id]&&now-(game.unoSince[id]??now)>=4000;
  const legalCards=new Set(game.hand.filter((_,i)=>double?game.doubleLegal[i]:game.legal[i]));
  const catchTarget=game.ids.find(canCatch);
  // Adapt the authoritative No Mercy view to the original UNO Pro presentation.
  // Never run UNO Pro rule validation or send UNO Pro RPCs for this mode.
  // Keep the eliminated avatar only for its existing departure animation.
  const displayedIds=game.ids.filter(id=>!game.out.includes(id)||(game.phase==="animation"&&game.event?.type==="eliminated"&&game.event.id===id));
  const state:RoomState={me,server_now:new Date(now).toISOString(),room:{id:"mercy",code:"mercy",name:"UNO No Mercy",is_public:false,max_players:game.ids.length,host_id:me,status:"playing",rules:{...game.rules,stack:true},cards_enabled:DEFAULT_CARD_SETTINGS,initial_cards:7,winners_target:1,local_only:!online,sandbox},members:players.map(p=>({id:p.id,nickname:p.name,online:true,is_host:false,card_count:game.counts[p.id]??0,uno_called:!!game.uno[p.id],bot:!!p.bot,spectator:!displayedIds.includes(p.id),...(p.online_stats?{online_stats:p.online_stats}:{}),...(p.wallet?{wallet:p.wallet}:{})})),game:{
    status:game.phase==="finished"?"finished":"playing",top_card:game.top,current_color:game.color,direction:game.direction===-1?-1:1,current_player:game.phase==="turn"?game.turn:null,turn_order:displayedIds,draw_count:game.deckCount,discard_count:1,has_drawn:false,drawn_card:null,winner_id:game.winner,last_action:null,round:1,seq:game.seq,turn_started_at:new Date(game.deadline-20000).toISOString(),deal_ends_at:game.dealEndsAt?new Date(game.dealEndsAt).toISOString():null,my_hand:displayedIds.includes(me)?game.hand:[],pending_uncounterable:false,effects:game.effects??[],last_draw:null,turn_cards:game.combo?[game.top]:[],pending_draw:game.debt,pending_draw_deadline:game.debt?new Date(game.deadline).toISOString():null,can_catch_uno:!!catchTarget,nine:game.nine?{...game.nine,deadline:new Date(game.nine.deadline).toISOString()}:null,
    card_moves:game.cardMoves??[],draw_moves:game.drawMoves??[],
    can_answer_draw:game.debt>0?game.hand.some((_,i)=>game.legal[i]||game.doubleLegal[i]):true
  }};
  const noop=()=>{};
  const actions:GameActions={play:choose,draw:()=>act({type:"draw"}),end:()=>act({type:"end"}),accept:()=>act({type:"draw"}),pressNine:()=>act({type:"nine"}),uno:()=>act({type:"uno"}),catchUno:()=>{if(catchTarget)act({type:"catch",target:catchTarget});},negate:noop,chooseDetectiveTarget:noop,resolveDetective:noop,resolveWildColor:noop,acceptSkip:noop,sandboxSwitch};
  const variant:TableVariant={
    Card:MercyFace,Back:MercyBack,label:cardName,rank:c=>/^\d$/.test(symbol(c))?Number(symbol(c)):20+attack(c),
    handFace:c=>double&&legalCards.has(c)?c+"~"+attack(c)*2:c,canPlay:c=>legalCards.has(c),canDraw:mine&&!game.combo&&!game.debt,canEnd:mine&&game.combo,canUno:alive&&game.phase==="turn"&&count===1&&!game.uno[me],counter:c=>legalCards.has(c)&&attack(c)>0,
    handGuide:trigger=><MercyHandGuide cards={game.hand} trigger={trigger}/>,

    portraitClass:id=>game.out.includes(id)?"mercy-ghost":game.revived.includes(id)?"mercy-halo":"",
    portrait:id=>portrait(players.find(p=>p.id===id),id),
    seatTokens:id=>game.rules.coins?<><span data-mercy-token="mercy" className="mercy-seat-token mercy-seat-token-left" data-available={!!game.publicCoins?.[id]?.mercy} title={game.publicCoins?.[id]?.mercy?t("Mercy disponível","Mercy available"):t("Mercy usada","Mercy used")}><MercyToken/></span><span data-mercy-token="no-mercy" className="mercy-seat-token mercy-seat-token-right" data-available={!!game.publicCoins?.[id]?.noMercy} title={game.publicCoins?.[id]?.noMercy?t("No Mercy disponível","No Mercy available"):t("No Mercy usada","No Mercy used")}><MercyToken dark/></span></>:null,
    seatExtra:id=>game.out.includes(id)?<Skull className="size-3"/>:game.uno[id]&&game.counts[id]===1?<span className="text-yellow-300">UNO!</span>:null,
    powerControls:<>{game.rules.coins&&alive&&<div className="mercy-power-toolbar" aria-label={t("Fichas de poder","Power tokens")}>
        <button type="button" className="mercy-power mercy-power-renew" disabled={!mine||!game.coins.mercy||game.combo||busy} onClick={()=>setConfirm(true)}><span className="size-7"><MercyToken/></span><span className="text-left"><strong className="block">Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.mercy?t("7 cartas novas","7 new cards"):t("Usada","Used")}</span></span></button>
        <button type="button" className="mercy-power mercy-power-attack" disabled={!canDouble||busy} onClick={()=>setDouble(v=>!v)} aria-pressed={double}><span className="text-right"><strong className="block">No Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.noMercy?t("Dobrar ataque","Double attack"):t("Usada","Used")}</span></span><span className="size-7"><MercyToken dark/></span></button>
      </div>}
      {double&&<p role="status" className="mercy-arm-prompt">{t("Quer dobrar o poder de ataque de qual carta?","Which attack card do you want to double?")}</p>}</>,
    sandboxControls,minimum:game.minimum,frozen:game.phase!=="turn"||!alive,sandbox,
    discardEffect:card=><MercyDischarge card={card}/>,
    overlay:<><MercyCommonEffects effects={state.game?.effects??[]} members={state.members} clock={now}/><Dialog open={confirm} onOpenChange={setConfirm}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Tem certeza de que merece misericórdia?","Are you sure you deserve mercy?")}</DialogTitle><DialogDescription>{t("Sua mão será descartada e você receberá 7 cartas novas. Uso único.","Discard your hand and draw seven new cards. Single use.")}</DialogDescription></DialogHeader><span className="mx-auto size-24"><MercyToken/></span><div className="grid grid-cols-2 gap-3"><button className={secondary+" opacity-60"} disabled={busy||!mine} onClick={()=>{setConfirm(false);act({type:"mercy"});}}>{t("Sim","Yes")}</button><button className={primary} onClick={()=>setConfirm(false)}>{t("Não","No")}</button></div></DialogContent></Dialog>
    <ColorPicker open={!!pick&&symbol(pick.card)!=="7"} onPick={c=>{if(pick)go(pick.card,pick.double,c)}} onClose={()=>setPick(null)} themeClass="mercy-theme"/>
    <Dialog open={!!pick&&symbol(pick.card)==="7"} onOpenChange={v=>{if(!v)setPick(null)}}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{pick&&symbol(pick.card)==="7"?t("Com quem trocar sua mão?","Whose hand do you want to swap with?"):t("Escolha a cor","Choose the color")}</DialogTitle><DialogDescription>{pick?cardName(pick.card):""}</DialogDescription></DialogHeader>
      {pick&&<div className="flex justify-center"><MercyCard card={pick.card} doubled={pick.double}/></div>}
      {pick&&<div className="grid max-h-[45dvh] gap-2 overflow-y-auto">{game.ids.filter(id=>id!==me&&!game.out.includes(id)).map(id=><button key={id} className={secondary+" justify-start"} onClick={()=>go(pick.card,pick.double,undefined,id)}><PlayerAvatar id={id} name={nameOf(players,id)} portrait={portrait(players.find(p=>p.id===id),id)} size="sm"/>{nameOf(players,id)} · {game.counts[id]} {t("cartas","cards")}</button>)}</div>}
    </DialogContent></Dialog>
    {game.event?.type==="swap"?<MercySwapAnimation key={game.event.at} event={game.event} me={me}/>:game.event&&<MercyEventOverlay key={game.event.at+":"+game.phase} event={game.event} choice={game.phase==="mercy-choice"} name={nameOf(players,game.event.id)} portrait={portrait(players.find(p=>p.id===game.event?.id),game.event.id)} me={me} out={game.out} act={act} busy={busy} now={now}/>}
  </>
  };
  return <GameTable state={state} busy={busy} actions={actions} variant={variant}/>;
}
function MercyFace({card,className,size}:{card:string;className?:string|undefined;size?:"xs"|"sm"|"md"|"lg"|undefined}){return <MercyCard card={card} {...(className?{className}:{})} {...(size?{size}:{})}/>;}

export const SANDBOX_CARDS=[...new Set(deck())];
