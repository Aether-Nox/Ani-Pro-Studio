# Shield 2.0 validation report

[Installation and filtering guide](../guides/SHIELD2.md) · [Release files](../../release/README.md)

Manga Pro 18.2.3 with Shield 2.0 was tested on Windows in disposable Chrome and Brave profiles and on a disposable Android 15 AOSP x86_64 emulator. The final Android APK has version code 4. No personal profile, API keys, private chapters or uploaded credentials were used.

## Results

- All 168 Node checks passed. Five Android JVM tests passed, including a round trip for every indexed host and cosmetic entry. Gradle produced an R8-minified signed APK. The local signing identity was consistent across builds and an in-place update succeeded.
- The release verifier checked 175 desktop files and preserved archive hashes through 18.2.2. The mobile CRX payload matched the ZIP. The APK assets matched the source asset directory. No MANA or ARC source files changed.
- The packaged Standard list contained 51,667 domains. The Pro metadata counted 129,820 network rules in four lists. These describe packaged rules, not ads blocked. In Chrome CSS validation, 41 individual CSS or style rules across 34 hosts failed the parser and were excluded. Zero remaining rules failed that check.
- Chrome and Brave passed local regression tests for an invisible click layer, a customer-support iframe, a reader button triggering a popup, switching Pro to Standard, restoring window.open, pausing a site, and preserving a second independent blocker's rule. A simulated quota test covered insufficient capacity, partial Pro coverage and rollback after a failed update.
- Touch checks covered MANA 16, 17 and 18 plus ARC 2 and 3 at 320 × 568, 873 × 393 and 393 × 873. Additional Ink checks covered mock translation, theme changes, checkpoints, version switching, encrypted storage, recovery and backup verification.
- The Android overlay ran against a synthetic 800 × 8,000 canvas. The first tile was 800 × 2,420. A delayed header expansion left zero vertical offset. Empty pages, resuming completed tiles, scrolling and detaching images passed.

## Browser performance

A controlled Chrome fixture replaced 60 feed cards and scrolled during each of 180 animation frames on a 250-panel page. The second independent test blocker stayed enabled in all cases. All 250 legitimate panel containers retained their layout. Each mode ran once, so small differences can reflect scheduling noise.

| Shield | Median frame | 95th percentile | Post-GC page JS heap | Total measured script time |
| --- | ---: | ---: | ---: | ---: |
| Off | 8.2 ms | 9.2 ms | 1,295 KiB | 3 ms |
| Standard | 8.3 ms | 8.7 ms | 1,386 KiB | 23 ms |
| Pro | 8.4 ms | 9.7 ms | 1,420 KiB | 36 ms |

The 250-panel overlay test timed the first observed disappearance of the inserted overlay, including the scheduled scan delay. Chrome measured 192 ms and Brave 176 ms in the paired regression run. Page JS heap excludes browser processes, the extension worker and decoded image memory.

## Public web checks

These are observations from single visits. Network timing varies with the connection, website state and concurrent build jobs. Request counts include trackers and other blocked resources. They cannot determine total ad coverage. The live test blocked unrelated top-level navigation and dismissed browser dialogs for safety. Popup prevention was tested separately with local fixtures.

| Site or page | Chrome Pro result | Brave Pro result |
| --- | --- | --- |
| Wikipedia | HTTP 200 | — |
| The Guardian | HTTP 200, 15 blocked requests | HTTP 200, 14 blocked requests |
| WEBTOON home | HTTP 200, 72 large images | HTTP 200, 72 large images |
| Tower of God, episode 0 | HTTP 200, reader images present, 9 blocked | HTTP 200, reader images present, 7 blocked |
| Tower of God, episode 1 | HTTP 200, reader images present, 7 blocked | — |
| One Piece #001, MANGA Plus | HTTP 200, reader images present | HTTP 200, reader images present |
| ManhwaBuddy | HTTP 200, 66 images, 5 blocked | HTTP 200, 66 images, 5 blocked |
| YouTube home | HTTP 200, 5 blocked | HTTP 200, 5 blocked |
| YouTube watch page | Video advanced 12.2 seconds with no player error | — |
| MangaForFree | HTTP 200, one large image, as with Shield off | — |
| Comix.to | Domain relocation notice with Shield on and off | — |
| Comix.li | HTTP 200, 100 images loaded | — |
| ToonGod | HTTP 403 challenge with Shield on and off | — |

The YouTube test did not observe an ad state. The service may have supplied an ad-free playback session. It does not prove that pre-roll, mid-roll or server-inserted ads will be removed.

## Android 15

The emulator had 2 GiB of RAM, two virtual CPU cores, a 1080 × 2340 display and Android System WebView 124. The signed release opened Wikipedia, MANGA Plus, WEBTOON, the mobile YouTube homepage and The Guardian. Site pause and resume were checked on the MANGA Plus reader. The keyboard closed after submitting a URL. No app crash appeared in the emulator crash log during the repeatable smoke test.

The following numbers sum the app's and WebView renderer's proportional set size (PSS) from Android dumpsys. They include site content. A separate renderer can use more RAM than the app itself. These are snapshots before and after six scroll gestures. Different request timing and visited pages produced different totals across runs.

| Repeatable smoke test | Before | After |
| --- | ---: | ---: |
| Wikipedia | 168 MiB | 170 MiB |
| One Piece #001 | 293 MiB | 291 MiB |
| Tower of God, episode 0 | 339 MiB | 315 MiB |

Other browsing runs reached about 417 MiB combined on the Guardian. Cold activity launch times for the final APK ranged from 1.58 to 2.34 seconds in the sampled emulator runs. Hardware measurements on the iQOO Neo 7 Pro remain unverified. No live translation request was sent to Gemini. Cloud signing and publication were not performed.

## Reproduce

With the prerequisites in the [guide](../guides/SHIELD2.md), set CHROMIUM_PATH to the target Chrome or Brave executable and run the following from the repository root. The reader-site command makes public network requests. Use SHIELD_MODE=off for a comparison.

```text
node --test tests/*.test.cjs
node tests/shield-e2e.cjs
node tests/ink.cjs
node tests/android-overlay.cjs
node tests/mobile.cjs
node tests/reader-sites.cjs ads https://www.wikipedia.org/ https://mangaplus.shueisha.co.jp/viewer/1000486
python scripts/verify18.py
```

Set SHIELD_BENCH=1 for the frame benchmark and SHIELD_STRESS_ROUNDS=8200 for the long DOM replacement test. The Android smoke test is in tests/android-shield-smoke.ps1. It requires the dedicated disposable ShieldTest35 emulator on port 5584.
