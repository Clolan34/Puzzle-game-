# Relic Isles · Gem Quest — Rise of the Ancient Guardians

An offline-first match-three game for Android and modern browsers. Its 1,000 campaign levels cover 20 tropical fantasy islands. Explorer camp contains the story journal, restoration, companions, puzzle modes, achievement collection and optional online competitions.

## Play

On Android, the 3.0 QA APK installs as **Relic Isles QA** using application ID `studio.relicisles.gemquest.qa`. It is a separate app, so it does not overwrite the old installation or import its local save. The production application ID remains `studio.relicisles.gemquest`. Android 6+ is the manifest minimum; physical-device compatibility has not been certified.

The standalone HTML contains the game, artwork, fonts and audio implementation. Download it and open it in a modern browser. Embedded previews and phone file viewers can restrict scripts. The APK provides the most direct phone experience. Hosted websites, downloaded files and the APK have separate local saves.

Tap neighboring gems or swipe to match three. Use arrows and Enter on a focused board or H for hints. Four in a line creates stripes, five creates a prism, and a T or L creates a burst. Combine specials for larger effects. Use the green Play button to start or resume. The Explorer camp button opens the expansion.

## New in 3.0

- Guardian Trial and Boss Rush with tracked weaknesses, six elemental effects and timed board hazards. Zen mode and objective-aware hints.
- Relic vault and workshop, companion evolution, treasure-hunt progress, and island restoration milestones.
- Seasonal expeditions, daily and weekly missions, and a free seasonal rewards track.
- Optional online Crew expeditions, regional rankings, cloud revision conflict handling, and account deletion. The SQLite server must be configured separately for shared use.

[Release and verification notes](docs/V3-Release.md)

## Develop

Use Node 24.12+ and npm. Install dependencies with `npm ci`. Start the frontend with `npm run dev`. To play with online services on one origin, run the following from the project directory.

```sh
npm run build
npm run server
```

Visit **http://127.0.0.1:4141**. Select **Explorer camp → Online expeditions → Connect**. Register or choose an online guest. The bundled SQLite server initializes its database on first start. It requires no third-party accounts, AI keys or paid services. The supplied web build under `dist/` can also be served by a static web host. First load it online to populate its offline cache.

## Validate and package

```sh
npm test
npm run validate -- 12000
npm run build
npx cap sync
```

The `android/` and `ios/` directories are native Capacitor projects. Use JDK 21, Android SDK 35 and build-tools 34/35 for Android. From `android/`, run `./gradlew assembleDebug`. The resulting APK is under `app/build/outputs/apk/debug/`. For iOS, run the sync on macOS with CocoaPods and Xcode installed. Select a development team in Xcode before building.

Use the included Git history with `git clone source-history.bundle relic-isles` from the extracted directory. A GitHub Actions workflow checks pushes and pull requests after the project is connected to a repository.

## Guides

- [Game mechanics, level editing and art](docs/Development.md)
- [Online configuration and database](docs/Online.md)
- [Mobile releases and monetization](docs/Release.md)
- [Testing report and known limitations](docs/Testing.md)
