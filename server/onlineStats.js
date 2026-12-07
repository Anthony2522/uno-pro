// Server-only aggregate statistics. The persisted match marker and guest counters
// share the same snapshot, so a restored finished match cannot be counted twice.
export function publicStats(guest) {
  return Object.fromEntries(Object.entries(guest?.online_stats ?? {}).map(([game, s]) => [
    game, { played: s.played, winRate: s.played ? 100 * s.wins / s.played : 0 }
  ]));
}

// Wallets are shared across profiles, but only authoritative finished UNO matches
// mint rewards. The match marker is persisted atomically with the balances.
export function publicWallet(guest) {
  const value = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
  return { coins: value(guest?.wallet?.coins), diamonds: value(guest?.wallet?.diamonds) };
}

export function unoReward(rank, playerCount, humanCount) {
  // A two-player runner-up is the last player, never a rewarded second.
  if (rank === 1) return humanCount >= 2 ? { coins: 25, diamonds: 3 } : { coins: 15, diamonds: 1 };
  if (rank === 2 && playerCount > 2) return humanCount >= 2 ? { coins: 15, diamonds: 1 } : { coins: 10, diamonds: 0 };
  return { coins: 5, diamonds: 0 };
}

export function startTracking(room, game, guests) {
  if (!room?.game) return false;
  const ids = game === "uno" ? room.game.turn_order : room.game.ids;
  room.online_stats_match = {
    game,
    ids: [...new Set(ids)].filter(id => guests.has(id) && !guests.get(id).bot),
    playerCount: new Set(ids).size,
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
    // A participant who left before earning a placement does not get paid.
    // Initial player count and human count are frozen at start, not at finish.
    // Legacy match markers have no reliable original total and are stats-only.
    if (uno && match.playerCount >= 2 && g.winner_id) {
      const rank = g.placements?.find(p => p.id === id)?.rank ??
        (g.winner_id === id ? 1 : g.second_winner_id === id ? 2 : Infinity);
      if (Number.isFinite(rank) || g.turn_order?.includes(id)) {
        const reward = unoReward(rank, match.playerCount, match.ids.length);
        const wallet = publicWallet(guest);
        guest.wallet = { coins: wallet.coins + reward.coins, diamonds: wallet.diamonds + reward.diamonds };
      }
    }
  }
  return true;
}
