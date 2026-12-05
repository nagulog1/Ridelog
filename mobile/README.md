# RideLog for Android

The Android app is a [Capacitor](https://capacitorjs.com) shell around the live site
(`capacitor.config.json` points it at https://ridelog-lime.vercel.app/app). Sign-in, sync and every web update
work exactly as on the web, with nothing to republish. What the app adds:

- **Recording with the screen off.** In the app, GPS goes through a background location service
  (`@capacitor-community/background-geolocation`). Android shows a "Recording your ride" notification while a ride
  is running. The switch lives in `frontend/src/lib/native.ts`; the browser keeps using `watchPosition`.
- A home screen icon and launch screen from the compass logo (`mobile/assets`, rendered into `android/` with
  `npx @capacitor/assets generate --android --assetPath mobile/assets`).
- An offline page (`mobile/www/offline.html`) when the phone has no connection at launch.

## Getting the APK

`.github/workflows/android.yml` builds it on GitHub whenever the app files change:

- every run attaches `RideLog.apk` to the run (Actions tab, open the run, Artifacts);
- runs on the default branch also publish it as the latest release
  (https://github.com/nagulog1/ridelog/releases/latest, signed-in collaborators only while the repo is private)
  and commit it to `frontend/public/download/RideLog.apk`, so anyone can download it from
  https://ridelog-lime.vercel.app/download/RideLog.apk (the landing page's Download for Android button).

Open the release on the phone, tap `RideLog.apk`, then Install (allow installs from the browser if asked).
APKs are signed with `android/app/sideload.keystore`, a fixed sideload-only key, so each new version installs over
the last. A Play Store release would need its own upload key kept in a GitHub secret.

## Building locally

Needs Node 22, JDK 21 and the Android SDK: `npm ci && npx cap sync android && cd android && ./gradlew assembleRelease`.
