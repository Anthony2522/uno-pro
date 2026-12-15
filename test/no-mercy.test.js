import test from "node:test";
import assert from "node:assert/strict";
import {deck,COLORS,CARD_COUNTS,WILD_COUNTS,DEFAULT_RULES,start,act,tick,legal,publicView,botAction} from "../server/noMercy.js";
import {mercyRooms,mercyRpc,recordMercyResult} from "../server/noMercyRooms.js";
import {store} from "../server/game.js";
const NOW=100000,rng=()=>.42;
const players=(n=3)=>Array.from({length:n},(_,i)=>({id:String.fromCharCode(97+i),name:"Player "+i}));
function fixture(n=3,rules={}){
  const g=start(players(n),rules,NOW,rng);
  g.turn="a";g.color="r";g.discard=["r3"];g.draw=Array(600).fill("g5");
  for(const id of g.ids)g.hands[id]=["y1","g2","b3"];
  return g;
}
const play=(g,id,card,more={})=>act(g,id,{type:"play",card,...more},NOW,rng);
const take=(g,id)=>act(g,id,{type:"draw"},NOW,rng);
const end=(g,id=g.turn,now=NOW)=>act(g,id,{type:"end"},now,rng);
const swap=(g,targets,now=NOW)=>act(g,g.turn,{type:"swap_targets",targets},now,rng);
test("No Mercy custom deck has exactly 223 cards and fixed seven-card deal for 20",()=>{
  const d=deck();assert.equal(d.length,223);
  for(const c of COLORS)for(const [s,n] of Object.entries(CARD_COUNTS))assert.equal(d.filter(x=>x===c+s).length,n);
  for(const [s,n] of Object.entries(WILD_COUNTS))assert.equal(d.filter(x=>x===s).length,n);
  const g=start(players(20),{},NOW,rng);assert.ok(g.ids.every(id=>g.hands[id].length===7));assert.equal(g.draw.length,82);assert.deepEqual(g.rules,DEFAULT_RULES);assert.equal(g.rules.nine,false);assert.equal(g.rules.cut,false);
});
test("draw until play, match symbol across colors; cannot pass without playing",()=>{
  let g=fixture();g.hands.a=["b5"];g.draw=["b2","r7"];
  assert.throws(()=>act(g,"a",{type:"end"},NOW),/PLAY_REQUIRED/);
  g=take(g,"a");assert.equal(g.turn,"a");g=take(g,"a");assert.equal(g.turn,"a");assert.ok(legal(g,"a","r7"));
  g.hands.a=["b3","b5"];g=play(g,"a","b3");assert.equal(g.turn,"a");g=end(g);assert.equal(g.turn,"b");assert.equal(g.color,"b");
});
test("draw stacking uses equal or higher attack across colors, never lowers the threshold",()=>{
  let g=fixture();g.hands.a=["rD2","y1"];g.hands.b=["bD4","y1"];g.hands.c=["gD2","W6","y1"];
  g=play(g,"a","rD2");assert.equal(g.debt,2);assert.equal(g.turn,"a");g=end(g);assert.equal(g.turn,"b");
  g=play(g,"b","bD4");g=end(g);assert.equal(g.debt,6);assert.equal(g.minimum,4);assert.equal(g.last.lightning,true);
  assert.equal(legal(g,"c","gD2"),false);g=play(g,"c","W6",{color:"g"});g=end(g);assert.equal(g.debt,12);assert.equal(g.minimum,6);
  g=take(g,"a");assert.equal(g.hands.a.length,13);assert.equal(g.debt,0);assert.equal(g.turn,"b");
});
test("public move history preserves the impact only for a higher draw counter",()=>{
  let g=fixture();g.hands.a=["rD2","y1"];g.hands.b=["bD2","y1"];g.hands.c=["W6","y1"];
  g=play(g,"a","rD2");g=end(g);g=play(g,"b","bD2");g=end(g);g=play(g,"c","W6",{color:"b"});g=end(g);
  const moves=publicView(g,"spectator").cardMoves;
  assert.deepEqual(moves.map(m=>[m.card,m.lightning]),[["rD2",false],["bD2",false],["W6",true]]);
});
test("No Mercy doubles only the new attack and enables a +8 to counter +10",()=>{
  let g=fixture();g.debt=10;g.minimum=10;g.hands.a=["W8","b3"];
  assert.equal(legal(g,"a","W8"),false);assert.equal(legal(g,"a","W8",true),true);
  g=play(g,"a","W8",{color:"y",double:true});assert.equal(g.debt,26);assert.equal(g.minimum,16);assert.equal(g.discard.at(-1),"W8~16");assert.equal(g.coins.a.noMercy,false);assert.equal(g.last.lightning,true);
});
test("25-card elimination pauses eight seconds, Mercy revives with seven and halo for five seconds",()=>{
  let g=fixture(2);g.hands.a=Array(24).fill("b3");g=take(g,"a");
  assert.equal(g.phase,"animation");assert.equal(g.event.type,"eliminated");assert.equal(g.event.count,25);assert.equal(g.event.until,NOW+8000);
  assert.equal(tick(g,NOW+7999,rng),g);
  g=tick(g,NOW+8000,rng);assert.equal(g.phase,"mercy-choice");assert.throws(()=>act(g,"b",{type:"revive"},NOW+8000),/NOT_ELIMINATED/);
  g=act(g,"a",{type:"revive"},NOW+8000,rng);assert.equal(g.hands.a.length,7);assert.deepEqual(g.revived,["a"]);assert.equal(g.coins.a.mercy,false);
  assert.equal(g.event.until,NOW+13000);g=tick(g,NOW+13000,rng);assert.equal(g.phase,"turn");assert.equal(g.out.includes("a"),false);
  g.hands.a=Array(24).fill("b3");g.turn="a";g=act(g,"a",{type:"draw"},NOW+14000,rng);g=tick(g,NOW+22000,rng);assert.equal(g.phase,"finished");assert.equal(g.winner,"b");
});
test("voluntary Mercy consumes token, doesn't give a halo, leaves turn intact",()=>{
  let g=fixture();g.hands.a=Array(20).fill("b3");g=act(g,"a",{type:"mercy"},NOW,rng);
  assert.equal(g.hands.a.length,7);assert.equal(g.event.type,"mercy");assert.equal(g.event.until,NOW+5000);assert.deepEqual(g.revived,[]);assert.equal(g.coins.a.mercy,false);
  g=tick(g,NOW+5000,rng);assert.equal(g.turn,"a");assert.throws(()=>act(g,"a",{type:"mercy"},NOW+5000,rng),/MERCY_USED/);
});
test("7 swaps and 0 passes hands in actual direction, excluding eliminated players",()=>{
  let g=fixture(4,{swapHands:true});g.hands.a=["r7","r0","y2"];g.hands.b=["b1"];g.hands.c=["g1","g2"];g.hands.d=["y1","y3"];g.out=["d"];
  g=play(g,"a","r7");g=end(g);assert.equal(g.phase,"seven-choice");g=swap(g,["c"]);assert.deepEqual(g.hands.a,["g1","g2"]);assert.deepEqual(g.hands.c,["r0","y2"]);
  assert.equal(g.phase,"animation");assert.equal(g.event.until-NOW,2000);assert.throws(()=>act(g,"b",{type:"draw"},NOW+1000,rng),/NOT_ACTIVE/);g=tick(g,NOW+2000,rng);
  g.turn="c";g.color="r";g.direction=-1;g=act(g,"c",{type:"play",card:"r0"},NOW+2000,rng);g=end(g,"c",NOW+2000);assert.deepEqual(g.hands.b,["y2"]);assert.deepEqual(g.hands.a,["b1"]);assert.deepEqual(g.hands.c,["g1","g2"]);assert.deepEqual(g.hands.d,["y1","y3"]);
});
test("discard-all preserves top, suppresses other effects, and wild discard selects color",()=>{
  let g=fixture();g.hands.a=["rA","rD4","rR2","b2","WA","g1"];g=play(g,"a","rA");assert.equal(g.discard.at(-1),"rA");assert.equal(g.debt,0);assert.equal(g.direction,1);assert.deepEqual(g.hands.a,["b2","WA","g1"]);
  g=end(g);g.turn="a";g=play(g,"a","WA",{color:"b"});assert.equal(g.discard.at(-1),"WA");assert.equal(g.color,"b");assert.deepEqual(g.hands.a,["g1"]);
});
test("sudden death fills all 20 hands to exactly 24, reusing discard or replenishing deck",()=>{
  let g=start(players(20),{},NOW,rng);g.turn="a";g.hands.a=["WS","g1"];g=play(g,"a","WS",{color:"b"});assert.equal(g.phase,"turn");g=end(g);
  assert.equal(g.phase,"animation");assert.equal(g.event.type,"sudden");assert.ok(g.ids.every(id=>g.hands[id].length===24));assert.equal(g.discard.at(-1),"WS");
});
test("skip all, reverse in two-player game, reverse draw and ordinary skip",()=>{
  let g=fixture(2);g.hands.a=["rR","b1"];g=play(g,"a","rR");g=end(g);assert.equal(g.turn,"a");assert.equal(g.direction,-1);
  g=fixture();g.hands.a=["rX","b1"];g=play(g,"a","rX");g=end(g);assert.equal(g.turn,"a");
  g=fixture();g.hands.a=["rR2","b1"];g=play(g,"a","rR2");g=end(g);assert.equal(g.turn,"c");assert.equal(g.debt,2);
  g=fixture();g.hands.a=["rS","b1"];g=play(g,"a","rS");g=end(g);assert.equal(g.turn,"c");
});
test("optional repeated cards, numeric runs, nine and cut obey room settings",()=>{
  let g=fixture();g.hands.a=["r2","g2","r3","b4"];g=play(g,"a","r2");assert.ok(g.combo);assert.ok(legal(g,"a","g2"));assert.ok(legal(g,"a","r3"));g=play(g,"a","g2");g=end(g);assert.equal(g.turn,"b");
  g=fixture(3,{repeat:false,sequence:false});g.hands.a=["r2","g2","r3","b4"];g=play(g,"a","r2");g=end(g);assert.equal(g.turn,"b");
  g=fixture(3,{nine:true});g.hands.a=["r9","b1"];g=play(g,"a","r9");g=end(g);assert.equal(g.phase,"nine");g=act(g,"b",{type:"nine"},NOW+100,rng);assert.equal(g.phase,"turn");assert.equal(g.hands.c.length,4);
  g=fixture(3,{cut:true});g.hands.c=["r3","y1"];assert.equal(legal(g,"c","r3"),true);g=play(g,"c","r3");g=end(g);assert.equal(g.turn,"a");
});
test("UNO announcement and catch penalty are validated server-side",()=>{
  let g=fixture();g.hands.a=["r2"];g.unoSince.a=NOW-4000;g=act(g,"b",{type:"catch",target:"a"},NOW,rng);assert.equal(g.hands.a.length,3);
  g=fixture();g.hands.a=["r2"];g.unoSince.a=NOW-4000;g=act(g,"a",{type:"uno"},NOW,rng);assert.throws(()=>act(g,"b",{type:"catch",target:"a"},NOW,rng),/NO_UNO_VIOLATION/);
});
test("bots use Mercy only for revival or configured comeback and use double to survive",()=>{
  let g=fixture();g.players[0].bot=true;g.hands.a=Array(20).fill("b3");g.hands.b=["y1"];assert.equal(botAction(g,"a",()=>.1).type,"mercy");assert.notEqual(botAction(g,"a",()=>.9).type,"mercy");
  g=fixture();g.players[0].bot=true;g.hands.a=["W8",...Array(17).fill("b3")];g.debt=10;g.minimum=10;
  const action=botAction(g,"a",rng);assert.equal(action.type,"play");assert.equal(action.double,true);
  g=fixture(2);g.players[0].bot=true;g.hands.a=Array(24).fill("b3");g=take(g,"a");g=tick(g,NOW+8000,rng);assert.equal(g.event.type,"revived");assert.equal(g.hands.a.length,7);
});
test("rooms use isolated map, hide opponent hands, authenticate host operations, support public spectator and record once",()=>{
  mercyRooms.clear();const a={guest_id:"a-mercy-test",nickname:"A"},b={guest_id:"b-mercy-test",nickname:"B"},c={guest_id:"c-mercy-test",nickname:"C"};
  store.guestsById.set(a.guest_id,{id:a.guest_id,wallet:{coins:15,diamonds:1}});store.guestsById.set(b.guest_id,{id:b.guest_id});store.guestsById.set(c.guest_id,{id:c.guest_id});
  try{
    const room=mercyRpc("mercy_create",{name:"No Mercy test",max:2,public:true},a,false,NOW);assert.match(room.code,/^M[A-F0-9]{6}$/);
    mercyRpc("mercy_join",{code:room.code},b,false,NOW);assert.throws(()=>mercyRpc("mercy_start",{code:room.code},b,false,NOW),/NOT_HOST/);
    const game=mercyRpc("mercy_start",{code:room.code},a,false,NOW);assert.equal(game.game.hand.length,7);assert.equal("hands" in game.game,false);
    const spectator=mercyRpc("mercy_join",{code:room.code},c,false,NOW);assert.equal(spectator.game.hand.length,0);assert.equal(spectator.count,2);
    const r=mercyRooms.get(room.code);r.game.hands[a.guest_id]=["r2"];r.game.color="r";r.game.turn=a.guest_id;
    mercyRpc("mercy_action",{code:room.code,seq:r.game.seq,action:{type:"play",card:"r2"}},a,false,NOW+8000);
    assert.equal(r.game.winner,a.guest_id);assert.deepEqual(store.guestsById.get(a.guest_id).online_stats.mercy,{played:1,wins:1});assert.equal(recordMercyResult(r),false);
    assert.deepEqual(store.guestsById.get(a.guest_id).wallet,{coins:40,diamonds:4});
    assert.deepEqual(store.guestsById.get(b.guest_id).wallet,{coins:5,diamonds:0});
    assert.equal(store.guestsById.get(c.guest_id).wallet,undefined);
    assert.equal(recordMercyResult(JSON.parse(JSON.stringify(r))),false);
    assert.deepEqual(store.guestsById.get(a.guest_id).wallet,{coins:40,diamonds:4});
    assert.throws(()=>mercyRpc("mercy_delete",{code:room.code},b,false,NOW),/DEV_ACCESS_DENIED/);
    mercyRpc("mercy_delete",{code:room.code},a,true,NOW);assert.equal(mercyRooms.has(room.code),false);
    const own=mercyRpc("mercy_create",{name:"Sala do Bruno",max:4,public:false},b,false,NOW);
    assert.throws(()=>mercyRpc("mercy_delete",{code:own.code},c,false,NOW),/DEV_ACCESS_DENIED/);
    mercyRpc("mercy_delete",{code:own.code},b,false,NOW);assert.equal(mercyRooms.has(own.code),false);
  }finally{mercyRooms.clear();store.guestsById.delete(a.guest_id);store.guestsById.delete(b.guest_id);store.guestsById.delete(c.guest_id)}
});

