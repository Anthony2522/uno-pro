export const AVATAR_COUNT: number;
export function preferredAvatar(id: string): number;
export function validAvatarIndex(index: unknown): index is number;
export function assignRoomAvatars(
  members: Array<{guest_id: string; avatar_index?: number; spectator?: boolean}>,
  fixedProfile?: (id: string) => boolean | {avatar_index?: number; avatar_url?: string},
): void;
