# Bindex iOS TestFlight release

Project identity verified from the current checkout:

- Expo app: `apps/mobile` (`apps/mobile/app.json`)
- Xcode workspace/project: `apps/mobile/ios/Trellis.xcworkspace` / `Trellis.xcodeproj` (legacy filenames)
- Scheme and product: `Bindex` / `Bindex.app`
- Bundle ID: `app.transformable.bindex`
- Display name: inspect the built app's `CFBundleDisplayName`; current native plist uses `$(PRODUCT_NAME)` and project product is `Bindex`.
- Marketing version in Expo config: `0.1.0`. This is a configured value, not proof of the version currently accepted by App Store Connect.
- Expo `ios.buildNumber` and Xcode `CURRENT_PROJECT_VERSION` currently say `1`; do not assume either is the next acceptable upload number.
- Signing team and App Store Connect record: not verified in this checkout. Inspect Xcode accounts/signing and App Store Connect before release.

## Before archiving

1. From the repository root, inspect `git status --short` and review intended changes. Preserve unrelated work.
2. Confirm the bundle ID and marketing version against the existing App Store Connect app record. Keep the existing bundle ID and marketing version unless the release owner explicitly changes them.
3. Choose an unused, newer build number using live App Store Connect or recent verified upload evidence. Inspect the final archive because Expo config, project settings, and plist substitutions can differ.
4. Confirm the installed Xcode account, automatic signing configuration, and this app's actual development team. Never put credentials, API keys, or private signing material in this guide or shell history.
5. This is an Expo project with custom native plugins. Regenerate icons/prebuild only if required by the changes, and review native diffs carefully:

   ```sh
   cd apps/mobile
   pnpm generate:icons
   EXPO_OFFLINE=1 pnpm exec expo prebuild --platform ios --no-install
   ```

   If prebuild is blocked by sandbox access, retry with approved system access. Do not discard custom native changes or run a clean prebuild blindly.

## Archive

Set values after verifying them; `NEXT_BUILD` must be unused and greater than prior uploaded builds. Use a unique release directory and retain logs for evidence.

```sh
cd apps/mobile
RELEASE_DIR="/private/tmp/bindex-release-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$RELEASE_DIR"
NEXT_BUILD=2 # Replace with the verified next build number; 2 is only an example.
TEAM_ID="REPLACE_WITH_VERIFIED_TEAM_ID"
ARCHIVE="$RELEASE_DIR/Bindex.xcarchive"
```

The project plist contains `CFBundleVersion` as a build setting substitution, but verify the effective archive value. If the archive ignores `CURRENT_PROJECT_VERSION`, save the exact original `apps/mobile/ios/Trellis/Info.plist`, temporarily set its `CFBundleVersion` to the chosen build, and use a cleanup trap that restores that exact file on success, failure, or interruption. Before restoring, confirm the file still matches the temporary contents so a concurrent edit is never overwritten. Review `git diff` afterward.

```sh
xcodebuild \
  -workspace ios/Trellis.xcworkspace \
  -scheme Bindex \
  -configuration Release \
  -destination 'generic/platform=iOS' \
  -archivePath "$ARCHIVE" \
  -allowProvisioningUpdates \
  DEVELOPMENT_TEAM="$TEAM_ID" \
  CODE_SIGN_STYLE=Automatic \
  CURRENT_PROJECT_VERSION="$NEXT_BUILD" \
  archive 2>&1 | tee "$RELEASE_DIR/archive.log"
```

Do not lower this project's deployment target to match another app's setup. Add or retain an `IPHONEOS_DEPLOYMENT_TARGET` override only when this project's Xcode/CocoaPods setup requires it, and never set it below the project's supported minimum.

Verify the archive before export: inspect `Info.plist` `ApplicationProperties` for bundle identifier, marketing version, build number, and team; inspect the app's `CFBundleDisplayName`; confirm scheme/product/archive name; and run `codesign --verify --deep --strict` on the archived `.app`. Stop if any identity or signing value differs from the intended release.

## Export and upload

The existing App Store Connect app record must exist. If it does not, the account owner must create it, then retry export from the archive. Use an `ExportOptions.plist` like this, replacing the team ID with the value verified for this project:

```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>destination</key><string>upload</string>
  <key>method</key><string>app-store-connect</string>
  <key>signingStyle</key><string>automatic</string>
  <key>teamID</key><string>REPLACE_WITH_VERIFIED_TEAM_ID</string>
  <key>manageAppVersionAndBuildNumber</key><true/>
</dict></plist>
```

`manageAppVersionAndBuildNumber` can allow export tooling to adjust version/build metadata; inspect exported metadata and upload logs rather than assuming the archive values carried through unchanged.

```sh
xcodebuild -exportArchive \
  -archivePath "$ARCHIVE" \
  -exportPath "$RELEASE_DIR/export" \
  -exportOptionsPlist "$RELEASE_DIR/ExportOptions.plist" \
  -allowProvisioningUpdates 2>&1 | tee "$RELEASE_DIR/upload.log"
```

Treat the upload as successful only when the log reports both `Upload succeeded` and `EXPORT SUCCEEDED`. A message that the package is processing means Apple received it; it does not mean processing finished or testers can install it. Check App Store Connect for processing and tester availability separately. Record and report warnings; a missing Hermes dSYM warning was non-blocking in another app's release, but assess warnings for this build individually.

Finish by restoring any temporary files, reviewing `git status --short` and `git diff`, and reporting archive verification separately from upload and App Store processing status. Never claim a release succeeded without the corresponding evidence.
