# Bombay Remains for Android

A small Java app around the game's own files. It has no libraries, no native code and no internet permission. App id `com.abhishekhegdekar.bombayremains`, Android 8 (API 26) and newer, made for Android 16 (API 36).

## Build

You need Node 22, a JDK 17 or newer and the Android SDK (Android Studio brings it, or set `ANDROID_HOME`).

```sh
npm ci
npm run build:android          # the game, into dist-android/
cd android
./gradlew assembleDebug        # to try: app/build/outputs/apk/debug/app-debug.apk
./gradlew assembleRelease      # to install: app/build/outputs/apk/release/
./gradlew bundleRelease        # for the Play Store: app/build/outputs/bundle/release/app-release.aab
```

The version comes from `package.json`: 5.2.0 becomes version code 502000. The Play Store wants a higher one for each upload, so raise the version first. Up to nine quick fixes fit in between: add 1 to 9 to `gameCode` in `app/build.gradle.kts`.

## Signing

The key is not in the repository and must never be. Put `keystore.properties` in this folder (git ignores it):

```properties
storeFile=/somewhere/safe/bombay-remains-upload.jks
storePassword=...
keyAlias=upload
keyPassword=...
```

Without that file, release builds come out unsigned.

## Where things are

| File | What it does |
|---|---|
| `MainActivity.java` | The one screen: full screen, Back, sleeping and waking, heat, a crash of the page |
| `AssetServer.java` | Hands the game its files out of the app, parts of files too (music starts from the middle) |
| `GameBridge.java` | What the game can ask for; the page's side is `src/platform/androidApp.ts` |
| `Phone.java`, `Rumble.java` | Facts about the device; the motors of a controller |

What the app leaves out: the Razorpay button and all talk of donations (`LINKS` in `src/config.ts`), because Google Play does not want links to other ways of paying.

## Try it on a virtual phone

`tools/android/emulator.sh 36 pixel_7` starts one, and `node tools/android/play.mjs <folder with the builds> <folder for pictures>` plays the app on whatever is connected. The Android workflow does both on a phone, a tablet and an old phone for every pull request. The icon and the store's banner are drawn by `tools/android/store-art.mjs`.