test("No Mercy rewards use the solo matrix and do not pay players who forfeit",()=>{
  mercyRooms.clear();
  const a={guest_id:"reward-mercy-a",nickname:"A"},b={guest_id:"reward-mercy-b",nickname:"B"};
  for(const p of [a,b])store.guestsById.set(p.guest_id,{id:p.guest_id});
  try{
    let room=mercyRpc("mercy_create",{name:"Mercy rewards",max:2,public:true},a,false,NOW);
    mercyRpc("mercy_bot",{code:room.code},a,false,NOW);
    mercyRpc("mercy_start",{code:room.code},a,false,NOW);
    let r=mercyRooms.get(room.code);r.game.hands[a.guest_id]=["r2"];r.game.color="r";r.game.turn=a.guest_id;
    mercyRpc("mercy_action",{code:room.code,seq:r.game.seq,action:{type:"play",card:"r2"}},a,false,NOW+8000);
    assert.deepEqual(store.guestsById.get(a.guest_id).wallet,{coins:15,diamonds:1});
    room=mercyRpc("mercy_create",{name:"Mercy forfeit",max:2,public:true},a,false,NOW);
    mercyRpc("mercy_join",{code:room.code},b,false,NOW);
    mercyRpc("mercy_start",{code:room.code},a,false,NOW);
    mercyRpc("mercy_leave",{code:room.code},b,false,NOW+8000);
    assert.deepEqual(store.guestsById.get(a.guest_id).wallet,{coins:40,diamonds:4});
    assert.equal(store.guestsById.get(b.guest_id).wallet,undefined);
  }finally{mercyRooms.clear();for(const p of [a,b])store.guestsById.delete(p.guest_id);}
});

