# Shield 3.1 audit and verification · 18.2.6

[User guide](../guides/SHIELD31.md) · [Automated matrix](../../reports/shield-31-audit/shield-master-report-latest.md) · [Desktop preview](../../reports/shield-31-audit/center-1440.png) · [Compact preview](../../reports/shield-31-audit/center-393.png)

Review baseline is the multi-tab revision 8a37e8f. The review focused on live source, generators, runtime inputs, integration boundaries, release parity and tests. Historical copies and third-party binaries were not audited line by line. No MANA or ARC engine source was changed. These results describe specific builds and fixtures. They do not certify that all third-party sites work or that untrusted page JavaScript cannot interfere.

The final run passed 179 Node tests, 9 JVM tests and all 36 checks in the master suite, including 19 security checks. Release signing, Android source asset parity, and desktop package verification passed.

## Findings and disposition

✅ indicates implemented and exercised within the stated scope. ⚠️ marks a partial implementation, platform restriction or missing test. A dash is inapplicable.

| Area | Desktop before → after | APK before → after | Finding and change |
|---|---|---|---|
| Memory | ⚠️ → ✅ | ⚠️ → ✅ | Storage isolation prevented page profile reads. The isolated script now asks the worker for a narrow policy and disconnects when hidden. Profile-based motion, preloading, reader idle release and pressure-based worker throttling are wired. Android drops far-offscreen bubble elements and recreates them from text and coordinates. |
| WebView lifecycle | — | ⚠️ → ✅ | The multi-tab baseline already had pause/resume and snapshots. Direct shared links now defer Ink. A hidden reader on cold launch was caught and fixed. Hibernation avoids querying a dead renderer. Snapshot history is size-limited, callbacks reject stale views, and recovery carries scroll state. |
| Indexed filtering | ✅ → ✅ | ✅ → ✅ | Verified 64 cosmetic shards, LRU bounds and parity with compiled data. Android uses sorted byte-offset indexes. Scriptlet lookup still loads a bundled code and data file on matching sites. |
| Rust | ✅ → ✅ | ⚠️ → ⚠️ | Native self-test alone gave no performance evidence. Added an on-device comparison with automatic fallback. Rust covers flat host suffix lookup. Kotlin retains scoped request, user, pack, path, exception and cache logic. Chromium DNR handles desktop requests. |
| Fortress | ⚠️ → ✅ | ⚠️ → ✅ | Added temporary guard permits, deduplication, delayed destination validation for eligible blank-window flows, and opener tracking even with popup filtering off. Android no longer treats genuine external taps as automatic post-popup redirects. |
| Site controls | ⚠️ → ✅ | ✅ → ✅ | All six exclusions propagate. Generic cosmetic filtering now honors the desktop switch. The existing Android parent-host checks were retained. Inherited controls are indicated and cannot silently change the parent. |
| Updates | ⚠️ → ✅ | ⚠️ → ✅ | Configure a pinned HTTPS source. Failed verification preserves the installed pack and no longer records a successful check. Regional host sets expanded. Tests used local signed data, without a live publishing service. |
| Endurance | ⚠️ → ⚠️ | ⚠️ → ⚠️ | Accelerated churn, 100 local tabs, tests on a disposable API 35 emulator and public sites. No physical handset, multi-hour foreground soak or full WebView ad-network matrix. |
| Dashboard | ⚠️ → ✅ | ⚠️ → ✅ | Added the Ad blocker tab directly above Experimentation. A URL suffix initially caused a key-management error. Exact options URLs now use a short-lived tab handoff. Added rule categories, site explanations, profile-aware controls and themed dialogs. |

### Additional audit notes

