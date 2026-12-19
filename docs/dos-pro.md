# DOS Pro — 15/12/2026

Implements "DOS PRO — Regras e mecânicas". Independent engine in `server/dos.js` (shared by the server, offline mode and Sandbox), bots in `server/dosBot.js`, rooms in `server/dosRooms.js`, table in `src/components/dos/`.

- 245-card deck from section 7; 12 starting cards (2–30); 2–10 players; placements as in UNO Pro (default 2 winners).
- Two permanent discard piles; one play per pile per turn; the turn ends by itself after the last available pile. 35 s per turn.
- Sum rule, UNO Pro repeats and sequences (each a single play). (The Hashtag cards were removed from the deck.)
- Draw 2 (3 in TRES) when unable to play, then you may still play. No jump-in, no UNO call; DOS call at 2 cards (TRES at 3) with a 4 s grace before "Sem DOS" (+2).
- Unified draw battle; Ataque Duplo combines every power played in the turn (block + draw = next player eats without answering). +5 only answered by +5; Dobro is +1 when opening and doubles when answering; the player may still use the other piles that turn. Debt capped at 100.
- Trava, Coringa Interdição, Cadeado (only its pile), Coringa Par, Coringa TRES, Detetive, Bomba, Negação (debts, restrictions and blocks), Espelho.
- Isolation counters (0/3 → 3/3) start TRES mode: a third pile with a random number appears, up to 3 plays, draw 3, call TRES; lasts until everyone had 3 turns, then the same pile disappears (after an ongoing draw battle) and counters rest for 3 rounds.
- Regra do 9 on by default; Cumplicidade from 40 cards with 3+ players.

Bots plan the whole turn (one play per pile) with public information only. Weights were tuned by self-play: `node scripts/dos-train.mjs --iterations=24 --games=160` (trained vs base: 60.6%); `node scripts/dos-train.mjs --benchmark --games=400` compares trained, base and easy bots.
