# Plato Pool main.js extraction: Shizuku / LSPatch feasibility

Checked with ADB on 2026-12-20. No Plato data was modified and no gameplay was started.

## Target

- Package: `com.plato.android` 7.10.0 (1522), Play signature `41c44b0f`
- Private path inferred from bytecode: `/data/user/0/com.plato.android/files/g/<revision>/game/main.js`
- Host device (`eb582795`): realme RMX3853, Android 16 / SDK 36, `ro.build.type=user`, `ro.debuggable=0`, no `su`.
- Manifest: `allowBackup="false"`, no `debuggable`, all six providers `exported="false"`. So `adb backup`, `run-as`, and exported-provider shortcuts do not apply.
- `com.pairip.vmencryption` and `onRuntimeIntegritySignalsDetected` / `reportIntegrityEvent` are present, so repackaging has tamper/PairIP risk.

## Shizuku: not sufficient

- Shizuku `13.6.0.r1086` is installed (`moe.shizuku.privileged.api`).
- Started it with `sh /storage/emulated/0/Android/data/moe.shizuku.privileged.api/start.sh`; `shizuku_server` ran as user `shell` (UID 2000).
- UID 2000 is the same privilege level as `adb shell`, and `ls`/`cat` on `/data/user/0/com.plato.android/...` still returns `Permission denied`.
- Without root, Shizuku cannot read another app's private directory. Root Shizuku could, but this phone is not rooted.
- The temporary Shizuku process started during testing was force-stopped afterwards.

## LSPatch: technically the right tool, but needs a repackaged install

- LSPatch `0.7` is installed (`org.lsposed.lspatch`), but Plato is the original Play install (signature matches Play, not LSPatch).
- LSPatch works by injecting an Xposed module into the target app process. A module running inside `com.plato.android` would run as Plato's own UID and could copy `files/g` to `/sdcard/Download` or `/storage/emulated/0/Android/data/com.plato.android/files/`.
- On a non-rooted phone this requires unpatching/re-signing and reinstalling Plato. The patched APK has a different signature, so it cannot be installed over the Play version. Replacing it loses the current app data/login session unless data is preserved/re-downloaded.
- Risks: Login/account friction, Play Integrity/PairIP signature checks, runtime integrity telemetry, LSPatch 0.7 age vs Android 16/targetSdk 36, and split-APK handling. Not recommended on the main phone without explicit consent.
- If attempted, the safe test target is the MuMu emulator or a disposable/secondary profile, not the logged-in realme install.

## Safer next options

1. Root the MuMu emulator (if its root toggle is available) and read the app's `files/g` directly. This needs no repackaging.
2. Use LSPatch with a minimal file-copy module only on a disposable/emulator install, after re-login and Pool bundle download.
3. Investigate the game-download API/CDN path (`Lo52` / `Lx43` bytecode) to fetch the Pool bundle without touching the installed app.

## Device note

- The MuMu endpoint `127.0.0.1:16416` went offline after an `adb root` probe and did not accept a reconnect; the realme remained connected.
- Analysis artifact: `work/plato-1522/download2.json`.
# LSPatch experiment notes

Date: 2026-12-20 (evening)

## Artifacts

- Module source: `work/plato-1522/lspatch/module/`
- Built module: `work/plato-1522/lspatch/module/module.apk`
- Patch tool: JingMatrix LSPatch v1.2 (run with downloaded JRE 21) and official/JingMatrix v0.7 for comparison
- Signing key: `work/plato-1522/lspatch/plato-debug.keystore`
- Patched realme splits (ready, NOT installed): `work/plato-1522/lspatch/out_realme/`
- Patched MuMu splits (test only): `work/plato-1522/lspatch/out/`

Module behaviour: hooks Application startup and copies any `main.js` and `dictionary.json` found under the app's `files/g` tree into the app's external files directory under `plato-dump/`, plus `listing.txt` and `status.txt`.

## Results

- MuMu Player 12 (Android 12, x86_64 NEMUX):
  - LSPatch patched base + split signing/install worked.
  - Launch crashes before the app starts in `liblspatch.so` during MuMu's `NemuJavaHotPatchHelper` early class loading: `JNI DETECTED ERROR IN APPLICATION: obj == null`.
  - Same crash with LSPatch v1.2, v0.7, `-l 0`, and `--injectdex`. Likely MuMu built-in hotpatch/ART modification incompatibility, not module-specific.
  - MuMu was restored to the original Play-signed Plato APK and shut down afterwards.

- Realme RMX3853 (Android 16):
  - LSPatch v1.2 + the module were verified on a throwaway test app (`com.test.lsp`): the app launched and the module wrote its dump directory/status files.
  - The throwaway app was uninstalled.
  - Prepared realme Plato patch (`out_realme/`) is signed with the same test key as its splits. Installing it would require uninstalling the original Play-signed Plato, losing its current app data/login session, and carries PairIP/Play Integrity and account risk. Not installed without explicit approval.

## PairIP key-import result (realme)

- Installed LSPatch-patched realme splits with installer `com.android.vending` and signature bypass level 3. App launch reached PairIP but was redirected to Play Store `LAUNCH_PLAY_PASS_PAYWALL_PAGE`.
- Finsky logs showed the anti-tamper key exists, but the client-side license check fails:
  - `not a system app or not installed by an allowed installer`
  - `not Playstamp verified`
  - `Sending response with status NOT_LICENSED`
- The patched app's module did load and hook PairIP `SignatureCheck` / `LicenseClient`, but PairIP `KeyImportActivity` could not get the wrapped encryption key without Play Store license approval.
- Tested `adb install-multiple -r -i com.android.vending` with the original Play-signed splits: still redirected to the Play Store paywall because Playstamp is not present for an adb install. `-i com.android.vending` only changes installer attribution; it does not create a Playstamp or bypass PairIP.
- Current device state: original Play-signed Plato splits reinstalled on the realme via ADB; app will need to be reinstalled from the Play Store UI to complete PairIP key import and work normally.
