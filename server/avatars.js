// Shared by the Node server and the offline browser engine.
// Indices correspond to the local public/avatars/avatar-01.webp … avatar-14.webp assets.
export const AVATAR_COUNT = 14;

export function preferredAvatar(id) {
  let h=2166136261;
  for (let i=0;i<id.length;i++) h=Math.imul(h^id.charCodeAt(i),16777619);
  return (h>>>0)%AVATAR_COUNT;
}

export function assignRoomAvatars(members, fixedProfile = () => false) {
  const usage=Array(AVATAR_COUNT).fill(0);
  const valid=n=>Number.isInteger(n)&&n>=0&&n<AVATAR_COUNT;
  function assignGroup(group) {
    const pending=[];
    // Reserve existing unique portraits first, before allocating newcomers.
    for (const m of group) {
      if (valid(m.avatar_index)&&usage[m.avatar_index]===0) usage[m.avatar_index]++;
      else pending.push(m);
    }
    for (const m of pending) {
      const min=Math.min(...usage);
      const start=valid(m.avatar_index)?m.avatar_index:preferredAvatar(m.guest_id);
      for (let i=0;i<AVATAR_COUNT;i++) {
        const index=(start+i)%AVATAR_COUNT;
        if (usage[index]===min) {
          m.avatar_index=index;
          usage[index]++;
          break;
        }
      }
    }
  }
  const fixed=members.filter(m=>fixedProfile(m.guest_id));
  for(const m of fixed){m.avatar_index=preferredAvatar(m.guest_id);usage[m.avatar_index]++;}
  const remaining=members.filter(m=>!fixedProfile(m.guest_id));
  assignGroup(remaining.filter(m=>!m.spectator));
  assignGroup(remaining.filter(m=>m.spectator));
}
