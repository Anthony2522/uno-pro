import {toast} from "sonner";
import {useEffect,useState,type ReactNode} from "react";
import {MercyCommonEffects} from "./MercyCommonEffects";
import { MercyThunder, MercyCurseRelease, MercyEventOverlay, MercySwapAnimation } from "./MercyEffects";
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
export {MercyRulesFields} from "./MercyRulesFields";
type Pick={card:string;double:boolean};
export function MercyTable({game,players,me,act,busy,online=false,sandbox=false,sandboxSwitch,sandboxControls}:{game:View;players:MercyParticipant[];me:string;act:(a:Action)=>void;busy:boolean;online?:boolean;sandbox?:boolean;sandboxSwitch?:((id:string)=>void)|undefined;sandboxControls?:ReactNode}){
  const {language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const [now,setNow]=useState(Date.now()),[double,setDouble]=useState(false),[pick,setPick]=useState<Pick|null>(null),[confirm,setConfirm]=useState(false),[swapTargets,setSwapTargets]=useState<string[]>([]);
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(id)},[]);
  const mine=game.turn===me&&game.phase==="turn"&&now>=(game.dealEndsAt??0)&&!game.out.includes(me)&&!game.winners.includes(me),alive=game.ids.includes(me)&&!game.out.includes(me)&&!game.winners.includes(me);
  const choosingSeven=game.phase==="seven-choice"&&game.turn===me&&game.sevenCount>0;
  useEffect(()=>{if(!choosingSeven)setSwapTargets([]);},[choosingSeven]);
  const curseChoices=game.hand.filter(c=>attack(c)>0&&!c.includes("~"));
  const canDouble=mine&&game.rules.coins&&game.coins.noMercy&&curseChoices.length>0&&!game.combo;
  useEffect(()=>{if(!canDouble)setDouble(false);if(game.phase!=="turn"){setPick(null);setConfirm(false);}},[canDouble,game.phase]);
  const go=(card:string,boost:boolean,color?:Color,target?:string)=>{
    const a:Action={type:"play",card,double:boost,...(color?{color}:{}),...(target?{target}:{})};setDouble(false);setPick(null);act(a);
  };
  const choose=(card:string)=>{if(!colorOf(card))setPick({card,double:false});else go(card,false);};
  const count=game.counts[me]??0;
  const canCatch=(id:string)=>alive&&game.phase==="turn"&&!game.out.includes(id)&&!game.winners.includes(id)&&id!==me&&game.counts[id]===1&&!game.uno[id]&&now-(game.unoSince[id]??now)>=4000;
  const legalCards=new Set(game.hand.filter((_,i)=>game.legal[i]));
  const catchTarget=game.ids.find(canCatch);
  // Adapt the authoritative No Mercy view to the original UNO Pro presentation.
  // Never run UNO Pro rule validation or send UNO Pro RPCs for this mode.
  // Keep the eliminated avatar only for its existing departure animation.
  const displayedIds=game.ids.filter(id=>!game.winners.includes(id)&&(!game.out.includes(id)||(game.phase==="animation"&&game.event?.type==="eliminated"&&game.event.id===id)));
  const state:RoomState={me,server_now:new Date(now).toISOString(),room:{id:"mercy",code:"mercy",name:"UNO No Mercy",is_public:false,max_players:game.ids.length,host_id:me,status:"playing",rules:{...game.rules,stack:true},cards_enabled:DEFAULT_CARD_SETTINGS,initial_cards:7,winners_target:game.winnersTarget,local_only:!online,sandbox},members:players.map(p=>({id:p.id,nickname:p.name,online:true,is_host:false,card_count:game.counts[p.id]??0,uno_called:!!game.uno[p.id],bot:!!p.bot,spectator:!displayedIds.includes(p.id),...(p.online_stats?{online_stats:p.online_stats}:{}),...(p.wallet?{wallet:p.wallet}:{})})),game:{
    status:game.phase==="finished"?"finished":"playing",top_card:game.top,current_color:game.color,direction:game.direction===-1?-1:1,current_player:game.phase==="turn"?game.turn:null,turn_order:displayedIds,draw_count:game.deckCount,discard_count:1,has_drawn:false,drawn_card:null,winner_id:game.winner,last_action:null,round:1,seq:game.seq,turn_started_at:new Date(game.deadline-20000).toISOString(),deal_ends_at:game.dealEndsAt?new Date(game.dealEndsAt).toISOString():null,my_hand:displayedIds.includes(me)?game.hand:[],pending_uncounterable:false,effects:game.effects??[],last_draw:null,turn_cards:game.combo?[game.top]:[],pending_draw:game.debt,pending_draw_deadline:game.debt?new Date(game.deadline).toISOString():null,can_catch_uno:!!catchTarget,nine:game.nine?{...game.nine,deadline:new Date(game.nine.deadline).toISOString()}:null,
    card_moves:game.cardMoves??[],draw_moves:game.drawMoves??[],
    can_answer_draw:game.debt>0?game.hand.some((_,i)=>game.legal[i]||game.doubleLegal[i]):true
  }};
  const noop=()=>{};
  const actions:GameActions={play:choose,draw:()=>act({type:"draw"}),end:()=>act({type:"end"}),accept:()=>act({type:"draw"}),pressNine:()=>act({type:"nine"}),uno:()=>act({type:"uno"}),catchUno:()=>{if(catchTarget)act({type:"catch",target:catchTarget});},negate:noop,chooseDetectiveTarget:noop,resolveDetective:noop,resolveWildColor:noop,acceptSkip:noop,sandboxSwitch};
  const variant:TableVariant={
    Card:game.rules.swapHands?MercySwapFace:MercyFace,Back:MercyBack,label:cardName,rank:c=>/^\d$/.test(symbol(c))?Number(symbol(c)):20+attack(c),
    canPlay:c=>legalCards.has(c),canDraw:mine&&!game.combo&&!game.debt,canEnd:mine&&game.combo,canUno:alive&&game.phase==="turn"&&count===1&&!game.uno[me],counter:c=>legalCards.has(c)&&attack(c)>0,
    handGuide:trigger=><MercyHandGuide cards={game.hand} trigger={trigger} swapHands={!!game.rules.swapHands}/>,

    portraitClass:id=>game.out.includes(id)?"mercy-ghost":game.revived.includes(id)?"mercy-halo":"",
    portrait:id=>portrait(players.find(p=>p.id===id),id),
    seatTokens:id=>game.rules.coins?<><span data-mercy-token="mercy" className="mercy-seat-token mercy-seat-token-left" data-available={!!game.publicCoins?.[id]?.mercy} title={game.publicCoins?.[id]?.mercy?t("Mercy disponível","Mercy available"):t("Mercy usada","Mercy used")}><MercyToken/></span><span data-mercy-token="no-mercy" className="mercy-seat-token mercy-seat-token-right" data-available={!!game.publicCoins?.[id]?.noMercy} title={game.publicCoins?.[id]?.noMercy?t("No Mercy disponível","No Mercy available"):t("No Mercy usada","No Mercy used")}><MercyToken dark/></span></>:null,
    seatExtra:id=>game.out.includes(id)?<Skull className="size-3"/>:game.uno[id]&&game.counts[id]===1?<span className="text-yellow-300">UNO!</span>:null,
    powerControls:<>{game.rules.coins&&alive&&<div className="mercy-power-toolbar" aria-label={t("Fichas de poder","Power tokens")}>
        <button type="button" className="mercy-power mercy-power-renew" data-used={!game.coins.mercy} disabled={game.coins.mercy&&(!mine||game.combo||busy)} onClick={()=>game.coins.mercy?setConfirm(true):toast.info(t("Você já usou a ficha Mercy nesta partida.","You already used the Mercy token this match."),{duration:2200})}><span className="size-7"><MercyToken/></span><span className="text-left"><strong className="block">Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.mercy?t("7 cartas novas","7 new cards"):t("Usada","Used")}</span></span></button>
        <button type="button" className="mercy-power mercy-power-attack" data-used={!game.coins.noMercy} disabled={game.coins.noMercy&&(!canDouble||busy)} onClick={()=>game.coins.noMercy?setDouble(v=>!v):toast.info(t("Você já usou a ficha No Mercy nesta partida.","You already used the No Mercy token this match."),{duration:2200})} aria-pressed={double}><span className="text-right"><strong className="block">No Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.noMercy?t("Dobrar ataque","Double attack"):t("Usada","Used")}</span></span><span className="size-7"><MercyToken dark/></span></button>
      </div>}
