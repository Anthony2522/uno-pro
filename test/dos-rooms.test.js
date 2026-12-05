import test from "node:test";
import assert from "node:assert/strict";
import {dosRpc,dosRooms} from "../server/dosRooms.js";
const a={guest_id:"dos-a",nickname:"Alice"},b={guest_id:"dos-b",nickname:"Bob"},c={guest_id:"dos-c",nickname:"Carol"};
test("DOS room codes are independent, private, authorized and limited",()=>{
  dosRooms.clear();
  const room=dosRpc("dos_create",{name:"Private DOS",public:false,max:2},a);
  assert.match(room.code,/^D[A-F0-9]{6}$/);
  assert.equal(dosRpc("dos_list",{},c).rooms.length,0);
  assert.throws(()=>dosRpc("dos_state",{code:room.code},b),/NOT_MEMBER/);
  dosRpc("dos_join",{code:room.code},b);
  assert.throws(()=>dosRpc("dos_join",{code:room.code},c),/ROOM_FULL/);
  assert.throws(()=>dosRpc("dos_start",{code:room.code},b),/NOT_HOST/);
  const started=dosRpc("dos_start",{code:room.code},a);
  assert.equal(started.game.hand.length,7);assert.equal(started.game.hands,undefined);assert.equal(started.game.stock,undefined);
  assert.throws(()=>dosRpc("dos_state",{code:room.code},c),/NOT_MEMBER/);
  assert.throws(()=>dosRpc("dos_action",{code:room.code,seq:-1,action:{type:"draw"}},a),/STALE_STATE/);
  dosRooms.clear();
});
