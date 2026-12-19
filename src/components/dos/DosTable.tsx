import {useEffect,useMemo,useRef,useState,type CSSProperties,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {toast} from "sonner";
import {Flame,Link2,LockKeyhole,OctagonX,ShieldOff,Eye,ShieldAlert,Ban,Bomb,Megaphone,X as Close} from "lucide-react";
import {Button} from "@/components/ui/button";
import {PenaltyFlight} from "@/components/uno/PenaltyFlight";
import {DiscardImpact,type PowerKind} from "@/components/uno/PlayFx";
import {sfx} from "@/lib/uno/sound";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {GameTable,type GameActions,type TableVariant} from "@/components/uno/GameTable";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {useLanguage} from "@/lib/uno/i18n";
import {cn} from "@/lib/utils";
import type {OnlineStats,RoomState,Wallet} from "@/lib/uno/api";
import {DEFAULT_CARD_SETTINGS} from "@/lib/uno/cardSettings";
import {preferredAvatar} from "../../../server/avatars.js";
import {COLORS,evaluatePlay,legalPlays,viewState,TURN_MS,TRES_TURN_MS,REVEAL_MS,DOS_GRACE_MS,ISOLATION_LIMIT,TRES_ROUNDS,type Action,type Color,type View,type PileView,type DosPlayer,type DosEffect} from "../../../server/dos.js";
import {DosCard,DosBack,dosCardName,dosColor,dosSymbol} from "./DosCard";
import {DosHandGuide} from "./DosManual";
import "./dos.css";

export type DosParticipant=DosPlayer&{online_stats?:OnlineStats;wallet?:Wallet;spectator?:boolean};
const btn="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35";
const hot=btn+" dos-hot-button !border-orange-300/40";
const COLOR_BG:Record<string,string>={r:"bg-uno-r",y:"bg-uno-y",g:"bg-uno-g",b:"bg-uno-b"};
// The same palette UNO Pro uses for the active color, applied per pile.
const FX:Record<string,[string,string]>={r:["#ef4444","rgba(239,68,68,.65)"],y:["#facc15","rgba(250,204,21,.62)"],g:["#22c55e","rgba(34,197,94,.62)"],b:["#3b82f6","rgba(59,130,246,.65)"]};
const portrait=(p:DosParticipant|undefined,id:string)=>({avatar_index:p?.avatar_index??preferredAvatar(id),avatar_url:p?.avatar_url??null});
const rank=(c:string)=>{const s=dosSymbol(c);return /^\d+$/.test(s)?Number(s):s==="#"?10.5:dosColor(c)?20:40;};
const effectiveOf=(game:View,c:string)=>c==="Q"?(game.lastWild||"W"):c;
type Pending={pile:number;cards:string[];color?:Color;interdict?:number;target?:string;negate?:boolean};
const ERRORS:Record<string,[string,string]>={
  INVALID_CARD:["Essa carta não combina com o topo deste descarte.","That card does not match this pile."],
  INVALID_COMBO:["Essas cartas não formam soma, sequência nem repetição válida.","These cards are not a valid sum, sequence or repeat."],
  PILE_BLOCKED:["Este descarte está bloqueado para você nesta vez.","This pile is closed to you this turn."],
  PILE_ALREADY_USED:["Você já jogou neste descarte nesta vez.","You already played on this pile this turn."],
  LOCK_COLOR_ONLY:["Cadeado: só a cor travada pode ser jogada aqui.","Padlock: only the locked color may be played here."],
  EVEN_ONLY:["Coringa Par: só números pares nesta vez.","Even Wild: only even numbers this turn."],
  MUST_COUNTER_OR_DRAW:["Há uma batalha de comes: rebata com uma carta de come ou coma.","Draw battle: answer with a draw card or take the cards."],
  COMBOS_DISABLED:["Combos estão desativados nesta sala.","Combos are disabled in this room."],
};
function useDosFace(en:boolean,lastWild:string|null){
  return useMemo(()=>{
    function Face({card,className,size,mirrorAs}:{card:string;className?:string|undefined;size?:"xs"|"sm"|"md"|"lg"|undefined;mirrorAs?:string|null|undefined;rotate?:number|undefined}){
      return <DosCard card={card} en={en} mirrorAs={mirrorAs??lastWild} {...(className?{className}:{})} {...(size?{size}:{})}/>;
    }
    return Face;
  },[en,lastWild]);
}
function Back({className,size}:{className?:string|undefined;size?:"xs"|"sm"|"md"|"lg"|undefined;rotate?:number|undefined}){return <DosBack {...(className?{className}:{})} {...(size?{size}:{})}/>;}

/**
 * DOS Pro on the UNO Pro table: the same arena, seats, hand, deal show and card
 * flights, with the DOS center (selection tray above two or three piles).
 */
export function DosTable({game,players,me,act,busy,sandbox=false,sandboxControls,sandboxSwitch,spectating=false}:{game:View;players:DosParticipant[];me:string;act:(a:Action)=>void;busy:boolean;sandbox?:boolean;sandboxControls?:ReactNode;sandboxSwitch?:((id:string)=>void)|undefined;spectating?:boolean}){
  const {language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(id);},[]);
  const [tray,setTray]=useState<string[]>([]);
  const [pending,setPending]=useState<Pending|null>(null);
  const handKey=game.hand.join(",");
  useEffect(()=>{setTray([]);setPending(null);},[handKey,me]);
  const Face=useDosFace(en,game.lastWild);
  const nameOf=(id:string|null|undefined)=>players.find(p=>p.id===id)?.name??game.players.find(p=>p.id===id)?.name??t("Jogador","Player");
  const dealing=now<(game.dealEndsAt??0);
  const alive=game.ids.includes(me)&&!game.winners.includes(me)&&!game.out.includes(me)&&!spectating;
  const mine=alive&&game.phase==="turn"&&game.turn===me&&!dealing;
  const countered=game.turnLog.some(x=>x.counter);
  const battle=game.debt>0&&!countered;
  const used=new Set(game.turnLog.map(x=>x.pile));
  const sim=useMemo(()=>viewState(game,me),[game,me]);
  const verdict=(pile:PileView)=>tray.length?evaluatePlay(sim,me,pile.id,tray):null;
  const blockedForMe=(p:PileView)=>p.trava===me||p.interdict.includes(me);
  const restricted=game.piles.some(p=>blockedForMe(p)||p.lock?.ids.includes(me))||game.par.includes(me);
  const canDraw=mine&&!game.turnLog.length&&!game.drawn&&!battle;
  const canEnd=mine&&!battle&&(game.turnLog.length>0||game.drawn||game.piles.every(blockedForMe));
  const hasNegation=game.hand.includes("N")||(game.lastWild==="N"&&game.hand.includes("Q"));
  const canNegate=mine&&!game.turnLog.length&&hasNegation&&(game.debt>0||restricted);
  const dosState=game.dos[me];
  const canCallDos=alive&&!!dosState&&!dosState.called;
  const callWord=game.tres?"TRES":"DOS";
  const catchable=alive?game.ids.filter(id=>id!==me&&game.dos[id]&&!game.dos[id]!.called&&now-game.dos[id]!.since>=DOS_GRACE_MS&&!game.winners.includes(id)&&!game.out.includes(id)):[];
  // A card stays lit when it is part of any legal play (alone, sum, sequence or
  // repeat) on a pile still open this turn; only cards that cannot be used dim.
  const playable=useMemo(()=>{
    const out=new Map<string,{ok:boolean;counter:boolean}>();
    if(!mine)return out;
    for(const p of (sim as unknown as {piles:PileView[]}).piles){
      for(const play of legalPlays(sim as never,me,p,game.hand)){
        for(const c of play.cards){const prev=out.get(c);out.set(c,{ok:true,counter:(prev?.counter??false)||play.res.counter});}
      }
    }
    return out;
  },[mine,game.hand,sim,me]);
  const canAnswer=[...playable.values()].some(v=>v.counter);
  // Effects become short notices (announcements are aggregated by the engine per turn).
  const seen=useRef<number>(game.effects.at(-1)?.id??0);
  const [tresFx,setTresFx]=useState<{id:number;renewed:boolean;card:string}|null>(null);
  useEffect(()=>{if(!tresFx)return;const id=window.setTimeout(()=>setTresFx(v=>v===tresFx?null:v),4200);return()=>clearTimeout(id);},[tresFx]);
  useEffect(()=>{
    for(const e of game.effects){
      if(e.id<=seen.current)continue;seen.current=e.id;
      if(Date.now()-e.at>6000)continue;
      if(e.type==="tres"){const extra=game.piles.find(p=>p.extra);setTresFx({id:e.id,renewed:!!e.renewed,card:extra?.top??"W3"});sfx("wild");continue;}
      const sound=({dos:"uno",catch:"catch",penalty:"penalty",negation:"negation"} as const)[e.type as "dos"];
      if(sound)sfx(sound);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[game.effects]);
  // UNO Pro sounds: every card that lands, every purchase and the start of my turn.
  const seenMove=useRef(game.cardMoves.at(-1)?.id??0),seenDraw=useRef(game.drawMoves.at(-1)?.id??0);
  useEffect(()=>{
    const fresh=game.cardMoves.filter(m=>m.id>seenMove.current);seenMove.current=game.cardMoves.at(-1)?.id??seenMove.current;
    const m=fresh.at(-1);if(!m||Date.now()-m.at>5000)return;
    const kind=m.cards.map(c=>dosPower(effectiveOf(game,c))).find(Boolean);
    const sound=kind==="skip"||kind==="reverse"||kind==="wild"||kind==="bomb"||kind==="draw5"?kind:kind==="draw2"||kind==="draw2back"?"draw2":kind==="draw4"||kind==="double"?"draw4":kind==="negation"?null:"play";
    const id=window.setTimeout(()=>{if(sound)sfx(sound);},900);return()=>clearTimeout(id);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[game.cardMoves]);
  const prevHand=useRef(game.hand);
  const [fresh,setFresh]=useState<{cards:string[];at:number}|null>(null);
  useEffect(()=>{
    const arrivals=game.drawMoves.filter(m=>m.id>seenDraw.current);seenDraw.current=game.drawMoves.at(-1)?.id??seenDraw.current;
    if(arrivals.some(m=>Date.now()-m.at<5000))sfx("draw");
    if(arrivals.some(m=>m.to===me)){
      const left=[...prevHand.current],added:string[]=[];
      for(const c of game.hand){const i=left.indexOf(c);if(i>=0)left.splice(i,1);else added.push(c);}
      if(added.length)setFresh({cards:added,at:Date.now()});
    }
    prevHand.current=game.hand;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[game.drawMoves,game.hand]);
  useEffect(()=>{if(!fresh)return;const id=window.setTimeout(()=>setFresh(v=>v===fresh?null:v),8000);return()=>clearTimeout(id);},[fresh]);
  const wasMine=useRef(false);
  useEffect(()=>{if(mine&&!wasMine.current){const id=window.setTimeout(()=>sfx("turn"),180);wasMine.current=true;return()=>clearTimeout(id);}if(!mine)wasMine.current=false;return undefined;},[mine]);
  // Table notices (UNO Pro style) for five seconds; big events get their own visuals.
  const [dismissed,setDismissed]=useState<Set<number>>(new Set());
  const live=(e:DosEffect,ms:number)=>now>=e.at&&now<e.at+ms;
  const noticeEffects=game.effects.filter(e=>!["dos","catch","negation","tres","penalty","place","skip","blocked"].includes(e.type)&&!dismissed.has(e.id)&&live(e,5000)&&describe(e)).slice(-3);
  const callEffects=game.effects.filter(e=>e.type==="dos"&&live(e,3200)).slice(-1);
  const catchEffects=game.effects.filter(e=>e.type==="catch"&&e.target&&!dismissed.has(e.id)&&live(e,5000)).slice(-1);
  const penaltyEffects=game.effects.filter(e=>(e.type==="penalty"||e.type==="catch")&&e.target&&e.n&&live(e,2200));
  const negationEffects=game.effects.filter(e=>e.type==="negation"&&live(e,1400)).slice(-1);
  const lastPlace=[...game.effects].reverse().find(e=>e.type==="place");
  function describe(e:DosEffect):string|null{
    const who=e.by===me?t("Você","You"):e.name,target=e.target===me?t("você","you"):e.target_name??"";
    switch(e.type){
      case "penalty":return e.reason==="bomb"?null:e.reason==="nine"?t(`Regra do 9: ${target} comprou ${e.n}`,`Nine rule: ${target} drew ${e.n}`):t(`${target} comeu ${e.n} carta${e.n===1?"":"s"}`,`${target} took ${e.n} card${e.n===1?"":"s"}`);
      case "catch":return t(`${who} denunciou ${target}: Sem ${callWord}! +2`,`${who} caught ${target}: no ${callWord}! +2`);
      case "dos":return t(`${who} gritou ${e.n===3?"TRES":"DOS"}!`,`${who} called ${e.n===3?"TRES":"DOS"}!`);
      case "skip":return e.n?t(`${target} foi bloqueado e come ${e.n} sem poder rebater`,`${target} is blocked and takes ${e.n} without answering`):t(`${target} perdeu a vez`,`${target} loses the turn`);
      case "blocked":return t(`${target} está com os descartes bloqueados e perdeu a vez`,`${target} has every pile closed and loses the turn`);
      case "trava":return t(`Trava: ${target} não pode usar esse descarte`,`Chain Lock: ${target} cannot use that pile`);
      case "interdict":return t(`${who} interditou um descarte para todos os adversários`,`${who} closed a pile for every opponent`);
      case "lock":return t(`${who} trancou a cor de um descarte`,`${who} locked a pile's color`);
      case "par":return t("Coringa Par: só números pares na próxima vez","Even Wild: only even numbers next turn");
      case "double":return t(`${who} dobrou o ataque: +${e.n}`,`${who} doubled the attack: +${e.n}`);
      case "attack":return (Array.isArray(e.piles)?e.piles.length:e.piles??0)>1?t(`Ataque duplo! +${e.n}`,`Double attack! +${e.n}`):null;
      case "accomplice":return t(`Cumplicidade: ${who} dividiu ${e.n} cartas com ${target} (${e.mine} + ${e.theirs})`,`Complicity: ${who} split ${e.n} cards with ${target} (${e.mine} + ${e.theirs})`);
      case "negation":return t(`${who} usou Negação`,`${who} used Negation`);
      case "detective":return t(`${who} está espiando as cartas de ${target}`,`${who} is peeking at ${target}'s cards`);
      case "tres":return e.renewed?t("Coringa TRES: o modo TRES foi renovado!","TRES Wild: TRES mode renewed!"):e.source==="isolation"?t("Um descarte pegou fogo! Modo TRES ativado","A pile caught fire! TRES mode is on"):t("Coringa TRES! Modo TRES ativado","TRES Wild! TRES mode is on");
      case "tres_end":return t("O terceiro descarte se apagou. Voltamos ao DOS","The third pile burned out. Back to DOS");
      case "place":return t(`${who} terminou em ${e.rank}º lugar!`,`${who} finished in place ${e.rank}!`);
      default:return null;
    }
  }
  const warn=(m:string)=>{sfx("error");toast.error(m,{duration:2400,className:"dos-toast"});};
  const pickCard=(c:string)=>{if(!alive||dealing)return;setTray(prev=>[...prev,c]);};
  function tryPile(pile:PileView){
    if(!mine||busy)return;
    if(!tray.length){warn(t("Selecione uma ou mais cartas e depois toque no descarte.","Select one or more cards, then tap a pile."));return;}
    // Negação goes through the tray like any card: select it, then tap the pile.
    if(canNegate&&tray.length===1&&tray[0]==="N"){proceed({pile:pile.id,cards:["N"],negate:true});return;}
    const r=verdict(pile);
    if(typeof r==="string"){const m=ERRORS[r];warn(m?m[en?1:0]:t("Jogada inválida.","Invalid play."));return;}
    proceed({pile:pile.id,cards:tray});
  }
  function proceed(p:Pending){
    if(p.negate){if(!p.color){setPending(p);return;}act({type:"negate",pile:p.pile,color:p.color});setPending(null);return;}
    const eff=p.cards.map(c=>effectiveOf(game,c)),last=eff.at(-1)!;
    if(!dosColor(last)&&!p.color){setPending(p);return;}
    if(eff.includes("WI")&&p.interdict==null){setPending(p);return;}
    if(eff.includes("X")&&!p.target){setPending(p);return;}
    const a:Action={type:"play",pile:p.pile,cards:p.cards,...(p.color?{color:p.color}:{}),...(p.interdict!=null?{interdict:p.interdict}:{}),...(p.target?{target:p.target}:{})};
    setPending(null);setTray([]);act(a);
  }
  const step=!pending?null:pending.negate?"color":!dosColor(effectiveOf(game,pending.cards.at(-1)!))&&!pending.color?"color":pending.cards.some(c=>effectiveOf(game,c)==="WI")&&pending.interdict==null?"interdict":"target";
  // "Usar Negação" just puts the card in the tray; the player then taps a pile.
  const negate=()=>{if(game.hand.includes("N"))setTray(["N"]);};
  // Answering a block outside my turn: any open pile takes the card, only the color is asked.
  const negateReaction=()=>{const pile=game.piles.find(p=>!blockedForMe(p))??game.piles[0];if(pile)setPending({pile:pile.id,cards:["N"],negate:true});};
  // Pointer reorder inside the tray: a short tap returns the card to the hand.
  const drag=useRef<{index:number;x:number;moved:boolean}|null>(null);
  const trayRef=useRef<HTMLDivElement>(null);
  function trayDown(e:React.PointerEvent,index:number){drag.current={index,x:e.clientX,moved:false};(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);}
  function trayMove(e:React.PointerEvent){const d=drag.current;if(d&&Math.abs(e.clientX-d.x)>8)d.moved=true;}
  function trayUp(e:React.PointerEvent){
    const d=drag.current;drag.current=null;if(!d)return;
    if(!d.moved){setTray(prev=>prev.filter((_,i)=>i!==d.index));return;}
    const items=[...(trayRef.current?.querySelectorAll("[data-tray-card]")??[])] as HTMLElement[];
    let to=items.findIndex(el=>{const r=el.getBoundingClientRect();return e.clientX<r.left+r.width/2;});
    if(to<0)to=items.length-1;else if(to>d.index)to--;
    setTray(prev=>{const next=[...prev];const [x]=next.splice(d.index,1);next.splice(to,0,x!);return next;});
  }
  const heat=(p:PileView)=>game.tres||game.cooldown||!game.rules.isolation?0:Math.min(ISOLATION_LIMIT,p.idle);
  const liveIds=game.ids.filter(id=>!game.winners.includes(id)&&!game.out.includes(id));
  const tresLeft=game.tres?Math.max(0,TRES_ROUNDS-Math.min(...liveIds.map(id=>game.tres!.turns[id]??0))):0;
  const seatCount=game.ids.length,crowd=seatCount<=2?"duo":seatCount<=4?"s":seatCount<=6?"m":seatCount<=8?"l":"xl";
  const drawSize=game.tres?3:2;
  const turnMs=game.tres?TRES_TURN_MS:TURN_MS;
  const lastColor=game.cardMoves.at(-1)?.color??game.piles[0]?.color??"r";

  // Adapt the authoritative DOS view to the UNO Pro table.
  const state:RoomState={me,server_now:new Date(now).toISOString(),
    room:{id:"dos",code:"dos",name:"DOS Pro",is_public:false,max_players:game.ids.length,host_id:me,status:"playing",
      rules:{repeat:game.rules.repeat,sequence:game.rules.sequence,nine:game.rules.nine,stack:game.rules.stack,cut:false},
      cards_enabled:DEFAULT_CARD_SETTINGS,initial_cards:game.rules.initialCards,winners_target:game.winnersTarget,local_only:sandbox,sandbox},
    members:players.map(p=>({id:p.id,nickname:p.name,online:true,is_host:false,card_count:game.counts[p.id]??0,uno_called:!!game.dos[p.id]?.called,bot:!!p.bot,
      spectator:!liveIds.includes(p.id)||(p.id===me&&spectating),...(p.online_stats?{online_stats:p.online_stats}:{}),...(p.wallet?{wallet:p.wallet}:{})})),
    game:{status:"playing",round_ends_at:game.phase==="finished"&&game.finishedAt?new Date(game.finishedAt+REVEAL_MS).toISOString():null,
      placements:game.phase==="finished"?[]:game.winners.map((id,i)=>({id,rank:i+1,name:nameOf(id)})),placement_notice:lastPlace?{id:lastPlace.by,rank:lastPlace.rank??1,name:lastPlace.name,at:new Date(lastPlace.at).toISOString()}:null,top_card:game.piles[0]?.top??"W",current_color:lastColor,direction:game.direction===-1?-1:1,
      current_player:game.phase==="turn"?game.turn:null,turn_order:liveIds,draw_count:game.deckCount,discard_count:game.piles.length,has_drawn:game.drawn,drawn_card:null,
      winner_id:game.winner,last_action:null,round:1,seq:game.seq,turn_started_at:new Date(game.deadline-turnMs).toISOString(),
      deal_ends_at:game.dealEndsAt?new Date(game.dealEndsAt).toISOString():null,my_hand:alive?game.hand:[],pending_uncounterable:game.debtFive,
      effects:game.effects.filter(e=>(e.type==="skip"||e.type==="blocked")&&e.target).map(e=>({id:e.id,type:"skip" as const,by:e.by,name:e.name,card:null,color:null,at:e.at,show_at:e.at,targets:[e.target!]})),
      last_draw:null,turn_cards:game.turnLog.flatMap(x=>x.cards),pending_draw:battle?game.debt:0,pending_draw_deadline:battle?new Date(game.deadline).toISOString():null,
      can_answer_draw:canAnswer||hasNegation,can_catch_uno:catchable.length>0,
      nine:game.nine?{...game.nine,deadline:new Date(game.nine.deadline).toISOString()}:null,
      card_moves:game.cardMoves.flatMap(m=>m.cards.map((card,k)=>({id:m.id*32+k,by:m.by,name:m.name,card,mirror_as:game.lastWild,previous_top:m.previous??card,pile:m.pile,delay:k*240,at:m.at}))),
      draw_moves:game.drawMoves.flatMap(m=>Array.from({length:Math.min(m.n,8)},(_,k)=>({id:m.id*16+k,to:m.to,at:m.at}))),
    }};
  const noop=()=>{};
  const actions:GameActions={play:noop,draw:()=>{if(battle)act({type:"accept"});else act({type:"draw"});},end:()=>act({type:"end"}),accept:()=>act({type:"accept"}),pressNine:()=>act({type:"nine"}),
    uno:()=>act({type:"dos"}),catchUno:()=>{if(catchable[0])act({type:"catch",target:catchable[0]});},negate:noop,chooseDetectiveTarget:noop,resolveDetective:noop,resolveWildColor:noop,acceptSkip:noop,sandboxSwitch};

  const center=(cover:{pile?:number|undefined;card:string}|null,landing:{id:number;card:string;special:boolean;pile?:number|undefined}|null)=><div className="dos-center flex flex-col items-center">
    <div className="dos-piles-grid" data-piles={game.piles.length} data-crowd={crowd}>
      <div className="uno-purchase-pile dos-draw relative">
        {canDraw&&playable.size===0&&<Button variant="hero" className="uno-buy-shortcut h-8 rounded-xl px-3 text-xs" onClick={actions.draw} disabled={busy}>{t("Comprar","Draw")}</Button>}
        {liveIds.length>2&&<div key={game.direction} className={cn("uno-direction-orbit dos-direction-orbit pointer-events-none absolute z-0",game.direction===1?"uno-direction-cw":"uno-direction-ccw")} role="img" aria-label={game.direction===1?t("Sentido horário","Clockwise"):t("Sentido anti-horário","Counterclockwise")}>
          <svg viewBox="0 0 160 160" className="h-full w-full" aria-hidden="true"><g transform={game.direction===1?undefined:"translate(160 0) scale(-1 1)"}>
            {[0,180].map(angle=><g key={angle} transform={`rotate(${angle} 80 80)`}>
              <path d="M80 14 A66 66 0 0 1 146 80" fill="none" stroke="white" strokeWidth="8.5" strokeLinecap="round"/>
              <path d="M80 14 A66 66 0 0 1 146 80" fill="none" stroke="var(--uno-fx-main)" strokeWidth="6.5" strokeLinecap="round"/>
              <path d="M136 71 L146 92 L156 71 Z" fill="var(--uno-fx-soft)" stroke="white" strokeWidth="1.4" strokeLinejoin="round"/>
            </g>)}
          </g></svg>
        </div>}
        {game.debt>0&&<div key={game.debt} data-draw-total className="uno-debt-badge dos-debt-badge pointer-events-none rounded-xl border px-2.5 py-0.5 font-display text-lg font-black tabular-nums text-white" role="status" aria-label={`${game.debt} ${t("cartas de come acumuladas","stacked draw cards")}`}>+{game.debt}</div>}
        <button type="button" data-draw-pile onClick={actions.draw} disabled={busy||!(canDraw||(battle&&mine))}
          aria-label={battle?t(`Comer ${game.debt}`,`Take ${game.debt}`):t(`Comprar ${drawSize} cartas`,`Draw ${drawSize} cards`)}
          className={cn("group relative rounded-[12%] transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-default",(canDraw||(battle&&mine))&&"hover:-translate-y-1 hover:rotate-[-3deg]")}>
          <DosBack size="lg" className="uno-center-card absolute left-1 top-1 opacity-60"/>
          <DosBack size="lg" className="uno-center-card absolute left-0.5 top-0.5 opacity-80"/>
          <DosBack size="lg" className={cn("uno-center-card relative",(canDraw||(battle&&mine))&&"shadow-glow")}/>
        </button>
        <span className="dos-pile-caption">{(canDraw||(battle&&mine))?<b className="text-orange-200">{battle?t(`Comer +${game.debt}`,`Take +${game.debt}`):`+${drawSize}`}</b>:game.deckCount}</span>
      </div>
      {game.piles.map(pile=>{
        const r=verdict(pile),ok=r!=null&&typeof r!=="string",isUsed=mine&&used.has(pile.id),closed=blockedForMe(pile),h=heat(pile);
        const covered=cover&&cover.pile===pile.id?cover.card:null;
        const top=covered??pile.top,hashValue=!covered&&dosSymbol(top)==="#"?pile.value:null;
        const [main,shadow]=FX[pile.color]??FX["r"]!;
        const landed=landing&&landing.pile===pile.id?landing:null;
        return <div key={pile.id} className="dos-pile-slot" data-slot={pile.extra?"extra":pile.id}>
          <button type="button" data-discard-pile={pile.id} onClick={()=>tryPile(pile)} disabled={!mine||busy}
            data-heat={h} data-burning={(game.tres?.pile===pile.id)||undefined} data-valid={mine&&tray.length?(ok?"yes":"no"):undefined} data-closed={(closed&&alive)||undefined}
            aria-label={t("Descarte ","Pile ")+(pile.id+1)+": "+dosCardName(pile.top,en)}
            style={{"--uno-fx-main":main,"--uno-fx-shadow":shadow} as CSSProperties}
            className={cn("uno-discard-frame uno-discard-outline dos-pile relative rounded-[14%] transition-all",pile.extra&&"dos-pile-extra",landed?.special&&"uno-frame-shake")}>
            <Face key={pile.top+":"+pile.count+(landed?":"+landed.id:"")} card={top} size="lg" className={cn("uno-center-card relative z-10",landed&&"uno-discard-slam")}/>
            {landed&&<DiscardImpact key={landed.id} card={landed.card} special={landed.special}/>}
            {hashValue!=null&&<span key={"h"+pile.count} className="dos-hash-morph pointer-events-none absolute inset-0 z-20 grid place-items-center"><span className="rounded-full bg-uno-paper px-2 font-display text-2xl font-black italic leading-none text-black shadow-lg">{hashValue}</span></span>}
            {isUsed&&<span className="dos-pile-done" aria-label={t("Já jogou aqui","Already played here")}>✓</span>}
            {pile.trava&&<span className="dos-pile-tag dos-tag-top" title={t("Trava","Chain Lock")}><Link2 className="size-3"/>{nameOf(pile.trava)}</span>}
            {pile.interdict.length>0&&<span className="dos-pile-tag dos-tag-mid"><OctagonX className="size-3"/>{pile.interdict.includes(me)?t("Interditado","Closed"):pile.interdict.length}</span>}
            {pile.lock&&<span className="dos-pile-tag dos-tag-low"><LockKeyhole className="size-3"/><span className={cn("size-2.5 rounded-full",COLOR_BG[pile.lock.color])}/></span>}
          </button>
          {game.rules.isolation&&<span className={cn("dos-pile-caption dos-heat",h>=2&&"text-orange-300")}>
            {game.tres?(pile.extra?<><Flame className="size-3.5 text-orange-400"/>TRES</>:<span className="text-white/40">—</span>):game.cooldown?<span className="text-white/40">{t("pausado","paused")}</span>:<>{Array.from({length:ISOLATION_LIMIT},(_,i)=><Flame key={i} className={cn("size-3",i<h?"text-orange-400 dos-ember":"text-white/25")}/>)}<span className="ml-0.5">{h}/{ISOLATION_LIMIT}</span></>}
          </span>}
        </div>;
      })}
    </div>
  </div>;

  // Draw battle on my turn: compact buttons beside the turn clock replace the
  // big UNO Pro panel, so the piles keep their room.
  const battleBar=mine&&battle?<span className="dos-battle-bar" role="alert" aria-label={t(`Rebata o +${game.debt} ou coma`,`Answer +${game.debt} or take it`)}>
    {canNegate&&<button type="button" className={btn+" dos-battle-button"} disabled={busy} onClick={negate}><ShieldOff className="size-3.5"/>{t("Negação","Negation")}</button>}
    <button type="button" className={hot+" dos-battle-button"} disabled={busy} onClick={()=>act({type:"accept"})}>{t(`Comer ${game.debt}`,`Take ${game.debt}`)}</button>
  </span>:null;
  const trayArea=alive?<div className="dos-tray-dock">
    <div ref={trayRef} data-tray={tray.length?"full":"empty"} className="dos-tray" onPointerMove={trayMove} onPointerUp={trayUp} aria-label={t("Cartas selecionadas","Selected cards")}>
        {tray.length?tray.map((c,i)=><button key={i+":"+c} data-tray-card data-hand-card={c} type="button" className="touch-none" onPointerDown={e=>trayDown(e,i)} aria-label={t("Devolver ","Return ")+dosCardName(c,en)}><DosCard card={c} size="sm" mirrorAs={game.lastWild} en={en} className="dos-tray-card"/></button>)
          :<span className="dos-tray-hint">{mine?(battle?(canAnswer?t("Selecione cartas de come e toque num descarte","Select draw cards, then tap a pile"):t("Coma as cartas ou use a Negação","Take the cards or use Negation")):t("Toque nas cartas e depois no descarte","Tap cards, then a pile")):dealing?"":t("Selecione cartas para a sua vez","Pick cards for your turn")}</span>}
      </div>
  </div>:null;
  const variant:TableVariant={
    look:"pro",Card:Face as TableVariant["Card"],Back:Back as TableVariant["Back"],label:c=>dosCardName(c,en),rank,
    canPlay:c=>!!playable.get(c)?.ok,canDraw:canDraw||(mine&&battle),canEnd,canUno:canCallDos,counter:c=>!!playable.get(c)?.counter,
    handGuide:trigger=><DosHandGuide cards={game.hand} trigger={trigger} en={en}/>,
    portraitClass:()=>"",portrait:id=>portrait(players.find(p=>p.id===id),id),
    seatExtra:id=><>{game.dos[id]?.called&&<span className="font-black text-orange-300">{game.dos[id]!.target===3?"TRES":"DOS"}!</span>}{game.par.includes(id)&&<span className="text-[9px] font-bold text-yellow-200">PAR</span>}</>,
    powerControls:game.tres||battleBar?<>{game.tres&&<span className="dos-tres-badge rounded-full px-3 py-0.5 text-xs font-black tracking-widest">TRES{battleBar?"":` · ${tresLeft} ${t(tresLeft===1?"rodada":"rodadas",tresLeft===1?"round":"rounds")}`}</span>}{battleBar}</>:null,
    sandboxControls,minimum:0,frozen:game.phase!=="turn"||!alive,sandbox,
    spectatorNotice:game.phase==="finished"?t(`Fim de partida! ${nameOf(game.winner)} venceu.`,`Match over! ${nameOf(game.winner)} wins.`):game.winners.includes(me)?t(`Você terminou em ${game.winners.indexOf(me)+1}º lugar! Acompanhe o restante da partida.`,`You finished in place ${game.winners.indexOf(me)+1}! Watch the rest of the match.`):t("Você está assistindo a esta partida.","You are watching this match."),
    center,aboveHand:trayArea,hidden:tray,powerKind:c=>dosPower(effectiveOf(game,c)),...(fresh?{fresh:fresh.cards}:{}),onCard:pickCard,turnMs,
    callLabel:callWord,catchLabel:t(`Sem ${callWord}`,`No ${callWord}`),
    callHint:t(`${callWord}: aperte quando estiver com ${game.tres?3:2} cartas.`,`${callWord}: press when you have ${game.tres?3:2} cards.`),
    catchHint:t(`Sem ${callWord}: só é possível denunciar quem está há 4 segundos com ${game.tres?3:2} cartas sem gritar.`,`No ${callWord}: you can only catch players who have held ${game.tres?3:2} cards for 4 seconds without calling.`),
    debtHint:<>
      {canAnswer&&<p className="mt-1 text-sm text-cyan">{game.debtFive?t("Só um +5 rebate esta dívida. Selecione e toque num descarte.","Only a +5 answers this debt. Select it and tap a pile."):t("Selecione cartas de come e toque num descarte para rebater.","Select draw cards and tap a pile to answer.")}</p>}
      {canNegate&&<button type="button" className={hot+" mt-2"} disabled={busy} onClick={negate}><ShieldOff className="size-4"/>{t("Usar Negação","Use Negation")}</button>}
    </>,
    overlay:<>
      <Dialog open={step==="color"} onOpenChange={o=>{if(!o)setPending(null);}}>
        <DialogContent className="dos-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Escolha a cor","Choose the color")}</DialogTitle><DialogDescription>{t("A cor vale só para este descarte.","The color applies to this pile only.")}</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-3">{COLORS.map(c=><button key={c} className={cn("h-20 rounded-2xl font-bold shadow-card",COLOR_BG[c])} onClick={()=>pending&&proceed({...pending,color:c})}>{({r:t("Vermelho","Red"),y:t("Amarelo","Yellow"),g:t("Verde","Green"),b:t("Azul","Blue")})[c]}</button>)}</div>
        </DialogContent>
      </Dialog>
      <Dialog open={step==="interdict"} onOpenChange={o=>{if(!o)setPending(null);}}>
        <DialogContent className="dos-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Qual descarte interditar?","Which pile do you want to close?")}</DialogTitle><DialogDescription>{t("Cada adversário não poderá usá-lo na próxima vez.","Each opponent cannot use it on their next turn.")}</DialogDescription></DialogHeader>
          <div className="flex justify-center gap-3">{game.piles.map(p=><button key={p.id} className="rounded-2xl p-1 hover:bg-white/10" onClick={()=>pending&&proceed({...pending,interdict:p.id})}><DosCard card={p.top} size="md" mirrorAs={game.lastWild}/></button>)}</div>
        </DialogContent>
      </Dialog>
      <Dialog open={step==="target"} onOpenChange={o=>{if(!o)setPending(null);}}>
        <DialogContent className="dos-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Quem você quer investigar?","Whose hand do you want to see?")}</DialogTitle><DialogDescription>{t("Você verá as cartas dessa pessoa por 10 segundos.","You will see their cards for 10 seconds.")}</DialogDescription></DialogHeader>
          <div className="grid gap-2">{liveIds.filter(id=>id!==me).map(id=><button key={id} className={btn+" justify-start"} onClick={()=>pending&&proceed({...pending,target:id})}><PlayerAvatar id={id} name={nameOf(id)} size="sm" portrait={portrait(players.find(p=>p.id===id),id)}/>{nameOf(id)} · {game.counts[id]}</button>)}</div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!game.reaction&&game.reaction.target===me&&!pending} onOpenChange={()=>{}}>
        <DialogContent onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()} className="dos-theme glass-strong max-w-sm rounded-3xl [&>button:last-child]:hidden">
          <DialogHeader><DialogTitle>{t(`${nameOf(game.reaction?.source)} bloqueou você`,`${nameOf(game.reaction?.source)} blocked you`)}</DialogTitle><DialogDescription>{game.reaction?.eat?t(`Você perderia a vez e comeria ${game.reaction.eat} cartas. Usar a Negação?`,`You would lose the turn and take ${game.reaction.eat} cards. Use Negation?`):t("Você perderia a vez. Usar a Negação?","You would lose your turn. Use Negation?")} {Math.max(0,Math.ceil(((game.reaction?.deadline??0)-now)/1000))}s</DialogDescription></DialogHeader>
          <div className="grid grid-cols-2 gap-2"><button className={btn} disabled={busy} onClick={()=>act({type:"decline"})}>{t("Aceitar","Accept")}</button><button className={hot} disabled={busy} onClick={negateReaction}><ShieldOff className="size-4"/>{t("Negar","Negate")}</button></div>
        </DialogContent>
      </Dialog>
      <Dialog open={game.phase==="accomplice"&&game.accomplice?.id===me} onOpenChange={()=>{}}>
        <DialogContent onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()} className="dos-theme glass-strong max-w-sm rounded-3xl [&>button:last-child]:hidden">
          <DialogHeader><DialogTitle>{t("Regra da Cumplicidade","Complicity rule")}</DialogTitle><DialogDescription>{t(`Você vai comer ${game.accomplice?.n} cartas. Escolha um adversário para dividir: você fica com ${Math.ceil((game.accomplice?.n??0)/2)} e ele com ${Math.floor((game.accomplice?.n??0)/2)}.`,`You must take ${game.accomplice?.n} cards. Pick an opponent to split them: you keep ${Math.ceil((game.accomplice?.n??0)/2)}, they take ${Math.floor((game.accomplice?.n??0)/2)}.`)}</DialogDescription></DialogHeader>
          <div className="grid gap-2">{liveIds.filter(id=>id!==me).map(id=><button key={id} className={btn+" justify-start"} disabled={busy} onClick={()=>act({type:"accomplice",target:id})}><PlayerAvatar id={id} name={nameOf(id)} size="sm" portrait={portrait(players.find(p=>p.id===id),id)}/>{nameOf(id)} · {game.counts[id]}</button>)}</div>
        </DialogContent>
      </Dialog>
      {typeof document!=="undefined"&&createPortal(<>
        {(callEffects.length>0||catchEffects.length>0)&&<div className="pointer-events-none fixed inset-0 z-[78] flex flex-col items-center justify-center gap-2 px-4">
          {callEffects.map(e=><div key={e.id} role="status" aria-live="assertive" className="flex items-center justify-center">
            <div className="uno-voice-banner dos-voice-banner relative flex max-w-[92vw] items-center gap-3 rounded-3xl border-2 border-orange-400/70 bg-[#1a0907]/95 p-4 shadow-[0_0_60px_#f9731688]">
              <div className="rounded-full border-[4px] border-orange-400 p-1 shadow-[0_0_20px_#f97316]"><PlayerAvatar id={e.by} name={e.name} size="lg" portrait={portrait(players.find(p=>p.id===e.by),e.by)}/></div>
              <div className="min-w-0">
                <p className="mb-1 max-w-[13rem] truncate text-sm font-black text-orange-200">{e.name}</p>
                <div className="relative flex min-h-16 items-center justify-center rounded-3xl border-[3px] border-orange-200 bg-white px-4 py-2 shadow-xl">
                  <span className="font-display text-5xl font-black italic leading-none tracking-tight text-red-700">{e.n===3?"TRES!":"DOS!"}</span>
                  <span className="absolute -bottom-2 left-3 size-4 rotate-45 border-b-[3px] border-r-[3px] border-orange-200 bg-white"/>
                </div>
              </div>
            </div>
          </div>)}
          {catchEffects.map(e=>{const target=e.target_name??nameOf(e.target);return <div key={e.id} role="status" aria-live="assertive" className="uno-catch-banner pointer-events-auto w-full max-w-[340px] rounded-3xl border-2 border-rose-400/80 bg-[#1a0907]/95 p-3 text-center shadow-[0_0_35px_#fb718566]">
            <div className="mx-auto mb-2 flex w-fit items-center justify-center gap-2 rounded-2xl border-2 border-amber-200 bg-white px-4 py-1.5 shadow-lg"><ShieldAlert className="size-6 text-rose-700" aria-hidden/><span className="font-display text-3xl font-black italic leading-none tracking-tight text-red-700">{t(`SEM ${callWord}!`,`NO ${callWord}!`)}</span></div>
            <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
              <div className="flex min-w-0 flex-col items-center gap-1"><div className="rounded-full border-[3px] border-amber-300 p-1"><PlayerAvatar id={e.by} name={e.name} size="lg" portrait={portrait(players.find(p=>p.id===e.by),e.by)}/></div><span className="w-full break-words text-sm font-black leading-tight text-amber-100">{e.name}</span></div>
              <span className="text-[11px] font-bold text-white/90">{t("denunciou","caught")}<span aria-hidden className="block text-2xl leading-none text-rose-300">→</span></span>
              <div className="flex min-w-0 flex-col items-center gap-1"><div className="rounded-full border-[3px] border-rose-400 p-1"><PlayerAvatar id={e.target!} name={target} size="lg" portrait={portrait(players.find(p=>p.id===e.target),e.target!)}/></div><span className="w-full break-words text-sm font-black leading-tight text-rose-100">{target}</span></div>
            </div>
            <p className="mt-2 text-xs font-bold text-rose-200">{t(`+${e.n??2} cartas para ${target}`,`+${e.n??2} cards for ${target}`)}</p>
            <button type="button" onClick={()=>setDismissed(prev=>new Set([...prev,e.id]))} className="mt-1 rounded-lg px-2 py-1 text-[10px] font-semibold text-white/65">{t("Toque para fechar","Tap to dismiss")}</button>
          </div>;})}
        </div>}
        {penaltyEffects.map(e=><PenaltyFlight key={e.id} target={e.target!} amount={e.n!} at={e.at}/>)}
        {negationEffects.map(e=><div key={e.id} className="uno-negation-symbol" role="status" aria-label={t("Efeito anulado","Effect negated")}><ShieldOff/></div>)}
      </>,document.body)}
      {tresFx&&typeof document!=="undefined"&&createPortal(<DosTresIntro key={tresFx.id} renewed={tresFx.renewed} card={tresFx.card} en={en}/>,document.body)}
      {game.detective&&now<game.detective.until&&<div className="fixed inset-x-2 top-20 z-[65] mx-auto max-w-lg rounded-2xl border border-orange-300/50 bg-[#1a0907]/95 p-3 shadow-2xl backdrop-blur-xl">
        <p className="mb-2 flex items-center gap-2 text-sm font-bold text-orange-200"><Eye className="size-4"/>{t(`Detetive · ${nameOf(game.detective.target)}`,`Detective · ${nameOf(game.detective.target)}`)} · {Math.ceil((game.detective.until-now)/1000)}s</p>
        <div className="flex flex-wrap justify-center gap-1">{game.detective.cards.map((c,i)=><DosCard key={i} card={c} size="sm" mirrorAs={game.lastWild}/>)}</div>
      </div>}
    </>,
  };
  const effectNotices=noticeEffects.map(e=><div key={e.id} role="status" onClick={()=>setDismissed(prev=>new Set([...prev,e.id]))}
    className="glass-strong flex min-h-12 cursor-pointer items-center gap-3 rounded-2xl border border-orange-300/40 bg-[#1a0907]/95 px-3 py-2 text-sm shadow-glow animate-pop">
    <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-orange-500/25 text-orange-200">{noticeIcon(e)}</span>
    <span className="min-w-0 flex-1 font-semibold leading-snug">{describe(e)}</span><Close className="size-4 shrink-0 text-white/50" aria-hidden/>
  </div>);
  const ruleNotice=mine&&game.par.includes(me)?<div role="status" className="relative z-20 rounded-xl border border-yellow-300/40 bg-[#1a0907]/95 px-3 py-2 text-center text-xs font-bold text-yellow-200">{t("Coringa Par: só números pares nesta vez.","Even Wild: only even numbers this turn.")}{canNegate&&!battle&&<button type="button" className="ml-2 rounded-lg border border-white/20 px-2 py-1" disabled={busy} onClick={negate}>{t("Negar","Negate")}</button>}</div>
    :mine&&!battle&&canNegate?<div role="status" className="relative z-20 rounded-xl border border-orange-300/40 bg-[#1a0907]/95 px-3 py-2 text-center text-xs font-bold text-orange-200">{t("Há uma restrição contra você.","A restriction is against you.")}<button type="button" className="ml-2 rounded-lg border border-white/20 px-2 py-1" disabled={busy} onClick={negate}>{t("Usar Negação","Use Negation")}</button></div>:undefined;
  const notices=ruleNotice||effectNotices.length?<>{ruleNotice}{effectNotices}</>:undefined;
  return <div className={cn("dos-table flex min-h-0 flex-1 flex-col",game.tres&&"dos-tres")} data-tres={game.tres?"true":undefined} data-crowd={crowd}>
    <GameTable state={state} busy={busy} actions={actions} variant={variant} notices={notices}/>
  </div>;
}

