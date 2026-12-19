// DOS Pro — independent, serializable rules engine shared by the server, the
// offline mode and the Sandbox. It follows the "DOS PRO — Regras e mecânicas"
// rulebook: two permanent discard piles (three in TRES mode), one play per
// pile per turn, sums, UNO Pro combos, a unified draw battle and the exclusive
// Trava, Interdição, Par, TRES and Dobro cards (Hashtag left the deck).
export const COLORS=["r","y","g","b"];
export const MAX_PLAYERS=10, MIN_CARDS=2, MAX_CARDS=30;
export const TURN_MS=35_000, TRES_TURN_MS=50_000, REVEAL_MS=5_000, DEAL_MS=6_000, DOS_GRACE_MS=4_000, NINE_MS=9_200, REACTION_MS=9_000, ACCOMPLICE_MS=15_000, DETECTIVE_MS=10_000;
export const ACCOMPLICE_LIMIT=40, MAX_DEBT=100, ISOLATION_LIMIT=3, TRES_ROUNDS=3;
export const DEFAULT_RULES=Object.freeze({initialCards:12,repeat:true,sequence:true,sum:true,stack:true,nine:true,isolation:true});
// Physical deck from section 7 of the rulebook, without the Hashtag cards (229 cards).
export const COLORED_COUNTS=Object.freeze({D:3,D4:2,S:3,R:3,T:2,L:2,K:2});
export const WILD_COUNTS=Object.freeze({W:10,W4:10,W5:2,X:1,B:1,N:1,Q:1,WD:10,WI:2,WP:2,W3:1});
const fail=code=>{throw Error(code);};
const clone=g=>JSON.parse(JSON.stringify(g));
const shuffle=(a,rng=Math.random)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export const colorOf=c=>typeof c==="string"&&COLORS.includes(c[0])?c[0]:null;
export const symbol=c=>colorOf(c)?c.slice(1):c;
export const isWild=c=>!colorOf(c);
export const isNumber=c=>/^(?:[1-9]|10)$/.test(symbol(c));
export const isNumeric=c=>isNumber(c)||symbol(c)==="#";
const DRAW={D:2,T:2,D4:4,W4:4,W5:5};
export const drawValue=s=>DRAW[s]??0;
export function deck(){
  const cards=[];
  for(const c of COLORS){
    for(let n=1;n<=10;n++)for(let k=0;k<3;k++)cards.push(c+n);
    for(const [s,n] of Object.entries(COLORED_COUNTS))for(let k=0;k<n;k++)cards.push(c+s);
  }
  for(const [s,n] of Object.entries(WILD_COUNTS))for(let k=0;k<n;k++)cards.push(s);
  return cards;
}
export function rulesFor(input={}){
  const out={};
  for(const [k,v] of Object.entries(DEFAULT_RULES)){
    if(k==="initialCards"){const n=Math.floor(Number(input?.initialCards));out[k]=Number.isFinite(n)?Math.max(MIN_CARDS,Math.min(MAX_CARDS,n)):v;}
    else out[k]=typeof input?.[k]==="boolean"?input[k]:v;
  }
  return out;
}
export const winnersFor=(value,count)=>Math.max(1,Math.min(Math.max(1,count-1),Number.isFinite(Number(value))?Math.floor(Number(value)):2));
// The Mirror copies the last real wild played in the match (a plain wild before that).
export const effective=(g,c)=>c==="Q"?(g.lastWild||"W"):c;
const ranked=g=>g.winners??[];
export const alive=(g,id)=>g.ids.includes(id)&&!ranked(g).includes(id)&&!(g.out??[]).includes(id);
export const active=g=>g.ids.filter(id=>alive(g,id));
const nameOf=(g,id)=>g.players.find(p=>p.id===id)?.name??"Jogador";
const isBot=(g,id)=>!!g.players.find(p=>p.id===id)?.bot;
export const tresActive=g=>!!g.tres;
export const dosTarget=g=>g.tres?3:2;
export const drawCount=g=>g.tres?3:2;
function others(g,id,dir=g.direction){
  const n=g.ids.length,out=[];let idx=g.ids.indexOf(id);
  for(let i=1;i<n;i++){const p=g.ids[((idx+dir*i)%n+n)%n];if(alive(g,p)&&p!==id)out.push(p);}
  return out;
}
export const nextPlayer=(g,id,dir=g.direction)=>others(g,id,dir)[0]??id;
export const pileById=(g,pid)=>g.piles.find(p=>p.id===pid);
export const topOf=p=>p.cards.at(-1);
export const pileOpen=(g,id,p)=>!!p&&p.trava!==id&&!(p.interdict??[]).includes(id);
export const lockFor=(g,id,p)=>p.lock&&p.lock.ids.includes(id)?p.lock.color:null;
const hasRestriction=(g,id)=>g.piles.some(p=>!pileOpen(g,id,p)||lockFor(g,id,p))||(g.par??[]).includes(id);
// ---------- visuals shared with the table ----------
function visual(g,type,by,extra={}){
  g.visualSeq=(g.visualSeq??0)+1;
  g.effects=[...(g.effects??[]),{id:g.visualSeq,type,by,name:nameOf(g,by),at:g.now,...extra}].slice(-40);
}
// ---------- deck handling ----------
function refill(g,rng){
  if(g.draw.length)return;
  const pool=[...(g.reserve??[])];g.reserve=[];
  for(const p of g.piles){pool.push(...p.cards.slice(0,-1));p.cards=p.cards.slice(-1);}
  g.draw=shuffle(pool,rng);
  if(!g.draw.length)g.draw=shuffle(deck(),rng);
}
function trackDos(g,id){
  const count=g.hands[id]?.length??0;
  g.dos??={};
  if(count===dosTarget(g)&&alive(g,id)){if(!g.dos[id]||g.dos[id].target!==count)g.dos[id]={since:g.now,called:false,target:count};}
  else delete g.dos[id];
}
function drawCards(g,id,count,rng){
  for(let i=0;i<count;i++){refill(g,rng);g.hands[id].push(g.draw.pop());}
  if(count>0&&g.dealt){g.moveId=(g.moveId||0)+1;g.drawMoves=[...(g.drawMoves??[]),{id:g.moveId,to:id,n:count,at:g.now}].slice(-40);}
  trackDos(g,id);
}
function takeNumber(g,rng){
  refill(g,rng);
  let i=g.draw.findIndex(isNumber);
  if(i<0){g.draw.push(...shuffle(deck().filter(isNumber),rng).slice(0,8));i=g.draw.findIndex(isNumber);}
  return g.draw.splice(i,1)[0];
}
function newPile(g,id,card,extra=false){
  return {id,cards:[card],color:colorOf(card),value:Number(symbol(card)),sym:symbol(card),idle:0,trava:null,lock:null,interdict:[],extra};
}
// ---------- start ----------
export function start(players,options={},now=Date.now(),rng=Math.random,winnersTarget=2){
  if(!Array.isArray(players)||players.length<2||players.length>MAX_PLAYERS||new Set(players.map(p=>p.id)).size!==players.length)fail("INVALID_PLAYERS");
  const rules=rulesFor(options),ids=players.map(p=>p.id);
  const g={ids,players:players.map(p=>({id:p.id,name:p.name,avatar_index:p.avatar_index,avatar_url:p.avatar_url??null,bot:!!p.bot,hard:p.hard!==false})),rules,
    hands:Object.fromEntries(ids.map(id=>[id,[]])),draw:shuffle(deck(),rng),reserve:[],piles:[],
    turn:ids[Math.floor(rng()*ids.length)],direction:1,phase:"turn",seq:0,now,deadline:now+TURN_MS,botAt:now+1500,
    turnLog:[],drawn:false,debt:0,debtFive:false,debtSource:null,debtDeadline:null,par:[],dos:{},tres:null,cooldown:null,lastWild:null,
    nine:null,reaction:null,accomplice:null,detective:null,queue:[],winners:[],winnersTarget:winnersFor(winnersTarget,ids.length),placement:[],winner:null,
    effects:[],cardMoves:[],drawMoves:[],timeouts:{},out:[],dealt:false};
  g.piles=[newPile(g,0,takeNumber(g,rng)),newPile(g,1,takeNumber(g,rng))];
  for(const id of ids)drawCards(g,id,rules.initialCards,rng);
  g.dealt=true;
  return g;
}
export function beginDeal(g,now=Date.now()){g.dealEndsAt=now+DEAL_MS;g.deadline=g.dealEndsAt+TURN_MS;g.botAt=g.dealEndsAt+1500;return g;}
// ---------- play validation ----------
const numVals=(c,even)=>{const s=symbol(c);const v=s==="#"?[1,2,3,4,5,6,7,8,9,10]:isNumber(c)?[Number(s)]:null;return v&&even?v.filter(n=>n%2===0):v;};
export const isCounter=(g,c)=>{const e=effective(g,c);return g.debtFive?e==="W5":(e==="WD"||drawValue(symbol(e))>0);};
function hasCards(hand,cards){const left=[...hand];for(const c of cards){const i=left.indexOf(c);if(i<0)return false;left.splice(i,1);}return true;}
function matchFirst(g,p,c,even){
  const e=effective(g,c);
  if(isNumeric(c)){
    const vals=numVals(c,even);if(!vals.length)return [];
    if(colorOf(c)===p.color||(symbol(c)==="#"&&p.sym==="#"))return p.value!=null&&vals.includes(p.value)?[p.value,...vals.filter(v=>v!==p.value)]:vals;
    return p.value!=null&&vals.includes(p.value)?[p.value]:[];
  }
  return isWild(e)||colorOf(c)===p.color||symbol(e)===p.sym?[null]:[];
}
// Returns {values,kind,counter} or throws an error code. `values` holds the
// number each numeric card stands for (so a Hashtag shows what it became).
export function evaluatePlay(g,id,pid,cards){
  if(!Array.isArray(cards)||!cards.length||cards.length>20||cards.some(c=>typeof c!=="string"))return "INVALID_PLAY";
  const p=pileById(g,pid);if(!p)return "INVALID_PILE";
  if(!hasCards(g.hands[id]??[],cards))return "CARD_NOT_IN_HAND";
  if((g.turnLog??[]).some(x=>x.pile===pid))return "PILE_ALREADY_USED";
  if(!pileOpen(g,id,p))return "PILE_BLOCKED";
  const lock=lockFor(g,id,p);
  if(lock&&cards.some(c=>colorOf(c)!==lock))return "LOCK_COLOR_ONLY";
  const even=(g.par??[]).includes(id),rules=g.rules,eff=cards.map(c=>effective(g,c));
  if(cards.length>1&&!rules.repeat&&!rules.sequence&&!(cards.length===2&&rules.sum))return "COMBOS_DISABLED";
  if(g.debt>0&&!(g.turnLog??[]).some(x=>x.counter)){
    if(!rules.stack||!isCounter(g,cards[0]))return "MUST_COUNTER_OR_DRAW";
    if(cards.length>1&&(!rules.repeat||eff.some(e=>symbol(e)!==symbol(eff[0]))))return "INVALID_COMBO";
    return {values:cards.map(()=>null),kind:cards.length>1?"repeat":"single",counter:true};
  }
  // Sum rule: two numeric cards of any colors whose sum is the pile's number.
  if(rules.sum&&cards.length===2&&p.value!=null&&cards.every(isNumeric)){
    for(const a of numVals(cards[0],even))for(const b of numVals(cards[1],even))if(a+b===p.value)return {values:[a,b],kind:"sum",counter:false};
  }
  const firsts=matchFirst(g,p,cards[0],even);
  if(!firsts.length)return even&&isNumeric(cards[0])?"EVEN_ONLY":"INVALID_CARD";
  if(cards.length===1)return {values:[firsts[0]],kind:"single",counter:false};
  if(isNumeric(cards[0])){
    for(const v0 of firsts){
      if(rules.repeat&&cards.every(c=>numVals(c,even)?.includes(v0)))return {values:cards.map(()=>v0),kind:"repeat",counter:false};
      if(rules.sequence)for(const step of [1,-1]){
        const values=cards.map((_,i)=>v0+i*step);
        if(cards.every((c,i)=>colorOf(c)===colorOf(cards[0])&&numVals(c,even)?.includes(values[i])))return {values,kind:"sequence",counter:false};
      }
    }
    return "INVALID_COMBO";
  }
  if(!rules.repeat||eff.some(e=>symbol(e)!==symbol(eff[0])||isWild(e)!==isWild(eff[0])))return "INVALID_COMBO";
  return {values:cards.map(()=>null),kind:"repeat",counter:false};
}
export function checkPlay(g,id,pid,cards){const r=evaluatePlay(g,id,pid,cards);if(typeof r==="string")fail(r);return r;}
export function canPlay(g,id,pid,cards){const r=evaluatePlay(g,id,pid,cards);return typeof r==="string"?null:r;}
const canAnswerDebt=(g,id)=>g.hands[id].some(c=>c==="N")||(g.rules.stack&&g.piles.some(p=>pileOpen(g,id,p)&&g.hands[id].some(c=>canPlay(g,id,p.id,[c]))));
// ---------- turn flow ----------
function botDelay(g,id,rng){return 1200+Math.round(rng()*900);}
function beginTurn(g,id,now,rng){
  g.turn=id;g.phase="turn";g.turnLog=[];g.drawn=false;g.deadline=now+(g.tres?TRES_TURN_MS:TURN_MS);g.botAt=now+botDelay(g,id,rng);g.debtDeadline=null;g.turnStartedAt=now;
  if(g.debt>0&&!canAnswerDebt(g,id))g.debtDeadline=now+4000+Math.round(rng()*3000);
  // Both piles closed for this player: they lose the turn (Negação can still answer).
  if(!g.debt&&g.piles.every(p=>!pileOpen(g,id,p))&&!g.hands[id].includes("N")){
    visual(g,"blocked",id,{target:id,target_name:nameOf(g,id)});
    completeTurn(g,id,[]);
    g.queue.push({t:"turn",id:nextPlayer(g,id)});
  }
}
function consumeRestrictions(g,id){
  for(const p of g.piles){if(p.trava===id)p.trava=null;p.interdict=(p.interdict??[]).filter(x=>x!==id);if(p.lock){p.lock.ids=p.lock.ids.filter(x=>x!==id);if(!p.lock.ids.length)p.lock=null;}}
  g.par=(g.par??[]).filter(x=>x!==id);
}
// Bookkeeping common to every finished turn: restrictions, isolation counters and the TRES clock.
function completeTurn(g,id,usedPiles){
  consumeRestrictions(g,id);
  if(g.tres){g.tres.turns[id]=(g.tres.turns[id]||0)+1;}
  else if(g.cooldown){g.cooldown.turns[id]=(g.cooldown.turns[id]||0)+1;if(active(g).every(p=>(g.cooldown.turns[p]||0)>=TRES_ROUNDS))g.cooldown=null;}
  else if(g.rules.isolation){
    for(const p of g.piles)p.idle=usedPiles.includes(p.id)?0:p.idle+1;
    const burning=g.piles.find(p=>p.idle>=ISOLATION_LIMIT);
    if(burning)g.queue.push({t:"tres",source:"isolation",pile:burning.id});
  }
  if(g.tres&&active(g).every(p=>(g.tres.turns[p]||0)>=TRES_ROUNDS))g.tres.ending=true;
  maybeCloseTres(g);
}
function activateTres(g,rng,source,pile){
  if(g.tres){g.tres.turns={};g.tres.ending=false;visual(g,"tres",g.turn,{source,renewed:true});return;}
  const card=takeNumber(g,rng),id=Math.max(...g.piles.map(p=>p.id))+1;
  g.piles.push(newPile(g,id,card,true));
  for(const p of g.piles)p.idle=0;
  g.tres={pile:id,turns:{},ending:false,source,burned:pile??null};
  for(const p of g.ids)trackDos(g,p);
  visual(g,"tres",g.turn,{source,pile:id,burned:pile??null});
}
function maybeCloseTres(g){
  if(!g.tres?.ending||g.debt>0)return;
  const pile=pileById(g,g.tres.pile);
  if(pile){g.reserve.push(...pile.cards);g.piles=g.piles.filter(p=>p!==pile);}
  g.tres=null;g.cooldown={turns:{}};
  for(const p of g.piles)p.idle=0;
  for(const p of g.ids)trackDos(g,p);
  visual(g,"tres_end",g.turn);
}
function award(g,id){if(!g.winners.includes(id))g.winners.push(id);g.winner=g.winners[0];delete g.dos[id];}
function finish(g){
  g.phase="finished";g.finishedAt=g.now??Date.now();g.debt=0;g.queue=[];g.nine=null;g.reaction=null;g.accomplice=null;g.turnLog=[];
  const rest=active(g).sort((a,b)=>g.hands[a].length-g.hands[b].length);
  g.placement=[...g.winners,...rest,...(g.out??[]).slice().reverse().filter(x=>!g.winners.includes(x))];
  g.winner=g.winners[0]??g.placement[0]??null;
}
function checkFinished(g){
  if(g.phase==="finished")return true;
  const left=active(g);
  if(g.winners.length>=g.winnersTarget||left.length<=1){
    if(left.length===1&&g.winners.length<g.winnersTarget)award(g,left[0]);
    finish(g);return true;
  }
  // Only bots remain: rank them by hand size, like UNO Pro.
  if(g.winners.length&&left.every(id=>isBot(g,id))&&g.players.some(p=>!p.bot)){finish(g);return true;}
  return false;
}
// Eat a draw penalty. 40+ cards with more than two players opens the Cumplicidade choice.
function eat(g,id,n,source,rng,now){
  if(n<=0)return true;
  const rivals=others(g,id);
  if(n>=ACCOMPLICE_LIMIT&&active(g).length>2&&rivals.length){
    if(isBot(g,id)){splitDebt(g,id,rivals.sort((a,b)=>g.hands[a].length-g.hands[b].length)[0],n,source,rng);return true;}
    g.phase="accomplice";g.accomplice={id,n,source,deadline:now+ACCOMPLICE_MS};return false;
  }
  drawCards(g,id,n,rng);
  visual(g,"penalty",source??id,{target:id,target_name:nameOf(g,id),n});
  maybeCloseTres(g);
  return true;
}
function splitDebt(g,id,target,n,source,rng){
  const mine=Math.ceil(n/2),theirs=n-mine;
  drawCards(g,id,mine,rng);drawCards(g,target,theirs,rng);
  visual(g,"accomplice",id,{target,target_name:nameOf(g,target),n,mine,theirs});
  visual(g,"penalty",source??id,{target:id,target_name:nameOf(g,id),n:mine});
  maybeCloseTres(g);
}
// Processes queued consequences until one needs a player (reaction, race or choice).
function run(g,now,rng){
  let guard=0;
  while(g.phase!=="finished"&&g.queue.length&&guard++<200){
    if(["nine","reaction","accomplice"].includes(g.phase))return;
    const step=g.queue.shift();
    if(step.t==="turn"){
      const id=alive(g,step.id)?step.id:nextPlayer(g,step.id);
      if(checkFinished(g))return;
      beginTurn(g,id,now,rng);
      if(g.phase==="turn"&&!g.queue.length)return;
    }else if(step.t==="eat"){
      if(!alive(g,step.id))continue;
      if(!eat(g,step.id,step.n,step.source,rng,now))return;
    }else if(step.t==="skip"){
      if(!alive(g,step.id))continue;
      if(g.hands[step.id].includes("N")&&!step.declined){
        g.phase="reaction";g.reaction={target:step.id,source:step.source,eat:step.eat??0,deadline:now+REACTION_MS,botAt:now+1500+Math.round(rng()*1500)};return;
      }
      visual(g,"skip",step.source,{target:step.id,target_name:nameOf(g,step.id),n:step.eat||0});
      if(step.eat)g.queue.unshift({t:"eat",id:step.id,n:step.eat,source:step.source});
    }else if(step.t==="nine"){
      const eligible=active(g).filter(x=>x!==step.source);
      if(eligible.length<2)continue;
      g.phase="nine";g.nine={source:step.source,count:step.count,eligible,pressed:[],deadline:now+NINE_MS,botTimes:Object.fromEntries(eligible.filter(x=>isBot(g,x)).map(x=>[x,now+(g.players.find(p=>p.id===x)?.hard?900+rng()*1600:1800+rng()*3500)]))};return;
    }else if(step.t==="tres")activateTres(g,rng,step.source,step.pile);
  }
}
// The combined effect of every play of the turn ("Ataque Duplo").
function endTurn(g,now,rng){
  const id=g.turn,log=g.turnLog,cards=log.flatMap(x=>x.eff),n=active(g).length+(alive(g,id)?0:1),before=g.direction;
  g.turnLog=[];
  let dir=g.direction,skips=0,added=0,doubles=0,five=false;
  for(const c of cards){
    const s=symbol(c);
    if(s==="R"){if(n<=2)skips++;else dir*=-1;}
    else if(s==="S")skips++;
    else if(s==="T"){if(n>2)dir*=-1;added+=2;}
    else if(c==="WD")doubles++;
    else if(drawValue(s)){added+=drawValue(s);if(c==="W5")five=true;}
  }
  const countered=log.some(x=>x.counter);
  if(added||doubles){
    let base=g.debt+added,d=doubles;
    if(base===0&&d>0){base=1;d--;}
    g.debt=Math.min(MAX_DEBT,base*2**d);g.debtFive=g.debtFive||five;g.debtSource=id;
    if(doubles&&g.debt>1)visual(g,"double",id,{n:g.debt});
  }else if(g.debt&&!countered){/* defensive Negação already cleared the debt */}
  g.direction=dir;
  if(dir!==before&&cards.some(c=>["R","T"].includes(symbol(c)))&&n>2)visual(g,"reverse",id,{direction:dir});
  const rivals=others(g,id,dir);
  // Bloqueio targets: consecutive opponents, never the caster.
  const targets=rivals.length?Array.from({length:skips},(_,i)=>rivals[i%rivals.length]):[];
  const next=!rivals.length?id:skips?(skips%rivals.length===0&&alive(g,id)?id:rivals[skips%rivals.length]):rivals[0];
  const opponents=active(g).filter(x=>x!==id);
  for(const play of log){
    const p=pileById(g,play.pile);if(!p)continue;
    const lock=play.eff.filter(c=>symbol(c)==="L").at(-1);
    if(lock)p.lock={color:colorOf(lock),ids:[...opponents]};
    if(play.eff.some(c=>symbol(c)==="K"))p.trava=next===id?rivals[0]??null:next;
    if(play.eff.includes("WI")){const t=pileById(g,play.interdict);if(t)t.interdict=[...opponents];}
  }
  if(cards.includes("WP"))g.par=[...opponents];
  if(cards.some(c=>symbol(c)==="L"))visual(g,"lock",id,{targets:opponents});
  if(cards.some(c=>symbol(c)==="K"))visual(g,"trava",id,{target:next,target_name:nameOf(g,next)});
  if(cards.includes("WI"))visual(g,"interdict",id,{targets:opponents,piles:log.filter(x=>x.eff.includes("WI")).map(x=>x.interdict)});
  if(cards.includes("WP"))visual(g,"par",id,{targets:opponents});
  if(added&&!doubles)visual(g,"attack",id,{n:g.debt,piles:log.filter(x=>x.eff.some(c=>drawValue(symbol(c)))).length});
  const nines=log.reduce((sum,play)=>{let k=0;for(let i=play.cards.length-1;i>=0&&play.values[i]===9;i--)k++;return sum+k;},0);
  completeTurn(g,id,log.map(x=>x.pile));
  if(cards.includes("W3"))g.queue.push({t:"tres",source:"wild"});
  // Bloqueio + compra: the first blocked opponent eats without answering.
  targets.forEach((t,i)=>g.queue.push({t:"skip",id:t,source:id,eat:i===0&&g.debt>0?g.debt:0}));
  if(targets.length&&g.debt>0){g.debt=0;g.debtFive=false;}
  if(g.rules.nine&&nines&&active(g).length>=3)g.queue.push({t:"nine",source:id,count:nines});
  g.queue.push({t:"turn",id:next});
  g.lastTurn={by:id,cards:log.map(x=>({pile:x.pile,cards:x.cards})),at:now};
  run(g,now,rng);
}
function playCards(g,id,a,now,rng){
  if(g.turn!==id)fail("NOT_YOUR_TURN");
  const pid=Number(a.pile),cards=a.cards;
  const res=checkPlay(g,id,pid,cards),p=pileById(g,pid),eff=cards.map(c=>effective(g,c)),last=eff.at(-1);
  if(isWild(last)&&!COLORS.includes(a.color))fail("COLOR_REQUIRED");
  if(eff.includes("WI")&&!pileById(g,Number(a.interdict)))fail("PILE_REQUIRED");
  if(eff.includes("X")&&(!alive(g,a.target)||a.target===id))fail("TARGET_REQUIRED");
  const debtBefore=g.debt;
  for(const c of cards)g.hands[id].splice(g.hands[id].indexOf(c),1);
  const previous=topOf(p);
  p.cards.push(...cards);
  p.color=isWild(last)?a.color:colorOf(last);
  p.value=res.values.at(-1)??null;
  p.sym=symbol(last)==="#"?"#":p.value!=null?String(p.value):symbol(last);
  for(const c of cards){if(isWild(c)&&c!=="Q")g.lastWild=c;}
  g.turnLog.push({pile:pid,cards:[...cards],eff,values:res.values,counter:res.counter,interdict:eff.includes("WI")?Number(a.interdict):null});
  g.moveId=(g.moveId||0)+1;
  g.cardMoves=[...(g.cardMoves??[]),{id:g.moveId,by:id,name:nameOf(g,id),pile:pid,cards:[...cards],values:res.values,kind:res.kind,previous,color:p.color,at:now}].slice(-40);
  if(res.kind==="sum")visual(g,"sum",id,{pile:pid,values:res.values,n:p.value});
  if(eff.includes("B"))for(const t of active(g).filter(x=>x!==id)){drawCards(g,t,2,rng);visual(g,"penalty",id,{target:t,target_name:nameOf(g,t),n:2,reason:"bomb"});}
  if(eff.includes("X")){g.detective={viewer:id,target:a.target,until:now+DETECTIVE_MS};visual(g,"detective",id,{target:a.target,target_name:nameOf(g,a.target)});}
  trackDos(g,id);
  g.timeouts[id]=0;
  if(!g.hands[id].length){
    award(g,id);visual(g,"place",id,{rank:g.winners.length});
    if(g.winners.length>=g.winnersTarget||active(g).length<=1){checkFinished(g);return;}
    endTurn(g,now,rng);return;
  }
  // Dobro answering a draw battle passes the turn at once, as in UNO Pro.
  const doubled=debtBefore>0&&eff.includes("WD");
  const remaining=g.piles.filter(q=>pileOpen(g,id,q)&&!g.turnLog.some(x=>x.pile===q.id));
  if(doubled||!remaining.length){endTurn(g,now,rng);return;}
  g.deadline=Math.max(g.deadline,now+8000);g.botAt=now+botDelay(g,id,rng);
}
function negate(g,id,a,now,rng){
  if(!g.hands[id].includes("N"))fail("NEGATION_NOT_IN_HAND");
  if(!COLORS.includes(a.color))fail("COLOR_REQUIRED");
  const p=pileById(g,Number(a.pile));if(!p)fail("INVALID_PILE");
  const reaction=g.phase==="reaction"&&g.reaction?.target===id;
  if(!reaction){
    if(g.phase!=="turn"||g.turn!==id||g.turnLog.length)fail("NEGATION_NOT_ALLOWED");
    if(!g.debt&&!hasRestriction(g,id))fail("NEGATION_NOT_ALLOWED");
  }
  g.hands[id].splice(g.hands[id].indexOf("N"),1);
  p.cards.push("N");p.color=a.color;p.value=null;p.sym="N";g.lastWild="N";
  g.moveId=(g.moveId||0)+1;
  g.cardMoves=[...(g.cardMoves??[]),{id:g.moveId,by:id,name:nameOf(g,id),pile:p.id,cards:["N"],values:[null],kind:"single",color:a.color,at:now}].slice(-40);
  visual(g,"negation",id,{reason:reaction?"skip":g.debt?"draw":"restriction"});
  trackDos(g,id);
  if(reaction){
    g.reaction=null;g.phase="turn";
    completeTurn(g,id,[p.id]);
  }else{
    g.debt=0;g.debtFive=false;g.debtDeadline=null;
    consumeRestrictions(g,id);
    completeTurn(g,id,[p.id]);
    g.queue.push({t:"turn",id:nextPlayer(g,id)});
  }
  if(!g.hands[id].length){award(g,id);visual(g,"place",id,{rank:g.winners.length});if(checkFinished(g))return;}
  run(g,now,rng);
}
function accept(g,id,now,rng){
  if(g.turn!==id||g.phase!=="turn")fail("NOT_YOUR_TURN");
  if(!g.debt||g.turnLog.some(x=>x.counter))fail("NO_DEBT");
  const n=g.debt,source=g.debtSource;g.debt=0;g.debtFive=false;g.debtDeadline=null;g.turnLog=[];
  completeTurn(g,id,[]);
  g.queue.push({t:"eat",id,n,source},{t:"turn",id:nextPlayer(g,id)});
  run(g,now,rng);
}
function closeNine(g,now,rng){
  const n=g.nine;if(!n)return;
  const missing=n.eligible.filter(x=>!n.pressed.includes(x)&&alive(g,x));
  const losers=missing.length?(now>=n.deadline?missing:[missing[0]]):[n.pressed.at(-1)].filter(Boolean);
  for(const id of losers){drawCards(g,id,n.count,rng);visual(g,"penalty",n.source,{target:id,target_name:nameOf(g,id),n:n.count,reason:"nine"});}
  g.nine=null;g.phase="turn";run(g,now,rng);
}
export function act(state,id,a,now=Date.now(),rng=Math.random){
  if(now<(state.dealEndsAt??0))fail("DEALING");
  if(!a||typeof a.type!=="string"||state.phase==="finished")fail("INVALID_ACTION");
  if(!state.ids.includes(id))fail("NOT_MEMBER");
  const g=clone(state);g.now=now;
  if(a.type==="dos"){
    const d=g.dos[id];if(!d||d.called)fail("DOS_NOT_AVAILABLE");
    d.called=true;visual(g,"dos",id,{n:d.target});
  }else if(a.type==="catch"){
    const d=g.dos[a.target];
    if(a.target===id||!alive(g,a.target)||!alive(g,id)||!d||d.called||now-d.since<DOS_GRACE_MS)fail("NO_DOS_VIOLATION");
    drawCards(g,a.target,2,rng);visual(g,"catch",id,{target:a.target,target_name:nameOf(g,a.target),n:2});
  }else if(a.type==="nine"){
    const n=g.nine;
    if(g.phase!=="nine"||!n.eligible.includes(id)||n.pressed.includes(id))fail("NINE_NOT_ACTIVE");
    n.pressed.push(id);
    if(n.eligible.filter(x=>!n.pressed.includes(x)).length<=1)closeNine(g,now,rng);
  }else if(a.type==="negate"){
    negate(g,id,a,now,rng);
  }else if(a.type==="decline"){
    if(g.phase!=="reaction"||g.reaction?.target!==id)fail("NO_REACTION");
    const r=g.reaction;g.reaction=null;g.phase="turn";
    g.queue.unshift({t:"skip",id,source:r.source,eat:r.eat,declined:true});
    run(g,now,rng);
  }else if(a.type==="accomplice"){
    const c=g.accomplice;
    if(g.phase!=="accomplice"||c?.id!==id)fail("NO_ACCOMPLICE");
    if(a.target===id||!alive(g,a.target))fail("TARGET_REQUIRED");
    splitDebt(g,id,a.target,c.n,c.source,rng);g.accomplice=null;g.phase="turn";run(g,now,rng);
  }else{
    if(g.phase!=="turn"||!alive(g,id))fail("NOT_ACTIVE");
    if(g.turn!==id)fail("NOT_YOUR_TURN");
    g.timeouts[id]=0;
    if(a.type==="play")playCards(g,id,a,now,rng);
    else if(a.type==="accept")accept(g,id,now,rng);
    else if(a.type==="draw"){
      if(g.debt&&!g.turnLog.some(x=>x.counter)){accept(g,id,now,rng);}
      else{
        if(g.turnLog.length||g.drawn)fail("CANNOT_DRAW");
        drawCards(g,id,drawCount(g),rng);g.drawn=true;
        visual(g,"draw",id,{n:drawCount(g)});
        g.deadline=Math.max(g.deadline,now+10000);g.botAt=now+botDelay(g,id,rng);
      }
    }else if(a.type==="end"){
      if(g.debt&&!g.turnLog.some(x=>x.counter))fail("MUST_COUNTER_OR_DRAW");
      const blocked=g.piles.every(p=>!pileOpen(g,id,p));
      if(!g.turnLog.length&&!g.drawn&&!blocked)fail("MUST_PLAY_OR_DRAW");
      endTurn(g,now,rng);
    }else fail("INVALID_ACTION");
  }
  g.seq++;return g;
}
// ---------- timers ----------
function timeoutAction(g,id){
  if(g.debt&&!g.turnLog.some(x=>x.counter))return {type:"accept"};
  if(g.turnLog.length||g.drawn||g.piles.every(p=>!pileOpen(g,id,p)))return {type:"end"};
  return {type:"draw"};
}
export function tick(state,now=Date.now(),rng=Math.random,policy){
  if(state.phase==="finished"||now<(state.dealEndsAt??0))return state;
  const g=state;
  // Bots call DOS and report forgotten calls.
  for(const p of g.players){
    if(!p.bot||!alive(g,p.id))continue;
    const d=g.dos?.[p.id];
    if(d&&!d.called&&now-d.since>=(p.hard?900:2200))return act(state,p.id,{type:"dos"},now,rng);
  }
  const catcher=g.players.find(p=>p.bot&&alive(g,p.id)&&Object.entries(g.dos??{}).some(([t,d])=>t!==p.id&&alive(g,t)&&!d.called&&now-d.since>=DOS_GRACE_MS+(p.hard?600:2500)));
  if(catcher){const t=Object.entries(g.dos).find(([t,d])=>t!==catcher.id&&alive(g,t)&&!d.called&&now-d.since>=DOS_GRACE_MS)?.[0];if(t)return act(state,catcher.id,{type:"catch",target:t},now,rng);}
  if(g.phase==="nine"){
    const n=g.nine;
    if(now>=n.deadline){const s=clone(state);s.now=now;closeNine(s,now,rng);s.seq++;return s;}
    const bot=Object.entries(n.botTimes??{}).find(([id,at])=>now>=at&&!n.pressed.includes(id));
    return bot?act(state,bot[0],{type:"nine"},now,rng):state;
  }
  if(g.phase==="reaction"){
    const r=g.reaction,bot=g.players.find(p=>p.id===r.target)?.bot;
    if(now>=r.deadline||(bot&&now>=r.botAt)){
      const choice=bot?botReaction(g,r.target,rng):{type:"decline"};
      return act(state,r.target,choice,now,rng);
    }
    return state;
  }
  if(g.phase==="accomplice"){
    const c=g.accomplice;
    if(now>=c.deadline){const t=others(g,c.id).sort((a,b)=>g.hands[a].length-g.hands[b].length)[0];return act(state,c.id,{type:"accomplice",target:t},now,rng);}
    return state;
  }
  if(g.phase!=="turn")return state;
  const id=g.turn,p=g.players.find(x=>x.id===id);
  if(g.debtDeadline&&now>=g.debtDeadline&&!g.turnLog.some(x=>x.counter)&&!(p?.bot&&g.hands[id].includes("N")))return act(state,id,{type:"accept"},now,rng);
  if(p?.bot&&now>=g.botAt){
    const a=(policy??botAction)(g,id,rng,p.hard);
    if(a)return act(state,id,a,now,rng);
  }
  if(now>=g.deadline){
    // Time is up: take the debt, or draw and pass, in a single step.
    let s=act(state,id,timeoutAction(g,id),now,rng);
    if(s.phase==="turn"&&s.turn===id&&!s.debt)s=act(s,id,{type:"end"},now,rng);
    if(!p?.bot){s.timeouts[id]=(state.timeouts?.[id]||0)+1;}
    return s;
  }
  return state;
}
export function forfeit(state,id,now=Date.now(),rng=Math.random){
  if(state.phase==="finished"||!alive(state,id))return state;
  const g=clone(state);g.now=now;
  g.out.push(id);g.reserve.push(...g.hands[id]);g.hands[id]=[];delete g.dos[id];
  for(const p of g.piles){if(p.trava===id)p.trava=null;}
  if(g.nine){g.nine.eligible=g.nine.eligible.filter(x=>x!==id);if(g.nine.eligible.length<2){g.nine=null;g.phase="turn";}}
  if(g.reaction?.target===id){g.reaction=null;g.phase="turn";}
  if(g.accomplice?.id===id){g.accomplice=null;g.phase="turn";}
  if(!checkFinished(g)){
    if(g.turn===id){g.turnLog=[];g.debt=0;g.debtFive=false;g.queue=[{t:"turn",id:nextPlayer(g,id)}];}
    if(g.phase==="turn")run(g,now,rng);
  }
  g.seq++;return g;
}
// ---------- views ----------
export function publicView(g,id){
  const det=g.detective&&g.detective.viewer===id&&g.now<g.detective.until?{target:g.detective.target,until:g.detective.until,cards:[...(g.hands[g.detective.target]??[])]}:null;
  return {ids:g.ids,players:g.players,rules:g.rules,phase:g.phase,turn:g.turn,direction:g.direction,seq:g.seq,deadline:g.deadline,dealEndsAt:g.dealEndsAt,turnStartedAt:g.turnStartedAt??null,
    piles:g.piles.map(p=>({id:p.id,top:topOf(p),count:p.cards.length,recent:p.cards.slice(-4),color:p.color,value:p.value,sym:p.sym,idle:p.idle,trava:p.trava,lock:p.lock,interdict:p.interdict??[],extra:!!p.extra})),
    deckCount:g.draw.length,hand:[...(g.hands[id]??[])],counts:Object.fromEntries(g.ids.map(p=>[p,g.hands[p].length])),
    dos:g.dos??{},debt:g.debt,debtFive:g.debtFive,debtSource:g.debtSource,debtDeadline:g.debtDeadline,turnLog:g.turnLog.map(x=>({pile:x.pile,cards:x.cards,values:x.values,counter:x.counter})),drawn:g.drawn,
    par:g.par??[],tres:g.tres?{pile:g.tres.pile,turns:g.tres.turns,ending:g.tres.ending,source:g.tres.source}:null,cooldown:g.cooldown?{turns:g.cooldown.turns}:null,lastWild:g.lastWild,
    nine:g.nine?{source:g.nine.source,count:g.nine.count,eligible:g.nine.eligible,pressed:g.nine.pressed,deadline:g.nine.deadline}:null,
    reaction:g.reaction?{target:g.reaction.target,source:g.reaction.source,eat:g.reaction.eat,deadline:g.reaction.deadline}:null,
    accomplice:g.accomplice?{id:g.accomplice.id,n:g.accomplice.n,deadline:g.accomplice.deadline}:null,
    detective:det,winners:g.winners,winnersTarget:g.winnersTarget,placement:g.placement,winner:g.winner,finishedAt:g.finishedAt??null,out:g.out??[],
    effects:g.effects??[],cardMoves:g.cardMoves??[],drawMoves:g.drawMoves??[],lastTurn:g.lastTurn??null,timeouts:g.timeouts??{}};
}
// A minimal state for client-side hints, built from a public view.
export function viewState(v,id){return {...v,hands:{[id]:v.hand},turnLog:v.turnLog,piles:v.piles.map(p=>({...p,cards:[p.top]}))};}
// ---------- bots ----------
import {botAction,botReaction,legalPlays} from "./dosBot.js";
export {botAction,botReaction,legalPlays};
