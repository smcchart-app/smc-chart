#!/bin/bash
# بناء APK لـ SMC Chart 3.0 من غير Gradle: aapt2 + javac + d8 + zipalign + apksigner
set -e
SDK=${SDK:-/workspace/sdk}
BT=${BT:-$SDK/bt/android-14}
AJ=${AJ:-$SDK/plat/android-34/android.jar}
PROJ=${PROJ:-$(cd "$(dirname "$0")" && pwd)}
# v194: رقم الإصدار من مصدر واحد (sw.js) — نفس رقم الفوتر على الموقع، مفيش رقم مكتوب بثابت هنا
VER=$(grep -o "smcc-v[0-9]*" "$(dirname "$0")/../sw.js" | head -1 | sed 's/smcc-v//')
[ -z "$VER" ] && VER=0
OUT=${1:-/workspace/build/smc-chart-v$VER.apk}
B=/workspace/build/out
cd $PROJ
rm -rf $B/gen $B/classes $B/dex $B/res.zip $B/base.apk $B/unsigned.apk $B/aligned.apk
mkdir -p $B
$BT/aapt2 compile --dir res -o $B/res.zip
$BT/aapt2 link -o $B/base.apk -I $AJ --manifest AndroidManifest.xml -R $B/res.zip -A assets \
  --java $B/gen --min-sdk-version 24 --target-sdk-version 34 --version-code "$VER" --version-name "$VER" --auto-add-overlay
mkdir -p $B/classes
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath $AJ -d $B/classes \
  $(find $B/gen -name '*.java') $(find java -name '*.java') 2>&1 | grep -v 'obsolete\|deprecat\|warning' || true
mkdir -p $B/dex
java -cp $BT/lib/d8.jar com.android.tools.r8.D8 --release --min-api 24 --lib $AJ \
  --output $B/dex $(find $B/classes -name '*.class')
python3 - "$OUT" <<'PY'
import zipfile, shutil
dst='/workspace/build/out/unsigned.apk'
shutil.copy('/workspace/build/out/base.apk', dst)
with zipfile.ZipFile(dst,'a',zipfile.ZIP_DEFLATED) as z:
    z.write('/workspace/build/out/dex/classes.dex','classes.dex')
PY
$BT/zipalign -p -f 4 $B/unsigned.apk $B/aligned.apk
if [ -f "${KS:-/tmp/ks/smc-chart.jks}" ]; then
  $BT/apksigner sign --ks ${KS} --ks-key-alias ${KS_ALIAS:-smcchart} \
    --ks-pass file:${KS_PASS_FILE} --key-pass file:${KS_PASS_FILE} \
    --v1-signing-enabled true --v2-signing-enabled true --v3-signing-enabled true \
    --min-sdk-version 24 --out "$OUT" $B/aligned.apk
  echo "SIGNED $OUT $(stat -c%s "$OUT") bytes"
else
  cp $B/aligned.apk "$OUT"
  echo "UNSIGNED $OUT $(stat -c%s "$OUT") bytes (no keystore yet)"
fi
