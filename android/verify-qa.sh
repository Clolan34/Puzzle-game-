#!/usr/bin/env bash
# Check a signed QA APK and ensure it embeds the current built game.
set -euo pipefail
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
apk="${1:-$here/app/build/outputs/apk/debug/app-debug.apk}"
dist="${2:-$here/../dist}"
sdk="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-}}"
if [[ -z "$sdk" ]]; then
  echo "Set ANDROID_HOME or ANDROID_SDK_ROOT to an Android SDK with Build Tools 35.0.0." >&2
  exit 2
fi
build="$sdk/build-tools/35.0.0"
"$build/apksigner" verify --verbose --print-certs "$apk"
"$build/zipalign" -c -P 16 4 "$apk"
metadata="$("$build/aapt" dump badging "$apk")"
[[ "$metadata" == *"name='studio.relicisles.gemquest.motionqa'"* ]]
[[ "$metadata" == *"uses-permission: name='android.permission.VIBRATE'"* ]]
[[ "$metadata" == *"launchable-activity: name='studio.relicisles.gemquest.MainActivity'"* ]]
printf '%s\n' "$metadata" | awk 'NR <= 6 || /^launchable-activity/'
unzip -tq "$apk"
python3 - "$apk" "$dist" <<'PY'
from hashlib import sha256
from pathlib import Path
from sys import argv
from zipfile import ZipFile

apk, dist = Path(argv[1]), Path(argv[2])
web_files = [p for p in dist.rglob("*") if p.is_file()]
assert web_files and (dist / "index.html").is_file(), "Missing web build"
with ZipFile(apk) as archive:
    assert "classes.dex" in archive.namelist(), "Missing Android executable"
    for web_file in web_files:
        asset = "assets/public/" + web_file.relative_to(dist).as_posix()
        assert archive.read(asset) == web_file.read_bytes(), f"Stale asset: {asset}"
print(f"{len(web_files)} APK assets match dist byte for byte")
print(f"SHA-256: {sha256(apk.read_bytes()).hexdigest()}")
PY
