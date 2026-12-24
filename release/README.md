# Releases

[Project map](../PROJECT.md) · [Live comparison](../docs/results/ARC3.md) · [Installation](../README.md)

## Choose a build

[Ink 2.0 changes and measurements](../docs/results/INK2.md) · [Ink 2.0 runtime checksums](latest/Manga-Pro-Ink-2-Lite.zip.sha256sums.txt)

Build the current desktop Lite artifact with `node scripts/package.mjs --ink-lite` after generating the extension bundles. The mobile CRX and full ZIP below are earlier builds.

| Package | Use |
| --- | --- |
| [Android APK](android/Manga-Pro-Shield-3.2.apk) | Ink v18 reader, website search and sharing, chapter translation, timed subtitles and Shield 3.2. Check [signing and installation notes](../docs/guides/SHIELD31.md) before upgrading from an older APK. |
| [Mobile CRX](mobile/Manga-Pro-Mobile.crx) · [Mobile ZIP](mobile/Manga-Pro-Mobile.zip) | Touch layout for browsers supporting sideloaded Chromium extensions. |
| [Lite](latest/Manga-Pro-Ink-2-Lite.zip) | ARC 3.0, ARC 2.0, MANA, Gemini, default local speech and Ink. Recommended for most users. |
| [Full](latest/Manga-Pro-store.zip) | Previous UI with Whisper Small. For Ink 2.0, combine Lite and the optional pack below. |
| [Whisper Small](latest/Manga-Pro-Whisper-Small.zip) | Optional overlay for unpacked Lite. Extract into the same extension directory and reload. |

Keep the existing unpacked extension path and browser profile to retain local records. Save edits, reload the extension and refresh open readers. This build uses manifest version 18.2.6. Select **ARC 3.0** in the picker and check for **ARC 3.0** in the activity log.

The full-tab Ink tour appears on a fresh install. For an update, click **Tour** in the launcher or **Replay tour** in Control center.

## Find files

| Folder | Purpose |
| --- | --- |
| [latest](latest/) | Current packages and [file hashes](latest/SHA256SUMS.txt) |
| [history](history/) | Original numbered releases and fingerprints used by regression tests |
| [backups/before-reader-shields](backups/before-reader-shields/) | Release before live reader overlay and multi-host fixes |
| [backups/before-image-access](backups/before-image-access/) | Release before the image access and click fixes |
| [backups/ink-tour](backups/ink-tour/) | Verified release before scenes and adaptive Ink controls |
| [backups/ink-details](backups/ink-details/) | Verified release set before onboarding and motion preferences |
| [backups/ink-refresh](backups/ink-refresh/) | Full release set before the Ink menu and cursor update |
| [backups/arc3](backups/arc3/) | Previous ARC 3.0 release before the timing and Ink updates |
| [backups/arc2](backups/arc2/) | Complete release set before ARC 3.0 |
| [backups/arc1](backups/arc1/) | Original full, Lite, GPU and hash files immediately before ARC 2.0 |
| [backups/legacy](backups/legacy/) | Ink, storage and pre-ARC snapshots |
| [previews/ink-scenes](previews/ink-scenes/) | Seasonal welcome, dashboard, commands and Focus view |
| [previews/ink-tour](previews/ink-tour/) | Day and night artwork, demos and setup |
| [previews/ink-details](previews/ink-details/) | Current menus, cursors, compact layouts and Experimentation |
| [previews/ink-refresh](previews/ink-refresh/) | Earlier Ink screenshots from the local test profile |
| [previews](previews/) | Earlier screenshots |
| [benchmarks](benchmarks/) | Local benchmark records |
| [launchers](launchers/) | Optional Windows browser GPU launchers |

The original ZIPs take 11.61 GB. The three new packages add 2.29 GB. The new layout preserves all previous archives.

All 34 originals have a [SHA-256 inventory](original-files.sha256). Run **python scripts/catalog.py --verify** from the project root to confirm them. Rebuilding affects only latest. Run **npm run package**, **python scripts/split-models.py**, **python scripts/verify18.py** and **python scripts/catalog.py** in that order to refresh and verify the current release and map. The archives are local build artifacts excluded from Git.
