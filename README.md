# Frame — Personal Movie, TV & Anime Archive

Frame is a local-first personal watch archive. Your library and viewing status stay on the device and can be viewed or edited offline. TMDB is optional and is used only for online search and fresh metadata/poster lookups.

## Features

- Watch states: watchlist, watching, watched, paused, and ended.
- Search, filters, sorting, grid/list layouts, and library statistics.
- Add/edit titles, year, genres, personal rating, season, and episode.
- Optional TMDB lookup for posters, synopsis, genres, and public rating.
- Manual, step-by-step TMDB matching for imported titles to avoid linking similarly named items incorrectly.
- Import/export the plain-text `Frame Archive Markdown v1` format (`.md`).
- Import IMDb-exported CSV and Frame JSON backups.
- Local storage via IndexedDB on web and an app-specific data folder in installed builds.
- Incremental backup: append only a compact patch for each changed item to `changes.ndjson`.
- Automatic snapshot compaction after 100 events to keep the change log bounded.
- Offline caching for the app shell and posters that have already been loaded.
- Persian RTL interface.

## Import the TVtime archive

The private `Frame-TVtime-Archive.md` file is delivered separately from this public project. Do not commit it to GitHub.

1. Launch Frame.
2. Choose **Import archive**.
3. Select `Frame-TVtime-Archive.md`.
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

The app creates `Documents/Frame Archive`:

- `snapshot.json.gz`: the latest compressed library snapshot.
- `changes.ndjson`: small per-item changes such as status, season, episode, and deletion.

Normal edits append one compact JSON event instead of rewriting the entire library. After 100 events, Frame writes a fresh snapshot and resets the change log. The app's settings dialog can open this folder in Explorer.

### Android APK

The app uses the private `Directory.Data/FrameArchive` location. These files are in the app-specific internal storage and are not normally visible in a public file manager. They may be deleted when the app is uninstalled or its data is cleared, so keep an exported Markdown or JSON backup somewhere else.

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

The Firebase project has been created, and the user enabled Google sign-in provider and Firestore in the console. However, the app has not yet been connected to the actual Firebase configuration or secured Firestore rules. Google login and cross-device cloud sync are therefore not enabled in this version. Until authentication and security rules are implemented and tested, the library remains local.

## Privacy

- `Frame-TVtime-Archive.md` contains personal viewing history. Never add it to a public GitHub repository.
- Do not commit TMDB tokens or other private configuration.
- `.gitignore` excludes known local archive exports and private data files.
