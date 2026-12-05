import test from "node:test";
import assert from "node:assert/strict";
import { createServer as httpServer } from "node:http";
import { once } from "node:events";
import sharp from "sharp";

test("profile upload validates, normalizes, and restores photos and room membership through Redis", async () => {
  const database = new Map();
  const redis = httpServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    assert.equal(req.headers.authorization, "Bearer test-only-redis-token");
    const [verb, key, value] = JSON.parse(Buffer.concat(chunks));
    if (verb === "SET") database.set(key, value);
    const result = verb === "GET" ? database.get(key) ?? null : "OK";
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ result }));
  });
  redis.listen(0, "127.0.0.1");
  await once(redis, "listening");
  process.env.UPSTASH_REDIS_REST_URL = "http://127.0.0.1:" + redis.address().port;
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-only-redis-token";
  const { createServer } = await import("../server.js");
  const { restoreState } = await import("../server/persistence.js");
  const { store } = await import("../server/game.js");
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = "http://127.0.0.1:" + server.address().port;
  const rpc = async (name, payload, expected = 200) => {
    const res = await fetch(origin + "/api/rpc/" + name, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
    });
    const body = await res.json();
    assert.equal(res.status, expected, JSON.stringify(body));
    return body.data ?? body.error;
  };

  try {
    const user = await rpc("register_guest", { p_nickname: "Test Profile", p_avatar_index: 4 });
    const other = await rpc("register_guest", { p_nickname: "Other Profile", p_avatar_index: 4 });
    const a = { p_token: user.token };
    const b = { p_token: other.token };
    const { code } = await rpc("create_room", { ...a, p_name: "Profile Room", p_max_players: 5, p_is_public: true });
    const coords = { p_code: code };
    await rpc("join_room", { ...b, ...coords });
    await rpc("add_bot", { ...a, ...coords, p_difficulty: "hard" });
    const initial = await rpc("get_room_state", { ...a, ...coords });
    assert.equal(initial.members.find(member => member.id === user.guest_id).avatar_index, 4);
    assert.equal(initial.members.find(member => member.id === other.guest_id).avatar_index, 4);
    assert.notEqual(initial.members.find(member => member.bot).avatar_index, 4);

    const image = await sharp({
      create: { width: 400, height: 500, channels: 3, background: "#8360b6" },
    }).png().withMetadata().toBuffer();
    const photo = image.toString("base64");
    const upload = { ...a, p_nickname: "New Nickname", p_image: photo };
    await rpc("update_profile", { ...upload, p_token: "fake".repeat(16) }, 401);
    assert.equal((await rpc("update_profile", { ...upload, p_image: Buffer.from("<svg/>").toString("base64") }, 400)).code, "INVALID_PHOTO");
    assert.equal((await rpc("update_profile", { ...upload, p_image: "A".repeat(200_000) }, 413)).code, "PAYLOAD_TOO_LARGE");
    assert.equal((await rpc("update_profile", { ...upload, p_avatar_index: 4 }, 400)).code, "INVALID_PHOTO");

    const profile = await rpc("update_profile", upload);
    const state = await rpc("get_room_state", { ...b, ...coords });
    assert.equal(state.members.find(member => member.id === user.guest_id).avatar_url, profile.avatar_url);
    assert.equal(state.members.find(member => member.id === user.guest_id).nickname, "New Nickname");
    assert.equal(state.members.find(member => member.id === other.guest_id).avatar_index, 4);
    const response = await fetch(origin + profile.avatar_url);
    assert.equal(response.headers.get("Content-Type"), "image/webp");
    const normalized = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.equal(normalized.width, 256);
    assert.equal(normalized.height, 256);
    assert.equal(normalized.exif, undefined);
    assert.equal((await fetch(origin + "/profile-photos/not-an-image.webp")).status, 404);

    store.guestsById.clear();
    store.roomsByCode.clear();
    store.rooms.clear();
    store.guestsByHash.clear();
    assert.equal(await restoreState(), true);
    const restored = await rpc("whoami", a);
    assert.equal(restored.avatar_url, profile.avatar_url);
    assert.equal(restored.room_code, code);
    assert.ok([...database.keys()].some(key => key.includes(":profile-photo:")));
    const snapshot = JSON.parse(database.get("unopro:live-state:v1"));
    assert.equal(snapshot.guests.find(guest => guest.id === user.guest_id).avatar_url, profile.avatar_url);
    assert.ok(!JSON.stringify(snapshot).includes(photo));
    await rpc("update_profile", { ...a, p_nickname: "New Nickname", p_avatar_index: 12 });
    assert.equal((await rpc("whoami", a)).avatar_url, null);
  } finally {
    await new Promise(resolve => server.close(resolve));
    await new Promise(resolve => redis.close(resolve));
  }
});
