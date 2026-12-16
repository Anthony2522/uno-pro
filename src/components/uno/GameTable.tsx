import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, type ComponentType, type ComponentProps } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Eye, Hand, Loader2, Megaphone, RotateCcw, RotateCw, Shield, ShieldAlert, SkipForward, WifiOff, Sword, LockKeyhole, Bot, Settings2, Ban, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle,DialogTrigger } from "@/components/ui/dialog";
import type { RoomState } from "@/lib/uno/api";
import { cardLabel, cardValue, sameCardFace, COLOR_NAMES, isPlayable, isWild, type CardColor } from "@/lib/uno/cards";
import { useLanguage } from "@/lib/uno/i18n";
import { sfx, primeSound } from "@/lib/uno/sound";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./ColorPicker";
import {HandCardsGuide} from "./HowToPlayDialog";
import { PlayerAvatar } from "./PlayerAvatar";
import { PlayerStatsButton } from "./PlayerStats";
import { CardBack, UnoCard } from "./UnoCard";
import {SandboxCardPicker} from "./SandboxCardPicker";
import {ArenaStars, DeckVortex} from "./ArenaSpace";
import {SeatName,arenaSeats,arenaSeatStyle,arenaSeatTop} from "./SharedArena";
import {DiscardImpact,PowerSplash,powerKind,fxColor,type Splash,type PowerKind,PRO_DEAL,ProDealShow} from "./PlayFx";

const RING: Record<string, string> = { r: "ring-uno-r", y: "ring-uno-y", g: "ring-uno-g", b: "ring-uno-b" };
const DOT: Record<string, string> = { r: "bg-uno-r", y: "bg-uno-y", g: "bg-uno-g", b: "bg-uno-b" };

export type GameActions = {
  play: (card: string, color?: CardColor, targetId?: string) => void;
  draw: () => void;
  end: () => void;
  accept: () => void;
  pressNine: () => void;
  uno: () => void;
  catchUno: () => void;
  negate: (color:CardColor)=>void;
  chooseDetectiveTarget: (id:string)=>void;
  resolveDetective: (color:CardColor)=>void;
  resolveWildColor: (color:CardColor)=>void;
  acceptSkip: ()=>void;
  sandboxSwitch?: ((id:string)=>void)|undefined;
  sandboxGrant?: ((kind:string)=>void)|undefined;
  sandboxToggleBot?: (()=>void)|undefined;
};

// Preserve the seat width. Measure actual rendered text, not nickname length:
 // narrow and wide letters, font loading, and active-seat styling all affect fit.

