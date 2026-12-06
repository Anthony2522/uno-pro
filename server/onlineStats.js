// Server-only aggregate statistics. The persisted match marker and guest counters
// share the same snapshot, so a restored finished match cannot be counted twice.
export function publicStats(guest) {
  return Object.fromEntries(Object.entries(guest?.online_stats ?? {}).map(([game, s]) => [
    game, { played: s.played, winRate: s.played ? 100 * s.wins / s.played : 0 }
  ]));
}

export function startTracking(room, game, guests) {
  if (!room?.game) return false;
  const ids = game === "uno" ? room.game.turn_order : room.game.ids;
  room.online_stats_match = {
    game,
    ids: [...new Set(ids)].filter(id => guests.has(id) && !guests.get(id).bot),
    recorded: false
  };
  return true;
}

export function recordFinished(room, guests) {
  const match = room.online_stats_match;
  const g = room.game;
  if (!match || match.recorded || !g) return false;
  const uno = match.game === "uno";
  if (uno ? g.status !== "finished" : g.phase !== "finished") return false;
  // UNO includes all configured winning placements, but not an honorary
  // runner-up in a one-winner match. A remaining player can win by abandonment.
  const winners = new Set(uno
    ? [...(g.placements ?? []).filter(p => p.rank <= (g.winners_target ?? 1)).map(p => p.id), g.winner_id]
    : [g.winner]);
  match.recorded = true;
  for (const id of match.ids) {
    const guest = guests.get(id);
    if (!guest || guest.bot) continue;
    guest.online_stats ??= {};
    const s = guest.online_stats[match.game] ??= { played: 0, wins: 0 };
    s.played++;
    if (winners.has(id)) s.wins++;
  }
  return true;
}
