import test from "node:test";
import assert from "node:assert/strict";
import {proRpc,proSweep} from "../server/pro.js";
import {store} from "../server/game.js";
test("eight-second dealing freezes turns and protects the first full turn",()=>{
  const a=proRpc("register_guest",{p_nickname:"Dealer"});
  const b=proRpc("register_guest",{p_nickname:"Player"});
  const {code}=proRpc("create_room",{p_token:a.token,p_name:"Deal test",p_max_players:2});
  proRpc("join_room",{p_token:b.token,p_code:code});
  const before=Date.now();
  proRpc("start_game",{p_token:a.token,p_code:code,p_deal_animation:true});
  const r=store.roomsByCode.get(code),g=r.game;
  assert.ok(g.deal_ends_at>=before+8000);
  assert.equal(g.turn_started_at,g.deal_ends_at);
  const seq=g.seq;
  proSweep();assert.equal(g.seq,seq);
  for(const fn of ["play_card","draw_card","end_turn","call_uno","catch_uno"])
    assert.throws(()=>proRpc(fn,{p_token:a.token,p_code:code}),/DEALING_CARDS/);
  const state=proRpc("get_room_state",{p_token:a.token,p_code:code});
  assert.equal(Date.parse(state.game.deal_ends_at),g.deal_ends_at);
  assert.equal(state.game.my_hand.length,8);
  g.deal_ends_at=Date.now()-1;g.turn_started_at=Date.now();
  assert.doesNotThrow(()=>proRpc("get_room_state",{p_token:a.token,p_code:code}));
});
