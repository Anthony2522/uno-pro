// Optional durable state for a single UNO Pro Node instance.
// Configure UPSTASH_REDIS_REST_URL/TOKEN on Render; NEVER send the token to the browser.
import {store} from "./game.js";
import {dosRooms} from "./dosRooms.js";
import {azRooms} from "./apocalipseRooms.js";
import {restoreTiming} from "./apocalipse/game.js";
import {detectiveRooms} from "./detetivesRooms.js";
import {restoreCaseTiming} from "./detetives.js";
import {mercyRooms} from "./noMercyRooms.js";
import {GOOGLE_SESSION_TTL} from "./googleAuth.js";
import fs from "node:fs/promises";
import path from "node:path";
const url=process.env.UPSTASH_REDIS_REST_URL?.replace(/\/$/,"");
const token=process.env.UPSTASH_REDIS_REST_TOKEN;
const key=process.env.UNO_REDIS_KEY||"unopro:live-state:v1";
const filePath=process.env.UNO_STATE_FILE||path.join(process.cwd(),".uno-state.json");
export const remotePersistenceEnabled=()=>Boolean(url&&token);
export const persistenceEnabled=()=>true;
export function serializeState(){
  return {version:1,saved_at:Date.now(),
    dos_rooms:[...dosRooms.values()],
    mercy_rooms:[...mercyRooms.values()],
    az_rooms:[...azRooms.values()],
    detective_rooms:[...detectiveRooms.values()],
    guests:[...store.guestsById.values()].map(g=>({...g})),
    tokens:[...store.guestsByHash].map(([hash,guest])=>[hash,guest.id]),
    rooms:[...store.rooms.values()].map(r=>({
      ...r,hands:[...r.hands].map(([id,hand])=>[id,hand])
    }))
  };
}
export function hydrateState(snapshot){
  if(!snapshot||snapshot.version!==1||!Array.isArray(snapshot.guests)||!Array.isArray(snapshot.rooms)||
    !Array.isArray(snapshot.tokens))throw Error("Invalid UNO Pro save format");
  const guests=new Map(),tokens=new Map(),rooms=new Map(),codes=new Map();
  for(const guest of snapshot.guests){
    if(!guest||typeof guest.id!=="string")continue;
    // Never migrate legacy password-based administrator flags into Google grants.
    delete guest.is_dev;
    delete guest.dev_token_hash;
    if (!guest.google_sub || !Array.isArray(guest.google_admin_sessions)) {
      delete guest.google_admin_sessions;
    } else {
      guest.google_admin_sessions = guest.google_admin_sessions.filter(hash =>
        typeof hash === "string" && /^[a-f0-9]{64}$/.test(hash) &&
        Number.isFinite(guest.session_expires?.[hash]) && guest.session_expires[hash] > Date.now());
    }
    guests.set(guest.id,guest);
  }
  for(const [hash,id] of snapshot.tokens){
    if(typeof hash !== "string" || !guests.has(id)) continue;
    const guest = guests.get(id);
    if (guest.google_sub && guest.session_expires?.[hash] === undefined) {
      guest.session_expires ??= {};
      guest.session_expires[hash] = Date.now() + GOOGLE_SESSION_TTL;
    }
    if (!(guest.session_expires?.[hash] <= Date.now())) tokens.set(hash, guest);
  }
  for(const r of snapshot.rooms){
    if(!r||typeof r.id!=="string"||typeof r.code!=="string"||!Array.isArray(r.hands))continue;
    const room={...r,hands:new Map(r.hands)};
    rooms.set(room.id,room);codes.set(room.code,room);
  }
  dosRooms.clear();
  for(const r of snapshot.dos_rooms??[])if(r&&typeof r.code==="string"&&Array.isArray(r.players))dosRooms.set(r.code,r);
  mercyRooms.clear();
  for(const r of snapshot.mercy_rooms??[])if(r&&typeof r.code==="string"&&Array.isArray(r.players))mercyRooms.set(r.code,r);
  azRooms.clear();
  for(const r of snapshot.az_rooms??[])if(r&&typeof r.code==="string"&&Array.isArray(r.players)){
    if(r.game)r.game=restoreTiming(r.game,r.players);
    azRooms.set(r.code,r);
  }
  detectiveRooms.clear();
  for(const r of snapshot.detective_rooms??[])if(r&&typeof r.code==="string"&&Array.isArray(r.players)){
    if(r.game)r.game=restoreCaseTiming(r.game,r.players);
    detectiveRooms.set(r.code,r);
  }
  store.guestsById=guests;store.guestsByHash=tokens;
  store.rooms=rooms;store.roomsByCode=codes;
}
export async function redisCommand(...args){
  if(!remotePersistenceEnabled())throw new Error("Redis is not configured");
  const response=await fetch(url,{method:"POST",headers:{
    Authorization:"Bearer "+token,"Content-Type":"application/json"
  },body:JSON.stringify(args),signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw Error("Upstash Redis HTTP "+response.status);
  const data=await response.json();
  if(data.error)throw Error("Upstash Redis: "+String(data.error));
  return data.result;
}
export async function restoreState() {
  const localSnapshot = () => fs.readFile(filePath, "utf8").catch(error => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  try {
    let saved = remotePersistenceEnabled() ? await redisCommand("GET", key) : await localSnapshot();
    if (!saved && remotePersistenceEnabled()) {
      const local = await localSnapshot();
      if (local) {
        // Preserve an existing local snapshot when attaching an empty Redis.
        // An existing Redis snapshot always takes precedence.
        hydrateState(JSON.parse(local));
        const imported = await redisCommand("SET", key, local, "NX");
        saved = imported ? local : await redisCommand("GET", key);
        if (!saved) throw new Error("Could not migrate the local UNO Pro snapshot");
      }
    }
    if (saved) {
      hydrateState(JSON.parse(saved));
      return true;
    }
  } catch (error) {
    console.error("[persistence] could not restore:", error);
    throw error;
  }
  return false;
}
let version=0,savedVersion=0,timer=null,active=null;
export const profilePhotoKey = id => `${key}:profile-photo:${id}`;
export function scheduleSave(){
  if(!persistenceEnabled())return;
  version++;
  if(timer)return;
  timer=setTimeout(()=>{timer=null;void flushState().catch(e=>console.error("[persistence] save failed:",e));},350);
  timer.unref?.();
}
export async function flushState(){
  if(!persistenceEnabled())return;
  if (active) {
    await active;
    return flushState();
  }
  if(savedVersion>=version)return;
  const target=version,payload=JSON.stringify(serializeState());
  active=remotePersistenceEnabled()?redisCommand("SET",key,payload):(async()=>{
    const temp=filePath+".tmp";
    await fs.mkdir(path.dirname(filePath),{recursive:true});
    await fs.writeFile(temp,payload,{encoding:"utf8",mode:0o600});
    await fs.rename(temp,filePath);
  })();
  try{await active;savedVersion=target;}
  finally{active=null}
  if(savedVersion<version){ // Catch updates arriving during an in-flight write.
    await flushState();
  }
}
