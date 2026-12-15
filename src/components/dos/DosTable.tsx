import {useEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {toast} from "sonner";
import {ArrowDownUp,Flame,Hand,Layers,LockKeyhole,Link2,OctagonX,ShieldOff,Eye,Crown,RotateCw,RotateCcw,X as Close} from "lucide-react";
import {Dialog,DialogContent,DialogDescription,DialogHeader,DialogTitle} from "@/components/ui/dialog";
import {PlayerAvatar} from "@/components/uno/PlayerAvatar";
import {PlayerStatsButton} from "@/components/uno/PlayerStats";
import {useLanguage} from "@/lib/uno/i18n";
import {cn} from "@/lib/utils";
import type {OnlineStats,Wallet} from "@/lib/uno/api";
import {preferredAvatar} from "../../../server/avatars.js";
import {COLORS,evaluatePlay,viewState,TURN_MS,DOS_GRACE_MS,ISOLATION_LIMIT,TRES_ROUNDS,type Action,type Color,type View,type PileView,type DosPlayer,type DosEffect} from "../../../server/dos.js";
import {DosCard,DosBack,dosCardName,dosColor,dosSymbol} from "./DosCard";
import "./dos.css";

export type DosParticipant=DosPlayer&{online_stats?:OnlineStats;wallet?:Wallet;spectator?:boolean};
const btn="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 bg-black/30 px-3 py-2 text-sm font-bold text-white transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35";
const hot=btn+" dos-hot-button !border-orange-300/40";
const COLOR_BG:Record<string,string>={r:"bg-uno-r",y:"bg-uno-y",g:"bg-uno-g",b:"bg-uno-b"};
const portrait=(p:DosParticipant|undefined,id:string)=>({avatar_index:p?.avatar_index??preferredAvatar(id),avatar_url:p?.avatar_url??null});
const rank=(c:string)=>{const s=dosSymbol(c);return /^\d+$/.test(s)?Number(s):s==="#"?10.5:dosColor(c)?20:40;};
const effectiveOf=(game:View,c:string)=>c==="Q"?(game.lastWild||"W"):c;
type Pending={pile:number;cards:string[];indices:number[];color?:Color;interdict?:number;target?:string;negate?:boolean};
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
export function DosTable({game,players,me,act,busy,sandbox=false,sandboxControls,spectating=false}:{game:View;players:DosParticipant[];me:string;act:(a:Action)=>void;busy:boolean;sandbox?:boolean;sandboxControls?:ReactNode;spectating?:boolean}){
  const {language}=useLanguage(),en=language==="en",t=(pt:string,eng:string)=>en?eng:pt;
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const id=window.setInterval(()=>setNow(Date.now()),250);return()=>clearInterval(id);},[]);
  const [tray,setTray]=useState<number[]>([]);
  const [pending,setPending]=useState<Pending|null>(null);
  const [warning,setWarning]=useState<string|null>(null);
  const [sortBy,setSortBy]=useState<"number"|"color">(()=>{try{return localStorage.getItem("dospro.sort")==="color"?"color":"number";}catch{return "number";}});
  const handKey=game.hand.join(",");
  useEffect(()=>{setTray([]);setPending(null);},[handKey,me]);
  useEffect(()=>{if(!warning)return;const id=window.setTimeout(()=>setWarning(null),2600);return()=>clearTimeout(id);},[warning]);
  const nameOf=(id:string|null|undefined)=>players.find(p=>p.id===id)?.name??game.players.find(p=>p.id===id)?.name??t("Jogador","Player");
  const dealing=now<(game.dealEndsAt??0);
  const alive=game.ids.includes(me)&&!game.winners.includes(me)&&!game.out.includes(me)&&!spectating;
  const mine=alive&&game.phase==="turn"&&game.turn===me&&!dealing;
  const countered=game.turnLog.some(x=>x.counter);
  const battle=game.debt>0&&!countered;
  const used=new Set(game.turnLog.map(x=>x.pile));
  const sim=useMemo(()=>viewState(game,me),[game,me]);
  const trayCards=tray.map(i=>game.hand[i]!).filter(Boolean);
  const verdict=(pile:PileView)=>trayCards.length?evaluatePlay(sim,me,pile.id,trayCards):null;
  const blockedForMe=(p:PileView)=>p.trava===me||p.interdict.includes(me);
  const restricted=game.piles.some(p=>blockedForMe(p)||p.lock?.ids.includes(me))||game.par.includes(me);
  const canDraw=mine&&!game.turnLog.length&&!game.drawn&&!battle;
  const canEnd=mine&&!battle&&(game.turnLog.length>0||game.drawn||game.piles.every(blockedForMe));
  const canNegate=mine&&!game.turnLog.length&&game.hand.includes("N")&&(game.debt>0||restricted);
  const dosState=game.dos[me];
  const canCallDos=alive&&!!dosState&&!dosState.called;
  const callWord=game.tres?"TRES":"DOS";
  const catchable=alive?game.ids.filter(id=>id!==me&&game.dos[id]&&!game.dos[id]!.called&&now-game.dos[id]!.since>=DOS_GRACE_MS&&!game.winners.includes(id)&&!game.out.includes(id)):[];
  const remaining=Math.max(0,game.deadline-now);
  // Effects become short notices (announcements are aggregated by the engine per turn).
  const seen=useRef<number>(game.effects.at(-1)?.id??0);
  useEffect(()=>{
    for(const e of game.effects){if(e.id<=seen.current)continue;seen.current=e.id;const m=describe(e);if(m)toast(m,{duration:e.type==="tres"?4200:2600,className:"dos-toast"});}
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[game.effects]);
  function describe(e:DosEffect):string|null{
    const who=e.by===me?t("Você","You"):e.name,target=e.target===me?t("você","you"):e.target_name??"";
    switch(e.type){
      case "penalty":return e.reason==="bomb"?null:e.reason==="nine"?t(`Regra do 9: ${target} comprou ${e.n}`,`Nine rule: ${target} drew ${e.n}`):t(`${target} comeu ${e.n} carta${e.n===1?"":"s"}`,`${target} took ${e.n} card${e.n===1?"":"s"}`);
      case "catch":return t(`${who} denunciou ${target}: Sem ${callWord}! +2`,`${who} caught ${target}: no ${callWord}! +2`);
      case "dos":return t(`${who} gritou ${e.n===3?"TRES":"DOS"}!`,`${who} called ${e.n===3?"TRES":"DOS"}!`);
      case "skip":return e.n?t(`${target} foi bloqueado e come ${e.n} sem poder rebater`,`${target} is blocked and takes ${e.n} without answering`):t(`${target} perdeu a vez`,`${target} loses the turn`);
      case "blocked":return t(`${target} está com os dois descartes bloqueados e perdeu a vez`,`${target} has both piles closed and loses the turn`);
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
      case "sum":return null;
      default:return null;
    }
  }
  const pickCard=(i:number)=>{if(!alive||spectating)return;setTray(prev=>prev.includes(i)?prev.filter(x=>x!==i):[...prev,i]);};
  function tryPile(pile:PileView){
    if(!mine||busy)return;
    if(!trayCards.length){setWarning(t("Selecione uma ou mais cartas e depois toque no descarte.","Select one or more cards, then tap a pile."));return;}
    const r=verdict(pile);
    if(typeof r==="string"){const m=ERRORS[r];setWarning(m?m[en?1:0]:t("Jogada inválida.","Invalid play."));return;}
    proceed({pile:pile.id,cards:trayCards,indices:tray});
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
  const step=!pending?null:pending.negate?(pending.pile<0?"negate-pile":"color"):!dosColor(effectiveOf(game,pending.cards.at(-1)!))&&!pending.color?"color":pending.cards.some(c=>effectiveOf(game,c)==="WI")&&pending.interdict==null?"interdict":"target";
  // Pointer reorder inside the tray: a short tap returns the card to the hand.
  const drag=useRef<{index:number;x:number;moved:boolean}|null>(null);
  const trayRef=useRef<HTMLDivElement>(null);
  function trayDown(e:React.PointerEvent,index:number){drag.current={index,x:e.clientX,moved:false};(e.target as HTMLElement).setPointerCapture?.(e.pointerId);}
  function trayMove(e:React.PointerEvent){const d=drag.current;if(d&&Math.abs(e.clientX-d.x)>8)d.moved=true;}
  function trayUp(e:React.PointerEvent){
    const d=drag.current;drag.current=null;if(!d)return;
    if(!d.moved){setTray(prev=>prev.filter((_,i)=>i!==d.index));return;}
    const items=[...(trayRef.current?.querySelectorAll("[data-tray-card]")??[])] as HTMLElement[];
    let to=items.findIndex(el=>{const r=el.getBoundingClientRect();return e.clientX<r.left+r.width/2;});
    if(to<0)to=items.length-1;else if(to>d.index)to--;
    setTray(prev=>{const next=[...prev];const [x]=next.splice(d.index,1);next.splice(to,0,x!);return next;});
  }
  const sorted=game.hand.map((c,i)=>({c,i})).filter(x=>!tray.includes(x.i)).sort((a,b)=>sortBy==="color"?((dosColor(a.c)??"z").localeCompare(dosColor(b.c)??"z")||rank(a.c)-rank(b.c)):(rank(a.c)-rank(b.c)||(dosColor(a.c)??"z").localeCompare(dosColor(b.c)??"z")));
  const lastMoveByPile=new Map<number,number>();for(const m of game.cardMoves)lastMoveByPile.set(m.pile,m.id);
  const opponents=game.ids.filter(id=>id!==me||spectating);
  const turnName=game.turn===me?t("Sua vez","Your turn"):t(`Vez de ${nameOf(game.turn)}`,`${nameOf(game.turn)}'s turn`);
  const heat=(p:PileView)=>game.tres||game.cooldown||!game.rules.isolation?0:Math.min(ISOLATION_LIMIT,p.idle);
  const tresLeft=game.tres?Math.max(0,TRES_ROUNDS-Math.min(...game.ids.filter(id=>!game.winners.includes(id)&&!game.out.includes(id)).map(id=>game.tres!.turns[id]??0))):0;
  return <div className={cn("dos-table relative flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-2 pb-2 pt-2 sm:px-4",game.tres&&"dos-tres")}>
    {/* opponents */}
    <div className="dos-opponents grid shrink-0 gap-1.5" style={{gridTemplateColumns:`repeat(${Math.min(opponents.length,5)},minmax(0,1fr))`}}>
      {opponents.map(id=>{
        const p=players.find(x=>x.id===id)??game.players.find(x=>x.id===id),turn=game.turn===id&&game.phase==="turn"&&!dealing,place=game.winners.indexOf(id);
        const progress=turn?Math.max(0,Math.min(1,remaining/TURN_MS)):0;
        return <div key={id} className={cn("dos-seat relative flex min-w-0 flex-col items-center gap-0.5 rounded-2xl border px-1 py-1.5",turn?"border-orange-400/70 bg-orange-500/15":"border-white/10 bg-black/20",game.out.includes(id)&&"opacity-40")}>
          <span className="relative">
            {turn&&<svg className="absolute -inset-1.5 size-[calc(100%+12px)] -rotate-90" viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="20" r="18" fill="none" stroke="rgba(255,255,255,.12)" strokeWidth="3"/><circle cx="20" cy="20" r="18" fill="none" stroke="#fb923c" strokeWidth="3" strokeDasharray={`${progress*113} 113`} strokeLinecap="round"/></svg>}
            <PlayerAvatar id={id} name={nameOf(id)} size="sm" portrait={portrait(p as DosParticipant,id)}/>
            {place>=0&&<span className="absolute -right-2 -top-2 rounded-full bg-yellow-400 px-1 text-[10px] font-black text-black">{place+1}º</span>}
          </span>
          <span className="w-full truncate text-center text-[11px] font-semibold">{nameOf(id)}</span>
          <span className="flex items-center gap-1 text-[11px] text-white/80"><Layers className="size-3"/>{game.counts[id]}{game.dos[id]?.called&&<b className="text-orange-300">{game.dos[id]!.target===3?"TRES":"DOS"}!</b>}</span>
          {!p?.bot&&(p as DosParticipant)?.online_stats&&<span className="hidden sm:block"><PlayerStatsButton name={nameOf(id)} stats={(p as DosParticipant).online_stats!} wallet={(p as DosParticipant).wallet} compact/></span>}
          {game.par.includes(id)&&<span className="text-[9px] font-bold text-yellow-200">PAR</span>}
        </div>;
      })}
    </div>
    {/* status line */}
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-2 text-center text-xs sm:text-sm">
      <span className={cn("rounded-full px-3 py-1 font-bold",mine?"bg-orange-500 text-white":"bg-black/30")}>{dealing?t("Distribuindo cartas…","Dealing cards…"):game.phase==="finished"?t("Partida encerrada","Match over"):turnName}</span>
      {game.phase==="turn"&&!dealing&&<span className="tabular-nums text-white/70">{Math.ceil(remaining/1000)}s</span>}
      <span className="inline-flex items-center gap-1 text-white/60" title={t("Sentido","Direction")}>{game.direction===1?<RotateCw className="size-4 dos-spin"/>:<RotateCcw className="size-4 dos-spin-rev"/>}</span>
      {game.tres&&<span className="dos-tres-badge rounded-full px-3 py-1 font-black tracking-widest">TRES · {tresLeft} {t(tresLeft===1?"rodada":"rodadas",tresLeft===1?"round":"rounds")}</span>}
      {game.cooldown&&<span className="rounded-full bg-black/30 px-3 py-1 text-white/60">{t("Contadores em descanso","Counters cooling down")}</span>}
    </div>
    {catchable.length>0&&<div className="flex shrink-0 justify-center"><button className={hot+" animate-pulse"} disabled={busy} onClick={()=>act({type:"catch",target:catchable[0]!})}>{t(`Sem ${game.dos[catchable[0]!]?.target===3?"TRES":"DOS"}! Denunciar ${nameOf(catchable[0])}`,`No ${game.dos[catchable[0]!]?.target===3?"TRES":"DOS"}! Catch ${nameOf(catchable[0])}`)}</button></div>}
    {/* table: tray above the piles, deck on the side */}
    <div className="dos-felt relative flex min-h-0 flex-1 flex-col items-center justify-center gap-2 rounded-[2rem] px-2 py-3">
      <div ref={trayRef} className={cn("dos-tray flex min-h-[4.6rem] w-full max-w-xl items-center justify-center gap-1 rounded-2xl border border-dashed px-2 py-1",trayCards.length?"border-orange-300/60 bg-black/30":"border-white/10")} onPointerMove={trayMove} onPointerUp={trayUp} aria-label={t("Cartas selecionadas","Selected cards")}>
        {trayCards.length?trayCards.map((c,i)=><button key={tray[i]} data-tray-card type="button" className="touch-none" onPointerDown={e=>trayDown(e,i)} aria-label={t("Devolver ","Return ")+dosCardName(c,en)}><DosCard card={c} size="sm" mirrorAs={game.lastWild} en={en} className="dos-tray-card"/></button>)
          :<span className="px-2 text-center text-[11px] text-white/45">{mine?(battle?t(`Rebata o +${game.debt} com cartas de come${game.debtFive?" (+5 só com +5)":""} ou coma.`,`Answer +${game.debt} with draw cards${game.debtFive?" (+5 only with +5)":""} or take them.`):t("Selecione cartas (combo na ordem tocada) e toque em um descarte. Arraste aqui para mudar a ordem.","Select cards (combos in tap order), then tap a pile. Drag here to reorder.")):t("Aguarde sua vez.","Wait for your turn.")}</span>}
      </div>
      {warning&&<div role="alert" className="dos-warning absolute top-[5.2rem] z-30 rounded-xl border border-orange-300/50 bg-black/80 px-3 py-2 text-center text-xs font-semibold">{warning}</div>}
      <div className="flex w-full items-center justify-center gap-2 sm:gap-6">
        {game.piles.map(pile=>{
          const r=verdict(pile),ok=r!=null&&typeof r!=="string",isUsed=used.has(pile.id),closed=blockedForMe(pile),h=heat(pile);
          const top=pile.top,hashValue=dosSymbol(top)==="#"?pile.value:null;
          return <div key={pile.id} className="flex flex-col items-center gap-1">
            <button type="button" onClick={()=>tryPile(pile)} disabled={!mine||busy} data-heat={h} data-burning={(game.tres?.pile===pile.id)||undefined} data-valid={mine&&trayCards.length?(ok?"yes":"no"):undefined}
              aria-label={t("Descarte ","Pile ")+(pile.id+1)+": "+dosCardName(top,en)}
              className={cn("dos-pile relative rounded-2xl p-2 transition",pile.extra&&"dos-pile-extra",closed&&mine&&"opacity-50")}>
              <span className={cn("dos-pile-ring absolute inset-0 rounded-2xl",COLOR_BG[pile.color])} aria-hidden/>
              {pile.recent.slice(-3,-1).map((c,i)=><span key={i} className="absolute inset-2" style={{transform:`rotate(${(i-1)*9}deg)`}} aria-hidden><DosCard card={c} size="lg" mirrorAs={game.lastWild}/></span>)}
              <span key={lastMoveByPile.get(pile.id)??"start"} className="relative block dos-card-in"><DosCard card={top} size="lg" mirrorAs={game.lastWild} as={hashValue} en={en}/></span>
              {isUsed&&<span className="absolute -right-1 -top-1 rounded-full bg-emerald-500 px-1.5 text-[10px] font-black">✓</span>}
              {pile.trava&&<span className="dos-pile-tag absolute -left-1 top-2" title={t("Trava","Chain Lock")}><Link2 className="size-3"/><LockKeyhole className="size-3"/>{nameOf(pile.trava)}</span>}
              {pile.interdict.length>0&&<span className="dos-pile-tag absolute -left-1 bottom-8"><OctagonX className="size-3"/>{pile.interdict.includes(me)?t("Interditado","Closed"):pile.interdict.length}</span>}
              {pile.lock&&<span className="dos-pile-tag absolute -right-1 bottom-8"><LockKeyhole className="size-3"/><span className={cn("size-2.5 rounded-full",COLOR_BG[pile.lock.color])}/></span>}
            </button>
            {game.rules.isolation&&<span className={cn("dos-heat flex items-center gap-0.5 text-[11px] font-bold tabular-nums",h>=2&&"text-orange-300")}>
              {game.tres?(pile.extra?<><Flame className="size-3.5 text-orange-400"/>TRES</>:<span className="text-white/40">—</span>):game.cooldown?<span className="text-white/40">{t("pausado","paused")}</span>:<>{Array.from({length:ISOLATION_LIMIT},(_,i)=><Flame key={i} className={cn("size-3.5",i<h?"text-orange-400 dos-ember":"text-white/20")}/>)}<span className="ml-0.5">{h}/{ISOLATION_LIMIT}</span></>}
            </span>}
          </div>;
        })}
        <div className="flex flex-col items-center gap-1">
          <button type="button" onClick={()=>canDraw?act({type:"draw"}):battle&&mine?act({type:"accept"}):undefined} disabled={busy||!(canDraw||(battle&&mine))} className="relative rounded-2xl p-1 transition enabled:hover:scale-105" aria-label={battle?t(`Comer ${game.debt}`,`Take ${game.debt}`):t("Comprar","Draw")}>
            <DosBack size="md"/>
            {(canDraw||(battle&&mine))&&<span className="absolute -bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-orange-500 px-2 text-xs font-black">{battle?t(`Comer +${game.debt}`,`Take +${game.debt}`):"+"+(game.tres?3:2)}</span>}
          </button>
          <span className="text-[11px] text-white/50">{game.deckCount}</span>
        </div>
      </div>
      {game.debt>0&&<div className="dos-debt flex items-center gap-1 rounded-full px-4 py-1 font-display text-2xl font-black"><Flame className="size-6"/>+{game.debt}{game.debtFive&&<span className="text-xs font-bold">{t("só +5","+5 only")}</span>}</div>}
      {game.par.includes(me)&&<span className="rounded-full bg-yellow-500/20 px-3 py-1 text-xs font-bold text-yellow-200">{t("Coringa Par: só números pares nesta vez","Even Wild: only even numbers this turn")}</span>}
    </div>
    {/* actions */}
    <div className="flex shrink-0 flex-wrap items-center justify-center gap-2">
      {canCallDos&&<button className={hot+" text-base"} disabled={busy} onClick={()=>act({type:"dos"})}>{callWord}!</button>}
      {mine&&battle&&<button className={btn} disabled={busy} onClick={()=>act({type:"accept"})}><Hand className="size-4"/>{t(`Comer ${game.debt} e passar`,`Take ${game.debt} and pass`)}</button>}
      {canNegate&&<button className={btn} disabled={busy} onClick={()=>setPending({pile:-1,cards:["N"],indices:[],negate:true})}><ShieldOff className="size-4"/>{t("Usar Negação","Use Negation")}</button>}
      {mine&&<button className={btn} disabled={busy||!canEnd} onClick={()=>act({type:"end"})}>{game.turnLog.length?t("Terminar vez","End turn"):t("Passar","Pass")}</button>}
      {trayCards.length>0&&<button className={btn} onClick={()=>setTray([])}><Close className="size-4"/>{t("Limpar","Clear")}</button>}
      <button className={btn} onClick={()=>{const next=sortBy==="number"?"color":"number";setSortBy(next);try{localStorage.setItem("dospro.sort",next);}catch{/* private mode */}}} aria-label={t("Ordenar mão","Sort hand")}><ArrowDownUp className="size-4"/>{sortBy==="number"?t("Número","Number"):t("Cor","Color")}</button>
      {sandboxControls}
    </div>
    {/* hand */}
    {alive&&<div className="dos-hand shrink-0 overflow-x-auto overflow-y-visible rounded-2xl border border-white/10 bg-black/25 px-2 pb-2 pt-3">
      <div className="mx-auto flex w-max items-end gap-1">
        {sorted.map(({c,i})=><button key={i+":"+c} type="button" onClick={()=>pickCard(i)} className="transition hover:-translate-y-1.5" aria-label={dosCardName(c,en)}><DosCard card={c} size="md" mirrorAs={game.lastWild} en={en}/></button>)}
        {!sorted.length&&!trayCards.length&&<span className="py-6 text-sm text-white/50">{t("Sem cartas","No cards")}</span>}
      </div>
    </div>}
    {!alive&&game.phase!=="finished"&&<p className="shrink-0 rounded-2xl bg-black/30 p-3 text-center text-sm">{game.winners.includes(me)?t(`Você terminou em ${game.winners.indexOf(me)+1}º lugar! Acompanhe o restante da partida.`,`You finished in place ${game.winners.indexOf(me)+1}! Watch the rest of the match.`):t("Você está assistindo a esta partida.","You are watching this match.")}</p>}
    {/* nine race */}
    {game.nine&&game.nine.eligible.includes(me)&&!game.nine.pressed.includes(me)&&<div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center"><button className="dos-nine pointer-events-auto size-40 rounded-full font-display text-7xl font-black" onClick={()=>act({type:"nine"})}>9!</button></div>}
    {/* choices */}
    <Dialog open={step==="color"} onOpenChange={o=>{if(!o)setPending(null);}}>
      <DialogContent className="dos-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Escolha a cor","Choose the color")}</DialogTitle><DialogDescription>{t("A cor vale só para este descarte.","The color applies to this pile only.")}</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3">{COLORS.map(c=><button key={c} className={cn("h-20 rounded-2xl font-bold shadow-card",COLOR_BG[c])} onClick={()=>pending&&proceed({...pending,color:c})}>{({r:t("Vermelho","Red"),y:t("Amarelo","Yellow"),g:t("Verde","Green"),b:t("Azul","Blue")})[c]}</button>)}</div>
      </DialogContent>
    </Dialog>
    <Dialog open={step==="interdict"||step==="negate-pile"} onOpenChange={o=>{if(!o)setPending(null);}}>
      <DialogContent className="dos-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{step==="interdict"?t("Qual descarte interditar?","Which pile do you want to close?"):t("Em qual descarte jogar a Negação?","Which pile gets the Negation?")}</DialogTitle><DialogDescription>{step==="interdict"?t("Cada adversário não poderá usá-lo na próxima vez.","Each opponent cannot use it on their next turn."):t("A Negação cancela o que estiver contra você e encerra sua vez.","Negation cancels what is against you and ends your turn.")}</DialogDescription></DialogHeader>
        <div className="flex justify-center gap-3">{game.piles.map(p=><button key={p.id} className="rounded-2xl p-1 hover:bg-white/10" onClick={()=>pending&&proceed(step==="interdict"?{...pending,interdict:p.id}:{...pending,pile:p.id})}><DosCard card={p.top} size="md" mirrorAs={game.lastWild}/></button>)}</div>
      </DialogContent>
    </Dialog>
    <Dialog open={step==="target"} onOpenChange={o=>{if(!o)setPending(null);}}>
      <DialogContent className="dos-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Quem você quer investigar?","Whose hand do you want to see?")}</DialogTitle><DialogDescription>{t("Você verá as cartas dessa pessoa por 10 segundos.","You will see their cards for 10 seconds.")}</DialogDescription></DialogHeader>
        <div className="grid gap-2">{game.ids.filter(id=>id!==me&&!game.winners.includes(id)&&!game.out.includes(id)).map(id=><button key={id} className={btn+" justify-start"} onClick={()=>pending&&proceed({...pending,target:id})}><PlayerAvatar id={id} name={nameOf(id)} size="sm" portrait={portrait(players.find(p=>p.id===id),id)}/>{nameOf(id)} · {game.counts[id]}</button>)}</div>
      </DialogContent>
    </Dialog>
    <Dialog open={!!game.reaction&&game.reaction.target===me&&!pending} onOpenChange={()=>{}}>
      <DialogContent onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()} className="dos-theme glass-strong max-w-sm rounded-3xl [&>button:last-child]:hidden">
        <DialogHeader><DialogTitle>{t(`${nameOf(game.reaction?.source)} bloqueou você`,`${nameOf(game.reaction?.source)} blocked you`)}</DialogTitle><DialogDescription>{game.reaction?.eat?t(`Você perderia a vez e comeria ${game.reaction.eat} cartas. Usar a Negação?`,`You would lose the turn and take ${game.reaction.eat} cards. Use Negation?`):t("Você perderia a vez. Usar a Negação?","You would lose your turn. Use Negation?")} {Math.max(0,Math.ceil(((game.reaction?.deadline??0)-now)/1000))}s</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-2"><button className={btn} disabled={busy} onClick={()=>act({type:"decline"})}>{t("Aceitar","Accept")}</button><button className={hot} disabled={busy} onClick={()=>setPending({pile:-1,cards:["N"],indices:[],negate:true})}><ShieldOff className="size-4"/>{t("Negar","Negate")}</button></div>
      </DialogContent>
    </Dialog>
    <Dialog open={game.phase==="accomplice"&&game.accomplice?.id===me} onOpenChange={()=>{}}>
      <DialogContent onEscapeKeyDown={e=>e.preventDefault()} onPointerDownOutside={e=>e.preventDefault()} className="dos-theme glass-strong max-w-sm rounded-3xl [&>button:last-child]:hidden">
        <DialogHeader><DialogTitle>{t("Regra da Cumplicidade","Complicity rule")}</DialogTitle><DialogDescription>{t(`Você vai comer ${game.accomplice?.n} cartas. Escolha um adversário para dividir: você fica com ${Math.ceil((game.accomplice?.n??0)/2)} e ele com ${Math.floor((game.accomplice?.n??0)/2)}.`,`You must take ${game.accomplice?.n} cards. Pick an opponent to split them: you keep ${Math.ceil((game.accomplice?.n??0)/2)}, they take ${Math.floor((game.accomplice?.n??0)/2)}.`)}</DialogDescription></DialogHeader>
        <div className="grid gap-2">{game.ids.filter(id=>id!==me&&!game.winners.includes(id)&&!game.out.includes(id)).map(id=><button key={id} className={btn+" justify-start"} disabled={busy} onClick={()=>act({type:"accomplice",target:id})}><PlayerAvatar id={id} name={nameOf(id)} size="sm" portrait={portrait(players.find(p=>p.id===id),id)}/>{nameOf(id)} · {game.counts[id]}</button>)}</div>
      </DialogContent>
    </Dialog>
    {game.detective&&now<game.detective.until&&<div className="fixed inset-x-2 top-20 z-40 mx-auto max-w-lg rounded-2xl border border-orange-300/40 bg-black/90 p-3 shadow-2xl">
      <p className="mb-2 flex items-center gap-2 text-sm font-bold"><Eye className="size-4"/>{t(`Cartas de ${nameOf(game.detective.target)}`,`${nameOf(game.detective.target)}'s cards`)} · {Math.ceil((game.detective.until-now)/1000)}s</p>
      <div className="flex flex-wrap gap-1">{game.detective.cards.map((c,i)=><DosCard key={i} card={c} size="sm" mirrorAs={game.lastWild}/>)}</div>
    </div>}
    {dealing&&<div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center"><div className="dos-deal flex flex-col items-center gap-3"><DosBack size="lg"/><span className="font-display text-xl font-black">{t("Distribuindo cartas…","Dealing cards…")}</span></div></div>}
    {sandbox&&<span className="absolute left-3 top-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-white/60">Sandbox</span>}
    {game.phase==="finished"&&<div className="absolute inset-x-0 top-24 z-20 mx-auto w-fit rounded-2xl bg-black/70 px-4 py-2 text-center font-bold"><Crown className="mx-auto size-6 text-yellow-300"/>{nameOf(game.winner)} {t("venceu!","wins!")}</div>}
  </div>;
}
