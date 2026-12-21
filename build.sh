#!/bin/bash
# Builds out/AppVault.apk. Uses the Android SDK when ANDROID_HOME is set, otherwise Ubuntu's own packages
# (aapt, dalvik-exchange, zipalign, apksigner) with android.jar files in tools/.
#   DEBUG=1  makes a debuggable build for the emulator test.
# The signing key is never in the repo: put it in keys/, or a throwaway one is made for testing.
set -e
cd "$(dirname "$0")"
pack() { # manifest, src dir, res dir ('' for none), assets dir ('' for none), output
  local W=out/work; rm -rf $W; mkdir -p $W/gen $W/cls
  aapt package -f -m -J $W/gen -M "$1" ${3:+-S "$3"} ${4:+-A "$4"} -I "$RES" -F $W/base.apk --no-version-vectors -0 woff2 ${DEBUG:+--debug-mode}
  javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d $W/cls $(find "$2" $W/gen -name '*.java') 2>&1 | grep -v "^warning\|^Note\|warnings\?$\|^Picked" || true
  [ -n "$(find $W/cls -name '*.class')" ]
  if command -v d8 >/dev/null; then d8 --min-api 35 --lib "$JAR" --output $W $(find $W/cls -name '*.class')
  else dalvik-exchange --dex --min-sdk-version=28 --output=$W/classes.dex $W/cls; fi
  (cd $W && zip -q base.apk classes.dex)
  zipalign -f -p 4 $W/base.apk $W/aligned.apk
  apksigner sign --ks "$KEY" --ks-key-alias almari --ks-pass "pass:$PASS" --min-sdk-version 28 --out "$5" $W/aligned.apk
}
mkdir -p out keys
if [ -n "$ANDROID_HOME" ]; then
  PATH="$(ls -d "$ANDROID_HOME"/build-tools/3[5-9]* | sort -V | tail -1):$PATH"; JAR="$ANDROID_HOME/platforms/android-35/android.jar"; RES="$JAR"
else JAR=tools/android-35.jar; RES=tools/android-33.jar; fi
if [ -f keys/almari.jks ]; then KEY=keys/almari.jks; PASS="$(cat keys/pass.txt)"
else
  KEY=keys/test.jks; PASS=only-for-testing
  [ -f $KEY ] || keytool -genkeypair -keystore $KEY -alias almari -keyalg RSA -keysize 2048 -validity 9999 -storepass $PASS -keypass $PASS -dname "CN=Test only"
fi
pack app/AndroidManifest.xml app/src app/res app/assets out/AppVault.apk
[ -z "$DEBUG" ] || pack test/dummy/AndroidManifest.xml test/dummy/src "" "" out/dummy.apk
ls -l out/*.apk
