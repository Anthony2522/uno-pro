import test from "node:test";
import assert from "node:assert/strict";
import {OUTSIDE,BOT_TURN_MS,restoreCaseTiming,MG_LOCATIONS,CLASSIC_LOCATIONS,defaultSettings,newCase,normalizeSettings,actCase,viewCase,currentPlayer,tickCase,departCase} from "../server/detetives.js";
import {detectiveRooms,detectiveRpc,sweepDetectives} from "../server/detetivesRooms.js";
import {serializeState,hydrateState} from "../server/persistence.js";
const players=[{id:"a",name:"A"},{id:"b",name:"B"},{id:"c",name:"C"}];
const fixed=()=>0.99;
const move=(g,site,now=100,rng=fixed)=>actCase(g,currentPlayer(g),{type:"move",location:site},now,rng);
const guess=(g,suspect=0,weapon=0,now=200,rng=()=>0)=>actCase(g,currentPlayer(g),{type:"guess",suspect,weapon},now,rng);
const roundNext=(g,id)=>{
  while(currentPlayer(g)!==id){
    if(g.positions[currentPlayer(g)]===OUTSIDE)g=move(g,0);
    g=actCase(g,currentPlayer(g),{type:"pass"},300);
  }
  return g;
};
test("8 suspects, 8 weapons, adjustable 8–11 locations; Minas list exactly as requested",()=>{
 assert.deepEqual(MG_LOCATIONS,["Pedro Leopoldo","Parque Guanabara","Lagoa da Pampulha","Zoológico","Inhotim","IF","UFMG","Centro","Contagem","Lagoa Santa","São Benedito"]);
 assert.equal(CLASSIC_LOCATIONS.length,11);
 const s=defaultSettings();assert.equal(s.suspects.length,8);assert.equal(s.weapons.length,8);
 assert.deepEqual(normalizeSettings({...s,theme:"mg",locations:MG_LOCATIONS.slice(0,8)}).locations,MG_LOCATIONS.slice(0,8));
 assert.throws(()=>normalizeSettings({...s,locations:s.locations.slice(0,7)}));
 assert.throws(()=>normalizeSettings({...s,suspects:s.suspects.slice(0,7)}));
 assert.throws(()=>normalizeSettings({...s,weapons:Array(8).fill("x")}));
});
test("all players start outside and cannot stay, guess, or pass until entering",()=>{
 const g=newCase(players,defaultSettings(),10,fixed),id=currentPlayer(g);
 assert.deepEqual(Object.values(g.positions),[OUTSIDE,OUTSIDE,OUTSIDE]);
 for(const action of [{type:"stay"},{type:"pass"},{type:"guess",suspect:0,weapon:0}]){
   assert.throws(()=>actCase(g,id,action),/INVALID_ACTION/);
 }
 assert.throws(()=>move(g,OUTSIDE),/INVALID_ACTION/);
});
test("die 1 or 2 skips turn even at entrance; protected next move never rolls",()=>{
 for(const rng of [()=>0,()=>0.2]){
  let g=newCase(players,defaultSettings(),100,fixed),id=currentPlayer(g);
  g=move(g,3,101,rng);
  assert.equal(g.positions[id],OUTSIDE);assert.equal(g.protection[id],true);assert.equal(g.last.type,"blocked");assert.notEqual(currentPlayer(g),id);
  assert.equal(g.history.length,0);
  g=roundNext(g,id);
  g=move(g,3,103,()=>{throw Error("must not roll");});
  assert.equal(g.phase,"investigate");assert.equal(g.last.die,null);assert.equal(g.positions[id],3);assert.equal(g.protection[id],false);
  g=guess(g,0,0,104);assert.equal(g.dossiers[id].length,1);
  g=roundNext(g,id);
  g=guess(g,1,1,106,()=>0);
  assert.equal(g.positions[id],3);assert.equal(g.history.at(-1).location,3);
 }
});
test("successful die results 3–6 change location and permit guessing",()=>{
 for(const rng of [()=>.35,()=>.51,()=>.70,()=>.99]){
  let g=newCase(players,defaultSettings(),10,fixed);const id=currentPlayer(g);
  g=move(g,5,11,rng);assert.equal(g.positions[id],5);assert.equal(g.phase,"investigate");assert.ok(g.last.die>=3);assert.equal(currentPlayer(g),id);
  assert.equal(g.history.length,0);
 }
});
test("one public guess has suspect, weapon, actual location; private clues and secret never leak",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);const id=currentPlayer(g);
 g=move(g,2,11);assert.throws(()=>actCase(g,id,{type:"guess",suspect:0,weapon:0,location:1}),/INVALID_ACTION/);
 for(const action of [{type:"guess",suspect:8,weapon:0},{type:"guess",suspect:0,weapon:-1},{type:"accuse",suspect:g.culprit}])assert.throws(()=>actCase(g,id,action),/INVALID_ACTION/);
 g=guess(g,0,0,12);
 const me=viewCase(g,id),other=viewCase(g,currentPlayer(g));
 assert.equal(me.dossier.length,1);assert.equal(me.dossier[0].kind,"exclusion");assert.equal(other.dossier.length,0);
 assert.equal(other.history.length,1);assert.deepEqual(other.history[0],{id,name:"A",type:"guess",suspect:0,weapon:0,location:2,round:1,correct:false,seq:2});
 for(const k of ["culprit","weaponSolution","locationSolution","solution","solutionWeapon","solutionLocation","dossiers","botIds","playerNames"])assert.ok(!(k in other),k);
 assert.throws(()=>actCase(g,id,{type:"guess",suspect:0,weapon:0}),/NOT_YOUR_TURN/);
 g=departCase(g,id,15);assert.equal(g.history[0].name,"A");
});
test("case requires the exact triple; wrong guesses never exclude the correct answer or repeat clues",()=>{
 let g=newCase(players,defaultSettings(),10,fixed),id=currentPlayer(g);
 // Actual site is not player-selected inside the guess payload.
 g=move(g,g.locationSolution,11);
 const wrong=(g.culprit+1)%8,wrongWeapon=(g.weaponSolution+1)%8;
 g=guess(g,wrong,g.weaponSolution,12);
 assert.equal(g.history.at(-1).correct,false);
 assert.deepEqual(g.dossiers[id].map(e=>[e.category,e.index]),[["suspect",wrong]]);
 g=roundNext(g,id);g=guess(g,wrong,g.weaponSolution,20);
 assert.equal(g.dossiers[id].length,1);
 g=roundNext(g,id);g=guess(g,g.culprit,wrongWeapon,21);
 assert.deepEqual(g.dossiers[id].map(e=>[e.category,e.index]),[["suspect",wrong],["weapon",wrongWeapon]]);
 g=roundNext(g,id);g=guess(g,g.culprit,g.weaponSolution,22);
 assert.equal(g.phase,"finished");assert.equal(g.winner,id);assert.equal(g.history.at(-1).correct,true);
 const view=viewCase(g,id);assert.equal(view.solution,g.culprit);assert.equal(view.solutionWeapon,g.weaponSolution);assert.equal(view.solutionLocation,g.locationSolution);assert.equal(g.deadline,null);
});
test("the correct suspect and weapon at the wrong location cannot win",()=>{
 let g=newCase(players,defaultSettings(),10,fixed),id=currentPlayer(g);
 g=move(g,(g.locationSolution+1)%g.settings.locations.length);
 g=guess(g,g.culprit,g.weaponSolution);
 assert.notEqual(g.phase,"finished");assert.equal(g.dossiers[id][0].category,"location");
 assert.notEqual(g.dossiers[id][0].index,g.locationSolution);
});
test("humans never expire outside, while moving, or while guessing even hours later",()=>{
 let g=newCase(players,defaultSettings(),100,fixed);
 const id=currentPlayer(g),later=100+48*60*60*1000;
 assert.equal(g.deadline,null);assert.equal(g.botAt,null);assert.equal(viewCase(g,id).deadline,null);
 assert.strictEqual(tickCase(g,players,later),g);
 g=move(g,0,later);
 assert.equal(g.deadline,null);assert.equal(g.botAt,null);assert.strictEqual(tickCase(g,players,later+600000),g);
 g=guess(g,0,0,later+600001);
 assert.equal(g.dossiers[id].length,1);assert.notEqual(currentPlayer(g),id);assert.equal(g.deadline,null);
});
test("bot gets one 10-second budget, moves and guesses sooner, then hands an untimed turn to human",()=>{
 const mixed=[{...players[0],bot:true,hard:true},players[1],players[2]];
 let g=newCase(mixed,defaultSettings(),100,fixed);
 const id=currentPlayer(g),deadline=100+BOT_TURN_MS;
 assert.equal(id,"a");assert.equal(g.deadline,deadline);assert.equal(viewCase(g,"b").deadline,deadline);
 assert.strictEqual(tickCase(g,mixed,g.botAt-1,fixed),g);
 g=tickCase(g,mixed,g.botAt,()=>.5);
 assert.equal(g.phase,"investigate");assert.equal(g.deadline,deadline);assert.ok(g.botAt<deadline);
 g=tickCase(g,mixed,g.botAt,()=>.5);
 assert.equal(g.last.type,"guess");assert.equal(g.dossiers[id].length,1);assert.equal(currentPlayer(g),"b");
 assert.equal(g.deadline,null);assert.equal(g.botAt,null);assert.equal(viewCase(g,"b").deadline,null);
 assert.strictEqual(tickCase(g,mixed,deadline+600000,fixed),g);
});
test("delayed bot ticks complete a whole turn without restarting the deadline; failed dice ends early",()=>{
 const mixed=[{...players[0],bot:true,hard:true},players[1],players[2]];
 let g=newCase(mixed,defaultSettings(),100,fixed);
 const id=currentPlayer(g);g=tickCase(g,mixed,g.deadline,()=>.5);
 assert.equal(g.dossiers[id].length,1);assert.equal(currentPlayer(g),"b");assert.equal(g.deadline,null);
 g=newCase(mixed,defaultSettings(),100,fixed);g=tickCase(g,mixed,g.botAt,()=>0);
 assert.equal(g.last.type,"blocked");assert.equal(currentPlayer(g),"b");assert.equal(g.deadline,null);assert.equal(g.positions[id],OUTSIDE);
});
test("legacy saves keep positions, alibis and current turn; migrate only the new secrets and history",()=>{
 const mixed=[players[0],{...players[1],bot:true},players[2]];
 let g=newCase(mixed,defaultSettings(),100,fixed);g=move(g,2,200);
 delete g.caseVersion;delete g.weaponSolution;delete g.locationSolution;delete g.playerNames;delete g.botIds;
 g.deadline=300;g.botAt=250;g.dossiers.a=[{kind:"witness",location:2,index:0}];g.history=[{id:"a",type:"move",location:2}];
 const restored=restoreCaseTiming(g,mixed,500000);
 assert.equal(restored.phase,"investigate");assert.equal(restored.seq,g.seq);assert.equal(restored.deadline,null);
 assert.deepEqual(restored.positions,g.positions);assert.deepEqual(restored.dossiers,g.dossiers);assert.equal(restored.history.length,0);
 assert.ok(restored.weaponSolution>=0&&restored.weaponSolution<8);assert.ok(restored.locationSolution>=0&&restored.locationSolution<11);
 assert.strictEqual(tickCase(restored,mixed,1000000),restored);
 g=guess(restored,0,0,1000001);
 assert.equal(currentPlayer(g),"b");delete g.botIds;g.deadline=300;g.botAt=250;
 const bot=restoreCaseTiming(g,mixed,1000002);assert.equal(bot.deadline,1000002+BOT_TURN_MS);assert.deepEqual(bot.dossiers,g.dossiers);
});
test("online human polling and state sweeps do not advance a human turn",()=>{
 detectiveRooms.clear();
 const a={guest_id:"a",nickname:"A"},b={guest_id:"b",nickname:"B"},c={guest_id:"c",nickname:"C"};
 const room=detectiveRpc("detective_create",{name:"Sem relógio",max:3,public:false,settings:defaultSettings()},a),code=room.code;
 detectiveRpc("detective_join",{code},b);detectiveRpc("detective_join",{code},c);detectiveRpc("detective_start",{code},a);
 const live=detectiveRooms.get(code),before=live.game;
 assert.equal(viewCase(before,"a").deadline,null);
 assert.equal(sweepDetectives(Date.now()+600000),false);assert.strictEqual(live.game,before);
 live.updated=0;detectiveRpc("detective_state",{code},a);
 assert.ok(live.updated>0);assert.strictEqual(live.game,before);
 detectiveRooms.clear();
});
test("bots deduce all three elements and leave does not trap a turn",()=>{
 const bots=players.map(p=>({...p,bot:true,hard:true}));let g=newCase(bots,defaultSettings(),0,fixed);
 let seed=123456;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let t=1;t<=1000&&g.phase!=="finished";t++)g=tickCase(g,bots,t*1000,rng);
 assert.equal(g.phase,"finished");assert.equal(g.history.at(-1).correct,true);assert.ok(g.history.every(e=>e.type==="guess"));
 let g2=newCase(players,defaultSettings(),0,fixed),a=currentPlayer(g2);g2=departCase(g2,a,1);assert.notEqual(currentPlayer(g2),a);
});
test("online rooms enforce host and membership, settings, maximum players and persist",()=>{
 detectiveRooms.clear();
 const a={guest_id:"a",nickname:"A"},b={guest_id:"b",nickname:"B"};
 let room=detectiveRpc("detective_create",{name:"Teste",max:3,public:true,settings:defaultSettings()},a);
 const code=room.code;assert.match(code,/^I[A-F0-9]{6}$/);
 assert.throws(()=>detectiveRpc("detective_state",{code},b),/NOT_MEMBER/);
 assert.throws(()=>detectiveRpc("detective_start",{code},a),/INVALID_PLAYERS/);
 detectiveRpc("detective_join",{code},b);
 assert.throws(()=>detectiveRpc("detective_bot",{code},b),/NOT_HOST/);
 detectiveRpc("detective_bot",{code,hard:true},a);
 room=detectiveRpc("detective_start",{code},a);assert.equal(room.game.ids.length,3);assert.ok(Object.values(room.game.positions).every(pos=>pos===OUTSIDE));
 assert.throws(()=>detectiveRpc("detective_settings",{code,settings:defaultSettings()},a),/GAME_STARTED/);
 const snap=serializeState();detectiveRooms.clear();hydrateState(snap);assert.ok(detectiveRooms.has(code));
 detectiveRooms.clear();
});
test("HTTP path resolves the original game and authenticates online invite and state",async()=>{
 const {createServer}=await import("../server.js");
 const server=createServer();await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const base="http://127.0.0.1:"+server.address().port;
 const call=async(fn,args,status=200)=>{const r=await fetch(base+"/api/rpc/"+fn,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(args)});const j=await r.json();assert.equal(r.status,status,JSON.stringify(j));return j.data};
 try{
  const page=await fetch(base+"/detetives");assert.equal(page.status,200);assert.match(await page.text(),/Detetives — UNO Universe/);
  const a=await call("register_guest",{p_nickname:"Detetive A"}),b=await call("register_guest",{p_nickname:"Detetive B"});
  const c=await call("detective_create",{p_token:a.token,name:"HTTP Detetives",max:3,public:false,settings:defaultSettings()});
  assert.equal((await call("detective_list",{p_token:b.token})).rooms.some(r=>r.code===c.code),false);
  await call("detective_state",{p_token:b.token,code:c.code},403);
  await call("detective_join",{p_token:b.token,code:c.code});
  await call("detective_bot",{p_token:a.token,code:c.code,hard:true});
  const game=await call("detective_start",{p_token:a.token,code:c.code});
  assert.equal(game.game.ids.length,3);assert.ok(!("culprit" in game.game));assert.ok(!("weaponSolution" in game.game));assert.ok(!("locationSolution" in game.game));
  assert.equal((await call("detective_state",{p_token:b.token,code:c.code})).game.dossier.length,0);
  await call("detective_delete",{p_token:a.token,code:c.code});
 }finally{await new Promise(resolve=>server.close(resolve))}
});
