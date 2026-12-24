# Manga Pro Shield 3.2 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-24T08:37:43.135Z
- **Suite Version:** 3.2.0-master-qa
- **Duration:** 115.27 s
- **Repository Commit:** `f8646b9` (uncommitted changes present)
- **Extension Version:** `18.2.6`
- **Host Platform:** win32 10.0.26300 (x64) · Node v26.2.0
- **Browsers Detected:** Chrome=yes · Brave=yes
- **Android APK:** 6.12 MiB · SHA-256 `26c82739c2611f5b...`

---

## 1. Executive Scorecard

| Metric | Value |
| :--- | :--- |
| **Overall Verdict** | **FAIL** |
| **Total Checks** | 46 (46 executed, 0 skipped) |
| **Passed / Failed / Warned** | 45 PASS / 1 FAIL / 0 WARN |
| **Pass Rate (Executed)** | 97.8% |
| **Security & Isolation Score** | 96.6% (28/29 security checks passed) |
| **Failed by Severity** | CRITICAL: 1 · HIGH: 0 · MEDIUM: 0 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desktop-Static | 6 | 0 | 0 | 0 | 6 |
| Android-Static | 3 | 1 | 0 | 0 | 4 |
| Unit-VM | 6 | 0 | 0 | 0 | 6 |
| Desktop-Chrome | 8 | 0 | 0 | 0 | 8 |
| Public-Chrome | 5 | 0 | 0 | 0 | 5 |
| Desktop-Brave | 8 | 0 | 0 | 0 | 8 |
| Public-Brave | 5 | 0 | 0 | 0 | 5 |
| Android-Ink | 2 | 0 | 0 | 0 | 2 |
| Android-WebView-JS | 2 | 0 | 0 | 0 | 2 |

## 2. Filter & Artifact Fingerprints

- **Pro Static Rulesets (2026-12-22):** 1,29,820 DNR rules (0 regex, 550 redirects, 4236 allow rules)
- **Pro Cosmetics & Scriptlets:** 31,254 cosmetic domains · 1,207 procedural rules (926 domains) · 13,589 scriptlet domains · 43 surrogates
- **Standard List:** 51,667 EasyList domains
- **Brave Supplemental Index:** 16,890 hosts (34 dynamic DNR chunks) · pinned SHA `2089b8aaa649` · cross-list exception overlap: 0
- **Android Shield Assets:** 8.44 MiB total · pro=1,00,422, std=51,590, brave=16,890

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
| Desktop-Chrome | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:62178/next-chapter, popups=0` |
| Desktop-Chrome | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:62178/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:62178/matrix/fortress-nav` |
| Desktop-Chrome | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:62178/matrix/fortress-nav` |
| Desktop-Chrome | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:62178/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:62178/next-chapter` |
| Desktop-Chrome | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Chrome | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Chrome | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Chrome | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Desktop-Brave | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:63898/next-chapter, popups=0` |
| Desktop-Brave | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:63898/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:63898/matrix/fortress-nav` |
| Desktop-Brave | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:63898/matrix/fortress-nav` |
| Desktop-Brave | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:63898/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:63898/next-chapter` |
| Desktop-Brave | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Brave | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Brave | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Brave | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |

## 5. Performance & RAM Telemetry

### Desktop 250-Panel DOM Churn Benchmark

