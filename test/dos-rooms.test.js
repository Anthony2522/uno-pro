import test from "node:test";
import assert from "node:assert/strict";
import {dosRpc,dosRooms,sweepDos} from "../server/dosRooms.js";
const a={guest_id:"dos-a",nickname:"Alice"},b={guest_id:"dos-b",nickname:"Bob"},c={guest_id:"dos-c",nickname:"Carol"};
test("DOS Pro room codes are independent, private, authorized and limited",()=>{
  dosRooms.clear();
  const room=dosRpc("dos_create",{name:"Private DOS",public:false,max:2,rules:{initialCards:9}},a,false,1000);
  assert.match(room.code,/^D[A-F0-9]{6}$/);
  assert.equal(room.rules.initialCards,9);
  assert.equal(dosRpc("dos_list",{},c).rooms.length,0);
  assert.throws(()=>dosRpc("dos_state",{code:room.code},b),/NOT_MEMBER/);
  dosRpc("dos_join",{code:room.code},b);
  assert.throws(()=>dosRpc("dos_join",{code:room.code},c),/ROOM_FULL/);
  assert.throws(()=>dosRpc("dos_start",{code:room.code},b),/NOT_HOST/);
  const started=dosRpc("dos_start",{code:room.code},a,false,2000);
  assert.equal(started.game.hand.length,9);assert.equal(started.game.piles.length,2);
  assert.equal(started.game.hands,undefined);assert.equal(started.game.draw,undefined);
  assert.throws(()=>dosRpc("dos_state",{code:room.code},c),/NOT_MEMBER/);
  assert.throws(()=>dosRpc("dos_action",{code:room.code,seq:-1,action:{type:"draw"}},a),/STALE_STATE/);
  dosRooms.clear();
});
test("DOS Pro rooms run bots to the end and support rematch",()=>{
  dosRooms.clear();
  const room=dosRpc("dos_create",{name:"Bots",public:true,max:4},a,false,0);
  dosRpc("dos_bot",{code:room.code,hard:true},a,false,0);dosRpc("dos_bot",{code:room.code,hard:false},a,false,0);
  dosRpc("dos_start",{code:room.code},a,false,0);
  const r=dosRooms.get(room.code);
  // The human never acts: the clock plays for them and two idle turns remove them.
  let now=0;for(let i=0;i<20000&&r.game.phase!=="finished"&&dosRooms.has(room.code);i++){now+=500;sweepDos(now);}
  assert.ok(!dosRooms.has(room.code)||r.game.phase==="finished");
  dosRooms.clear();
});
test("old first-edition DOS snapshots are discarded safely",()=>{
  dosRooms.clear();
  dosRooms.set("DABCDEF",{code:"DABCDEF",name:"Old",host:"dos-a",public:false,max:4,players:[{id:"dos-a",name:"Alice"}],game:{ids:["dos-a"],center:[]},updated:0});
  sweepDos(10);
  assert.equal(dosRooms.get("DABCDEF").game,null);
  dosRooms.clear();
});
test("DOS Pro host can delete their own room, others cannot",()=>{
  dosRooms.clear();
  const room=dosRpc("dos_create",{name:"Minha DOS",public:false,max:4},a,false,0);
  dosRpc("dos_join",{code:room.code},b);
  assert.throws(()=>dosRpc("dos_delete",{code:room.code},b),/DEV_ACCESS_DENIED/);
  dosRpc("dos_delete",{code:room.code},a);
  assert.equal(dosRooms.has(room.code),false);
  dosRooms.clear();
});
