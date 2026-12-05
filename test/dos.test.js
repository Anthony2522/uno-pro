import test from "node:test";
import assert from "node:assert/strict";
import {deck,start,assignments,act,options,publicView,botAction,value} from "../server/dos.js";
const c=(face,id)=>({face,id});
test("DOS official deck: 108 distinct physical cards",()=>{
  const d=deck();assert.equal(d.length,108);assert.equal(new Set(d.map(c=>c.id)).size,108);
  assert.equal(d.filter(c=>c.face==="W2").length,12);assert.equal(d.filter(c=>c.face.endsWith("#")).length,8);
  for(const color of ["r","y","g","b"]){assert.equal(d.filter(c=>c.face[0]===color).length,24);assert.equal(d.filter(c=>c.face===color+"1").length,3);assert.equal(d.filter(c=>c.face===color+"10").length,2);}
});
test("number matching, color bonuses, wild assignments",()=>{
  assert.equal(assignments(c("r7",1),[c("b7",2)])[0].colorBonus,false);
  assert.equal(assignments(c("r7",1),[c("r3",2),c("r4",3)])[0].colorBonus,true);
  assert.equal(assignments(c("r7",1),[c("r2",2),c("r2",3)]).length,0);
  assert.ok(assignments(c("r7",1),[c("r5",2),c("W2",3)]).some(x=>x.colorBonus));
  assert.ok(assignments(c("g#",1),[c("g4",2),c("g6",3)]).some(x=>x.target.n===10&&x.colorBonus));
  assert.equal(value(c("W2",1)),20);assert.equal(value(c("g#",1)),40);
});
test("turn validation, private views, and official starting hand",()=>{
  const s=start(["a","b","c"]);
  assert.equal(s.center.length,2);assert.equal(s.stock.length,85);
  assert.equal(s.hands.a.length,7);assert.equal(publicView(s,"a").hands,undefined);
  assert.equal(publicView(s,"a").stock,undefined);
  assert.throws(()=>act(s,s.ids.find(i=>i!==s.turn),{type:"draw"}),/NOT_YOUR_TURN/);
  assert.throws(()=>act(s,s.turn,{type:"match",target:-1,cards:[0]}),/INVALID_MATCH/);
});
test("double color penalty precedes scoring and round victory",()=>{
  let s=start(["a","b","c"]);s.turn="a";s.center=[{card:c("r7",500),played:[]},{card:c("b10",501),played:[]}];s.hands.a=[c("r3",502),c("r4",503)];
  s.hands.b=[c("W2",504)];s.hands.c=[c("g#",505)];s.scores.a=199;
  s=act(s,"a",{type:"match",target:500,cards:[502,503]});
  assert.equal(s.hands.b.length,2);assert.equal(s.hands.c.length,2);assert.equal(s.winner,"a");assert.equal(s.phase,"finished");assert.ok(s.scores.a>=259);
});
test("missed DOS penalty deferred during own turn",()=>{
  let s=start(["a","b"]);s.turn="a";s.hands.a=[c("r7",501),c("b1",502),c("y4",503)];s.center=[{card:c("b7",500),played:[]},{card:c("g8",504),played:[]}];
  s=act(s,"a",{type:"match",target:500,cards:[501]});assert.equal(s.dos.a,"open");
  s=act(s,"b",{type:"catch",target:"a"});assert.equal(s.hands.a.length,2);
  s=act(s,"a",{type:"finish"});assert.equal(s.hands.a.length,4);assert.equal(s.turn,"b");
});
test("bot self-play preserves all 108 physical cards and reaches 200",()=>{
  let seed=123;const rng=()=>((seed=Math.imul(1664525,seed)+1013904223|0)>>>0)/4294967296;
  for(const count of [2,3,4]){
    let s=start(Array.from({length:count},(_,i)=>String(i)),rng);
    for(let n=0;n<15000&&s.phase!=="finished";n++){
      if(s.phase==="round-end"){s=act(s,s.ids[0],{type:"next"},rng);continue;}
      const id=s.turn,a=botAction(s,id,true,rng);assert.ok(a);s=act(s,id,a,rng);
      const all=[...s.stock,...s.discard,...Object.values(s.hands).flat(),...s.center.flatMap(c=>[c.card,...c.played])];
      assert.equal(all.length,108);assert.equal(new Set(all.map(c=>c.id)).size,108);
    }
    assert.equal(s.phase,"finished");assert.ok(s.scores[s.winner]>=200);
  }
});
