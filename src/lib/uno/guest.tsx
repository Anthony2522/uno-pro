import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, type Guest, type ProfileChanges } from "./api";
import { GameError, toGameError } from "./errors";
import { getLocalMatch, getSoloServerBackup } from "./offlineRuntime";
import {syncOfflineRewards,migrateOfflineRewards} from "./offlineRewards";
import { AVATAR_COUNT, preferredAvatar } from "../../../server/avatars.js";

const KEY = "unopro.guest.v1";
const VISITOR_KEY = "unopro.visitor-profile.v1";
type BrowserGuest = Guest & { localOnly?: boolean; localPhoto?: string | undefined; pendingProfile?: boolean };
type VisitorPreferences = Pick<BrowserGuest, "nickname" | "avatar_index" | "localPhoto">;

type GuestCtx = {
  status: "loading" | "needs-name" | "ready";
  guest: BrowserGuest | null;
  lastName: string;
  isDev: boolean;
  register: (nickname: string) => Promise<void>;
  authenticateGoogle: (credential: string, nickname?: string, link?: boolean) => Promise<void>;
  saveProfile: (changes: ProfileChanges) => Promise<void>;
  signOut: () => Promise<void>;
  resetSession: () => void;
};

const Ctx = createContext<GuestCtx | null>(null);

function read<T>(key: string): T | null {
  try { return JSON.parse(localStorage.getItem(key) || "null") as T | null; }
  catch { return null; }
}

function write(key: string, data: object | null) {
  try {
    if (data) localStorage.setItem(key, JSON.stringify(data));
    else localStorage.removeItem(key);
  } catch { /* the browser may deny storage */ }
}

export function guestPortrait(guest: BrowserGuest) {
  return {
    avatar_index: guest.avatar_index ?? preferredAvatar(guest.guest_id),
    avatar_url: guest.avatar_url || guest.localPhoto || null,
  };
}

function applyChanges(guest: BrowserGuest, changes: ProfileChanges): BrowserGuest {
  if (changes.photo) return { ...guest, nickname: changes.nickname, localPhoto: changes.photo, avatar_url: null };
  if (changes.avatarIndex !== undefined) {
    return { ...guest, nickname: changes.nickname, avatar_index: changes.avatarIndex, avatar_url: null, localPhoto: undefined };
  }
  return { ...guest, nickname: changes.nickname };
}

