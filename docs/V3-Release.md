# Relic Isles 3.0 QA

The main campaign runs without an account. Open Explorer camp to find the new puzzle modes, Relic vault, and companion progression. Open Events for a month-themed expedition, missions and the free Adventure Track. A separately configured game server is required for the online Crew expedition.

## Changes

- Guardian Trial pits the player against a ward and core with distinct elemental weaknesses. Boss Rush uses three phases and a shared move budget. Spreading lava and board rotation are telegraphed, and an Ice cast can suppress a hazard.
- Zen mode has no timer or hazard. Smarter single-player hints preview likely progress without modifying the board or its random state.
- Companions gain experience and unlock evolutions. Treasure-hunt clears award fragments, unlock relics, and enable crafting. Adventure milestones count mission, restoration and seasonal progress. Existing saves remain readable.
- Optional Crew co-op uses finished server-verified move replays to progress a shared weekly Guardian. Region and personal leaderboard rank, cloud revision conflict handling, and account deletion are available. Local campaign saves are not deleted with an online account.
- Reduced-effects setting also limits the renderer to 30 FPS, a configured target rather than a benchmark result.

## Verification and release gates

`npm ci`, `npm test`, `npm run validate -- 12000`, `npm run build`, and the high-severity npm audit were run in the QA workspace. The generated winning paths are deterministic simulations, not human playthroughs. Browser QA uses touch emulation. Chromium is not an Android device; physical-device performance, actual battery use, old-build in-place updates and broad compatibility remain unverified.

The separate `.qa` APK is for testing and starts with its own save. The unsigned production app bundle, when included, is not installable, signed for release, or published. Keep billing and ad adapters disabled until real provider configuration, credentials, and transaction testing are in place.

## Still outside this checkpoint

New animated cinematics and fully distinct original Guardian artwork, competitive real-time PvP, gifting, a hosted production service, production admin dashboard, paid purchases, ads, and Play Store publication are not part of this build. Crew co-op is asynchronous. Offline play and all included online code remain independent of commercial providers.
