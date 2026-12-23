import test from "node:test";
import assert from "node:assert/strict";
import {OUTSIDE,BOT_TURN_MS,restoreCaseTiming,MG_LOCATIONS,CLASSIC_LOCATIONS,defaultSettings,newCase,normalizeSettings,actCase,viewCase,currentPlayer,tickCase,departCase} from "../server/detetives.js";
import {detectiveRooms,detectiveRpc,sweepDetectives} from "../server/detetivesRooms.js";
import {serializeState,hydrateState} from "../server/persistence.js";
const players=[{id:"a",name:"A"},{id:"b",name:"B"},{id:"c",name:"C"}];
const fixed=()=>0.99;
const move=(g,site,now=100,rng=fixed)=>actCase(g,currentPlayer(g),{type:"move",location:site},now,rng);
const guess=(g,suspect=0,weapon=0,now=200,rng=()=>0)=>actCase(g,currentPlayer(g),{type:"guess",suspect,weapon},now,rng);
const final=(g,suspect=g.culprit,weapon=g.weaponSolution,now=200)=>actCase(g,currentPlayer(g),{type:"final",suspect,weapon},now);
const settle=g=>{
 while(g.phase==="refute"){
  const id=currentPlayer(g),options=viewCase(g,id).responseOptions;
  g=options.length?actCase(g,id,{type:"show",card:options[0]},Math.max(g.responseAt??0,300)):tickCase(g,players,g.responseAt,fixed);
 }
 return g;
};
const roundNext=(g,id)=>{
  g=settle(g);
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
 for(const action of [{type:"stay"},{type:"pass"},{type:"guess",suspect:0,weapon:0},{type:"final",suspect:0,weapon:0}]){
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
  g=settle(guess(g,0,0,104));assert.equal(g.history.length,1);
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
test("all categories enter one shuffled deck, equal hands and public remainders, no solution leakage",()=>{
 const key=c=>c.category+":"+c.index;
 let seed=123;const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(let n=3;n<=8;n++)for(let l=8;l<=11;l++){
  const pts=Array.from({length:n},(_,i)=>({id:"p"+i,name:"P"+i}));
  const settings={...defaultSettings(),locations:CLASSIC_LOCATIONS.slice(0,l)};
  const g=newCase(pts,settings,10,rng),total=16+l-3;
  const deck=[...Object.values(g.hands).flat(),...g.publicCards];
  assert.equal(deck.length,total);assert.equal(new Set(deck.map(key)).size,total);
  for(const c of [{category:"suspect",index:g.culprit},{category:"weapon",index:g.weaponSolution},{category:"location",index:g.locationSolution}])assert.ok(!deck.some(x=>key(x)===key(c)));
  assert.equal(g.publicCards.length,total%n);
  for(const p of pts){
   const v=viewCase(g,p.id);assert.equal(v.hand.length,Math.floor(total/n));assert.deepEqual(v.hand,g.hands[p.id]);assert.deepEqual(v.publicCards,g.publicCards);
   for(const k of ["culprit","weaponSolution","locationSolution","hands","reveals","solution","solutionWeapon","solutionLocation","dossiers","botIds","playerNames"])assert.ok(!(k in v),k);
   assert.deepEqual(v.shownCards,[]);assert.deepEqual(v.responseOptions,[]);
  }
 }
});
test("first matching player to the left must confirm even a single card; no other hand leaked",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);const id=currentPlayer(g);
 g=move(g,2,11);assert.throws(()=>actCase(g,id,{type:"guess",suspect:0,weapon:0,location:1}),/INVALID_ACTION/);
 for(const action of [{type:"guess",suspect:8,weapon:0},{type:"guess",suspect:0,weapon:-1},{type:"accuse",suspect:g.culprit}])assert.throws(()=>actCase(g,id,action),/INVALID_ACTION/);
 g=guess(g,0,1,12);
 assert.equal(g.history.length,1);assert.equal(g.history[0].location,2);
 assert.equal(g.history[0].responder,"b");assert.equal(g.history[0].response,"pending");
 assert.equal(g.phase,"refute");assert.equal(g.deadline,null);assert.equal(g.responseAt,null);
 assert.equal(viewCase(g,"b").responseOptions.length,1);
 assert.strictEqual(tickCase(g,players,99999999),g);
 assert.throws(()=>actCase(g,"b",{type:"pass"}),/INVALID_ACTION/);
 g=settle(g);
 assert.equal(g.history[0].response,"shown");
 const me=viewCase(g,id),other=viewCase(g,"c");
 assert.deepEqual(me.shownCards,[{guessSeq:2,from:"b",fromName:"B",to:"a",card:{category:"weapon",index:1},round:1}]);assert.deepEqual(other.shownCards,[]);
 assert.deepEqual(other.history[0],{id,name:"A",type:"guess",suspect:0,weapon:1,location:2,round:1,correct:false,seq:2,response:"shown",responder:"b",checks:[{id:"b",name:"B",status:"shown"}]});
 assert.throws(()=>actCase(g,id,{type:"guess",suspect:0,weapon:0}),/NOT_YOUR_TURN/);
 g=departCase(g,id,15);assert.equal(g.history[0].name,"A");
});
test("leftward search skips players without matching cards and wraps past the final seat",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);
 g=move(g,2);g=guess(g,g.culprit,g.weaponSolution);
 assert.equal(currentPlayer(g),"b");assert.deepEqual(g.history[0].checks,[{id:"b",name:"B",status:"thinking"}]);assert.equal(g.deadline,null);
 assert.deepEqual(viewCase(g,"b").responseOptions,[]);assert.equal(viewCase(g,"a").responseAt,undefined);
 assert.strictEqual(tickCase(g,players,g.responseAt-1),g);
 g=tickCase(g,players,g.responseAt);assert.equal(currentPlayer(g),"c");
 assert.deepEqual(g.history[0].checks,[{id:"b",name:"B",status:"none"},{id:"c",name:"C",status:"thinking"}]);
 g=settle(g);
 assert.equal(g.history[0].responder,"c");assert.equal(g.history[0].response,"shown");
 assert.deepEqual(viewCase(g,"a").shownCards[0].card,{category:"location",index:2});
 // Guesser is now the last seat; first seat has the matching suspect.
 g=roundNext(g,"c");g=move(g,2);g=settle(guess(g,0,g.weaponSolution));
 assert.equal(g.history.at(-1).responder,"a");assert.equal(g.history.at(-1).response,"shown");
});
test("multiple matches require the first responder to choose exactly one, no human clock",()=>{
 // Fixture: alternate hand arrangement gives B weapon 0 and location 1.
 // Use an independently controlled valid deck to exercise multiple options.
 let h=newCase(players,defaultSettings(),10,fixed);
 const aCard=h.hands.a.find(c=>c.category==="weapon"&&c.index===0),bCard=h.hands.b.find(c=>c.category==="weapon"&&c.index===1);
 h.hands.a=h.hands.a.map(c=>c===aCard?bCard:c);h.hands.b=h.hands.b.map(c=>c===bCard?aCard:c);
 // Now B holds weapon 0 and location 1 (the latter originally in B).
 h=move(h,1);h=guess(h,0,0);
 assert.equal(h.phase,"refute");assert.equal(currentPlayer(h),"b");assert.equal(h.deadline,null);
 const options=viewCase(h,"b").responseOptions;assert.equal(options.length,2);assert.deepEqual(viewCase(h,"a").responseOptions,[]);assert.deepEqual(viewCase(h,"c").responseOptions,[]);
 assert.strictEqual(tickCase(h,players,99999999),h);
 assert.throws(()=>actCase(h,"a",{type:"show",card:options[0]}),/NOT_YOUR_TURN/);
 assert.throws(()=>actCase(h,"b",{type:"pass"}),/INVALID_ACTION/);
 assert.throws(()=>actCase(h,"b",{type:"show",card:{category:"suspect",index:7}}),/INVALID_ACTION/);
 h=actCase(h,"b",{type:"show",card:options[1]});assert.equal(h.phase,"move");assert.equal(currentPlayer(h),"b");
 assert.equal(viewCase(h,"a").shownCards.length,1);assert.deepEqual(viewCase(h,"a").shownCards[0].card,options[1]);assert.deepEqual(viewCase(h,"c").shownCards,[]);
});
test("bot responder shows one quickly and gives the next human an untimed turn",()=>{
 const mixed=[players[0],{...players[1],bot:true},players[2]];
 let g=newCase(mixed,defaultSettings(),10,fixed);g=move(g,1);g=guess(g,0,1,200);
 assert.equal(g.phase,"refute");assert.equal(currentPlayer(g),"b");
 assert.ok(g.botAt<=200+BOT_TURN_MS);assert.strictEqual(tickCase(g,mixed,g.botAt-1,fixed),g);
 const options=viewCase(g,"b").responseOptions;
 g=tickCase(g,mixed,g.botAt,fixed);assert.equal(g.phase,"move");assert.equal(g.reveals.length,1);
 assert.ok(options.some(c=>JSON.stringify(c)===JSON.stringify(g.reveals[0].card)));
 assert.equal(currentPlayer(g),"b");
});
test("public remainders do not count as another player's response; departure makes hand public and rechecks response",()=>{
 const setting={...defaultSettings(),locations:CLASSIC_LOCATIONS.slice(0,10)};
 let g=newCase(players,setting,10,fixed);
 assert.equal(g.publicCards.length,2);
 const remainder=g.publicCards[0];assert.equal(remainder.category,"location");
 g=move(g,remainder.index);g=settle(guess(g,g.culprit,g.weaponSolution));
 assert.equal(g.history.at(-1).response,"none");assert.equal(g.reveals.length,0);
 g=newCase(players,defaultSettings(),10,fixed);g=move(g,1);g=guess(g,0,1);
 assert.equal(g.phase,"refute");const cards=g.hands.b;
 g=settle(departCase(g,"b"));assert.equal(g.phase,"move");assert.equal(currentPlayer(g),"c");assert.deepEqual(g.publicCards,cards);assert.equal(g.history.at(-1).response,"none");
});
test("investigation guesses never win; only an explicit exact final guess wins",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);
 g=move(g,g.locationSolution);g=settle(guess(g,0,0));
 assert.equal(g.history.at(-1).response,"none");assert.equal(g.history.at(-1).correct,false);
 assert.equal(g.phase,"move");assert.equal(g.reveals.length,0);
 g=roundNext(g,"a");g=settle(guess(g,g.culprit,g.weaponSolution));
 assert.equal(g.phase,"move");assert.equal(g.winner,null);assert.equal(g.history.at(-1).correct,false);
 g=roundNext(g,"a");g=final(g);
 assert.equal(g.phase,"finished");assert.equal(g.winner,"a");assert.equal(g.history.at(-1).correct,true);
 const v=viewCase(g,"a");assert.equal(v.solution,g.culprit);assert.equal(v.solutionWeapon,g.weaponSolution);assert.equal(v.solutionLocation,g.locationSolution);
});
test("final uses actual location, rejects spoofed location, and eliminates only the wrong guesser",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);g=move(g,(g.locationSolution+1)%g.settings.locations.length);
 assert.throws(()=>actCase(g,"a",{type:"final",suspect:g.culprit,weapon:g.weaponSolution,location:g.locationSolution}),/INVALID_ACTION/);
 const before=JSON.parse(JSON.stringify(g));
 g=final(g);assert.notEqual(g.phase,"finished");assert.equal(g.history.at(-1).correct,false);assert.equal(g.history.at(-1).final,true);
 assert.deepEqual(g.eliminated,["a"]);assert.equal(currentPlayer(g),"b");assert.equal(g.winner,null);
 assert.deepEqual(g.hands,before.hands);assert.deepEqual(g.publicCards,before.publicCards);
 assert.equal(viewCase(g,"a").solution,undefined);assert.equal(viewCase(g,"b").solution,undefined);
 assert.throws(()=>actCase(g,"a",{type:"pass"}),/NOT_YOUR_TURN/);
 g=move(g,0);g=actCase(g,"b",{type:"pass"});g=move(g,0);g=actCase(g,"c",{type:"pass"});assert.equal(currentPlayer(g),"b");
});
test("humans never expire outside, while moving, or while guessing even hours later",()=>{
 let g=newCase(players,defaultSettings(),100,fixed);
 const id=currentPlayer(g),later=100+48*60*60*1000;
 assert.equal(g.deadline,null);assert.equal(g.botAt,null);assert.equal(viewCase(g,id).deadline,null);
 assert.strictEqual(tickCase(g,players,later),g);
 g=move(g,0,later);
 assert.equal(g.deadline,null);assert.equal(g.botAt,null);assert.strictEqual(tickCase(g,players,later+600000),g);
 g=guess(g,0,0,later+600001);
 assert.equal(g.history.length,1);assert.notEqual(currentPlayer(g),id);assert.equal(g.deadline,null);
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
 assert.equal(g.last.type,"guess");assert.equal(g.history.length,1);assert.equal(currentPlayer(g),"b");
 assert.equal(g.deadline,null);assert.equal(g.botAt,null);assert.equal(viewCase(g,"b").deadline,null);
 if(g.responseAt!==null){g=tickCase(g,mixed,g.responseAt,fixed);}
 if(g.phase==="refute"&&viewCase(g,currentPlayer(g)).responseOptions.length)assert.strictEqual(tickCase(g,mixed,deadline+600000,fixed),g);
});
test("delayed bot ticks complete a whole turn without restarting the deadline; failed dice ends early",()=>{
 const mixed=[{...players[0],bot:true,hard:true},players[1],players[2]];
 let g=newCase(mixed,defaultSettings(),100,fixed);
 const id=currentPlayer(g);g=tickCase(g,mixed,g.deadline,()=>.5);
 assert.equal(g.history.length,1);assert.equal(currentPlayer(g),"b");assert.equal(g.deadline,null);
 g=newCase(mixed,defaultSettings(),100,fixed);g=tickCase(g,mixed,g.botAt,()=>0);
 assert.equal(g.last.type,"blocked");assert.equal(currentPlayer(g),"b");assert.equal(g.deadline,null);assert.equal(g.positions[id],OUTSIDE);
});
test("legacy saves preserve positions and turn, replacing old clues with dealt cards",()=>{
 const mixed=[players[0],{...players[1],bot:true},players[2]];
 let g=newCase(mixed,defaultSettings(),100,fixed);g=move(g,2,200);
 delete g.caseVersion;delete g.weaponSolution;delete g.locationSolution;delete g.playerNames;delete g.botIds;
 g.deadline=300;g.botAt=250;g.dossiers={a:[{kind:"witness",location:2,index:0}],b:[],c:[]};g.history=[{id:"a",type:"move",location:2}];
 const restored=restoreCaseTiming(g,mixed,500000);
 assert.equal(restored.phase,"investigate");assert.equal(restored.seq,g.seq);assert.equal(restored.deadline,null);
 assert.deepEqual(restored.positions,g.positions);assert.ok(!("dossiers" in restored));assert.equal(restored.hands.a.length,8);assert.equal(restored.history.length,0);
 assert.ok(restored.weaponSolution>=0&&restored.weaponSolution<8);assert.ok(restored.locationSolution>=0&&restored.locationSolution<11);
 assert.strictEqual(tickCase(restored,mixed,1000000),restored);
 g=settle(guess(restored,0,0,1000001));
 assert.equal(currentPlayer(g),"b");delete g.botIds;g.deadline=300;g.botAt=250;
 const bot=restoreCaseTiming(g,mixed,1000002);assert.equal(bot.deadline,1000002+BOT_TURN_MS);assert.deepEqual(bot.hands,g.hands);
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
 for(let t=1;t<=4000&&g.phase!=="finished";t++)g=tickCase(g,bots,t*1000,rng);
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
  assert.equal((await call("detective_state",{p_token:b.token,code:c.code})).game.hand.length,8);
  await call("detective_delete",{p_token:a.token,code:c.code});
 }finally{await new Promise(resolve=>server.close(resolve))}
});

