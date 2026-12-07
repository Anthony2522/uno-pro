import {useEffect,useState} from "react";
import {ArrowLeft,ArrowRight,ArrowLeftRight,Crown,Skull,HelpCircle} from "lucide-react";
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
export function MercyTable({game,players,me,act,busy,canRematch,onRematch,onBack,online=false,sandbox=false}:{game:View;players:MercyParticipant[];me:string;act:(a:Action)=>void;busy:boolean;canRematch:boolean;onRematch:()=>void;onBack:()=>void;online?:boolean;sandbox?:boolean}){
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
  const seconds=Math.max(0,Math.ceil((game.deadline-now)/1000));
  const count=game.counts[me]??0;
  const canCatch=(id:string)=>alive&&game.phase==="turn"&&!game.out.includes(id)&&id!==me&&game.counts[id]===1&&!game.uno[id]&&now-(game.unoSince[id]??now)>=4000;
  const current=players.find(p=>p.id===game.turn);
  const displayedIds=game.ids.filter(id=>id!==me);
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button className={secondary} onClick={onBack}><ArrowLeft className="size-4"/>{t("Voltar ao lobby","Back to lobby")}</button>
      <span className="rounded-full border border-red-700/50 bg-black/50 px-3 py-2 text-xs font-bold uppercase tracking-wider text-red-200">{t("Modo sem misericórdia","No Mercy mode")}</span>
    </div>
    <div className="mercy-arena p-3 sm:p-5">
      <div className="mx-auto grid max-w-5xl gap-2" style={{gridTemplateColumns:"repeat(auto-fit,minmax(min(100%, 90px),1fr))"}}>
        {displayedIds.map(id=>{const p=players.find(x=>x.id===id),out=game.out.includes(id),revived=game.revived.includes(id),n=game.counts[id]??0;return <div key={id} className={"mercy-seat "+(game.turn===id&&!out?"mercy-seat-active":"")} data-mercy-player={id}>
          <div className={out?"mercy-ghost":revived?"mercy-halo":""}><PlayerAvatar id={id} name={nameOf(players,id)} portrait={portrait(p,id)} size="md"/></div>
          <span className="max-w-full truncate text-xs font-bold">{nameOf(players,id)}</span>
          <span className={"text-xs tabular-nums "+(out?"text-white/50":n>=20?"font-black text-red-300":"text-white/80")}>{out?t("Eliminado","Eliminated"):n+" "+t("cartas","cards")}</span>
          {n===1&&game.uno[id]&&!out&&<span className="text-[10px] font-black text-yellow-300">UNO!</span>}
          {canCatch(id)&&<button className="rounded-md bg-red-800 px-2 py-1 text-[10px] font-semibold" onClick={()=>act({type:"catch",target:id})}>{t("Denunciar","Catch UNO")}</button>}
          {online&&p&&!p.bot&&p.online_stats&&<PlayerStatsButton name={p.name} stats={p.online_stats} wallet={p.wallet} compact/>}
        </div>})}
      </div>
      <div className="relative mx-auto my-5 flex min-h-44 max-w-md flex-col items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#27262a] px-3 py-4 shadow-inner sm:min-h-60">
        <div className="flex items-center gap-2 text-sm font-bold">{game.direction===1?<ArrowRight className="size-4 text-red-300"/>:<ArrowLeft className="size-4 text-red-300"/>}
          {game.phase==="finished"?t("Partida encerrada","Match finished"):game.phase==="turn"?<>{mine?t("Sua vez","Your turn"):nameOf(players,game.turn)}<span className="ml-1 rounded-md bg-black/40 px-2 py-1 tabular-nums text-red-100">{sandbox?"∞":seconds+"s"}</span></>:t("Resolvendo efeito","Resolving effect")}
        </div>
        <div className="flex items-center justify-center gap-5 sm:gap-8">
          <button type="button" onClick={()=>act({type:"draw"})} disabled={!mine||game.combo||busy} className="relative flex flex-col items-center gap-1 disabled:opacity-60" aria-label={game.debt?t("Comprar penalidade","Draw penalty"):t("Comprar carta","Draw card")}>
            <MercyBack/><span className="text-xs text-white/65">{game.deckCount} {t("cartas","cards")}</span>
            {game.debt>0&&<span className="absolute -right-2 -top-2 rounded-full border border-red-300 bg-red-800 px-2 py-1 text-lg font-black shadow-lg">+{game.debt}</span>}
          </button>
          <div className="relative flex flex-col items-center gap-1"><MercyCard card={game.top}/><span className="flex items-center gap-1 text-xs text-white/70"><span className="size-3 rounded-full" style={{background:MERCY_COLORS[game.color]}}/>{colorLabels[game.color][en?1:0]}</span>
            {game.last?.lightning&&now-game.last.at<1800&&<svg key={game.last.at} className="mercy-lightning" viewBox="0 0 180 220" aria-hidden="true"><g fill="none" stroke="#fff6de" strokeWidth="3" strokeLinecap="round"><path d="M88 105 54 45 18 35 31 12M88 105 126 55 158 59 173 20M88 105 145 100 153 130 178 141M88 105 121 167 103 197 131 216M88 105 34 153 51 184 15 209M88 105 32 100 19 71 0 85"/></g></svg>}
          </div>
        </div>
        {!!game.debt&&<p className="text-center text-xs font-bold text-red-200">{t("Rebata com +","Counter with +")}{game.minimum}{t(" ou mais, ou compre "," or more, or draw ")}{game.debt}.</p>}
      </div>
      {game.nine&&<div className="mx-auto flex max-w-md items-center justify-between gap-2 rounded-xl border border-red-400/40 bg-red-950/80 p-3"><strong>{t("Regra do 9","Nine challenge")} · {Math.max(0,Math.ceil((game.nine.deadline-now)/1000))}s</strong><button className={primary} disabled={busy||!game.nine.eligible.includes(me)||game.nine.pressed.includes(me)} onClick={()=>act({type:"nine"})}>9!</button></div>}
      {game.phase==="finished"&&<div className="rounded-2xl border border-yellow-400/25 bg-black/50 p-5 text-center"><Crown className="mx-auto mb-2 size-10 text-yellow-300"/><h2 className="text-2xl font-black">{game.winner===me?t("Você venceu!","You won!"):game.winner?nameOf(players,game.winner)+" "+t("venceu!","won!"):t("Partida encerrada","Match finished")}</h2><p className="mt-2 text-sm text-white/70">{t("Classificação final","Final standings")}</p><ol className="mx-auto mt-3 max-w-xs space-y-1 text-left text-sm">{game.placement.map((id,i)=><li key={id} className="flex justify-between rounded-lg bg-white/5 px-3 py-1.5"><span>{i+1}º · {id===me?t("Você","You"):nameOf(players,id)}</span>{game.out.includes(id)&&<Skull className="size-4 text-white/40"/>}</li>)}</ol>{canRematch&&<button className={primary+" mt-4"} onClick={onRematch} disabled={busy}>{t("Jogar novamente","Play again")}</button>}</div>}
    </div>
    {game.phase!=="finished"&&<div className="rounded-2xl border border-red-800/50 bg-[#1d0e14] p-3 sm:p-4">
      {game.rules.coins&&alive&&<div className="mb-3 flex justify-between gap-2" aria-label={t("Fichas de poder","Power tokens")}>
        <button type="button" className={secondary+" !px-2 sm:!px-3"} disabled={!mine||!game.coins.mercy||game.combo||busy} onClick={()=>setConfirm(true)}><span className="size-10"><MercyToken/></span><span className="text-left"><strong className="block">Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.mercy?t("7 cartas novas","7 new cards"):t("Usada","Used")}</span></span></button>
        <button type="button" className={secondary+" !px-2 sm:!px-3 "+(double?"!border-red-400 ring-2 ring-red-600":"")} disabled={!canDouble||busy} onClick={()=>setDouble(v=>!v)} aria-pressed={double}><span className="text-right"><strong className="block">No Mercy</strong><span className="block text-[10px] text-white/65">{game.coins.noMercy?t("Dobrar ataque","Double attack"):t("Usada","Used")}</span></span><span className="size-10"><MercyToken dark/></span></button>
      </div>}
      <div className="flex items-center justify-between gap-2"><div className="flex min-w-0 items-center gap-2"><div className={game.out.includes(me)?"mercy-ghost":game.revived.includes(me)?"mercy-halo":""}><PlayerAvatar id={me} name={nameOf(players,me)} portrait={portrait(players.find(p=>p.id===me),me)} size="sm"/></div><div className="min-w-0"><p className="truncate text-sm font-bold">{t("Sua mão","Your hand")} · {count}</p><p className="text-[10px] text-white/60">{game.out.includes(me)?t("Você foi eliminado","You were eliminated"):!alive?t("Observador","Spectator"):t("Limite: 25 cartas","Limit: 25 cards")}</p></div></div>
        <div className="flex gap-2"><button className={primary} disabled={!alive||game.phase!=="turn"||count!==1||game.uno[me]||busy} onClick={()=>act({type:"uno"})}>UNO!</button>{game.combo&&mine&&<button className={secondary} disabled={busy} onClick={()=>act({type:"end"})}>{t("Encerrar vez","End turn")}</button>}</div>
      </div>
      {double&&<p role="status" className="mt-3 rounded-lg bg-black/60 p-2 text-center text-sm font-semibold text-red-200">{t("Quer dobrar o poder de ataque de qual carta?","Which attack card do you want to double?")}</p>}
      <div className="mt-3 flex min-h-32 flex-wrap justify-center gap-1.5 pb-2 pt-2 sm:gap-2" aria-label={t("Cartas da mão","Hand cards")}>{game.hand.map((card,i)=><MercyCard key={i+":"+card} card={card} disabled={busy||!(double?game.doubleLegal[i]:game.legal[i])} doubled={double&&!!game.doubleLegal[i]} onClick={()=>choose(card)}/>)}</div>
      {mine&&!game.combo&&!game.debt&&<p className="text-center text-xs text-white/50">{t("Você pode comprar quantas cartas quiser; jogue uma carta para passar a vez.","You may draw as many cards as you want; play a card to end your turn.")}</p>}
    </div>}
    <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{t("Tem certeza de que merece misericórdia?","Are you sure you deserve mercy?")}</DialogTitle><DialogDescription>{t("Sua mão será descartada e você receberá 7 cartas novas. Uso único.","Discard your hand and draw seven new cards. Single use.")}</DialogDescription></DialogHeader><span className="mx-auto size-24"><MercyToken/></span><div className="grid grid-cols-2 gap-3"><button className={secondary+" opacity-60"} disabled={busy||!mine} onClick={()=>{setConfirm(false);act({type:"mercy"});}}>{t("Sim","Yes")}</button><button className={primary} onClick={()=>setConfirm(false)}>{t("Não","No")}</button></div></DialogContent></Dialog>
    <Dialog open={!!pick} onOpenChange={v=>{if(!v)setPick(null)}}><DialogContent className="mercy-theme glass-strong max-w-sm rounded-3xl"><DialogHeader><DialogTitle>{pick&&symbol(pick.card)==="7"?t("Com quem trocar sua mão?","Whose hand do you want to swap with?"):t("Escolha a cor","Choose the color")}</DialogTitle><DialogDescription>{pick?cardName(pick.card):""}</DialogDescription></DialogHeader>
      {pick&&<div className="flex justify-center"><MercyCard card={pick.card} doubled={pick.double}/></div>}
      {pick&&(symbol(pick.card)==="7"?<div className="grid max-h-[45dvh] gap-2 overflow-y-auto">{game.ids.filter(id=>id!==me&&!game.out.includes(id)).map(id=><button key={id} className={secondary+" justify-start"} onClick={()=>go(pick.card,pick.double,undefined,id)}><PlayerAvatar id={id} name={nameOf(players,id)} portrait={portrait(players.find(p=>p.id===id),id)} size="sm"/>{nameOf(players,id)} · {game.counts[id]} {t("cartas","cards")}</button>)}</div>:<div className="grid grid-cols-2 gap-2">{COLORS.map(c=><button key={c} className="rounded-xl border-2 border-black p-3 text-sm font-black text-white shadow-lg" style={{background:MERCY_COLORS[c]}} onClick={()=>go(pick.card,pick.double,c)}>{colorLabels[c][en?1:0]}{symbol(pick.card)==="WA"&&<span className="block text-xs">{t("Descarta","Discard")} {game.hand.filter(x=>colorOf(x)===c).length}</span>}</button>)}</div>)}
    </DialogContent></Dialog>
    {game.event&&<MercyEventOverlay key={game.event.at+":"+game.phase} game={game} players={players} me={me} act={act} busy={busy} now={now}/>}
  </div>;
}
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
