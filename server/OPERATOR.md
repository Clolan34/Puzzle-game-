# Local operator console

The operator console is optional and off by default. It shares the game database,
but it is separate from player accounts and from both the web and APK bundles.
Only direct loopback requests with a localhost Host header are accepted. Do not
forward `/operator` through a proxy or expose it on a public network.

## Provision credentials

Run this once for each operator, in a trusted private terminal. It prints a
random bearer token and its SHA-256 digest. Deliver the token privately to that
operator; put only the digest in the server's environment.

```sh
node --input-type=module -e 'import {randomBytes,createHash} from "node:crypto"; const t="rla_"+randomBytes(32).toString("base64url"); process.stdout.write("TOKEN "+t+"\nDIGEST "+createHash("sha256").update(t).digest("hex")+"\n")'
```

Set `RELIC_ADMIN_ACCOUNTS` on the **server** to a JSON array of
`{ "name": "operator-label", "role": "owner", "sha256": "64-lowercase-hex-digest" }`
records. Up to 16 unique labels and digests are supported. Start the local game
server explicitly on loopback with `BIND_HOST=127.0.0.1 npm run server`, then visit `http://127.0.0.1:4141/operator`.
Authenticate with the full `rla_` token. The tab holds the raw token in memory
only; locking or closing the tab discards it. Remove or replace its digest and
restart the server to revoke or rotate credentials. Never commit tokens or put
the environment setting in a client Vite variable.

| Role | Capabilities |
| --- | --- |
| Viewer | View aggregate counts, feature switch state and current announcement |
| Editor | Viewer capabilities, publish or unpublish a plain-text announcement, create or edit validated level drafts |
| Owner | Editor capabilities, pause or resume server features, view the last 100 administrative changes |

Administrative write operations record actor, role, timestamp, operation and
target in SQLite with the corresponding change. No operator credentials,
player names, saves, payment data or copied level JSON are recorded in the
audit log. Protect the SQLite file and ensure only authorized operators have
console access.

Level drafts use Workshop JSON, are revision-checked, and are tested for a
legal opening in the actual game engine. They are saved as drafts, not applied
to installed games or ranked puzzles. Copy draft JSON back to the Workshop for
playtesting. The maintenance switches block new attempts or cloud uploads only;
a prior valid ranked ticket can still submit and existing cloud progress can
still be restored. Existing switch settings persist across server restarts,
even if management access is disabled. Announcements are available as public
plain text at `GET /api/announcements`; a client must display them as text,
not interpolate them as trusted HTML.

This console does not perform player impersonation, billing, purchases,
live campaign deployment, or edits to the installed game's economy or assets.
