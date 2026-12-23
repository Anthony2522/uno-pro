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
const BOT_MOVE_MS=4500,BOT_GUESS_MS=4000;
const clearTiming=g=>{g.deadline=null;g.botAt=null;};
function startTiming(g,now){
  clearTiming(g);
  if(g.phase==="finished"||!g.botIds.includes(g.ids[g.turn]))return;
  g.deadline=now+BOT_TURN_MS;
  g.botAt=now+(g.phase==="investigate"?BOT_GUESS_MS:BOT_MOVE_MS);
}
function investigationTiming(g,now){
  if(g.deadline!==null)g.botAt=Math.min(g.deadline,now+BOT_GUESS_MS);
}
// Preserve existing positions, dossiers, turn and saved notes. Only new cases
// begin outside. Legacy completed cases retain their original known solution.
export function restoreCaseTiming(g,players,now=Date.now()){
  if(!g)return g;
  let next=g;
  if(g.caseVersion!==2){
    next={...g,caseVersion:2,weaponSolution:g.phase==="finished"?null:Math.floor(Math.random()*8),
      locationSolution:g.phase==="finished"?null:Math.floor(Math.random()*g.settings.locations.length),
      history:g.history.filter(e=>e.type==="guess")};
  }
  if(!next.playerNames)next={...next,playerNames:Object.fromEntries(players.map(p=>[p.id,p.name]))};
  if(!Array.isArray(next.botIds)){
    next={...next,botIds:players.filter(p=>p.bot).map(p=>p.id)};
    startTiming(next,now);
  }
  return next;
}
export function newCase(players,settings,now=Date.now(),rng=Math.random){
  settings=normalizeSettings(settings);
  if(players.length<3||players.length>8||new Set(players.map(p=>p.id)).size!==players.length)throw Error("INVALID_PLAYERS");
  const ids=shuffle(players.map(p=>p.id),rng),culprit=Math.floor(rng()*8),
    weaponSolution=Math.floor(rng()*8),locationSolution=Math.floor(rng()*settings.locations.length);
  const g={caseVersion:2,id:now.toString(36)+"-"+Math.floor(rng()*1e12).toString(36),settings,ids,culprit,weaponSolution,locationSolution,
    turn:0,round:1,seq:0,phase:"move",deadline:null,botAt:null,botIds:players.filter(p=>p.bot).map(p=>p.id),winner:null,placement:[],history:[],last:null,
    playerNames:Object.fromEntries(players.map(p=>[p.id,p.name])),
    positions:Object.fromEntries(ids.map(id=>[id,OUTSIDE])),
    protection:Object.fromEntries(ids.map(id=>[id,false])),
    dossiers:Object.fromEntries(ids.map(id=>[id,[]]))};
  startTiming(g,now);return g;
}
export const currentPlayer=g=>g.phase==="finished"?null:g.ids[g.turn];
// Only guesses are public history. Recent movement is available separately
// for dice feedback, without flooding the history.
function note(g,event){g.last=event;if(event.type==="guess")g.history=[...g.history,event].slice(-500);}
function advance(g,now){g.turn=(g.turn+1)%g.ids.length;if(g.turn===0)g.round++;g.phase="move";startTiming(g,now);}
function rank(g){return [g.winner,...g.ids.filter(x=>x!==g.winner).sort((a,b)=>g.dossiers[b].length-g.dossiers[a].length)];}
const valid=(v,max)=>Number.isInteger(v)&&v>=0&&v<max;
function exclusions(g,id,category){
  // Keep alibis earned in old versions meaningful, but legacy catalogued
  // objects were not evidence about the new weapon solution.
  const d=g.dossiers[id]??[];
  return new Set(d.flatMap(e=>e.kind==="exclusion"&&e.category===category?[e.index]:
    category==="suspect"&&e.kind==="witness"?[e.index]:
    category==="suspect"&&e.kind==="trace"&&Number.isInteger(e.clears)?[e.clears]:[]));
}
function candidates(g,id,category){
  const max=category==="location"?g.settings.locations.length:8,excluded=exclusions(g,id,category);
  return Array.from({length:max},(_,i)=>i).filter(i=>!excluded.has(i));
}
export function actCase(state,id,action,now=Date.now(),rng=Math.random){
  if(currentPlayer(state)!==id)throw Error("NOT_YOUR_TURN");
  if(!action||typeof action.type!=="string")throw Error("INVALID_ACTION");
  const g=copy(state),pos=g.positions[id];
  switch(action.type){
    case "stay":
      if(g.phase!=="move"||pos===OUTSIDE)throw Error("INVALID_ACTION");
      g.protection[id]=false;g.phase="investigate";investigationTiming(g,now);note(g,{id,type:"stay",location:pos});break;
    case "move":{
      const target=action.location;
      if(g.phase!=="move"||!valid(target,g.settings.locations.length)||target===pos)throw Error("INVALID_ACTION");
      const protectedTurn=g.protection[id],die=protectedTurn?null:Math.floor(rng()*6)+1;
      if(die!==null&&die<=2){g.protection[id]=true;note(g,{id,type:"blocked",location:pos,target,die});advance(g,now);}
      else{g.positions[id]=target;g.protection[id]=false;g.phase="investigate";investigationTiming(g,now);note(g,{id,type:"move",location:target,die});}
      break;
    }
    case "guess":{
      // The server derives the location from the player's actual position;
      // the client only submits suspect and weapon.
      if(!valid(pos,g.settings.locations.length)||!valid(action.suspect,8)||!valid(action.weapon,8)||"location" in action)throw Error("INVALID_ACTION");
      const suspect=action.suspect,weapon=action.weapon;
      const wrong=[["suspect",suspect,g.culprit],["weapon",weapon,g.weaponSolution],["location",pos,g.locationSolution]].filter(([,v,answer])=>v!==answer);
      g.protection[id]=false;
      note(g,{id,name:g.playerNames[id],type:"guess",suspect,weapon,location:pos,round:g.round,correct:wrong.length===0,seq:g.seq+1});
      if(!wrong.length){
        g.phase="finished";clearTiming(g);g.winner=id;g.placement=rank(g);
      }else{
        // A wrong guess can earn one new private elimination. Repeating
        // already eliminated combinations never manufactures new evidence.
        const fresh=wrong.filter(([category,index])=>!exclusions(g,id,category).has(index));
        if(fresh.length){
          const [category,index]=fresh[Math.floor(rng()*fresh.length)];
          g.dossiers[id].push({kind:"exclusion",category,index,location:pos,guessSeq:g.seq+1});
        }
        advance(g,now);
      }
      break;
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
  const {culprit,weaponSolution,locationSolution,witnesses,traces,traceAlibis,dossiers,failed,guessAt,botAt,botIds,playerNames,...visible}=g;
  return {...copy(visible),history:copy(visible.history.filter(e=>e.type==="guess")),dossier:copy(dossiers[id]),
    evidenceCounts:Object.fromEntries(g.ids.map(p=>[p,dossiers[p].length])),
    ...(g.phase==="finished"?{solution:culprit,...(Number.isInteger(weaponSolution)?{solutionWeapon:weaponSolution}:{}),...(Number.isInteger(locationSolution)?{solutionLocation:locationSolution}:{})}:{})};
}
export function botAction(g,id,hard,rng=Math.random){
  const pos=g.positions[id],locations=candidates(g,id,"location"),suspects=candidates(g,id,"suspect"),weapons=candidates(g,id,"weapon");
  const choose=a=>a[Math.floor(rng()*a.length)];
  if(g.phase==="move"&&(pos===OUTSIDE||!locations.includes(pos))){
    const options=locations.filter(i=>i!==pos);
    return {type:"move",location:choose(options)};
  }
  const pick=list=>!hard&&list.length>1&&rng()<.15?Math.floor(rng()*8):choose(list);
  return {type:"guess",suspect:pick(suspects),weapon:pick(weapons)};
}
export function tickCase(state,players,now=Date.now(),rng=Math.random){
  const g=restoreCaseTiming(state,players,now);
  if(!g||g.phase==="finished")return g;
  const id=currentPlayer(g),p=players.find(p=>p.id===id);
  if(!p?.bot||g.botAt===null||now<g.botAt)return g;
  let next=actCase(g,id,botAction(g,id,p.hard!==false,rng),now,rng);
  if(currentPlayer(next)===id&&next.phase==="investigate"&&next.deadline!==null&&now>=next.deadline){
    next=actCase(next,id,botAction(next,id,p.hard!==false,rng),now,rng);
  }
  return next;
}
export function departCase(state,id,now=Date.now()){
  if(!state||state.phase==="finished"||!state.ids.includes(id))return state;
  const g=copy(state),active=currentPlayer(g),i=g.ids.indexOf(id);g.ids.splice(i,1);g.botIds=g.botIds.filter(p=>p!==id);
  if(g.ids.length===1){g.winner=g.ids[0];g.phase="finished";clearTiming(g);g.placement=[g.winner];note(g,{id:g.winner,type:"solved"});}
  else if(active===id){g.turn=i%g.ids.length;g.phase="move";startTiming(g,now);}
  else g.turn=g.ids.indexOf(active);
  g.seq++;return g;
}
