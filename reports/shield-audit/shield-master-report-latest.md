# Manga Pro Shield 3.0 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-23T10:13:23.974Z
- **Suite Version:** 3.0.1-master-qa
- **Duration:** 284.70 s
- **Repository Commit:** `7046405` (uncommitted changes present)
- **Extension Version:** `18.2.4`
- **Host Platform:** win32 10.0.26300 (x64) · Node v26.2.0
- **Browsers Detected:** Chrome=yes · Brave=yes
- **Android APK:** 4.72 MiB · SHA-256 `676a783967311a65...`

---

## 1. Executive Scorecard

| Metric | Value |
| :--- | :--- |
| **Overall Verdict** | **PASS WITH WARNINGS** |
| **Total Checks** | 54 (54 executed, 0 skipped) |
| **Passed / Failed / Warned** | 52 PASS / 0 FAIL / 2 WARN |
| **Pass Rate (Executed)** | 96.3% |
| **Security & Isolation Score** | 96.7% (29/30 security checks passed) |
| **Failed by Severity** | CRITICAL: 0 · HIGH: 0 · MEDIUM: 0 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desktop-Static | 5 | 0 | 1 | 0 | 6 |
| Android-Static | 3 | 0 | 1 | 0 | 4 |
| Unit-VM | 6 | 0 | 0 | 0 | 6 |
| Desktop-Chrome | 8 | 0 | 0 | 0 | 8 |
| Public-Chrome | 5 | 0 | 0 | 0 | 5 |
| Desktop-Brave | 8 | 0 | 0 | 0 | 8 |
| Public-Brave | 5 | 0 | 0 | 0 | 5 |
| Android-Ink | 2 | 0 | 0 | 0 | 2 |
| Android-WebView-JS | 2 | 0 | 0 | 0 | 2 |
| Android-JUnit | 1 | 0 | 0 | 0 | 1 |
| Android-Emulator | 7 | 0 | 0 | 0 | 7 |

## 2. Filter & Artifact Fingerprints

- **Pro Static Rulesets (2026-12-22):** 1,29,820 DNR rules (0 regex, 550 redirects, 4236 allow rules)
- **Pro Cosmetics & Scriptlets:** 31,254 cosmetic domains · 1,207 procedural rules (926 domains) · 13,589 scriptlet domains · 43 surrogates
- **Standard List:** 51,667 EasyList domains
- **Brave Supplemental Index:** 16,898 hosts (34 dynamic DNR chunks) · pinned SHA `2089b8aaa649` · cross-list exception overlap: 8
- **Android Shield Assets:** 9.55 MiB total · pro=1,00,422, std=51,590, brave=16,898

## 3. Ad-Blocking Effectiveness Matrix (By Mode)

| Browser | Mode | Ad Scripts Hit | 1P Ad Paths Hit | Trackers Hit | Bait Network Hit | Brave Host Hit | Banners Hidden | Overlays Cleared | Wall Cleared | Pro Cosmetics | Protected UI Intact |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :---: | :---: | :---: | :---: | :---: |
| Chrome | Off | 2 | 2 | 1 | 4 | 1 | NO | NO | NO | NO | YES |
| Chrome | Standard | 0 | 0 | 1 | 0 | 1 | YES | YES | YES | NO | YES |
| Chrome | Pro | 0 | 0 | 0 | 0 | 1 | YES | YES | YES | YES | YES |
| Chrome | Fortress | 0 | 0 | 0 | 0 | 0 | YES | YES | YES | YES | YES |
| Chrome | Paused | 2 | 2 | 1 | 4 | 1 | NO | NO | NO | NO | YES |
| Brave | Off | 2 | 2 | 1 | 4 | 1 | NO | NO | NO | NO | YES |
| Brave | Standard | 0 | 0 | 1 | 0 | 1 | YES | YES | YES | NO | YES |
| Brave | Pro | 0 | 0 | 0 | 0 | 1 | YES | YES | YES | YES | YES |
| Brave | Fortress | 0 | 0 | 0 | 0 | 0 | YES | YES | YES | YES | YES |
| Brave | Paused | 2 | 2 | 1 | 4 | 1 | NO | NO | NO | NO | YES |

