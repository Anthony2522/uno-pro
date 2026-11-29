export const AVATAR_COUNT: number;
export function preferredAvatar(id: string): number;
export function assignRoomAvatars(members: Array<{guest_id: string; avatar_index?: number; spectator?: boolean}>): void;
