#!/usr/bin/env bash
#
# Builds the generated Capacitor iOS project.
#
#   bash scripts/ios-build.sh signed      -> signed IPA (requires signing secrets)
#   bash scripts/ios-build.sh simulator   -> simulator .app zip (no signing)
#
# Signed-mode env:
#   IOS_CERTIFICATE_BASE64
#   IOS_CERTIFICATE_PASSWORD
#   IOS_PROVISIONING_PROFILE_BASE64
#   APPLE_TEAM_ID
#
set -euo pipefail

MODE="${1:-simulator}"
APP_ID="${CAPACITOR_APP_ID:-com.glaura.app}"
SCHEME="App"
WORKSPACE="ios/App/App.xcworkspace"
VERSION_NAME="${MOBILE_VERSION_NAME:-1.0.0}"
BUILD_DIR="build"
ARCHIVE_PATH="$BUILD_DIR/Glaura.xcarchive"
EXPORT_DIR="$BUILD_DIR/export"
DIST_DIR="dist"
ROOT_DIR="$(pwd)"

mkdir -p "$BUILD_DIR" "$DIST_DIR"

echo "[ios] mode: $MODE"
echo "[ios] app id: $APP_ID"
echo "[ios] version: $VERSION_NAME"

if [ "$MODE" = "signed" ]; then
  : "${IOS_CERTIFICATE_BASE64:?IOS_CERTIFICATE_BASE64 is required}"
  : "${IOS_CERTIFICATE_PASSWORD:?IOS_CERTIFICATE_PASSWORD is required}"
  : "${IOS_PROVISIONING_PROFILE_BASE64:?IOS_PROVISIONING_PROFILE_BASE64 is required}"
  : "${APPLE_TEAM_ID:?APPLE_TEAM_ID is required}"

  KEYCHAIN_PATH="$RUNNER_TEMP/glaura-build.keychain-db"
  KEYCHAIN_PASSWORD="$(openssl rand -base64 24)"
  CERT_PATH="$RUNNER_TEMP/glaura-cert.p12"
  PROFILE_PATH="$RUNNER_TEMP/glaura.mobileprovision"
  PROFILE_PLIST="$RUNNER_TEMP/glaura-profile.plist"
  EXPORT_OPTIONS="$RUNNER_TEMP/ExportOptions.plist"

  security create-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
  security set-keychain-settings -lut 21600 "$KEYCHAIN_PATH"
  security unlock-keychain -p "$KEYCHAIN_PASSWORD" "$KEYCHAIN_PATH"
  security default-keychain -s "$KEYCHAIN_PATH"

  printf '%s' "$IOS_CERTIFICATE_BASE64" | openssl base64 -d -A > "$CERT_PATH"
  security import "$CERT_PATH" \
    -k "$KEYCHAIN_PATH" \
    -P "$IOS_CERTIFICATE_PASSWORD" \
    -T /usr/bin/codesign
  security set-key-partition-list \
    -S apple-tool:,apple:,codesign: \
    -s -k "$KEYCHAIN_PASSWORD" \
    "$KEYCHAIN_PATH"

  printf '%s' "$IOS_PROVISIONING_PROFILE_BASE64" | openssl base64 -d -A > "$PROFILE_PATH"
  mkdir -p "$HOME/Library/MobileDevice/Provisioning Profiles"
  INSTALLED_PROFILE="$HOME/Library/MobileDevice/Provisioning Profiles/glaura.mobileprovision"
  cp "$PROFILE_PATH" "$INSTALLED_PROFILE"

  security cms -D -i "$PROFILE_PATH" > "$PROFILE_PLIST"
  PROFILE_NAME="$(/usr/libexec/PlistBuddy -c 'Print :Name' "$PROFILE_PLIST")"
  echo "[ios] provisioning profile: $PROFILE_NAME"

  cat > "$EXPORT_OPTIONS" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>method</key>
  <string>app-store-connect</string>
  <key>teamID</key>
  <string>${APPLE_TEAM_ID}</string>
  <key>signingStyle</key>
  <string>manual</string>
  <key>uploadSymbols</key>
  <true/>
  <key>provisioningProfiles</key>
  <dict>
    <key>${APP_ID}</key>
    <string>${PROFILE_NAME}</string>
  </dict>
</dict>
</plist>
PLIST

  xcodebuild \
    -workspace "$WORKSPACE" \
    -scheme "$SCHEME" \
    -configuration Release \
    -destination 'generic/platform=iOS' \
    -archivePath "$ARCHIVE_PATH" \
    DEVELOPMENT_TEAM="$APPLE_TEAM_ID" \
    CODE_SIGN_STYLE=Manual \
    CODE_SIGN_IDENTITY="Apple Distribution" \
    PROVISIONING_PROFILE_SPECIFIER="$PROFILE_NAME" \
    -allowProvisioningUpdates \
    archive

  xcodebuild \
    -exportArchive \
    -archivePath "$ARCHIVE_PATH" \
    -exportPath "$EXPORT_DIR" \
    -exportOptionsPlist "$EXPORT_OPTIONS" \
    -allowProvisioningUpdates

  IPA_PATH="$(find "$EXPORT_DIR" -name '*.ipa' -type f | head -n 1)"
  if [ -z "$IPA_PATH" ]; then
    echo "No IPA produced by xcodebuild." >&2
    exit 1
  fi

  cp "$IPA_PATH" "$DIST_DIR/Glaura-${VERSION_NAME}.ipa"
  echo "[ios] signed IPA: $DIST_DIR/Glaura-${VERSION_NAME}.ipa"
else
  xcodebuild \
    -workspace "$WORKSPACE" \
    -scheme "$SCHEME" \
    -configuration Debug \
    -sdk iphonesimulator \
    -derivedDataPath "$BUILD_DIR/DerivedData" \
    CODE_SIGNING_ALLOWED=NO \
    build

  APP_PATH="$(find "$BUILD_DIR/DerivedData/Build/Products" -name 'App.app' -type d | head -n 1)"
  if [ -z "$APP_PATH" ]; then
    echo "No simulator .app produced by xcodebuild." >&2
    exit 1
  fi

  (
    cd "$(dirname "$APP_PATH")"
    zip -qr "$ROOT_DIR/$DIST_DIR/Glaura-simulator.zip" "$(basename "$APP_PATH")"
  )
  echo "[ios] simulator build: $DIST_DIR/Glaura-simulator.zip"
fi