## 4. Security, Script-Injection & Bypass Resilience Matrix

| Platform | Test Vector | Expected Behavior | Result | Evidence |
| :--- | :--- | :--- | :---: | :--- |
| Desktop-Chrome | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:64693/next-chapter, popups=0` |
| Desktop-Chrome | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:64693/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:64693/matrix/fortress-nav` |
| Desktop-Chrome | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:64693/matrix/fortress-nav` |
| Desktop-Chrome | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:64693/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:64693/next-chapter` |
| Desktop-Chrome | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Chrome | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Chrome | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Chrome | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Desktop-Brave | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:64845/next-chapter, popups=0` |
| Desktop-Brave | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:64845/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:64845/matrix/fortress-nav` |
| Desktop-Brave | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:64845/matrix/fortress-nav` |
| Desktop-Brave | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:64845/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:64845/next-chapter` |
| Desktop-Brave | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Brave | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Brave | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Brave | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Android-APK | Intent URI injection: javascript URI | Rejected before browsing WebView.loadUrl() | **BLOCKED/PASS** | `javascript:void(0)` |
| Android-APK | Intent URI injection: file URI | Rejected before browsing WebView.loadUrl() | **BLOCKED/PASS** | `file:///etc/hosts` |
| Android-APK | Intent URI injection: cleartext HTTP | Rejected before browsing WebView.loadUrl() | **BLOCKED/PASS** | `http://insecure.example/test` |
| Android-APK | Intent URI injection: synthetic InkEngine host | Rejected before browsing WebView.loadUrl() | **BLOCKED/PASS** | `https://ink.mangapro.invalid/index.html` |
| Android-APK | Intent URI injection: userinfo HTTPS URI | Rejected before browsing WebView.loadUrl() | **BLOCKED/PASS** | `https://user:pass@example.com/` |

## 5. Performance & RAM Telemetry

### Desktop 250-Panel DOM Churn Benchmark

