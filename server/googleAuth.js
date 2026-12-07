// Google Identity Services returns a signed ID token. The browser receives only
// the public client ID and a short-lived nonce, never an OAuth client secret.
import crypto from "node:crypto";
import {
  auth, checkedNickname, LIMITS, hashToken, publicProfile, revokeSession, RpcError, store,
} from "./game.js";
import { AVATAR_COUNT } from "./avatars.js";

const challenges = new Map();
const challengeTtl = 10 * 60_000;
export const GOOGLE_SESSION_TTL = 30 * 24 * 60 * 60_000;
// SHA-256 of the normalized, explicitly authorized Gmail address; not a password.
// The repository is public: avoid storing the owner's email in clear text.
const ADMIN_EMAIL_SHA256 = "cf227da96ffba960ab7352de39cebb8206ecc67358356702ae70e5cd82b9a6a8";
export function isGoogleAdminEmail(email, allowedDigest = ADMIN_EMAIL_SHA256) {
  return typeof email === "string" && /^[^\s@]+@gmail\.com$/i.test(email) &&
    hashToken(email.toLowerCase()) === allowedDigest;
}
let keys = null;
let keysExpire = 0;
let keyFetch;
let lastKeyFetch = 0;

export const googleClientId = () => {
  const remote = process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN;
  if ((process.env.RENDER || process.env.NODE_ENV === "production") && !remote) return "";
  return process.env.GOOGLE_CLIENT_ID?.trim() || "";
};

export function googleChallenge({ p_token } = {}) {
  if (!googleClientId()) throw new RpcError("GOOGLE_NOT_CONFIGURED", 503);
  if (p_token != null) auth(p_token);
  const now = Date.now();
  for (const [nonce, challenge] of challenges) {
    if (challenge.expires > now) break;
    challenges.delete(nonce);
  }
  if (challenges.size >= 5000) throw new RpcError("RATE_LIMITED", 429);
  const nonce = crypto.randomBytes(32).toString("hex");
  challenges.set(nonce, { expires: now + challengeTtl, tokenHash: p_token ? hashToken(p_token) : null });
  return { nonce };
}

async function googleKey(kid) {
  const find = () => keys?.find(key => key.kid === kid && key.kty === "RSA" && (!key.use || key.use === "sig"));
  const now = Date.now();
  if (now >= keysExpire || (!find() && now - lastKeyFetch > 60_000)) {
    if (!keyFetch) {
      lastKeyFetch = now;
      keyFetch = fetch("https://www.googleapis.com/oauth2/v3/certs", { signal: AbortSignal.timeout(6500) })
        .then(async response => {
          if (!response.ok) throw new Error("Google JWKS HTTP " + response.status);
          const data = await response.json();
          if (!Array.isArray(data.keys)) throw new Error("Invalid Google JWKS");
          keys = data.keys;
          const maxAge = Number(/max-age=(\d+)/.exec(response.headers.get("cache-control") || "")?.[1] || "3600");
          keysExpire = Date.now() + Math.max(60, Math.min(maxAge, 86400)) * 1000;
        })
        .finally(() => { keyFetch = null; });
    }
    try {
      await keyFetch;
    } catch {
      throw new RpcError("GOOGLE_VERIFICATION_UNAVAILABLE", 503);
    }
  }
  return find();
}

export async function verifyGoogleCredential(credential) {
  const clientId = googleClientId();
  if (!clientId) throw new RpcError("GOOGLE_NOT_CONFIGURED", 503);
  const invalid = new RpcError("INVALID_GOOGLE_TOKEN", 401);
  if (typeof credential !== "string" || credential.length > 16000) throw invalid;
  const parts = credential.split(".");
  if (parts.length !== 3 || parts.some(part => !/^[\w-]+$/.test(part))) throw invalid;
  let header, payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    throw invalid;
  }
  if (header?.alg !== "RS256" || typeof header.kid !== "string") throw invalid;
  const now = Math.floor(Date.now() / 1000);
  if (payload?.aud !== clientId || !["accounts.google.com", "https://accounts.google.com"].includes(payload.iss) ||
      (payload.azp != null && payload.azp !== clientId) ||
      typeof payload.sub !== "string" || !payload.sub || payload.sub.length > 255 ||
      !Number.isFinite(payload.exp) || payload.exp <= now ||
      !Number.isFinite(payload.iat) || payload.iat > now + 60 || payload.email_verified !== true ||
      typeof payload.nonce !== "string" || !/^[a-f0-9]{64}$/.test(payload.nonce)) throw invalid;
  const jwk = await googleKey(header.kid);
  if (!jwk) throw invalid;
  let valid;
  try {
    valid = crypto.verify("RSA-SHA256", Buffer.from(parts[0] + "." + parts[1]),
      crypto.createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(parts[2], "base64url"));
  } catch {
    throw invalid;
  }
  if (!valid) throw invalid;
  return { sub: payload.sub, nonce: payload.nonce, email: payload.email };
}

