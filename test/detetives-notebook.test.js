import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {CLASSIC_LOCATIONS,defaultSettings,newCase,viewCase,departCase,restoreCaseTiming} from "../server/detetives.js";
import {initialNotebookMarks,loadNotebookMarks} from "../src/components/detetives/notebook.js";

const players=[{id:"a",name:"A"},{id:"b",name:"B"},{id:"c",name:"C"}];
const newGame=()=>newCase(players,{...defaultSettings(),locations:CLASSIC_LOCATIONS.slice(0,10)},100,()=>.99);
const key=(id,me)=>"universe.detetives.notes.v1:"+id+":"+me;
const groups={suspect:"suspects",weapon:"weapons",location:"locations"};
const mark=c=>groups[c.category]+c.index;
function storage(){
  const data=new Map();
  return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
}

test("new notebook marks exactly the initial private hand and public remainder for each investigator",()=>{
  const game=newGame(),local=storage();
  assert.equal(game.initialPublicCards.length,2);
  assert.deepEqual(game.initialPublicCards,game.publicCards);
  for(const {id} of players){
    const view=viewCase(game,id);
    const marks=loadNotebookMarks(local,key(game.id,id),view.hand,view.initialPublicCards);
    assert.deepEqual(new Set(marks),new Set([...game.hands[id],...game.publicCards].map(mark)));
    assert.equal(marks.length,9);
    assert.ok(!marks.includes("suspects"+game.culprit));
    assert.ok(!marks.includes("weapons"+game.weaponSolution));
    assert.ok(!marks.includes("locations"+game.locationSolution));
    assert.deepEqual(JSON.parse(local.getItem(key(game.id,id))),marks);
  }
});

test("a new case without public cards still marks all and only the investigator's hand",()=>{
  const game=newCase(players,defaultSettings(),101,()=>.99),view=viewCase(game,"a");
  assert.deepEqual(view.initialPublicCards,[]);
  assert.deepEqual(initialNotebookMarks(view.hand,view.initialPublicCards),view.hand.map(mark));
});

test("later public cards and private clues do not enter initial notebook marks, even on a late first open",()=>{
  const game=newGame(),start=viewCase(game,"a");
  const later=departCase(game,"b",200),view=viewCase(later,"a");
  assert.ok(view.publicCards.length>start.publicCards.length);
  assert.deepEqual(view.initialPublicCards,start.initialPublicCards);
  const received=later.hands.c[0];
  later.reveals.push({guessSeq:20,from:"c",to:"a",card:received});
  const lateView=viewCase(later,"a"),local=storage();
  const marks=loadNotebookMarks(local,key(game.id,"a"),lateView.hand,lateView.initialPublicCards);
  assert.deepEqual(marks,initialNotebookMarks(start.hand,start.initialPublicCards));
  for(const c of game.hands.b)assert.ok(!marks.includes(mark(c)));
  assert.ok(!marks.includes(mark(received)));
});

test("manual marks, including manually clearing every entry, survive reconnecting and case polling",()=>{
  const game=newGame(),view=viewCase(game,"a"),local=storage(),k=key(game.id,"a");
  const defaults=loadNotebookMarks(local,k,view.hand,view.initialPublicCards);
  const manual=[...defaults.slice(1),mark(game.hands.b[0])];
  local.setItem(k,JSON.stringify(manual));
  assert.deepEqual(loadNotebookMarks(local,k,view.hand,view.initialPublicCards),manual);
  local.setItem(k,"[]");
  assert.deepEqual(loadNotebookMarks(local,k,view.hand,view.initialPublicCards),[]);
  const rematch=newCase(players,game.settings,200,()=>.99),next=viewCase(rematch,"a");
  assert.equal(loadNotebookMarks(local,key(rematch.id,"a"),next.hand,next.initialPublicCards).length,9);
});

test("old saved cases keep existing notes or an empty notebook instead of retroactively auto-marking",()=>{
  const game=newGame(),local=storage(),k=key(game.id,"a");
  delete game.initialPublicCards;
  const restored=restoreCaseTiming(JSON.parse(JSON.stringify(game)),players,500);
  const view=viewCase(restored,"a");
  assert.equal(view.initialPublicCards,undefined);
  assert.deepEqual(restored,game);
  local.setItem(k,'["suspects2"]');
  assert.deepEqual(loadNotebookMarks(local,k,view.hand,view.initialPublicCards),["suspects2"]);
  const empty=storage();
  assert.deepEqual(loadNotebookMarks(empty,k,view.hand,view.initialPublicCards),[]);
});

test("table initializes notes by case/user key only and keeps the manual checkbox handler",()=>{
  const table=readFileSync(new URL("../src/components/detetives/DetectiveTable.tsx",import.meta.url),"utf8");
  assert.match(table,/loadNotebookMarks\(localStorage,storageKey,g\.hand,g\.initialPublicCards\).*\[storageKey\]/);
  assert.match(table,/checked=\{marks\.includes\(key\+i\)\} onChange=\{\(\)=>toggle\(key\+i\)\}/);
  assert.match(table,/localStorage\.setItem\(storageKey,JSON\.stringify\(next\)\)/);
});
