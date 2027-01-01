// UNO Pro — Node server for Render (or any Node host).
// Serves the built React app from dist/, the game API at /api/rpc and live updates at /api/events.
// Rooms run in memory and can be restored from persistent storage.
import http from "node:http";
import { renderSocialPreview } from "./server/socialPreview.js";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { RpcError, store } from "./server/game.js";
import { publicStats, publicWallet, startTracking, recordFinished, claimOfflineRewards } from "./server/onlineStats.js";
import { DOS_RPC, dosRpc, sweepDos, dosRooms } from "./server/dosRooms.js";
import { AZ_RPC, azRpc, sweepApocalipse } from "./server/apocalipseRooms.js";
import { DETECTIVE_RPC, detectiveRpc, sweepDetectives } from "./server/detetivesRooms.js";
import { MERCY_RPC, mercyRpc, sweepMercy } from "./server/noMercyRooms.js";
import { proRpc as rpc, RPC_NAMES, onBumpPro as onBump, proSweep as sweep } from "./server/pro.js";
import { TokenBucket } from "./server/rateLimit.js";
import { scheduleSave, restoreState, flushState, persistenceEnabled } from "./server/persistence.js";
import { maxProfileBody, photosEnabled, retainLinkedPhoto, saveProfile, serveProfilePhoto } from "./server/profilePhotos.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(__dirname, "dist");
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "0.0.0.0";
const MAX_BODY = 8 * 1024;

// ---------- rate limits ----------
// Generous per-IP buckets: friends on the same Wi-Fi share one IP.
const ipLimiter = new TokenBucket({ capacity: 150, refillPerSec: 40 });
const registerLimiter = new TokenBucket({ capacity: 15, refillPerSec: 15 / 600 }); // ~15 new nicknames / 10 min / IP
const createLimiter = new TokenBucket({ capacity: 10, refillPerSec: 10 / 60 });
const googleLimiter = new TokenBucket({ capacity: 30, refillPerSec: 30 / 600 });
const profileLimiter = new TokenBucket({ capacity: 20, refillPerSec: 20 / 600 });
const SSE_PER_IP = 40;
const sseCount = new Map();

function clientIp(req) {
  const xff = req.headers["x-forwarded-for"];
  if (typeof xff === "string" && xff) return xff.split(",")[0].trim();
  return req.socket.remoteAddress || "unknown";
}

// ---------- SSE (data-free "doorbell": clients re-fetch their own state) ----------
const subs = { lobby: new Set(), room: new Map() };

function send(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    /* socket gone; close handler cleans up */
  }
}

onBump((scope, code) => {
  scheduleSave();
  if (scope === "lobby") for (const res of subs.lobby) send(res, "bump", { scope: "lobby" });
  else {
    const set = subs.room.get(code);
    if (set) for (const res of set) send(res, "bump", { scope: "room" });
  }
});

function accountIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  return (process.env.RENDER && typeof forwarded === "string" ? forwarded.split(",").at(-1)?.trim() : null)
    || req.socket.remoteAddress || "unknown";
}

