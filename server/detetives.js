// Original location-based deduction rules; shared by online rooms and offline play.
export const MG_LOCATIONS=["Pedro Leopoldo","Parque Guanabara","Lagoa da Pampulha","Zoológico","Inhotim","IF","UFMG","Centro","Contagem","Lagoa Santa","São Benedito"];
export const CLASSIC_LOCATIONS=["Arquivo Municipal","Hotel Colonial","Galeria de Arte","Biblioteca","Teatro","Jardim de Inverno","Estação","Mercado","Observatório","Oficina","Cais"];
export const SUSPECTS=["Alex Vale","Beatriz Prado","Caio Torres","Diana Luz","Elisa Campos","Felipe Braga","Gabriela Neves","Hugo Serra"];
export const WEAPONS=["Faca","Corda","Martelo","Tesoura","Chave inglesa","Castiçal","Bastão","Frasco"];
export function defaultSettings(){return {theme:"classic",locations:[...CLASSIC_LOCATIONS],suspects:[...SUSPECTS],weapons:[...WEAPONS]};}
export function normalizeSettings(value=defaultSettings()){
  const theme=value?.theme;
  if(theme!=="classic"&&theme!=="mg")throw Error("INVALID_SETTINGS");
  const pool=theme==="mg"?MG_LOCATIONS:CLASSIC_LOCATIONS;
  const names=(list)=>{if(!Array.isArray(list)||list.length!==8)throw Error("INVALID_SETTINGS");
    const out=list.map(x=>typeof x==="string"?x.trim().replace(/\s+/g," "):"");
    if(out.some(x=>!x||x.length>40)||new Set(out.map(x=>x.toLocaleLowerCase("pt-BR"))).size!==8)throw Error("INVALID_SETTINGS");return out;};
  const locations=value.locations;
  if(!Array.isArray(locations)||locations.length<8||locations.length>11||new Set(locations).size!==locations.length||locations.some(x=>!pool.includes(x)))throw Error("INVALID_SETTINGS");
  return {theme,locations:[...locations],suspects:names(value.suspects),weapons:names(value.weapons)};
}
const shuffle=(list,rng)=>{const a=[...list];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const copy=x=>JSON.parse(JSON.stringify(x));
export const OUTSIDE=-1;
export const BOT_TURN_MS=10000;
const BOT_MOVE_MS=4500,BOT_GUESS_MS=4000,BOT_SHOW_MS=1450,CHECK_MS=1450;
const clearTiming=g=>{g.deadline=null;g.botAt=null;g.responseAt=null;};
function startTiming(g,now){
  clearTiming(g);
  if(g.phase==="finished"||!g.botIds.includes(currentPlayer(g)))return;
  g.deadline=now+BOT_TURN_MS;
  g.botAt=now+(g.phase==="refute"?BOT_SHOW_MS:g.phase==="investigate"?BOT_GUESS_MS:BOT_MOVE_MS);
}
function investigationTiming(g,now){
  if(g.deadline!==null)g.botAt=Math.min(g.deadline,now+BOT_GUESS_MS);
}
const categories=["suspect","weapon","location"];
const cardKey=c=>c.category+":"+c.index;
const sameCard=(a,b)=>a.category===b.category&&a.index===b.index;
function deal(g,rng){
  const answers=[g.culprit,g.weaponSolution,g.locationSolution];
  const cards=categories.flatMap((category,k)=>Array.from({length:category==="location"?g.settings.locations.length:8},(_,index)=>({category,index})).filter(c=>c.index!==answers[k]));
  const deck=shuffle(cards,rng),size=Math.floor(deck.length/g.ids.length);
  g.hands=Object.fromEntries(g.ids.map((id,i)=>[id,deck.slice(i*size,(i+1)*size)]));
  g.publicCards=deck.slice(size*g.ids.length);
  g.reveals=[];g.pending=null;
}
// Existing cases keep their solution, progress, and notes; deal cards once
// when loading a pre-card save. Old invented clues are no longer displayed.
export function restoreCaseTiming(g,players,now=Date.now()){
  if(!g)return g;
  let next=g;
  if(g.caseVersion!==3){
    next=copy(g);
    if(g.caseVersion!==2&&g.phase!=="finished"){
      next.weaponSolution=Math.floor(Math.random()*8);
      next.locationSolution=Math.floor(Math.random()*g.settings.locations.length);
    }
    next.caseVersion=3;
    next.history=next.history.filter(e=>e.type==="guess");
    delete next.dossiers;
    if(next.phase==="finished"&&(!Number.isInteger(next.weaponSolution)||!Number.isInteger(next.locationSolution))){
      next.hands=Object.fromEntries(next.ids.map(id=>[id,[]]));next.publicCards=[];next.reveals=[];next.pending=null;
    }else deal(next,Math.random);
  }
  if(!next.playerNames)next={...next,playerNames:Object.fromEntries(players.map(p=>[p.id,p.name]))};
  if(!Array.isArray(next.botIds)){
    next={...next,botIds:players.filter(p=>p.bot).map(p=>p.id)};
    startTiming(next,now);
  }
  // Optional additive field: v3 saves keep exactly the same cards, solution,
  // turn, pending reply, and case ID. Never redeal for this rules update.
  if(!Array.isArray(next.eliminated))next={...next,eliminated:[]};
  // Upgrade in-progress responses from versions that skipped seats instantly.
  if(next.phase==="refute"&&!pendingEvent(next)?.checks){
    next=copy(next);const event=pendingEvent(next),checks=[];
    for(let offset=1;offset<next.ids.length;offset++){
      const id=next.ids[(next.turn+offset)%next.ids.length];
      checks.push({id,name:next.playerNames[id],status:id===next.pending.responder?"thinking":"none"});
      if(id===next.pending.responder)break;
    }
    updateGuess(next,event,{checks});startTiming(next,now);
  }
  return next;
}
export function newCase(players,settings,now=Date.now(),rng=Math.random){
  settings=normalizeSettings(settings);
  if(players.length<3||players.length>8||new Set(players.map(p=>p.id)).size!==players.length)throw Error("INVALID_PLAYERS");
  const ids=shuffle(players.map(p=>p.id),rng),culprit=Math.floor(rng()*8),
    weaponSolution=Math.floor(rng()*8),locationSolution=Math.floor(rng()*settings.locations.length);
  const g={caseVersion:3,id:now.toString(36)+"-"+Math.floor(rng()*1e12).toString(36),settings,ids,culprit,weaponSolution,locationSolution,
    turn:0,round:1,seq:0,phase:"move",deadline:null,botAt:null,responseAt:null,botIds:players.filter(p=>p.bot).map(p=>p.id),winner:null,placement:[],eliminated:[],history:[],last:null,diceRoll:null,
    playerNames:Object.fromEntries(players.map(p=>[p.id,p.name])),
    positions:Object.fromEntries(ids.map(id=>[id,OUTSIDE])),
    protection:Object.fromEntries(ids.map(id=>[id,false]))};
  deal(g,rng);
  // Keep the original public remainder distinct from cards that may become
  // public when someone leaves later. Older saved cases are not retroactively
  // initialized, so the new notebook convenience never changes an old case.
  g.initialPublicCards=[...g.publicCards];
  startTiming(g,now);return g;
}
export const currentPlayer=g=>g.phase==="finished"?null:g.phase==="refute"?g.pending.responder:g.ids[g.turn];
// Only guesses are public history. Recent movement is available separately
// for dice feedback, without flooding the history.
function note(g,event){g.last=event;if(event.type==="guess")g.history=[...g.history,event].slice(-500);}
const eliminated=(g,id)=>(g.eliminated??[]).includes(id);
const activePlayers=g=>g.ids.filter(id=>!eliminated(g,id));
function advance(g,now){
  do{g.turn=(g.turn+1)%g.ids.length;if(g.turn===0)g.round++;}while(eliminated(g,g.ids[g.turn]));
  g.phase="move";startTiming(g,now);
}
function rank(g){
  const count=id=>new Set(g.reveals.filter(r=>r.to===id).map(r=>cardKey(r.card))).size;
  return [g.winner,...activePlayers(g).filter(x=>x!==g.winner).sort((a,b)=>count(b)-count(a)),...(g.eliminated??[]).slice().reverse()];
}
function finishCase(g,winner,byElimination=false){
  g.phase="finished";clearTiming(g);g.pending=null;g.winner=winner;g.wonByElimination=byElimination;g.placement=rank(g);
}
const valid=(v,max)=>Number.isInteger(v)&&v>=0&&v<max;
const triple=e=>[{category:"suspect",index:e.suspect},{category:"weapon",index:e.weapon},{category:"location",index:e.location}];
const matches=(g,id,event)=>g.hands[id].filter(c=>triple(event).some(t=>sameCard(t,c)));
const pendingEvent=g=>g.history.find(e=>e.seq===g.pending?.guessSeq);
function updateGuess(g,event,fields){
  Object.assign(event,fields);
  g.last={...event};
}
function statusOf(event,id,status){
  event.checks=event.checks.map(c=>c.id===id?{...c,status}:c);
}
function showCard(g,event,from,card,now){
  g.reveals.push({guessSeq:event.seq,from,fromName:g.playerNames[from],to:event.id,card,round:event.round});
  statusOf(event,from,"shown");
  updateGuess(g,event,{response:"shown",responder:from});
  g.pending=null;advance(g,now);
}
// Each seat is a real, observable consultation. A person without a matching
// card is skipped automatically; a human with even one match must confirm.
function findResponse(g,event,now){
  const checked=new Set(event.checks.map(c=>c.id));
  for(let offset=1;offset<g.ids.length;offset++){
    const id=g.ids[(g.turn+offset)%g.ids.length];
    if(checked.has(id))continue;
    g.pending={guessSeq:event.seq,responder:id};g.phase="refute";
    updateGuess(g,event,{response:"pending",responder:id,checks:[...event.checks,{id,name:g.playerNames[id],status:"thinking"}]});
    if(!matches(g,id,event).length||eliminated(g,id)){
      clearTiming(g);g.responseAt=now+CHECK_MS;
    }else startTiming(g,now);
    return;
  }
  // Investigation guesses never solve the case automatically, even if exact.
  updateGuess(g,event,{response:"none",responder:null,correct:false});
  g.pending=null;
  advance(g,now);
}
function candidates(g,id,category){
  const max=category==="location"?g.settings.locations.length:8;
  const excluded=new Set([...g.hands[id],...g.publicCards,...g.reveals.filter(r=>r.to===id).map(r=>r.card)].filter(c=>c.category===category).map(c=>c.index));
  // An unanswered private investigation proves any mentioned card that is
  // neither in the bot's hand nor public is part of the solution.
  const field=category==="location"?"location":category;
  const known=g.history.find(e=>e.id===id&&e.type==="guess"&&!e.final&&e.response==="none"&&!excluded.has(e[field]));
  if(known)return [known[field]];
  return Array.from({length:max},(_,i)=>i).filter(i=>!excluded.has(i));
}
export function actCase(state,id,action,now=Date.now(),rng=Math.random){
  if(currentPlayer(state)!==id)throw Error("NOT_YOUR_TURN");
  if(!action||typeof action.type!=="string")throw Error("INVALID_ACTION");
  const g=copy(state),pos=g.positions[id];
  if(eliminated(g,id))throw Error("NOT_YOUR_TURN");
  if(g.phase==="refute"&&action.type!=="show")throw Error("INVALID_ACTION");
  switch(action.type){
    case "stay":
      if(g.phase!=="move"||pos===OUTSIDE)throw Error("INVALID_ACTION");
      g.protection[id]=false;g.phase="investigate";investigationTiming(g,now);note(g,{id,type:"stay",location:pos});break;
    case "move":{
      const target=action.location;
      if(g.phase!=="move"||!valid(target,g.settings.locations.length)||target===pos)throw Error("INVALID_ACTION");
      const protectedTurn=g.protection[id],die=protectedTurn?null:Math.floor(rng()*6)+1;
      // The public animation uses the actual committed roll, independently
      // of recent actions/history (which may change before the next poll).
      if(die!==null)g.diceRoll={seq:g.seq+1,id,name:g.playerNames[id],value:die,from:pos,target,success:die>2};
      if(die!==null&&die<=2){g.protection[id]=true;note(g,{id,type:"blocked",location:pos,target,die});advance(g,now);}
      else{g.positions[id]=target;g.protection[id]=false;g.phase="investigate";investigationTiming(g,now);note(g,{id,type:"move",location:target,die});}
      break;
    }
    case "guess":{
      // The server derives the location from the player's actual position;
      // the client only submits suspect and weapon.
      if(!valid(pos,g.settings.locations.length)||!valid(action.suspect,8)||!valid(action.weapon,8)||"location" in action)throw Error("INVALID_ACTION");
      const suspect=action.suspect,weapon=action.weapon;
      g.protection[id]=false;
      const event={id,name:g.playerNames[id],type:"guess",suspect,weapon,location:pos,round:g.round,correct:false,seq:g.seq+1,checks:[]};
      note(g,event);
      findResponse(g,event,now);
      break;
    }
    case "final":{
      if((g.phase!=="move"&&g.phase!=="investigate")||!valid(pos,g.settings.locations.length)||!valid(action.suspect,8)||!valid(action.weapon,8)||"location" in action)throw Error("INVALID_ACTION");
      const correct=action.suspect===g.culprit&&action.weapon===g.weaponSolution&&pos===g.locationSolution;
      note(g,{id,name:g.playerNames[id],type:"guess",final:true,suspect:action.suspect,weapon:action.weapon,location:pos,round:g.round,correct,seq:g.seq+1});
      g.protection[id]=false;
      if(correct)finishCase(g,id);
      else{
        g.eliminated=[...(g.eliminated??[]),id];
        const remaining=activePlayers(g);
        if(remaining.length===1)finishCase(g,remaining[0],true);
        else advance(g,now);
      }
      break;
    }
    case "show":{
      if(g.phase!=="refute"||!action.card||!categories.includes(action.card.category))throw Error("INVALID_ACTION");
      const event=pendingEvent(g),card=matches(g,id,event).find(c=>sameCard(c,action.card));
      if(!card)throw Error("INVALID_ACTION");
      showCard(g,event,id,card,now);break;
    }
    case "pass":
      if(pos===OUTSIDE)throw Error("INVALID_ACTION");
      g.protection[id]=false;note(g,{id,type:"pass"});advance(g,now);break;
    default:throw Error("INVALID_ACTION");
  }
  g.seq++;return g;
}
export function viewCase(g,id){
  if(!g||!g.ids.includes(id))return null;
  const {culprit,weaponSolution,locationSolution,witnesses,traces,traceAlibis,dossiers,hands,reveals,failed,guessAt,botAt,responseAt,botIds,playerNames,...visible}=g;
  const conceal=e=>{if(!e||!eliminated(g,id)||!e.final||!e.correct)return e;const {suspect,weapon,location,...result}=e;return result;};
  return {...copy(visible),eliminated:[...(g.eliminated??[])],last:copy(conceal(visible.last)),history:copy(visible.history.filter(e=>e.type==="guess").map(conceal)),hand:copy(hands[id]),
    shownCards:copy(reveals.filter(r=>r.to===id)),
    cardCounts:Object.fromEntries(g.ids.map(p=>[p,hands[p].length])),
    ...(g.phase==="refute"&&g.pending.responder===id&&!eliminated(g,id)?{responseOptions:copy(matches(g,id,pendingEvent(g)))}:{responseOptions:[]}),
    ...(g.phase==="finished"&&!g.wonByElimination&&!eliminated(g,id)?{solution:culprit,...(Number.isInteger(weaponSolution)?{solutionWeapon:weaponSolution}:{}),...(Number.isInteger(locationSolution)?{solutionLocation:locationSolution}:{})}:{})};
}
export function botAction(g,id,hard,rng=Math.random){
  if(g.phase==="refute"){
    const options=matches(g,id,pendingEvent(g));
    return {type:"show",card:options[Math.floor(rng()*options.length)]};
  }
  const pos=g.positions[id],locations=candidates(g,id,"location"),suspects=candidates(g,id,"suspect"),weapons=candidates(g,id,"weapon");
  const choose=a=>a[Math.floor(rng()*a.length)];
  if(g.phase==="move"&&(pos===OUTSIDE||!locations.includes(pos))){
    const options=locations.filter(i=>i!==pos);
    return {type:"move",location:choose(options)};
  }
  const pick=list=>!hard&&list.length>1&&rng()<.15?Math.floor(rng()*8):choose(list);
  if(locations.length===1&&locations[0]===pos&&suspects.length===1&&weapons.length===1)return {type:"final",suspect:suspects[0],weapon:weapons[0]};
  return {type:"guess",suspect:pick(suspects),weapon:pick(weapons)};
}
export function tickCase(state,players,now=Date.now(),rng=Math.random){
  const g=restoreCaseTiming(state,players,now);
  if(!g||g.phase==="finished")return g;
  const id=currentPlayer(g),p=players.find(p=>p.id===id);
  if(g.phase==="refute"&&Number.isFinite(g.responseAt)&&now>=g.responseAt){
    const next=copy(g),event=pendingEvent(next);
    const options=matches(next,id,event);
    if(eliminated(next,id)&&options.length)showCard(next,event,id,options[Math.floor(rng()*options.length)],now);
    else{statusOf(event,id,"none");findResponse(next,event,now);}
    next.seq++;return next;
  }
  if(!p?.bot||g.botAt===null||now<g.botAt)return g;
  let next=actCase(g,id,botAction(g,id,p.hard!==false,rng),now,rng);
  if(currentPlayer(next)===id&&next.phase==="investigate"&&next.deadline!==null&&now>=next.deadline){
    next=actCase(next,id,botAction(next,id,p.hard!==false,rng),now,rng);
  }
  return next;
}
export function departCase(state,id,now=Date.now()){
  if(!state||state.phase==="finished"||!state.ids.includes(id))return state;
  const g=copy(state),guesser=g.ids[g.turn],i=g.ids.indexOf(id),event=pendingEvent(g);
  g.publicCards.push(...g.hands[id]);delete g.hands[id];
  g.ids.splice(i,1);g.botIds=g.botIds.filter(p=>p!==id);
  const remaining=activePlayers(g);
  if(remaining.length===1){
    if(event)updateGuess(g,event,{response:"cancelled",responder:null});
    finishCase(g,remaining[0],true);note(g,{id:g.winner,type:"solved"});
  }else if(guesser===id){
    if(event)updateGuess(g,event,{response:"cancelled",responder:null});
    g.pending=null;g.turn=i%g.ids.length;while(eliminated(g,g.ids[g.turn]))g.turn=(g.turn+1)%g.ids.length;g.phase="move";startTiming(g,now);
  }else{
    g.turn=g.ids.indexOf(guesser);
    if(g.phase==="refute"&&g.pending.responder===id){statusOf(event,id,"left");findResponse(g,event,now);}
  }
  g.seq++;return g;
}