test("No Mercy skips never skip their caster, even after wrapping in two or more players",()=>{
  for(const card of ["rS","rR"])for(const count of [2,3,4]){
    let g=fixture(2);g.hands.a=[...Array(count).fill(card),"y1"];
    for(let i=0;i<count;i++){g=play(g,"a",card);assert.equal(g.turn,"a");}
    assert.ok(g.combo);g=end(g);assert.equal(g.combo,null);assert.equal(g.turn,"a");
  }
  for(const [n,count] of [[3,2],[3,4],[4,3],[4,6]]){
    let g=fixture(n);g.hands.a=[...Array(count).fill("rS"),"y1"];
    for(let i=0;i<count;i++)g=play(g,"a","rS");
    assert.equal(g.turn,"a");g=end(g);assert.equal(g.turn,"a");assert.ok(g.effects.at(-1).targets.every(id=>id!=="a"));
  }
  let g=fixture(4);g.hands.a=["rS","rS","y1"];g=play(g,"a","rS");g=play(g,"a","rS");assert.equal(g.turn,"a");g=end(g);assert.equal(g.turn,"d");
  g=fixture(2);g.hands.a=["rS","y1"];g=play(g,"a","rS");g=end(g);assert.equal(g.turn,"a");
});
test("power-token availability is public without revealing other hands",()=>{
  const g=fixture();g.coins.b.noMercy=false;g.coins.c.mercy=false;
  const v=publicView(g,"a");assert.deepEqual(v.publicCoins.b,{mercy:true,noMercy:false});assert.deepEqual(v.publicCoins.c,{mercy:false,noMercy:true});assert.equal(v.hands,undefined);
});

