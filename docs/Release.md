# Mobile release and optional monetization

The downloadable APK is a signed Android debug build of version 2.0. The production web assets are bundled in the APK. No live server is needed to start the campaign. Configure a production HTTPS endpoint if enabling shared tournaments or cloud saves for players.

For a store build, select the final application ID before the first publication, create and protect a release key, increment the version code, and produce a signed Android App Bundle from Android Studio. Test installing, upgrading and restoring on the intended devices. The debug signing key and release credentials are excluded from this package. Build iOS on macOS with Xcode, CocoaPods and your Apple signing team.

## Integration points

src/monetization.ts defines optional rewarded-ad and purchase interfaces. Both adapters are null in this build. The shop spends virtual coins and gems earned through gameplay. No paid transaction is simulated.

A future AdMob adapter can request a voluntary reward at camp or after a level. Keep the ad SDK out of the puzzle scene. Use test ad units during integration. The backend should check the provider's server-side verification signature and grant a nonce-bound reward once. Handle closed, failed and unavailable ads without changing inventory.

For cosmetic purchases, boosters, passes and ad-free upgrades, send the authenticated player's purchase token and product identifier to the backend. Verify ownership, product, purchase state and application ID using the store's server API. Record the store token under a uniqueness constraint, grant entitlements in the same transaction, and handle acknowledgement, refunds, revocation and expiry. Local saves cannot grant paid entitlements. Keep service credentials on the server. These commercial adapters require implementation, provider configuration and sandbox testing before enablement.

Official integration references are [Google Play purchase security](https://developer.android.com/google/play/billing/security) and [AdMob rewarded ads](https://developers.google.com/admob/android/rewarded).
