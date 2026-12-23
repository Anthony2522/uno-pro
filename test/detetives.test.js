import test from "node:test";
import assert from "node:assert/strict";
import {MG_LOCATIONS,CLASSIC_LOCATIONS,defaultSettings,newCase,normalizeSettings,actCase,viewCase,currentPlayer,tickCase,departCase} from "../server/detetives.js";
import {detectiveRooms,detectiveRpc} from "../server/detetivesRooms.js";
import {serializeState,hydrateState} from "../server/persistence.js";
const players=[{id:"a",name:"A"},{id:"b",name:"B"},{id:"c",name:"C"}];
const fixed=()=>0.99;
test("8 suspects, 8 weapons, adjustable 8–11 locations; Minas list exactly as requested",()=>{
 assert.deepEqual(MG_LOCATIONS,["Pedro Leopoldo","Parque Guanabara","Lagoa da Pampulha","Zoológico","Inhotim","IF","UFMG","Centro","Contagem","Lagoa Santa","São Benedito"]);
 assert.equal(CLASSIC_LOCATIONS.length,11);
 const s=defaultSettings();assert.equal(s.suspects.length,8);assert.equal(s.weapons.length,8);
 assert.deepEqual(normalizeSettings({...s,theme:"mg",locations:MG_LOCATIONS.slice(0,8)}).locations,MG_LOCATIONS.slice(0,8));
 assert.throws(()=>normalizeSettings({...s,locations:s.locations.slice(0,7)}));
 assert.throws(()=>normalizeSettings({...s,suspects:s.suspects.slice(0,7)}));
 assert.throws(()=>normalizeSettings({...s,weapons:Array(8).fill("x")}));
});
test("die 1 and 2 skip turn, next turn moves without rolling, stays never roll",()=>{
 for(const rng of [()=>0,()=>0.2]){
  let g=newCase(players,defaultSettings(),100,fixed),id=currentPlayer(g),pos=g.positions[id];
  g=actCase(g,id,{type:"move",location:3},101,rng);
  assert.equal(g.positions[id],pos);assert.equal(g.protection[id],true);assert.equal(g.last.type,"blocked");assert.notEqual(currentPlayer(g),id);
  for(let i=0;i<2;i++)g=actCase(g,currentPlayer(g),{type:"pass"},102);
  g=actCase(g,id,{type:"move",location:3},103,()=>{throw Error("must not roll");});
  assert.equal(g.phase,"investigate");assert.equal(g.last.die,null);assert.equal(g.positions[id],3);assert.equal(g.protection[id],false);
  g=actCase(g,id,{type:"investigate",kind:"witness"},104);
  assert.equal(g.dossiers[id].length,1);for(let i=0;i<2;i++)g=actCase(g,currentPlayer(g),{type:"pass"},105);
  g=actCase(g,id,{type:"stay"},106,()=>{throw Error("must not roll");});assert.equal(g.positions[id],3);
 }
});
test("successful die results 3–6 change location and permit investigation",()=>{
 for(const rng of [()=>.35,()=>.51,()=>.70,()=>.99]){
  let g=newCase(players,defaultSettings(),10,fixed);const id=currentPlayer(g);
  g=actCase(g,id,{type:"move",location:5},11,rng);assert.equal(g.positions[id],5);assert.equal(g.phase,"investigate");assert.ok(g.last.die>=3);assert.equal(currentPlayer(g),id);
 }
});
test("private dossier and hidden case data never leak to another player",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);const id=currentPlayer(g);
 g=actCase(g,id,{type:"stay"},11);g=actCase(g,id,{type:"investigate",kind:"witness"},12);
 const me=viewCase(g,id),other=viewCase(g,currentPlayer(g));
 assert.equal(me.dossier.length,1);assert.equal(other.dossier.length,0);
 for(const k of ["culprit","witnesses","traces","traceAlibis","dossiers","guessAt","solution"])assert.ok(!(k in other),k);
 assert.throws(()=>actCase(g,id,{type:"pass"}),/NOT_YOUR_TURN/);
});
test("original evidence-based conclusion requires diverse findings and reveals the culprit only when solved",()=>{
 let g=newCase(players,defaultSettings(),10,fixed);const id=currentPlayer(g);
 assert.throws(()=>actCase(g,id,{type:"accuse",suspect:g.culprit}),/INVALID_ACTION/);
 for(let n=0;n<6;n++){
   const type=n<4?"witness":"trace",target=n%4;
   g=actCase(g,id,g.positions[id]===target?{type:"stay"}:{type:"move",location:target},20+n,fixed);
   g=actCase(g,id,{type:"investigate",kind:type},30+n);
   for(let i=0;i<2;i++)g=actCase(g,currentPlayer(g),{type:"pass"},40+n);
 }
 assert.equal(viewCase(g,id).canAccuse,true);
 const wrong=(g.culprit+1)%8;const failed=actCase(g,id,{type:"accuse",suspect:wrong},55);
 assert.equal(viewCase(failed,id).canAccuse,false);
 g=actCase(g,id,{type:"accuse",suspect:g.culprit},60);assert.equal(g.phase,"finished");assert.equal(g.winner,id);assert.equal(viewCase(g,id).solution,g.culprit);
});
test("bots play a complete original case and leave does not trap a turn",()=>{
 const bots=players.map(p=>({...p,bot:true,hard:true}));let g=newCase(bots,defaultSettings(),0,fixed);
 for(let t=1;t<=200&&g.phase!=="finished";t++)g=tickCase(g,bots,t*2000,Math.random);
 assert.equal(g.phase,"finished");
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
 room=detectiveRpc("detective_start",{code},a);assert.equal(room.game.ids.length,3);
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
  assert.equal(game.game.ids.length,3);assert.ok(!("culprit" in game.game));assert.ok(!("traceAlibis" in game.game));
  assert.equal((await call("detective_state",{p_token:b.token,code:c.code})).game.dossier.length,0);
  await call("detective_delete",{p_token:a.token,code:c.code});
 }finally{await new Promise(resolve=>server.close(resolve))}
});
