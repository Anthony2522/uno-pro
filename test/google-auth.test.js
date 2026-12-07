import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { proRpc, RPC_NAMES } from "../server/pro.js";
import { googleLogin, isGoogleAdminEmail } from "../server/googleAuth.js";
import { LIMITS, setClock, store, sweep } from "../server/game.js";
import { hydrateState, serializeState } from "../server/persistence.js";

const aud = "google-test-client-id.apps.googleusercontent.com";

function makeJwt(privateKey, claims) {
  const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "unit-test-key", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const input = header + "." + payload;
  return input + "." + crypto.sign("RSA-SHA256", Buffer.from(input), privateKey).toString("base64url");
}

test("Google links safely, verifies nonces and claims, and restores the same profiles after restart", async () => {
  const originalFetch = globalThis.fetch;
  const savedClient = process.env.GOOGLE_CLIENT_ID;
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  process.env.GOOGLE_CLIENT_ID = aud;
  globalThis.fetch = async () => Response.json({
    keys: [{ ...publicKey.export({ format: "jwk" }), kid: "unit-test-key", use: "sig", alg: "RS256" }],
  });
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: "https://accounts.google.com", aud, sub: "google-123", exp: now + 900, iat: now - 2,
    email_verified: true, email: "ordinary@gmail.com", name: "Google Name", picture: "https://example.test/photo" };
  const credential = (token, extra = {}) => makeJwt(privateKey, {
    ...claims, nonce: proRpc("google_challenge", { p_token: token }).nonce, ...extra,
  });

  try {
    const visitor = proRpc("register_guest", { p_nickname: "Tony", p_avatar_index: 7 });
    const room = proRpc("create_room", { p_token: visitor.token, p_name: "Private test", p_max_players: 3, p_is_public: false });
    const legacy = store.guestsById.get(visitor.guest_id);
    legacy.is_dev = true; legacy.dev_token_hash = legacy.tokenHash;
    assert.equal(proRpc("dev_status", { p_token: visitor.token }).is_dev, false);
    assert.ok(!RPC_NAMES.includes("dev_auth"));
    assert.throws(() => proRpc("admin_list_rooms", { p_token: visitor.token }), /DEV_ACCESS_DENIED/);
    const anotherVisitor = proRpc("register_guest", { p_nickname: "Other Visitor" });
    const bound = credential(visitor.token);
    await assert.rejects(proRpc("google_login", { p_credential: bound, p_token: anotherVisitor.token }),
      /INVALID_GOOGLE_CHALLENGE/);
    const linked = await proRpc("google_login", { p_credential: bound, p_token: visitor.token, p_nickname: "Changed" });
    assert.equal(linked.guest_id, visitor.guest_id);
    assert.equal(linked.nickname, "Tony");
    assert.equal(linked.avatar_index, 7);
    assert.equal(linked.avatar_url, null);
    assert.equal(linked.google_linked, true);
    assert.equal(proRpc("whoami", { p_token: linked.token }).room_code, room.code);
    assert.throws(() => proRpc("whoami", { p_token: visitor.token }), /INVALID_SESSION/);
    await assert.rejects(proRpc("google_login", { p_credential: bound }), /INVALID_GOOGLE_CHALLENGE/);
    assert.equal(proRpc("dev_status", { p_token: linked.token }).is_dev, false);

    hydrateState(JSON.parse(JSON.stringify(serializeState())));
    const otherDevice = await proRpc("google_login", { p_credential: credential(), p_nickname: "Other Device" });
    assert.equal(otherDevice.guest_id, visitor.guest_id);
    assert.equal(otherDevice.nickname, "Tony");
    assert.equal(otherDevice.avatar_index, 7);
    assert.equal(proRpc("dev_status", { p_token: otherDevice.token }).is_dev, false);
    assert.equal(proRpc("dev_status", { p_token: linked.token }).is_dev, false);
    assert.throws(() => proRpc("admin_list_rooms", { p_token: otherDevice.token }), /DEV_ACCESS_DENIED/);
    assert.notEqual(otherDevice.token, linked.token);
    await assert.rejects(proRpc("google_login", { p_credential: credential(anotherVisitor.token), p_token: anotherVisitor.token }),
      /GOOGLE_ALREADY_LINKED/);
    assert.equal(proRpc("whoami", { p_token: anotherVisitor.token }).google_linked, false);

    // Use an isolated test allowlist, without committing the real owner's email.
    const email = "admin-fixture@gmail.com";
    const testDigest = crypto.createHash("sha256").update(email).digest("hex");
    assert.equal(isGoogleAdminEmail(email), false);
    assert.equal(isGoogleAdminEmail(email.toUpperCase(), testDigest), true);
    assert.equal(isGoogleAdminEmail("admin.fixture@gmail.com", testDigest), false);
    const adminCredential = (extra = {}) => credential(undefined, { sub: "admin-sub", email, ...extra });
    // A client-supplied digest, email or role must never be trusted by proRpc.
    const spoof = await proRpc("google_login", { p_credential: adminCredential(), p_email: email, allowedDigest: testDigest, is_dev: true });
    assert.equal(spoof.is_dev, false);
    const admin = await googleLogin({ p_credential: adminCredential() }, testDigest);
    assert.equal(admin.guest_id, spoof.guest_id);
    assert.equal(admin.is_dev, true);
    assert.equal(proRpc("dev_status", { p_token: admin.token }).is_dev, true);
    assert.equal(proRpc("dev_status", { p_token: spoof.token }).is_dev, false);
    assert.ok(!proRpc("admin_list_rooms", { p_token: admin.token }).some(r => r.code === room.code));
    assert.throws(()=>proRpc("admin_delete_room",{p_token:admin.token,p_code:room.code}),/DEV_ACCESS_DENIED/);
    const revalidated = await googleLogin({p_credential:credential(spoof.token,{sub:"admin-sub",email}),p_token:spoof.token},testDigest);
    assert.equal(revalidated.guest_id,spoof.guest_id);
    assert.equal(revalidated.token,spoof.token);
    assert.equal(revalidated.is_dev,true);
    assert.equal(proRpc("dev_status",{p_token:spoof.token}).is_dev,true);
    await assert.rejects(googleLogin({p_credential:credential(spoof.token,{sub:"another-sub",email}),p_token:spoof.token},testDigest),/GOOGLE_ALREADY_LINKED/);
    await assert.rejects(googleLogin({ p_credential: adminCredential({ email_verified: false }) }, testDigest), /INVALID_GOOGLE_TOKEN/);
    await assert.rejects(googleLogin({ p_credential: adminCredential({ email_verified: "true" }) }, testDigest), /INVALID_GOOGLE_TOKEN/);
    const second = await googleLogin({ p_credential: adminCredential() }, testDigest);
    assert.equal(proRpc("dev_status", { p_token: second.token }).is_dev, true);
    proRpc("update_nickname", { p_token: admin.token, p_nickname: "Changed admin" });
    hydrateState(JSON.parse(JSON.stringify(serializeState())));
    assert.equal(proRpc("dev_status", { p_token: admin.token }).is_dev, true);
    proRpc("logout", { p_token: admin.token });
    assert.throws(() => proRpc("dev_status", { p_token: admin.token }), /INVALID_SESSION/);
    assert.equal(proRpc("dev_status", { p_token: second.token }).is_dev, true);
    const changed = await googleLogin({ p_credential: adminCredential({ email: "other@gmail.com" }) }, testDigest);
    assert.equal(changed.is_dev, false);
    assert.equal(proRpc("dev_status", { p_token: second.token }).is_dev, false);

    const fresh = await proRpc("google_login", { p_credential: credential(undefined, { sub: "fresh" }), p_nickname: "My nickname" });
    assert.equal(fresh.nickname, "My nickname");
    assert.equal(fresh.avatar_url, null);
    assert.ok(fresh.avatar_index >= 0 && fresh.avatar_index < 14);
    const old = store.guestsById.get(fresh.guest_id);
    old.last_seen = Date.now() - LIMITS.guestExpireMs - 10_000;
    setClock(() => Date.now());
    sweep();
    assert.ok(store.guestsById.has(fresh.guest_id), "linked profiles outlive expired visitor identities");

    for (const wrong of [
      { aud: "another-client" }, { iss: "another-issuer" }, { exp: now - 60 },
      { iat: now + 900 }, { email_verified: false }, { nonce: undefined },
    ]) {
      await assert.rejects(proRpc("google_login", { p_credential: credential(undefined, wrong) }), /INVALID_GOOGLE_TOKEN/);
    }
    const valid = credential();
    const parts = valid.split(".");
    await assert.rejects(proRpc("google_login", { p_credential: parts.slice(0, 2).join(".") + ".invalidSignature" }),
      /INVALID_GOOGLE_TOKEN/);
    await proRpc("google_login", { p_credential: valid });
    await assert.rejects(proRpc("google_login", { p_credential: valid }), /INVALID_GOOGLE_CHALLENGE/);
    proRpc("logout", { p_token: otherDevice.token });
    hydrateState(JSON.parse(JSON.stringify(serializeState())));
    assert.throws(() => proRpc("whoami", { p_token: otherDevice.token }), /INVALID_SESSION/);
    assert.equal(proRpc("whoami", { p_token: linked.token }).guest_id, visitor.guest_id);
  } finally {
    if (savedClient === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = savedClient;
    globalThis.fetch = originalFetch;
  }
});