function handleEvents(req, res, url) {
  const ip = clientIp(req);
  const scope = url.searchParams.get("scope");
  const code = (url.searchParams.get("code") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (scope !== "lobby" && !(scope === "room" && code.length >= 4 && code.length <= 10)) {
    return json(res, 400, { error: { code: "BAD_REQUEST", message: "BAD_REQUEST" } });
  }
  const open = sseCount.get(ip) || 0;
  if (open >= SSE_PER_IP) return json(res, 429, { error: { code: "RATE_LIMITED", message: "Muitas conexões abertas. Feche algumas abas." } });
  sseCount.set(ip, open + 1);

  res.writeHead(200, {
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 3000\n\n");
  send(res, "ready", { scope });

  let set;
  if (scope === "lobby") set = subs.lobby;
  else {
    set = subs.room.get(code);
    if (!set) subs.room.set(code, (set = new Set()));
  }
  set.add(res);
  const hb = setInterval(() => {
    try {
      res.write(`: ping ${Date.now()}\n\n`);
    } catch {
      /* ignore */
    }
  }, 20_000);

  const cleanup = () => {
    clearInterval(hb);
    set.delete(res);
    if (scope === "room" && set.size === 0) subs.room.delete(code);
    const c = (sseCount.get(ip) || 1) - 1;
    if (c <= 0) sseCount.delete(ip);
    else sseCount.set(ip, c);
  };
  req.on("close", cleanup);
}

// Capture room references before an operation: a leave or timeout may delete a
// room as it finishes. No browser/local engine calls this server-only wrapper.
function recordResults(rooms) {
  let changed = false;
  for (const room of rooms) if (recordFinished(room, store.guestsById)) changed = true;
  if (changed) scheduleSave();
}
function trackedRpc(fn, args, profile, isDev = false) {
  const dos = DOS_RPC.includes(fn);
  const rooms = dos ? dosRooms : store.roomsByCode;
  const before = [...rooms.values()].filter(r => r.online_stats_match && !r.online_stats_match.recorded);
  const data = dos ? dosRpc(fn, args, profile, isDev) : rpc(fn, args);
  if (fn === "start_game" || fn === "dos_start" || fn === "dos_rematch") {
    const room = rooms.get(String(dos ? args.code : args.p_code).trim().toUpperCase());
    if (startTracking(room, dos ? "dos" : "uno", store.guestsById)) scheduleSave();
  }
  recordResults(before);
  if (fn === "whoami") {
    const guest = store.guestsById.get(data.guest_id);
    data.online_stats = publicStats(guest);
    data.wallet = publicWallet(guest);
  }
  if (fn === "get_room_state") {
    for (const m of data.members) if (!m.bot) {
      const guest = store.guestsById.get(m.id);
      m.online_stats = publicStats(guest);
      m.wallet = publicWallet(guest);
    }
  }
  if (dos && data?.players) {
    for (const p of data.players) if (!p.bot) {
      const guest = store.guestsById.get(p.id);
      p.online_stats = publicStats(guest);
      p.wallet = publicWallet(guest);
    }
  }
  return data;
}

// ---------- RPC ----------
function json(res, status, body) {
  const s = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(s),
  });
  res.end(s);
}

function readBody(req, limit = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new RpcError("PAYLOAD_TOO_LARGE", 413));
        chunks.length = 0;
      } else chunks.push(c);
    });
    req.on("end", () => { if (size <= limit) resolve(Buffer.concat(chunks).toString("utf8")); });
    req.on("error", reject);
  });
}

