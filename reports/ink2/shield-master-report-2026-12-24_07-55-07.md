# Manga Pro Shield 3.1 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-24T07:55:07.554Z
- **Suite Version:** 3.1.0-master-qa
- **Duration:** 125.52 s
- **Repository Commit:** `de6ced1` (uncommitted changes present)
- **Extension Version:** `n/a`
- **Host Platform:** win32 10.0.26300 (x64) · Node v26.2.0
- **Browsers Detected:** Chrome=yes · Brave=yes
- **Android APK:** not inspected

---

## 1. Executive Scorecard

| Metric | Value |
| :--- | :--- |
| **Overall Verdict** | **PASS** |
| **Total Checks** | 26 (26 executed, 0 skipped) |
| **Passed / Failed / Warned** | 26 PASS / 0 FAIL / 0 WARN |
| **Pass Rate (Executed)** | 100% |
| **Security & Isolation Score** | 100% (16/16 security checks passed) |
| **Failed by Severity** | CRITICAL: 0 · HIGH: 0 · MEDIUM: 0 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desktop-Chrome | 8 | 0 | 0 | 0 | 8 |
| Public-Chrome | 5 | 0 | 0 | 0 | 5 |
| Desktop-Brave | 8 | 0 | 0 | 0 | 8 |
| Public-Brave | 5 | 0 | 0 | 0 | 5 |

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
| Desktop-Chrome | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:63869/next-chapter, popups=0` |
| Desktop-Chrome | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:63869/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:63869/matrix/fortress-nav` |
| Desktop-Chrome | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:63869/matrix/fortress-nav` |
| Desktop-Chrome | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:63869/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:63869/next-chapter` |
| Desktop-Chrome | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Chrome | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Chrome | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Chrome | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Desktop-Brave | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:64177/next-chapter, popups=0` |
| Desktop-Brave | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:64177/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:64177/matrix/fortress-nav` |
| Desktop-Brave | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:64177/matrix/fortress-nav` |
| Desktop-Brave | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:64177/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Legitimate www. canonical redirect | Allow reader.test -> www.reader.test | **BLOCKED/PASS** | `url=http://www.reader.test:64177/next-chapter` |
| Desktop-Brave | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Brave | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Brave | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Brave | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |

## 5. Performance & RAM Telemetry

### Desktop 250-Panel DOM Churn Benchmark

