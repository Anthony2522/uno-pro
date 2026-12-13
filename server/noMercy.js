// UNO No Mercy — independent, serializable rules engine, usable on the server and offline.
export const COLORS=["r","y","g","b"];
export const DEFAULT_RULES=Object.freeze({repeat:true,sequence:true,nine:false,cut:false,coins:true,swapHands:false});
export const MAX_PLAYERS=20, INITIAL_CARDS=7, MERCY_LIMIT=25;
export const CARD_COUNTS=Object.freeze({"0":3,"1":3,"2":3,"3":3,"4":3,"5":3,"6":3,"7":3,"8":3,"9":3,S:3,R:3,D2:3,R2:3,D4:2,A:3,X:2});
export const WILD_COUNTS=Object.freeze({W:8,WR4:4,W6:4,W8:4,W10:4,WA:2,WS:1});
const fail=code=>{throw Error(code);};
export const face=c=>typeof c==="string"?c.split("~")[0]:c.face;
export const colorOf=c=>COLORS.includes(face(c)[0])?face(c)[0]:null;
export const symbol=c=>colorOf(c)?face(c).slice(1):face(c);
export const attack=c=>({D2:2,R2:2,D4:4,WR4:4,W6:6,W8:8,W10:10})[symbol(c)]||0;
export const effectiveAttack=c=>attack(c)*(typeof c==="string"&&c===face(c)+"~"+attack(c)*2?2:1);
const numeric=c=>/^[0-9]$/.test(symbol(c));
const shuffle=(a,rng=Math.random)=>{for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
export function deck(){return [...COLORS.flatMap(c=>Object.entries(CARD_COUNTS).flatMap(([s,n])=>Array(n).fill(c+s))),...Object.entries(WILD_COUNTS).flatMap(([s,n])=>Array(n).fill(s))];}
export function rulesFor(input={}){return Object.fromEntries(Object.entries(DEFAULT_RULES).map(([k,v])=>[k,typeof input?.[k]==="boolean"?input[k]:v]));}
const clone=g=>JSON.parse(JSON.stringify(g));
const ranked=g=>g.winners??[];
const active=g=>g.ids.filter(id=>!g.out.includes(id)&&!ranked(g).includes(id));
export const winnersFor=(value,count)=>Math.max(1,Math.min(Math.max(1,count-1),Number.isFinite(Number(value))?Math.floor(Number(value)):1));
const next=(g,id,steps=1)=>{const n=g.ids.length;let idx=g.ids.indexOf(id);if(idx<0)idx=0;let found=id;for(let i=0;i<steps;i++){let count=0;do{idx=(idx+g.direction+n)%n;found=g.ids[idx];}while(!alive(g,found)&&++count<n);}return found;};
const alive=(g,id)=>g.ids.includes(id)&&!g.out.includes(id)&&!ranked(g).includes(id);
const top=g=>g.discard.at(-1);
const event=(g,type,id,now,duration,extra={})=>{g.event={type,id,at:now,until:now+duration,...extra};};
// Feed the shared UNO Pro visual effects without changing No Mercy rules.
function visual(g,type,by,extra={}){
  const id=(g.visualSeq??0)+1;g.visualSeq=id;
  const name=g.players.find(p=>p.id===by)?.name??"Jogador";
  g.effects=[...(g.effects??[]),{id,type,by,name,card:null,color:g.color,at:g.now,show_at:g.now,...extra}].slice(-40);
}
const resetUno=(g,id)=>{g.uno[id]=false;g.unoSince[id]=g.hands[id].length===1?g.now:null;};
function fill(g,rng){if(g.draw.length)return;if(g.discard.length>1){const last=g.discard.pop();g.draw=shuffle(g.discard.map(c=>face(c)),rng);g.discard=[last];}else g.draw=shuffle(deck(),rng);}
function draw(g,id,count,rng){for(let i=0;i<count;i++){fill(g,rng);g.hands[id].push(g.draw.pop());}resetUno(g,id);if(g.discard.length&&g.players&&g.initialDealDone&&count>0){g.drawMoves??=[];g.moveId=(g.moveId||0)+1;g.drawMoves.push({id:g.moveId,to:id,at:g.now});g.drawMoves=g.drawMoves.slice(-50);}}
function discardHand(g,id){const t=g.discard.pop();g.discard.push(...g.hands[id],t);g.hands[id]=[];resetUno(g,id);}
function discardColor(g,id,c){const t=g.discard.pop();const hand=g.hands[id];g.discard.push(...hand.filter(x=>colorOf(x)===c),t);g.hands[id]=hand.filter(x=>colorOf(x)!==c);resetUno(g,id);}
function resetTurn(g,id,now){g.turn=id;g.combo=null;g.deadline=now+20000;g.botAt=now+1000;}
function finish(g){
  g.winner=ranked(g)[0]??null;g.phase="finished";g.debt=0;g.minimum=0;g.combo=null;g.event=null;g.nine=null;
  g.placement=[...ranked(g),...active(g).sort((a,b)=>g.hands[a].length-g.hands[b].length),...g.eliminatedOrder.slice().reverse().filter(x=>!ranked(g).includes(x))];
}
function award(g,id){g.winners??=[];if(!g.winners.includes(id))g.winners.push(id);g.winner=g.winners[0];}
function settle(g,now){
  if(g.phase!=="turn")return;
  for(const id of active(g).filter(id=>g.hands[id].length===0)){
    award(g,id);
    if(ranked(g).length>=winnersFor(g.winnersTarget,g.ids.length)){finish(g);return;}
  }
  const ids=active(g);
  if(ids.length<=1){if(ids[0]&&ranked(g).length<winnersFor(g.winnersTarget,g.ids.length))award(g,ids[0]);finish(g);return;}
  if(!alive(g,g.turn))resetTurn(g,next(g,g.turn),now);
}
function scheduleElimination(g,now){const id=active(g).find(id=>g.hands[id].length>=MERCY_LIMIT);if(!id){settle(g,now);return;}g.out.push(id);g.eliminatedOrder.push(id);g.phase="animation";g.combo=null;event(g,"eliminated",id,now,8000,{count:g.hands[id].length});}
function resume(g,now){g.event=null;g.phase="turn";g.deadline=now+20000;g.botAt=now+1000;scheduleElimination(g,now);}
function revive(g,id,now,rng,wasOut){if(!g.rules.coins||!g.coins[id]?.mercy)fail("MERCY_USED");g.coins[id].mercy=false;discardHand(g,id);draw(g,id,INITIAL_CARDS,rng);if(wasOut){g.out=g.out.filter(x=>x!==id);g.eliminatedOrder=g.eliminatedOrder.filter(x=>x!==id);g.revived.push(id);}g.phase="animation";event(g,wasOut?"revived":"mercy",id,now,5000);}
function closeNine(g,now,rng){const n=g.nine;if(!n)return;for(const id of n.eligible.filter(x=>!n.pressed.includes(x)&&alive(g,x)))draw(g,id,n.count,rng);g.nine=null;g.phase="turn";g.deadline=now+20000;g.botAt=now+1000;scheduleElimination(g,now);}
function end(g,now,rng,sevenTargets){
  const combo=g.combo,id=g.turn;if(!combo)fail("PLAY_REQUIRED");
  const final=symbol(combo.last);
  const sevenCount=g.rules.swapHands&&final==="7"?(combo.sevenCount??combo.sevenTargets?.length??1):0;
  if(sevenCount&&sevenTargets===undefined){
    g.phase="seven-choice";g.deadline=now+20000;g.botAt=now+850;return;
  }
  if(sevenCount&&(!Array.isArray(sevenTargets)||sevenTargets.length!==sevenCount||sevenTargets.some(p=>p===id||!alive(g,p))))fail("TARGET_REQUIRED");
  g.phase="turn";
  const nines=combo.nines||0,others=Array.from({length:active(g).length-1},(_,i)=>next(g,id,i+1));
  const skips=combo.skips||0,targets=combo.replay?others:skips&&others.length?Array.from({length:skips},(_,i)=>others[i%others.length]):[];
  if(targets.length)visual(g,"skip",id,{targets,target:targets[0],target_names:targets.map(p=>g.players.find(x=>x.id===p)?.name??"Jogador"),n:targets.length});
  // Exactly the Pro behavior: a skip never skips its own caster.
  const remainder=others.length?skips%others.length:0;
  const target=combo.replay||(skips&&remainder===0)?id:skips?others[remainder]:next(g,id);
  // Resolve only the exposed final 0/7 effect, composing repeated cards
  // as a permutation of the hands rather than swapping mid-combo.
  const ids=active(g),dest=Object.fromEntries(ids.map(p=>[p,p]));
  if(g.rules.swapHands&&final==="0"){
    for(let i=0;i<(combo.zeroCount??1);i++)for(const p of ids)dest[p]=next(g,dest[p]);
  }else if(g.rules.swapHands&&final==="7"){
    for(const other of sevenTargets??[]){
      if(!alive(g,other)||other===id)continue;
      for(const p of ids){if(dest[p]===id)dest[p]=other;else if(dest[p]===other)dest[p]=id;}
    }
  }
  const transfers=ids.filter(p=>dest[p]!==p).map(p=>({from:p,to:dest[p]}));
  if(transfers.length){
    const hands=Object.fromEntries(transfers.map(p=>[p.to,g.hands[p.from]]));
    for(const p of transfers){g.hands[p.to]=hands[p.to];resetUno(g,p.to);}
  }
  resetTurn(g,target,now);
  if(final==="WS"){
    for(const pid of active(g))if(g.hands[pid].length<24)draw(g,pid,24-g.hands[pid].length,rng);
    g.phase="animation";event(g,"sudden",id,now,5000);return;
  }
  if(transfers.length){g.phase="animation";event(g,"swap",id,now,2000,{transfers});return;}
  if(g.rules.nine&&nines&&active(g).length>=3&&!g.debt){g.phase="nine";g.nine={source:id,count:nines,eligible:active(g).filter(x=>x!==id),pressed:[],deadline:now+9200,botAt:now+1500};}else scheduleElimination(g,now);
}
export function start(players,options={},now=Date.now(),rng=Math.random,winnersTarget=1){
  if(!Array.isArray(players)||players.length<2||players.length>MAX_PLAYERS||new Set(players.map(p=>p.id)).size!==players.length)fail("INVALID_PLAYERS");
  const ids=players.map(p=>p.id),rules=rulesFor(options),g={ids,players:players.map(p=>({id:p.id,name:p.name,avatar_index:p.avatar_index,avatar_url:p.avatar_url,bot:!!p.bot,hard:p.hard!==false})),rules,hands:Object.fromEntries(ids.map(id=>[id,[]])),draw:shuffle(deck(),rng),discard:[],out:[],eliminatedOrder:[],revived:[],coins:Object.fromEntries(ids.map(id=>[id,{mercy:rules.coins,noMercy:rules.coins}])),uno:{},unoSince:{},turn:ids[0],direction:1,color:"r",debt:0,minimum:0,combo:null,phase:"turn",event:null,nine:null,winner:null,winners:[],winnersTarget:winnersFor(winnersTarget,ids.length),placement:[],seq:0,deadline:now+20000,botAt:now+1200,now,last:null};
  const i=g.draw.findIndex(c=>numeric(c)&&(!rules.swapHands||!["0","7"].includes(symbol(c))));g.discard=[g.draw.splice(i,1)[0]];g.color=colorOf(top(g));
  for(const id of ids)draw(g,id,INITIAL_CARDS,rng);
  g.initialDealDone=true;return g;
}
// The same eight-second dealing presentation used by UNO Pro; the rule engine
// remains immediately playable in standalone simulations and Sandbox.
export function beginDeal(g,now=Date.now()){
  g.dealEndsAt=now+8000;g.deadline=g.dealEndsAt+20000;g.botAt=g.dealEndsAt+1200;return g;
}
function compatible(g,c){return !colorOf(c)||colorOf(c)===g.color||symbol(c)===symbol(top(g));}
function comboMode(g,c){const b=g.combo;if(!b)return null;const s=symbol(c),prev=symbol(b.last);if(s===symbol(b.first)&&g.rules.repeat&&b.mode!=="sequence")return "repeat";const d=Number(s)-Number(prev);if(g.rules.sequence&&numeric(c)&&numeric(b.last)&&colorOf(c)===colorOf(b.last)&&Math.abs(d)===1&&b.mode!=="repeat"&&(!b.step||Math.sign(d)===b.step))return "sequence";return null;}
export function legal(g,id,c,double=false){
  if(g.phase!=="turn"||!alive(g,id)||!g.hands[id].includes(c))return false;
  if(double&&(!g.rules.coins||!g.coins[id].noMercy||!attack(c)||c!==face(c)))return false;
  if(id!==g.turn){return !double&&g.rules.cut&&!g.debt&&!g.combo&&colorOf(c)!==null&&face(c)===face(top(g));}
  // Like UNO Pro, an active combo is validated by symbol/sequence, not by
  // the purchase debt created by its own cards. The first counter must still
  // satisfy the incoming attack threshold.
  if(g.combo)return !double&&!!comboMode(g,c);
  if(g.debt)return effectiveAttack(c)*(double?2:1)>=g.minimum;
  return compatible(g,c);
}
function play(g,id,a,now,rng){
  const c=a.card,double=a.double===true;
  if(!legal(g,id,c,double))fail("INVALID_CARD");
  const s=symbol(c),col=colorOf(c),n=effectiveAttack(c)*(double?2:1);
  if(!col&&!COLORS.includes(a.color))fail("COLOR_REQUIRED");
  const cut=id!==g.turn,previous_top=top(g);
  if(cut)resetTurn(g,id,now);
  const old=g.combo,mode=old?comboMode(g,c):null;
  if(double)g.coins[id].noMercy=false;
  g.hands[id].splice(g.hands[id].indexOf(c),1);
  g.discard.push(double?face(c)+"~"+n:c);g.color=col||a.color;resetUno(g,id);
  g.last={type:"play",id,card:top(g),at:now,lightning:!old&&n>g.minimum&&g.debt>0,double};
  g.cardMoves??=[];g.moveId=(g.moveId||0)+1;g.cardMoves.push({id:g.moveId,by:id,name:g.players.find(p=>p.id===id)?.name??"Jogador",card:top(g),previous_top,cut,lightning:g.last.lightning,at:now});g.cardMoves=g.cardMoves.slice(-50);
  if(n){g.debt+=n;g.minimum=Math.max(g.minimum,n);}
  if(s==="R"||s==="R2"||s==="WR4")g.direction*=-1;
  if(s==="A"||s==="WA")discardColor(g,id,g.color);
  g.combo={first:old?.first??c,last:c,mode,step:mode==="sequence"?Math.sign(Number(s)-Number(symbol(old.last))):0,skips:(old?.skips||0)+(s==="S"||(s==="R"&&active(g).length===2)?1:0),replay:s==="X"||!!old?.replay,nines:s==="9"?(old?.nines||0)+1:0,zeroCount:s==="0"?(old?.zeroCount??0)+1:0,sevenCount:s==="7"?(old?.sevenCount??old?.sevenTargets?.length??0)+1:0};
  // Playing never hands off a turn. Ordinary last-card wins remain immediate;
  // a 0/7 or sudden-death card must resolve its end-of-turn effect first.
  if(g.hands[id].length===0&&s!=="WS"&&(!g.rules.swapHands||!["0","7"].includes(s))){
    // The final winning card still resolves its effects if the match continues.
    if(ranked(g).length+1<winnersFor(g.winnersTarget,g.ids.length)&&active(g).length>2)end(g,now,rng);
    else settle(g,now);
    return;
  }
  g.deadline=now+20000;g.botAt=now+850;

}
export function act(state,id,a,now=Date.now(),rng=Math.random){
  if(now<(state.dealEndsAt??0))fail("DEALING");
  if(!a||typeof a.type!=="string"||state.phase==="finished")fail("INVALID_ACTION");const g=clone(state);g.now=now;
  if(a.type==="revive"||a.type==="decline"){
    if(g.phase!=="mercy-choice"||g.event.id!==id)fail("NOT_ELIMINATED");
    if(a.type==="revive")revive(g,id,now,rng,true);else{discardHand(g,id);resume(g,now);}
  }else if(a.type==="swap_targets"){
    if(g.phase!=="seven-choice"||g.turn!==id)fail("NOT_ACTIVE");
    if(!Array.isArray(a.targets))fail("TARGET_REQUIRED");
    end(g,now,rng,a.targets);
  }else if(a.type==="nine"){
    if(g.phase!=="nine"||!g.nine.eligible.includes(id)||g.nine.pressed.includes(id)||now>=g.nine.deadline)fail("NINE_NOT_ACTIVE");
    g.nine.pressed.push(id);if(g.nine.eligible.filter(x=>!g.nine.pressed.includes(x)).length<=1)closeNine(g,now,rng);
  }else{
    if(g.phase!=="turn"||!alive(g,id))fail("NOT_ACTIVE");
    if(a.type==="play")play(g,id,a,now,rng);
    else if(a.type==="uno"){
      if(g.hands[id].length!==1)fail("UNO_NOT_AVAILABLE");g.uno[id]=true;visual(g,"uno",id);
    }else if(a.type==="catch"){
      const p=a.target;if(p===id||!alive(g,p)||g.hands[p].length!==1||g.uno[p]||now-(g.unoSince[p]??now)<4000)fail("NO_UNO_VIOLATION");
      draw(g,p,2,rng);visual(g,"catch",id,{target:p,target_name:g.players.find(x=>x.id===p)?.name??"Jogador",n:2});if(!g.combo)scheduleElimination(g,now);
    }else{
      if(g.turn!==id)fail("NOT_YOUR_TURN");
      if(a.type==="end")end(g,now,rng);
      else if(a.type==="curse"){
        if(g.combo||!g.rules.coins||!g.coins[id]?.noMercy)fail("NO_MERCY_UNAVAILABLE");
        const c=a.card,index=g.hands[id].indexOf(c);
        if(index<0||!attack(c)||c!==face(c))fail("INVALID_CARD");
        g.hands[id][index]=c+"~"+attack(c)*2;g.coins[id].noMercy=false;
      }
      else if(a.type==="mercy"){if(g.combo)fail("FINISH_TURN");revive(g,id,now,rng,false);}
      else if(a.type==="draw"){
        if(g.combo)fail("PLAY_ALREADY_STARTED");
        if(g.debt){visual(g,"penalty",g.last?.id??id,{target:id,target_name:g.players.find(x=>x.id===id)?.name??"Jogador",n:g.debt});draw(g,id,g.debt,rng);g.debt=0;g.minimum=0;resetTurn(g,next(g,id),now);}
        else {draw(g,id,1,rng);g.deadline=now+20000;g.botAt=now+850;}
        scheduleElimination(g,now);
      }else fail("INVALID_ACTION");
    }
  }
  g.seq++;return g;
}
function chooseColor(g,id){return COLORS.slice().sort((a,b)=>g.hands[id].filter(c=>colorOf(c)===b).length-g.hands[id].filter(c=>colorOf(c)===a).length)[0];}
function chooseTarget(g,id){return active(g).filter(x=>x!==id).sort((a,b)=>g.hands[a].length-g.hands[b].length)[0];}
export function botAction(g,id,rng=Math.random,hard=true,allowCoins=true){
  if(g.phase==="mercy-choice"&&g.event.id===id)return {type:g.coins[id].mercy&&allowCoins?"revive":"decline"};
  if(g.phase==="nine"&&g.nine.eligible.includes(id)&&!g.nine.pressed.includes(id))return {type:"nine"};
  if(g.phase==="seven-choice"&&g.turn===id)return {type:"swap_targets",targets:Array.from({length:g.combo.sevenCount??g.combo.sevenTargets?.length??1},()=>chooseTarget(g,id))};
  if(g.phase!=="turn"||g.turn!==id)return null;
  if(g.hands[id].length===1&&!g.uno[id])return {type:"uno"};
  const others=active(g).filter(x=>x!==id),count=g.hands[id].length;
  if(allowCoins&&g.coins[id].mercy&&!g.combo&&others.length<=2&&count>18&&others.some(x=>g.hands[x].length<=3)&&rng()<.2)return {type:"mercy"};
  const available=g.hands[id].filter(c=>legal(g,id,c));
  const target=next(g,id),doubles=allowCoins?g.hands[id].filter(c=>legal(g,id,c,true)):[];let double=false,card=null;
  if(doubles.length){
    const dangerous=g.debt>0&&g.debt+count>23;
    card=doubles.sort((a,b)=>attack(b)-attack(a)).find(c=>{
      if(available.some(other=>other!==c))return false;
      const reversed=["R2","WR4"].includes(symbol(c));
      const victim=reversed?next({...g,direction:-g.direction},id):target;
      return dangerous||g.hands[victim].length+g.debt+attack(c)*2>=25;
    });
    double=!!card;
  }
  if(!card&&available.length){card=hard?available.slice().sort((a,b)=>(effectiveAttack(b)*2+(symbol(b)==="A"?g.hands[id].filter(x=>colorOf(x)===colorOf(b)).length:0))-(effectiveAttack(a)*2+(symbol(a)==="A"?g.hands[id].filter(x=>colorOf(x)===colorOf(a)).length:0)))[0]:available[Math.floor(rng()*available.length)];}
  if(card)return {type:"play",card,color:chooseColor(g,id),double};
  return {type:g.combo?"end":"draw"};
}
export function tick(state,now=Date.now(),rng=Math.random){
  if(state.phase==="finished"||now<(state.dealEndsAt??0))return state;
  const g=clone(state);g.now=now;
  if(g.phase==="animation"&&now>=g.event.until){
    const e=g.event;
    if(e.type==="eliminated"){
      if(g.coins[e.id].mercy){g.phase="mercy-choice";g.event={...e,until:now+12000};if(g.players.find(p=>p.id===e.id)?.bot)revive(g,e.id,now,rng,true);}
      else {discardHand(g,e.id);resume(g,now);}
    }else resume(g,now);
  }else if(g.phase==="mercy-choice"&&now>=g.event.until){discardHand(g,g.event.id);resume(g,now);}
  else if(g.phase==="nine"){
    if(now>=g.nine.deadline)closeNine(g,now,rng);
    else if(now>=g.nine.botAt){const p=g.players.find(p=>p.bot&&g.nine.eligible.includes(p.id)&&!g.nine.pressed.includes(p.id));if(!p)return state;return act(state,p.id,{type:"nine"},now,rng);}
    else return state;
  }else if(g.phase==="seven-choice"){
    const p=g.players.find(p=>p.id===g.turn);
    if(now>=g.deadline||(p?.bot&&now>=g.botAt)){const a=botAction(g,g.turn,rng,p?.hard);if(a)return act(state,g.turn,a,now,rng);}
    return state;
  }else if(g.phase==="turn"){
    const catcher=g.players.find(p=>p.bot&&alive(g,p.id));
    const offender=catcher&&active(g).find(id=>id!==catcher.id&&g.hands[id].length===1&&!g.uno[id]&&now-(g.unoSince[id]??now)>=4000);
    if(offender)return act(state,catcher.id,{type:"catch",target:offender},now,rng);
    const p=g.players.find(p=>p.id===g.turn);
    if(p?.bot&&now>=g.botAt){const a=botAction(g,p.id,rng,p.hard);if(a)return act(state,p.id,a,now,rng);}
    else if(now>=g.deadline){const a=botAction(g,g.turn,rng,true,false);if(a)return act(state,g.turn,a,now,rng);}
    else return state;
  }else return state;
  g.seq++;return g;
}
export function forfeit(state,id,now=Date.now(),rng=Math.random){if(state.phase==="finished"||!alive(state,id))return state;const g=clone(state);g.now=now;g.out.push(id);g.eliminatedOrder.push(id);g.coins[id]={mercy:false,noMercy:false};discardHand(g,id);if(g.turn===id){if(g.phase==="seven-choice")g.phase="turn";g.debt=0;g.minimum=0;resetTurn(g,next(g,id),now);}if(g.nine){g.nine.eligible=g.nine.eligible.filter(x=>x!==id);g.nine.pressed=g.nine.pressed.filter(x=>x!==id);}if(g.phase==="turn"||g.phase==="seven-choice"&&active(g).length<=1){g.phase="turn";scheduleElimination(g,now);}g.seq++;return g;}
export function publicView(g,id){return {publicCoins:Object.fromEntries(g.ids.map(p=>[p,{...g.coins[p]}])),effects:g.effects??[],dealEndsAt:g.dealEndsAt,ids:g.ids,phase:g.phase,turn:g.turn,direction:g.direction,color:g.color,debt:g.debt,minimum:g.minimum,top:top(g),deckCount:g.draw.length,hand:g.hands[id]??[],counts:Object.fromEntries(g.ids.map(p=>[p,g.hands[p].length])),out:g.out,revived:g.revived,coins:g.coins[id]??{mercy:false,noMercy:false},rules:rulesFor(g.rules),uno:g.uno,unoSince:g.unoSince,combo:!!g.combo,sevenCount:g.phase==="seven-choice"&&g.turn===id?(g.combo.sevenCount??g.combo.sevenTargets?.length??1):0,legal:(g.hands[id]??[]).map(c=>legal(g,id,c)),doubleLegal:(g.hands[id]??[]).map(c=>legal(g,id,c,true)),event:g.event,nine:g.nine,winner:g.winner,winners:g.winners?.length?g.winners:(g.winner?[g.winner]:[]),winnersTarget:winnersFor(g.winnersTarget,g.ids.length),placement:g.placement,seq:g.seq,deadline:g.deadline,last:g.last,cardMoves:g.cardMoves??[],drawMoves:g.drawMoves??[]};}