- The desktop source and generated Ink UI now match. The package verifier includes the dashboard stylesheet. Generated Fortress syntax was checked after correcting newline escaping. A transient APK/source parity failure during rebuilding cleared after signing the current assets.
- Android previously risked reviving a hibernated page before a new URL and leaving another group without its new tab at the tab cap. Stale page/title events, inactive popup prompts and missing release timers on tab selection were addressed. Closing all groups prompts when multiple tabs are open. Live WebViews are capped separately from tab metadata. The existing oldest-inactive-tab eviction policy still applies at the maximum tab count.
- An Android shared renderer restart retained the application PID. The test reopened Wikipedia. The captured app PID was 6354 and the renderer changed from 6377 to 6505. The app cannot restore unsaved website state after a crash. Hibernation scroll restoration can vary on late-loading or rebuilt pages.
- Android first-party paths, bait substitutions, EasyPrivacy host matches and current-site blocks now have independent explanations. The recent-site map is bounded to 64 entries. Ads and trackers are rule-based classifications, not verified ad impressions. Desktop DNR feedback is permission-dependent and remains unavailable in some contexts. Disabled or absent counters must not be read as zero.
- Desktop site exceptions preserve ordinary navigation correlation when popup interception is disabled. The blank-window proxy checks one deferred URL for a recent eligible user action. It cannot reproduce every window API, or guarantee a popup after browser user activation expires. Scriptlets that already ran may require reloading the page. Temporary permits do not change another blocker, default browser popup policy or the Android native confirmation dialog.
- Android WebView has incomplete request metadata. The bundled Android compiler excludes shared domains and unsafe promotions to unconditional blocks. It produced 51,590 standard hosts, 100,422 Pro hosts and 12,040 scoped entries. Desktop lists contain 51,667 Standard domains, 129,820 Pro rules, 16,890 Brave hosts, 31,254 cosmetic domains and 1,207 procedures. The scriptlet metadata counts 13,589 keys, of which the host index admits 13,585. Three malformed keys ending in >> and a dotless name are excluded. Guessing a domain for an invalid key could run scriptlets on the wrong site.
- The three optional regional subsets now contain 1,641 .jp, 189 .kr and 172 .cn hostnames, up from 37 combined. Counts include overlap with existing filters. Updates use data-only host lists. No remote code or real Gemini credentials were used.
- Desktop interaction tests covered subdomain/canonical links, CTA and fake login redirects, reverse popunders, delayed popups, blank iframe windows, public teardown probes, synthetic clicks, prototype interference, allow/resume, pause, full disable, 3.0 fallback, and a separate blocker. Fixtures also exercised ads, bait redirects, overlays, anti-adblock walls, support widgets, procedural rules and scriptlets. This does not demonstrate universal ad removal, especially for in-stream video, first-party content, nested cross-origin frames or unusual SPA navigation.
- The trusted Android Ink and overlay harness covered CSP, message origin, spoof resistance, fallback, simulated 429s, proportional long images, chapter stitching and scrolling. A new test moves an image out of the viewport and back and verifies its dialogue returns. Browser scroll anchoring initially kept the image onscreen, so the test now explicitly scrolls away. The 22-section sweep finished at the original 540 px offset with zero duplicates. The full malicious-page matrix ran in desktop browsers. APK testing included JVM logic, packaged scripts and an emulator.

## Measurements

### Desktop

The 250-panel values below come from the browser CDP matrix. Heap is page JavaScript after GC. It excludes the extension process, decoded image surfaces and total browser memory.

| Browser and mode | Frame median / p95, ms | Heap KiB |
|---|---|---:|
| Chrome off | 8.3 / 8.5 | 1,406 |
| Chrome Standard | 8.1 / 9.2 | 1,502 |
| Chrome Pro | 8.2 / 8.8 | 1,522 |
| Chrome Fortress | 8.3 / 8.7 | 1,671 |
| Brave off | 8.3 / 8.7 | 1,445 |
| Brave Standard | 8.3 / 8.6 | 1,495 |
| Brave Pro | 8.3 / 8.6 | 1,577 |
| Brave Fortress | 8.3 / 8.5 | 1,726 |

Repeated runs vary with CPU load. One 1,000-panel Chrome Fortress run during a build reached 14.3 ms p95. A separate run measured 8.9 ms. Both had 8.3 ms medians. Brave Fortress with 1,000 panels measured 8.3 / 8.9 ms and 1,704 KiB. The accelerated Brave run made 8,200 replacements followed by 8,200 cycles of 100 cards each, with the usual 220 ms pause disabled. Post-GC heap went from 2,095 to 2,271 KiB. This is a churn test, not evidence of long-term leak freedom. A separate Chrome run opened 100 local reader tabs, waited for completion and switched protection modes twice. The Rust WASM test visited 1,000 distinct hosts and verified eviction and reset.