test("dice animation payload is the actual public roll, persistent across actions and excluded from history",()=>{
 for(let value=1;value<=6;value++){
  let g=newCase(players,defaultSettings(),10,fixed),id=currentPlayer(g);
  g=move(g,4,11,()=> (value-.5)/6);
  const event={seq:g.seq,id,name:"A",value,from:OUTSIDE,target:4,success:value>2};
  assert.deepEqual(g.diceRoll,event);assert.deepEqual(viewCase(g,"b").diceRoll,event);
  assert.equal(g.history.length,0);
  if(value>2){
   g=actCase(g,id,{type:"pass"},12);assert.deepEqual(g.diceRoll,event);
  }else{
   g=roundNext(g,id);
   const last=g.diceRoll;
   g=move(g,4,14,()=>{throw Error("protected movement must not roll")});
   assert.deepEqual(g.diceRoll,last);assert.equal(g.last.die,null);
  }
 }
});

test("all nonmatching seats remain observable until nobody can answer, even an exact ordinary guess",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);g=move(g,g.locationSolution);g=guess(g,g.culprit,g.weaponSolution);
 assert.equal(g.phase,"refute");assert.equal(g.history.at(-1).correct,false);
 assert.equal(viewCase(g,"a").solution,undefined);
 const first=g.responseAt;g=tickCase(g,players,first);assert.equal(currentPlayer(g),"c");
 assert.deepEqual(g.history.at(-1).checks.map(c=>[c.id,c.status]),[["b","none"],["c","thinking"]]);
 assert.ok(g.responseAt>first);g=tickCase(g,players,g.responseAt);
 assert.equal(g.phase,"move");assert.equal(g.winner,null);assert.equal(g.history.at(-1).response,"none");assert.equal(g.history.at(-1).correct,false);
 assert.deepEqual(g.history.at(-1).checks.map(c=>[c.id,c.status]),[["b","none"],["c","none"]]);
});
test("an eliminated investigator's hand can refute automatically without taking another turn",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);
 g=move(g,0);g=final(g,0,0);assert.deepEqual(g.eliminated,["a"]);
 // A has a known suspect; C's investigation should consult A first.
 g=move(g,0);g=actCase(g,"b",{type:"pass"});g=move(g,0);
 const card=g.hands.a.find(c=>c.category==="suspect");
 g=guess(g,card.index,0);assert.equal(g.phase,"refute");assert.equal(currentPlayer(g),"a");
 assert.deepEqual(viewCase(g,"a").responseOptions,[]);assert.equal(g.deadline,null);
 assert.throws(()=>actCase(g,"a",{type:"show",card}),/NOT_YOUR_TURN/);
 const when=g.responseAt;g=tickCase(g,players,when,()=>0);
 assert.equal(g.history.at(-1).response,"shown");assert.equal(g.reveals.at(-1).from,"a");
 assert.equal(g.reveals.at(-1).to,"c");assert.equal(currentPlayer(g),"b");
 assert.deepEqual(viewCase(g,"b").shownCards,[]);
});
test("a wrong final is private as to the solution, and the last survivor wins without revealing the crime",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);g=move(g,0);g=final(g,0,0);
 g=move(g,0);g=final(g,0,0);assert.equal(g.phase,"finished");assert.equal(g.winner,"c");
 assert.equal(g.wonByElimination,true);assert.deepEqual(g.placement,["c","b","a"]);
 for(const id of g.ids){const v=viewCase(g,id);assert.equal(v.solution,undefined);assert.equal(v.solutionLocation,undefined);assert.equal(v.solutionWeapon,undefined)}
});
test("a correct final ends the case but never exposes the answer in an eliminated player's view",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);g=move(g,0);g=final(g,0,0);
 g=move(g,g.locationSolution);g=final(g);
 assert.equal(g.winner,"b");assert.deepEqual(g.placement,["b","c","a"]);
 assert.equal(viewCase(g,"b").solution,g.culprit);
 const lost=viewCase(g,"a");assert.equal(lost.solution,undefined);
 for(const e of [lost.last,lost.history.at(-1)])for(const field of ["suspect","weapon","location"])assert.equal(e[field],undefined);
});
test("existing v3 saves adopt the final guess rules without changing a single existing card, clue, turn or solution",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);g=move(g,2);g=settle(guess(g,0,1));
 g=roundNext(g,"a");g=guess(g,0,2);
 delete g.eliminated;const serialized=JSON.parse(JSON.stringify(g));
 const restored=restoreCaseTiming(serialized,players,9000);
 assert.deepEqual(restored,{...serialized,eliminated:[]});
 const room={code:"IPRESER",players,game:serialized};detectiveRooms.set(room.code,room);
 const snap=JSON.parse(JSON.stringify(serializeState()));detectiveRooms.clear();hydrateState(snap);
 assert.deepEqual(detectiveRooms.get(room.code).game,restored);detectiveRooms.clear();
});
test("private clues survive subsequent guesses and persist with sender identity; old pending games migrate",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);g=move(g,2);g=guess(g,0,1);
 delete g.history.at(-1).checks;delete g.last.checks;delete g.responseAt;
 g=restoreCaseTiming(g,players,500);
 assert.deepEqual(g.history.at(-1).checks,[{id:"b",name:"B",status:"thinking"}]);
 g=settle(g);g=roundNext(g,"a");g=settle(guess(g,0,2));
 const stored=JSON.parse(JSON.stringify(g));
 const clues=viewCase(stored,"a").shownCards;
 assert.equal(clues.length,2);assert.equal(clues[0].fromName,"B");assert.equal(clues[1].fromName,"B");
 assert.ok(clues[1].guessSeq>clues[0].guessSeq);
 assert.deepEqual(viewCase(stored,"c").shownCards,[]);
 assert.ok(viewCase(stored,"a").history.every(e=>!Object.hasOwn(e,"card")));
});
