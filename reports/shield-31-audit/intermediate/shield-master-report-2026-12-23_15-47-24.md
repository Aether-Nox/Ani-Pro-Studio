# Manga Pro Shield 3.1 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-23T15:47:24.669Z
- **Suite Version:** 3.1.0-master-qa
- **Duration:** 61.75 s
- **Repository Commit:** `8a37e8f` (uncommitted changes present)
- **Extension Version:** `18.2.6`
- **Host Platform:** win32 10.0.26300 (x64) · Node v26.2.0
- **Browsers Detected:** Chrome=yes · Brave=yes
- **Android APK:** 5.32 MiB · SHA-256 `b46a02117bd63610...`

---

## 1. Executive Scorecard

| Metric | Value |
| :--- | :--- |
| **Overall Verdict** | **FAIL** |
| **Total Checks** | 36 (36 executed, 0 skipped) |
| **Passed / Failed / Warned** | 35 PASS / 1 FAIL / 0 WARN |
| **Pass Rate (Executed)** | 97.2% |
| **Security & Isolation Score** | 94.7% (18/19 security checks passed) |
| **Failed by Severity** | CRITICAL: 1 · HIGH: 0 · MEDIUM: 0 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desktop-Static | 6 | 0 | 0 | 0 | 6 |
| Android-Static | 3 | 1 | 0 | 0 | 4 |
| Unit-VM | 6 | 0 | 0 | 0 | 6 |
| Desktop-Chrome | 8 | 0 | 0 | 0 | 8 |
| Desktop-Brave | 8 | 0 | 0 | 0 | 8 |
| Android-Ink | 2 | 0 | 0 | 0 | 2 |
| Android-WebView-JS | 2 | 0 | 0 | 0 | 2 |

## 2. Filter & Artifact Fingerprints

- **Pro Static Rulesets (2026-12-22):** 1,29,820 DNR rules (0 regex, 550 redirects, 4236 allow rules)
- **Pro Cosmetics & Scriptlets:** 31,254 cosmetic domains · 1,207 procedural rules (926 domains) · 13,589 scriptlet domains · 43 surrogates
- **Standard List:** 51,667 EasyList domains
- **Brave Supplemental Index:** 16,890 hosts (34 dynamic DNR chunks) · pinned SHA `2089b8aaa649` · cross-list exception overlap: 0
- **Android Shield Assets:** 8.42 MiB total · pro=1,00,422, std=51,590, brave=16,890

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
| Desktop-Chrome | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:51863/next-chapter, popups=0` |
| Desktop-Chrome | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:51863/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:51863/matrix/fortress-nav` |
| Desktop-Chrome | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:51863/matrix/fortress-nav` |
| Desktop-Chrome | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:51863/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:51863/next-chapter` |
| Desktop-Chrome | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Chrome | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Chrome | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Chrome | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Desktop-Brave | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:56056/next-chapter, popups=0` |
| Desktop-Brave | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:56056/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:56056/matrix/fortress-nav` |
| Desktop-Brave | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:56056/matrix/fortress-nav` |
| Desktop-Brave | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:56056/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:56056/next-chapter` |
| Desktop-Brave | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Brave | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Brave | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Brave | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |

## 5. Performance & RAM Telemetry

### Desktop 250-Panel DOM Churn Benchmark

