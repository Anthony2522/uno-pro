import { createContext, useContext, useMemo, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AVATAR_COUNT, preferredAvatar } from "../../../server/avatars.js";

const PALETTE = [
  "bg-brand text-primary-foreground",
  "bg-cyan text-navy",
  "bg-uno-r text-uno-paper",
  "bg-uno-g text-navy",
  "bg-uno-y text-navy",
  "bg-uno-b text-uno-paper",
  "bg-brand-soft text-primary-foreground",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

const RoomAvatars = createContext<ReadonlyMap<string, number>>(new Map());

export function RoomAvatarProvider({members, children}: {
  members: ReadonlyArray<{id: string; avatar_index?: number}>;
  children: ReactNode;
}) {
  const avatars = useMemo(() => {
    const map = new Map<string, number>();
    for (const member of members) {
      const index = member.avatar_index;
      if (typeof index === "number" && Number.isInteger(index) && index >= 0 && index < AVATAR_COUNT) {
        map.set(member.id, index);
      }
    }
    return map;
  }, [members]);
  return <RoomAvatars.Provider value={avatars}>{children}</RoomAvatars.Provider>;
}

export function PlayerAvatar({
  id,
  name,
  size = "md",
  online,
  className,
}: {
  id: string;
  name: string;
  size?: "sm" | "md" | "lg";
  online?: boolean;
  className?: string;
}) {
  const index = useContext(RoomAvatars).get(id) ?? preferredAvatar(id);
  const dim = size === "sm" ? "size-8 text-sm" : size === "lg" ? "size-14 text-xl" : "size-11 text-base";
  return (
    <span className={cn("relative inline-flex shrink-0", className)}>
      <span className={cn("relative inline-flex items-center justify-center overflow-hidden rounded-full font-display font-bold uppercase ring-2 ring-navy", dim, PALETTE[hash(id) % PALETTE.length])} aria-hidden>
        {name.trim().charAt(0) || "?"}
        <img
          key={index}
          src={`/avatars/avatar-${String(index + 1).padStart(2, "0")}.webp`}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full rounded-full object-cover"
          onError={event => { event.currentTarget.style.display = "none"; }}
        />
      </span>
      {online !== undefined && (
        <span
          className={cn("uno-presence-dot absolute -bottom-0.5 -right-0.5 size-3.5 rounded-full ring-2 ring-navy", online ? "bg-success" : "bg-muted-foreground/60")}
          aria-hidden
        />
      )}
    </span>
  );
}