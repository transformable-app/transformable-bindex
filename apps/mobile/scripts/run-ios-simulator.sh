#!/usr/bin/env bash
# Build Bindex with xcodebuild and install/launch on an iOS Simulator (no Expo CLI).
# Automatically targets an already-booted simulator (e.g. from T3 Device Hub),
# or pass SIM_UDID=<udid> / SIM_DEVICE="iPhone 16".
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IOS="$ROOT/ios"
SCHEME="${SCHEME:-Bindex}"
CONFIG="${CONFIG:-Debug}"
SDK=iphonesimulator
DEVICE_NAME="${SIM_DEVICE:-}"
BUNDLE_ID="${BUNDLE_ID:-app.transformable.bindex}"
DERIVED="$IOS/build/DerivedData"
APP="$DERIVED/Build/Products/${CONFIG}-iphonesimulator/Bindex.app"
BUILD_ONLY="${BUILD_ONLY:-0}"
INSTALL_ONLY="${INSTALL_ONLY:-0}"

cd "$IOS"

if [[ "$INSTALL_ONLY" != "1" ]]; then
  echo "→ Building ${SCHEME} (${CONFIG}, ${SDK})…"
  xcodebuild \
    -workspace Trellis.xcworkspace \
    -scheme "$SCHEME" \
    -configuration "$CONFIG" \
    -sdk "$SDK" \
    -destination 'generic/platform=iOS Simulator' \
    -derivedDataPath "$DERIVED" \
    build

  if [[ ! -d "$APP" ]]; then
    echo "Expected app bundle at: $APP" >&2
    exit 1
  fi
fi

if [[ "$BUILD_ONLY" == "1" ]]; then
  echo "Build only — app at: $APP"
  exit 0
fi

if [[ ! -d "$APP" ]]; then
  echo "Missing app bundle (run build first): $APP" >&2
  exit 1
fi

if [[ -n "${SIM_UDID:-}" ]]; then
  UDID="$SIM_UDID"
  echo "→ Using explicit SIM_UDID: ${UDID}"
else
  UDID="$(xcrun simctl list devices booted | sed -n 's/.*(\([0-9A-Fa-f-]\{36\}\)) (Booted).*/\1/p' | head -1)"
  if [[ -n "$UDID" ]]; then
    echo "→ Using already-booted simulator (Device Hub / active): ${UDID}"
  else
    if [[ "${DEVICE_HUB:-}" != "1" ]]; then
      echo "→ Opening Simulator…"
      open -a Simulator
    fi

    if [[ -n "$DEVICE_NAME" ]]; then
      UDID="$(xcrun simctl list devices available | sed -n "s/^[[:space:]]*${DEVICE_NAME} (\([0-9A-Fa-f-]\{36\}\)) (.*/\1/p" | head -1)"
    else
      UDID="$(xcrun simctl list devices available | sed -n 's/^[[:space:]]*iPhone[^()]* (\([0-9A-Fa-f-]\{36\}\)) (.*/\1/p' | head -1)"
    fi

    if [[ -z "$UDID" ]]; then
      echo "No matching available iPhone simulator found." >&2
      echo "Boot a device in Device Hub, set SIM_UDID, or run: xcrun simctl list devices available" >&2
      exit 1
    fi
  fi
fi

echo "→ Booting simulator (${UDID})…"
xcrun simctl boot "$UDID" 2>/dev/null || true
xcrun simctl bootstatus "$UDID" -b

echo "→ Installing and launching ${BUNDLE_ID}…"
xcrun simctl install "$UDID" "$APP"
xcrun simctl launch "$UDID" "$BUNDLE_ID"

echo ""
echo "Done. For a DEBUG build, start Metro in another terminal:"
echo "  cd \"$ROOT\" && RCT_METRO_PORT=8081 pnpm exec expo start --dev-client --port 8081"