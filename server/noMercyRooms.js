import {pickBotName} from "./botNames.js";
// Authoritative No Mercy rooms. Never share the UNO Pro or DOS room maps.
import {randomBytes} from "node:crypto";
import {RpcError,store} from "./game.js";
import {publicStats,publicWallet,unoReward} from "./onlineStats.js";
import {start,beginDeal,act,tick,forfeit,publicView,rulesFor,winnersFor,MAX_PLAYERS} from "./noMercy.js";
export const mercyRooms=new Map();
export const MERCY_RPC=["mercy_list","mercy_create","mercy_join","mercy_state","mercy_bot","mercy_start","mercy_action","mercy_leave","mercy_delete","mercy_settings","mercy_winners","mercy_rematch"];
const fail=(code,status=400)=>{throw new RpcError(code,status);};
const playing=r=>r.game&&r.game.phase!=="finished";
const row=r=>({code:r.code,name:r.name,host:r.host,public:r.public,max:r.max,status:playing(r)?"playing":"waiting",players:r.players.map(p=>({...p,...(!p.bot?{online_stats:publicStats(store.guestsById.get(p.id)),wallet:publicWallet(store.guestsById.get(p.id))}:{})})),count:r.players.filter(p=>!p.spectator).length,rules:r.rules,winnersTarget:winnersFor(r.winnersTarget,r.max)});
const view=(r,id)=>{const data=row(r);return {...data,players:[...data.players,...(r.game?.players??[]).filter(p=>!data.players.some(q=>q.id===p.id))],me:id,game:r.game?publicView(r.game,id):null};};
export function recordMercyResult(r){
  const g=r.game;if(!g||g.phase!=="finished"||g.statsRecorded)return false;
  g.statsRecorded=true;
  const humanCount=g.players.filter(p=>!p.bot).length;
  const playerCount=new Set(g.ids).size;
  for(const p of g.players){
    if(p.bot)continue;
    const guest=store.guestsById.get(p.id);if(!guest)continue;
    guest.online_stats??={};const s=guest.online_stats.mercy??={played:0,wins:0};s.played++;if((g.winners?.length?g.winners:[g.winner]).includes(p.id))s.wins++;
    const rank=g.placement.indexOf(p.id)+1;
    // Reuse the UNO reward matrix and the same persisted profile wallet.
    // Forfeits are not earned placements; bots and spectators never mint rewards.
    if(g.winner&&playerCount>=2&&rank>0&&!g.rewardForfeits?.includes(p.id)){
      const reward=unoReward(rank,playerCount,humanCount),wallet=publicWallet(guest);
      guest.wallet={coins:wallet.coins+reward.coins,diamonds:wallet.diamonds+reward.diamonds};
    }
  }
  return true;
}
const touch=(r,now)=>{r.updated=now;};
function remove(r,id,now){
  if(playing(r)){
    const previous=r.game;
    r.game=forfeit(previous,id,now);
    if(r.game!==previous){
      r.game.rewardForfeits??=[];
      r.game.rewardForfeits.push(id);
    }
  }
  recordMercyResult(r);
  r.players=r.players.filter(p=>p.id!==id);
  if(!r.players.some(p=>!p.bot)){mercyRooms.delete(r.code);return;}
  if(r.host===id)r.host=r.players.find(p=>!p.bot).id;
  touch(r,now);
}
export function sweepMercy(now=Date.now()){
  let changed=false;
  for(const [code,r] of mercyRooms){
    if(now-r.updated>24*60*60*1000){mercyRooms.delete(code);changed=true;continue;}
    if(!playing(r)){if(recordMercyResult(r))changed=true;continue;}
    try{const g=tick(r.game,now);if(g!==r.game){r.game=g;changed=true;if(recordMercyResult(r))changed=true;}}
    catch(e){console.error("[mercy tick]",code,e.message);}
  }
  return changed;
}
export function mercyRpc(fn,args,profile,isDev=false,now=Date.now()){
  const id=profile.guest_id,person={id,name:profile.nickname,avatar_index:profile.avatar_index,avatar_url:profile.avatar_url,bot:false};
  if(fn==="mercy_list")return {rooms:[...mercyRooms.values()].filter(r=>r.public).map(row),mine:[...mercyRooms.values()].filter(r=>r.players.some(p=>p.id===id)).map(row)};
  if(fn==="mercy_create"){
    if(mercyRooms.size>=500||[...mercyRooms.values()].filter(r=>r.players.some(p=>p.id===id)).length>=5)fail("ROOM_LIMIT",429);
    const max=Number(args.max);if(!Number.isInteger(max)||max<2||max>MAX_PLAYERS)fail("INVALID_CAPACITY");
    const name=String(args.name??"").trim().replace(/\s+/g," ");if(name.length<2||name.length>32)fail("INVALID_NAME");
    let code;do{code="M"+randomBytes(3).toString("hex").toUpperCase();}while(mercyRooms.has(code));
    const r={code,name,host:id,public:args.public===true,max,players:[person],game:null,rules:rulesFor(args.rules),winnersTarget:winnersFor(args.winners,max),updated:now};mercyRooms.set(code,r);return view(r,id);
  }
  const r=mercyRooms.get(String(args.code??"").trim().toUpperCase());if(!r)fail("ROOM_NOT_FOUND",404);
  if(fn==="mercy_delete"){if(r.host!==id&&(!isDev||!r.public))fail("DEV_ACCESS_DENIED",403);mercyRooms.delete(r.code);return null;}
  let member=r.players.find(p=>p.id===id);
  if(fn==="mercy_join"){
    if(!member){
      if(playing(r)){
        if(!r.public&&!isDev)fail("GAME_STARTED",409);
        if(r.players.length>=40)fail("ROOM_FULL",409);
        person.spectator=true;
      }else if(r.players.filter(p=>!p.spectator).length>=r.max){
        if(!isDev||r.players.length>=40)fail("ROOM_FULL",409);person.spectator=true;
      }
      r.players.push(person);member=person;
      if(r.game?.phase==="finished"){recordMercyResult(r);r.game=null;}
    }
    if(isDev)r.host=id;
    touch(r,now);return view(r,id);
  }
  if(!member)fail("NOT_MEMBER",403);
  if(fn==="mercy_state"){Object.assign(member,person);touch(r,now);return view(r,id);}
  if(fn==="mercy_leave"){remove(r,id,now);return null;}
  if(fn==="mercy_bot"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);
    if(typeof args.remove==="string")r.players=r.players.filter(p=>!(p.bot&&p.id===args.remove));
    else{if(r.players.filter(p=>!p.spectator).length>=r.max)fail("ROOM_FULL",409);const name=pickBotName(r.players.map(p=>p.name));r.players.push({id:"mercy-bot-"+randomBytes(8).toString("hex"),name,bot:true,hard:args.hard!==false});}
    r.game=null;
  }else if(fn==="mercy_winners"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);
    if(!Number.isInteger(args.winners)||args.winners<1||args.winners>=r.max)fail("INVALID_WINNERS");
    r.winnersTarget=args.winners;
  }else if(fn==="mercy_settings"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);r.rules=rulesFor(args.rules);r.game=null;
  }else if(fn==="mercy_start"||fn==="mercy_rematch"){
    if(r.host!==id||playing(r))fail("NOT_HOST",403);
    recordMercyResult(r);
    let seats=r.max-r.players.filter(p=>!p.spectator).length;
    for(const p of r.players.filter(p=>p.spectator)){if(seats<=0)break;p.spectator=false;seats--;}
    const contestants=r.players.filter(p=>!p.spectator);if(contestants.length<2)fail("NOT_ENOUGH_PLAYERS");r.game=beginDeal(start(contestants,r.rules,now,Math.random,r.winnersTarget??1),now);
  }else if(fn==="mercy_action"){
    if(!playing(r))fail("GAME_NOT_STARTED");
    if(args.seq!==r.game.seq)fail("STALE_STATE",409);
    try{r.game=act(r.game,id,args.action,now);}catch(e){fail(e.message);}
  }else fail("UNKNOWN_FUNCTION",404);
  recordMercyResult(r);touch(r,now);return view(r,id);
}
