set -eu
: "${TOOLS:?Android build tools}" "${ANDROID_JAR:?android.jar}" "${STORE:?keystore}" "${PASSFILE:?password file}"
export PATH="$TOOLS:$PATH"
mkdir -p out/res/drawable-nodpi out/classes out/dex
cp android/logo.png out/res/drawable-nodpi/
if [ -n "${ECJ:-}" ]; then
java -jar "$ECJ" -nowarn -8 -bootclasspath "$ANDROID_JAR:$TOOLS/core-lambda-stubs.jar" -d out/classes android/MainActivity.java
else
javac -source 8 -target 8 -bootclasspath "$ANDROID_JAR:$TOOLS/core-lambda-stubs.jar" -d out/classes android/MainActivity.java
fi
d8 --lib "$ANDROID_JAR" --min-api 26 --output out/dex out/classes/tz/digitalelites/community/*.class
aapt2 compile --dir out/res -o out/res.zip
aapt2 link -I "$ANDROID_JAR" --manifest android/AndroidManifest.xml -A public -o out/base.apk out/res.zip
zip -qj out/base.apk out/dex/classes.dex
zipalign -f 4 out/base.apk out/aligned.apk
apksigner sign --ks "$STORE" --ks-pass "file:$PASSFILE" --out out/DigitalElites.apk out/aligned.apk
apksigner verify --verbose out/DigitalElites.apk
