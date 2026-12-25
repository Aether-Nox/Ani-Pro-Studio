# Android rendering follow-up · build 49

Signed release installed over the existing app on the iQOO I2217. The APK reports versionCode 49, minSdk 26 and targetSdk 35. SHA-256 `ECE9C29EF41FEBEE2950CEB03B3BD4D2626176F8BFC7F0FB0513792DF1F8581A`.

## Same workload as build 42

[Phone test](../../tests/iqoo-session.ps1) starts the app cold with Wikipedia, opens One Piece chapter 1 on MANGA Plus in a second tab, then performs four 450 ms swipes. All five complete build 49 runs are included, starting immediately after installation. The historical comparison uses [one build 42 run](../../reports/iqoo42.txt) and the [three published build 47 runs](IQOO-BUILD-47.md). One additional [build 47 reproduction](../../reports/render47.txt) recorded 4.31% jank and 304.1 MiB. It is separate from the published medians.

| Build or run | Launch ms | Janky / total frames | Jank | P50 / P95 / P99 ms | Graphics MiB | App PSS MiB |
|---|---:|---:|---:|---:|---:|---:|
| 42 reference | 270 | 15 / 483 | 3.11% | 12 / 17 / 40 | 146.42 | 242.13 |
| 47 median | 287 | 21 / 488 | 4.53% | 15 / 24 / 34 | 165.72 | 261.20 |
| [49 A](../../reports/render49a.txt) | 240 | 16 / 477 | 3.35% | 12 / 23 / 38 | 124.75 | 225.22 |
| [49 B](../../reports/render49b.txt) | 234 | 12 / 462 | 2.60% | 11 / 21 / 27 | 124.57 | 225.78 |
| [49 C](../../reports/render49c.txt) | 229 | 10 / 471 | 2.12% | 10 / 15 / 26 | 124.25 | 224.78 |
| [49 D](../../reports/render49d.txt) | 251 | 9 / 466 | 1.93% | 10 / 14 / 26 | 125.27 | 225.66 |
| [49 E](../../reports/render49e.txt) | 240 | 12 / 462 | 2.60% | 11 / 15 / 26 | 126.07 | 226.80 |
| **49 median** | **240** | **12 / 466** | **2.60%** | **11 / 15 / 26** | **124.75** | **225.66** |

Medians are independent per column. Jank is cumulative from cold launch through the final swipe. Android app PSS is a snapshot after scrolling, including graphics and excluding separate Chromium renderer processes. Android launch time is the activity launch metric, independent of page readiness. Cold launch does not clear browser caches. Network, thermal load and page content can vary.

- Build 49 reduced median cumulative jank by 0.51 percentage points and post-scroll app PSS by 16.47 MiB relative to 42. Against the published build 47 medians the reductions were 1.93 points and 35.54 MiB. All five runs used less post-scroll PSS than 42. Four beat 42 on jank.
- Stage detail matters. Wikipedia alone used a median 172.6 MiB versus 162.0 MiB on 42. The pre-scroll two-tab snapshot was 205.9 MiB versus 218.7 MiB. The four-swipe interval added 5, 4, 4, 2 and 4 janky frames respectively, versus 3 in the single 42 trace. Most of the cumulative jank improvement came from startup. The trials do not establish a consistent improvement for isolated gestures or every website.
- Build 48 was an intermediate candidate. The two trials recorded 3.33% and 3.17% jank, with 225.05 and 228.48 MiB app PSS. It was superseded by build 49.

## Changes and checks

- Detach inactive browser views from the reader while keeping the same live WebView instances and the existing memory policy. Reattach on return. Stop stale transitions and avoid a full-page opacity layer during tab changes.
- Use a clipped PixelCopy request for tab previews and compress on a background dispatcher. Only copy committed, visible regular pages. Keep private mode, Eco and memory-pressure exclusions. Discard stale copies and retain at most ten previews. An unavailable surface can leave the default icon until another capture. Translation capture still uses its own path.
- Start the WebView provider alongside Shield preparation for external links. Keep the native library lazy. Measure the reader early, avoid redundant tab selection, coalesce strip renders, reuse scaled favicons, and avoid unnecessary address updates and touch focus changes. The browser waits for filter loading before navigating.
- Physical checks covered toolbar hide/reveal, two live tabs, switching to Wikipedia and back, the web search field, overview and dismissal, and long-hold close. All 4,056 sampled chapter pixels matched across the round trip. Closing one test tab left Wikipedia and one WebView. No targeted crash, ANR or lifecycle messages appeared during the five benchmark runs.
- Release build, signing verification, 17 Kotlin tests and 182 Node tests passed. The preview test covers the new guards and cache limit by inspecting source. No translation engines, Shield rules, refresh settings or live-tab limits were changed for this fix. Live API translation, every video provider, external keyboards and every Android version were outside the device run.

## Repeat the comparison

With the local reports available, run this from the repository root. The [comparison script](../../tests/iqoo-compare.cjs) rejects incomplete runs, detected log issues, mixed candidate versions and duplicate paths. It exits unsuccessfully if either median misses the baseline.

```powershell
node tests/iqoo-compare.cjs reports/iqoo42.txt reports/render49a.txt reports/render49b.txt reports/render49c.txt reports/render49d.txt reports/render49e.txt
```

The raw reports and APK are local build artifacts excluded by Git. The table preserves the measured results independently of those files.
