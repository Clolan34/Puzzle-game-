# Relic Isles: Rise of the Ancient Guardians

V3 milestone 1 is a standalone web update based on the December 5 Relic Isles Adventure export. It is not a new Android release or the full V3 expansion.

## Play

1. Download `Relic-Isles-V3-Milestone-1.html`.
2. Open it in a current browser. If it blocks local module scripts, serve the file from a local static server and open it there.
3. From **Explorer camp → Puzzle modes**, select **Guardian trial**, a difficulty, and a seed, then press **Play**. Break the ward by matching its displayed weakness. In phase two, match a different weakness and reach the score target.
4. The normal campaign is available from the main **Play** button. The game keeps the existing web save key and format; work from a copy if checking an existing save. Browser storage is scoped to the browser and origin; this build does not transfer a save out of an installed Android app.

## What's new

- Seeded, offline Guardian Trial with two distinct gem weaknesses, two phases, and a phase/health indicator.
- Goal-aware hints simulate up to ten candidate swaps without changing player state. Ranked puzzles still disable hints.
- Original campaign, artwork, controls, and storage schema are preserved. The downloadable Library originals and GitHub main branch are unmodified.
- No new runtime packages, network endpoints, accounts, or billing. The existing optional online features are unchanged and were not revalidated.

## Rebuild and test

This branch contains the exported build and a reversible patch, not the original unbundled Android/Vite project. Keep the original export and ZIP as backups. The patch refuses unrecognized exports and will not overwrite an existing output file.

- `node tools/upgrade-export.mjs /path/to/Relic-Isles-Adventure.html`
- `node tools/test-export.mjs`

Engine validation: 1,000 legal campaign opening boards without initial matches; all 20 campaign guardian stages solved by an automated replay; 60 trial setups solved; 619 mid-trial hints checked for legality and non-mutation. Also checked active-save round trips, first-clear reward deduplication, disabled ranked hints, and bundle syntax. This does not establish solvability for every campaign level or coverage of every trial seed.

## Release gates

- First: recover and inspect the unbundled source ZIP, integrate these changes in the original source, and run the web/Android UI end to end (including save migration and offline relaunch).
- Next: elemental powers, more distinctive guardian abilities and reactions, companion evolution, treasure hunt and restoration expansion, and a profile of input, frame rate and memory on Android.
- Later: V4 events/crafting, V5 online features, monetization and publishing. No new APK, AAB, physical device test, or performance benchmark was produced for this checkpoint.
