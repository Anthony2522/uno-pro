import { randomBytes } from "node:crypto";
import { RpcError, store } from "./game.js";
import { pickBotName } from "./botNames.js";
import { newGame, normalizeSettings, actGame, viewGame, tickGame, departGame } from "./apocalipse/game.js";
import { startTracking, recordFinished, publicStats, publicWallet } from "./onlineStats.js";
export const azRooms = new Map();
export const AZ_RPC = [
  "list",
  "create",
  "join",
  "state",
  "start",
  "action",
  "bot",
  "settings",
  "leave",
  "delete",
  "rematch",
].map((x) => "az_" + x);
const fail = (code, status = 400) => {
  throw new RpcError(code, status);
};
function player(profile) {
  return {
    id: profile.guest_id,
    name: profile.nickname,
    avatar_index: profile.avatar_index,
    avatar_url: profile.avatar_url,
  };
}
function summary(r) {
  return {
    code: r.code,
    name: r.name,
    host: r.host,
    public: r.public,
    max: r.max,
    count: r.players.length,
    status: r.game && r.game.phase !== "finished" ? "playing" : "waiting",
    players: r.players.map((p) =>
      p.bot
        ? p
        : {
            ...p,
            online_stats: publicStats(store.guestsById.get(p.id)),
            wallet: publicWallet(store.guestsById.get(p.id)),
          },
    ),
    settings: r.settings,
  };
}
const visible = (r, id) => ({ ...summary(r), me: id, game: r.game ? viewGame(r.game, id) : null });
const requireHost = (r, id) => {
  if (r.host !== id) fail("NOT_HOST", 403);
};
function settings(r) {
  try {
    return normalizeSettings(r);
  } catch {
    fail("INVALID_SETTINGS");
  }
}
function finish(r) {
  recordFinished(r, store.guestsById);
}
export function azRpc(fn, args, profile, dev = false) {
  const id = profile.guest_id;
  if (fn === "az_list")
    return {
      rooms: [...azRooms.values()].filter((r) => r.public).map(summary),
      mine: [...azRooms.values()].filter((r) => r.players.some((p) => p.id === id)).map(summary),
    };
  if (fn === "az_create") {
    if (azRooms.size >= 300) fail("ROOM_LIMIT", 429);
    const name = typeof args.name === "string" ? args.name.trim() : "",
      max = args.max;
    if (name.length < 2 || name.length > 32 || !Number.isInteger(max) || max < 2 || max > 8)
      fail("INVALID_SETTINGS");
    let code;
    do {
      code = "Z" + randomBytes(3).toString("hex").toUpperCase();
    } while (azRooms.has(code));
    const r = {
      code,
      name,
      host: id,
      max,
      public: args.public === true,
      players: [player(profile)],
      settings: settings(args.settings),
      game: null,
      updated: Date.now(),
    };
    azRooms.set(code, r);
    return visible(r, id);
  }
  const r = azRooms.get(String(args.code ?? "").toUpperCase());
  if (!r) fail("ROOM_NOT_FOUND", 404);
  const member = r.players.find((p) => p.id === id),
    playing = r.game && r.game.phase !== "finished";
  if (fn === "az_delete") {
    if (r.host !== id && !(dev && r.public)) fail("NOT_HOST", 403);
    azRooms.delete(r.code);
    return null;
  }
  if (fn === "az_join") {
    if (!member) {
      if (playing) fail("GAME_STARTED", 409);
      if (r.players.length >= r.max) fail("ROOM_FULL", 409);
      r.players.push(player(profile));
    }
    if (dev) r.host = id;
    r.updated = Date.now();
    return visible(r, id);
  }
  if (!member) fail("NOT_MEMBER", 403);
  // Polling counts as activity even when a human takes a long time to decide.
  if (fn === "az_state") {
    r.updated = Date.now();
    return visible(r, id);
  }
  r.updated = Date.now();
  switch (fn) {
    case "az_start":
    case "az_rematch":
      requireHost(r, id);
      if (playing || r.players.length < 2) fail("INVALID_PLAYERS");
      r.game = newGame(r.players, r.settings);
      startTracking(r, "apocalipse", store.guestsById);
      break;
    case "az_settings":
      requireHost(r, id);
      if (playing) fail("GAME_STARTED");
      r.settings = settings(args.settings);
      break;
    case "az_bot": {
      requireHost(r, id);
      if (playing) fail("GAME_STARTED");
      if (args.remove) r.players = r.players.filter((p) => !p.bot || p.id !== args.remove);
      else {
        if (r.players.length >= r.max) fail("ROOM_FULL");
        r.players.push({
          id: "bot-" + randomBytes(8).toString("hex"),
          name: pickBotName(r.players.map((p) => p.name)),
          bot: true,
          hard: args.hard !== false,
        });
      }
      break;
    }
    case "az_action":
      if (!playing) fail("INVALID_ACTION");
      if (args.seq !== r.game.seq) fail("STALE_STATE", 409);
      try {
        r.game = actGame(r.game, id, args.action);
      } catch (e) {
        fail(e.message);
      }
      finish(r);
      break;
    case "az_leave":
      if (playing) r.game = departGame(r.game, id);
      r.players = r.players.filter((p) => p.id !== id);
      if (r.host === id) r.host = r.players.find((p) => !p.bot)?.id ?? null;
      finish(r);
      if (!r.players.some((p) => !p.bot)) azRooms.delete(r.code);
      return null;
    default:
      fail("UNKNOWN_FUNCTION", 404);
  }
  return visible(r, id);
}
export function sweepApocalipse(now = Date.now()) {
  let changed = false;
  for (const [code, r] of azRooms) {
    if (now - r.updated > 24 * 60 * 60 * 1000) {
      azRooms.delete(code);
      changed = true;
      continue;
    }
    if (!r.game || r.game.phase === "finished") continue;
    const next = tickGame(r.game, r.players, now);
    if (next !== r.game) {
      r.game = next;
      finish(r);
      changed = true;
    }
  }
  return changed;
}
