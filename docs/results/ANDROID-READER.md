# Android reader · Shield 3.1

[Signed APK](../../release/android/Manga-Pro-Shield-3.1.apk) · [Checksum](../../release/android/Manga-Pro-Shield-3.1.apk.sha256) · [Memory log](../../reports/shield-reader/android-pss.txt) · [Integration report](../../reports/shield-reader/shield-master-report-latest.md)

## Closing the last tab

The earlier [330 MiB result](SHIELD31.md) included a WebView renderer that stayed alive for Ink after the website closed. In a repeat on the earlier build, the app accounted for 105 MiB and the renderer for 238 MiB just after closing. Clearing the in-memory WebView cache alone still left about 346 MiB in a separate trial.

The updated reader drops spare capture bitmaps, per-page filter data and cached request decisions while retaining core network indexes. It can retire the renderer when the last tab closes and Ink is idle. The app checks both native and Ink state before releasing a loaded home. It skips retirement if the provider lacks support, if Shield 3.0 is selected, if another app activity or popup may share the renderer, or if the idle check fails or times out. Android documents how [multiple WebViews can share one renderer](https://developer.android.com/reference/android/webkit/WebViewRenderProcess#terminate()).

Going home with an open tab keeps the browser session. Even hibernated tabs prevent the final reset. Opening Studio or editing Shield settings conservatively keeps the current Ink session in memory. A plain address draft can be restored on the new home. The app leaves cookies and disk caches alone. Rebuilding an idle home can add a short delay after closing the last tab. Reopening a site may also require loading secondary filters again.

## Measurement method

On a dedicated API 35 x86-64 emulator with Fortress active, the script checked page titles on Wikipedia, MANGA Plus (One Piece #001) and WEBTOON (Tower of God season 1 episode 0). It scrolled six times per site, inspected the translation actions, closed the final tab and verified that Ink reopened. Readings sum the app and the single WebView renderer's TOTAL PSS from dumpsys meminfo, divided by 1,024. Timing includes accessibility inspection and command overhead. No Gemini requests or translation workloads were included.

| Stage | Earlier APK repeat (MiB) | Updated APK (MiB) |
|---|---:|---:|
| Ink startup | 145.1 | 140.4 |
| WEBTOON after scrolling | 350.0 | 268.7 |
| First check after close (5 s plus UI check) | 343.1 | 174.0 |
| About 15 s | 333.5 | 150.8 |
| About 30 s | 311.7 | 149.2 |
| About 60 s | 250.6 | 147.3 |

On the updated APK, the renderer changed from PID 2845 to 3534. At one minute the app plus renderer used 6.9 MiB above their startup footprint. The earlier build retained 105.5 MiB above startup at one minute. Each column is a single run. Public pages varied in memory use even before close, so a fixed percentage improvement would be misleading. A physical iQOO Neo 7 Pro, repeated heavy chapter translations and long sessions with multiple tabs still need separate measurements.

## Reproduction

Use a disposable ShieldTest35 AVD on port 5584 with Android SDK platform tools and ANDROID_HOME configured. The smoke test reinstalls the signed APK, starts the app and changes Shield mode. Run the UI test after the smoke test on the same emulator with automatic rotation enabled. Both scripts assume an English UI.

```powershell
./tests/android-shield-smoke.ps1
./tests/android-reader-ui.ps1
```

## Reader checks

The [UI test](../../reports/shield-reader/android-ui.txt) opened two shared links, hibernated the background tab, restored it, switched back, and closed one tab independently. It checked the rendered native toolbar colors, verified that the landscape menu could scroll and confirmed that an unsent Ink address survived closing the last tab with the same app process ID. The theme covers reader controls. The website retains its own colors.

[Light reader](../../reports/shield-reader/reader-light.png) · [Reader menu](../../reports/shield-reader/reader-menu.png) · [Dark reader](../../reports/shield-reader/reader-dark.png) · [Translation actions](../../reports/shield-reader/reader-translate.png) · [Landscape](../../reports/shield-reader/reader-landscape.png)