// Variant hooks change artwork, legal moves and special controls only. The
// arena, hand, seats, controls, timings and animations below are the original UI.
export type TableVariant = {
  Card: ComponentType<ComponentProps<typeof UnoCard>>;
  Back: ComponentType<ComponentProps<typeof CardBack>>;
  label: (card:string)=>string;
  rank: (card:string)=>number;
  canPlay: (card:string)=>boolean;
  canDraw: boolean;
  canEnd: boolean;
  canUno: boolean;
  counter: (card:string)=>boolean;
  handGuide: (trigger:ReactNode)=>ReactNode;
  portraitClass: (id:string)=>string;
  portrait: (id:string)=>{avatar_index:number;avatar_url:string|null};
  seatExtra: (id:string)=>ReactNode;
  seatTokens?: (id:string)=>ReactNode;
  powerControls: ReactNode;
  sandboxControls?: ReactNode;
  minimum: number;
  frozen: boolean;
  sandbox: boolean;
  spectatorNotice?: string | undefined;
  discardEffect?: (card:string)=>ReactNode;
  thunderEffect?: (seed:number,card:string)=>ReactNode;
  handFace?: (card:string)=>string;
  overlay?: ReactNode;
  /** "pro" keeps the classic UNO Pro look (throw flights, deal show, table polish) for a variant. */
  look?: "pro";
  /** Replaces the single draw/discard stack; receives the card hidden under a flight in progress. */
  center?: (cover:{pile?:number|undefined;card:string}|null,landing:{id:number;card:string;special:boolean;pile?:number|undefined}|null)=>ReactNode;
  /** Maps a played card to its big announcement (UNO Pro look only). */
  powerKind?: (card:string)=>PowerKind|null;
  /** Cards (multiset) just drawn, highlighted in the hand. */
  fresh?: string[];
  /** Cards (multiset) temporarily lifted out of the hand, for example into a selection tray. */
  hidden?: string[];
  /** Tapping a hand card calls this instead of playing it. */
  onCard?: (card:string)=>void;
  turnMs?: number;
  callLabel?: string;
  catchLabel?: string;
  callHint?: string;
  catchHint?: string;
  debtHint?: ReactNode;
  /** Rendered between the table and the hand, for example a selection tray. */
  aboveHand?: ReactNode;
};
export function GameTable({ state, busy, actions, notices, variant }: { state: RoomState; busy: boolean; actions: GameActions; notices?: ReactNode; variant?: TableVariant }) {
  const Face=variant?.Card??UnoCard, Back=variant?.Back??CardBack;
  const pro=!variant||variant.look==="pro";
  const game = state.game!;
  const {language,tr}=useLanguage();
  const me = state.me;
  const isSpectator=!!state.members.find(p=>p.id===me)?.spectator;
  const serverOffset=useMemo(()=>Date.now()-Date.parse(state.server_now),[state.server_now]);
  const dealEnd=game.deal_ends_at?Date.parse(game.deal_ends_at)+serverOffset:0;
  const [pendingNegation,setPendingNegation]=useState(false);
  const [detectiveDismissed,setDetectiveDismissed]=useState(false);
  const [clock,setClock] = useState(Date.now());
  const dealing=clock<dealEnd;
  // UNO Pro deals in six seconds: shuffle, dealing flights, then the first card is revealed.
  // No Mercy keeps its own eight-second opening.
  const dealDuration=pro?PRO_DEAL.total:8000;
  const dealElapsed=Math.max(0,dealDuration-(dealEnd-clock));

  const lastMoveId=useRef<number|null>(null);
  const animatedCutMoves=useRef(new Set<number>());
  const motionTimers=useRef(new Map<number,ReturnType<typeof setTimeout>>());
  const [flights,setFlights]=useState<Array<{id:number;card:string;mirrorAs:string|null|undefined;fromX:number;fromY:number;toX:number;toY:number;flip:boolean}>>([]);
  // Classic table only: landing impact on the discard pile and the special-card announcement.
  const [landing,setLanding]=useState<{id:number;card:string;special:boolean;pile?:number|undefined}|null>(null);
  const [splash,setSplash]=useState<Splash|null>(null);
  useEffect(()=>{if(!landing)return;const t=setTimeout(()=>setLanding(v=>v===landing?null:v),800);return()=>clearTimeout(t);},[landing]);
  useEffect(()=>{if(!splash)return;const t=setTimeout(()=>setSplash(v=>v===splash?null:v),1550);return()=>clearTimeout(t);},[splash]);
  const [cutFlights,setCutFlights]=useState<Array<{id:number;by:string;name:string;card:string;mirrorAs:string|null|undefined;fromX:number;fromY:number;nearX:number;nearY:number;toX:number;toY:number;size:number;angle:number}>>([]);
  const [pileCover,setPileCover]=useState<{id:number;card:string;pile?:number|undefined}|null>(null);
  const [impact,setImpact]=useState<{id:number;card:string}|null>(null);
  const [storm,setStorm]=useState<{id:number;card:string}|null>(null);
  const hasThunder=!!variant?.thunderEffect;
  useEffect(()=>{if(storm===null)return;const timer=setTimeout(()=>setStorm(v=>v===storm?null:v),1150);return()=>clearTimeout(timer);},[storm]);
  useEffect(()=>{if(!hasThunder)return;const unlock=()=>primeSound();window.addEventListener("pointerdown",unlock);window.addEventListener("keydown",unlock);return()=>{window.removeEventListener("pointerdown",unlock);window.removeEventListener("keydown",unlock);};},[hasThunder]);
  const handViewportRef=useRef<HTMLDivElement|null>(null);
  const [fitColumns,setFitColumns]=useState(6);
  const [handOrder,setHandOrder]=useState<"sequence"|"color">(()=>{
    try{return localStorage.getItem("unopro.hand.order")==="color"?"color":"sequence";}catch{return "sequence";}
  });
  const [handStyle,setHandStyle]=useState<"standard"|"fan">(()=>{
    try{return localStorage.getItem("unopro.hand.style")==="fan"?"fan":"standard";}catch{return "standard";}
  });
  const [cutRetryUntil,setCutRetryUntil]=useState(0);
  useEffect(()=>{
    try{localStorage.setItem("unopro.hand.order",handOrder);localStorage.setItem("unopro.hand.style",handStyle);}catch{/* Private browsing */}
  },[handOrder,handStyle]);
  const handFan=handStyle==="fan";
  const clockDeadlineMs=variant?.turnMs??20000;
  useEffect(()=>{const t=setInterval(()=>setClock(Date.now()),dealing?40:350);return()=>clearInterval(t);},[dealing]);
  useEffect(()=>()=>{for(const timer of motionTimers.current.values())clearTimeout(timer);},[]);
  const byId = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);
  const roundEnding=!!game.round_ends_at;
  const reactingToSkip=!!game.skip_reaction && game.skip_reaction.target===me && !roundEnding;
  const myTurn = game.current_player === me && !game.skip_reaction && !roundEnding && !dealing && !variant?.frozen;
  const forcedByBeer = myTurn && !!game.beer_remaining?.includes(me);
  const lockedColor = myTurn && game.lock_remaining?.includes(me) ? game.lock_color : null;
  const hand = useMemo(()=>{
    const colors=["b","y","g","r"], special=["R","S","H","E","L","V","C","A","W","D","T","W4","W5","WD","X","B","N","P","M","Q"];
    const col=(c:string)=>colors.indexOf(c[0]??"")===-1?4:colors.indexOf(c[0]??"");
    const rank=(c:string)=>{if(variant)return variant.rank(c);const v=cardValue(c);return /^\d$/.test(v)?Number(v):10+Math.max(0,special.indexOf(v));};
    return [...game.my_hand].sort((a,b)=>handOrder==="color"
      ?col(a)-col(b)||rank(a)-rank(b)
      :rank(a)-rank(b)||col(a)-col(b));
  },[game.my_hand,handOrder,variant]);
  const shown=useMemo(()=>{
    if(!variant?.hidden?.length)return hand;
    const left=[...variant.hidden];
    return hand.filter(c=>{const i=left.indexOf(c);if(i<0)return true;left.splice(i,1);return false;});
  },[hand,variant?.hidden]);

  // Opponents in seat order, starting with whoever plays after me.
  const opponents = useMemo(() => {
    const order = game.turn_order;
    const myIdx = order.indexOf(me);
    const rotated = myIdx >= 0 ? [...order.slice(myIdx + 1), ...order.slice(0, myIdx)] : order;
    return rotated.map((id) => byId.get(id)).filter((m): m is NonNullable<typeof m> => !!m);
  }, [game.turn_order, me, byId]);


  // Seats stay in turn-order around the ellipse; reversing changes direction, not seats.
  const seatIds=isSpectator?opponents.map(p=>p.id):[me,...opponents.map(p=>p.id)];
  const headToHead=!isSpectator&&seatIds.length===2;
  const seats=arenaSeats(seatIds,isSpectator);
  const seatById=new Map(seats.map(p=>[p.id,p]));
  const dealOrder=game.turn_order;
  const totalDeal=dealOrder.length*state.room.initial_cards;
  const dealStep=!pro?6100/Math.max(1,totalDeal):(PRO_DEAL.dealEnd-PRO_DEAL.dealStart-PRO_DEAL.flight)/Math.max(1,totalDeal);
  const completed=!pro
    ?Math.max(0,Math.min(totalDeal,Math.floor((dealElapsed-1000-260)/dealStep)+1))
    :Math.max(0,Math.min(totalDeal,Math.floor((dealElapsed-PRO_DEAL.dealStart-PRO_DEAL.flight)/dealStep)+1));
  const visibleCount=(id:string,full:number)=>!dealing?full:Math.max(0,Math.min(full,Math.ceil((completed-dealOrder.indexOf(id))/Math.max(1,dealOrder.length))));
  const flightCards=dealing&&!pro?Array.from({length:totalDeal},(_,i)=>i).flatMap(i=>{
    const age=dealElapsed-1000-i*dealStep;
    const target=seatById.get(dealOrder[i%dealOrder.length]??"");
    if(!target||age<0||age>260)return [];
    const t=age/260, eased=1-(1-t)*(1-t);
    return [{i,x:38+(target.x-38)*eased,y:50+(target.y-50)*eased-10*Math.sin(t*Math.PI),rotation:(target.x-38)*t*.65,scale:1-.48*t}];
  }):[];
  const pending = game.pending_draw || 0;
  const effectiveCard=(c:string)=>c==="Q"?(game.last_wild||"W"):c;
  const counterCard=(c:string)=>{
    if(variant)return variant.counter(c);
    const e=effectiveCard(c);
    const validKind=state.room.rules.stack &&
      (game.pending_uncounterable?e==="W5":e==="WD"||e==="W4"||e==="W5"||cardValue(e)==="D"||cardValue(e)==="T");
    if(!validKind)return false;
    if(game.powerless_remaining?.includes(me))return false;
    // Lock applies on the player’s own turn, not to earlier jump-in chances.
    if(myTurn&&game.lock_remaining?.includes(me)&&game.lock_color &&
       (isWild(c)||c[0]!==game.lock_color))return false;
    return game.legal_draw_counters===undefined||!myTurn||!pending||
      game.legal_draw_counters.includes(c);
  };
  const hasNegation=!variant&&(game.my_hand.includes("N")||(game.last_wild==="N"&&game.my_hand.includes("Q")));
  const lastPrivateNotice=useRef<number|null>(null);
  useEffect(()=>{
    const notice=game.private_notice;
    if(!notice||lastPrivateNotice.current===notice.nonce)return;
    lastPrivateNotice.current=notice.nonce;
    if(Date.now()-new Date(notice.at).getTime()<9000 &&
      notice.kind!=="auto_pass")
      toast.info(tr(notice.message),{duration:4600});
  },[game.private_notice?.nonce]);
  const [recentDraw,setRecentDraw] = useState<{card:string;nonce:number;at:number}|null>(null);
  const lastDrawMoveId=useRef<number|null>(null);
  const drawMoveTimers=useRef(new Map<number,ReturnType<typeof setTimeout>>());
  const [drawFlights,setDrawFlights]=useState<Array<{id:number;fromX:number;fromY:number;toX:number;toY:number}>>([]);
  useEffect(()=>()=>{for(const timer of drawMoveTimers.current.values())clearTimeout(timer);},[]);
  const lastSeenDraw = useRef<number|null>(null);
  useEffect(()=>{
    const d=game.last_draw;
    if(!d || lastSeenDraw.current===d.nonce)return;
    lastSeenDraw.current=d.nonce;
    const age=Date.now()-new Date(d.at).getTime();
    if(age<0||age>8000)return;
    setRecentDraw({card:d.card,nonce:d.nonce,at:new Date(d.at).getTime()});

  },[game.last_draw?.nonce]);
  const freshIndex=recentDraw?shown.lastIndexOf(recentDraw.card):-1;
  const freshSet=useMemo(()=>{
    const out=new Set<number>();
    for(const c of variant?.fresh??[]){for(let i=shown.length-1;i>=0;i--)if(shown[i]===c&&!out.has(i)){out.add(i);break;}}
    return out;
  },[shown,variant?.fresh]);
  const replacement=game.machine_gun_new;
  const replacementAt=replacement?new Date(replacement.at).getTime():0;
  const replacementIndex=replacement&&clock-replacementAt<6500&&clock>=replacementAt
    ?shown.lastIndexOf(replacement.card):-1;
  const detectiveActive=!!game.detective&&clock<new Date(game.detective.expires_at).getTime()&&!detectiveDismissed;
  const detectiveColorOpen=!!game.detective_pending_color&&!game.detective_pending_target&&
    (!game.detective||clock>=new Date(game.detective.expires_at).getTime()||detectiveDismissed);
  const played = game.turn_cards || [];
  const nine = game.nine;
  const canPlay = (c:string) => {
    if(variant)return !busy&&!dealing&&!variant.frozen&&variant.canPlay(c);
    if(dealing || busy || nine || game.detective_pending_player || game.wild_color_pending_player || game.vortex_pending || forcedByBeer)return false;
    if(game.powerless_remaining?.includes(me) && !/^[rygb][0-9]$/.test(c))return false;
    if(lockedColor && (isWild(c) || c[0]!==lockedColor))return false;
    if(!myTurn)return state.room.rules.cut &&
      clock>=new Date(game.cut_available_at??game.turn_started_at).getTime() &&
      clock>=Math.max(cutRetryUntil,new Date(game.cut_retry_at||0).getTime()) &&
      sameCardFace(c,game.top_card) && (!pending || counterCard(c));
    if(pending&&!played.length)return counterCard(c);
    if(!played.length)return isPlayable(c,game.top_card,game.current_color);
    const first=played[0]!,last=played[played.length-1]!;
    const same=cardValue(first)===cardValue(effectiveCard(c));
    const diff=Number(cardValue(c))-Number(cardValue(last));
    const sequential=/^\d$/.test(cardValue(c))&&/^\d$/.test(cardValue(last))&&c[0]===last[0]&&Math.abs(diff)===1;
    if(played.length===1)return (state.room.rules.repeat&&same)||(state.room.rules.sequence&&sequential);
    const mode=cardValue(played[0]!)===cardValue(played[1]!)?"repeat":"sequence";
    if(mode==="repeat")return state.room.rules.repeat&&same;
    const prev=Number(cardValue(played[1]!))-Number(cardValue(played[0]!));
    return state.room.rules.sequence&&sequential&&Math.sign(diff)===Math.sign(prev);
  };
  const canDrawNormal=variant?myTurn&&variant.canDraw:myTurn&&!forcedByBeer&&!game.has_drawn&&!played.length&&!pending&&!nine&&!game.detective_pending_player&&!game.wild_color_pending_player&&!game.vortex_pending;
  // Only offer the extra draw button when the hand has no valid move. The pile remains available for strategic draws.
  const hasPlayableNormal=variant?hand.some(variant.canPlay):hand.some(c=>{
    if(game.powerless_remaining?.includes(me)&&!/^\d$/.test(cardValue(c)))return false;
    if(lockedColor&&(isWild(c)||c[0]!==lockedColor))return false;
    return isPlayable(c,game.top_card,game.current_color);
  })||(hasNegation&&!!(lockedColor||game.powerless_remaining?.includes(me)));
  const showNormalDraw=canDrawNormal&&!hasPlayableNormal;
  const canEndTurn=variant?myTurn&&variant.canEnd:myTurn&&!nine&&!forcedByBeer&&(!pending||played.length>0)&&(game.has_drawn||played.length>0)&&!game.detective_pending_player&&!game.wild_color_pending_player&&!game.vortex_pending;
  const myCount = hand.length;
  // Row-major arrangement: first row is in sorted order, second row continues it.
  // Prefer one complete row; use two only if all cards cannot fit without shrinking.
  const columnCount=Math.max(1,myCount<=fitColumns?myCount:Math.max(fitColumns,Math.ceil(myCount/2)));
  const handRows=handFan?1:myCount>fitColumns?2:1;
  useEffect(()=>{
    const view=handViewportRef.current;
    if(!view)return;
    const measure=()=>{
      const sample=view.querySelector<HTMLElement>(".uno-hand-card");
      const cw=sample?.getBoundingClientRect().width||56;
      const gap=6;
      const available=Math.max(140,view.clientWidth-16);
      setFitColumns(Math.max(1,Math.floor((available+gap)/(cw+gap))));
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(view);
    window.addEventListener("resize",measure);
    return ()=>{observer.disconnect();window.removeEventListener("resize",measure);};
  },[myCount]);
  const canUno = variant?variant.canUno:myCount===1||(myCount===2&&myTurn);
  const myPlacement=game.placements?.find(p=>p.id===me);
  const normalDeadline=new Date(game.turn_started_at).getTime()+clockDeadlineMs;
  const deadline=game.offline_deadline_at ? Math.min(normalDeadline,new Date(game.offline_deadline_at).getTime()) : normalDeadline;
  const serverClock=clock-serverOffset;
  const placementNotice=game.placement_notice;
  const placementKey=placementNotice?`${placementNotice.id}:${placementNotice.rank}:${placementNotice.at}`:null;
  const [dismissedPlacement,setDismissedPlacement]=useState<string|null>(null);
  const placementExpires=placementNotice?Date.parse(placementNotice.at)+3000:0;
  const showPlacement=!!placementNotice&&!roundEnding&&game.status==="playing"&&placementKey!==dismissedPlacement&&serverClock<placementExpires;
  useEffect(()=>{
    if(!showPlacement)return;
    const timer=setTimeout(()=>setClock(Date.now()),Math.max(0,placementExpires-(Date.now()-serverOffset))+5);
    return ()=>clearTimeout(timer);
  },[showPlacement,placementExpires,serverOffset]);
  const remaining=Math.min(clockDeadlineMs/1000,Math.max(0,Math.ceil((deadline-serverClock)/1000)));
  const hasNoDrawResponse=pending>0&&(game.can_answer_draw===false||
    (game.can_answer_draw===undefined&&!!game.pending_draw_deadline&&
    new Date(game.pending_draw_deadline).getTime()-new Date(game.turn_started_at).getTime()<10000));
  const lockedDebtColor=pending>0&&game.lock_remaining?.includes(me)?game.lock_color:null;
  const lockReplyColor=lockedDebtColor
    ?(language==="en"?({r:"red",y:"yellow",g:"green",b:"blue"} as Record<string,string>)[lockedDebtColor]:COLOR_NAMES[lockedDebtColor])
    :null;
  const revealRemaining=game.round_ends_at?Math.max(0,Math.ceil((new Date(game.round_ends_at).getTime()-clock)/1000)):0;
  const debtRemaining=pending>0&&game.pending_draw_deadline
    ?Math.max(0,Math.ceil((new Date(game.pending_draw_deadline).getTime()-serverClock)/1000)):remaining;
  const nineRemaining=nine?Math.max(0,Math.ceil((new Date(nine.deadline).getTime()-clock)/1000)):0;
  const nineReady=!!nine&&nine.eligible.includes(me)&&!nine.pressed.includes(me);
  const ownTurnSeconds=pending>0&&game.pending_draw_deadline&&played.length===0?debtRemaining:remaining;
  // Opponent portraits always display the standard 20-second turn clock.
  // Never reveal a shortened debt reply window or a bot's private decision time.
  // The real deadline still controls gameplay and the local player's countdown.
  const visualTurnProgress=Math.max(0,Math.min(100,(normalDeadline-serverClock)/clockDeadlineMs*100));
  const activeSkips=(game.effects||[]).filter(e=>e.type==="skip"&&clock>=e.show_at&&clock<e.show_at+2400);

  // Server-authoritative card moves are sent to every player. Animate a
  // one-second flight from the player's seat/hand to the discard pile.
  useEffect(()=>{
    const moves=game.card_moves||[];
    const newest=moves.at(-1)?.id??0;
    if(lastMoveId.current===null||newest<lastMoveId.current){lastMoveId.current=newest;animatedCutMoves.current.clear();setImpact(null);setStorm(null);return;}
    const arrivals=moves.filter(m=>m.id>lastMoveId.current!&&Date.now()-serverOffset-m.at<5000);
    lastMoveId.current=newest;
    if(!arrivals.length)return;
    const discard=document.querySelector<HTMLElement>("[data-discard-pile]");
    if(!discard)return;
    for(const m of arrivals){
      const target=m.pile!=null?document.querySelector<HTMLElement>(`[data-discard-pile="${m.pile}"]`)??discard:discard;
      const d=target.getBoundingClientRect();
      if(m.cut&&animatedCutMoves.current.has(m.id))continue;
      if(m.cut&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches){
        animatedCutMoves.current.add(m.id);
        if(animatedCutMoves.current.size>80)for(const id of animatedCutMoves.current)if(id<newest-80)animatedCutMoves.current.delete(id);
        const seat=Array.from(document.querySelectorAll<HTMLElement>("[data-player-seat]"))
          .find(el=>el.dataset['playerSeat']===m.by);
        const portrait=seat?.querySelector<HTMLElement>(".uno-seat-avatar");
        const origin=portrait?.getBoundingClientRect()??seat?.getBoundingClientRect();
        const fromX=origin?origin.left+origin.width/2:window.innerWidth/2;
        const fromY=origin?origin.top+origin.height/2:window.innerHeight*.72;
        const toX=d.left+d.width/2,toY=d.top+d.height/2;
        const dx=toX-fromX,dy=toY-fromY,dist=Math.max(1,Math.hypot(dx,dy));
        const step=Math.max(0,dist-Math.min(95,dist*.45));
        const nearX=fromX+dx/dist*step,nearY=fromY+dy/dist*step;
        setCutFlights(v=>[...v,{id:m.id,by:m.by,name:m.name,card:m.card,mirrorAs:m.mirror_as,
          fromX,fromY,nearX,nearY,toX,toY,size:Math.max(32,Math.min(90,origin?.width||48)),
          angle:Math.atan2(dy,dx)*180/Math.PI}]);
        setPileCover({id:m.id,card:m.previous_top});
        const impactTimer=setTimeout(()=>{
          setPileCover(v=>v?.id===m.id?null:v);
          motionTimers.current.delete(-m.id);
        },1650);
        motionTimers.current.set(-m.id,impactTimer);
        const timer=setTimeout(()=>{
          setCutFlights(v=>v.filter(f=>f.id!==m.id));
          motionTimers.current.delete(m.id);
        },3000);
        motionTimers.current.set(m.id,timer);
        continue; // the cut has its own flight; never launch the same card twice
      }
      let source:HTMLElement|null=null;
      if(m.by===me){
        source=Array.from(document.querySelectorAll<HTMLElement>("[data-hand-card]"))
          .find(el=>el.dataset['handCard']===m.card)??document.querySelector<HTMLElement>("[data-my-hand]");
      }else{
        source=Array.from(document.querySelectorAll<HTMLElement>("[data-player-seat]"))
          .find(el=>el.dataset['playerSeat']===m.by)?.querySelector<HTMLElement>("[data-seat-cards]")??null;
      }
      const r=source?.getBoundingClientRect()??d;
      const item={id:m.id,card:m.card,mirrorAs:m.mirror_as,
        fromX:r.left+r.width/2-35,fromY:r.top+r.height/2-52,
        toX:d.left+d.width/2-35,toY:d.top+d.height/2-52,flip:m.by!==me};
      const launch=()=>{setFlights(v=>[...v,item]);setPileCover({id:m.id,card:m.previous_top,pile:m.pile});};
      if(m.delay){const wait=setTimeout(launch,m.delay);motionTimers.current.set(-1e9-m.id,wait);}else launch();
      const timer=setTimeout(()=>{
        setFlights(v=>v.filter(x=>x.id!==m.id));
        if(m.lightning&&hasThunder){setStorm({id:m.id,card:m.card});sfx("thunder");}
        if((m.lightning&&!hasThunder)||(variant&&m.card.includes("~")))setImpact({id:m.id,card:m.card});
        if(pro){
          const kind=variant?.powerKind?variant.powerKind(m.card):powerKind(m.card,m.mirror_as);
          setLanding({id:m.id,card:m.mirror_as&&m.card==="Q"?m.mirror_as:m.card,special:!!kind,pile:m.pile});
          const pile=target.getBoundingClientRect();
          if(kind&&pile&&Date.now()-serverOffset-m.at<4000)
            setSplash({id:m.id,card:m.card==="Q"&&m.mirror_as?m.mirror_as:m.card,kind,name:m.name,mine:m.by===me,x:pile.left+pile.width/2,y:pile.top+pile.height/2});
        }
        setPileCover(v=>v?.id===m.id?null:v);
        motionTimers.current.delete(m.id);
      },1000+(m.delay??0));
      motionTimers.current.set(m.id,timer);
    }
  },[game.card_moves,me,serverOffset,hasThunder]);
  // All viewers animate the same anonymous purchase from the actual pile.
  useEffect(()=>{
    const moves=game.draw_moves||[];
    const newest=moves.at(-1)?.id??0;
    if(lastDrawMoveId.current===null||newest<lastDrawMoveId.current){
      lastDrawMoveId.current=newest;return;
    }
    const arrivals=moves.filter(m=>m.id>lastDrawMoveId.current!&&Date.now()-serverOffset-m.at<5000);
    lastDrawMoveId.current=newest;
    if(!arrivals.length)return;
    const pile=document.querySelector<HTMLElement>("[data-draw-pile]");
    if(!pile)return;
    const from=pile.getBoundingClientRect();
    for(const m of arrivals){
      const target=m.to===me&&!isSpectator
        ?document.querySelector<HTMLElement>("[data-my-hand]")
        :Array.from(document.querySelectorAll<HTMLElement>("[data-player-seat]"))
          .find(el=>el.dataset['playerSeat']===m.to)?.querySelector<HTMLElement>("[data-seat-cards]");
      if(!target)continue;
      const to=target.getBoundingClientRect();
      const item={id:m.id,fromX:from.left+from.width/2,fromY:from.top+from.height/2,
        toX:to.left+to.width/2,toY:m.to===me&&!isSpectator?to.top+Math.min(48,to.height/2):to.top+to.height/2};
      setDrawFlights(v=>[...v,item]);
      const timer=setTimeout(()=>{
        setDrawFlights(v=>v.filter(f=>f.id!==m.id));
        drawMoveTimers.current.delete(m.id);
      },640);
      drawMoveTimers.current.set(m.id,timer);
    }
  },[game.draw_moves,me,isSpectator,serverOffset]);
  function onCard(c: string) {
    if(variant?.onCard){variant.onCard(c);return;}
    if(variant){if(canPlay(c))actions.play(c);else{sfx("error");toast.error(tr("Essa carta não pode ser jogada agora."));}return;}
    if(dealing||game.detective_pending_player||game.wild_color_pending_player)return;
    if(!myTurn&&!isSpectator&&state.room.rules.cut&&!nine&&!busy){
      const retryAt=Math.max(cutRetryUntil,new Date(game.cut_retry_at||0).getTime());
      const openAt=new Date(game.cut_available_at??game.turn_started_at).getTime();
      if(clock<retryAt){toast.info(language==="en"?"Wait four seconds before another cut.":"Aguarde 4 segundos para tentar cortar novamente.",{duration:1600});return;}
      if(sameCardFace(c,game.top_card)&&clock<openAt){
        toast.info(language==="en"?"Cut opens two seconds after the card appears.":"O corte fica disponível 2 segundos após a carta aparecer.",{duration:1600});return;
      }
      if(!canPlay(c)){
        setCutRetryUntil(clock+4000);
        sfx("error");
        toast.info(language==="en"?"Invalid cut. Retry in 4 seconds.":"Corte inválido. Tente de novo em 4 segundos.",{duration:1600});
        return;
      }
    }
    if (!canPlay(c)) {sfx("error");toast.error(lockedColor?(language==="en"?`Lock: only ${({r:"red",y:"yellow",g:"green",b:"blue"} as Record<string,string>)[lockedColor]} cards, no wilds.`:`Cadeado: só cartas ${COLOR_NAMES[lockedColor]}, sem coringas.`):tr("Essa carta não pode ser jogada agora."),{duration:3000});return;}
    if(effectiveCard(c)==="X")setDetectiveDismissed(false);
    // A wild, even a jump-in, is placed on the discard pile before choosing its color.
    actions.play(c);
  }

  return (
    <main data-my-turn={myTurn?"true":"false"} data-current-color={game.current_color} data-dealing={dealing?"true":"false"} data-deal-phase={dealing&&pro?(dealElapsed<PRO_DEAL.dealStart?"shuffle":dealElapsed<PRO_DEAL.dealEnd?"deal":"reveal"):undefined} data-power-shake={splash&&["skip","draw4","draw5","bomb"].includes(splash.kind)?"true":"false"} className={cn("uno-game uno-photo-game mx-auto flex w-full min-h-0 flex-1 flex-col overflow-hidden px-2",roundEnding&&"pointer-events-none",!pro&&"mercy-photo-game")} data-table-variant={pro?"uno":"mercy"} data-variant-look={variant?.look}>
      {state.room.sandbox&&<div className="relative z-30 mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/45 bg-violet-500/15 px-3 py-2 text-xs">
        <p className="font-bold text-violet-100">SANDBOX · Você controla {byId.get(me)?.nickname??"Jogador"}.
          <span className="ml-1 font-normal">Toque no status do outro jogador para trocar de mão.</span>
        </p>
        <div className="flex items-center gap-2">{variant?.sandboxControls??<>{actions.sandboxToggleBot&&<Button variant="glass" size="sm" disabled={busy} onClick={actions.sandboxToggleBot} title="Alternar bot difícil no outro jogador" aria-label="Alternar bot difícil no outro jogador"><Bot className="size-4"/> {state.members.some(p=>p.bot)?"Desativar bot":"Bot difícil"}</Button>}{actions.sandboxGrant&&<SandboxCardPicker disabled={busy} onGrant={actions.sandboxGrant}/>}</>}</div>
      </div>}
      {roundEnding&&<p role="status" className="mx-auto mb-2 w-fit rounded-xl border border-warning/50 bg-navy/95 px-4 py-2 text-center text-xs font-bold text-warning shadow-glow sm:text-sm">{language==="en"?`Final card on the table · Match ends in ${revealRemaining}s`:`Última carta na mesa · Partida termina em ${revealRemaining}s`}</p>}
      <div className="uno-photo-arena" data-head-to-head={headToHead?"true":"false"} style={arenaSeatStyle(seatIds.length)}>
      <ArenaStars/>
      <section aria-label="Adversários" className="uno-opponents uno-seat-grid uno-seat-ring">
        {opponents.map((p) => {
          const turn=game.current_player===p.id&&!dealing;
          const pos=seatById.get(p.id);
          const blocked=activeSkips.some(e=>e.targets?.includes(p.id));
          // A continuous ellipse, not a flat ceiling. Only the active seat receives extra clearance.
          const seatTop=arenaSeatTop(pos?.y??10,turn);
          return (
            <div key={p.id} data-player-seat={p.id} style={{left:pos?.x+"%",top:seatTop}} role={state.room.sandbox?"button":undefined}
              tabIndex={state.room.sandbox?0:undefined}
              aria-label={state.room.sandbox?`Controlar ${p.nickname} no Sandbox`:`${p.nickname}, ${p.card_count} cartas`}
              onClick={()=>{if(state.room.sandbox)actions.sandboxSwitch?.(p.id)}}
              onKeyDown={e=>{if(state.room.sandbox&&(e.key==="Enter"||e.key===" ")){e.preventDefault();actions.sandboxSwitch?.(p.id)}}}
              className={cn("uno-seat relative flex min-w-0 flex-col items-center justify-center rounded-xl border border-white/10 bg-navy/55 py-1 transition-all",
                state.room.sandbox&&"cursor-pointer focus-visible:ring-2 focus-visible:ring-cyan",
                turn&&"uno-seat-active",
                cutFlights.some(f=>f.by===p.id)&&"uno-seat-cutting",
                !p.online&&"opacity-60")} aria-current={turn?"true":undefined}>
              <div className="uno-seat-portrait relative">
              <div className="uno-seat-avatar relative">
                {turn&&<div className="uno-avatar-fire" aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{"--flame-i":i,"--flame-delay":`${-(i%5)*.29}s`,"--flame-height":`${70+(i*17)%45}%`} as CSSProperties}/>)}</div>}
                {variant?<PlayerAvatar id={p.id} name={p.nickname} portrait={variant.portrait(p.id)} size="sm" className={cn("relative z-10",variant.portraitClass(p.id))}/>:<PlayerAvatar id={p.id} name={p.nickname} size="sm" className="relative z-10"/>}
                {variant?.seatTokens?.(p.id)}
                {turn&&!roundEnding&&<svg className="uno-turn-ring" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
                  <path className="uno-turn-ring-track" d="M50 7 H75 Q93 7 93 25 V75 Q93 93 75 93 H25 Q7 93 7 75 V25 Q7 7 25 7 Z"/>
                  <path className="uno-turn-ring-progress" d="M50 7 H75 Q93 7 93 25 V75 Q93 93 75 93 H25 Q7 93 7 75 V25 Q7 7 25 7 Z"
                    pathLength={100} strokeDasharray="100 100" strokeDashoffset={100-visualTurnProgress}/>
                </svg>}
                {blocked&&<div className="uno-seat-blocked pointer-events-none absolute -inset-1 z-20 grid place-items-center rounded-full">
                  <Ban aria-label="Jogador bloqueado" className="size-7"/>
                </div>}
              </div>
                {/* Presence lives outside the scaled portrait, including its glow. */}
                <span className={cn("uno-table-presence-dot rounded-full ring-2 ring-navy",p.online?"bg-success":"bg-muted-foreground/60")} role="img" aria-label={p.online?"Online":"Offline"}/>
              </div>
              <SeatName name={p.nickname}/>
              <div data-seat-cards className="flex items-center justify-center gap-1" aria-label={`${p.card_count} ${language==="en"?"cards":"cartas"}`}>
                <span className="relative flex h-4 w-3 items-center"><Back size="xs" className="!absolute !h-4 !w-2.5 !rounded-[2px] shadow-sm"/></span>
                <span key={dealing?visibleCount(p.id,p.card_count):"n"} className={cn("text-xs font-black tabular-nums text-white",dealing&&!variant&&"uno-deal-count-pop")}>{visibleCount(p.id,p.card_count)}</span>
                {(game.shields?.[p.id]||0)>0&&<Shield className="size-3 text-cyan" aria-label="Escudo ativo"/>}
                {(game.swords?.[p.id]||0)>0&&<Sword className="size-3 text-amber-300" aria-label="Espada ativa"/>}
                {!p.online&&<WifiOff className="size-3 text-white/50"/>}{variant?.seatExtra(p.id)}
              </div>
              {!state.room.local_only && !p.bot && p.online_stats && <PlayerStatsButton name={p.nickname} stats={p.online_stats} wallet={p.wallet} compact/>}
            </div>
          );
        })}
        {!isSpectator&&<div data-player-seat={me} style={{left:"50%",top:"90%"}} aria-current={myTurn?"true":undefined}
          className={cn("uno-seat uno-local-seat",myTurn&&"uno-local-seat-hidden",cutFlights.some(f=>f.by===me)&&"uno-seat-cutting")} aria-hidden={myTurn?true:undefined}>
          <div className="uno-seat-avatar relative">
            {variant?<PlayerAvatar id={me} name={byId.get(me)?.nickname??"Você"} portrait={variant.portrait(me)} size="sm" className={cn("relative z-10",variant.portraitClass(me))}/>:<PlayerAvatar id={me} name={byId.get(me)?.nickname??"Você"} size="sm" className="relative z-10"/>}
            {variant?.seatTokens?.(me)}
          </div>
          <SeatName name={byId.get(me)?.nickname??"Você"}/>
          <span data-seat-cards className="text-xs font-bold">{visibleCount(me,myCount)}</span>
        </div>}
      </section>

      {/* Table */}
      <section aria-label="Mesa" className="uno-table relative flex min-h-0 flex-1 flex-col items-center justify-center gap-2 py-2">


        {nine&&typeof document!=="undefined"&&createPortal(
          <div className="uno-nine-overlay">
          <div className="uno-nine-panel w-[min(92vw,22rem)] rounded-3xl border-2 border-red-400/80 bg-red-950/95 p-3 text-center shadow-[0_0_50px_#ff383870]" role="alert">
            <p className="font-display text-base font-black text-white">{language==="en"?"9 CHALLENGE":"REGRA DO 9"}</p>
            {nineReady?
              <button type="button" disabled={busy} onClick={actions.pressNine}
                className="uno-nine-press mx-auto mt-2 grid size-[min(34vw,9.5rem)] place-items-center rounded-full border-[6px] border-red-200 bg-red-500 font-display text-[5.5rem] font-black leading-none text-white shadow-[0_10px_0_#8b1010,0_0_30px_#ff3838] active:translate-y-1 active:shadow-[0_4px_0_#8b1010]" aria-label="Apertar 9">9</button>
              :<p className="py-5 font-display text-lg font-black text-white">{nine.source===me?"VOCÊ ESTÁ SALVO!":"AGUARDANDO OS OUTROS"}</p>}
            <p className="mt-2 text-xs font-bold text-red-100">{language==="en"?"Last player draws cards":"ÚLTIMO A APERTAR COME CARTAS"}</p>
          </div>
          </div>,document.body
        )}
        {/* UNO Pro shows the skip with its own splash; seats still get the blocked badge. */}
        {variant&&activeSkips.length>0&&<div className="uno-central-skip pointer-events-none absolute inset-0 z-30 flex items-center justify-center" aria-hidden>
          <Ban className="uno-central-skip-icon size-24 animate-pop"/>
        </div>}
        <div className="uno-stack relative z-10 flex items-center gap-4 sm:gap-8">
          {variant?.center?variant.center(pileCover,landing):<>
          <DeckVortex/>
          {variant&&pending>0&&<div className="mercy-pile-debt" role="status" aria-live="polite">{pending>0&&<div key={pending} data-draw-total className="uno-debt-badge pointer-events-none shrink-0 rounded-xl border px-2.5 py-0.5 font-display text-lg font-black tabular-nums text-white" aria-label={`${pending} cartas de come acumuladas`}>+{pending}</div>}</div>}
          {!variant&&pending>0&&<div className="uno-pile-debt" role="status" aria-live="polite">
            <div key={pending} data-draw-total className="uno-debt-badge pointer-events-none shrink-0 rounded-xl border px-2.5 py-0.5 font-display text-lg font-black tabular-nums text-white" aria-label={`${pending} cartas de come acumuladas`}>+{pending}</div>
          </div>}
          <div className="uno-purchase-pile relative">
          {showNormalDraw&&<Button variant="hero" className="uno-buy-shortcut h-8 rounded-xl px-3 text-xs" onClick={actions.draw} disabled={busy}>{language==="en"?"Draw":"Comprar"}</Button>}
          <button
            type="button"
            onClick={actions.draw}
            disabled={!canDrawNormal || busy}
            data-draw-pile
            aria-label={variant?"Comprar carta":"Comprar carta do baralho infinito"}
            className={cn(
              "group relative rounded-[12%] transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-default",
              myTurn && !game.has_drawn && "hover:-translate-y-1 hover:rotate-[-3deg]",
            )}
          >
            <Back size="lg" className="uno-center-card absolute left-1 top-1 opacity-60" />
            <Back size="lg" className="uno-center-card absolute left-0.5 top-0.5 opacity-80" />
            <Back size="lg" className={cn("uno-center-card relative", myTurn && !game.has_drawn && "shadow-glow")} />
          </button>
          </div>

          <div data-discard-pile key={landing?.special?`shake-${landing.id}`:"discard"} className={cn("uno-discard-frame relative rounded-[14%] ring-4 ring-offset-0 uno-discard-outline transition-all", RING[game.current_color],landing?.special&&"uno-frame-shake")}>
            {game.turn_order.length>2&&<div key={`${game.direction}-${game.current_color}`} className={cn("uno-direction-orbit pointer-events-none absolute z-0",game.direction===1?"uno-direction-cw":"uno-direction-ccw")}
               role="img" aria-label={game.direction===1?"Sentido horário":"Sentido anti-horário"}>
               <svg viewBox="0 0 160 160" className="h-full w-full" aria-hidden="true">
                 <g transform={game.direction===1?undefined:"translate(160 0) scale(-1 1)"}>
                   {[0,180].map(angle=><g key={angle} transform={`rotate(${angle} 80 80)`}>
                     <path d="M80 14 A66 66 0 0 1 146 80" fill="none" stroke="white" strokeWidth="8.5" strokeLinecap="round"/>
                     <path d="M80 14 A66 66 0 0 1 146 80" fill="none" stroke="var(--uno-fx-main)" strokeWidth="6.5" strokeLinecap="round"/>
                     <path d="M136 71 L146 92 L156 71 Z" fill="var(--uno-fx-soft)" stroke="white" strokeWidth="1.4" strokeLinejoin="round"/>
                   </g>)}
                 </g>
               </svg>
             </div>}
             <Face key={game.seq + game.top_card + (landing?`-${landing.id}`:"")} card={game.top_card} mirrorAs={game.top_card==="Q"?(game.mirror_played_as||game.last_wild):undefined} size="lg" className={cn("uno-center-card relative z-10",landing&&"uno-discard-slam")} rotate={0} />
            {landing&&!variant&&<DiscardImpact key={landing.id} card={landing.card} special={landing.special}/>}
            {impact&&variant?.discardEffect&&<span key={impact.id} onAnimationEnd={e=>{if(e.animationName==="mercy-discharge"||e.animationName==="mercy-curse-release")setImpact(v=>v?.id===impact.id?null:v);}}>{variant.discardEffect(impact.card)}</span>}
            {pileCover&&(
              <div className="absolute inset-[var(--discard-padding)] z-20"><Face card={pileCover.card} size="lg" className="uno-center-card" /></div>
            )}
          </div>
          </>}

        {/* Reserve this area solely for the end-turn button. No action text or draw shortcut here. */}
        {myTurn&&(!variant||variant.canEnd)&&<div className="uno-turn-controls uno-under-piles">
          <Button variant="hero" className="h-9 shrink-0 rounded-xl px-3 text-xs sm:h-11 sm:px-4 sm:text-sm"
            onClick={actions.end} disabled={busy||!canEndTurn}>
            {busy?<Loader2 className="size-4 animate-spin"/>:<SkipForward className="size-4"/>}
            {language==="en"?"End turn":"Acabar a vez"}
          </Button>
        </div>}
        </div>
      </section>
      {dealing&&!pro&&<div className="uno-deal-flights" aria-hidden="true">
        {flightCards.map(f=><div key={f.i} className="uno-deal-card" style={{left:f.x+"%",top:f.y+"%",transform:`translate(-50%,-50%) rotate(${f.rotation}deg) scale(${f.scale})`}}><Back size="sm"/></div>)}
      </div>}
      {dealing&&pro&&<ProDealShow key={dealEnd} dealEnd={dealEnd} total={totalDeal} step={dealStep}
        targets={Array.from({length:totalDeal},(_,i)=>{const t=seatById.get(dealOrder[i%dealOrder.length]??"");return t?{x:t.x,y:t.y}:{x:50,y:90};})}
        elapsed={dealElapsed} language={language} Back={Back}/>}
      </div>

      {(notices||forcedByBeer||game.vortex_pending||(myTurn&&!forcedByBeer&&!!pending&&played.length===0&&!nine)||reactingToSkip||game.skip_reaction||(myTurn&&!forcedByBeer&&lockedColor&&pending===0)||(myTurn&&!forcedByBeer&&game.powerless_target===me))&&
      <div className="uno-notice-dock" data-arena-notice-dock>
        {forcedByBeer && <div role="status" aria-live="polite" className="relative z-20 max-w-md rounded-xl border border-cyan/50 bg-navy/95 px-4 py-3 text-center font-display text-sm font-bold text-cyan shadow-glow-cyan">
          Você está embriagado e joga uma carta aleatória.
          {game.beer_due_at && <span className="ml-2 whitespace-nowrap text-foreground">· {Math.max(0,Math.ceil((new Date(game.beer_due_at).getTime()-clock)/1000))}s</span>}
        </div>}
        {game.vortex_pending && <div role="status" aria-live="polite" className="relative z-20 rounded-xl border border-cyan/40 bg-navy/90 px-3 py-1.5 text-xs font-bold text-cyan">
          Vórtice: {game.vortex_pending.total-game.vortex_pending.remaining}/{game.vortex_pending.total} cartas puxadas
        </div>}
        {myTurn && !forcedByBeer && !!pending && played.length===0 && !nine && (
          <div role="alert" className="uno-debt-panel relative z-20 max-w-md rounded-2xl border border-warning/40 bg-navy/95 p-4 text-center shadow-glow">
            <p className="font-display font-bold">{hasNoDrawResponse?tr("Você não tem como revidar"):(language==="en"?`Draw ${pending} cards or counter?`:`Você quer comprar ${pending} cartas ou rebater?`)}</p>
            {!variant?.sandbox&&<p className="mt-1 text-sm text-warning">{language==="en"
              ?`Automatic draw in ${debtRemaining}s if you do not counter.`
              :`Compra automática em ${debtRemaining}s se você não revidar.`}</p>}
            {variant?.debtHint!==undefined?variant.debtHint:<>{variant&&!hasNoDrawResponse&&<p data-mercy-draw-preview data-lethal={myCount+pending>=25} className="mercy-draw-preview">{language==="en"?"After drawing:":"Se comprar:"} <strong>{myCount+pending>=25?(language==="en"?"Death":"Morte"):(myCount+pending)+(language==="en"?" cards":" cartas")}</strong></p>}
            {variant&&<p className="text-sm font-bold text-warning">{language==="en"?"Counter with +":"Rebata com +"}{variant.minimum}{language==="en"?" or more":" ou mais"}</p>}</>}
            {lockedDebtColor&&<p className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-warning/35 bg-warning/10 px-2 py-2 text-xs font-bold text-warning">
              <LockKeyhole className="size-4 shrink-0"/>
              {game.pending_uncounterable
                ?(language==="en"
                  ?`Lock (${lockReplyColor}): +5 requires another +5, but all wilds are blocked. Use Negation if available.`
                  :`Cadeado (${lockReplyColor}): +5 exige outro +5, mas coringas estão proibidos. Use Negação, se tiver.`)
                :(language==="en"
                  ?`Lock: counter only with ${lockReplyColor} +2 / +2 Reverse. No draw wilds.`
                  :`Cadeado: só pode revidar com +2 ou +2 Volta ${lockReplyColor}, sem coringas de compra.`)}
            </p>}
            {!variant&&hand.some(counterCard)&&<p className="mt-1 text-sm text-cyan">{language==="en"?"Counter":"Revidar"} → <strong>{byId.get(game.turn_order[(game.turn_order.indexOf(me)+game.direction+game.turn_order.length)%game.turn_order.length] ?? "")?.nickname??"Jogador"}</strong>
              {!game.pending_uncounterable && hand.some(c=>counterCard(c)&&cardValue(c)==="T") && game.turn_order.length>2 && <> · +2 Volta → <strong>{byId.get(game.turn_order[(game.turn_order.indexOf(me)-game.direction+game.turn_order.length)%game.turn_order.length] ?? "")?.nickname??"Jogador"}</strong></>}
            </p>}
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button variant="glass" className="rounded-xl" onClick={actions.accept} disabled={busy}>{language==="en"?`Draw ${pending}`:`Comprar ${pending}`}</Button>
              {hasNegation&&<Button variant="hero" className="rounded-xl" disabled={busy} onClick={()=>setPendingNegation(true)}>Usar Negação</Button>}
            </div>
          </div>
        )}
        {reactingToSkip&&(
          <div role="alert" className="relative z-20 max-w-md rounded-2xl border border-warning/50 bg-navy/95 p-3 text-center shadow-glow">
            <p className="font-display font-bold">Você foi bloqueado!</p>
            <p className="mt-1 text-xs text-muted-foreground">Aceite o bloqueio, use sua Negação ou corte se tiver exatamente a carta do descarte.</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <Button variant="glass" onClick={actions.acceptSkip} disabled={busy}>Aceitar bloqueio</Button>
              {hasNegation&&<Button variant="hero" onClick={()=>setPendingNegation(true)} disabled={busy}>Usar Negação</Button>}
            </div>
          </div>
        )}
        {game.skip_reaction && !reactingToSkip&&(
          <p className="relative z-10 rounded-xl border border-warning/30 bg-navy/80 px-3 py-2 text-xs text-warning">
            Aguardando a decisão de bloqueio…
          </p>
        )}
        {myTurn&&!forcedByBeer&&lockedColor&&pending===0&&(
          <div role="status" className="relative z-20 max-w-md rounded-xl border border-warning/40 bg-navy/95 px-3 py-2 text-center text-xs font-bold text-warning">
            <span className="inline-flex items-center justify-center gap-1.5"><LockKeyhole className="size-4"/> {language==="en"?`Lock: only ${({r:"red",y:"yellow",g:"green",b:"blue"} as Record<string,string>)[lockedColor]} cards, no wilds.`:`Cadeado: só ${COLOR_NAMES[lockedColor]}, sem coringas.`}</span>
            {hasNegation&&<Button variant="glass" className="ml-2 h-8 rounded-lg" disabled={busy} onClick={()=>setPendingNegation(true)}>Usar Negação</Button>}
          </div>
        )}
        {myTurn&&!forcedByBeer&&game.powerless_target===me&&(
          <div role="status" className="relative z-20 rounded-xl border border-warning/30 bg-navy/95 px-3 py-2 text-center text-xs text-warning">
            Sem poderes nesta vez: só números podem ser jogados.
            {hasNegation&&<Button variant="glass" className="ml-2 h-9 rounded-lg" disabled={busy} onClick={()=>setPendingNegation(true)}>Negar efeito</Button>}
          </div>
        )}
        {notices}
      </div>}
      {myPlacement&&game.status==="playing"&&(
        <div className="mx-auto mb-2 w-fit rounded-xl border border-warning/50 bg-warning/10 px-4 py-2 text-center text-sm font-bold text-warning">
          🏆 {myPlacement.rank}º colocado! Aguardando os demais vencedores…
        </div>
      )}
      {/* Reserved space outside the hand: no clock or countdown for opponents. */}
      <div className="uno-turn-clock-slot">
        {variant?.powerControls}
        {showPlacement&&placementNotice&&<button type="button" data-placement-notice
          className="uno-placement-notice" onClick={()=>setDismissedPlacement(placementKey)}
          aria-label={language==="en"?"Dismiss victory announcement":"Fechar anúncio de vitória"}>
          <span aria-hidden="true">🏆</span><span role="status" className="truncate">{language==="en"?`${placementNotice.name} won! · #${placementNotice.rank}`:`${placementNotice.name} venceu! · ${placementNotice.rank}º lugar`}</span>
          <span aria-hidden="true" className="opacity-70">×</span>
        </button>}
        {myTurn&&!nine&&!game.solo_paused&&<div className="uno-turn-clock" role="timer" aria-live="off"
          aria-label={language==="en"?`Your turn: ${ownTurnSeconds} seconds remaining`:`Sua vez: ${ownTurnSeconds} segundos restantes`}
          data-urgent={ownTurnSeconds<=5?"true":"false"}>{variant?.sandbox?"∞":<>{ownTurnSeconds}<span>s</span></>}</div>}
      </div>
      {/* Spectators watch the table without a hand or playable controls. */}
      {!isSpectator&&variant?.aboveHand}
      {isSpectator ? <div className="mx-auto w-full rounded-xl border border-glass-border bg-navy/80 px-4 py-4 text-center text-sm text-muted-foreground">{variant?.spectatorNotice??(language==="en"?"You are watching this match. You can join the next round if a seat opens up.":"Você está assistindo à partida. Sua vez de jogar será na próxima rodada, quando houver vaga.")}</div> : <section data-my-hand aria-label="Sua mão" className={cn("uno-hand shrink-0 z-20 -mx-2 border-t border-glass-border bg-navy/90 px-2 pb-[max(0.3rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur-xl sm:mx-0 sm:rounded-t-3xl sm:border-x",handRows===1?"uno-hand-single":"uno-hand-double",handFan&&"uno-hand-fan-mode")}>
        {myTurn&&<div className="uno-local-flames" aria-hidden="true">{Array.from({length:12},(_,i)=><i key={i} style={{"--flame-i":i,"--flame-delay":`${-(i%5)*.29}s`,"--flame-height":`${34+(i*17)%45}px`} as CSSProperties}/>)}</div>}
        <div className="uno-hand-toolbar grid grid-cols-[auto_auto_minmax(0,1fr)_auto_auto] items-center gap-1 px-1 sm:gap-2">
          <Dialog>
            <DialogTrigger asChild><button type="button" className="glass flex size-9 shrink-0 items-center justify-center rounded-xl" title="Configurar ordem e visualização da mão" aria-label="Configurações da mão"><Settings2 className="size-4 text-cyan"/></button></DialogTrigger>
            <DialogContent className="glass-strong max-w-sm rounded-3xl border-glass-border">
              <DialogHeader>
                <DialogTitle>{language==="en"?"My hand":"Minha mão"}</DialogTitle>
                <DialogDescription>{language==="en"?"Customize sorting and hand display.":"Escolha como ordenar e visualizar suas cartas."}</DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div><p className="mb-2 text-sm font-bold">{language==="en"?"Order":"Organização"}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" aria-pressed={handOrder==="sequence"} onClick={()=>setHandOrder("sequence")} className={cn("rounded-xl border px-3 py-2.5 text-sm font-bold",handOrder==="sequence"?"border-cyan bg-cyan/20 text-cyan":"border-white/15 bg-navy/50")}>123 · {language==="en"?"Sequence":"Sequência"}</button>
                    <button type="button" aria-pressed={handOrder==="color"} onClick={()=>setHandOrder("color")} className={cn("rounded-xl border px-3 py-2.5 text-sm font-bold",handOrder==="color"?"border-cyan bg-cyan/20 text-cyan":"border-white/15 bg-navy/50")}>🌈 {language==="en"?"Color":"Cor"}</button>
                  </div>
                </div>
                <div><p className="mb-2 text-sm font-bold">{language==="en"?"Hand view":"Visualização"}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <button type="button" aria-pressed={handStyle==="standard"} onClick={()=>setHandStyle("standard")} className={cn("rounded-xl border px-3 py-2.5 text-sm font-bold",handStyle==="standard"?"border-cyan bg-cyan/20 text-cyan":"border-white/15 bg-navy/50")}>▦ {language==="en"?"Standard":"Padrão"}</button>
                    <button type="button" aria-pressed={handStyle==="fan"} onClick={()=>setHandStyle("fan")} className={cn("rounded-xl border px-3 py-2.5 text-sm font-bold",handStyle==="fan"?"border-cyan bg-cyan/20 text-cyan":"border-white/15 bg-navy/50")}>🃏 {language==="en"?"Fan":"Leque"}</button>
                  </div>
                </div>
              </div>
            </DialogContent>
          </Dialog>
          <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-bold text-foreground" title={`${myCount} cartas na sua mão`}>
            {visibleCount(me,myCount)}<span className="hidden sm:inline">{myCount===1?" carta":" cartas"}</span>{(game.shields?.[me]||0)>0&&<Shield aria-label="Escudo ativo" className="ml-1 inline-block size-3.5 align-[-2px] text-cyan" strokeWidth={2.7}/>}{(game.swords?.[me]||0)>0&&<Sword aria-label="Espada ativa" className="ml-1 inline-block size-3.5 align-[-2px] text-amber-300" strokeWidth={2.7}/>} </span>
          {variant?variant.handGuide(<button type="button" title="Ver o significado das cartas especiais que tenho"
              className="glass flex min-h-12 min-w-0 w-full max-w-44 items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-[10px] leading-tight sm:px-2 sm:text-xs">
              <BookOpen className="size-4 shrink-0"/><span className="min-w-0 whitespace-normal break-words text-center text-balance">{language==="en"?"What do my cards do?":"O que minhas cartas fazem?"}</span>
            </button>):<HandCardsGuide cards={hand} trigger={
            <button type="button" title="Ver o significado das cartas especiais que tenho"
              className="glass flex min-h-12 min-w-0 w-full max-w-44 items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-[10px] leading-tight sm:px-2 sm:text-xs">
              <BookOpen className="size-4 shrink-0"/><span className="min-w-0 whitespace-normal break-words text-center text-balance">{language==="en"?"What do my cards do?":"O que minhas cartas fazem?"}</span>
            </button>
          }/>}
          <Button variant="glass" className="h-9 shrink-0 rounded-xl px-2 text-xs sm:px-3"
            onClick={()=>{if(busy||dealing)return;if(!game.can_catch_uno){if(variant?.catchHint){toast.info(variant.catchHint);return;}toast.info(language==="en"?"DESUNO: you can only catch players who have held one card for at least 4 seconds without calling UNO.":"DESUNO: só é possível denunciar quem está há pelo menos 4 segundos com uma carta sem gritar UNO.");return;}actions.catchUno();}}
            title={variant?.catchHint??"Desuno: denuncie quem está há 4 segundos com uma carta sem gritar UNO."}
            aria-label={variant?.catchLabel??"Desuno"}>
            <ShieldAlert className="size-4 shrink-0"/><span>{variant?.catchLabel??"Desuno"}</span>
          </Button>
          <Button variant="glass" className="h-9 shrink-0 rounded-xl px-2 text-xs sm:px-3" onClick={()=>{if(busy||dealing)return;if(!canUno){if(variant?.callHint){toast.info(variant.callHint);return;}toast.info(language==="en"?"UNO: press when you have one card (or two before playing your second-to-last).":"UNO: aperte quando estiver com uma carta (ou duas antes de jogar a penúltima).");return;}actions.uno();}} aria-label={"Gritar "+(variant?.callLabel??"UNO")}>
            <Megaphone className="size-4 shrink-0"/><span>{variant?.callLabel??"UNO"}</span>
          </Button>
        </div>
        
        <div ref={handViewportRef} aria-label={variant?(language==="en"?"Hand cards":"Cartas da mão"):undefined} className={cn("uno-hand-scroll mt-1 min-w-0 overflow-y-hidden overflow-x-auto px-1 pb-1 pt-1",handFan?"uno-fan-scroll":"no-scrollbar")}>
          {handFan?
            <div className="uno-hand-fan relative mx-auto h-full w-full" style={{minWidth:`calc(var(--uno-hand-col) * ${Math.max(1,1.35+(myCount-1)*.57)})`}}>
              {shown.slice(0,visibleCount(me,shown.length)).map((c,i)=>{
                const ok=canPlay(c);
                const count=Math.max(1,shown.length);
                const angle=(i-(count-1)/2)*Math.min(5.5,68/Math.max(1,count-1));
                const arc=Math.pow((i-(count-1)/2)/Math.max(1,count/2),2);
                return <button key={c+"-"+i} data-hand-card={c} type="button"
                  onClick={()=>onCard(c)} aria-label={variant?variant.label(variant.handFace?.(c)??c):cardLabel(c,game.last_wild)}
                  aria-disabled={!ok} className={cn("uno-fan-card absolute bottom-1 origin-bottom rounded-[12%] transition-[filter] hover:z-50 focus-visible:z-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan",
                    myTurn&&played.length===0?(ok?"drop-shadow-[0_0_8px_#22d3ee]":"opacity-65"):"",
                    (freshSet.has(i)||(i===freshIndex&&recentDraw&&clock-recentDraw.at<8000))&&"uno-recently-drawn",
                    i===replacementIndex&&"uno-machine-new-card")}
                  style={{left:`calc(var(--uno-hand-col) * .72 + (100% - var(--uno-hand-col) * 1.44) * ${count===1?.5:i/(count-1)})`,zIndex:i+1,transform:`translateX(-50%) translateY(${arc*16}px) rotate(${angle}deg)`}}>
                  <Face card={variant?.handFace?.(c)??c} mirrorAs={game.last_wild} size="md" className="uno-hand-card"/>
                </button>;
              })}
            </div>:
            <div className="uno-hand-grid mx-auto grid w-max grid-flow-row gap-x-1.5 gap-y-1"
              style={{gridTemplateColumns:`repeat(${columnCount}, var(--uno-hand-col))`,gridTemplateRows:`repeat(${handRows}, calc(var(--uno-hand-col) * 1.5))`}}>
              {shown.slice(0,visibleCount(me,shown.length)).map((c,i)=>{
                const ok=canPlay(c);
                return <button key={c+"-"+i} data-hand-card={c} type="button" onClick={()=>onCard(c)} aria-label={(variant?variant.label(variant.handFace?.(c)??c):cardLabel(c,game.last_wild))+(myTurn&&ok?" — jogável":"")} aria-disabled={!ok}
                  className={cn("uno-hand-button relative shrink-0 rounded-[12%] transition-all hover:z-10 hover:-translate-y-1 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan",myTurn&&played.length===0?(ok?"shadow-glow-cyan":"opacity-65"):"",(freshSet.has(i)||(i===freshIndex&&recentDraw&&clock-recentDraw.at<8000))&&"uno-recently-drawn",i===replacementIndex&&"uno-machine-new-card")}>
                  <Face card={variant?.handFace?.(c)??c} mirrorAs={game.last_wild} size="md" className="uno-hand-card"/>
                </button>;
              })}
            </div>}
        </div>
      </section>}

      {flights.length>0&&(
        <div className="pointer-events-none fixed inset-0 z-[60]" aria-hidden>
          {flights.map(f=>(
            !pro?<div key={f.id} className="uno-play-flight" style={{
              "--start-x":f.fromX+"px","--start-y":f.fromY+"px",
              "--mid-x":(f.fromX+f.toX)/2+"px","--mid-y":((f.fromY+f.toY)/2-52)+"px",
              "--end-x":f.toX+"px","--end-y":f.toY+"px",
            } as CSSProperties}>
              <Face card={f.card} mirrorAs={f.mirrorAs||game.last_wild} size="md" className="!w-[70px] shadow-glow-cyan"/>
            </div>
            :<div key={f.id} className="uno-play-flight uno-throw" data-flip={f.flip?"true":"false"} data-color={fxColor(f.card==="Q"&&f.mirrorAs?f.mirrorAs:f.card)} style={{
              "--start-x":f.fromX+"px","--start-y":f.fromY+"px",
              "--mid-x":(f.fromX+f.toX)/2+(f.toX>=f.fromX?-1:1)*40+"px","--mid-y":(Math.min(f.fromY,f.toY)-Math.max(30,Math.abs(f.toY-f.fromY)*.2))+"px",
              "--end-x":f.toX+"px","--end-y":f.toY+"px",
            } as CSSProperties}>
              <span className="uno-throw-shadow"/>
              <div className="uno-throw-spin">
                <div className="uno-throw-face"><Face card={f.card} mirrorAs={f.mirrorAs||game.last_wild} size="md" className="!w-[70px]"/></div>
                {f.flip&&<div className="uno-throw-back"><Back size="md" className="!w-[70px]"/></div>}
              </div>
            </div>
          ))}
        </div>
      )}
      {splash&&pro&&typeof document!=="undefined"&&createPortal(<PowerSplash key={splash.id} splash={splash} language={language} direction={game.direction}/>,document.body)}
      {cutFlights.length>0&&typeof document!=="undefined"&&createPortal(
        <div className="uno-cut-layer" aria-hidden="true">
          {cutFlights.map(f=><div key={f.id} className="uno-cut-scene" style={{
            "--cut-from-x":f.fromX+"px","--cut-from-y":f.fromY+"px",
            "--cut-near-x":f.nearX+"px","--cut-near-y":f.nearY+"px",
            "--cut-to-x":f.toX+"px","--cut-to-y":f.toY+"px",
            "--cut-size":f.size+"px","--cut-angle":f.angle+"deg"
          } as CSSProperties}>
            <div className="uno-cut-attacker">
              <PlayerAvatar id={f.by} name={f.name} size="lg" className="uno-cut-portrait"/>
              <div className="uno-cut-sword-pivot"><Sword className="uno-cut-blade" strokeWidth={2.3}/></div>
            </div>
            <div className="uno-cut-slash"><svg viewBox="0 0 160 160" fill="none"><path d="M25 125 Q70 8 143 33" stroke="#a855f7" strokeWidth="18" strokeLinecap="round"/><path d="M25 125 Q70 8 143 33" stroke="#f4e8ff" strokeWidth="5" strokeLinecap="round"/></svg></div>
            <div className="uno-cut-thrown-card"><Face card={f.card} mirrorAs={f.mirrorAs} size="md" className="!w-full"/></div>
            <div className="uno-cut-impact"/>
          </div>)}
        </div>,document.body
      )}
      {drawFlights.length>0&&typeof document!=="undefined"&&createPortal(
        <div className="uno-public-draw-layer" aria-hidden="true">
          {drawFlights.map(f=><div key={f.id} className="uno-public-draw-flight" style={{
            "--draw-from-x":f.fromX+"px","--draw-from-y":f.fromY+"px",
            "--draw-to-x":f.toX+"px","--draw-to-y":f.toY+"px"
          } as CSSProperties}><Back size="sm" className="!w-full"/></div>)}
        </div>,document.body
      )}
      <Dialog open={!!game.detective_pending_target}>
        <DialogContent onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()}
          className="glass-strong max-h-[85dvh] overflow-y-auto rounded-3xl border-glass-border sm:max-w-md [&>button:last-child]:hidden">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Eye className="size-5 text-cyan"/> Coringa Detetive</DialogTitle>
            <DialogDescription>{language==="en"?"Your card is already on the table. Choose an opponent to inspect their hand for up to 10 seconds, then choose a color.":"Sua carta já está na mesa. Escolha um adversário para inspecionar a mão por até 10 segundos e depois escolha a cor."}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {game.turn_order.filter(id=>id!==me).map(id=>byId.get(id)).filter((p):p is NonNullable<typeof p>=>!!p)
              .sort((a,b)=>a.card_count-b.card_count||a.nickname.localeCompare(b.nickname)).map(player=>
              <Button key={player.id} type="button" variant="glass" className="h-14 justify-start rounded-xl" disabled={busy}
                onClick={()=>{setDetectiveDismissed(false);actions.chooseDetectiveTarget(player.id)}}>
                <PlayerAvatar id={player.id} name={player.nickname} size="sm"/>
                <span className="min-w-0 flex-1 truncate text-left">{player.nickname}</span>
                <span className="shrink-0 rounded-lg bg-navy/80 px-2 py-1 tabular-nums text-cyan">{player.card_count} {language==="en"?(player.card_count===1?"card":"cards"):(player.card_count===1?"carta":"cartas")}</span>
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {detectiveActive&&game.detective&&(
        <div role="button" tabIndex={0} aria-label={language==="en"?"Finish inspection and choose a color":"Finalizar inspeção e escolher cor"}
          onClick={()=>setDetectiveDismissed(true)}
          onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();setDetectiveDismissed(true);}}}
          className="pointer-events-auto fixed inset-0 z-[65] flex justify-center bg-navy/70 px-3 pt-[4.5rem]">
          <div className="h-fit max-h-[75dvh] w-full max-w-2xl overflow-auto rounded-2xl border border-cyan/70 bg-navy/95 p-3 shadow-glow backdrop-blur-xl sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2 text-sm font-bold text-cyan">
              <span className="flex items-center gap-1.5"><Eye className="size-5"/> Detetive · {game.detective.target_name}</span>
              <span>{Math.max(0,Math.ceil((new Date(game.detective.expires_at).getTime()-clock)/1000))}s</span>
            </div>
            <div className="flex max-h-[52dvh] flex-wrap justify-center gap-2 overflow-y-auto p-1">
              {game.detective.cards.map((card,i)=>(
                <div key={i} className="flex w-[84px] shrink-0 flex-col items-center gap-1 rounded-lg bg-background/50 p-1 sm:w-[98px]">
                  <Face card={card} size="lg" className="!w-[72px] !min-w-[72px] !opacity-100 sm:!w-[84px] sm:!min-w-[84px]"/>
                  <span className="max-w-full truncate text-center text-[10px] font-bold text-foreground sm:text-xs" title={cardLabel(card)}>
                    {cardLabel(card)}
                  </span>
                </div>
              ))}
            </div>
            <p className="mt-3 text-center text-xs font-bold text-cyan">{language==="en"?"Click anywhere to close the inspection and choose a color.":"Clique em qualquer lugar para encerrar a visualização e escolher a cor."}</p>
          </div>
        </div>
      )}
      {storm!==null&&variant?.thunderEffect&&typeof document!=="undefined"&&createPortal(<div key={storm.id} className="mercy-thunder-layer" aria-hidden="true">{variant.thunderEffect(storm.id,storm.card)}</div>,document.body)}
      {variant?.overlay}
      <ColorPicker
        open={!!game.wild_pending_color||pendingNegation||detectiveColorOpen}
        onClose={() => {if(!game.wild_pending_color)setPendingNegation(false)}}
        onPick={(color) => {
          if(pendingNegation){
            setPendingNegation(false);actions.negate(color);return;
          }
          if(detectiveColorOpen){
            setDetectiveDismissed(false);actions.resolveDetective(color);return;
          }
          if(game.wild_pending_color) actions.resolveWildColor(color);
        }}
      />
    </main>
  );
}