| Browser | Mode | Frame P50 (ms) | Frame P95 (ms) | Post-GC Heap (KiB) | Heap Delta (KiB) | Script Time (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| Chrome | off | 8.3 | 8.4 | 1146 | 72 | 0 |
| Chrome | standard | 8.3 | 8.5 | 1248 | 82 | 2 |
| Chrome | pro | 8.3 | 8.5 | 1267 | 83 | 3 |
| Chrome | fortress | 8.3 | 8.7 | 1417 | 64 | 3 |
| Brave | off | 8.3 | 8.5 | 1450 | 132 | 1 |
| Brave | standard | 8.3 | 8.5 | 1505 | 104 | 5 |
| Brave | pro | 8.3 | 8.5 | 1580 | 166 | 4 |
| Brave | fortress | 8.3 | 8.5 | 1730 | 146 | 4 |

## 6. Live Public Website Smoke Checks (Fortress Mode)

| Browser | Site | HTTP | DOM Load (ms) | Blocked Reqs | Popups | Heap (MiB) | Images | Anti-AB Wall |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Chrome | Wikipedia | 200 | 1015 | 0 | 0 | 1.5 | 1 | NO |
| Chrome | The Guardian | 200 | 1542 | 13 | 0 | 11.4 | 24 | NO |
| Chrome | MANGA Plus (One Piece #001) | 200 | 1218 | 0 | 0 | 6.5 | 10 | NO |
| Chrome | WEBTOON (Tower of God Ep 0) | 200 | 2318 | 8 | 0 | 17.5 | 35 | NO |
| Chrome | YouTube Home | 200 | 1558 | 5 | 0 | 31 | 0 | NO |
| Brave | Wikipedia | 200 | 822 | 0 | 0 | 1.7 | 1 | NO |
| Brave | The Guardian | 200 | 596 | 12 | 0 | 12.9 | 24 | NO |
| Brave | MANGA Plus (One Piece #001) | 200 | 1701 | 0 | 0 | 6.8 | 10 | NO |
| Brave | WEBTOON (Tower of God Ep 0) | 200 | 2407 | 8 | 0 | 17.8 | 35 | NO |
| Brave | YouTube Home | 200 | 1161 | 5 | 0 | 33.3 | 0 | NO |

## 7. Failures, Warnings & Remediations

### Failures

- **[CRITICAL] T007 — Android-Static / AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled**
  - Details: APK must only request INTERNET permission: expected ["android.permission.INTERNET"], got ["android.permission.INTERNET","android.permission.USE_BIOMETRIC"]
  - Remediation: Remove extra permissions, services, receivers, or cleartext traffic flags in AndroidManifest.xml.

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **PASS** | CRITICAL | Desktop-Static | Permissions & Manifest | manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets | 1 ms | v18.2.6 · 6 permissions · 4 disabled-by-default rulesets · strict CSP |
| T002 | **PASS** | CRITICAL | Desktop-Static | Security & Zero-Malware | Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches | 11 ms | 12 scripts (2340 LOC) syntax-verified · zero eval/credentials/public kill switches · handshake consistent |
| T003 | **PASS** | HIGH | Desktop-Static | Filter Integrity | Pro DNR rulesets, redirect surrogates, procedural AST & scriptlets meet Chrome MV3 caps | 292 ms | 1,29,820 DNR rules (0 regex, 550 redirects) · 1207 procedural rules · 43 surrogates |
| T004 | **PASS** | HIGH | Desktop-Static | Brave Integration | shield/brave.json domain hygiene, license notice, dynamic DNR headroom & shared-CDN safety check | 151 ms | 16,890 hosts (34 DNR chunks) · pinned SHA 2089b8aaa6 · 0 CDN collisions |
| T005 | **PASS** | MEDIUM | Desktop-Static | Security & Zero-Malware | Desktop release scripts & mobile packaging enforce strict allowlists with no local key/env leakage | 9 ms | Standard list 51,667 domains · strict allowlist verified |
| T006 | **PASS** | MEDIUM | Desktop-Static | Mobile Archive Integrity | Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.1 | 37 ms | Mobile ZIP 7.92 MiB · 0 AI models · CRX3 verified |
| T007 | **FAIL** | CRITICAL | Android-Static | Permissions & Manifest | AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled | 1 ms | APK must only request INTERNET permission: expected ["android.permission.INTERNET"], got ["android.permission.INTERNET","android.permission.USE_BIOMETRIC"] |
| T008 | **PASS** | CRITICAL | Android-Static | Security & Zero-Malware | Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks | 10 ms | 15 Kotlin files clean · zero bridges/malware · document_start + onRenderProcessGone + Keystore GCM verified |
| T009 | **PASS** | HIGH | Android-Static | Filter Integrity | Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked | 66 ms | 16 shield assets (8.44 MiB) · pro=100422, std=51590, brave=16890 · synced with desktop |
| T010 | **PASS** | CRITICAL | Android-Static | Signed APK Integrity | Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest | 671 ms | 6.12 MiB · SHA-256 26c82739c261 · 100% asset parity · apksigner OK (CN=Manga Pro Mobile) · apkanalyzer not found |
| T011 | **PASS** | CRITICAL | Unit-VM | Security Boundaries | Worker rejects cross-extension, webpage, and iframe spoofed control messages | 2 ms | Rejected 16 unauthorized control attempts across 4 spoofed origins |
| T012 | **PASS** | HIGH | Unit-VM | Mode Lifecycle | Full Off -> Standard -> Pro -> Fortress -> Compatibility -> Pause -> Off transitions & DNR budgets | 116 ms | All 6 state transitions verified · Fortress dynamic chunks=clean · 0 leaked rules on Off |
| T013 | **PASS** | HIGH | Unit-VM | Resilience & Rollback | Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation | 129 ms | Quota degradation, partial list health, transactional rollback & permission revocation all passed |
| T014 | **PASS** | HIGH | Unit-VM | Fortress Correlation | Fortress worker detects opener-child tab swaps and 3-hop noopener chains, then restores tab | 59 ms | Opener/child swap recovery + 3-hop noopener chain detection + goBack restore passed |
| T015 | **PASS** | HIGH | Unit-VM | Tamper Resistance | defuse.js + noop.js protect window.open descriptor, spoof adblock bait & reject non-trusted popups | 3 ms | Non-writable window.open, untrusted event rejection, private stop key & clean restore verified |
| T016 | **PASS** | MEDIUM | Unit-VM | Startup Reconciliation | reconcile() restores missing Fortress dynamic Brave rules and missing content scripts on browser startup/update | 228 ms | Startup & update reconciliation verified for Fortress dynamic rules and 5 content scripts |
| T017 | **PASS** | MEDIUM | Desktop-Chrome | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1427 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T018 | **PASS** | HIGH | Desktop-Chrome | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1891 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T019 | **PASS** | HIGH | Desktop-Chrome | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 2413 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T020 | **PASS** | HIGH | Desktop-Chrome | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 2159 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T021 | **PASS** | CRITICAL | Desktop-Chrome | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 3666 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=5, redirects=4 |
| T022 | **PASS** | CRITICAL | Desktop-Chrome | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 40 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T023 | **PASS** | HIGH | Desktop-Chrome | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 4137 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T024 | **PASS** | MEDIUM | Desktop-Chrome | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 6327 ms | off: p50=8.3ms p95=8.4ms heap=1146KiB (d=72KiB) \| standard: p50=8.3ms p95=8.5ms heap=1248KiB (d=82KiB) \| pro: p50=8.3ms p95=8.5ms heap=1267KiB (d=83KiB) \| fortress: p50=8.3ms p95=8.7ms heap=1417KiB (d=64KiB) |
| T025 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4998 ms | HTTP 200 · 1015ms · blocked=0 · heap=1.5MiB · images=1 · wall=false |
| T026 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5593 ms | HTTP 200 · 1542ms · blocked=13 · heap=11.4MiB · images=24 · wall=false |
| T027 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5234 ms | HTTP 200 · 1218ms · blocked=0 · heap=6.5MiB · images=10 · wall=false |
| T028 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6357 ms | HTTP 200 · 2318ms · blocked=8 · heap=17.5MiB · images=35 · wall=false |
| T029 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5652 ms | HTTP 200 · 1558ms · blocked=5 · heap=31MiB · images=0 · wall=false |
| T030 | **PASS** | MEDIUM | Desktop-Brave | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1663 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T031 | **PASS** | HIGH | Desktop-Brave | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1840 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T032 | **PASS** | HIGH | Desktop-Brave | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 1965 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T033 | **PASS** | HIGH | Desktop-Brave | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 1882 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T034 | **PASS** | CRITICAL | Desktop-Brave | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 3640 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=5, redirects=4 |
| T035 | **PASS** | CRITICAL | Desktop-Brave | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 53 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T036 | **PASS** | HIGH | Desktop-Brave | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 3527 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T037 | **PASS** | MEDIUM | Desktop-Brave | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 5749 ms | off: p50=8.3ms p95=8.5ms heap=1450KiB (d=132KiB) \| standard: p50=8.3ms p95=8.5ms heap=1505KiB (d=104KiB) \| pro: p50=8.3ms p95=8.5ms heap=1580KiB (d=166KiB) \| fortress: p50=8.3ms p95=8.5ms heap=1730KiB (d=146KiB) |
| T038 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4863 ms | HTTP 200 · 822ms · blocked=0 · heap=1.7MiB · images=1 · wall=false |
| T039 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4644 ms | HTTP 200 · 596ms · blocked=12 · heap=12.9MiB · images=24 · wall=false |
| T040 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5709 ms | HTTP 200 · 1701ms · blocked=0 · heap=6.8MiB · images=10 · wall=false |
| T041 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6502 ms | HTTP 200 · 2407ms · blocked=8 · heap=17.8MiB · images=35 · wall=false |
| T042 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5280 ms | HTTP 200 · 1161ms · blocked=5 · heap=33.3MiB · images=0 · wall=false |
| T043 | **PASS** | CRITICAL | Android-Ink | CSP & Isolation | InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind | 457 ms | v18 WASM worker booted · 0 key leaks · rogue port rejected · inline/eval/exfil blocked (4 CSP events) |
| T044 | **PASS** | LOW | Android-Ink | Mobile Layout & Stability | Ink home has zero horizontal overflow across 320px/393px/740px viewports and zero page errors | 28 ms | Responsive at 320/393/740px · 0 page errors |
| T045 | **PASS** | HIGH | Android-WebView-JS | Packaged Shield (document_start) | Android packaged page.js + defuse.js + fortress.js block overlays, walls, iframe popups & reverse popunders on mobile viewport | 1085 ms | Mobile WebView document_start Shield passed: overlays, walls, iframe popups, reverse popunder & zero kill switches |
| T046 | **PASS** | MEDIUM | Android-WebView-JS | Progressive Chapter Reader | reader-overlay.js completes 22+ section full-chapter sweep, restores scroll, skips duplicates & cleans detached panels | 371 ms | 22 sections swept · 4 overlays · scroll=540px · 0 duplicates |
