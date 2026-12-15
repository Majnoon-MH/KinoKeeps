# KinoKeeps — Personal Movie, TV & Anime Archive

KinoKeeps is a local-first personal watch archive. Your library and viewing status stay on the device and can be viewed or edited offline. TMDB is optional and is used only for online search and fresh metadata/poster lookups.


## Run locally on Windows

1. Install Node.js LTS.
2. Double-click `run-local.bat`; on first run it installs dependencies and builds the Firebase bridge.
3. The app opens at `http://localhost:8000`. Ensure `localhost` is listed in Firebase Authentication authorized domains for Google sign-in.

To run the Electron desktop build from a terminal in the project folder: `npm install`, then `npm run start:desktop`.

## Features

- Watch states: watchlist, watching, watched, paused, and ended.
- Search, filters, sorting, grid/list layouts, and library statistics.
- Add/edit titles, year, genres, personal rating, season, and episode.
- Optional TMDB lookup for posters, synopsis, genres, and public rating.
- Manual, step-by-step TMDB matching for imported titles to avoid linking similarly named items incorrectly.
- Import/export the plain-text `KinoKeeps Archive Markdown v1` format (`.md`).
- Import IMDb-exported CSV and KinoKeeps JSON backups.
- Local storage via IndexedDB on web and an app-specific data folder in installed builds.
- Incremental backup: append only a compact patch for each changed item to `changes.ndjson`.
- Automatic snapshot compaction after 100 events to keep the change log bounded.
- Offline caching for the app shell and posters that have already been loaded.
- Persian RTL interface.

## Import the TVtime archive

The private `Frame-TVtime-Archive.md` file is delivered separately from this public project. Do not commit it to GitHub.

1. Launch KinoKeeps.
2. Choose **Import archive**.
3. Select `Frame-TVtime-Archive.md` (the legacy Frame-format file remains supported).
4. Frame imports 1,404 titles with stable IDs.

The workbook was mapped as follows:

| Category | Items |
|---|---:|
| Movies to watch | 96 |
| Series to watch | 29 |
| Currently watching | 65 |
| Watched movies | 971 |
| Paused series | 70 |
| Ended series | 173 |
| **Total** | **1,404** |

Season and episode progress is preserved for all 65 currently watched series. Repeated titles are retained as distinct rows with unique IDs. Line breaks inside five multi-line workbook titles are normalized to spaces so each title imports correctly. The numeric value `9` in the watched-movie column is retained as a title.

See `FRAME-MARKDOWN-FORMAT.md` for the schema. Re-importing the same Markdown file updates matching IDs rather than creating duplicate rows.

## Local storage and incremental backups

### Windows EXE

The app creates `Documents/KinoKeeps Archive`:

- `snapshot.json.gz`: the latest compressed library snapshot.
- `changes.ndjson`: small per-item changes such as status, season, episode, and deletion.

Normal edits append one compact JSON event instead of rewriting the entire library. After 100 events, Frame writes a fresh snapshot and resets the change log. The app's settings dialog can open this folder in Explorer.

### Android APK

The app uses the private `Directory.Data/KinoKeepsArchive` location. These files are in the app-specific internal storage and are not normally visible in a public file manager. They may be deleted when the app is uninstalled or its data is cleared, so keep an exported Markdown or JSON backup somewhere else.

On Android, the snapshot is compact minified JSON and the change log is NDJSON. On Windows, the snapshot is gzip-compressed.

### Web / GitHub Pages

Browsers cannot silently write to an arbitrary folder on the computer. The web version stores the library in that browser's IndexedDB. Use Markdown or JSON export to move the library to another device.

## Offline behavior

- Viewing and editing the locally stored library works offline.
- Posters loaded previously may remain available offline when the browser/WebView cache succeeds.
- TMDB search and new metadata/poster downloads require internet access.
- Cloud synchronization is not active until Firebase is connected to the app code.

## Local development

Install a compatible Node.js version, extract the project, then run:

```bash
npm install
npm run start:desktop
```

For the local web/PWA version, run `run-local.bat` on Windows or `./run-local.sh` on macOS/Linux.

Build a Windows installer:

```bash
npm install
npm run dist:win
```

The installer is written to `dist/`.

## Android APK

Android Studio and the Android SDK are required:

```bash
npm install
npm run cap:add:android
npm run android:debug
```

GitHub Actions workflows are included for a Windows installer and an Android debug APK. The Android workflow artifact is a debug build intended for personal/testing use.

## TMDB

Enter your TMDB token in Frame's local settings. Never commit it or any private configuration to the public repository. Review TMDB's terms, attribution text, and approved logo requirements at the [official attribution page](https://www.themoviedb.org/about/logos-attribution) before using TMDB data.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Firebase and cloud sync

Firebase Web configuration, Google sign-in, and per-item Firestore sync are implemented in the source. The local IndexedDB library remains the source of truth for offline use. Each account stores its documents at `users/{uid}/library/{itemId}`; pending offline deletions are retained locally and uploaded as tombstones when connectivity returns. A local installation is bound to its first cloud UID; signing in with another Google account blocks sync to prevent cross-account archive leakage.

Before cloud sync can work, publish the repository's `firestore.rules` in Firebase Console → Firestore Database → Rules. Until then, the current deny-all rules correctly block cloud reads and writes. The Android workflow is manual-only and additionally requires an Android app registration, SHA-1/SHA-256 fingerprints, and two GitHub Actions secrets; it will not fail on ordinary pushes before those secrets are configured. Electron Google sign-in is included as a popup path but is not yet validated; Google may reject embedded user agents, so do not treat Windows cloud sign-in as confirmed until tested on the generated installer.

## Privacy

- Your private TVtime Markdown archive contains personal viewing history. Never add it to a public GitHub repository.
- Do not commit TMDB tokens or other private configuration.
- `.gitignore` excludes known local archive exports and private data files.


## Google sign-in and cloud sync

Version 1.4.1 adds Google Firebase Authentication, local pending-delete tombstones, and per-item Cloud Firestore sync under `users/{uid}/library/{itemId}`, and persistent Firestore offline cache while retaining IndexedDB as the local library. Publish `firestore.rules` in Firebase Console before signing in.

Run `npm install` and then `npm run build:web` before local web/Electron runs. The public Firebase Web configuration is defined in `scripts/firebase-bridge-entry.js`; it is not a private server key.

For Android native Google sign-in, register package `com.kinokeeps.app` in Firebase, add SHA-1/SHA-256 certificate fingerprints, download `google-services.json`, and configure both `GOOGLE_SERVICES_JSON_BASE64` and `ANDROID_DEBUG_KEYSTORE_BASE64` as GitHub Actions secrets. See `FIREBASE-SETUP-fa.md`.
