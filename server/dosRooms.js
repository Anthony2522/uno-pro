import {pickBotName} from "./botNames.js";
// Authoritative DOS Pro rooms, isolated from the UNO and No Mercy room indexes.
import {randomBytes} from "node:crypto";
import {RpcError} from "./game.js";
import {start,beginDeal,act,tick,forfeit,publicView,rulesFor,winnersFor,MAX_PLAYERS} from "./dos.js";
export const dosRooms=new Map();
export const DOS_RPC=["dos_list","dos_create","dos_join","dos_state","dos_bot","dos_start","dos_action","dos_leave","dos_settings","dos_winners","dos_rematch","dos_delete"];
const fail=(code,status=400)=>{throw new RpcError(code,status);};
const cleanCode=code=>String(code??"").trim().toUpperCase();
// Snapshots from the retired first-edition engine have no discard piles.
const valid=g=>!!g&&Array.isArray(g.piles)&&Array.isArray(g.ids);
const playing=r=>valid(r.game)&&r.game.phase!=="finished";
const seated=r=>r.players.filter(p=>!p.spectator);
const row=r=>({code:r.code,name:r.name,host:r.host,public:r.public,max:r.max,status:playing(r)?"playing":"waiting",players:r.players.map(p=>({...p})),count:seated(r).length,rules:rulesFor(r.rules),winnersTarget:winnersFor(r.winnersTarget,r.max)});
const view=(r,id)=>{const data=row(r);return {...data,players:[...data.players,...(valid(r.game)?r.game.players:[]).filter(p=>!data.players.some(q=>q.id===p.id))],me:id,game:valid(r.game)?publicView(r.game,id):null};};
function remove(r,id,now){
  if(playing(r))r.game=forfeit(r.game,id,now);
  r.players=r.players.filter(p=>p.id!==id);
  if(!r.players.some(p=>!p.bot)){dosRooms.delete(r.code);return;}
  if(r.host===id)r.host=r.players.find(p=>!p.bot).id;
  r.updated=now;
}
export function sweepDos(now=Date.now()){
  let changed=false;
  for(const [code,r] of dosRooms){
    if(now-r.updated>24*60*60*1000){dosRooms.delete(code);changed=true;continue;}
    if(r.game&&!valid(r.game)){r.game=null;changed=true;continue;}
    if(!playing(r))continue;
    try{
      const g=tick(r.game,now);
      if(g!==r.game){r.game=g;changed=true;}
      // Two turns lost to the clock in a row remove an absent human, as in UNO Pro.
      const idle=Object.entries(g.timeouts??{}).find(([id,n])=>n>=2&&r.players.some(p=>p.id===id&&!p.bot));
      if(idle){remove(r,idle[0],now);changed=true;}
    }catch(e){console.error("[dos tick]",code,e.message);}
  }
  return changed;
}
export function dosRpc(fn,args,profile,isDev=false,now=Date.now()){
  const id=profile.guest_id;
  const person={id,name:profile.nickname,avatar_index:profile.avatar_index,avatar_url:profile.avatar_url,bot:false};
  if(fn==="dos_list"){
    return {rooms:[...dosRooms.values()].filter(r=>r.public).map(row),mine:[...dosRooms.values()].filter(r=>r.players.some(p=>p.id===id)).map(row)};
  }
  if(fn==="dos_create"){
    if(dosRooms.size>=500||[...dosRooms.values()].filter(r=>r.players.some(p=>p.id===id)).length>=5)fail("ROOM_LIMIT",429);
    const max=Number(args.max??4);if(!Number.isInteger(max)||max<2||max>MAX_PLAYERS)fail("INVALID_CAPACITY");
    const name=String(args.name??"").trim().replace(/\s+/g," ");if(name.length<2||name.length>32)fail("INVALID_NAME");
    let code;do{code="D"+randomBytes(3).toString("hex").toUpperCase();}while(dosRooms.has(code));
    const r={code,name,host:id,public:args.public===true,max,players:[person],game:null,rules:rulesFor(args.rules),winnersTarget:winnersFor(args.winners,max),updated:now};
    dosRooms.set(code,r);return view(r,id);
  }
  const r=dosRooms.get(cleanCode(args.code));if(!r)fail("ROOM_NOT_FOUND",404);
  if(fn==="dos_delete"){if(r.host!==id&&(!isDev||!r.public))fail("DEV_ACCESS_DENIED",403);dosRooms.delete(r.code);return null;}
  let member=r.players.find(p=>p.id===id);
  if(fn==="dos_join"){
    if(!member){
      if(playing(r)){
        if(!r.public&&!isDev)fail("GAME_STARTED",409);
        if(r.players.length>=40)fail("ROOM_FULL",409);
        person.spectator=true;
      }else if(seated(r).length>=r.max){
        if(!isDev||r.players.length>=40)fail("ROOM_FULL",409);
        person.spectator=true;
      }
      r.players.push(person);member=person;
      if(r.game?.phase==="finished")r.game=null;
    }
    r.updated=now;return view(r,id);
  }
  if(!member)fail("NOT_MEMBER",403);
  if(fn==="dos_state"){Object.assign(member,{...person,spectator:member.spectator});r.updated=now;return view(r,id);}
  if(fn==="dos_leave"){remove(r,id,now);return null;}
  if(fn==="dos_bot"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);
    if(typeof args.remove==="string")r.players=r.players.filter(p=>!(p.bot&&p.id===args.remove));
    else{
      if(seated(r).length>=r.max)fail("ROOM_FULL",409);
      r.players.push({id:"bot-"+randomBytes(8).toString("hex"),name:pickBotName(r.players.map(p=>p.name)),bot:true,hard:args.hard!==false});
    }
    r.game=null;
  }else if(fn==="dos_settings"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);
    r.rules=rulesFor(args.rules);r.game=null;
  }else if(fn==="dos_winners"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);
    if(!Number.isInteger(args.winners)||args.winners<1||args.winners>=r.max)fail("INVALID_WINNERS");
    r.winnersTarget=args.winners;
  }else if(fn==="dos_start"||fn==="dos_rematch"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);
    let seats=r.max-seated(r).length;
    for(const p of r.players.filter(p=>p.spectator)){if(seats<=0)break;p.spectator=false;seats--;}
    const contestants=seated(r);
    if(contestants.length<2)fail("NOT_ENOUGH_PLAYERS");
    r.game=beginDeal(start(contestants,r.rules,now,Math.random,r.winnersTarget??2),now);
  }else if(fn==="dos_action"){
    if(!playing(r))fail("GAME_NOT_STARTED");
    if(args.seq!==r.game.seq)fail("STALE_STATE",409);
    try{r.game=act(r.game,id,args.action,now);}catch(e){fail(e.message);}
  }else fail("UNKNOWN_FUNCTION",404);
  r.updated=now;return view(r,id);
}
