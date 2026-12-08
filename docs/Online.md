# Online configuration

The optional Node service serves the built web game and a SQLite-backed API. Start with `npm run build` and `npm run server`. The default URL is http://127.0.0.1:4141. For shared play, put this service behind HTTPS and use a persistent database volume. Run one service instance against a database file. Maintain SQLite-consistent backups.

| Environment setting | Use |
|---|---|
| PORT | HTTP listener, default 4141 |
| BIND_HOST | Default 127.0.0.1. Use 0.0.0.0 inside a container behind TLS ingress |
| DATABASE_PATH | Writable SQLite file, default relic.sqlite |
| ALLOWED_ORIGINS | Comma-separated exact additional client origins. Add https://localhost for Android and capacitor://localhost for iOS when connecting native builds |
| VITE_ONLINE_URL | Optional HTTPS endpoint compiled into the client |

The hosted client can use its own origin. Players may also enter an HTTPS endpoint in Online expeditions. For separate local development, Vite forwards /api to port 4141. The standalone file is intended for offline play. Use the native or hosted client for online deployment.

## Profiles and saves

An offline guest needs no account. Online guests receive a random identity and an expiring bearer session. Register the guest before signing out to preserve that identity across devices. Registration keeps the same user ID and revokes the old guest session. Passwords use salted scrypt hashes. The database stores hashes of session tokens. Authentication requests are rate limited. Tokens are held in browser session storage.

Cross-device save displays local and remote progress. Upload writes a validated snapshot with its expected revision. A concurrent write produces a conflict. Reopen the screen to compare the updated revision before choosing an upload or restore. Restore requires confirmation. Offline rewards are player-controlled and never enter the tournament score or medal ledger.

## Competition

Create a friend code and share it with another player. The server issues matching seeded puzzles for that code. Weekly tournaments use UTC Monday boundaries. Each attempt is bound to an account, challenge and expiration time. The client submits the ordered swap list. The server rebuilds the board, verifies every move and the terminal state, and calculates points plus a remaining-moves bonus on a win. Repeating a successful submission returns the same verified score. The best score per player and bracket is retained.

The Ghana leaderboard uses the region selected in the player profile. Ties use account ID order. On a profile read following the end of a week, the server credits 50 medals for first place, 25 for ranks 2–10 and five for other participants. The database enforces one award per account and tournament. Friend scores are kept separate from weekly scores.

See server/schema.sql for the users, sessions, saves, friends, tickets, scores and medals tables. Service routes live under /api. Health, registration, guest creation and login are public. Profile, saves, friend codes, attempts, submissions and leaderboards require authentication. Replay validation checks legal puzzle play. It cannot prove that a player found the swaps without solver assistance.
