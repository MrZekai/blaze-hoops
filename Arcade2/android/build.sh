#!/usr/bin/env bash
# Wraps the standalone V5 HTML in a minimal WebView APK (debug-signed, for testing only).
set -euo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
SDK=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}
if [[ -z "$SDK" ]]; then echo 'Android SDK required (platform 35 and build-tools 35.0.0).'; exit 2; fi
BT="$SDK/build-tools/35.0.0"
PLATFORM="$SDK/platforms/android-35/android.jar"
OUT="$HERE/build"
for f in "$BT/aapt2" "$BT/d8" "$BT/zipalign" "$BT/apksigner" "$PLATFORM"; do test -e "$f" || { echo "Missing $f"; exit 2; }; done
rm -rf "$OUT/classes" "$OUT/dex" "$OUT/assets"; mkdir -p "$OUT/classes" "$OUT/dex" "$OUT/assets"
python3 "$REPO/Arcade2/gameplay-integration/build.py" "$OUT/assets/index.html"
"$BT/aapt2" link -I "$PLATFORM" --manifest "$HERE/AndroidManifest.xml" -A "$OUT/assets" -0 html -o "$OUT/unsigned.apk"
javac -source 8 -target 8 -classpath "$PLATFORM" -d "$OUT/classes" "$HERE/src/MainActivity.java"
mapfile -t CLASSES < <(find "$OUT/classes" -name '*.class')
"$BT/d8" --lib "$PLATFORM" --min-api 24 --output "$OUT/dex" "${CLASSES[@]}"
(cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes.dex)
"$BT/zipalign" -f 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
if [[ ! -f "$OUT/debug.keystore" ]]; then keytool -genkeypair -keystore "$OUT/debug.keystore" -storepass android -keypass android -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Android Debug,O=Android,C=US'; fi
"$BT/apksigner" sign --ks "$OUT/debug.keystore" --ks-pass pass:android --key-pass pass:android --out "$OUT/Blaze_Hoops_V5_debug.apk" "$OUT/aligned.apk"
"$BT/apksigner" verify --verbose "$OUT/Blaze_Hoops_V5_debug.apk"
"$BT/aapt2" dump badging "$OUT/Blaze_Hoops_V5_debug.apk" | head -5

