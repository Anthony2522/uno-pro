import { test } from "node:test";
import assert from "node:assert/strict";
import { AVATAR_COUNT, preferredAvatar, assignRoomAvatars } from "../server/avatars.js";
import { existsSync } from "node:fs";

const group = (n, prefix = "player") => Array.from({length:n}, (_,i)=>({guest_id:prefix+i}));

test("all avatar assets exist and guest assignments stay in range", () => {
  for(let i=0;i<AVATAR_COUNT;i++) {
    assert.ok(existsSync(new URL("../public/avatars/avatar-"+String(i+1).padStart(2,"0")+".webp", import.meta.url)));
  }
  for(const m of group(100)) assert.ok(preferredAvatar(m.guest_id)>=0 && preferredAvatar(m.guest_id)<AVATAR_COUNT);
});

test("new arrivals keep existing portraits and use all distinct slots before repeating", () => {
  const members=group(20);
  for(let i=1;i<=20;i++) {
    const old=members.slice(0,i-1).map(m=>m.avatar_index);
    const current=members.slice(0,i);
    assignRoomAvatars(current);
    assert.equal(new Set(current.map(m=>m.avatar_index)).size,Math.min(i,AVATAR_COUNT));
    if(i<=AVATAR_COUNT) assert.deepEqual(current.slice(0,-1).map(m=>m.avatar_index),old);
  }
  const snapshot=members.map(m=>m.avatar_index);
  assignRoomAvatars(members);
  assert.deepEqual(members.map(m=>m.avatar_index),snapshot);
  const remaining=members.slice(6);
  assignRoomAvatars(remaining);
  assert.equal(new Set(remaining.map(m=>m.avatar_index)).size,AVATAR_COUNT);
});

test("active players have priority over spectators, and reconnects retain the same room portraits", () => {
  const active=group(14);
  const spectators=group(10,"spectator").map(m=>({...m,spectator:true}));
  assignRoomAvatars([...spectators,...active]);
  assert.equal(new Set(active.map(m=>m.avatar_index)).size,14);
  const saved=JSON.parse(JSON.stringify([...spectators,...active]));
  assignRoomAvatars(saved);
  assert.deepEqual(saved.map(m=>m.avatar_index),[...spectators,...active].map(m=>m.avatar_index));
});

test("human profiles keep their preferred avatar in rooms even when portraits collide",()=>{
  const members=group(20);assignRoomAvatars(members,()=>true);
  for(const m of members)assert.equal(m.avatar_index,preferredAvatar(m.guest_id));
});