test("0/7 effects wait for explicit end, then compose or cancel before transfer",()=>{
  let g=fixture(2,{swapHands:true});g.hands.a=["r7","b7","y2"];const b=[...g.hands.b];
  g=play(g,"a","r7");assert.equal(g.phase,"turn");assert.deepEqual(g.hands.b,b);assert.equal(g.turn,"a");
  assert.equal(publicView(g,"a").sevenCount,0);assert.throws(()=>swap(g,["b"]),/NOT_ACTIVE/);
  g=play(g,"a","b7");assert.equal(g.phase,"turn");assert.deepEqual(g.hands.a,["y2"]);assert.deepEqual(g.hands.b,b);
  g=end(g);assert.equal(g.phase,"seven-choice");assert.equal(publicView(g,"a").sevenCount,2);assert.equal(publicView(g,"b").sevenCount,0);
  assert.throws(()=>swap(g,["b"]),/TARGET_REQUIRED/);assert.throws(()=>swap(g,["b","a"]),/TARGET_REQUIRED/);
  g=swap(g,["b","b"]);assert.equal(g.phase,"turn");assert.deepEqual(g.hands.a,["y2"]);assert.deepEqual(g.hands.b,b);assert.equal(g.turn,"b");
  g=fixture(2,{swapHands:true});g.hands.a=["r0","r1","y2"];g=play(g,"a","r0");assert.equal(g.phase,"turn");g=play(g,"a","r1");g=end(g);assert.equal(g.phase,"turn");assert.deepEqual(g.hands.a,["y2"]);
  g=fixture(3,{swapHands:true});g.hands.a=["r7","r6","y2"];g=play(g,"a","r7");g=play(g,"a","r6");g=end(g);assert.equal(g.event,null);assert.deepEqual(g.hands.a,["y2"]);
  g=fixture(3,{swapHands:true});g.hands.a=["r0","b0","y2"];const oldB=[...g.hands.b],oldC=[...g.hands.c];
  g=play(g,"a","r0");g=play(g,"a","b0");assert.equal(g.turn,"a");assert.equal(g.event,null);g=end(g);assert.equal(g.phase,"animation");assert.deepEqual(g.hands.a,oldB);assert.deepEqual(g.hands.b,oldC);assert.deepEqual(g.hands.c,["y2"]);
  g=fixture(3,{swapHands:true});g.hands.a=["r7","b7","y2"];g=play(g,"a","r7");g=play(g,"a","b7");g=end(g);g=swap(g,["b","c"]);assert.equal(g.phase,"animation");assert.equal(g.event.transfers.length,3);
  g=fixture(2,{swapHands:true});g.hands.a=["r0","b0","y2"];g=play(g,"a","r0");g=play(g,"a","b0");g=end(g);assert.equal(g.event,null);assert.deepEqual(g.hands.a,["y2"]);
});
test("ordinary card, wild, attack and skip require explicit end even with no legal follow-up",()=>{
  for(const card of ["r2","rS","rD2","W","rA"]){
    let g=fixture();g.hands.a=[card,"y1"];assert.throws(()=>end(g),/PLAY_REQUIRED/);
    g=play(g,"a",card,{color:"g"});assert.equal(g.turn,"a");assert.ok(g.combo);assert.equal(publicView(g,"a").combo,true);
    assert.throws(()=>act(g,"b",{type:"end"},NOW,rng),/NOT_YOUR_TURN/);
    g=end(g);assert.equal(g.combo,null);assert.equal(g.turn,card==="rS"?"c":"b");
  }
});
test("seven target selection is authoritative and bot/timeouts progress",()=>{
  let g=fixture(3,{swapHands:true});g.hands.a=["r7","y2"];g=play(g,"a","r7");g=end(g);
  assert.throws(()=>act(g,"b",{type:"swap_targets",targets:["c"]},NOW,rng),/NOT_ACTIVE/);
  assert.equal(tick(g,NOW+19999,rng),g);g=tick(g,NOW+20000,rng);assert.equal(g.phase,"animation");
  g=fixture(3,{swapHands:true});g.players[0].bot=true;g.hands.a=["r7","y2","g3"];g=play(g,"a","r7");g=tick(g,NOW+850,rng);assert.equal(g.phase,"seven-choice");g=tick(g,NOW+1700,rng);assert.equal(g.phase,"animation");
});

