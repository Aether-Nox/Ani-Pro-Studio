# Ink 2.0, Manga Pro Browser 2.0 and Shield 3.2

Preview the [desktop launcher](../../reports/ink2/popup.png), [appearance settings](../../reports/ink2/desktop-library.png), [Android home](../../reports/ink2/android-home-preview.png) and [Midnight home](../../reports/ink2/android-night-preview.png).

The current local builds are the [desktop Lite ZIP](../../release/latest/Manga-Pro-Ink-2-Lite.zip) and [signed Android APK](../../release/android/Manga-Pro-Shield-3.2.apk). For GPU use, extract the [Whisper Small pack](../../release/latest/Manga-Pro-Whisper-Small.zip) over the unpacked desktop folder. All ten optional files matched the project digest list. Older ZIPs and APKs are preserved.

To keep your extension ID and existing profile storage, update your usual unpacked extension in place after backing it up. Reload it in Chrome or Brave and refresh open reader tabs. Avoid uninstalling the old extension or switching to a different unpacked path. On Android install over the existing application signed with the same certificate.

## Controls

- Desktop has one launch action for the remembered engine and workspace. Expand Change engine or Shield for the other controls. The HUD offers opacity, docking and full-screen hiding under Reading comfort. The popup and control center both lead to the Reading room.
- Android opens a native search and reading screen. Its menu contains history, private browsing, site data, appearance, settings and Shield. Within a website use the reader menu for reading controls. Use the tab counter for the searchable overview, tab groups and hibernation. Long-press a history entry to delete it. The desktop extension relies on the host browser for tabs and private windows.
- Typography and artwork are local. The Android start screen uses a sampled bitmap. Private browsing, Eco mode and low-memory conditions disable tab thumbnail capture. Active content or an unsaved Ink workspace can keep a renderer alive.
- Shield 3.2 reduces the frequency of overlay scans during quiet periods. It responds to added frames and dialogs, pauses observation in hidden documents and shows up to 16 recent page events. Version choices include 3.1 and 3.0. Page reports are best-effort diagnostics and can be influenced by page scripts. They should not be interpreted as verified ad counts.

## Privacy

History is off by default. Desktop captures eligible launches through Manga Pro. Native Android records eligible HTTPS reader visits. Search and retention are local. The desktop library uses IndexedDB with an AES-GCM key in that browser profile. Android uses SQLite and Android Keystore. Timestamps, record identifiers and preferences are outside the encrypted payload. Anyone with access to the running profile may be able to read saved visits. Desktop history is separate from the browser's own browsing history. Search decrypts batches and can take longer for large collections.

Desktop site cleanup requests the optional browsingData permission. The confirmation distinguishes site data and Manga Pro history. Android cookie and cache removal applies to all regular sites. Clearing cookies can sign you out. History time filters on Android apply to history only. A saved position depends on the layout of the page. Desktop scroll restoration requires existing host access.

Android private reading requires WebView multi-profile support. A private profile is separate from regular browsing and cleanup is attempted at session end and later startup. This does not provide guaranteed erasure. Private reading excludes visits from the reading log. It does not hide traffic from websites or Gemini. Account settings, intentional exports and data saved separately by translation tools have their own lifetimes. On desktop, allow the extension in incognito if needed.

## Test results

- [Node](../../reports/ink2/node.txt) passed 179 tests. Android Gradle ran 10 unit tests and produced a signed release APK. The device credential prompt uses a deprecated compatibility API.
- [Integration and live matrix](../../reports/ink2/final/shield-master-report-latest.md) passed 46 checks, including 29 security-related checks. These overlap with other suites. Chrome and Brave loaded Wikipedia, The Guardian, MANGA Plus One Piece #001, WEBTOON Tower of God episode 0 and YouTube home. These checks exercise loading and compatibility. They cannot establish universal blocking or removal of in-stream ads.
- In the 250-panel synthetic DOM test with Fortress, Chrome measured 8.7 ms p95 frame intervals and 64 KiB post-GC heap growth. Brave measured 8.4 ms and 81 KiB. These are JavaScript heap deltas, separate from browser process memory or translation latency.
- [Packaged desktop controls](../../reports/ink2/ui.txt) were exercised in a temporary Edge profile, including widths of 320, 390, 768 and 1440 pixels. [Android privacy checks](../../reports/ink2/android-private.txt) covered a Wikipedia visit across restart, a private Example Domain visit excluded from history, and clearing saved visits. [Tab tests](../../reports/ink2/android-tabs-final.txt) covered switching, hibernation, recovery and the scrollable landscape menu.
- [Android page tests](../../reports/ink2/android-final.txt) used the API 35 ShieldTest35 emulator. Approximate PSS in MiB sums the app and the first reported WebView renderer. Public pages, memory pressure and WebView versions can alter the result. RSS is a different measurement.

| Android stage | PSS in MiB |
| --- | ---: |
| Home after launch | 82 |
| Wikipedia | 188 |
| One Piece | 293 |
| Tower of God | 278 |
| About 5 seconds after closing | 124 |
| 15 seconds | 100 |
| 30 seconds | 98 |
| 60 seconds | 98 |

The [earlier run](../../reports/ink2/android-smoke.txt) retaining the Ink home WebView measured 146.5 MiB after 60 seconds. The updated direct reader exit returns to native home when no Ink workspace is loaded. It measured 98.2 MiB, about 33% lower on that path. This is one paired comparison. No physical iQOO measurements or paid Gemini translation runs were performed in this upgrade.

## Reproduction

Run `node --test tests/*.test.cjs`, `node tests/shield-master-suite.cjs --static --unit --android-static --android-ink --android-overlay --chrome --brave --stress --public-sites` and `node tests/ink2-ui.cjs` with the Chromium executable configured for the latter. The packaged UI test expects the output of `node scripts/package.mjs --ink-lite`. Android QA scripts use the dedicated ShieldTest35 emulator on port 5584. Run `tests/android-shield-smoke.ps1`, `tests/android-shield-tabs.ps1` and `tests/android-ink2.ps1` separately. The privacy test writes and clears the disposable profile's reading log.
