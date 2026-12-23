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
// A bot gets one budget for its entire turn, not one per phase.
export const BOT_TURN_MS=10000;
const BOT_MOVE_MS=4500,BOT_INVESTIGATE_MS=4000;
const clearTiming=g=>{g.deadline=null;g.botAt=null;};
function startTiming(g,now){
  clearTiming(g);
  if(g.phase==="finished"||!g.botIds.includes(g.ids[g.turn]))return;
  g.deadline=now+BOT_TURN_MS;
  g.botAt=now+(g.phase==="investigate"?BOT_INVESTIGATE_MS:BOT_MOVE_MS);
}
function investigationTiming(g,now){
  if(g.deadline!==null)g.botAt=Math.min(g.deadline,now+BOT_INVESTIGATE_MS);
}
// Existing online/offline saves had 60-second deadlines for everybody.
// Preserve all progress; only rebuild their timing metadata.
export function restoreCaseTiming(g,players,now=Date.now()){
  if(!g||Array.isArray(g.botIds))return g;
  const next={...g,botIds:players.filter(p=>p.bot).map(p=>p.id)};
  startTiming(next,now);
  return next;
}
export function newCase(players,settings,now=Date.now(),rng=Math.random){
  settings=normalizeSettings(settings);
  if(players.length<3||players.length>8||new Set(players.map(p=>p.id)).size!==players.length)throw Error("INVALID_PLAYERS");
  const ids=shuffle(players.map(p=>p.id),rng),culprit=Math.floor(rng()*8);
  const alibis=shuffle(settings.suspects.map((_,i)=>i).filter(i=>i!==culprit),rng);
  const sites=shuffle(settings.locations.map((_,i)=>i),rng);
  const witnesses=settings.locations.map(()=>null),traces=settings.locations.map(()=>Math.floor(rng()*8)),traceAlibis=settings.locations.map((_,i)=>alibis[(i+3)%7]);
  sites.forEach((site,i)=>{witnesses[site]=i<7?alibis[i]:alibis[i%7];});
  const g={id:now.toString(36)+"-"+Math.floor(rng()*1e12).toString(36),settings,ids,culprit,witnesses,traces,traceAlibis,turn:0,round:1,seq:0,phase:"move",deadline:null,botAt:null,botIds:players.filter(p=>p.bot).map(p=>p.id),winner:null,placement:[],history:[],last:null,
    positions:Object.fromEntries(ids.map((id,i)=>[id,i%settings.locations.length])),
    protection:Object.fromEntries(ids.map(id=>[id,false])),
    dossiers:Object.fromEntries(ids.map(id=>[id,[]])),
    failed:Object.fromEntries(ids.map(id=>[id,[]])),
    guessAt:Object.fromEntries(ids.map(id=>[id,-1]))};
  startTiming(g,now);return g;
}
export const currentPlayer=g=>g.phase==="finished"?null:g.ids[g.turn];
function note(g,event){g.last=event;g.history=[...g.history,event].slice(-60);}
function advance(g,now){g.turn=(g.turn+1)%g.ids.length;if(g.turn===0)g.round++;g.phase="move";startTiming(g,now);}
function rank(g){return [g.winner,...g.ids.filter(x=>x!==g.winner).sort((a,b)=>g.dossiers[b].length-g.dossiers[a].length)];}
export function canAccuse(g,id){const d=g.dossiers[id]??[];return d.filter(x=>x.kind==="witness").length>=4&&d.filter(x=>x.kind==="trace").length>=2&&(d.length>g.guessAt[id]||d.length===g.settings.locations.length*2);}
export function actCase(state,id,action,now=Date.now(),rng=Math.random){
  if(currentPlayer(state)!==id)throw Error("NOT_YOUR_TURN");
  if(!action||typeof action.type!=="string")throw Error("INVALID_ACTION");
  const g=copy(state),pos=g.positions[id];
  switch(action.type){
    case "stay":
      if(g.phase!=="move")throw Error("INVALID_ACTION");
      g.protection[id]=false;g.phase="investigate";investigationTiming(g,now);note(g,{id,type:"stay",location:pos});break;
    case "move":{
      const target=action.location;
      if(g.phase!=="move"||!Number.isInteger(target)||target<0||target>=g.settings.locations.length||target===pos)throw Error("INVALID_ACTION");
      const protectedTurn=g.protection[id],die=protectedTurn?null:Math.floor(rng()*6)+1;
      if(die!==null&&die<=2){g.protection[id]=true;note(g,{id,type:"blocked",location:pos,target,die});advance(g,now);}
      else{g.positions[id]=target;g.protection[id]=false;g.phase="investigate";investigationTiming(g,now);note(g,{id,type:"move",location:target,die});}
      break;
    }
    case "investigate":{
      if(g.phase!=="investigate"||!["witness","trace"].includes(action.kind))throw Error("INVALID_ACTION");
      const kind=action.kind,d=g.dossiers[id];
      if(d.some(x=>x.location===pos&&x.kind===kind))throw Error("ALREADY_INVESTIGATED");
      const index=kind==="witness"?g.witnesses[pos]:g.traces[pos];
      d.push({kind,location:pos,index,...(kind==="trace"?{clears:g.traceAlibis[pos]}:{})});note(g,{id,type:"investigate",location:pos,kind});advance(g,now);break;
    }
    case "accuse":{
      if(!canAccuse(g,id)||!Number.isInteger(action.suspect)||action.suspect<0||action.suspect>=8||g.failed[id].includes(action.suspect))throw Error("INVALID_ACTION");
      g.protection[id]=false;g.guessAt[id]=g.dossiers[id].length;
      if(action.suspect===g.culprit){g.phase="finished";clearTiming(g);g.winner=id;g.placement=rank(g);note(g,{id,type:"solved"});}
      else{g.failed[id].push(action.suspect);note(g,{id,type:"incorrect"});advance(g,now);}
      break;
    }
    case "pass":g.protection[id]=false;note(g,{id,type:"pass"});advance(g,now);break;
    default:throw Error("INVALID_ACTION");
  }
  g.seq++;return g;
}
export function viewCase(g,id){
  if(!g||!g.ids.includes(id))return null;
  const {culprit,witnesses,traces,traceAlibis,dossiers,failed,guessAt,botAt,botIds,...visible}=g;
  return {...copy(visible),dossier:copy(dossiers[id]),failed:[...failed[id]],canAccuse:canAccuse(g,id),
    evidenceCounts:Object.fromEntries(g.ids.map(p=>[p,dossiers[p].length])),...(g.phase==="finished"?{solution:culprit}:{})};
}
export function botAction(g,id,hard,rng=Math.random){
  const d=g.dossiers[id],pos=g.positions[id];
  const cleared=new Set([...d.map(x=>x.kind==="witness"?x.index:x.clears).filter(x=>Number.isInteger(x)),...g.failed[id]]);
  const candidates=g.settings.suspects.map((_,i)=>i).filter(i=>!cleared.has(i));
  if(canAccuse(g,id)&&(candidates.length===1||!hard&&rng()<0.3))return {type:"accuse",suspect:candidates[Math.floor(rng()*candidates.length)]};
  const fresh=(loc,kind)=>!d.some(x=>x.location===loc&&x.kind===kind);
  if(g.phase==="move"){
    if(fresh(pos,"witness")||fresh(pos,"trace"))return {type:"stay"};
    const options=g.settings.locations.map((_,i)=>i).filter(i=>i!==pos&&(fresh(i,"witness")||fresh(i,"trace")));
    return options.length?{type:"move",location:options[Math.floor(rng()*options.length)]}:{type:"pass"};
  }
  const choices=["witness","trace"].filter(k=>fresh(pos,k));
  return choices.length?{type:"investigate",kind:hard?choices[0]:choices[Math.floor(rng()*choices.length)]}:{type:"pass"};
}
export function tickCase(state,players,now=Date.now(),rng=Math.random){
  const g=restoreCaseTiming(state,players,now);
  if(!g||g.phase==="finished")return g;
  const id=currentPlayer(g),p=players.find(p=>p.id===id);
  // Humans never auto-pass, in either phase or after resuming an old save.
  if(!p?.bot||g.botAt===null||now<g.botAt)return g;
  let next=actCase(g,id,botAction(g,id,p.hard!==false,rng),now,rng);
  // If a delayed tick exhausted the budget, complete the bot's investigation immediately.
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
