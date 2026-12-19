# QR bin links

All web/mobile label previews and printed labels encode `https://bindex.formable.app/bin/BX-XXXX`. The readable short code stays on the label. The website and mobile route open only bins from the signed-in account's inventory. Web sign-in reloads the same URL; mobile sign-in carries the code back to the bin route. Unknown codes show an unavailable message. No public inventory endpoint was added.

## Deployment

1. Set `BINDEX_IOS_APP_ID` to the **application-identifier entitlement** of the signed Bindex app (App ID prefix plus `.app.transformable.bindex`). Verify from this app's signing profile/archive; do not assume the team from another app. The prefix is commonly the Apple Team ID, but may differ for older accounts. No verified identifier is committed here.
2. Set `BINDEX_ANDROID_SHA256_FINGERPRINTS` to comma-separated SHA-256 signing certificate fingerprints. Use the Play **App Signing** certificate for Play installs, not just the upload key. Add development fingerprints only if intentionally testing those builds.
3. Deploy the web app and those runtime environment variables (Compose passes both through). Verify HTTP 200 JSON directly, without redirects/authentication, at `https://bindex.formable.app/.well-known/apple-app-site-association` and `https://bindex.formable.app/.well-known/assetlinks.json`. Endpoints return 503 with no caching until valid identifiers are configured.
4. Enable Associated Domains for the Bindex App ID in Apple Developer and refresh signing profiles as needed. Rebuild/reinstall the iOS app using the existing native workspace; its entitlements and Expo config both include the domain. Android intent filters are in Expo config; regenerate native Android with Expo prebuild before building Android. This is a native configuration change, so an OTA JavaScript update alone cannot enable it.
5. On a signed device build, scan a newly printed QR with the system camera. Test app terminated and app running, signed in and signed out. Sign in and confirm the correct bin. Also test an unknown bin and another account's bin. Uninstall the app and confirm the same QR opens the web sign-in and then the correct bin. Test Android with the actual signing certificate used by the installed build.

Apple caches associations; a new deployment may not appear immediately. OS/user preferences may keep a link in the browser. Typing a URL into a browser address bar is not a reliable app-opening test.

References: [Expo iOS Universal Links](https://docs.expo.dev/linking/ios-universal-links/) and [Android App Links](https://docs.expo.dev/linking/android-app-links/).
