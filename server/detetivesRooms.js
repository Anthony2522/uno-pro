import {randomBytes} from "node:crypto";
import {RpcError,store} from "./game.js";
import {pickBotName} from "./botNames.js";
import {newCase,normalizeSettings,actCase,viewCase,tickCase,departCase} from "./detetives.js";
import {startTracking,recordFinished,publicStats,publicWallet} from "./onlineStats.js";
export const detectiveRooms=new Map();
export const DETECTIVE_RPC=["list","create","join","state","start","action","bot","settings","leave","delete","rematch"].map(x=>"detective_"+x);
const fail=(code,status=400)=>{throw new RpcError(code,status)};
function player(profile){return {id:profile.guest_id,name:profile.nickname,avatar_index:profile.avatar_index,avatar_url:profile.avatar_url};}
function summary(r){return {code:r.code,name:r.name,host:r.host,public:r.public,max:r.max,count:r.players.length,status:r.game&&r.game.phase!=="finished"?"playing":"waiting",players:r.players.map(p=>p.bot?p:{...p,online_stats:publicStats(store.guestsById.get(p.id)),wallet:publicWallet(store.guestsById.get(p.id))}),settings:r.settings};}
const visible=(r,id)=>({...summary(r),me:id,game:r.game?viewCase(r.game,id):null});
const requireHost=(r,id)=>{if(r.host!==id)fail("NOT_HOST",403)};
function settings(r){try{return normalizeSettings(r)}catch{fail("INVALID_SETTINGS")}}
function finish(r){recordFinished(r,store.guestsById);}
export function detectiveRpc(fn,args,profile,dev=false){
  const id=profile.guest_id;
  if(fn==="detective_list")return {rooms:[...detectiveRooms.values()].filter(r=>r.public).map(summary),mine:[...detectiveRooms.values()].filter(r=>r.players.some(p=>p.id===id)).map(summary)};
  if(fn==="detective_create"){
    if(detectiveRooms.size>=300)fail("ROOM_LIMIT",429);
    const name=typeof args.name==="string"?args.name.trim():"",max=args.max;
    if(name.length<2||name.length>32||!Number.isInteger(max)||max<3||max>8)fail("INVALID_SETTINGS");
    let code;do{code="I"+randomBytes(3).toString("hex").toUpperCase()}while(detectiveRooms.has(code));
    const r={code,name,host:id,max,public:args.public===true,players:[player(profile)],settings:settings(args.settings),game:null,updated:Date.now()};
    detectiveRooms.set(code,r);return visible(r,id);
  }
  const r=detectiveRooms.get(String(args.code??"").toUpperCase());if(!r)fail("ROOM_NOT_FOUND",404);
  const member=r.players.find(p=>p.id===id),playing=r.game&&r.game.phase!=="finished";
  if(fn==="detective_delete"){
    if(r.host!==id&&!(dev&&r.public))fail("NOT_HOST",403);detectiveRooms.delete(r.code);return null;
  }
  if(fn==="detective_join"){
    if(!member){if(playing)fail("GAME_STARTED",409);if(r.players.length>=r.max)fail("ROOM_FULL",409);r.players.push(player(profile));}
    if(dev)r.host=id;r.updated=Date.now();return visible(r,id);
  }
  if(!member)fail("NOT_MEMBER",403);
  // Polling counts as activity even when a human takes a long time to decide.
  if(fn==="detective_state"){r.updated=Date.now();return visible(r,id);}
  r.updated=Date.now();
  switch(fn){
    case "detective_start":case "detective_rematch":
      requireHost(r,id);if(playing||r.players.length<3)fail("INVALID_PLAYERS");
      r.game=newCase(r.players,r.settings);startTracking(r,"detetives",store.guestsById);break;
    case "detective_settings":requireHost(r,id);if(playing)fail("GAME_STARTED");r.settings=settings(args.settings);break;
    case "detective_bot":{
      requireHost(r,id);if(playing)fail("GAME_STARTED");
      if(args.remove)r.players=r.players.filter(p=>!p.bot||p.id!==args.remove);
      else{if(r.players.length>=r.max)fail("ROOM_FULL");r.players.push({id:"bot-"+randomBytes(8).toString("hex"),name:pickBotName(r.players.map(p=>p.name)),bot:true,hard:args.hard!==false});}break;
    }
    case "detective_action":
      if(!playing)fail("INVALID_ACTION");if(args.seq!==r.game.seq)fail("STALE_STATE",409);
      try{r.game=actCase(r.game,id,args.action)}catch(e){fail(e.message)}finish(r);break;
    case "detective_leave":
      if(playing)r.game=departCase(r.game,id);
      r.players=r.players.filter(p=>p.id!==id);
      if(r.host===id)r.host=r.players.find(p=>!p.bot)?.id??null;
      finish(r);if(!r.players.some(p=>!p.bot))detectiveRooms.delete(r.code);return null;
    default:fail("UNKNOWN_FUNCTION",404);
  }
  return visible(r,id);
}
export function sweepDetectives(now=Date.now()){
  let changed=false;
  for(const [code,r] of detectiveRooms){
    if(now-r.updated>24*60*60*1000){detectiveRooms.delete(code);changed=true;continue;}
    if(!r.game||r.game.phase==="finished")continue;
    const next=tickCase(r.game,r.players,now);
    if(next!==r.game){r.game=next;finish(r);changed=true;}
  }
  return changed;
}
