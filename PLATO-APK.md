# Plato Pool package investigation

Device build com.plato.android 7.10.0 (1522), ARM64. The installed base, IAP, ARM64 and xxxhdpi splits are saved under work/plato-1522. Their sizes and SHA-256 digests are in [the evidence file](plato-apk-evidence.json). APK files were copied from the installed application without modification. No new game or session was started.

## What loads the game

The host has a native gameplay bridge, com.playchat.Sonic. In classes.dex, c53.d builds a directory under the private files directory named g. GameView.b constructs a child directory and reads dictionary.json there. Sonic.callNativeInit uses the GameView directory. Sonic.onInitialize calls native_loadMain. The ARM64 library libsonic.so contains V8 identifiers, a /game/main.js string at file offset 0xc44709, adjacent missing-logic diagnostics, and JavaScript callback names for messaging and turn changes. This is consistent with separately loaded JavaScript game logic. It does not show which script was executed in a given match.

The four ZIP directories contain 16,205 entries. The web-app ZIP in base.apk is for Match Monsters. The Pool cue_ball hit was a balloon-dog cue image. The billiard text in base.apk was in an emoji catalog. A search of non-media members and nested ZIP files found the main.js path in the native library only. See audit.py for exact terms and exclusions. Unnamed, compressed or dynamically fetched content cannot be ruled out.

## What the Android host saves

* Sonic.syncSessionLocalState takes the existing state branch for more than two bytes. Otherwise it initializes from the session JSON object. Sonic.isInvalidGameState attempts JSON parsing. Sonic.syncSession decodes UTF-8 bytes and forwards a string and integer to native_syncSession.
* Sonic.move passes a move to native_move. Sonic.onDrawFrame calls native_onDrawFrame separately. The package does not establish that each rendered frame has a corresponding state snapshot.
* Sonic.saveLocalState writes a string to local_data. On a successful native_destroy with a game view, the host posts a runnable with the returned string and local_data. The game-view branch in s.run stores the native result as UTF-8 bytes in the session field m96.p and the optional local string in m96.r. The label in m96.toString identifies p as state. These are build-specific in-memory fields. The subset inspected does not establish the disk format or persistence interval.
* No observed Pool payload establishes ball position keys, velocity, angular momentum, input power, or how often these are present. Session JSON may describe a turn boundary rather than a moving table. No live payload was collected.

## Remaining physics questions

No confirmed Pool integrator, collision constants, coordinate system or exact timestep were recovered. The prior 89.90 Hz estimate still measures visible motion only. Keep the existing simulator parameters as empirical estimates. The data needed to resolve this are a readable Pool-specific gameplay bundle and a matching session export or documented schema. Android reported the installed package as non-debuggable and the accessible external files folder listed only Pictures. No private data was copied or access controls changed.

## Reproduction

In work/plato-1522 use python focus.py followed by python audit.py with the pulled APKs and extracted ARM64 libsonic.so. The method offsets in the evidence file are Androguard instruction byte offsets relative to the method. The native offsets refer to the uncompressed ELF. trace.py is an additional cross-reference survey. The REA Android provider lacked its external JADX JAR, so the DEX inspection used Androguard 4.1.4. No target code was executed by the analysis scripts.