/** Full-screen TRES opening: everything catches fire, the third pile rises from the flames, then the table returns. */
function DosTresIntro({renewed,card,en}:{renewed:boolean;card:string;en:boolean}){
  return <div className="dos-tres-intro" role="status" aria-live="assertive" aria-label={en?"TRES mode activated":"Modo TRES ativado"}>
    <div className="dos-tres-glow" aria-hidden/>
    <div className="dos-tres-flames" aria-hidden>{Array.from({length:26},(_,i)=><i key={i} style={{"--f":i,"--h":`${45+(i*37)%55}%`,"--d":`${-((i*7)%10)/10}s`} as CSSProperties}/>)}</div>
    <div className="dos-tres-embers" aria-hidden>{Array.from({length:18},(_,i)=><b key={i} style={{"--x":`${(i*53)%100}%`,"--d":`${(i%6)*.22}s`} as CSSProperties}/>)}</div>
    <div className="dos-tres-rise" aria-hidden><div className="dos-tres-deck"><DosBack size="lg" className="dos-tres-back"/><DosCard card={card} size="lg" className="dos-tres-face"/></div></div>
    <div className="dos-tres-title"><strong>TRES!</strong><span>{renewed?(en?"TRES mode renewed":"Modo TRES renovado"):(en?"TRES mode activated":"Modo TRES ativado")}</span><small>{en?"3 plays · draw 3 · call TRES":"3 jogadas · compra 3 · grite TRES"}</small></div>
  </div>;
}

/** Big table announcement for a DOS card, reusing the UNO Pro splash kinds. */
function dosPower(card:string):PowerKind|null{
  const s=/^[rygb]/.test(card)?card.slice(1):card;
  return ({S:"skip",R:"reverse",D:"draw2",D4:"draw4",T:"draw2back",L:"lock",W:"wild",W4:"draw4",W5:"draw5",WD:"double",X:"detective",B:"bomb",N:"negation",Q:"mirror"} as Record<string,PowerKind>)[s]??null;
}
function noticeIcon(e:DosEffect){
  switch(e.type){
    case "trava":return <Link2 className="size-5"/>;
    case "interdict":return <OctagonX className="size-5"/>;
    case "lock":return <LockKeyhole className="size-5"/>;
    case "bomb":return <Bomb className="size-5"/>;
    case "detective":return <Eye className="size-5"/>;
    case "accomplice":return <Megaphone className="size-5"/>;
    case "tres_end":return <Flame className="size-5"/>;
    case "attack":case "double":return <span className="font-black">+{e.n}</span>;
    case "par":return <span className="text-xs font-black">PAR</span>;
    default:return <Ban className="size-5"/>;
  }
}