function issueGoogleSession(guest, isAdmin) {
  const token = crypto.randomBytes(32).toString("hex");
  const hash = hashToken(token);
  guest.session_expires ??= {};
  const sessions = Object.keys(guest.session_expires);
  for (const old of sessions.slice(0, Math.max(0, sessions.length - 9))) revokeSession(guest, old);
  guest.session_expires[hash] = Date.now() + GOOGLE_SESSION_TTL;
  guest.tokenHash ??= hash;
  store.guestsByHash.set(hash, guest);
  // Only a freshly verified Google login can grant this exact session access.
  if (isAdmin) {
    guest.google_admin_sessions ??= [];
    guest.google_admin_sessions.push(hash);
  } else {
    // If the same Google subject no longer presents the authorized email, revoke old grants.
    delete guest.google_admin_sessions;
  }
  return { ...publicProfile(guest), token, is_dev: isAdmin };
}

// The optional digest is an internal test seam; the RPC never accepts it from the client.
export async function googleLogin({ p_credential, p_token, p_nickname } = {}, allowedDigest = ADMIN_EMAIL_SHA256) {
  const google = await verifyGoogleCredential(p_credential);
  const challenge = challenges.get(google.nonce);
  const visitor = p_token == null ? null : auth(p_token);
  if (!challenge || challenge.expires <= Date.now() ||
      challenge.tokenHash !== (visitor ? hashToken(p_token) : null)) {
    throw new RpcError("INVALID_GOOGLE_CHALLENGE", 401);
  }
  challenges.delete(google.nonce);

  const existing = [...store.guestsById.values()].find(guest => guest.google_sub === google.sub);
  // A linked account may revalidate its own session without losing its profile or room.
  // Require a fresh Google credential bound to this token and the same verified subject.
  if (visitor?.google_sub) {
    if (visitor.bot || visitor.google_sub !== google.sub || existing !== visitor) {
      throw new RpcError("GOOGLE_ALREADY_LINKED", 409);
    }
    const hash = hashToken(p_token);
    const isAdmin = isGoogleAdminEmail(google.email, allowedDigest);
    if (isAdmin) {
      visitor.google_admin_sessions ??= [];
      if (!visitor.google_admin_sessions.includes(hash)) visitor.google_admin_sessions.push(hash);
    } else {
      delete visitor.google_admin_sessions;
    }
    visitor.session_expires ??= {};
    visitor.session_expires[hash] = Date.now() + GOOGLE_SESSION_TTL;
    return { ...publicProfile(visitor), token: p_token, is_dev: isAdmin };
  }
  if (visitor && (visitor.bot || (existing && existing !== visitor))) {
    throw new RpcError("GOOGLE_ALREADY_LINKED", 409);
  }
  const guest = existing ?? visitor ?? {
    id: crypto.randomUUID(),
    nickname: checkedNickname(p_nickname ?? "Jogador"),
    avatar_index: crypto.randomInt(AVATAR_COUNT),
  };
  if (!existing && !visitor) {
    if (store.guestsById.size >= LIMITS.maxGuests) throw new RpcError("SERVER_BUSY", 503);
    store.guestsById.set(guest.id, guest);
  }
  if (visitor) {
    // Invalidate every visitor token so a pre-link browser session cannot
    // inherit the linked account or an administrative grant.
    for (const [hash, owner] of store.guestsByHash) {
      if (owner === visitor) revokeSession(visitor, hash);
    }
    delete guest.tokenHash;
    delete guest.is_dev;
    delete guest.dev_token_hash;
    delete guest.google_admin_sessions;
  }
  guest.google_sub = google.sub;
  guest.last_seen = Date.now();
  return issueGoogleSession(guest, isGoogleAdminEmail(google.email, allowedDigest));
}
