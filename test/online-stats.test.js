import {test} from "node:test";
import assert from "node:assert/strict";
import {publicStats,publicWallet,unoReward,startTracking,recordFinished,claimOfflineRewards} from "../server/onlineStats.js";
const people=()=>new Map([["a",{}],["b",{}],["c",{}],["bot",{bot:true}],["spectator",{}]]);
test("UNO counts once, excludes bots and spectators, respects configured winners",()=>{
  const guests=people(),r={game:{status:"playing",turn_order:["a","b","c","bot"],winners_target:2}};
  startTracking(r,"uno",guests);
  assert.equal(recordFinished(r,guests),false);
  Object.assign(r.game,{status:"finished",winner_id:"a",placements:[{id:"a",rank:1},{id:"b",rank:2}]});
  assert.equal(recordFinished(r,guests),true);
  const restored=JSON.parse(JSON.stringify(r));
  assert.equal(recordFinished(restored,guests),false);
  assert.deepEqual(publicStats(guests.get("a")),{uno:{played:1,winRate:100}});
  assert.deepEqual(publicStats(guests.get("b")),{uno:{played:1,winRate:100}});
  assert.deepEqual(publicStats(guests.get("c")),{uno:{played:1,winRate:0}});
  assert.deepEqual(publicStats(guests.get("bot")),{});
  assert.deepEqual(publicStats(guests.get("spectator")),{});
  r.game={status:"playing",turn_order:["a","b"],winners_target:1};
  startTracking(r,"uno",guests);
  Object.assign(r.game,{status:"finished",winner_id:"b",placements:[{id:"b",rank:1},{id:"a",rank:2}]});
  recordFinished(r,guests);
  assert.deepEqual(publicStats(guests.get("a")),{uno:{played:2,winRate:50}});
});
test("DOS counts complete matches, not individual rounds; isolated from UNO",()=>{
  const guests=people(),r={game:{ids:["a","b"],phase:"play"}};
  startTracking(r,"dos",guests);
  r.game={...r.game,phase:"round-end",roundWinner:"b"};
  assert.equal(recordFinished(r,guests),false);
  r.game={...r.game,phase:"finished",winner:"a"};
  assert.equal(recordFinished(r,guests),true);
  assert.deepEqual(publicStats(guests.get("a")),{dos:{played:1,winRate:100}});
  assert.deepEqual(publicStats(guests.get("b")),{dos:{played:1,winRate:0}});
});
test("untracked old or offline matches never count; online solo and abandonments count at completion",()=>{
  const guests=people(),r={game:{status:"finished",winner_id:"a",turn_order:["a","bot"]}};
  assert.equal(recordFinished(r,guests),false);
  r.game={status:"playing",turn_order:["a","bot"],winners_target:1};
  startTracking(r,"uno",guests);
  r.game={...r.game,status:"finished",winner_id:"bot",turn_order:["bot"]};
  recordFinished(r,guests);
  assert.deepEqual(publicStats(guests.get("a")),{uno:{played:1,winRate:0}});
});

test("UNO reward matrix: second is distinct from last, including two contestants",()=>{
  for(const [rank,total,humans,coins,diamonds] of [
    [1,2,1,15,1],[2,2,1,5,0],[1,2,2,25,3],[2,2,2,5,0],
    [1,4,1,15,1],[2,4,1,10,0],[3,4,1,5,0],[4,4,1,5,0],
    [1,4,2,25,3],[2,4,2,15,1],[3,4,2,5,0],[4,4,2,5,0],[Infinity,4,2,5,0]
  ]) assert.deepEqual(unoReward(rank,total,humans),{coins,diamonds});
});
test("wallets persist, accumulate across games, and are credited exactly once",()=>{
  const guests=people(),r={game:{status:"playing",turn_order:["a","b","c","bot"],winners_target:2}};
  startTracking(r,"uno",guests);
  Object.assign(r.game,{status:"finished",winner_id:"a",placements:[{id:"a",rank:1},{id:"b",rank:2}],turn_order:["b","c","bot"]});
  assert.equal(recordFinished(r,guests),true);
  assert.deepEqual(publicWallet(guests.get("a")),{coins:25,diamonds:3});
  assert.deepEqual(publicWallet(guests.get("b")),{coins:15,diamonds:1});
  assert.deepEqual(publicWallet(guests.get("c")),{coins:5,diamonds:0});
  for(const id of ["bot","spectator"])assert.deepEqual(publicWallet(guests.get(id)),{coins:0,diamonds:0});
  const saved=JSON.parse(JSON.stringify({room:r,guests:[...guests]}));
  const restoredGuests=new Map(saved.guests);
  assert.equal(recordFinished(saved.room,restoredGuests),false);
  assert.deepEqual(publicWallet(restoredGuests.get("a")),{coins:25,diamonds:3});
  r.game={status:"playing",turn_order:["a","bot"]};startTracking(r,"uno",guests);
  Object.assign(r.game,{status:"finished",winner_id:"bot",placements:[{id:"bot",rank:1},{id:"a",rank:2}]});
  recordFinished(r,guests);
  assert.deepEqual(publicWallet(guests.get("a")),{coins:30,diamonds:3});
});
test("original humans determine reward and unplaced leavers cannot farm it",()=>{
  const guests=people(),r={game:{status:"playing",turn_order:["a","b","bot"],winners_target:2}};
  startTracking(r,"uno",guests);
  Object.assign(r.game,{status:"finished",winner_id:"a",placements:[{id:"a",rank:1}],turn_order:["a","bot"]});
  recordFinished(r,guests);
  assert.deepEqual(publicWallet(guests.get("a")),{coins:25,diamonds:3});
  assert.deepEqual(publicWallet(guests.get("b")),{coins:0,diamonds:0});
});
test("DOS, legacy markers and untracked offline matches do not mint currency",()=>{
  const guests=people(),r={game:{ids:["a","b"],phase:"play"}};
  startTracking(r,"dos",guests);Object.assign(r.game,{phase:"finished",winner:"a"});recordFinished(r,guests);
  r.game={status:"finished",turn_order:["a","bot"],winner_id:"a"};r.online_stats_match={game:"uno",ids:["a"],recorded:false};
  recordFinished(r,guests);
  assert.deepEqual(publicWallet(guests.get("a")),{coins:0,diamonds:0});
});

test("offline receipts add solo rewards to shared wallet, persist and deduplicate",()=>{
  const g={wallet:{coins:25,diamonds:3}};
  const a={id:"uno:room-123:1",game:"uno",rank:1,players:2},b={id:"mercy:room-456",game:"mercy",rank:2,players:3};
  assert.deepEqual(claimOfflineRewards(g,[a,b]).wallet,{coins:50,diamonds:4});
  const restored=JSON.parse(JSON.stringify(g));
  assert.deepEqual(claimOfflineRewards(restored,[a,b]).wallet,{coins:50,diamonds:4});
  assert.equal(claimOfflineRewards(restored,[{...a,id:"fake-12345",rank:0}]),null);
  assert.equal(claimOfflineRewards(restored,[{...a,game:"sandbox"}]),null);
});