test("0 and 7 are ordinary numbers by default, including last-card wins",()=>{
  assert.equal(DEFAULT_RULES.swapHands,false);
  for(const card of ["r0","r7"]){
    let g=fixture();g.hands.a=[card,"y2"];const before=JSON.stringify(g.hands.b);
    g=play(g,"a",card);g=end(g);assert.equal(g.phase,"turn");assert.equal(g.event,null);assert.equal(JSON.stringify(g.hands.b),before);
    g=fixture();g.hands.a=[card];g=play(g,"a",card);assert.equal(g.winner,"a");
  }
  let g=fixture();g.hands.a=["r7","b7","y2"];g=play(g,"a","r7");g=play(g,"a","b7");g=end(g);assert.equal(g.phase,"turn");assert.equal(g.event,null);assert.equal(publicView(g,"a").sevenCount,0);
  g=fixture();delete g.rules.swapHands;g.hands.a=["r0","y2"];g=play(g,"a","r0");g=end(g);assert.equal(g.event,null);assert.equal(publicView(g,"a").rules.swapHands,false);
});

test("No Mercy curse consumes one token, selects exactly one card, and waits for explicit play",()=>{
  let g=fixture();g.hands.a=["rD4","rD4","W8","r3"];
  const oldDiscard=[...g.discard],deadline=g.deadline;
  assert.throws(()=>act(g,"b",{type:"curse",card:"g2"},NOW,rng),/NOT_YOUR_TURN/);
  assert.throws(()=>act(g,"a",{type:"curse",card:"r3"},NOW,rng),/INVALID_CARD/);
  g=act(g,"a",{type:"curse",card:"rD4"},NOW,rng);
  assert.deepEqual(g.hands.a,["rD4~8","rD4","W8","r3"]);
  assert.deepEqual(g.discard,oldDiscard);assert.equal(g.deadline,deadline);assert.equal(g.combo,null);assert.equal(g.debt,0);assert.equal(g.turn,"a");assert.equal(g.coins.a.noMercy,false);
  assert.equal(publicView(g,"b").hand.includes("rD4~8"),false);
  assert.throws(()=>act(g,"a",{type:"curse",card:"W8"},NOW,rng),/NO_MERCY_UNAVAILABLE/);
  g=play(g,"a","rD4~8");assert.equal(g.debt,8);assert.equal(g.minimum,8);assert.equal(g.discard.at(-1),"rD4~8");assert.equal(g.cardMoves.at(-1).card,"rD4~8");
});
test("A cursed card can counter a stronger debt and remains cursed through hand swaps",()=>{
  let g=fixture();g.debt=10;g.minimum=10;g.hands.a=["W6","r2"];
  g=act(g,"a",{type:"curse",card:"W6"},NOW,rng);assert.equal(legal(g,"a","W6~12"),true);assert.equal(legal(g,"a","W6~12",true),false);
  g=play(g,"a","W6~12",{color:"r"});assert.equal(g.debt,22);assert.equal(g.minimum,12);
  g=fixture(3,{swapHands:true});g.hands.a=["r7","rD4"];g=act(g,"a",{type:"curse",card:"rD4"},NOW,rng);
  g=play(g,"a","r7");g=end(g);g=swap(g,["b"]);assert.ok(g.hands.b.includes("rD4~8"));assert.equal(g.coins.b.noMercy,true);
});
test("A cursed discard is reset when recycled and cannot be empowered twice",()=>{
  let g=fixture();g.hands.a=["rD4~8","r1"];assert.equal(legal(g,"a","rD4~8",true),false);
  assert.throws(()=>act(g,"a",{type:"curse",card:"rD4~8"},NOW,rng),/INVALID_CARD/);
  g.draw=[];g.discard=["rD4~8","r3"];g=take(g,"a");assert.ok(g.hands.a.includes("rD4"));assert.equal(g.draw.length,0);
});

