import {useEffect,useState,type ReactNode} from "react";
import {GameTable,type GameActions,type TableVariant} from "@/components/uno/GameTable";
import type {RoomState} from "@/lib/uno/api";
import {DEFAULT_CARD_SETTINGS} from "@/lib/uno/cardSettings";
import {ColorPicker} from "@/components/uno/ColorPicker";
import {cn} from "@/lib/utils";
import {ArrowLeft,ArrowRight,ArrowLeftRight,Crown,Skull,HelpCircle,Settings2,BookOpen,Megaphone,ShieldAlert} from "lucide-react";
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription,DialogTrigger} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {PlayerAvatar,galleryAvatar} from "@/components/uno/PlayerAvatar";
import {PlayerStatsButton} from "@/components/uno/PlayerStats";
import {useLanguage} from "@/lib/uno/i18n";
import type {OnlineStats,Wallet} from "@/lib/uno/api";
import {preferredAvatar} from "../../../server/avatars.js";
import {COLORS,colorOf,symbol,attack,deck,type Action,type Color,type MercyPlayer,type View,type MercyRules} from "../../../server/noMercy.js";
import {MercyCard,MercyBack,MercyToken,MERCY_COLORS,cardName} from "./MercyCard";
export type MercyParticipant=MercyPlayer&{online_stats?:OnlineStats;wallet?:Wallet;spectator?:boolean};
const secondary="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm font-semibold text-white transition hover:bg-white/10 disabled:opacity-35 disabled:cursor-not-allowed";
const primary=secondary+" mercy-primary !border-red-400/30";
const portrait=(p:MercyParticipant|undefined,id:string)=>({avatar_index:p?.avatar_index??preferredAvatar(id),avatar_url:p?.avatar_url??null});
const nameOf=(players:MercyParticipant[],id:string|null)=>players.find(p=>p.id===id)?.name??"Jogador";
const colorLabels:Record<Color,[string,string]>={r:["Vermelho","Red"],y:["Amarelo","Yellow"],g:["Verde","Green"],b:["Azul","Blue"]};
export function MercyRulesFields({rules,onChange}:{rules:MercyRules;onChange:(r:MercyRules)=>void}){
  const {language}=useLanguage(),en=language==="en";
  const labels:[keyof MercyRules,string,string][]=[["repeat","Cartas repetidas","Repeated cards"],["sequence","Sequência numérica","Number sequences"],["nine","Regra do 9","Nine rule"],["cut","Corte","Jump-in"],["coins","Fichas Mercy / No Mercy","Mercy / No Mercy tokens"]];
  return <div className="grid gap-2">{labels.map(([key,pt,eng])=><label key={key} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 p-3 text-sm"><span>{en?eng:pt}</span><input type="checkbox" checked={rules[key]} onChange={e=>onChange({...rules,[key]:e.target.checked})} className="size-5 accent-red-500"/></label>)}</div>;
}
export function MercyManual(){
  const {language}=useLanguage(),en=language==="en";
  return <Dialog><DialogTrigger asChild><Button variant="glass" size="iconLg" aria-label={en?"How to play":"Como jogar"}><HelpCircle/></Button></DialogTrigger>
    <DialogContent className="mercy-theme glass-strong max-h-[90dvh] max-w-lg overflow-y-auto rounded-3xl">
      <DialogHeader><DialogTitle>UNO No Mercy</DialogTitle><DialogDescription>{en?"Custom rules · 223 cards":"Regras personalizadas · 223 cartas"}</DialogDescription></DialogHeader>
      <div className="space-y-4 text-sm">
        <p>{en?"2–20 players, seven cards each. Match color, number or symbol. Draw as many as needed; play a card to finish your turn. Say UNO with one card. Win by emptying your hand or being the last survivor.":"2 a 20 jogadores, 7 cartas iniciais. Combine cor, número ou símbolo. Compre quantas cartas quiser, mas precisa jogar para passar a vez. Anuncie UNO com uma carta. Vence quem ficar sem cartas ou for o último sobrevivente."}</p>
        <p className="rounded-xl border border-red-500/40 bg-red-950/50 p-3 font-semibold">{en?"25 or more cards = elimination. Stack draw cards of equal or greater power, regardless of color.":"25 ou mais cartas = eliminação. Rebata cartas de compra com valor igual ou maior, independentemente da cor."}</p>
        <div className="grid grid-cols-2 gap-2">{[["r7","Troque sua mão com quem escolher.","Swap hands with a chosen player."],["b0","Todos passam a mão no sentido da partida.","Rotate hands in play direction."],["gA","Descarte todas as cartas da cor, sem efeitos.","Discard all cards of that color, without effects."],["rX","Pule todos e jogue novamente.","Skip everyone and play again."],["rR2","Inverte e soma 2 à compra.","Reverse and add 2."],["WR4","Inverte e soma 4 à compra.","Reverse and add 4."],["W6","Some 6 à penalidade.","Add 6 to the penalty."],["W8","Some 8 à penalidade.","Add 8 to the penalty."],["W10","Some 10 à penalidade.","Add 10 to the penalty."],["WA","Escolha a cor para descartar tudo.","Choose a color to discard."],["WS","Todos ficam com 24 cartas.","Everyone draws up to 24 cards."],["W","Escolha a cor.","Choose the color."]].map(([card,pt,eng])=><div key={card} className="flex items-center gap-2 rounded-xl border border-white/10 bg-black/30 p-2"><MercyCard card={card!} small/><p>{en?eng:pt}</p></div>)}</div>
        <div className="rounded-xl border border-red-800/60 p-3"><div className="flex items-center gap-2"><span className="size-12"><MercyToken/></span><strong>Mercy</strong></div><p>{en?"Once per game: replace your hand with seven cards, on your turn or to return after elimination.":"Uma vez por partida: troque sua mão por 7 cartas, no seu turno ou para ressuscitar após a eliminação."}</p></div>
        <div className="rounded-xl border border-red-800/60 p-3"><div className="flex items-center gap-2"><span className="size-12"><MercyToken dark/></span><strong>No Mercy</strong></div><p>{en?"Once per game: double one draw card, not the accumulated debt. Its new value can counter a larger attack.":"Uma vez por partida: dobre o valor de uma carta de compra, não a dívida acumulada. O novo valor pode rebater um ataque maior."}</p></div>
        <p className="text-white/65">{en?"Repeated cards and sequences are enabled by default. Nine and jump-in are optional. Tokens can also be disabled in room settings.":"Repetidas e sequências vêm ativadas. Regra do 9 e corte são opcionais. O anfitrião também pode desativar as fichas."}</p>
      </div>
    </DialogContent>
  </Dialog>;
}
type Pick={card:string;double:boolean};
export function MercyTable({game,players,me,act,busy,canRematch,onRematch,onBack,online=false,sandbox=false,sandboxSwitch,sandboxControls}:{game:View;players:MercyParticipant[];me:string;act:(a:Action)=>void;busy:boolean;canRematch:boolean;onRematch:()=>void;onBack:()=>void;online?:boolean;sandbox?:boolean;sandboxSwitch?:((id:string)=>void)|undefined;sandboxControls?:ReactNode}){
  const {language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const [now,setNow]=useState(Date.now()),[double,setDouble]=useState(false),[pick,setPick]=useState<Pick|null>(null),[confirm,setConfirm]=useState(false);
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(id)},[]);
  const mine=game.turn===me&&game.phase==="turn"&&!game.out.includes(me),alive=game.ids.includes(me)&&!game.out.includes(me);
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
  const state:RoomState={me,server_now:new Date(now).toISOString(),room:{id:"mercy",code:"mercy",name:"UNO No Mercy",is_public:false,max_players:game.ids.length,host_id:me,status:"playing",rules:{...game.rules,stack:true},cards_enabled:DEFAULT_CARD_SETTINGS,initial_cards:7,winners_target:1,local_only:!online,sandbox},members:players.map(p=>({id:p.id,nickname:p.name,online:true,is_host:false,card_count:game.counts[p.id]??0,uno_called:!!game.uno[p.id],bot:!!p.bot,spectator:!game.ids.includes(p.id),...(p.online_stats?{online_stats:p.online_stats}:{}),...(p.wallet?{wallet:p.wallet}:{})})),game:{
    status:game.phase==="finished"?"finished":"playing",top_card:game.top,current_color:game.color,direction:game.direction===-1?-1:1,current_player:game.phase==="turn"?game.turn:null,turn_order:game.ids,draw_count:game.deckCount,discard_count:1,has_drawn:false,drawn_card:null,winner_id:game.winner,last_action:null,round:1,seq:game.seq,turn_started_at:new Date(game.deadline-20000).toISOString(),my_hand:game.hand,pending_uncounterable:false,effects:[],last_draw:null,turn_cards:game.combo?[game.top]:[],pending_draw:game.debt,can_catch_uno:!!catchTarget,nine:game.nine?{...game.nine,deadline:new Date(game.nine.deadline).toISOString()}:null,
    card_moves:game.cardMoves??[],draw_moves:game.drawMoves??[],
    can_answer_draw:game.debt>0?game.hand.some((_,i)=>game.legal[i]||game.doubleLegal[i]):true
  }};
  const noop=()=>{};
  const actions:GameActions={play:choose,draw:()=>act({type:"draw"}),end:()=>act({type:"end"}),accept:()=>act({type:"draw"}),pressNine:()=>act({type:"nine"}),uno:()=>act({type:"uno"}),catchUno:()=>{if(catchTarget)act({type:"catch",target:catchTarget});},negate:noop,chooseDetectiveTarget:noop,resolveDetective:noop,resolveWildColor:noop,acceptSkip:noop,sandboxSwitch};
  const variant:TableVariant={
    Card:MercyFace,Back:MercyBack,label:cardName,rank:c=>/^\d$/.test(symbol(c))?Number(symbol(c)):20+attack(c),
    doubled:c=>double&&legalCards.has(c),canPlay:c=>legalCards.has(c),canDraw:mine&&!game.combo&&!game.debt,canEnd:mine&&game.combo,canUno:alive&&game.phase==="turn"&&count===1&&!game.uno[me],counter:c=>legalCards.has(c)&&attack(c)>0,
    handGuide:trigger=><Dialog><DialogTrigger asChild>{trigger}</DialogTrigger><DialogContent className="mercy-theme glass-strong max-h-[85dvh] max-w-sm overflow-y-auto rounded-3xl"><DialogHeader><DialogTitle>{t("Minhas cartas","My cards")}</DialogTitle><DialogDescription>{t("Cartas da sua mão","Cards in your hand")}</DialogDescription></DialogHeader><div className="grid gap-2">{[...new Set(game.hand)].map(c=><div key={c} className="flex items-center gap-2"><MercyCard card={c} small/><span>{cardName(c)}</span></div>)}</div></DialogContent></Dialog>,
    portraitClass:id=>game.out.includes(id)?"mercy-ghost":game.revived.includes(id)?"mercy-halo":"",
    portrait:id=>portrait(players.find(p=>p.id===id),id),
    seatExtra:id=>game.out.includes(id)?<Skull className="size-3"/>:game.uno[id]&&game.counts[id]===1?<span className="text-yellow-300">UNO!</span>:null,
    powerControls:<>{game.rules.coins&&alive&&<div className="mercy-power-toolbar flex shrink-0 justify-center gap-2" aria-label={t("Fichas de poder","Power tokens")}>
        <button type="button" className={secondary+" !min-h-8 !py-0 !px-2"} disabled={!mine||!game.coins.mercy||game.combo||busy} onClick={()=>setConfirm(true)}><span className="size-7"><MercyToken/></span><span className="text-left"><strong className="block">Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.mercy?t("7 cartas novas","7 new cards"):t("Usada","Used")}</span></span></button>
        <button type="button" className={secondary+" !min-h-8 !py-0 !px-2 "+(double?"!border-red-400 ring-2 ring-red-600":"")} disabled={!canDouble||busy} onClick={()=>setDouble(v=>!v)} aria-pressed={double}><span className="text-right"><strong className="block">No Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.noMercy?t("Dobrar ataque","Double attack"):t("Usada","Used")}</span></span><span className="size-7"><MercyToken dark/></span></button>
      </div>}
      {double&&<p role="status" className="text-center text-xs font-bold text-red-200">{t("Quer dobrar o poder de ataque de qual carta?","Which attack card do you want to double?")}</p>}</>,
    sandboxControls,minimum:game.minimum,frozen:game.phase!=="turn"||!alive,sandbox,
    discardEffect:<>{game.last?.lightning&&now-game.last.at<1800&&<svg key={game.last.at} className="mercy-lightning" viewBox="0 0 180 220" aria-hidden="true"><g fill="none" stroke="#fff6de" strokeWidth="3" strokeLinecap="round"><path d="M88 105 54 45 18 35 31 12M88 105 126 55 158 59 173 20M88 105 145 100 153 130 178 141M88 105 121 167 103 197 131 216M88 105 34 153 51 184 15 209M88 105 32 100 19 71 0 85"/></g></svg>}</>,
    overlay:<>{game.phase==="finished"&&<div className="mercy-event overflow-y-auto"><div className="rounded-2xl border border-yellow-400/25 bg-black/50 p-5 text-center"><Crown className="mx-auto mb-2 size-10 text-yellow-300"/><h2 className="text-2xl font-black">{game.winner===me?t("Você venceu!","You won!"):game.winner?nameOf(players,game.winner)+" "+t("venceu!","won!"):t("Partida encerrada","Match finished")}</h2><p className="mt-2 text-sm text-white/70">{t("Classificação final","Final standings")}</p><ol className="mx-auto mt-3 max-w-xs space-y-1 text-left text-sm">{game.placement.map((id,i)=><li key={id} className="flex justify-between rounded-lg bg-white/5 px-3 py-1.5"><span>{i+1}º · {id===me?t("Você","You"):nameOf(players,id)}</span>{game.out.includes(id)&&<Skull className="size-4 text-white/40"/>}</li>)}</ol>{canRematch&&<button className={primary+" mt-4"} onClick={onRematch} disabled={busy}>{t("Jogar novamente","Play again")}</button>}<button className={secondary+" mt-4"} onClick={onBack}>{t("Voltar ao lobby","Back to lobby")}</button></div></div>}<Dialog open={confirm} onOpenChange={setConfirm}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Tem certeza de que merece misericórdia?","Are you sure you deserve mercy?")}</DialogTitle><DialogDescription>{t("Sua mão será descartada e você receberá 7 cartas novas. Uso único.","Discard your hand and draw seven new cards. Single use.")}</DialogDescription></DialogHeader><span className="mx-auto size-24"><MercyToken/></span><div className="grid grid-cols-2 gap-3"><button className={secondary+" opacity-60"} disabled={busy||!mine} onClick={()=>{setConfirm(false);act({type:"mercy"});}}>{t("Sim","Yes")}</button><button className={primary} onClick={()=>setConfirm(false)}>{t("Não","No")}</button></div></DialogContent></Dialog>
    <Dialog open={!!pick} onOpenChange={v=>{if(!v)setPick(null)}}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{pick&&symbol(pick.card)==="7"?t("Com quem trocar sua mão?","Whose hand do you want to swap with?"):t("Escolha a cor","Choose the color")}</DialogTitle><DialogDescription>{pick?cardName(pick.card):""}</DialogDescription></DialogHeader>
      {pick&&<div className="flex justify-center"><MercyCard card={pick.card} doubled={pick.double}/></div>}
      {pick&&(symbol(pick.card)==="7"?<div className="grid max-h-[45dvh] gap-2 overflow-y-auto">{game.ids.filter(id=>id!==me&&!game.out.includes(id)).map(id=><button key={id} className={secondary+" justify-start"} onClick={()=>go(pick.card,pick.double,undefined,id)}><PlayerAvatar id={id} name={nameOf(players,id)} portrait={portrait(players.find(p=>p.id===id),id)} size="sm"/>{nameOf(players,id)} · {game.counts[id]} {t("cartas","cards")}</button>)}</div>:<div className="grid grid-cols-2 gap-2">{COLORS.map(c=><button key={c} className="rounded-xl border-2 border-black p-3 text-sm font-black text-white shadow-lg" style={{background:MERCY_COLORS[c]}} onClick={()=>go(pick.card,pick.double,c)}>{colorLabels[c][en?1:0]}{symbol(pick.card)==="WA"&&<span className="block text-xs">{t("Descarta","Discard")} {game.hand.filter(x=>colorOf(x)===c).length}</span>}</button>)}</div>)}
    </DialogContent></Dialog>
    {game.event&&<MercyEventOverlay key={game.event.at+":"+game.phase} game={game} players={players} me={me} act={act} busy={busy} now={now}/>}
  </>
  };
  return <GameTable state={state} busy={busy} actions={actions} variant={variant}/>;
}
function MercyFace({card,className,size}:{card:string;className?:string|undefined;size?:"xs"|"sm"|"md"|"lg"|undefined}){return <MercyCard card={card} {...(className?{className}:{})} {...(size?{size}:{})}/>;}

