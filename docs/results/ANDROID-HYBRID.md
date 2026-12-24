# Android hybrid chapter translation

[Signed APK](../../release/android/Manga-Pro-Shield-3.1.apk) · [User guide](../guides/SHIELD31.md) · [Integration checks](../../reports/android-hybrid/shield-master-report-latest.md)

Build 27, version 18.2.6. The Android browser collects image and canvas references from the active chapter. It prepares one or two inputs per wave, uses anonymous CORS for eligible CDN images, and encodes bounded JPEG sections asynchronously. It does not move all chapter images through Kotlin or keep an entire decoded chapter in the translation queue. The website and WebView can still retain their own decoded images. Source sections use the existing overlap and completion tracking. Switching tabs or navigating cancels the session.

## Public reader tests

[Mobile Chromium measurements](../../reports/android-hybrid/mobile-web.txt) used the packaged overlay at 393 by 873 CSS pixels. The test applied synthetic overlay rows to exercise rendering without paying for whole chapters. Timings start after site load and include discovery, any automatic scrolling, JPEG encoding, polling, synthetic rendering and cleanup. They exclude model inference.

| Reader | Initially detected | Direct JPEGs | Visible crops | First JPEG | Total |
|---|---:|---:|---:|---:|---:|
| MANGA Plus, One Piece #001 | 4 | 53 | 0 | 292 ms | 33.39 s |
| WEBTOON, Tower of God S1 Ep. 0 | 8 | 8 | 0 | 226 ms | 2.18 s |
| WEBTOON, Tower of God S1 Ep. 1 | 52 | 52 | 0 | 205 ms | 8.11 s |

All three returned to the original position. These are counts of images present in the site reader. The sites determine which pages they expose. MANGA Plus initially stalled at 22–31 images despite showing a counter of 59. The reader now checks the site counter and varies the scroll position near the last loaded page to trigger further discovery. The final test found all 59 entries, including 53 images and six non-comic HTML entries. The latter are excluded. WEBTOON initially exposed five real sources and transparent placeholders on the longer chapter. The reader briefly visits unloaded positions and retries direct discovery. This reduced visible crops from 91 sections in an early build to zero in the recorded run. A site can still require crop consent or block access.

## Live Gemini sample

The isolated Android Ink worker used two project keys for capped sample requests, separate from the public site context. An interior WEBTOON panel produced two translated bubbles in 2.45 seconds. The MANGA Plus sample could not be verified within the test budget. The service returned HTTP 503 among successful responses. The last attempt took about 60 seconds and hit the four-request cap. The initial paired test shared its cap between sites and did not yield a complete result. No full chapter was sent to Gemini. These tests cannot establish linguistic accuracy or full-chapter completion times with a live provider.

## Android 15 emulator

The [build 25 signed release smoke test](../../reports/android-hybrid/signed-smoke.txt) verified Wikipedia, MANGA Plus and WEBTOON, Fortress, scrolling, the translation menu and last-tab cleanup. App plus WebView renderer PSS was 144.5 MiB at startup and 154.6 MiB a minute after close. This run used no keys.

Build 27 contains the additional MANGA Plus counter checks and banner exclusions. The [Android chapter test](../../reports/android-hybrid/emulator-chapters.txt) ran the matching reader in a separately named debug app. It exercised the native Translate button, automatic discovery, JPEG encoding, native validation, Ink message port, overlay rendering and cleanup. The fixture replaced the paid worker response with a fixed 100 ms response and used a synthetic key count. No keys were installed on the emulator. This excludes translation model costs and real worker memory. Samples include Android app and WebView renderer PSS. These are sampled highs on an x86-64 emulator, not device limits.

| Chapter | Processed | Before | Highest sample | Last sample | Time to result check |
|---|---:|---:|---:|---:|---:|
| One Piece #001 | 53/53 | 289.6 MiB | 456 MiB | 373 MiB | 91 s |
| Tower of God S1 Ep. 1 | 52/52 | 287.8 MiB | 314.8 MiB | 303.6 MiB | 29 s |

Both runs used one lane. MANGA Plus presented 55 entries on the emulator, including 53 comic images and two HTML entries. The reader processed the same number of comic images as the browser. It showed an unverified end notice because the site counter still read 59. WEBTOON completed without a notice. Memory varied substantially by site, particularly while MANGA Plus held high-resolution images. The measured total remained substantial even with a bounded queue. There is no controlled before-and-after translation memory comparison.

## Verification and reruns

The project Node suite passed 179 tests. The Android JVM suite passed 10, including the chapter retry budget. The [master report](../../reports/android-hybrid/shield-master-report-latest.md) passed 20 integration and static checks. The standalone hybrid test covers late appends, placeholder sources, reading position, partial retries, stale crops, cancellation, nested scrolling, page-count shortfalls, banner exclusion and a peak of two concurrent detached requests.

Run from the repository root with Playwright installed and CHROMIUM_PATH pointing to Chromium. For Android use a disposable API 35 emulator called ShieldTest35 on port 5584 and configure the Android SDK, Java and Gradle. Run the simulated APK separately from any other WebViews on the emulator so the PSS sample is unambiguous.

```powershell
node tests/android-hybrid.cjs
node tests/android-hybrid-live.cjs
node tests/android-hybrid-qa.cjs
gradle -p node_modules/hybrid-android-qa assembleDebug
./tests/android-hybrid-qa.ps1
```

The optional tests/android-hybrid-gemini.cjs uses two local keys and requires explicit MANGA_REAL_TEST opt-in. The current test caps POST requests at four per site. The script runs the worker in a separate context. Keep browser traces and network logging disabled.

Treat the measurements as individual runs. Performance on a physical iQOO Neo 7 Pro, protected readers, pages inside foreign frames, horizontal pagers and readers that replace earlier page elements remains unverified. Automatic movement is visible on sites that require it. Changing tabs stops the run.