| Browser | Mode | Frame P50 (ms) | Frame P95 (ms) | Post-GC Heap (KiB) | Heap Delta (KiB) | Script Time (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| Chrome | off | 8.2 | 8.7 | 1403 | 177 | 2 |
| Chrome | standard | 8 | 9.4 | 1500 | 105 | 6 |
| Chrome | pro | 8.3 | 9 | 1516 | 107 | 9 |
| Chrome | fortress | 8.3 | 8.5 | 1523 | 108 | 7 |
| Brave | off | 8 | 9.5 | 1397 | 76 | 2 |
| Brave | standard | 8.4 | 8.6 | 1559 | 146 | 3 |
| Brave | pro | 8.3 | 8.7 | 1504 | 85 | 3 |
| Brave | fortress | 8.3 | 8.5 | 1576 | 165 | 4 |

### Android Emulator PSS Memory Profile

| Screen | Phase | App PSS (MiB) | WebView Renderer PSS (MiB) | Combined Total PSS (MiB) |
| :--- | :--- | ---: | ---: | ---: |
| Ink Home | Initial | 72.9 | 70.8 | **143.6** |
| Wikipedia | Initial | 91.2 | 111.8 | **203** |
| Wikipedia | After 6 swipes | 84.9 | 96.2 | **181.1** |
| One Piece | Initial | 88.7 | 190.6 | **279.2** |
| One Piece | After 6 swipes | 86.4 | 190 | **276.4** |
| Tower of God | Initial | 110.3 | 209.4 | **319.7** |
| Tower of God | After 6 swipes | 98.2 | 207.5 | **305.7** |

## 6. Live Public Website Smoke Checks (Fortress Mode)

| Browser | Site | HTTP | DOM Load (ms) | Blocked Reqs | Popups | Heap (MiB) | Images | Anti-AB Wall |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Chrome | Wikipedia | 200 | 620 | 0 | 0 | 1.6 | 1 | NO |
| Chrome | The Guardian | 200 | 1140 | 12 | 0 | 11.1 | 26 | NO |
| Chrome | MANGA Plus (One Piece #001) | 200 | 1498 | 0 | 0 | 6.6 | 10 | NO |
| Chrome | WEBTOON (Tower of God Ep 0) | 200 | 2597 | 8 | 0 | 15.3 | 35 | NO |
| Chrome | YouTube Home | 200 | 856 | 5 | 0 | 30.3 | 0 | NO |
| Brave | Wikipedia | 200 | 690 | 0 | 0 | 1.6 | 1 | NO |
| Brave | The Guardian | 200 | 648 | 12 | 0 | 11.6 | 26 | NO |
| Brave | MANGA Plus (One Piece #001) | 200 | 1607 | 0 | 0 | 6.7 | 10 | NO |
| Brave | WEBTOON (Tower of God Ep 0) | 200 | 2268 | 8 | 0 | 15.5 | 35 | NO |
| Brave | YouTube Home | 200 | 997 | 4 | 0 | 29.3 | 0 | NO |

## 7. Failures, Warnings & Remediations

### Warnings

- **[Brave Integration]** 8 host(s) in shield/brave.json also appear in Pro static allow rules (sample: ads-api.twitter.com, click.redditmail.com, cmp.huffingtonpost.fr, cmp.lemonde.fr, cmp.telerama.fr).
  - Suggested fix: Consider filtering cross-list @@|| exceptions in scripts/compile-brave.mjs or scripts/build-android-kotlin.mjs.
- **[Android-Kotlin]** InkEngine.kt does not override onRenderProcessGone

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **PASS** | CRITICAL | Desktop-Static | Permissions & Manifest | manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets | 1 ms | v18.2.4 · 6 permissions · 4 disabled-by-default rulesets · strict CSP |
| T002 | **PASS** | CRITICAL | Desktop-Static | Security & Zero-Malware | Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches | 4 ms | 7 scripts (1414 LOC) syntax-verified · zero eval/credentials/public kill switches · handshake consistent |
| T003 | **PASS** | HIGH | Desktop-Static | Filter Integrity | Pro DNR rulesets, redirect surrogates, procedural AST & scriptlets meet Chrome MV3 caps | 213 ms | 1,29,820 DNR rules (0 regex, 550 redirects) · 1207 procedural rules · 43 surrogates |
| T004 | **WARN** | HIGH | Desktop-Static | Brave Integration | shield/brave.json domain hygiene, license notice, dynamic DNR headroom & shared-CDN safety check | 99 ms | 16,898 hosts (34 DNR chunks) · 0 CDN collisions · 8 overlap with Pro allowlist exceptions |
| T005 | **PASS** | MEDIUM | Desktop-Static | Security & Zero-Malware | Desktop release scripts & mobile packaging enforce strict allowlists with no local key/env leakage | 9 ms | Standard list 51,667 domains · strict allowlist verified |
| T006 | **PASS** | MEDIUM | Desktop-Static | Mobile Archive Integrity | Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.0 | 29 ms | Mobile ZIP 6.37 MiB · 0 AI models · CRX3 verified |
| T007 | **PASS** | CRITICAL | Android-Static | Permissions & Manifest | AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled | 0 ms | INTERNET-only · allowBackup=false · usesCleartextTraffic=false · 0 background components |
| T008 | **WARN** | CRITICAL | Android-Static | Security & Zero-Malware | Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks | 2 ms | 8 Kotlin files clean (zero malware/bridges) · 1 hardening warning(s): InkEngine.kt does not override onRenderProcessGone |
| T009 | **PASS** | HIGH | Android-Static | Filter Integrity | Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked | 34 ms | 16 shield assets (9.55 MiB) · pro=100422, std=51590, brave=16898 · synced with desktop |
| T010 | **PASS** | CRITICAL | Android-Static | Signed APK Integrity | Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest | 469 ms | 4.72 MiB · SHA-256 676a78396731 · 100% asset parity · apksigner OK (CN=Manga Pro Mobile) · apkanalyzer not found |
| T011 | **PASS** | CRITICAL | Unit-VM | Security Boundaries | Worker rejects cross-extension, webpage, and iframe spoofed control messages | 3 ms | Rejected 16 unauthorized control attempts across 4 spoofed origins |
| T012 | **PASS** | HIGH | Unit-VM | Mode Lifecycle | Full Off -> Standard -> Pro -> Fortress -> Compatibility -> Pause -> Off transitions & DNR budgets | 62 ms | All 6 state transitions verified · Fortress dynamic chunks=clean · 0 leaked rules on Off |
| T013 | **PASS** | HIGH | Unit-VM | Resilience & Rollback | Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation | 119 ms | Quota degradation, partial list health, transactional rollback & permission revocation all passed |
| T014 | **PASS** | HIGH | Unit-VM | Fortress Correlation | Fortress worker detects opener-child tab swaps and 3-hop noopener chains, then restores tab | 43 ms | Opener/child swap recovery + 3-hop noopener chain detection + goBack restore passed |
| T015 | **PASS** | HIGH | Unit-VM | Tamper Resistance | defuse.js + noop.js protect window.open descriptor, spoof adblock bait & reject non-trusted popups | 4 ms | Non-writable window.open, untrusted event rejection, private stop key & clean restore verified |
| T016 | **PASS** | MEDIUM | Unit-VM | Startup Reconciliation | reconcile() restores missing Fortress dynamic Brave rules and missing content scripts on browser startup/update | 227 ms | Startup & update reconciliation verified for Fortress dynamic rules and 5 content scripts |
| T017 | **PASS** | MEDIUM | Desktop-Chrome | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1310 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T018 | **PASS** | HIGH | Desktop-Chrome | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1891 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T019 | **PASS** | HIGH | Desktop-Chrome | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 2849 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T020 | **PASS** | HIGH | Desktop-Chrome | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 2518 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T021 | **PASS** | CRITICAL | Desktop-Chrome | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 3794 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=8, redirects=4 |
| T022 | **PASS** | CRITICAL | Desktop-Chrome | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 118 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T023 | **PASS** | HIGH | Desktop-Chrome | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 6213 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T024 | **PASS** | MEDIUM | Desktop-Chrome | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 7222 ms | off: p50=8.2ms p95=8.7ms heap=1403KiB (d=177KiB) \| standard: p50=8ms p95=9.4ms heap=1500KiB (d=105KiB) \| pro: p50=8.3ms p95=9ms heap=1516KiB (d=107KiB) \| fortress: p50=8.3ms p95=8.5ms heap=1523KiB (d=108KiB) |
| T025 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4641 ms | HTTP 200 · 620ms · blocked=0 · heap=1.6MiB · images=1 · wall=false |
| T026 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5330 ms | HTTP 200 · 1140ms · blocked=12 · heap=11.1MiB · images=26 · wall=false |
| T027 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5589 ms | HTTP 200 · 1498ms · blocked=0 · heap=6.6MiB · images=10 · wall=false |
| T028 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6796 ms | HTTP 200 · 2597ms · blocked=8 · heap=15.3MiB · images=35 · wall=false |
| T029 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5072 ms | HTTP 200 · 856ms · blocked=5 · heap=30.3MiB · images=0 · wall=false |
| T030 | **PASS** | MEDIUM | Desktop-Brave | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1442 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T031 | **PASS** | HIGH | Desktop-Brave | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 2065 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T032 | **PASS** | HIGH | Desktop-Brave | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 2330 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T033 | **PASS** | HIGH | Desktop-Brave | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 1829 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T034 | **PASS** | CRITICAL | Desktop-Brave | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 3658 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=8, redirects=4 |
| T035 | **PASS** | CRITICAL | Desktop-Brave | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 46 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T036 | **PASS** | HIGH | Desktop-Brave | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 4737 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T037 | **PASS** | MEDIUM | Desktop-Brave | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 5518 ms | off: p50=8ms p95=9.5ms heap=1397KiB (d=76KiB) \| standard: p50=8.4ms p95=8.6ms heap=1559KiB (d=146KiB) \| pro: p50=8.3ms p95=8.7ms heap=1504KiB (d=85KiB) \| fortress: p50=8.3ms p95=8.5ms heap=1576KiB (d=165KiB) |
| T038 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4661 ms | HTTP 200 · 690ms · blocked=0 · heap=1.6MiB · images=1 · wall=false |
| T039 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4789 ms | HTTP 200 · 648ms · blocked=12 · heap=11.6MiB · images=26 · wall=false |
| T040 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5664 ms | HTTP 200 · 1607ms · blocked=0 · heap=6.7MiB · images=10 · wall=false |
| T041 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6517 ms | HTTP 200 · 2268ms · blocked=8 · heap=15.5MiB · images=35 · wall=false |
| T042 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5254 ms | HTTP 200 · 997ms · blocked=4 · heap=29.3MiB · images=0 · wall=false |
| T043 | **PASS** | CRITICAL | Android-Ink | CSP & Isolation | InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind | 631 ms | v18 WASM worker booted · 0 key leaks · rogue port rejected · inline/eval/exfil blocked (4 CSP events) |
| T044 | **PASS** | LOW | Android-Ink | Mobile Layout & Stability | Ink home has zero horizontal overflow across 320px/393px/740px viewports and zero page errors | 22 ms | Responsive at 320/393/740px · 0 page errors |
| T045 | **PASS** | HIGH | Android-WebView-JS | Packaged Shield (document_start) | Android packaged page.js + defuse.js + fortress.js block overlays, walls, iframe popups & reverse popunders on mobile viewport | 1037 ms | Mobile WebView document_start Shield passed: overlays, walls, iframe popups, reverse popunder & zero kill switches |
| T046 | **PASS** | MEDIUM | Android-WebView-JS | Progressive Chapter Reader | reader-overlay.js completes 22+ section full-chapter sweep, restores scroll, skips duplicates & cleans detached panels | 360 ms | 22 sections swept · 15 overlays · scroll=540px · 0 duplicates |
| T047 | **PASS** | HIGH | Android-JUnit | Kotlin Unit Tests | Gradle testDebugUnitTest passes all AdBlockEngine, FilterIndex, NetworkFilters & NavigationPolicy assertions | 23356 ms | 6 JUnit test(s) passed (actualAndroidDomainListsKeepSharedHostingAvailable, matchingRespectsHostBoundariesAndScope, malformedPanelIsRejected, malformedAndInvertedBoxesAreRejected, androidIndexRoundTripsEveryHostAndCosmeticRecord, fortressRedirectChainsAndPopunders) |
| T048 | **PASS** | CRITICAL | Android-Emulator | APK Installation & Launch | Install signed APK, cold-launch MainActivity, verify Ink v18 home initializes & measure baseline RAM | 14814 ms | Installed & launched · Ink Home PSS=143.6 MiB (app=72.9, renderer=70.8) |
| T049 | **PASS** | CRITICAL | Android-Emulator | APK Security Boundaries | Live APK rejects javascript:, file:, http:, userinfo, and internal ink.mangapro.invalid intents without crash | 18363 ms | All 5 forbidden URI/intent vectors safely rejected |
| T050 | **PASS** | HIGH | Android-Emulator | APK Shield 3.0 Modes | Cycle Off, Standard, Pro, Fortress & per-site Pro compatibility in live APK Shield 3.0 dialog | 50790 ms | Verified live APK transitions: Off -> Std -> Pro -> Fort |
| T051 | **PASS** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load Wikipedia under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 20215 ms | Title="Wikipedia" · Before=203MiB -> After=181.1MiB (app=84.9, renderer=96.2) |
| T052 | **PASS** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load One Piece under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 20361 ms | Title="[#001] One Piece \| MANGA Plus" · Before=279.2MiB -> After=276.4MiB (app=86.4, renderer=190) |
| T053 | **PASS** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load Tower of God under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 21016 ms | Title="[Season 1] Ep. 0 \| Tower of God" · Before=319.7MiB -> After=305.7MiB (app=98.2, renderer=207.5) |
| T054 | **PASS** | CRITICAL | Android-Emulator | Crash & Runtime Stability | Zero crashes, FATAL EXCEPTIONs, or SecurityExceptions in emulator logcat | 116 ms | logcat -b crash clean (0 crashes) |
