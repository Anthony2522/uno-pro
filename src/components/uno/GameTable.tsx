import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { BookOpen, Eye, Hand, Loader2, Megaphone, RotateCcw, RotateCw, Shield, ShieldAlert, SkipForward, WifiOff, Sword, LockKeyhole, Bot, Settings2, Ban, AlertTriangle, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle,DialogTrigger } from "@/components/ui/dialog";
import type { RoomState } from "@/lib/uno/api";
import { cardLabel, cardValue, sameCardFace, COLOR_NAMES, isPlayable, isWild, type CardColor } from "@/lib/uno/cards";
import { describeAction } from "@/lib/uno/describe";
import { useLanguage } from "@/lib/uno/i18n";
import { sfx } from "@/lib/uno/sound";
import { cn } from "@/lib/utils";
import { ColorPicker } from "./ColorPicker";
import {HandCardsGuide} from "./HowToPlayDialog";
import { PlayerAvatar } from "./PlayerAvatar";
import { CardBack, UnoCard } from "./UnoCard";
import {SandboxCardPicker} from "./SandboxCardPicker";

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
  resolveDetective: (color:CardColor)=>void;
  resolveWildColor: (color:CardColor)=>void;
  acceptSkip: ()=>void;
  sandboxSwitch?: ((id:string)=>void)|undefined;
  sandboxGrant?: ((kind:string)=>void)|undefined;
  sandboxToggleBot?: (()=>void)|undefined;
};

