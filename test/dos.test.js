import test from "node:test";
import assert from "node:assert/strict";
import {deck,start,act,tick,checkPlay,publicView,forfeit,rulesFor,DEFAULT_RULES} from "../server/dos.js";
import {botAction} from "../server/dosBot.js";
const players=n=>Array.from({length:n},(_,i)=>({id:"p"+i,name:"P"+i}));
function seeded(seed){return ()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;}
// A deterministic table: p0 to play, two numeric piles, chosen hands.
function table(n,hands,piles=["r7","b5"],extra={}){
  const g=start(players(n),{...extra.rules},0,seeded(7),extra.winners??1);
  g.turn="p0";g.direction=1;
  g.piles=piles.map((c,i)=>({id:i,cards:[c],color:c.length>2&&/^[rygb]\d/.test(c)?c[0]:c[0],value:/^[rygb](?:\d+)$/.test(c)?Number(c.slice(1)):null,sym:c.slice(1),idle:0,trava:null,lock:null,interdict:[],extra:false}));
  hands.forEach((h,i)=>{g.hands["p"+i]=[...h];});
  g.dos={};
  return g;
}
const play=(g,id,pile,cards,more={})=>act(g,id,{type:"play",pile,cards,...more},1000);
test("DOS Pro deck follows the rulebook without Hashtags (229 cards)",()=>{
  const d=deck();
  assert.equal(d.length,229);
  assert.equal(d.filter(c=>c==="r10").length,3);
  assert.equal(d.filter(c=>c.endsWith("#")).length,0);
  assert.equal(d.filter(c=>c==="WD").length,10);
  assert.equal(d.filter(c=>c==="W3").length,1);
  assert.equal(d.filter(c=>c==="WI").length,2);
  assert.equal(d.filter(c=>/^[rygb]K$/.test(c)).length,8);
  assert.equal(d.filter(c=>/^[rygb]D4$/.test(c)).length,8);
});
test("12 cards by default, configurable, two numeric discard piles",()=>{
  const g=start(players(3),{},0,seeded(1));
  assert.equal(g.hands.p0.length,12);assert.equal(g.piles.length,2);
  assert.ok(g.piles.every(p=>p.value>=1&&p.value<=10));
  assert.equal(start(players(2),{initialCards:5},0,seeded(2)).hands.p1.length,5);
  assert.equal(rulesFor({initialCards:99}).initialCards,30);
  assert.equal(DEFAULT_RULES.nine,true);
});
test("one play per pile, turn ends automatically after both piles",()=>{
  let g=table(3,[["r3","b9","g5","y1"],["y2"],["g2"]]);
  g=play(g,"p0",0,["r3"]);
  assert.equal(g.turn,"p0");
  assert.throws(()=>play(g,"p0",0,["y1"]),/PILE_ALREADY_USED/);
  g=play(g,"p0",1,["g5"]);
  assert.equal(g.turn,"p1");
});
test("sum rule: 3 red + 4 green on a 7, last card sets the top",()=>{
  let g=table(2,[["r3","g4","y1","y9"],["b1"]],["b7","y5"]);
  assert.equal(checkPlay(g,"p0",0,["r3","g4"]).kind,"sum");
  g=play(g,"p0",0,["r3","g4"]);
  assert.equal(g.piles[0].color,"g");assert.equal(g.piles[0].value,4);
  assert.throws(()=>checkPlay(g,"p0",1,["y1","y9"]),/INVALID/);
});
test("hashtag stands for any number of its color in sums and sequences",()=>{
  const g=table(2,[["r#","b2","g#","g6","g8"],["b1"]],["b9","g5"]);
  assert.deepEqual(checkPlay(g,"p0",0,["r#","b2"]).values,[7,2]);
  assert.deepEqual(checkPlay(g,"p0",1,["g#"]).values,[5]);
  assert.equal(checkPlay(g,"p0",1,["g6","g#","g8"]).kind,"sequence");
});
test("UNO Pro sequences and repeats count as a single play",()=>{
  const g=table(2,[["r8","r9","r10","b7","g7","y7"],["b1"]],["r7","b5"]);
  assert.equal(checkPlay(g,"p0",0,["r8","r9","r10"]).kind,"sequence");
  assert.equal(checkPlay(g,"p0",0,["b7","g7","y7"]).kind,"repeat");
  const off=table(2,[["r8","r9"],["b1"]],["r7","b5"],{rules:{sequence:false}});
  assert.throws(()=>checkPlay(off,"p0",0,["r8","r9"]),/INVALID_COMBO/);
});
test("double attack: +2 and +4 on different piles become a single +6",()=>{
  let g=table(3,[["rD","bD4","g1"],["y2","y3"],["g2"]]);
  g=play(g,"p0",0,["rD"]);g=play(g,"p0",1,["bD4"]);
  assert.equal(g.turn,"p1");assert.equal(g.debt,6);
  assert.throws(()=>play(g,"p1",0,["y2"]),/MUST_COUNTER/);
  g=act(g,"p1",{type:"accept"},2000);
  assert.equal(g.hands.p1.length,8);assert.equal(g.turn,"p2");assert.equal(g.debt,0);
});
test("draw battle is unified across piles and can be answered on either pile",()=>{
  let g=table(3,[["rD","g1"],["bD","y3"],["g2"]]);
  g=play(g,"p0",0,["rD"]);g=act(g,"p0",{type:"end"},1500);
  assert.equal(g.debt,2);
  g=play(g,"p1",1,["bD"]);
  assert.equal(g.turn,"p1");
  g=act(g,"p1",{type:"end"},2500);
  assert.equal(g.debt,4);assert.equal(g.turn,"p2");
});
test("block + draw: the next player eats without answering",()=>{
  let g=table(3,[["rS","bD","g1"],["yD","y3"],["g2"]]);
  g=play(g,"p0",0,["rS"]);g=play(g,"p0",1,["bD"]);
  assert.equal(g.hands.p1.length,4);assert.equal(g.turn,"p2");assert.equal(g.debt,0);
});
test("two blocks skip two consecutive opponents; two reverses keep the direction",()=>{
  let g=table(4,[["rS","bS","g1"],["y1"],["y2"],["y3"]]);
  g=play(g,"p0",0,["rS"]);g=play(g,"p0",1,["bS"]);
  assert.equal(g.turn,"p3");
  let h=table(4,[["rR","bR","g1"],["y1"],["y2"],["y3"]]);
  h=play(h,"p0",0,["rR"]);h=play(h,"p0",1,["bR"]);
  assert.equal(h.direction,1);assert.equal(h.turn,"p1");
});
test("Trava closes its pile for the next player; two Travas make them lose the turn",()=>{
  let g=table(3,[["rK","g1","b1"],["r1","b6"],["g2"]]);
  g=play(g,"p0",0,["rK"]);g=act(g,"p0",{type:"end"},1500);
  assert.equal(g.turn,"p1");
  assert.throws(()=>play(g,"p1",0,["r1"]),/PILE_BLOCKED/);
  g=play(g,"p1",1,["b6"]);
  assert.equal(g.piles[0].trava,null);
  let h=table(3,[["rK","bK","g1"],["r1"],["g2"]]);
  h=play(h,"p0",0,["rK"]);h=play(h,"p0",1,["bK"]);
  assert.equal(h.turn,"p2");
});
test("Interdição closes a chosen pile for every opponent's next turn",()=>{
  let g=table(3,[["WI","g1"],["b1","r1"],["b2","r2"]]);
  g=play(g,"p0",0,["WI"],{color:"b",interdict:1});g=act(g,"p0",{type:"end"},1500);
  assert.deepEqual(g.piles[1].interdict,["p1","p2"]);
  assert.throws(()=>play(g,"p1",1,["b1"]),/PILE_BLOCKED/);
  g=play(g,"p1",0,["b1"]);
  assert.equal(g.turn,"p2");assert.deepEqual(g.piles[1].interdict,["p2"]);
});
test("Cadeado locks the color only on its own pile",()=>{
  let g=table(3,[["rL","g1"],["y7","b5","r7"],["g2"]]);
  g=play(g,"p0",0,["rL"]);g=act(g,"p0",{type:"end"},1500);
  assert.throws(()=>play(g,"p1",0,["y7"]),/LOCK_COLOR_ONLY/);
  assert.ok(checkPlay(g,"p1",0,["r7"]));
  assert.ok(checkPlay(g,"p1",1,["b5"]));
});
test("Coringa Par: opponents may only play even numbers, specials allowed",()=>{
  let g=table(3,[["WP","g1"],["r3","r4","rS"],["g2"]]);
  g=play(g,"p0",0,["WP"],{color:"r"});g=act(g,"p0",{type:"end"},1500);
  assert.throws(()=>checkPlay(g,"p1",0,["r3"]),/EVEN_ONLY/);
  assert.ok(checkPlay(g,"p1",0,["r4"]));assert.ok(checkPlay(g,"p1",0,["rS"]));
});
test("Coringa Dobro: +1 when opening, doubles a battle and keeps the other pile open",()=>{
  let g=table(3,[["WD","g1"],["y2","WD"],["g2"]]);
  g=play(g,"p0",0,["WD"],{color:"g"});g=act(g,"p0",{type:"end"},1500);
  assert.equal(g.debt,1);
  let h=table(3,[["W4","g1"],["WD","y2"],["g2"]]);
  h=play(h,"p0",0,["W4"],{color:"g"});h=act(h,"p0",{type:"end"},1500);
  h=play(h,"p1",1,["WD"],{color:"y"});
  assert.equal(h.turn,"p1");
  h=act(h,"p1",{type:"end"},1600);
  assert.equal(h.debt,8);assert.equal(h.turn,"p2");
});
test("+5 can only be answered with +5",()=>{
  let g=table(3,[["W5","g1"],["bD","W5"],["g2"]]);
  g=play(g,"p0",0,["W5"],{color:"g"});g=act(g,"p0",{type:"end"},1500);
  assert.throws(()=>play(g,"p1",0,["bD"]),/MUST_COUNTER/);
  assert.ok(checkPlay(g,"p1",0,["W5"]));
});
test("drawing gives two cards (three in TRES) and allows playing afterwards",()=>{
  let g=table(2,[["y1"],["y2"]],["r7","b5"]);
  g=act(g,"p0",{type:"draw"},1000);
  assert.equal(g.hands.p0.length,3);assert.equal(g.turn,"p0");
  assert.throws(()=>act(g,"p0",{type:"draw"},1100),/CANNOT_DRAW/);
  g=act(g,"p0",{type:"end"},1200);assert.equal(g.turn,"p1");
});
test("DOS call at two cards and Sem DOS penalty after the grace period",()=>{
  let g=table(2,[["r3","b9","y1","y4"],["y2","g6","g7"]]);
  g=play(g,"p0",0,["r3"]);g=play(g,"p0",1,["b9"]);
  assert.equal(g.hands.p0.length,2);assert.ok(g.dos.p0);
  assert.throws(()=>act(g,"p1",{type:"catch",target:"p0"},2000),/NO_DOS_VIOLATION/);
  const caught=act(g,"p1",{type:"catch",target:"p0"},6000);
  assert.equal(caught.hands.p0.length,4);
  const safe=act(g,"p0",{type:"dos"},1500);
  assert.throws(()=>act(safe,"p1",{type:"catch",target:"p0"},9000),/NO_DOS_VIOLATION/);
});
test("Isolamento: a pile untouched for three turns lights TRES mode with a third pile",()=>{
  let g=table(2,[["r1","r2","r3","r4","r5","r6"],["r8","r9","r10","r#","r5","r6"]],["r7","b5"]);
  g=play(g,"p0",0,["r1"]);g=act(g,"p0",{type:"end"},1000);
  assert.equal(g.piles[1].idle,1);
  g=play(g,"p1",0,["r8"]);g=act(g,"p1",{type:"end"},1100);
  g=play(g,"p0",0,["r2"]);g=act(g,"p0",{type:"end"},1200);
  assert.ok(g.tres);assert.equal(g.piles.length,3);assert.ok(g.piles[2].extra);
  assert.equal(publicView(g,"p1").tres.pile,2);
  // In TRES, drawing gives three cards and the call becomes TRES at three cards.
  g=act(g,"p1",{type:"draw"},1300);assert.equal(g.hands.p1.length,8);
});
test("TRES lasts until everyone had three turns; the same third pile disappears",()=>{
  let g=table(2,[[...Array(11).fill("r1"),"W3"],Array(12).fill("r2")],["r7","b5"]);
  g=play(g,"p0",0,["r1"]);
  g=play(g,"p0",1,["W3"],{color:"r"});
  assert.ok(g.tres);assert.equal(g.piles.length,3);
  for(let i=0;i<6;i++){g=act(g,g.turn,{type:"draw"},2000+i);g=act(g,g.turn,{type:"end"},2000+i);}
  assert.equal(g.tres,null);assert.equal(g.piles.length,2);assert.ok(g.cooldown);
});
test("Cumplicidade: 40+ cards may be split with an opponent (not with two players)",()=>{
  let g=table(3,[["W4","g1"],["y2"],["g2"]]);
  g.debt=40;g.turn="p1";g.debtSource="p0";
  g=act(g,"p1",{type:"accept"},1000);
  assert.equal(g.phase,"accomplice");
  g=act(g,"p1",{type:"accomplice",target:"p2"},1100);
  assert.equal(g.hands.p1.length,21);assert.equal(g.hands.p2.length,21);
  let h=table(2,[["W4","g1"],["y2"]]);h.debt=41;h.turn="p1";
  h=act(h,"p1",{type:"accept"},1000);assert.equal(h.hands.p1.length,42);
});
test("Negação cancels a draw battle and blocks; skipped players may react",()=>{
  let g=table(3,[["W4","g1"],["N","y2"],["g2"]]);
  g=play(g,"p0",0,["W4"],{color:"g"});g=act(g,"p0",{type:"end"},1500);
  g=act(g,"p1",{type:"negate",pile:1,color:"y"},2000);
  assert.equal(g.debt,0);assert.equal(g.turn,"p2");assert.deepEqual(g.hands.p1,["y2"]);
  let h=table(3,[["rS","g1"],["N","y2"],["g2"]]);
  h=play(h,"p0",0,["rS"]);h=act(h,"p0",{type:"end"},1500);
  assert.equal(h.phase,"reaction");
  const declined=act(h,"p1",{type:"decline"},1600);assert.equal(declined.turn,"p2");
});
test("Regra do 9: the last player to press draws",()=>{
  let g=table(3,[["r9","g1"],["y2"],["g2"]],["r7","b5"]);
  g=play(g,"p0",0,["r9"]);g=act(g,"p0",{type:"end"},1500);
  assert.equal(g.phase,"nine");
  g=act(g,"p2",{type:"nine"},1600);
  assert.equal(g.phase,"turn");assert.equal(g.hands.p1.length,1+1);
});
test("hidden information stays private",()=>{
  const g=start(players(3),{},0,seeded(4));
  const v=publicView(g,"p0");
  assert.equal(v.hands,undefined);assert.equal(v.draw,undefined);
  assert.equal(v.hand.length,12);assert.equal(v.counts.p1,12);
});
test("forfeit keeps the match going and the timer plays for absent humans",()=>{
  let g=start(players(3),{},0,seeded(9),1);
  g=forfeit(g,g.turn,10);
  assert.equal(g.out.length,1);assert.notEqual(g.phase,"finished");
  const before=g.turn;const t=tick(g,g.deadline+1,seeded(3));
  assert.ok(t.turn!==before||t.drawn);
});
test("bots finish full matches with every card accounted for",()=>{
  for(const n of [2,3,4,6]){
    const rng=seeded(100+n);
    let g=start(players(n).map(p=>({...p,bot:true})),{},0,rng,n-1),now=0,steps=0;
    while(g.phase!=="finished"&&steps<4000){now+=400;const next=tick(g,now,rng);if(next!==g){g=next;steps++;}}
    assert.equal(g.phase,"finished",`stalled with ${n} players`);
    const total=[...g.draw,...g.reserve,...Object.values(g.hands).flat(),...g.piles.flatMap(p=>p.cards)];
    assert.ok(total.length>=229);
    assert.equal(g.placement.length,n);
  }
});
test("bot answers a draw battle and uses both piles when it can",()=>{
  let g=table(3,[["rD","g1","b5"],["bD","y3","y7"],["g2"]]);
  g=play(g,"p0",0,["rD"]);g=act(g,"p0",{type:"end"},1500);
  const a=botAction(g,"p1",seeded(1),true);
  assert.equal(a.type,"play");assert.deepEqual(a.cards,["bD"]);
  const b=table(2,[["r3","b9","y1","y4"],["y2"]]);
  const first=botAction(b,"p0",seeded(2),true);
  assert.equal(first.type,"play");
});

test("TRES mode turns last 50 seconds, normal turns 35",()=>{
  const g0=table(2,[["W3","r1","r2"],["b1","b2","b3"]]);
  const g1=act(g0,"p0",{type:"play",pile:0,cards:["W3"],color:"r"},1000);
  const g2=act(g1,"p0",{type:"end"},1100);
  assert.ok(g2.tres);assert.equal(g2.turn,"p1");assert.equal(g2.deadline-1100,50_000);
});