export function GuestProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<GuestCtx["status"]>("loading");
  const [isDev, setIsDev] = useState(false);
  const [guest, setGuest] = useState<BrowserGuest | null>(null);
  const [lastName, setLastName] = useState(() => read<VisitorPreferences>(VISITOR_KEY)?.nickname ?? "");
  const current = useRef<BrowserGuest | null>(null);
  const syncing = useRef(false);
  const entering = useRef(false);

  const commit = useCallback((next: BrowserGuest | null) => {
    current.current = next;
    write(KEY, next);
    if (next && !next.google_linked) {
      write(VISITOR_KEY, { nickname: next.nickname, avatar_index: next.avatar_index, localPhoto: next.localPhoto });
      setLastName(next.nickname);
    }
    setGuest(next);
    setStatus(next ? "ready" : "needs-name");
  }, []);

  const resetSession = useCallback(() => {
    commit(null);
    setIsDev(false);
  }, [commit]);

  const syncVisitor = useCallback(async (session: BrowserGuest, replaceToken = false) => {
    if (syncing.current || !navigator.onLine || session.google_linked) return;
    syncing.current = true;
    try {
      const authenticated = replaceToken || session.localOnly ?
        await api.registerGuest(session.nickname, guestPortrait(session).avatar_index) : session;
      if (current.current !== session) return;
      const online = { ...session, ...authenticated, localOnly: false, pendingProfile: session.pendingProfile || !!session.localPhoto };
      if (authenticated !== session) {
        migrateOfflineRewards(session.guest_id,online.guest_id);
        commit(online);
        setIsDev(false);
      }
      if (!online.pendingProfile) return;
      const updated = await api.updateProfile(online.token, {
        nickname: online.nickname,
        avatarIndex: online.localPhoto ? undefined : guestPortrait(online).avatar_index,
        photo: online.localPhoto,
      });
      if (current.current === session || current.current === online) {
        commit({ ...online, ...updated, pendingProfile: false });
      }
    } catch (error) {
      const active = current.current;
      if (active?.guest_id === session.guest_id && toGameError(error).code === "INVALID_SESSION") {
        commit({ ...active, localOnly: true });
      }
      // Leave the local profile intact and retry when connectivity resumes.
    } finally {
      syncing.current = false;
    }
  }, [commit]);

  useEffect(() => {
    const saved = read<BrowserGuest>(KEY);
    if (!saved || typeof saved.token !== "string" || saved.token.length < 32 || !saved.guest_id || !saved.nickname) {
      commit(null);
      return;
    }
    commit(saved);
    if (saved.localOnly) return;
    void api.whoami(saved.token).then(({ room_code: _room, ...profile }) => {
      if (current.current !== saved) return;
      if (saved.pendingProfile) {
        void syncVisitor(saved);
        return;
      }
      const samePhoto = profile.avatar_url === saved.avatar_url;
      commit({ ...saved, ...profile, localPhoto: samePhoto ? saved.localPhoto : undefined });
      void api.devStatus(saved.token).then(result => {
        if (current.current?.token === saved.token) setIsDev(result.is_dev);
      }).catch(() => {});
    }).catch(error => {
      if (current.current !== saved || toGameError(error).code !== "INVALID_SESSION") return;
      if (getLocalMatch()?.playing || getSoloServerBackup()) {
        if (!saved.google_linked) commit({ ...saved, localOnly: true });
        return;
      }
      if (saved.google_linked) resetSession();
      else void syncVisitor(saved, true);
    });
  }, [commit, resetSession, syncVisitor]);

  useEffect(() => {
    const sync = () => {
      const session = current.current;
      if (session && (session.localOnly || session.pendingProfile)) void syncVisitor(session);
    };
    window.addEventListener("online", sync);
    const timer = window.setInterval(sync, 30_000);
    return () => {
      window.removeEventListener("online", sync);
      window.clearInterval(timer);
    };
  }, [syncVisitor]);

  useEffect(()=>{
    if(!guest||guest.localOnly)return;
    const sync=()=>{void syncOfflineRewards(guest.guest_id,guest.token);};
    sync();window.addEventListener("online",sync);window.addEventListener("uno-wallet-change",sync);
    const timer=window.setInterval(sync,15000);
    return()=>{window.removeEventListener("online",sync);window.removeEventListener("uno-wallet-change",sync);window.clearInterval(timer)};
  },[guest?.guest_id,guest?.token,guest?.localOnly]);

  const register = useCallback(async (nickname: string) => {
    if (entering.current) throw new GameError("SIGN_IN_IN_PROGRESS");
    entering.current = true;
    try {
      const preferences = read<VisitorPreferences>(VISITOR_KEY);
      const session: BrowserGuest = {
        guest_id: crypto.randomUUID(), token: crypto.randomUUID(), nickname, localOnly: true,
        avatar_index: preferences?.avatar_index ?? crypto.getRandomValues(new Uint32Array(1))[0]! % AVATAR_COUNT,
        localPhoto: preferences?.localPhoto,
      };
      setIsDev(false);
      if (navigator.onLine) {
        try {
          const remote = await api.registerGuest(nickname, preferences?.avatar_index);
          const next = { ...remote, localPhoto: session.localPhoto, pendingProfile: !!session.localPhoto };
          commit(next);
          if (next.pendingProfile) void syncVisitor(next);
          return;
        } catch (error) {
          if (toGameError(error).code !== "NETWORK") throw error;
        }
      }
      commit(session);
    } finally {
      entering.current = false;
    }
  }, [commit, syncVisitor]);

  const authenticateGoogle = useCallback(async (credential: string, nickname?: string, link = false) => {
    if (entering.current) throw new GameError("SIGN_IN_IN_PROGRESS");
    const visitor = current.current;
    if (link ? !visitor || visitor.localOnly || visitor.pendingProfile : !!visitor) {
      throw new GameError("INVALID_SESSION");
    }
    entering.current = true;
    try {
      const authenticated = await api.googleLogin(credential, nickname, visitor?.token);
      if (current.current !== visitor) return;
      const { is_dev, ...session } = authenticated;
      commit({ ...session, localPhoto: visitor?.localPhoto });
      setIsDev(is_dev === true);
    } finally {
      entering.current = false;
    }
  }, [commit]);

  const saveProfile = useCallback(async (changes: ProfileChanges) => {
    const session = current.current;
    if (!session) throw new GameError("INVALID_SESSION");
    const edited = applyChanges(session, changes);
    let next = edited;
    try {
      if (session.localOnly || !navigator.onLine) throw new GameError("NETWORK");
      const outgoing = session.pendingProfile ? {
        nickname: edited.nickname,
        avatarIndex: edited.localPhoto ? undefined : guestPortrait(edited).avatar_index,
        photo: edited.localPhoto,
      } : changes;
      const profile = await api.updateProfile(session.token, outgoing);
      next = { ...edited, ...profile, pendingProfile: false };
    } catch (error) {
      const { code } = toGameError(error);
      if (session.google_linked || !["NETWORK", "INVALID_SESSION"].includes(code)) throw error;
      next = { ...edited, localOnly: session.localOnly || code === "INVALID_SESSION", pendingProfile: true };
    }
    if (current.current === session) {
      commit(next);
    }
  }, [commit]);

  const signOut = useCallback(async () => {
    const session = current.current;
    if (!session) return;
    if (!session.localOnly && (navigator.onLine || session.google_linked)) {
      try { await api.logout(session.token); }
      catch (error) {
        const { code } = toGameError(error);
        if (code !== "INVALID_SESSION" && (session.google_linked || code !== "NETWORK")) throw error;
      }
    }
    if (current.current === session) resetSession();
  }, [resetSession]);

  const value = useMemo(() => ({
    status, guest, lastName, isDev, register, authenticateGoogle, saveProfile, resetSession, signOut,
  }), [status, guest, lastName, isDev, register, authenticateGoogle, saveProfile, resetSession, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useGuest() {
  const context = useContext(Ctx);
  if (!context) throw new Error("useGuest must be used inside GuestProvider");
  return context;
}

export function useReadyGuest() {
  const context = useGuest();
  if (!context.guest) throw new Error("Guest not ready");
  return { ...context, guest: context.guest };
}