| Browser | Mode | Frame P50 (ms) | Frame P95 (ms) | Post-GC Heap (KiB) | Heap Delta (KiB) | Script Time (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| Chrome | off | 8.3 | 9.1 | 1146 | 72 | 0 |
| Chrome | standard | 8.3 | 8.5 | 1248 | 82 | 2 |
| Chrome | pro | 8.3 | 8.5 | 1267 | 83 | 4 |
| Chrome | fortress | 8.3 | 8.5 | 1417 | 64 | 4 |
| Brave | off | 8.3 | 8.6 | 1395 | 77 | 2 |
| Brave | standard | 8.3 | 8.6 | 1500 | 100 | 3 |
| Brave | pro | 8.3 | 8.5 | 1514 | 100 | 5 |
| Brave | fortress | 8.3 | 8.5 | 1733 | 151 | 5 |

## 6. Live Public Website Smoke Checks (Fortress Mode)

| Browser | Site | HTTP | DOM Load (ms) | Blocked Reqs | Popups | Heap (MiB) | Images | Anti-AB Wall |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Chrome | Wikipedia | 200 | 1054 | 0 | 0 | 1.5 | 1 | NO |
| Chrome | The Guardian | 200 | 900 | 12 | 0 | 12.4 | 23 | NO |
| Chrome | MANGA Plus (One Piece #001) | 200 | 1393 | 0 | 0 | 6.5 | 10 | NO |
| Chrome | WEBTOON (Tower of God Ep 0) | 200 | 2317 | 8 | 0 | 17.5 | 35 | NO |
| Chrome | YouTube Home | 200 | 2051 | 5 | 0 | 31 | 0 | NO |
| Brave | Wikipedia | 200 | 836 | 0 | 0 | 1.7 | 1 | NO |
| Brave | The Guardian | 200 | 641 | 12 | 0 | 12.9 | 23 | NO |
| Brave | MANGA Plus (One Piece #001) | 200 | 1558 | 0 | 0 | 6.8 | 10 | NO |
| Brave | WEBTOON (Tower of God Ep 0) | 200 | 2667 | 8 | 0 | 18 | 35 | NO |
| Brave | YouTube Home | 200 | 3143 | 5 | 0 | 33.1 | 0 | NO |

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **PASS** | MEDIUM | Desktop-Chrome | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1807 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T002 | **PASS** | HIGH | Desktop-Chrome | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 2185 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T003 | **PASS** | HIGH | Desktop-Chrome | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 3260 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T004 | **PASS** | HIGH | Desktop-Chrome | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 2920 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T005 | **PASS** | CRITICAL | Desktop-Chrome | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 4299 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=5, redirects=4 |
| T006 | **PASS** | CRITICAL | Desktop-Chrome | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 85 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T007 | **PASS** | HIGH | Desktop-Chrome | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 8020 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T008 | **PASS** | MEDIUM | Desktop-Chrome | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 7647 ms | off: p50=8.3ms p95=9.1ms heap=1146KiB (d=72KiB) \| standard: p50=8.3ms p95=8.5ms heap=1248KiB (d=82KiB) \| pro: p50=8.3ms p95=8.5ms heap=1267KiB (d=83KiB) \| fortress: p50=8.3ms p95=8.5ms heap=1417KiB (d=64KiB) |
| T009 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5074 ms | HTTP 200 · 1054ms · blocked=0 · heap=1.5MiB · images=1 · wall=false |
| T010 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5036 ms | HTTP 200 · 900ms · blocked=12 · heap=12.4MiB · images=23 · wall=false |
| T011 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5458 ms | HTTP 200 · 1393ms · blocked=0 · heap=6.5MiB · images=10 · wall=false |
| T012 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6401 ms | HTTP 200 · 2317ms · blocked=8 · heap=17.5MiB · images=35 · wall=false |
| T013 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6131 ms | HTTP 200 · 2051ms · blocked=5 · heap=31MiB · images=0 · wall=false |
| T014 | **PASS** | MEDIUM | Desktop-Brave | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1441 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T015 | **PASS** | HIGH | Desktop-Brave | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1841 ms | 0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact |
| T016 | **PASS** | HIGH | Desktop-Brave | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 1873 ms | 1,29,820 static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed |
| T017 | **PASS** | HIGH | Desktop-Brave | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 1858 ms | Fortress active · Brave host (10ro53kulyb.groove.so) blocked · Pro rules intact |
| T018 | **PASS** | CRITICAL | Desktop-Brave | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 3715 ms | 8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=5, redirects=4 |
| T019 | **PASS** | CRITICAL | Desktop-Brave | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 39 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T020 | **PASS** | HIGH | Desktop-Brave | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 3382 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T021 | **PASS** | MEDIUM | Desktop-Brave | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 5433 ms | off: p50=8.3ms p95=8.6ms heap=1395KiB (d=77KiB) \| standard: p50=8.3ms p95=8.6ms heap=1500KiB (d=100KiB) \| pro: p50=8.3ms p95=8.5ms heap=1514KiB (d=100KiB) \| fortress: p50=8.3ms p95=8.5ms heap=1733KiB (d=151KiB) |
| T022 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4837 ms | HTTP 200 · 836ms · blocked=0 · heap=1.7MiB · images=1 · wall=false |
| T023 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4691 ms | HTTP 200 · 641ms · blocked=12 · heap=12.9MiB · images=23 · wall=false |
| T024 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5569 ms | HTTP 200 · 1558ms · blocked=0 · heap=6.8MiB · images=10 · wall=false |
| T025 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6695 ms | HTTP 200 · 2667ms · blocked=8 · heap=18MiB · images=35 · wall=false |
| T026 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 7247 ms | HTTP 200 · 3143ms · blocked=5 · heap=33.1MiB · images=0 · wall=false |
