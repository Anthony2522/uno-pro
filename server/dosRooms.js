import {pickBotName} from "./botNames.js";
// Authoritative DOS rooms, isolated from UNO room indexes.
import {randomBytes} from "node:crypto";
import {RpcError} from "./game.js";
import {start,act,botAction,publicView} from "./dos.js";
export const dosRooms=new Map();
export const DOS_RPC=["dos_list","dos_create","dos_join","dos_state","dos_bot","dos_start","dos_action","dos_leave"];
const fail=(code,status=400)=>{throw new RpcError(code,status);};
const cleanCode=code=>String(code??"").trim().toUpperCase();
const row=r=>({code:r.code,name:r.name,host:r.host,public:r.public,max:r.max,status:r.game?"playing":"waiting",players:r.players.map(p=>({...p})),count:r.players.length});
const view=(r,id)=>({...row(r),me:id,game:r.game?publicView(r.game,id):null});
function advanceBot(r,now=Date.now()){
  if(!r.game||r.botAt>now||["finished","round-end"].includes(r.game.phase))return false;
  const bot=r.players.find(p=>p.bot&&r.game.dos[p.id]==="open")||r.players.find(p=>p.bot&&p.id===r.game.turn)||(r.game.ids.some(id=>r.game.dos[id]==="open")?r.players.find(p=>p.bot):null);
  if(!bot)return false;
  const action=botAction(r.game,bot.id,bot.hard);
  if(!action)return false;
  r.game=act(r.game,bot.id,action);r.botAt=now+1200;r.updated=now;return true;
}
export function sweepDos(now=Date.now()){
  let changed=false;
  for(const [code,r] of dosRooms){
    if(now-r.updated>24*60*60*1000){dosRooms.delete(code);changed=true;continue;}
    if(advanceBot(r,now))changed=true;
  }
  return changed;
}
export function dosRpc(fn,args,profile){
  const id=profile.guest_id;
  const person={id,name:profile.nickname,avatar_index:profile.avatar_index,avatar_url:profile.avatar_url,bot:false};
  const now=Date.now();
  if(fn==="dos_list"){
    return {rooms:[...dosRooms.values()].filter(r=>r.public&&!r.game).map(row),mine:[...dosRooms.values()].filter(r=>r.players.some(p=>p.id===id)).map(row)};
  }
  if(fn==="dos_create"){
    if(dosRooms.size>=500||[...dosRooms.values()].filter(r=>r.players.some(p=>p.id===id)).length>=5)fail("ROOM_LIMIT",429);
    const max=Number(args.max??4);if(!Number.isInteger(max)||max<2||max>4)fail("INVALID_CAPACITY");
    const name=String(args.name??"").trim();if(name.length<2||name.length>32)fail("INVALID_NAME");
    let code;do{code="D"+randomBytes(3).toString("hex").toUpperCase();}while(dosRooms.has(code));
    const r={code,name,host:id,public:args.public===true,max,players:[person],game:null,updated:now,botAt:now};
    dosRooms.set(code,r);return view(r,id);
  }
  const r=dosRooms.get(cleanCode(args.code));if(!r)fail("ROOM_NOT_FOUND",404);
  let member=r.players.find(p=>p.id===id);
  if(fn==="dos_join"){
    if(!member){
      if(r.game)fail("GAME_STARTED",409);
      if(r.players.length>=r.max)fail("ROOM_FULL",409);
      r.players.push(person);member=person;
    }
    r.updated=now;return view(r,id);
  }
  if(!member)fail("NOT_MEMBER",403);
  if(fn==="dos_state"){Object.assign(member,person);return view(r,id);}
  if(fn==="dos_leave"){
    if(r.game&&r.game.phase!=="finished")fail("GAME_IN_PROGRESS",409);
    r.players=r.players.filter(p=>p.id!==id);
    if(!r.players.some(p=>!p.bot)){dosRooms.delete(r.code);return null;}
    if(r.host===id)r.host=r.players.find(p=>!p.bot).id;r.updated=now;return null;
  }
  if(fn==="dos_bot"){
    if(r.host!==id||r.game)fail("NOT_HOST",403);
    if(typeof args.remove==="string"){r.players=r.players.filter(p=>!(p.bot&&p.id===args.remove));}
    else{
      if(r.players.length>=r.max)fail("ROOM_FULL",409);
      r.players.push({id:"bot-"+randomBytes(8).toString("hex"),name:pickBotName(r.players.map(p=>p.name)),bot:true,hard:args.hard!==false});
    }
  }else if(fn==="dos_start"){
    if(r.host!==id||r.game)fail("NOT_HOST",403);
    if(r.players.length<2)fail("NOT_ENOUGH_PLAYERS");
    r.game=start(r.players.map(p=>p.id));r.botAt=now+1200;
  }else if(fn==="dos_action"){
    if(!r.game)fail("GAME_NOT_STARTED");
    if(args.action?.type==="next"&&r.host!==id)fail("NOT_HOST",403);
    if(args.seq!==r.game.seq)fail("STALE_STATE",409);
    try{r.game=act(r.game,id,args.action);}catch(e){fail(e.message);}
    r.botAt=now+1200;
  }else fail("UNKNOWN_FUNCTION",404);
  r.updated=now;return view(r,id);
}