The embedded panel was exercised at 320×640, 393×852, 768×900, 844×390 and 1440×900. No horizontal overflow was measured. The tab rail scrolls horizontally on small widths.

### Public websites

Tests used temporary profiles and Fortress. Each desktop navigation returned HTTP 200. Numbers are observed filtered requests, not a percentage of ads blocked. No anti-adblock wall was identified by the check. Both chapter pages reported six panel images in each browser.

| Public page | Chrome DOM ms / filtered | Brave DOM ms / filtered |
|---|---|---|
| Wikipedia | 731 / 0 | 1,070 / 0 |
| MANGA Plus · One Piece #001 | 1,347 / 0 | 1,719 / 0 |
| WEBTOON · Tower of God S1 Ep. 0 | 2,571 / 9 | 2,775 / 10 |
| The Guardian International | 1,269 / 12 | 1,144 / 12 |
| YouTube home | 1,020 / 5 | 1,015 / 5 |

### Android API 35 emulator

The signed APK installed over the prior test build. Cold shared launch, opening two sites, hibernating, restoring, switching, closing, and returning to Ink were exercised. Public pages were verified by title. PSS below combines the app and WebView renderer reported by dumpsys, rounded to MiB. It excludes unrelated processes.

| Stage | Before scroll | After six swipes |
|---|---:|---:|
| Ink home | 142 | — |
| Wikipedia | 187 | 182 |
| MANGA Plus | 282 | 276 |
| WEBTOON | 338 | 336 |
| Back to Ink after closing | 330 | — |

This earlier build retained the renderer's working set after close. See [Android reader measurements](ANDROID-READER.md) for the updated APK and a repeat of the close test. The decoded bitmap budget covers only one part of browser memory. These measurements do not support a 5–50 MiB total memory target. The iQOO Neo 7 Pro and physical ARM64 performance remain unverified.

### Rust vs Kotlin

Each process first tests the native library, then compares 256 sampled Standard hosts, 256 prefixed subdomains and 256 negative samples. The benchmark warms both paths and interleaves seven passes, including JNI input encoding. A mismatch or slower native median retains Kotlin. Median times vary across restarts.

| Emulator run | Domain decisions matched | Rust ns/lookup | Kotlin ns/lookup | Selected |
|---|---:|---:|---:|---|
| Multi-tab run | 768/768 | 2,436 | 1,547 | Kotlin |
| Renderer recovery | 768/768 | 1,553 | 1,782 | Rust |
| Site smoke | 768/768 | 1,481 | 1,684 | Rust |
| Multi-tab repeat | 768/768 | 2,893 | 1,589 | Kotlin |

The measurement excludes network, DOM, image decode and translation latency. The result applies to a flat domain microbenchmark. It does not establish that native code always wins or that the whole filtering stack runs in Rust.

## Reproduction

Run from the repository root with the configured local browser paths, dependencies, emulator and signing setup. Rebuild the APK before running parity checks. Use disposable browser profiles and ShieldTest35 on port 5584 for Android tests.

```powershell
node --test tests/*.test.cjs
node tests/shield-master-suite.cjs --static --unit --android-static --desktop --stress --android-ink --android-overlay --out-dir reports/shield-31-audit
$env:SHIELD_BENCH='1'
$env:SHIELD_PANELS='1000'
$env:SHIELD_CHURN='8200'
$env:SHIELD_STRESS_ROUNDS='8200'
$env:SHIELD_FAST_CHURN='1'
node tests/shield-e2e.cjs
$env:SHIELD_STRESS_ROUNDS='5'
$env:SHIELD_TABS='100'
$env:SHIELD_LAYOUT='1'
node tests/shield-e2e.cjs
./tests/android-shield-smoke.ps1
./tests/android-shield-tabs.ps1
python scripts/verify18.py
```