test("No Mercy continues until the selected number of winners, with ranked players excluded",()=>{
  let g=fixture(4);g.winnersTarget=2;g.hands.a=["r3"];g.hands.b=["r2"];g.hands.c=["r1","r4"];g.hands.d=["r5","r6"];
  g=play(g,"a","r3");assert.equal(g.phase,"turn");assert.deepEqual(g.winners,["a"]);assert.equal(g.turn,"b");assert.equal(publicView(g,"a").legal.length,0);
  assert.throws(()=>act(g,"a",{type:"draw"},NOW,rng),/NOT_ACTIVE/);
  g=play(g,"b","r2");assert.equal(g.phase,"finished");assert.deepEqual(g.winners,["a","b"]);assert.deepEqual(g.placement,["a","b","c","d"]);assert.equal(g.winner,"a");
});
test("No Mercy surviving player earns the next available place after eliminations",()=>{
  let g=fixture(3,{coins:false});g.winnersTarget=2;g.hands.a=["r3"];g.hands.b=Array(24).fill("b3");
  g=play(g,"a","r3");g=take(g,"b");assert.equal(g.phase,"animation");
  g=tick(g,NOW+8000,rng);assert.equal(g.phase,"finished");assert.deepEqual(g.winners,["a","c"]);assert.deepEqual(g.placement,["a","c","b"]);
});
test("No Mercy winner targets clamp to actual participants and cannot be changed mid-match",()=>{
  const a={guest_id:"mercy-winners-host",nickname:"Host"},b={guest_id:"mercy-winners-peer",nickname:"Peer"};
  const room=mercyRpc("mercy_create",{name:"Multiple winners",max:6,winners:4},a,false,NOW);
  try{
    assert.equal(room.winnersTarget,4);
    mercyRpc("mercy_join",{code:room.code},b,false,NOW);
    assert.throws(()=>mercyRpc("mercy_winners",{code:room.code,winners:3},b,false,NOW),/NOT_HOST/);
    assert.equal(mercyRpc("mercy_winners",{code:room.code,winners:3},a,false,NOW).winnersTarget,3);
    const running=mercyRpc("mercy_start",{code:room.code},a,false,NOW);assert.equal(running.game.winnersTarget,1);
    assert.throws(()=>mercyRpc("mercy_winners",{code:room.code,winners:2},a,false,NOW),/NOT_HOST/);
  }finally{mercyRooms.delete(room.code);}
});

