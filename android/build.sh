#!/bin/bash
# بناء APK لـ SMC Chart من غير Gradle: aapt2 + javac + d8 + zipalign + apksigner
set -e
SDK=${SDK:-/tmp/sdk}; BT=${BT:-$SDK/android-14}; AJ=${AJ:-$SDK/android-34/android.jar}
export PATH=/tmp/jdk/bin:$PATH
PROJ=/tmp/build/proj
OUT=${1:-/tmp/build/smc-chart-2.4.apk}
cd $PROJ
rm -rf /tmp/build/gen /tmp/build/classes /tmp/build/dex /tmp/build/res.zip /tmp/build/base.apk /tmp/build/unsigned.apk /tmp/build/aligned.apk
$BT/aapt2 compile --dir res -o /tmp/build/res.zip
$BT/aapt2 link -o /tmp/build/base.apk -I $AJ --manifest AndroidManifest.xml -R /tmp/build/res.zip -A assets \
  --java /tmp/build/gen --min-sdk-version 24 --target-sdk-version 34 --version-code 15 --version-name 2.4 --auto-add-overlay
mkdir -p /tmp/build/classes
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath $AJ -d /tmp/build/classes \
  $(find /tmp/build/gen -name '*.java') $(find java -name '*.java') 2>&1 | grep -v 'obsolete\|deprecat' || true
mkdir -p /tmp/build/dex
java -cp $BT/lib/d8.jar com.android.tools.r8.D8 --release --min-api 24 --lib $AJ \
  --output /tmp/build/dex $(find /tmp/build/classes -name '*.class')
python3 - "$OUT" <<'PY'
import zipfile, shutil, sys
dst='/tmp/build/unsigned.apk'
shutil.copy('/tmp/build/base.apk', dst)
with zipfile.ZipFile(dst,'a',zipfile.ZIP_DEFLATED) as z:
    z.write('/tmp/build/dex/classes.dex','classes.dex')
PY
$BT/zipalign -p -f 4 /tmp/build/unsigned.apk /tmp/build/aligned.apk
$BT/apksigner sign --ks ${KS:-/tmp/ks/smc-chart.jks} --ks-key-alias smcchart \
  --ks-pass file:${KS_PASS_FILE:-/tmp/ks/ks.txt} --key-pass file:${KS_PASS_FILE:-/tmp/ks/key.txt} \
  --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
  --min-sdk-version 21 --out "$OUT" /tmp/build/aligned.apk
echo "BUILT $OUT $(stat -c%s "$OUT") bytes"
