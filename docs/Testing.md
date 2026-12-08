# Testing report — Adventure Edition 2.0

| Check | Result |
|---|---|
| TypeScript and production Vite build | Passed |
| Vitest | 55 tests passed |
| Earlier game regression suite | Passed its 100-level board and mechanics check |
| Shipped campaign | All 1,000 deterministic winning replays completed without a booster purchase |
| Generator scale check | 12,000 level definitions passed deterministic simulation. Mean solution length was 5.98 swaps. On 180 boards the solver finished with two or fewer moves |
| Standalone HTML | Chromium opened the downloaded file and completed the opening level using touch events |
| UI interactions | Invalid swap, reload and resume, next-level unlock, story dialogue, construction, decoration, companion upgrade and ability, language selection, timed start |
| Responsive layouts | Board and controls fit at 320 × 568, 360 × 740, 768 × 1024 and 1366 × 768 |
| HTTP integration | Guest account, cloud upload and restore, friend challenge code, server-replayed match, Ghana board and offline reload passed |
| Online service tests | Registration and revocation, separate signed-in devices, account isolation, conflict detection, invalid snapshots, replay ownership, expiry, idempotent scores and weekly medal settlement |
| Dependency audit | npm audit reported zero known advisories for the lockfile at build time |
| Android packaging | Gradle assembleDebug passed. apksigner verified v1 and v2 signatures. Bundled web files matched dist byte-for-byte |
| iOS | Capacitor project generated and synced. Native compilation requires macOS and Xcode |

## Reproduction

Run npm ci, npm test, npm run build, and npm run validate -- 12000. The proof file contains each campaign run's exact swaps, remaining moves and highest cascade. To run the touch and network smoke tests, install Python Playwright and Chromium, then run the following from the project directory. CHROME_BIN can select an installed Chromium executable.

```sh
python scripts/standalone.py ../Relic-Isles.html
python tests/browser.py "file:///absolute/path/to/Relic-Isles.html"
python tests/online_browser.py
```

## Known limitations

This is a playable development release. Physical-device installation, sustained frame rate, battery use and memory pressure on affordable Android hardware still need measurement. The browser tests used Chromium touch emulation with software rendering. Native iOS execution, public service deployment, store signing and production billing have not been tested.

English covers the full game. French translates core navigation and common controls. Story dialogue, helper text and some expansion screens remain in English. Local saves and local event dates can be modified by a device owner. Cloud synchronization is a user-initiated whole-save transfer with revision checks. The server has no email recovery or device attestation. Region is self-selected. Human difficulty, long-term retention and economy balance need player testing. The source contains Git history and GitHub CI configuration. It has no configured remote repository.