test("A first place final skip applies to the next player if the match continues",()=>{
  let g=fixture(4);g.winnersTarget=2;g.hands.a=["rS"];
  g=play(g,"a","rS");assert.equal(g.phase,"turn");assert.deepEqual(g.winners,["a"]);assert.equal(g.turn,"c");
});
test("A first place final attack carries its debt to the remaining players",()=>{
  let g=fixture(4);g.winnersTarget=2;g.hands.a=["rD4"];
  g=play(g,"a","rD4");assert.deepEqual(g.winners,["a"]);assert.equal(g.phase,"turn");assert.equal(g.turn,"b");assert.equal(g.debt,4);
});

test("repeated draw cards of the same symbol add together in a single turn",()=>{
  let g=fixture(4);g.hands.a=["rD2","gD2","bD2","W6","y1"];
  g=play(g,"a","rD2");assert.equal(g.turn,"a");assert.ok(legal(g,"a","gD2"));assert.ok(!legal(g,"a","W6"));
  g=play(g,"a","gD2");g=play(g,"a","bD2");
  assert.equal(g.debt,6);assert.equal(g.minimum,2);assert.equal(g.turn,"a");assert.equal(g.color,"b");
  assert.ok(g.cardMoves.every(m=>!m.lightning));
  g=end(g);assert.equal(g.turn,"b");assert.equal(g.debt,6);
  g.hands.b=["yD2","rD2","y1"];g=play(g,"b","yD2");assert.ok(legal(g,"b","rD2"));
  g=play(g,"b","rD2");g=end(g);assert.equal(g.debt,10);assert.equal(g.minimum,2);
});
test("repeat accepts wilds, attack wilds and distinct discard-all colors",()=>{
  for(const [cards,total] of [[["W","W","W"],0],[["W6","W6"],12],[["W8","W8"],16],[["W10","W10"],20],[["WR4","WR4"],8],[["rD4","bD4"],8],[["rR2","bR2"],4],[["rA","bA"],0],[["WA","WA"],0]]){
    let g=fixture(4);g.hands.a=[...cards,"y1"];const oldDirection=g.direction;
    for(const [i,c] of cards.entries()){assert.ok(legal(g,"a",c),c+" index "+i);g=play(g,"a",c,{color:i%2?"b":"g"});}
    assert.equal(g.turn,"a");assert.equal(g.debt,total);assert.deepEqual(g.hands.a,["y1"]);
    assert.equal(g.direction,oldDirection);g=end(g);assert.equal(g.turn,"b");
  }
});
test("first counter must meet threshold but matching repeats can include normal and cursed cards",()=>{
  let g=fixture();g.debt=10;g.minimum=10;g.hands.a=["W6","W6~12","W6","W8","y1"];
  assert.ok(!legal(g,"a","W6"));assert.ok(!legal(g,"a","W8"));assert.ok(legal(g,"a","W6~12"));
  g=play(g,"a","W6~12",{color:"r"});assert.equal(g.minimum,12);assert.ok(legal(g,"a","W6"));assert.ok(!legal(g,"a","W8"));
  g=play(g,"a","W6",{color:"g"});g=play(g,"a","W6",{color:"b"});
  assert.equal(g.debt,34);assert.equal(g.minimum,12);assert.deepEqual(g.cardMoves.map(m=>m.lightning),[true,false,false]);
  g=end(g);assert.equal(g.turn,"b");g.hands.b=["W10","W6~12"];assert.ok(!legal(g,"b","W10"));assert.ok(legal(g,"b","W6~12"));
});
test("repeat disabled rejects special repeats, including counter repeats and ordinary wilds",()=>{
  for(const [first,second] of [["rD2","bD2"],["W","W"],["W6","W6"],["rA","bA"]]){
    let g=fixture(3,{repeat:false});g.hands.a=[first,second,"y1"];g=play(g,"a",first,{color:"g"});
    assert.equal(legal(g,"a",second),false);assert.throws(()=>play(g,"a",second,{color:"b"}),/INVALID_CARD/);g=end(g);assert.equal(g.turn,"b");
  }
});
test("bots can use repeated attack cards before ending their turn",()=>{
  let g=fixture();g.hands.a=["rD2","bD2","g1"];g=play(g,"a","rD2");const a=botAction(g,"a",rng,true);assert.equal(a.type,"play");assert.equal(a.card,"bD2");
  g=act(g,"a",a,NOW,rng);assert.equal(g.debt,4);const uno=botAction(g,"a",rng,true);assert.equal(uno.type,"uno");g=act(g,"a",uno,NOW,rng);assert.equal(botAction(g,"a",rng,true).type,"end");
});