async function handleRpc(req, res, url) {
  if (req.method !== "POST") return json(res, 405, { error: { code: "METHOD_NOT_ALLOWED", message: "METHOD_NOT_ALLOWED" } });
  const ip = clientIp(req);
  if (!ipLimiter.take(ip)) {
    return json(res, 429, { error: { code: "RATE_LIMITED", message: "Muitas ações em pouco tempo. Aguarde um instante." } });
  }
  const fromPath = url.pathname.slice("/api/rpc".length).replace(/^\//, "");
  if (fromPath === "update_profile" && !profileLimiter.take(accountIp(req))) {
    return json(res, 429, { error: { code: "RATE_LIMITED", message: "RATE_LIMITED" } });
  }
  let body;
  try {
    const limit = fromPath === "update_profile" ? maxProfileBody : fromPath === "google_login" ? 24 * 1024 : MAX_BODY;
    const raw = await readBody(req, limit);
    body = raw ? JSON.parse(raw) : {};
  } catch (e) {
    const status = e instanceof RpcError ? e.status : 400;
    const code = e instanceof RpcError ? e.code : "BAD_REQUEST";
    return json(res, status, { error: { code, message: code } });
  }
  // Accept POST /api/rpc/<fn> {args} or POST /api/rpc {fn, args}
  const fn = fromPath || (body && typeof body.fn === "string" ? body.fn : "");
  const args = (fromPath ? body : body?.args) ?? {};
  if (!RPC_NAMES.includes(fn) && !DOS_RPC.includes(fn) && !MERCY_RPC.includes(fn) && !AZ_RPC.includes(fn) && !DETECTIVE_RPC.includes(fn) && fromPath !== "update_profile" && fn !== "claim_offline_rewards") return json(res, 404, { error: { code: "UNKNOWN_FUNCTION", message: "UNKNOWN_FUNCTION" } });
  if (fn === "register_guest" && !registerLimiter.take(ip)) {
    return json(res, 429, { error: { code: "RATE_LIMITED", message: "Muitos apelidos criados. Tente de novo em alguns minutos." } });
  }
  if (["google_login", "google_challenge"].includes(fn) && !googleLimiter.take(accountIp(req))) {
    return json(res, 429, { error: { code: "RATE_LIMITED", message: "RATE_LIMITED" } });
  }
  if (["create_room","dos_create","mercy_create","detective_create","az_create"].includes(fn) && !createLimiter.take(ip)) {
    return json(res, 429, { error: { code: "RATE_LIMITED", message: "Muitas salas criadas. Aguarde um minuto." } });
  }
  try {
    if(fn==="claim_offline_rewards"){
      const profile=await rpc("whoami",{p_token:args.p_token});
      const result=claimOfflineRewards(store.guestsById.get(profile.guest_id),args.receipts);
      if(!result)throw new RpcError("INVALID_ACTION",400);
      scheduleSave();await flushState();
      return json(res,200,{data:result});
    }
    if (AZ_RPC.includes(fn)) {
      const profile=await rpc("whoami",{p_token:args.p_token});
      const {is_dev}=await rpc("dev_status",{p_token:args.p_token});
      const data=azRpc(fn,args,profile,is_dev);
      if(!["az_list","az_state"].includes(fn))scheduleSave();
      return json(res,200,{data});
    }
    if (DETECTIVE_RPC.includes(fn)) {
      const profile=await rpc("whoami",{p_token:args.p_token});
      const {is_dev}=await rpc("dev_status",{p_token:args.p_token});
      const data=detectiveRpc(fn,args,profile,is_dev);
      if(!["detective_list","detective_state"].includes(fn))scheduleSave();
      return json(res,200,{data});
    }
    if (MERCY_RPC.includes(fn)) {
      const profile = await rpc("whoami",{p_token:args.p_token});
      const {is_dev} = await rpc("dev_status",{p_token:args.p_token});
      const data = mercyRpc(fn,args,profile,is_dev);
      if(!["mercy_list","mercy_state"].includes(fn))scheduleSave();
      return json(res,200,{data});
    }
    const data = DOS_RPC.includes(fn) ? trackedRpc(fn,args,await rpc("whoami",{p_token:args.p_token}),(await rpc("dev_status",{p_token:args.p_token})).is_dev) : await (fn === "update_profile" ? saveProfile(args) : trackedRpc(fn, args));
    if (DOS_RPC.includes(fn) && !["dos_state","dos_list"].includes(fn)) scheduleSave();
    if (fn === "auth_config") data.profile_photos_configured = photosEnabled();
    if (["register_guest", "google_login", "logout"].includes(fn)) scheduleSave();
    if (fn === "google_login" && args.p_token) await retainLinkedPhoto(data.avatar_url);
    if (["google_login", "logout"].includes(fn)) await flushState();
    return json(res, 200, { data });
  } catch (e) {
    if (e instanceof RpcError) return json(res, e.status, { error: { code: e.code, message: e.code } });
    console.error(`[rpc ${fn}]`, e);
    return json(res, 500, { error: { code: "INTERNAL", message: "Erro interno no servidor." } });
  }
}

// ---------- static files + SPA fallback ----------
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
  ".map": "application/json",
};