| Browser | Mode | Frame P50 (ms) | Frame P95 (ms) | Post-GC Heap (KiB) | Heap Delta (KiB) | Script Time (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| Chrome | off | 8.3 | 8.7 | 1406 | 180 | 4 |
| Chrome | standard | 8.1 | 9.9 | 1502 | 123 | 7 |
| Chrome | pro | 8.3 | 8.7 | 1522 | 124 | 8 |
| Chrome | fortress | 8.4 | 8.5 | 1671 | 105 | 7 |
| Brave | off | 8.3 | 8.4 | 1441 | 124 | 3 |
| Brave | standard | 8.3 | 8.8 | 1492 | 96 | 3 |
| Brave | pro | 8 | 9.1 | 1577 | 165 | 8 |
| Brave | fortress | 8.3 | 8.5 | 1726 | 146 | 9 |

## 7. Failures, Warnings & Remediations

### Failures

- **[CRITICAL] T010 — Android-Static / Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest**
  - Details: APK assets out of sync with source (5): STALE assets/shield/defuse.js, STALE assets/shield/reader-overlay.js, STALE assets/ink/adapter.js, STALE assets/ink/center.css, STALE assets/ink/center.js: expected 0, got 5
  - Remediation: Rebuild signed APK via ./scripts/package-android.ps1 so APK assets match current shield/*.js.

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **PASS** | CRITICAL | Desktop-Static | Permissions & Manifest | manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets | 1 ms | v18.2.6 · 6 permissions · 4 disabled-by-default rulesets · strict CSP |
| T002 | **PASS** | CRITICAL | Desktop-Static | Security & Zero-Malware | Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches | 9 ms | 12 scripts (2278 LOC) syntax-verified · zero eval/credentials/public kill switches · handshake consistent |
| T003 | **PASS** | HIGH | Desktop-Static | Filter Integrity | Pro DNR rulesets, redirect surrogates, procedural AST & scriptlets meet Chrome MV3 caps | 183 ms | 1,29,820 DNR rules (0 regex, 550 redirects) · 1207 procedural rules · 43 surrogates |
| T004 | **PASS** | HIGH | Desktop-Static | Brave Integration | shield/brave.json domain hygiene, license notice, dynamic DNR headroom & shared-CDN safety check | 84 ms | 16,890 hosts (34 DNR chunks) · pinned SHA 2089b8aaa6 · 0 CDN collisions |
| T005 | **PASS** | MEDIUM | Desktop-Static | Security & Zero-Malware | Desktop release scripts & mobile packaging enforce strict allowlists with no local key/env leakage | 7 ms | Standard list 51,667 domains · strict allowlist verified |
| T006 | **PASS** | MEDIUM | Desktop-Static | Mobile Archive Integrity | Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.1 | 33 ms | Mobile ZIP 7.90 MiB · 0 AI models · CRX3 verified |
| T007 | **PASS** | CRITICAL | Android-Static | Permissions & Manifest | AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled | 0 ms | INTERNET-only · allowBackup=false · usesCleartextTraffic=false · 0 background components |
| T008 | **PASS** | CRITICAL | Android-Static | Security & Zero-Malware | Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks | 4 ms | 12 Kotlin files clean · zero bridges/malware · document_start + onRenderProcessGone + Keystore GCM verified |
| T009 | **PASS** | HIGH | Android-Static | Filter Integrity | Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked | 41 ms | 16 shield assets (8.42 MiB) · pro=100422, std=51590, brave=16890 · synced with desktop |
| T010 | **FAIL** | CRITICAL | Android-Static | Signed APK Integrity | Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest | 142 ms | APK assets out of sync with source (5): STALE assets/shield/defuse.js, STALE assets/shield/reader-overlay.js, STALE assets/ink/adapter.js, STALE assets/ink/center.css, STALE assets/ink/center.js: expected 0, got 5 |
| T011 | **PASS** | CRITICAL | Unit-VM | Security Boundaries | Worker rejects cross-extension, webpage, and iframe spoofed control messages | 2 ms | Rejected 16 unauthorized control attempts across 4 spoofed origins |
| T012 | **PASS** | HIGH | Unit-VM | Mode Lifecycle | Full Off -> Standard -> Pro -> Fortress -> Compatibility -> Pause -> Off transitions & DNR budgets | 71 ms | All 6 state transitions verified · Fortress dynamic chunks=clean · 0 leaked rules on Off |
| T013 | **PASS** | HIGH | Unit-VM | Resilience & Rollback | Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation | 103 ms | Quota degradation, partial list health, transactional rollback & permission revocation all passed |
| T014 | **PASS** | HIGH | Unit-VM | Fortress Correlation | Fortress worker detects opener-child tab swaps and 3-hop noopener chains, then restores tab | 40 ms | Opener/child swap recovery + 3-hop noopener chain detection + goBack restore passed |
| T015 | **PASS** | HIGH | Unit-VM | Tamper Resistance | defuse.js + noop.js protect window.open descriptor, spoof adblock bait & reject non-trusted popups | 2 ms | Non-writable window.open, untrusted event rejection, private stop key & clean restore verified |
| T016 | **PASS** | MEDIUM | Unit-VM | Startup Reconciliation | reconcile() restores missing Fortress dynamic Brave rules and missing content scripts on browser startup/update | 217 ms | Startup & update reconciliation verified for Fortress dynamic rules and 5 content scripts |
| T017 | **PASS** | MEDIUM | Desktop-Chrome | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1340 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T018 | **PASS** | HIGH | Desktop-Chrome | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1879 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T019 | **PASS** | HIGH | Desktop-Chrome | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 2489 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T020 | **PASS** | HIGH | Desktop-Chrome | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 2548 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T021 | **PASS** | CRITICAL | Desktop-Chrome | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 4063 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=5, redirects=4 |
| T022 | **PASS** | CRITICAL | Desktop-Chrome | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 90 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T023 | **PASS** | HIGH | Desktop-Chrome | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 5902 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T024 | **PASS** | MEDIUM | Desktop-Chrome | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 7233 ms | off: p50=8.3ms p95=8.7ms heap=1406KiB (d=180KiB) \| standard: p50=8.1ms p95=9.9ms heap=1502KiB (d=123KiB) \| pro: p50=8.3ms p95=8.7ms heap=1522KiB (d=124KiB) \| fortress: p50=8.4ms p95=8.5ms heap=1671KiB (d=105KiB) |
| T025 | **PASS** | MEDIUM | Desktop-Brave | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1350 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T026 | **PASS** | HIGH | Desktop-Brave | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 2191 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T027 | **PASS** | HIGH | Desktop-Brave | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 2734 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T028 | **PASS** | HIGH | Desktop-Brave | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 2573 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T029 | **PASS** | CRITICAL | Desktop-Brave | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 4066 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=5, redirects=4 |
| T030 | **PASS** | CRITICAL | Desktop-Brave | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 125 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T031 | **PASS** | HIGH | Desktop-Brave | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 6041 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T032 | **PASS** | MEDIUM | Desktop-Brave | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 7381 ms | off: p50=8.3ms p95=8.4ms heap=1441KiB (d=124KiB) \| standard: p50=8.3ms p95=8.8ms heap=1492KiB (d=96KiB) \| pro: p50=8ms p95=9.1ms heap=1577KiB (d=165KiB) \| fortress: p50=8.3ms p95=8.5ms heap=1726KiB (d=146KiB) |
| T033 | **PASS** | CRITICAL | Android-Ink | CSP & Isolation | InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind | 624 ms | v18 WASM worker booted · 0 key leaks · rogue port rejected · inline/eval/exfil blocked (4 CSP events) |
| T034 | **PASS** | LOW | Android-Ink | Mobile Layout & Stability | Ink home has zero horizontal overflow across 320px/393px/740px viewports and zero page errors | 23 ms | Responsive at 320/393/740px · 0 page errors |
| T035 | **PASS** | HIGH | Android-WebView-JS | Packaged Shield (document_start) | Android packaged page.js + defuse.js + fortress.js block overlays, walls, iframe popups & reverse popunders on mobile viewport | 1011 ms | Mobile WebView document_start Shield passed: overlays, walls, iframe popups, reverse popunder & zero kill switches |
| T036 | **PASS** | MEDIUM | Android-WebView-JS | Progressive Chapter Reader | reader-overlay.js completes 22+ section full-chapter sweep, restores scroll, skips duplicates & cleans detached panels | 349 ms | 22 sections swept · 4 overlays · scroll=540px · 0 duplicates |