export function GameTable({ state, busy, actions }: { state: RoomState; busy: boolean; actions: GameActions }) {
  const game = state.game!;
  const {language,tr}=useLanguage();
  const me = state.me;
  const isSpectator=!!state.members.find(p=>p.id===me)?.spectator;
  const serverOffset=useMemo(()=>Date.now()-Date.parse(state.server_now),[state.server_now]);
  const dealEnd=game.deal_ends_at?Date.parse(game.deal_ends_at)+serverOffset:0;
  const [pendingDetective,setPendingDetective]=useState<string|null>(null);
  const [pendingNegation,setPendingNegation]=useState(false);
  const [detectiveDismissed,setDetectiveDismissed]=useState(false);
  const [clock,setClock] = useState(Date.now());
  const dealing=clock<dealEnd;
  const dealElapsed=Math.max(0,8000-(dealEnd-clock));

  const lastMoveId=useRef<number|null>(null);
  const motionTimers=useRef(new Map<number,ReturnType<typeof setTimeout>>());
  const [flights,setFlights]=useState<Array<{id:number;card:string;mirrorAs:string|null|undefined;fromX:number;fromY:number;toX:number;toY:number}>>([]);
  const [pileCover,setPileCover]=useState<{id:number;card:string}|null>(null);
  const handViewportRef=useRef<HTMLDivElement|null>(null);
  const [fitColumns,setFitColumns]=useState(6);
  const [handOrder,setHandOrder]=useState<"sequence"|"color">(()=>{
    try{return localStorage.getItem("unopro.hand.order")==="color"?"color":"sequence";}catch{return "sequence";}
  });
  const [handStyle,setHandStyle]=useState<"standard"|"fan">(()=>{
    try{return localStorage.getItem("unopro.hand.style")==="fan"?"fan":"standard";}catch{return "standard";}
  });
  const [cutRetryUntil,setCutRetryUntil]=useState(0);
  const [dismissedPrivate,setDismissedPrivate]=useState<number|null>(null);
  useEffect(()=>{
    try{localStorage.setItem("unopro.hand.order",handOrder);localStorage.setItem("unopro.hand.style",handStyle);}catch{/* Private browsing */}
  },[handOrder,handStyle]);
  const handFan=handStyle==="fan";
  const clockDeadlineMs=20000;
  useEffect(()=>{const t=setInterval(()=>setClock(Date.now()),dealing?40:350);return()=>clearInterval(t);},[dealing]);
  useEffect(()=>()=>{for(const timer of motionTimers.current.values())clearTimeout(timer);},[]);
  const byId = useMemo(() => new Map(state.members.map((m) => [m.id, m])), [state.members]);
  const roundEnding=!!game.round_ends_at;
  const reactingToSkip=!!game.skip_reaction && game.skip_reaction.target===me && !roundEnding;
  const myTurn = game.current_player === me && !game.skip_reaction && !roundEnding && !dealing;
  const forcedByBeer = myTurn && !!game.beer_remaining?.includes(me);
  const lockedColor = myTurn && game.lock_remaining?.includes(me) ? game.lock_color : null;
  const current = game.current_player ? byId.get(game.current_player) : undefined;
  const hand = useMemo(()=>{
    const colors=["b","y","g","r"], special=["R","S","H","E","L","V","C","A","W","D","T","W4","W5","WD","X","B","N","P","M","Q"];
    const col=(c:string)=>colors.indexOf(c[0]??"")===-1?4:colors.indexOf(c[0]??"");
    const rank=(c:string)=>{const v=cardValue(c);return /^\d$/.test(v)?Number(v):10+Math.max(0,special.indexOf(v));};
    return [...game.my_hand].sort((a,b)=>handOrder==="color"
      ?col(a)-col(b)||rank(a)-rank(b)
      :rank(a)-rank(b)||col(a)-col(b));
  },[game.my_hand,handOrder]);

  // Opponents in seat order, starting with whoever plays after me.
  const opponents = useMemo(() => {
    const order = game.turn_order;
    const myIdx = order.indexOf(me);
    const rotated = myIdx >= 0 ? [...order.slice(myIdx + 1), ...order.slice(0, myIdx)] : order;
    return rotated.map((id) => byId.get(id)).filter((m): m is NonNullable<typeof m> => !!m);
  }, [game.turn_order, me, byId]);


  // Seats stay in turn-order around the ellipse; reversing changes direction, not seats.
  const seatIds=isSpectator?opponents.map(p=>p.id):[me,...opponents.map(p=>p.id)];
  const seats=seatIds.map((id,i)=>{
    const angle=2*Math.PI*i/Math.max(1,seatIds.length)+(isSpectator?Math.PI:0);
    return {id,x:50-42*Math.sin(angle),y:50+40*Math.cos(angle)};
  });
  const seatById=new Map(seats.map(p=>[p.id,p]));
  const dealOrder=game.turn_order;
  const totalDeal=dealOrder.length*state.room.initial_cards;
  const dealStep=6100/Math.max(1,totalDeal);
  const completed=Math.max(0,Math.min(totalDeal,Math.floor((dealElapsed-1000-260)/dealStep)+1));
  const visibleCount=(id:string,full:number)=>!dealing?full:Math.max(0,Math.min(full,Math.ceil((completed-dealOrder.indexOf(id))/Math.max(1,dealOrder.length))));
  const flightCards=dealing?Array.from({length:totalDeal},(_,i)=>i).flatMap(i=>{
    const age=dealElapsed-1000-i*dealStep;
    const target=seatById.get(dealOrder[i%dealOrder.length]??"");
    if(!target||age<0||age>260)return [];
    const t=age/260, eased=1-(1-t)*(1-t);
    return [{i,x:38+(target.x-38)*eased,y:50+(target.y-50)*eased-10*Math.sin(t*Math.PI),rotation:(target.x-38)*t*.65,scale:1-.48*t}];
  }):[];
  const pending = game.pending_draw || 0;
  const effectiveCard=(c:string)=>c==="Q"?(game.last_wild||"W"):c;
  const counterCard=(c:string)=>{
    const e=effectiveCard(c);
    const validKind=state.room.rules.stack &&
      (e==="WD"||(game.pending_uncounterable?e==="W5":e==="W4"||e==="W5"||cardValue(e)==="D"||cardValue(e)==="T"));
    if(!validKind)return false;
    if(game.powerless_remaining?.includes(me))return false;
    // Lock applies on the player’s own turn, not to earlier jump-in chances.
    if(myTurn&&game.lock_remaining?.includes(me)&&game.lock_color &&
       (isWild(c)||c[0]!==game.lock_color))return false;
    return game.legal_draw_counters===undefined||!myTurn||!pending||
      game.legal_draw_counters.includes(c);
  };
  const hasNegation=game.my_hand.includes("N")||(game.last_wild==="N"&&game.my_hand.includes("Q"));
  const lastPrivateNotice=useRef<number|null>(null);
  useEffect(()=>{
    const notice=game.private_notice;
    if(!notice||lastPrivateNotice.current===notice.nonce)return;
    lastPrivateNotice.current=notice.nonce;
    if(Date.now()-new Date(notice.at).getTime()<9000 &&
      !["auto_pass","timeout"].includes(notice.kind))
      toast.info(tr(notice.message),{duration:4600});
  },[game.private_notice?.nonce]);
  const [recentDraw,setRecentDraw] = useState<{card:string;nonce:number;at:number}|null>(null);
  const [drawFlight,setDrawFlight] = useState<number|null>(null);
  const lastSeenDraw = useRef<number|null>(null);
  useEffect(()=>{
    const d=game.last_draw;
    if(!d || lastSeenDraw.current===d.nonce)return;
    lastSeenDraw.current=d.nonce;
    const age=Date.now()-new Date(d.at).getTime();
    if(age<0||age>8000)return;
    setRecentDraw({card:d.card,nonce:d.nonce,at:new Date(d.at).getTime()});
    if(age<1500)setDrawFlight(d.nonce);
    const t=setTimeout(()=>setDrawFlight(v=>v===d.nonce?null:v),Math.max(100,750-age));
    return ()=>clearTimeout(t);
  },[game.last_draw?.nonce]);
  const freshIndex=recentDraw?hand.lastIndexOf(recentDraw.card):-1;
  const replacement=game.machine_gun_new;
  const replacementAt=replacement?new Date(replacement.at).getTime():0;
  const replacementIndex=replacement&&clock-replacementAt<6500&&clock>=replacementAt
    ?hand.lastIndexOf(replacement.card):-1;
  const detectiveActive=!!game.detective&&clock<new Date(game.detective.expires_at).getTime()&&!detectiveDismissed;
  const detectiveColorOpen=!!game.detective_pending_color&&
    (!game.detective||clock>=new Date(game.detective.expires_at).getTime()||detectiveDismissed);
  const played = game.turn_cards || [];
  const nine = game.nine;
  const canPlay = (c:string) => {
    if(dealing || busy || nine || game.detective_pending_color || game.wild_color_pending_player || game.vortex_pending || forcedByBeer)return false;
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
  const canUno = myCount===1||(myCount===2&&myTurn);
  const myPlacement=game.placements?.find(p=>p.id===me);
  const normalDeadline=new Date(game.turn_started_at).getTime()+clockDeadlineMs;
  const deadline=game.offline_deadline_at ? Math.min(normalDeadline,new Date(game.offline_deadline_at).getTime()) : normalDeadline;
  const remaining=Math.min(20,Math.max(0,Math.ceil((deadline-clock)/1000)));
  const hasNoDrawResponse=pending>0&&(game.can_answer_draw===false||
    (game.can_answer_draw===undefined&&!!game.pending_draw_deadline&&
    new Date(game.pending_draw_deadline).getTime()-new Date(game.turn_started_at).getTime()<10000));
  const lockedDebtColor=pending>0&&game.lock_remaining?.includes(me)?game.lock_color:null;
  const lockReplyColor=lockedDebtColor
    ?(language==="en"?({r:"red",y:"yellow",g:"green",b:"blue"} as Record<string,string>)[lockedDebtColor]:COLOR_NAMES[lockedDebtColor])
    :null;
  const revealRemaining=game.round_ends_at?Math.max(0,Math.ceil((new Date(game.round_ends_at).getTime()-clock)/1000)):0;
  const debtRemaining=pending>0&&game.pending_draw_deadline
    ?Math.max(0,Math.ceil((new Date(game.pending_draw_deadline).getTime()-clock)/1000)):remaining;
  const nineRemaining=nine?Math.max(0,Math.ceil((new Date(nine.deadline).getTime()-clock)/1000)):0;
  const nineReady=!!nine&&nine.eligible.includes(me)&&!nine.pressed.includes(me);
  const feed = describeAction(game.last_action, me);
  const turnEnd=game.pending_draw&&game.pending_draw_deadline
    ?new Date(game.pending_draw_deadline).getTime():deadline;
  const visualTurnProgress=Math.max(0,Math.min(100,
    ((turnEnd-clock)/(game.pending_draw&&game.pending_draw_deadline
      ?Math.max(2000,new Date(game.pending_draw_deadline).getTime()-new Date(game.turn_started_at).getTime())
      :clockDeadlineMs))*100));
  const activeSkips=(game.effects||[]).filter(e=>e.type==="skip"&&clock>=e.show_at&&clock<e.show_at+2400);
  const privateNotice=game.private_notice;
  const showAutoNotice=privateNotice&&privateNotice.nonce!==dismissedPrivate&&
    clock-new Date(privateNotice.at).getTime()<3200 &&
    ["auto_pass","timeout"].includes(privateNotice.kind);
  const autoDrawNotice=game.last_action?.type==="auto_draw"&&game.last_action.by===me &&
    game.last_draw&&clock-new Date(game.last_draw.at).getTime()<2600&&
    !showAutoNotice;
  useEffect(()=>{
    const dismiss=()=>setDismissedPrivate(game.private_notice?.nonce??null);
    window.addEventListener("pointerdown",dismiss,true);
    return ()=>window.removeEventListener("pointerdown",dismiss,true);
  },[game.private_notice?.nonce]);

  // Server-authoritative card moves are sent to every player. Animate a
  // one-second flight from the player's seat/hand to the discard pile.
  useEffect(()=>{
    const moves=game.card_moves||[];
    const newest=moves.at(-1)?.id??0;
    if(lastMoveId.current===null){lastMoveId.current=newest;return;}
    const arrivals=moves.filter(m=>m.id>lastMoveId.current!&&Date.now()-m.at<5000);
    lastMoveId.current=newest;
    if(!arrivals.length)return;
    const discard=document.querySelector<HTMLElement>("[data-discard-pile]");
    if(!discard)return;
    const d=discard.getBoundingClientRect();
    for(const m of arrivals){
      let source:HTMLElement|null=null;
      if(m.by===me){
        source=Array.from(document.querySelectorAll<HTMLElement>("[data-hand-card]"))
          .find(el=>el.dataset['handCard']===m.card)??document.querySelector<HTMLElement>("[data-my-hand]");
      }else{
        source=Array.from(document.querySelectorAll<HTMLElement>("[data-player-seat]"))
          .find(el=>el.dataset['playerSeat']===m.by)?.querySelector<HTMLElement>("[data-seat-cards]")??null;
      }
      const r=source?.getBoundingClientRect()??discard.getBoundingClientRect();
      const item={id:m.id,card:m.card,mirrorAs:m.mirror_as,
        fromX:r.left+r.width/2-35,fromY:r.top+r.height/2-52,
        toX:d.left+d.width/2-35,toY:d.top+d.height/2-52};
      setFlights(v=>[...v,item]);
      setPileCover({id:m.id,card:m.previous_top});
      const timer=setTimeout(()=>{
        setFlights(v=>v.filter(x=>x.id!==m.id));
        setPileCover(v=>v?.id===m.id?null:v);
        motionTimers.current.delete(m.id);
      },1000);
      motionTimers.current.set(m.id,timer);
    }
  },[game.card_moves,me]);
  function onCard(c: string) {
    if(dealing)return;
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
    if(effectiveCard(c)==="X"){setDetectiveDismissed(false);setPendingDetective(c);return;}
    // A wild, even a jump-in, is placed on the discard pile before choosing its color.
    actions.play(c);
  }

  return (
    <main data-current-color={game.current_color} data-dealing={dealing?"true":"false"} className={cn("uno-game uno-photo-game mx-auto flex w-full min-h-0 flex-1 flex-col overflow-hidden px-2",roundEnding&&"pointer-events-none")}>
      {state.room.sandbox&&<div className="relative z-30 mb-2 flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-xl border border-violet-400/45 bg-violet-500/15 px-3 py-2 text-xs">
        <p className="font-bold text-violet-100">SANDBOX · Você controla {byId.get(me)?.nickname??"Jogador"}.
          <span className="ml-1 font-normal">Toque no status do outro jogador para trocar de mão.</span>
        </p>
        <div className="flex items-center gap-2">{actions.sandboxToggleBot&&<Button variant="glass" size="sm" disabled={busy} onClick={actions.sandboxToggleBot} title="Alternar bot difícil no outro jogador" aria-label="Alternar bot difícil no outro jogador"><Bot className="size-4"/> {state.members.some(p=>p.bot)?"Desativar bot":"Bot difícil"}</Button>}{actions.sandboxGrant&&<SandboxCardPicker disabled={busy} onGrant={actions.sandboxGrant}/>}</div>
      </div>}
      {roundEnding&&<p role="status" className="mx-auto mb-2 w-fit rounded-xl border border-warning/50 bg-navy/95 px-4 py-2 text-center text-xs font-bold text-warning shadow-glow sm:text-sm">{language==="en"?`Final card on the table · Match ends in ${revealRemaining}s`:`Última carta na mesa · Partida termina em ${revealRemaining}s`}</p>}
      <div className="uno-photo-arena" style={{"--seat-size":seatIds.length<=4?"clamp(44px,13vw,64px)":seatIds.length<=8?"clamp(35px,10vw,49px)":seatIds.length<=12?"clamp(29px,8vw,40px)":"clamp(23px,6.7vw,32px)","--seat-width":seatIds.length<=4?"76px":seatIds.length<=8?"64px":seatIds.length<=12?"53px":"42px"} as CSSProperties}>
      <section aria-label="Adversários" className="uno-opponents uno-seat-grid uno-seat-ring">
        {opponents.map((p) => {
          const turn=game.current_player===p.id&&!dealing;
          const pos=seatById.get(p.id);
          const blocked=activeSkips.some(e=>e.targets?.includes(p.id));
          return (
            <div key={p.id} data-player-seat={p.id} style={{left:pos?.x+"%",top:pos?.y+"%"}} role={state.room.sandbox?"button":undefined}
              tabIndex={state.room.sandbox?0:undefined}
              aria-label={state.room.sandbox?`Controlar ${p.nickname} no Sandbox`:`${p.nickname}, ${p.card_count} cartas`}
              onClick={()=>{if(state.room.sandbox)actions.sandboxSwitch?.(p.id)}}
              onKeyDown={e=>{if(state.room.sandbox&&(e.key==="Enter"||e.key===" ")){e.preventDefault();actions.sandboxSwitch?.(p.id)}}}
              className={cn("uno-seat relative flex min-w-0 flex-col items-center justify-center rounded-xl border border-white/10 bg-navy/55 py-1 transition-all",
                state.room.sandbox&&"cursor-pointer focus-visible:ring-2 focus-visible:ring-cyan",
                turn&&"uno-seat-active border-cyan/70 bg-cyan/15 shadow-glow-cyan",
                !p.online&&"opacity-60")} aria-current={turn?"true":undefined}>
              <div className="uno-seat-avatar relative">
                {turn&&<div className="uno-turn-ring absolute -inset-1.5 rounded-full"
                  style={{background:`conic-gradient(#22d3ee ${visualTurnProgress}%, rgba(255,255,255,.12) ${visualTurnProgress}%)`}}/>}
                <PlayerAvatar id={p.id} name={p.nickname} size="sm" online={p.online} className="relative z-10"/>
                {blocked&&<div className="uno-seat-blocked pointer-events-none absolute -inset-1 z-20 grid place-items-center rounded-full">
                  <Ban aria-label="Jogador bloqueado" className="size-7"/>
                </div>}
              </div>
              <p className="uno-seat-name mt-1 w-full truncate px-1 text-center text-[11px] font-black leading-tight" title={p.nickname}>{p.nickname}</p>
              <div data-seat-cards className="flex items-center justify-center gap-1" aria-label={`${p.card_count} ${language==="en"?"cards":"cartas"}`}>
                <span className="relative flex h-4 w-3 items-center"><CardBack size="xs" className="!absolute !h-4 !w-2.5 !rounded-[2px] shadow-sm"/></span>
                <span className="text-xs font-black tabular-nums text-white">{visibleCount(p.id,p.card_count)}</span>
                {(game.shields?.[p.id]||0)>0&&<Shield className="size-3 text-cyan" aria-label="Escudo ativo"/>}
                {(game.swords?.[p.id]||0)>0&&<Sword className="size-3 text-amber-300" aria-label="Espada ativa"/>}
                {!p.online&&<WifiOff className="size-3 text-white/50"/>}
              </div>
            </div>
          );
        })}
        {!isSpectator&&<div data-player-seat={me} style={{left:"50%",top:"90%"}} aria-current={myTurn?"true":undefined}
          className={cn("uno-seat uno-local-seat",myTurn&&"uno-seat-active")}>
          <div className="uno-seat-avatar relative">
            {myTurn&&<div className="uno-turn-ring absolute -inset-1.5 rounded-full" style={{background:`conic-gradient(#22d3ee ${visualTurnProgress}%,#ffffff20 ${visualTurnProgress}%)`}}/>}
            <PlayerAvatar id={me} name={byId.get(me)?.nickname??"Você"} size="sm" className="relative z-10"/>
          </div>
          <p className="uno-seat-name w-full truncate text-center font-black" title={byId.get(me)?.nickname}>{byId.get(me)?.nickname??"Você"}</p>
          <span data-seat-cards className="text-xs font-bold">{visibleCount(me,myCount)}</span>
        </div>}
      </section>

      {/* Table */}
      <section aria-label="Mesa" className="uno-table relative flex min-h-0 flex-1 flex-col items-center justify-center gap-2 py-2">

        <div className="uno-turn-controls relative z-10 flex shrink-0 items-center justify-center gap-2">
          <div role="status" aria-live="polite"
            className={cn("rounded-full px-3 py-2 font-display text-[11px] font-bold sm:px-5 sm:text-sm",myTurn?"bg-cyan text-navy animate-pulse-ring":"glass")}>
            {dealing?(language==="en"?"Dealing cards…":"Distribuindo cartas…"):myTurn ? (pending>0&&!played.length ? (language==="en"?"COUNTER OR DRAW":"REVIDE OU COMPRE") : (language==="en"?"YOUR TURN":"SUA VEZ")) : current ? `${current.nickname} ${language==="en"?"is playing":"está jogando"}` : "…"}
          </div>
          {myTurn && !nine && !forcedByBeer && (
            <Button variant="hero" className="h-9 shrink-0 rounded-xl px-3 text-xs sm:h-11 sm:px-4 sm:text-sm"
              onClick={pending>0&&!played.length?actions.accept:actions.end} disabled={busy||!!game.detective_pending_color||!!game.wild_pending_color||!!game.vortex_pending}>
              {busy?<Loader2 className="size-4 animate-spin"/>:<SkipForward className="size-4"/>} Terminar vez
            </Button>
          )}
        </div>

        {forcedByBeer && <div role="status" aria-live="polite" className="relative z-20 max-w-md rounded-xl border border-cyan/50 bg-navy/95 px-4 py-3 text-center font-display text-sm font-bold text-cyan shadow-glow-cyan">
          Você está embriagado e joga uma carta aleatória.
          {game.beer_due_at && <span className="ml-2 whitespace-nowrap text-foreground">· {Math.max(0,Math.ceil((new Date(game.beer_due_at).getTime()-clock)/1000))}s</span>}
        </div>}
        {game.vortex_pending && <div role="status" aria-live="polite" className="relative z-20 rounded-xl border border-cyan/40 bg-navy/90 px-3 py-1.5 text-xs font-bold text-cyan">
          Vórtice: {game.vortex_pending.total-game.vortex_pending.remaining}/{game.vortex_pending.total} cartas puxadas
        </div>}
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
        {myTurn && !forcedByBeer && !!pending && played.length===0 && !nine && (
          <div role="alert" className="uno-debt-panel relative z-20 max-w-md rounded-2xl border border-warning/40 bg-navy/95 p-4 text-center shadow-glow">
            <p className="font-display font-bold">{hasNoDrawResponse?tr("Você não tem como revidar"):(language==="en"?`Draw ${pending} cards or counter?`:`Você quer comprar ${pending} cartas ou rebater?`)}</p>
            <p className="mt-1 text-sm text-warning">{language==="en"
              ?`Automatic draw in ${debtRemaining}s if you do not counter.`
              :`Compra automática em ${debtRemaining}s se você não revidar.`}</p>
            {lockedDebtColor&&<p className="mt-2 flex items-center justify-center gap-1.5 rounded-lg border border-warning/35 bg-warning/10 px-2 py-2 text-xs font-bold text-warning">
              <LockKeyhole className="size-4 shrink-0"/>
              {game.pending_uncounterable
                ?(language==="en"
                  ?`Lock (${lockReplyColor}): +5 requires another +5 or Double Wild, but all wilds are blocked. Use Negation if available.`
                  :`Cadeado (${lockReplyColor}): +5 exige outro +5 ou Coringa Dobro, mas coringas estão proibidos. Use Negação, se tiver.`)
                :(language==="en"
                  ?`Lock: counter only with ${lockReplyColor} +2 / +2 Reverse. No draw wilds.`
                  :`Cadeado: só pode revidar com +2 ou +2 Volta ${lockReplyColor}, sem coringas de compra.`)}
            </p>}
            {hand.some(counterCard)&&<p className="mt-1 text-sm text-cyan">{language==="en"?"Counter":"Revidar"} → <strong>{byId.get(game.turn_order[(game.turn_order.indexOf(me)+game.direction+game.turn_order.length)%game.turn_order.length] ?? "")?.nickname??"Jogador"}</strong>
              {!game.pending_uncounterable && hand.some(c=>counterCard(c)&&cardValue(c)==="T") && game.turn_order.length>2 && <> · +2 Volta → <strong>{byId.get(game.turn_order[(game.turn_order.indexOf(me)-game.direction+game.turn_order.length)%game.turn_order.length] ?? "")?.nickname??"Jogador"}</strong></>}
            </p>}
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button variant="glass" className="rounded-xl" onClick={actions.accept} disabled={busy}>{language==="en"?`Draw ${pending} and pass`:`Comprar ${pending} e passar`}</Button>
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
        {activeSkips.length>0&&<div className="uno-central-skip pointer-events-none absolute inset-0 z-30 flex items-center justify-center" aria-hidden>
          <Ban className="uno-central-skip-icon size-24 animate-pop"/>
        </div>}
        {(showAutoNotice||autoDrawNotice)&&<div role="alert" className="uno-auto-callout pointer-events-none absolute inset-x-2 top-1/2 z-40 flex -translate-y-1/2 justify-center">
          <div className="flex max-w-[92vw] items-center gap-3 rounded-3xl border-2 border-amber-300/70 bg-navy/95 px-5 py-5 shadow-[0_0_45px_#f59e0b77]">
            {showAutoNotice?<SkipForward className="size-12 shrink-0 text-amber-400"/>:<AlertTriangle className="size-12 shrink-0 text-amber-400"/>}
            <div>
              <p className="font-display text-xl font-black leading-tight text-white">{showAutoNotice?"VEZ PULADA!":"COMPRA AUTOMÁTICA!"}</p>
              <p className="mt-1 text-sm font-semibold text-amber-200">{showAutoNotice?"Sem carta para jogar: você comprou e passou a vez.":"Sem cartas jogáveis: você comprou uma carta."}</p>
            </div>
          </div>
        </div>}
        <div className="uno-stack relative z-10 flex items-center gap-4 sm:gap-8">
          {pending>0&&<div key={pending} data-draw-total className="uno-debt-badge pointer-events-none absolute -top-11 left-1/2 z-20 -translate-x-1/2 rounded-2xl border-2 px-4 py-1 font-display text-3xl font-black tabular-nums text-white" aria-label={`${pending} cartas de come acumuladas`}>+{pending}</div>}
          <button
            type="button"
            onClick={actions.draw}
            disabled={!myTurn || forcedByBeer || game.has_drawn || played.length>0 || !!pending || !!nine || !!game.detective_pending_color || busy}
            aria-label="Comprar carta do baralho infinito"
            className={cn(
              "group relative rounded-[12%] transition-transform focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring disabled:cursor-default",
              myTurn && !game.has_drawn && "hover:-translate-y-1 hover:rotate-[-3deg]",
            )}
          >
            <CardBack size="lg" className="uno-center-card absolute left-1 top-1 opacity-60" />
            <CardBack size="lg" className="uno-center-card absolute left-0.5 top-0.5 opacity-80" />
            <CardBack size="lg" className={cn("uno-center-card relative", myTurn && !game.has_drawn && "shadow-glow")} />
          </button>

          <div data-discard-pile className={cn("relative rounded-[14%] ring-4 ring-offset-4 ring-offset-navy transition-all", RING[game.current_color])}>
            {game.turn_order.length>2&&<div key={`${game.direction}-${game.current_color}`} className={cn("uno-direction-orbit pointer-events-none absolute z-0",game.direction===1?"uno-direction-cw":"uno-direction-ccw")}
               role="img" aria-label={game.direction===1?"Sentido horário":"Sentido anti-horário"}>
               <svg viewBox="0 0 160 160" className="h-full w-full" aria-hidden="true">
                 <g transform={game.direction===1?undefined:"translate(160 0) scale(-1 1)"}>
                   <path d="M80 17 A63 63 0 0 1 143 80" fill="none" stroke="var(--uno-fx-main)" strokeWidth="7" strokeLinecap="round"/>
                   <path d="M133 71 L143 91 L153 71 Z" fill="var(--uno-fx-soft)"/>
                   <path d="M80 143 A63 63 0 0 1 17 80" fill="none" stroke="var(--uno-fx-main)" strokeWidth="7" strokeLinecap="round"/>
                   <path d="M7 89 L17 69 L27 89 Z" fill="var(--uno-fx-soft)"/>
                 </g>
               </svg>
             </div>}
             <UnoCard key={game.seq + game.top_card} card={game.top_card} mirrorAs={game.top_card==="Q"?(game.mirror_played_as||game.last_wild):undefined} size="lg" className="uno-center-card" rotate={((game.seq * 37) % 14) - 7} />
            {pileCover&&(
              <div className="absolute inset-0 z-10"><UnoCard card={pileCover.card} size="lg" className="uno-center-card" /></div>
            )}
          </div>
        </div>

        {/* Direction circles the colored discard; no text labels. */}
        {!dealing&&feed && (
          <p key={game.seq} className="relative z-10 max-w-md text-balance px-4 text-center text-sm text-muted-foreground animate-pop" aria-live="polite">
            {feed}
          </p>
        )}
      </section>
      {dealing&&<div className="uno-deal-flights" aria-hidden="true">
        {flightCards.map(f=><div key={f.i} className="uno-deal-card" style={{left:f.x+"%",top:f.y+"%",transform:`translate(-50%,-50%) rotate(${f.rotation}deg) scale(${f.scale})`}}><CardBack size="sm"/></div>)}
      </div>}
      </div>

      {myPlacement&&game.status==="playing"&&(
        <div className="mx-auto mb-2 w-fit rounded-xl border border-warning/50 bg-warning/10 px-4 py-2 text-center text-sm font-bold text-warning">
          🏆 {myPlacement.rank}º colocado! Aguardando os demais vencedores…
        </div>
      )}
      {/* Spectators watch the table without a hand or playable controls. */}
      {isSpectator ? <div className="mx-auto w-full rounded-xl border border-glass-border bg-navy/80 px-4 py-4 text-center text-sm text-muted-foreground">{language==="en"?"You are watching this match. You can join the next round if a seat opens up.":"Você está assistindo à partida. Sua vez de jogar será na próxima rodada, quando houver vaga."}</div> : <section data-my-hand aria-label="Sua mão" className={cn("uno-hand shrink-0 z-20 -mx-2 border-t border-glass-border bg-navy/90 px-2 pb-[max(0.3rem,env(safe-area-inset-bottom))] pt-1 backdrop-blur-xl sm:mx-0 sm:rounded-t-3xl sm:border-x",handRows===1?"uno-hand-single":"uno-hand-double")}>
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
          <HandCardsGuide cards={hand} trigger={
            <button type="button" title="Ver o significado das cartas especiais que tenho"
              className="glass flex min-h-12 min-w-0 w-full max-w-44 items-center justify-center gap-1 rounded-xl px-1.5 py-1 text-[10px] leading-tight sm:px-2 sm:text-xs">
              <BookOpen className="size-4 shrink-0"/><span className="min-w-0 whitespace-normal break-words text-center text-balance">{language==="en"?"What do my cards do?":"O que minhas cartas fazem?"}</span>
            </button>
          }/>
          <Button variant="glass" className="h-9 shrink-0 rounded-xl px-2 text-xs sm:px-3"
            onClick={()=>{if(busy||dealing)return;if(!game.can_catch_uno){toast.info(language==="en"?"DESUNO: you can only catch players who have held one card for at least 4 seconds without calling UNO.":"DESUNO: só é possível denunciar quem está há pelo menos 4 segundos com uma carta sem gritar UNO.");return;}actions.catchUno();}}
            title="Desuno: denuncie quem está há 4 segundos com uma carta sem gritar UNO."
            aria-label="Desuno">
            <ShieldAlert className="size-4 shrink-0"/><span>Desuno</span>
          </Button>
          <Button variant="glass" className="h-9 shrink-0 rounded-xl px-2 text-xs sm:px-3" onClick={()=>{if(busy||dealing)return;if(!canUno){toast.info(language==="en"?"UNO: press when you have one card (or two before playing your second-to-last).":"UNO: aperte quando estiver com uma carta (ou duas antes de jogar a penúltima).");return;}actions.uno();}} aria-label="Gritar UNO">
            <Megaphone className="size-4 shrink-0"/><span>UNO</span>
          </Button>
        </div>
        {myTurn && game.has_drawn && game.drawn_card && !played.length && (
          <p className="mt-2 px-2 text-center text-sm text-cyan">Você comprou {cardLabel(game.drawn_card)} — jogue qualquer carta válida ou termine a vez.</p>
        )}
        
        <div ref={handViewportRef} className={cn("uno-hand-scroll no-scrollbar mt-1 min-w-0 overflow-y-hidden px-1 pb-1 pt-1",handFan?"overflow-x-hidden":"overflow-x-auto")}>
          {handFan?
            <div className="uno-hand-fan relative mx-auto h-full w-full">
              {hand.slice(0,visibleCount(me,myCount)).map((c,i)=>{
                const ok=canPlay(c);
                const count=Math.max(1,hand.length),step=100/Math.max(1,count);
                const angle=(i-(count-1)/2)*Math.min(5.5,68/Math.max(1,count-1));
                const arc=Math.pow((i-(count-1)/2)/Math.max(1,count/2),2);
                return <button key={c+"-"+i} data-hand-card={c} type="button"
                  onClick={()=>onCard(c)} aria-label={cardLabel(c,game.last_wild)}
                  aria-disabled={!ok} className={cn("uno-fan-card absolute bottom-1 origin-bottom rounded-[12%] transition-[filter] hover:z-50 focus-visible:z-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan",
                    myTurn&&played.length===0?(ok?"drop-shadow-[0_0_8px_#22d3ee]":"opacity-65"):"",
                    i===freshIndex&&recentDraw&&clock-recentDraw.at<8000&&"uno-recently-drawn",
                    i===replacementIndex&&"uno-machine-new-card")}
                  style={{left:`clamp(calc(var(--uno-hand-col) / 2),${(i+.5)*step}%,calc(100% - var(--uno-hand-col) / 2))`,zIndex:i+1,transform:`translateX(-50%) translateY(${arc*16}px) rotate(${angle}deg)`}}>
                  <UnoCard card={c} mirrorAs={game.last_wild} size="md" className="uno-hand-card"/>
                </button>;
              })}
            </div>:
            <div className="uno-hand-grid mx-auto grid w-max grid-flow-row gap-x-1.5 gap-y-1"
              style={{gridTemplateColumns:`repeat(${columnCount}, var(--uno-hand-col))`,gridTemplateRows:`repeat(${handRows}, calc(var(--uno-hand-col) * 1.5))`}}>
              {hand.slice(0,visibleCount(me,myCount)).map((c,i)=>{
                const ok=canPlay(c);
                return <button key={c+"-"+i} data-hand-card={c} type="button" onClick={()=>onCard(c)} aria-label={cardLabel(c,game.last_wild)+(myTurn&&ok?" — jogável":"")} aria-disabled={!ok}
                  className={cn("uno-hand-button relative shrink-0 rounded-[12%] transition-all hover:z-10 hover:-translate-y-1 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan",myTurn&&played.length===0?(ok?"shadow-glow-cyan":"opacity-65"):"",i===freshIndex&&recentDraw&&clock-recentDraw.at<8000&&"uno-recently-drawn",i===replacementIndex&&"uno-machine-new-card")}>
                  <UnoCard card={c} mirrorAs={game.last_wild} size="md" className="uno-hand-card"/>
                </button>;
              })}
            </div>}
        </div>
      </section>}

      {flights.length>0&&(
        <div className="pointer-events-none fixed inset-0 z-[60]" aria-hidden>
          {flights.map(f=>(
            <div key={f.id} className="uno-play-flight" style={{
              "--start-x":f.fromX+"px","--start-y":f.fromY+"px",
              "--mid-x":(f.fromX+f.toX)/2+"px","--mid-y":((f.fromY+f.toY)/2-52)+"px",
              "--end-x":f.toX+"px","--end-y":f.toY+"px",
            } as CSSProperties}>
              <UnoCard card={f.card} mirrorAs={f.mirrorAs||game.last_wild} size="md" className="!w-[70px] shadow-glow-cyan"/>
            </div>
          ))}
        </div>
      )}
      {drawFlight!==null && (
        <div key={drawFlight} className="uno-draw-flight pointer-events-none absolute z-40" aria-hidden>
          <CardBack size="md"/>
        </div>
      )}
      <Dialog open={!!pendingDetective} onOpenChange={open=>{if(!open)setPendingDetective(null)}}>
        <DialogContent className="glass-strong rounded-3xl border-glass-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Eye className="size-5 text-cyan"/> Coringa Detetive</DialogTitle>
            <DialogDescription>{language==="en"?"First pick an opponent. After viewing their hand for up to 10 seconds, choose the color that puts them at a disadvantage.":"Primeiro escolha o adversário. Depois de inspecionar a mão dele por até 10 segundos, você poderá escolher a cor que mais o prejudica."}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2">
            {game.turn_order.filter(id=>id!==me).map(id=>{
              const player=byId.get(id);
              return <Button key={id} type="button" variant="glass" className="h-12 justify-start rounded-xl"
                onClick={()=>{const card=pendingDetective||"X";setPendingDetective(null);setDetectiveDismissed(false);actions.play(card,undefined,id)}}>
                <Eye className="size-4"/> {player?.nickname??"Jogador"}
              </Button>;
            })}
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
                  <UnoCard card={card} size="lg" className="!w-[72px] !min-w-[72px] !opacity-100 sm:!w-[84px] sm:!min-w-[84px]"/>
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