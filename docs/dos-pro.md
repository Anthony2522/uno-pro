# DOS Pro — 05/12/2026

First edition, Mattel FRM36 (2018): https://service.mattel.com/instruction_sheets/FRM36-Eng.pdf

Separate engine, 108 cards, 2–4 players, 7 initial cards, numerical matching and sums, color bonuses, W2 and #, DOS penalty, score to 200. No UNO Pro optional rules. Shared login and profile; routes / (picker), /uno (existing lobby), /dos (DOS lobby and game). Invitations use /dos?room=Dxxxxxx. Server validates actions and filters private hands. DOS snapshots use the same persistence backend, separate room index. Offline save per profile; sandbox two local players. No changes to UNO deck/rules.

Pending validation: CI, responsive browser and live multiplayer tests; exact original logo asset; full visual parity, spectators, admin, advanced reconnection and sandbox tooling. DOS has no additional rule toggles. Digital adaptation: reuse discarded cards when draw pile empties; if a drawn card is not matched, place one card from the hand in center. Official manual does not specify exhausted stock or declining a possible match after drawing. No claim of deployment.
