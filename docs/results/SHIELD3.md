# Shield 3.0 · Manga Pro 18.2.5 verification

These results apply to the local Windows build. Test groups overlap and should be read separately.

| Check | Outcome |
| --- | --- |
| Node regression suite | 173 passed, 0 skipped |
| Shield audit with Chrome, Brave, static analysis, VM and Android browser fixtures | 36 passed, 0 warnings, 0 skipped |
| Android JVM tests | 7 passed |
| Signed Android release | Release lint, APK certificate, SHA-256 and asset parity passed |
| Desktop and mobile | 179 desktop files verified. Mobile ZIP Shield sources verified. CRX signed |
| Supplemental Brave entries | 16,890 hosts in 34 rule groups, zero exact host conflicts in the Pro exception audit |
| Real sites in Fortress | Wikipedia, One Piece #001 on MANGA Plus, Tower of God episode 0 on WEBTOON, Guardian and YouTube returned HTTP 200 on both browsers |
| Chapter fixture | 15 images, 22 sections, scroll restored, no duplicate completed sections. Partial retry, dark theme and overlay hide/restore passed |
| Android engine fixture | Verified ARC 3.0 routing, mock 429 propagation, next request success, MANA selection, exact cache, captions, file handling and export |

The live site checks verified loading and sampled visible content. They did not test every page, play every video or measure Gemini translation quality. No real Gemini requests were required. The local tests do not prove resistance to every page script. Desktop and Android share filter sources but differ in request metadata, frame access and navigation support.

## Desktop benchmark

The 250-panel simulation retained all panels. In a representative run the page JavaScript heap rose from 1,309 KiB to 1,584 KiB with Fortress on Chrome and from 1,353 to 1,632 KiB on Brave. Median frame intervals were 8.3 ms and the 95th percentile was 8.5 ms for both browsers in Fortress. These numbers exclude the browser, other tabs, extension worker, native allocations and GPU buffers. Frame time is not translation latency.

## Android emulator

Android 15 API 35, System WebView 124.0.6367.219. One app process and one WebView renderer were present. Combined memory is their summed proportional set size (PSS) from adb dumpsys meminfo, rounded to MiB. These samples do not establish a peak or an upper bound.

| Screen | Initial PSS | After six swipes |
| --- | ---: | ---: |
| Ink home | 144 MiB | — |
| Wikipedia | 201 MiB | 182 MiB |
| One Piece | 269 MiB | 262 MiB |
| Tower of God | 336 MiB | 332 MiB |
| Ink home five seconds after Close site and free memory | 268 MiB | — |

Cold activity launch took 1,245 ms in the site run. The APK was installed over the prior test build. Fortress selection and scrolling passed. A separate test forced WebView renderer termination on Ink home and on Wikipedia. In both cases the app process survived and a new renderer started. Wikipedia reloaded on first failure. A repeated failure returned to Ink home. A shared HTTP Wikipedia URL opened over HTTPS.

The APK's 48 MiB decoded-image budget replaces the earlier 64 MiB scheduler setting. It does not cap total PSS. Even the cold home screen exceeded 50 MiB. Real hardware, WebView version, image sizes and GPU behavior will change these figures. No physical iQOO device or live translation workload was measured.

## Reproduction

Run `node --test tests/*.test.cjs`, `node tests/shield-master-suite.cjs --static --android-static --unit --desktop --stress --android-ink --android-overlay` and the two fixture scripts `tests/android-ink.cjs` and `tests/android-overlay.cjs`. Set CHROMIUM_PATH for the standalone browser fixtures. Use SHIELD_BENCH=1 with `tests/shield-e2e.cjs` for the desktop benchmark. The signed APK smoke script `tests/android-shield-smoke.ps1` requires the dedicated ShieldTest35 emulator on port 5584. The forced renderer checks were separate and are excluded from the normal smoke test.
