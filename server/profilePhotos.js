import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { auth, checkedNickname, RpcError, updateProfile } from "./game.js";
import { validAvatarIndex } from "./avatars.js";
import { flushState, profilePhotoKey, redisCommand, remotePersistenceEnabled, scheduleSave } from "./persistence.js";

const publicPath = /^\/profile-photos\/([a-f0-9]{32})\.webp$/;
const maxUploadBytes = 96 * 1024;
const photoSize = 256;
const visitorSeconds = 90 * 24 * 60 * 60;
const replacedSeconds = 24 * 60 * 60;
const localPath = process.env.UNO_PROFILE_PHOTOS_DIR || path.join(process.cwd(), ".uno-profile-photos");
export const maxProfileBody = Math.ceil(maxUploadBytes / 3) * 4 + 1024;
export const photosEnabled = () => remotePersistenceEnabled() || !(process.env.RENDER || process.env.NODE_ENV === "production");

async function normalizedPhoto(upload) {
  if (typeof upload !== "string" || upload.length > Math.ceil(maxUploadBytes / 3) * 4) {
    throw new RpcError("PHOTO_TOO_LARGE", 413);
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(upload) || upload.length % 4 !== 0) {
    throw new RpcError("INVALID_PHOTO", 400);
  }
  const bytes = Buffer.from(upload, "base64");
  if (bytes.length > maxUploadBytes) throw new RpcError("PHOTO_TOO_LARGE", 413);
  try {
    const image = sharp(bytes, { limitInputPixels: 2048 * 2048, failOn: "warning" });
    const { format, width, height, pages } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format) || !width || !height || width > 2048 || height > 2048 || pages > 1) {
      throw new Error("Unsupported image");
    }
    return await image.autoOrient().resize(photoSize, photoSize, { fit: "cover" }).webp({ quality: 80 }).toBuffer();
  } catch {
    throw new RpcError("INVALID_PHOTO", 400);
  }
}

async function putPhoto(id, photo, linked) {
  if (remotePersistenceEnabled()) {
    const expiry = linked ? [] : ["EX", visitorSeconds];
    await redisCommand("SET", profilePhotoKey(id), photo.toString("base64"), ...expiry);
  } else {
    await fs.mkdir(localPath, { recursive: true, mode: 0o700 });
    await fs.writeFile(path.join(localPath, id), photo, { mode: 0o600, flag: "wx" });
  }
}

async function retirePhoto(url) {
  const id = publicPath.exec(url)?.[1];
  if (!id) return;
  if (remotePersistenceEnabled()) await redisCommand("EXPIRE", profilePhotoKey(id), replacedSeconds);
  else await fs.rm(path.join(localPath, id), { force: true });
}

export async function retainLinkedPhoto(url) {
  const id = publicPath.exec(url)?.[1];
  if (id && remotePersistenceEnabled()) await redisCommand("PERSIST", profilePhotoKey(id));
}

export async function saveProfile({ p_token, p_nickname, p_avatar_index, p_image } = {}) {
  auth(p_token);
  const nickname = checkedNickname(p_nickname);
  if (p_avatar_index !== undefined && (!validAvatarIndex(p_avatar_index) || p_image !== undefined)) {
    throw new RpcError("INVALID_PHOTO", 400);
  }
  let newPhoto;
  if (p_image !== undefined) {
    if (!photosEnabled()) throw new RpcError("PHOTOS_NOT_CONFIGURED", 503);
    newPhoto = await normalizedPhoto(p_image);
  }

  let id;
  if (newPhoto) {
    id = crypto.randomBytes(16).toString("hex");
    // An upload starts with visitor retention. Promotion and writes are
    // authorized again after async work, in case the session was revoked.
    await putPhoto(id, newPhoto, false);
  }
  const guest = auth(p_token);
  let avatar;
  if (id) {
    avatar = { avatar_url: `/profile-photos/${id}.webp` };
    if (guest.google_sub) {
      await retainLinkedPhoto(avatar.avatar_url);
      try { auth(p_token); } catch (error) {
        await retirePhoto(avatar.avatar_url);
        throw error;
      }
    }
  } else if (p_avatar_index !== undefined) {
    avatar = { avatar_index: p_avatar_index, avatar_url: null };
  }
  const oldUrl = guest.avatar_url;
  const result = updateProfile(guest, nickname, avatar);
  scheduleSave();
  await flushState();
  if (oldUrl && oldUrl !== guest.avatar_url) {
    await retirePhoto(oldUrl).catch(() => console.error("[profile] Could not retire the previous photo"));
  }
  return result;
}

export async function serveProfilePhoto(req, res, pathname) {
  const id = publicPath.exec(pathname)?.[1];
  if (!id || !["GET", "HEAD"].includes(req.method)) {
    res.writeHead(id ? 405 : 404);
    return res.end();
  }
  let photo;
  if (remotePersistenceEnabled()) {
    const encoded = await redisCommand("GET", profilePhotoKey(id));
    if (encoded) photo = Buffer.from(encoded, "base64");
  } else if (photosEnabled()) {
    photo = await fs.readFile(path.join(localPath, id)).catch(error => {
      if (error.code !== "ENOENT") throw error;
      return null;
    });
  }
  if (!photo) {
    res.writeHead(404);
    return res.end();
  }
  res.writeHead(200, {
    "Content-Type": "image/webp",
    "Content-Length": photo.length,
    "Cache-Control": "public, max-age=86400",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
  });
  res.end(req.method === "HEAD" ? undefined : photo);
}