function MercyEventOverlay({game,players,me,act,busy,now}:{game:View;players:MercyParticipant[];me:string;act:(a:Action)=>void;busy:boolean;now:number}){
  const {language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt,e=game.event!;
  const p=players.find(x=>x.id===e.id),name=nameOf(players,e.id),pic=portrait(p,e.id),choice=game.phase==="mercy-choice";
  const title=e.type==="eliminated"?name+" "+t("eliminado","eliminated"):e.type==="revived"?name+" "+t("ressuscitou!","returned!"):e.type==="mercy"?name+" "+t("recebeu misericórdia","received mercy"):t("MORTE SÚBITA","SUDDEN DEATH");
  return <div className="mercy-event" role="dialog" aria-modal="true" aria-label={title}>
    <div className={"mercy-event-card mercy-event-"+(choice?"choice":e.type)}>
      {e.type==="mercy"||e.type==="revived"?<div className="mercy-event-coin"><MercyToken/></div>:null}
      {e.type==="eliminated"||e.type==="revived"?<div className={"mercy-event-avatar "+(choice?"mercy-ghost":"")}><img className="mercy-event-portrait" src={pic.avatar_url||galleryAvatar(pic.avatar_index)} alt="" onError={ev=>{ev.currentTarget.src=galleryAvatar(pic.avatar_index)}}/>
        {e.type==="eliminated"&&!choice&&<svg viewBox="0 0 160 160" className="mercy-cracks" aria-hidden="true"><g fill="none" stroke="#10070a" strokeWidth="4" strokeLinecap="round"><path d="M80 0 68 46 80 78 44 109 32 160M80 78 115 51 160 45M80 78 105 98 95 159M80 78 45 58 0 68M115 51 124 22"/></g><g stroke="#ff5959" strokeWidth="1" fill="none"><path d="M80 0 68 46 80 78 44 109 32 160M80 78 115 51 160 45M80 78 105 98 95 159"/></g></svg>}</div>:null}
      {e.type==="sudden"&&<div className="mercy-sudden-cards">{Array.from({length:24},(_,i)=><span key={i} className="mercy-sudden-slot" style={{animationDelay:i*.1+"s"}}><MercyBack/></span>)}</div>}
      <h2 className="text-3xl font-black uppercase tracking-tight text-white sm:text-4xl">{title}</h2>
      {e.type==="eliminated"&&<p className="text-white/60">{t("Com","With")} {e.count??25} {t("cartas na mão","cards in hand")}</p>}
      {e.type==="sudden"&&<p className="text-red-200">{t("Todos recebem cartas até possuir 24.","Everyone draws up to 24 cards.")}</p>}
      {(e.type==="mercy"||e.type==="revived")&&<p className="text-white/70">7 {t("cartas novas","new cards")}</p>}
      {choice&&e.id===me?<><p className="font-bold text-red-100">{t("Retorne e busque vingança","Return and seek revenge")}</p><div className="grid w-full grid-cols-2 gap-3"><button className={primary} disabled={busy} onClick={()=>act({type:"revive"})}>Mercy</button><button className={secondary} disabled={busy} onClick={()=>act({type:"decline"})}>{t("Desistir","Decline")}</button></div></>:choice?<p className="text-sm text-white/60">{t("Aguardando decisão…","Waiting for a decision…")}</p>:null}
      <span className="text-sm font-semibold tabular-nums text-red-300">{Math.max(0,Math.ceil((e.until-now)/1000))}s</span>
    </div>
  </div>;
}
export const SANDBOX_CARDS=[...new Set(deck())];