function serveFile(res, file, status = 200, req) {
  const ext = path.extname(file).toLowerCase();
  const immutable = file.includes(`${path.sep}assets${path.sep}`);
  res.writeHead(status, {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Content-Length": fs.statSync(file).size,
    "Cache-Control": immutable ? "public, max-age=31536000, immutable" : "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  if (req?.method === "HEAD") return res.end();
  fs.createReadStream(file).pipe(res);
}

function handleStatic(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405);
    return res.end();
  }
  let rel;
  try {
    rel = decodeURIComponent(url.pathname);
  } catch {
    rel = "/";
  }
  const file = path.normalize(path.join(DIST, rel));
  if (file.startsWith(DIST + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) {
    return serveFile(res, file, 200, req);
  }
  const index = path.join(DIST, "index.html");
  if (!fs.existsSync(index)) {
    res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
    return res.end("Build não encontrado. Rode `npm install` (que executa `npm run build`) antes de `npm start`.");
  }
  // Missing asset files are real 404s; every other path is an app route (/, /sala/ABC123, …).
  if (rel.startsWith("/assets/") || /^\/(?:uno-universe|uno-pro|dos-pro|no-mercy)-share(?:-v\d+)?\.jpg$/.test(rel)) {
    res.writeHead(404);
    return res.end();
  }
  // Social crawlers (WhatsApp, Telegram, Facebook, X) often read only HTML.
  // Resolve the image against the actual public hostname so custom domains and
  // room invite links receive a working absolute HTTPS image URL.
  const forwardedProto = req.headers["x-forwarded-proto"];
  const secure = req.socket.encrypted ||
    (typeof forwardedProto === "string" && forwardedProto.split(",")[0].trim().toLowerCase() === "https");
  const hostHeader = req.headers.host || "";
  const host = /^[a-z0-9.-]+(?::[0-9]{1,5})?$/i.test(hostHeader) ? hostHeader : "localhost";
  const origin = `${secure ? "https" : "http"}://${host}`;
  const html = renderSocialPreview(fs.readFileSync(index, "utf8"), url, origin);
  res.writeHead(200, {
    "Cross-Origin-Opener-Policy": "same-origin-allow-popups",
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": Buffer.byteLength(html),
    "Cache-Control": "no-cache",
    "X-Content-Type-Options": "nosniff",
  });
  if (req.method === "HEAD") return res.end();
  res.end(html);
}

// ---------- server ----------
export function createServer() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (url.pathname === "/api/rpc" || url.pathname.startsWith("/api/rpc/")) {
      handleRpc(req, res, url).catch((e) => {
        console.error(e);
        if (!res.headersSent) json(res, 500, { error: { code: "INTERNAL", message: "Erro interno no servidor." } });
      });
      return;
    }
    if (url.pathname.startsWith("/profile-photos/")) {
      return serveProfilePhoto(req, res, url.pathname).catch(() => {
        console.error("[profile] Could not read stored photo");
        if (!res.headersSent) res.writeHead(503);
        res.end();
      });
    }
    if (url.pathname === "/api/events") return handleEvents(req, res, url);
    if (url.pathname === "/api/health") return json(res, 200, { ok: true, uptime: Math.round(process.uptime()), version: process.env.RENDER_GIT_COMMIT || null });
    if (url.pathname.startsWith("/api/")) return json(res, 404, { error: { code: "NOT_FOUND", message: "NOT_FOUND" } });
    return handleStatic(req, res, url);
  });
  return server;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const server = createServer();
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  const sweeper = setInterval(() => {
    const before = [...store.rooms.values(), ...dosRooms.values()].filter(r => r.online_stats_match && !r.online_stats_match.recorded);
    sweep();
    if(sweepDos())scheduleSave();
    if(sweepMercy())scheduleSave();
    if(sweepApocalipse())scheduleSave();
    if(sweepDetectives())scheduleSave();
    recordResults(before);
  }, 250);
  const limiterGc = setInterval(() => {
    ipLimiter.gc();
    registerLimiter.gc();
    createLimiter.gc();
    googleLimiter.gc();
    profileLimiter.gc();
  }, 60_000);
  restoreState().then(restored => {
    console.log(`[startup] persistent state: ${persistenceEnabled() ? (restored ? "restored" : "fresh") : "not configured"}`);
    server.listen(PORT, HOST, () => console.log(`UNO Pro ouvindo em http://${HOST}:${PORT}`));
  }).catch(error=>{
    console.error("[startup] refusing to serve without configured persistent state:", error);
    process.exitCode=1;clearInterval(sweeper);clearInterval(limiterGc);
  });
  const stop = () => {
    clearInterval(sweeper);
    clearInterval(limiterGc);
    server.close(async () => {
      try { await flushState(); } catch(e) { console.error("[shutdown] flush failed:",e); }
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
