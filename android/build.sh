set -eu
: "${TOOLS:?Android build tools}" "${ANDROID_JAR:?android.jar}"
export PATH="$TOOLS:$PATH"
if [ "${1:-}" != "--unsigned" ]; then
  : "${STORE:?original keystore}" "${PASSFILE:?password file}"
fi
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
mkdir -p out "$work/res/drawable-nodpi" "$work/classes" "$work/dex"
if [ -f android/logo.png ]; then
  cp android/logo.png "$work/res/drawable-nodpi/"
else
  cp public/logo.webp "$work/res/drawable-nodpi/"
fi
if [ -n "${ECJ:-}" ]; then
java -jar "$ECJ" -nowarn -8 -bootclasspath "$ANDROID_JAR:$TOOLS/core-lambda-stubs.jar" -d "$work"/classes android/MainActivity.java
else
javac -source 8 -target 8 -bootclasspath "$ANDROID_JAR:$TOOLS/core-lambda-stubs.jar" -d "$work"/classes android/MainActivity.java
fi
d8 --lib "$ANDROID_JAR" --min-api 26 --output "$work"/dex "$work"/classes/tz/digitalelites/community/*.class
aapt2 compile --dir "$work"/res -o "$work"/res.zip
aapt2 link -I "$ANDROID_JAR" --manifest android/AndroidManifest.xml -o "$work"/base.apk "$work"/res.zip
zip -qj "$work"/base.apk "$work"/dex/classes.dex
zipalign -f 4 "$work"/base.apk "$work"/aligned.apk
if [ "${1:-}" = "--unsigned" ]; then
  cp "$work/aligned.apk" out/DigitalElites-unsigned.apk
  exit 0
fi
apksigner sign --ks "$STORE" --ks-pass "file:$PASSFILE" --out out/DigitalElites.apk "$work"/aligned.apk
apksigner verify --verbose --print-certs out/DigitalElites.apk
