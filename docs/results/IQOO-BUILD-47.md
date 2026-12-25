# Manga Pro · build 47 review

Reviewed the 26-file video-ad commit 9848e87, the scroll implementation in the preceding APK work and the shared generated copies. Updated the existing I2217 installation with the project's signing identity and preserved the previous signed build. The extension packages were built locally. They have not been published.

## What changed

| Area | Existing implementation reviewed | Fix and verification |
| --- | --- | --- |
| Startup and pause | The new worker registered the player guard and bridge dynamically. The manifest also injected both when disabled. | Removed the duplicate static injection. Tests enforce the exact scripts, frame coverage, worlds and timing. A clean disabled navigation followed by live enable and disable passed. The worker checks session rules after a restart. |
| Player interaction | Transparent hit targets, form submission, script clicks, direct redirects and visible overlays were covered. Touch and mouse duplicates ran extra hit tests. | Kept pointer, click and auxiliary click handling. Removed redundant blocking touch listeners. Rechecked child and parent overlays, normal quality controls, popup traps and chapter navigation. |
| Inline ad playback | A site player class could mute the content permanently or seek to the end of the whole episode. | Restore the previous audio state on exit, source change or shutdown. Use explicit visible skip controls only. Test both previously muted and unmuted videos. Ads without a clear skip control may still play. |
| HLS | A date-range marker could discard unrelated content. A post-roll could take the ENDLIST marker with it. | Removed external interstitial metadata without cutting the segments that follow. Preserve terminal tags. Leave ambiguous, malformed, protected, initialization-map, byte-range and low-latency streams alone. This trades some ad coverage for playback integrity. |
| Ad responses | New local IMA substitute and custom XHR handling | Verified actual IMA script substitution and the asynchronous empty-ad callback in Pro and Fortress. Fixed stale completion after request reuse, abort behavior, synchronous delivery and typed responses. |
| Android iframe work | A four-handler limit did not bound the pending origin set. Unmatched origins and failed registrations accumulated. | Limit pending and retained origins together to eight per tab, with at most four installed handlers. Release failed work and reject completions for old views or policies. Honor page-level scriptlet and cosmetic choices. Late registration still cannot retroactively cover a frame that already loaded. |
| Browser gestures | The stage passed all touch events to WebView and also posted a fling. | Leave fling handling to WebView. Cancel chrome animation only when a vertical drag starts. Keep bars available on short pages. |
| Release verification | Earlier audit expected the pre-player registration counts and did not know about the IMA stub, requested tab access, split incognito, optional browsing-data permission or packaged browser and type assets. | Assert exact permissions, resources, font files and script sets. Both runtime packages rebuilt. Full archive and historical pin verification passed. |

## Verification

- Kotlin 17/17, Node 182/182, [full Shield suite](../../reports/review-checks/shield-master-report-latest.md) 46/46 including 29 security checks. Gradle release build, signing, packaged UI and [archive verification](../../reports/review-archive.txt) passed.
- 250-panel fixture, 25 rounds. Fortress P95 measured 8.6 ms on Chrome and 8.5 ms on Brave. Fixture heap growth was 72 KiB and 155 KiB respectively. These numbers concern the page fixture only.
- Public desktop smoke tests included Wikipedia, The Guardian, MANGA Plus, WEBTOON and YouTube home. The [MDN video example](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video) played, paused and sought in Chrome under both modes without extra tabs. The iQOO played and paused the flower clip. The tab count stayed at three, long-hold closed just that tab, and a counter swipe returned to Wikipedia.
- [Pro](../../reports/review-pro.txt) and [Fortress](../../reports/review-fortress.txt) controlled tests passed. The [Anikoto episode link](../../reports/review-site-fortress.txt) returned to the home page before the video frame appeared. The earlier disabled run also returned home. These tests do not demonstrate removal of ads on that player or universal protection on other video sites.
- Touch feedback Off, Subtle and Crisp were exercised on the earlier build 42 and Off was restored. Android logged completed vibration effects. No physical assessment of strength or subjective feel was possible. Build 47 did not change Haptics.kt.

## I2217 device comparison

Same short am start -W cold launch into Wikipedia, MANGA Plus chapter and four swipes. Frame data is cumulative through the last swipe. App PSS excludes separate renderer processes and is a snapshot. The initial build 45 attempt lost focus to the notification shade and was discarded. The final build was tested repeatedly. Site load, WebView cache, refresh rate and system work vary between runs.

| Build | Launch | Janky frames | Median frame | P95 | P99 | Post-scroll PSS |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [39](../../reports/iqoo39.txt) | 389 ms | 22 (4.48%) | 13ms | 23ms | 57ms | 278.9 MiB |
| [42](../../reports/iqoo42.txt) | 270 ms | 15 (3.11%) | 12ms | 17ms | 40ms | 242.1 MiB |
| [43](../../reports/iqoo43.txt) | 283 ms | 18 (3.70%) | 11ms | 18ms | 34ms | 231.9 MiB |
| [45](../../reports/iqoo45-device.txt) | 247 ms | 20 (3.93%) | 12ms | 18ms | 32ms | 269.3 MiB |
| [47](../../reports/iqoo47-device.txt) | 300 ms | 21 (4.53%) | 17ms | 24ms | 34ms | 260.2 MiB |
| [47](../../reports/iqoo47-repeat.txt) | 287 ms | 20 (3.96%) | 14ms | 25ms | 32ms | 261.2 MiB |
| [47](../../reports/iqoo47-isolated.txt) | 255 ms | 23 (4.71%) | 15ms | 24ms | 34ms | 269.4 MiB |

Build 47's three-run medians were 287 ms launch, 4.53% jank, 24 ms P95 and 261.2 MiB post-scroll PSS. The build 45 run recorded 247 ms, 3.93%, 18 ms and 269.3 MiB. The 47 range overlapped 45 for PSS. A consistent speedup or RAM saving has not been established. The final isolated 47 run showed 21 slow draw-command events, six slow UI-thread events and no slow bitmap uploads. Those counters can overlap and do not pinpoint a specific code path. No targeted WebView lifecycle, back, provider or crash lines were detected during the three release runs. A matched trace on a fixed local workload would help attribute the slower frames before changing rendering or disabling features.
