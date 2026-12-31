#!/usr/bin/env bash
# Builds and signs athom.apk without Android Studio or Google's SDK.
#
# Needs: a JDK (17+), and `apt install aapt apksigner zipalign zip android-sdk-platform-23` (Ubuntu 24.04).
# The first run downloads the Android 15 framework (Maven Central) and Google's r8 compiler.
#
#   KEYSTORE=/path/athom-test.jks KEYSTORE_PASS=... VERSION_CODE=2 VERSION_NAME=1.1 android/build.sh out.apk
#
# Every update must be signed with the same key and have a higher VERSION_CODE, or phones refuse it.
# The repository is public: never commit the key or its password.
# SITE_URL=http://10.0.2.2:3000 builds against another address, for testing. Plain http and Chrome remote debugging
# (chrome://inspect) work only in such a build.
set -euo pipefail
: "${KEYSTORE:?Set KEYSTORE to the signing key file}" "${KEYSTORE_PASS:?Set KEYSTORE_PASS}"
OUT=$(realpath -m "${1:-athom.apk}")
SRC=$(cd "$(dirname "$0")" && pwd)/app/src/main
CACHE=${ANDROID_BUILD_CACHE:-$HOME/.cache/athom-android}
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
mkdir -p "$CACHE"

fetch() { # file, url, sha256
  [ -f "$CACHE/$1" ] || { curl -fsSL -o "$CACHE/$1.part" "$2" && mv "$CACHE/$1.part" "$CACHE/$1"; }
  echo "$3  $CACHE/$1" | sha256sum -c --quiet
}
# Ubuntu's aapt2 can't read the resources in the Android 15 jar, so resources are checked against Android 6 instead.
RESOURCES=${ANDROID_RESOURCES_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}
FRAMEWORK=15-robolectric-12650502
fetch android.jar "https://repo1.maven.org/maven2/org/robolectric/android-all/$FRAMEWORK/android-all-$FRAMEWORK.jar" 6c0670454f6fcee9f1b17aa393e81d71bf26e7e6ae7c5777ed3924b062191d5b
fetch r8.jar https://storage.googleapis.com/r8-releases/raw/8.9.35/r8.jar e93ac1c06e99ae5dbdcc835bd97bae406f2b4140be3daa523ef71e5a548927fc

cp -r "$SRC" "$WORK/src"
if [ -n "${SITE_URL:-}" ]; then
  sed -i "s#<string name=\"site_url\">[^<]*<#<string name=\"site_url\">$SITE_URL<#" "$WORK/src/res/values/strings.xml"
  case $SITE_URL in http://*) sed -i 's#<application#<application android:debuggable="true" android:usesCleartextTraffic="true"#' "$WORK/src/AndroidManifest.xml";; esac
fi

aapt2 compile --dir "$WORK/src/res" -o "$WORK/res.zip"
aapt2 link -o "$WORK/base.apk" -I "$RESOURCES" --manifest "$WORK/src/AndroidManifest.xml" --java "$WORK/gen" \
  --min-sdk-version 26 --target-sdk-version 35 --version-code "${VERSION_CODE:-1}" --version-name "${VERSION_NAME:-1.0}" "$WORK/res.zip"
mkdir "$WORK/classes" "$WORK/dex"
find "$WORK/src/java" "$WORK/gen" -name '*.java' -print0 | xargs -0 javac -Xlint:-options -source 11 -target 11 -cp "$CACHE/android.jar" -d "$WORK/classes"
find "$WORK/classes" -name '*.class' -print0 | xargs -0 java -cp "$CACHE/r8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$CACHE/android.jar" --output "$WORK/dex"
(cd "$WORK/dex" && zip -q "$WORK/base.apk" classes.dex)
zipalign -f 4 "$WORK/base.apk" "$WORK/aligned.apk"
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --out "$OUT" "$WORK/aligned.apk"
rm -f "$OUT.idsig"
apksigner verify "$OUT"
echo "Built $OUT"