</>,
    spectatorNotice:game.winners.includes(me)?t(`Você conquistou o ${game.winners.indexOf(me)+1}º lugar! Aguarde os próximos vencedores.`,`You earned place ${game.winners.indexOf(me)+1}! Wait for the next winners.`):undefined,
    sandboxControls,minimum:game.minimum,frozen:game.phase!=="turn"||!alive,sandbox,
    discardEffect:card=>card.includes("~")?<MercyCurseRelease/>:null,
    thunderEffect:(seed,card)=><MercyThunder seed={seed} card={card}/>,
    overlay:<><MercyCommonEffects effects={state.game?.effects??[]} members={state.members} clock={now}/><Dialog open={confirm} onOpenChange={setConfirm}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Tem certeza de que merece misericórdia?","Are you sure you deserve mercy?")}</DialogTitle><DialogDescription>{t("Sua mão será descartada e você receberá 7 cartas novas. Uso único.","Discard your hand and draw seven new cards. Single use.")}</DialogDescription></DialogHeader><span className="mx-auto size-24"><MercyToken/></span><div className="grid grid-cols-2 gap-3"><button className={secondary+" opacity-60"} disabled={busy||!mine} onClick={()=>{setConfirm(false);act({type:"mercy"});}}>{t("Sim","Yes")}</button><button className={primary} onClick={()=>setConfirm(false)}>{t("Não","No")}</button></div></DialogContent></Dialog>
    <Dialog open={double&&canDouble} onOpenChange={setDouble}><DialogContent className="mercy-theme glass-strong max-w-md rounded-3xl mercy-curse-picker">
      <DialogHeader><DialogTitle className="mercy-curse-picker-title">{t("Escolha a carta que será amaldiçoada","Choose the card to curse")}</DialogTitle><DialogDescription>{t("Dobre o ataque de uma única carta. Ela permanece na sua mão até você decidir jogá-la.","Double one attack card. It stays in your hand until you decide to play it.")}</DialogDescription></DialogHeader>
      <div className="mercy-curse-options">{[...new Set(curseChoices)].map(c=><button type="button" className="mercy-curse-option" key={c} disabled={busy||!canDouble} aria-label={t("Amaldiçoar ","Curse ")+cardName(c)} onClick={()=>{setDouble(false);act({type:"curse",card:c});}}><MercyCard card={c}/><span>+{attack(c)} → <strong>+{attack(c)*2}</strong></span></button>)}</div>
      <button className={secondary} onClick={()=>setDouble(false)}>{t("Cancelar","Cancel")}</button>
    </DialogContent></Dialog>
    <ColorPicker open={!!pick} onPick={c=>{if(pick)go(pick.card,pick.double,c)}} onClose={()=>setPick(null)} themeClass="mercy-theme"/>
    <Dialog open={choosingSeven} onOpenChange={()=>{}}><DialogContent onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()} className="mercy-theme glass-strong max-w-sm rounded-3xl [&>button:last-child]:hidden">
      <DialogHeader><DialogTitle>{t("Com quem trocar sua mão?","Whose hand do you want to swap with?")}</DialogTitle><DialogDescription>{t("Escolha o alvo de cada sete, na ordem em que foi jogado. As trocas só acontecem depois da confirmação.","Choose one target per seven, in play order. Hands move only after confirmation.")}</DialogDescription></DialogHeader>
      <div className="flex items-center justify-center gap-3"><MercyCard card={game.top} swapHands={!!game.rules.swapHands}/><span className="text-sm font-semibold tabular-nums">{Math.min(swapTargets.length+1,game.sevenCount)} / {game.sevenCount}</span></div>
      <div className="grid max-h-[40dvh] gap-2 overflow-y-auto">{game.ids.filter(id=>id!==me&&!game.out.includes(id)&&!game.winners.includes(id)).map(id=><button key={id} className={secondary+" justify-start"} disabled={busy||swapTargets.length>=game.sevenCount} onClick={()=>setSwapTargets(prev=>[...prev,id])}><PlayerAvatar id={id} name={nameOf(players,id)} portrait={portrait(players.find(p=>p.id===id),id)} size="sm"/>{nameOf(players,id)} · {game.counts[id]} {t("cartas","cards")}</button>)}</div>
      {swapTargets.length>0&&<p className="text-xs text-muted-foreground">{swapTargets.map(id=>nameOf(players,id)).join(" → ")}</p>}
      <div className="grid grid-cols-2 gap-2"><button className={secondary} disabled={!swapTargets.length||busy} onClick={()=>setSwapTargets(prev=>prev.slice(0,-1))}>{t("Desfazer escolha","Undo choice")}</button><button className={primary} disabled={busy||swapTargets.length!==game.sevenCount||swapTargets.some(id=>game.out.includes(id)||game.winners.includes(id))} onClick={()=>act({type:"swap_targets",targets:swapTargets})}>{t("Confirmar troca","Confirm swap")}</button></div>
    </DialogContent></Dialog>
    {game.event?.type==="swap"?<MercySwapAnimation key={game.event.at} event={game.event} me={me}/>:game.event&&<MercyEventOverlay key={game.event.at+":"+game.phase} event={game.event} choice={game.phase==="mercy-choice"} name={nameOf(players,game.event.id)} portrait={portrait(players.find(p=>p.id===game.event?.id),game.event.id)} me={me} out={game.out} act={act} busy={busy} now={now}/>}
  </>
  };
  return <GameTable state={state} busy={busy} actions={actions} variant={variant}/>;
}
function MercySwapFace(props:Parameters<typeof MercyFace>[0]){return <MercyCard {...props} swapHands/>;}
function MercyFace({card,className,size}:{card:string;className?:string|undefined;size?:"xs"|"sm"|"md"|"lg"|undefined}){return <MercyCard card={card} {...(className?{className}:{})} {...(size?{size}:{})}/>;}

export const SANDBOX_CARDS=[...new Set(deck())];
