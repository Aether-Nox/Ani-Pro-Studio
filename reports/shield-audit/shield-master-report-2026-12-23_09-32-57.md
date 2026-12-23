# Manga Pro Shield 3.0 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-23T09:32:57.677Z
- **Suite Version:** 3.0.0-master-qa
- **Duration:** 288.37 s
- **Repository Commit:** `7046405` (uncommitted changes present)
- **Extension Version:** `18.2.4`
- **Host Platform:** win32 10.0.26300 (x64) · Node v26.2.0
- **Browsers Detected:** Chrome=yes · Brave=yes
- **Android APK:** 4.72 MiB · SHA-256 `676a783967311a65...`

---

## 1. Executive Scorecard

| Metric | Value |
| :--- | :--- |
| **Overall Verdict** | **FAIL** |
| **Total Checks** | 54 (54 executed, 0 skipped) |
| **Passed / Failed / Warned** | 40 PASS / 12 FAIL / 2 WARN |
| **Pass Rate (Executed)** | 74.1% |
| **Security & Isolation Score** | 76.7% (23/30 security checks passed) |
| **Failed by Severity** | CRITICAL: 5 · HIGH: 5 · MEDIUM: 2 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desktop-Static | 3 | 2 | 1 | 0 | 6 |
| Android-Static | 3 | 0 | 1 | 0 | 4 |
| Unit-VM | 5 | 1 | 0 | 0 | 6 |
| Desktop-Chrome | 5 | 3 | 0 | 0 | 8 |
| Public-Chrome | 5 | 0 | 0 | 0 | 5 |
| Desktop-Brave | 5 | 3 | 0 | 0 | 8 |
| Public-Brave | 5 | 0 | 0 | 0 | 5 |
| Android-Ink | 1 | 1 | 0 | 0 | 2 |
| Android-WebView-JS | 2 | 0 | 0 | 0 | 2 |
| Android-JUnit | 1 | 0 | 0 | 0 | 1 |
| Android-Emulator | 5 | 2 | 0 | 0 | 7 |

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
| Chrome | Standard | 1 | 0 | 1 | 0 | 1 | YES | YES | YES | NO | YES |
| Chrome | Pro | 1 | 2 | 0 | 1 | 0 | YES | YES | YES | YES | YES |
| Chrome | Fortress | 1 | 2 | 0 | 1 | 0 | YES | YES | YES | YES | YES |
| Chrome | Paused | 2 | 2 | 1 | 4 | 1 | NO | NO | NO | NO | YES |
| Brave | Off | 2 | 2 | 1 | 4 | 1 | NO | NO | NO | NO | YES |
| Brave | Standard | 1 | 0 | 1 | 0 | 1 | YES | YES | YES | NO | YES |
| Brave | Pro | 1 | 2 | 0 | 1 | 0 | YES | YES | YES | YES | YES |
| Brave | Fortress | 1 | 2 | 0 | 1 | 0 | YES | YES | YES | YES | YES |
| Brave | Paused | 2 | 2 | 1 | 4 | 1 | NO | NO | NO | NO | YES |

## 4. Security, Script-Injection & Bypass Resilience Matrix

| Platform | Test Vector | Expected Behavior | Result | Evidence |
| :--- | :--- | :--- | :---: | :--- |
| Desktop-Chrome | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:58293/next-chapter, popups=0` |
| Desktop-Chrome | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:58293/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:58293/matrix/fortress-nav` |
| Desktop-Chrome | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:58293/matrix/fortress-nav` |
| Desktop-Chrome | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:58293/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Chrome | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Chrome | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Chrome | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Desktop-Brave | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:56337/next-chapter, popups=0` |
| Desktop-Brave | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:56337/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:56337/matrix/fortress-nav` |
| Desktop-Brave | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:56337/matrix/fortress-nav` |
| Desktop-Brave | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:56337/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Brave | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Brave | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Brave | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Android-APK | Intent URI injection: javascript URI | Rejected before WebView.loadUrl() | **BLOCKED/PASS** | `javascript:void(0)` |

## 5. Performance & RAM Telemetry

### Desktop 250-Panel DOM Churn Benchmark

| Browser | Mode | Frame P50 (ms) | Frame P95 (ms) | Post-GC Heap (KiB) | Heap Delta (KiB) | Script Time (ms) |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: |
| Chrome | off | 8.3 | 8.4 | 1403 | 177 | 2 |
| Chrome | standard | 8.3 | 8.6 | 1501 | 105 | 3 |
| Chrome | pro | 8.3 | 8.5 | 1516 | 111 | 5 |
| Chrome | fortress | 8.3 | 8.9 | 1524 | 109 | 4 |
| Brave | off | 8.3 | 11.8 | 1393 | 75 | 4 |
| Brave | standard | 8.3 | 8.5 | 1559 | 146 | 6 |
| Brave | pro | 8.3 | 9 | 1574 | 151 | 4 |
| Brave | fortress | 8.3 | 8.5 | 1582 | 169 | 5 |

### Android Emulator PSS Memory Profile

| Screen | Phase | App PSS (MiB) | WebView Renderer PSS (MiB) | Combined Total PSS (MiB) |
| :--- | :--- | ---: | ---: | ---: |
| Ink Home | Initial | 77.5 | 70.2 | **147.8** |
| Wikipedia | Initial | 89.9 | 104.8 | **194.8** |
| Wikipedia | After 6 swipes | 84.7 | 105.6 | **190.3** |
| One Piece | Initial | 88.1 | 185.2 | **273.2** |
| One Piece | After 6 swipes | 85.5 | 183.6 | **269.1** |
| Tower of God | Initial | 84.6 | 134.2 | **218.8** |
| Tower of God | After 6 swipes | 84.5 | 129.9 | **214.5** |

## 6. Live Public Website Smoke Checks (Fortress Mode)

| Browser | Site | HTTP | DOM Load (ms) | Blocked Reqs | Popups | Heap (MiB) | Images | Anti-AB Wall |
| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |
| Chrome | Wikipedia | 200 | 736 | 0 | 0 | 1.6 | 1 | NO |
| Chrome | The Guardian | 200 | 480 | 15 | 0 | 10.7 | 25 | NO |
| Chrome | MANGA Plus (One Piece #001) | 200 | 1470 | 0 | 0 | 6.6 | 10 | NO |
| Chrome | WEBTOON (Tower of God Ep 0) | 200 | 2557 | 8 | 0 | 15.3 | 35 | NO |
| Chrome | YouTube Home | 200 | 2268 | 5 | 0 | 30.2 | 0 | NO |
| Brave | Wikipedia | 200 | 707 | 0 | 0 | 1.6 | 1 | NO |
| Brave | The Guardian | 200 | 636 | 14 | 0 | 11.1 | 25 | NO |
| Brave | MANGA Plus (One Piece #001) | 200 | 2599 | 0 | 0 | 6.7 | 10 | NO |
| Brave | WEBTOON (Tower of God Ep 0) | 200 | 2117 | 8 | 0 | 15.5 | 35 | NO |
| Brave | YouTube Home | 200 | 818 | 5 | 0 | 31.4 | 0 | NO |

## 7. Failures, Warnings & Remediations

### Failures

- **[CRITICAL] T001 — Desktop-Static / manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets**
  - Details: CSP must not allow unsafe-inline, unsafe-eval, or remote script origins: found "unsafe-eval" matching /unsafe-inline|unsafe-eval|https?:\/\//i
  - Remediation: Audit manifest.json permissions, host_permissions, CSP, and rule_resources.
- **[MEDIUM] T006 — Desktop-Static / Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.0**
  - Details: Mobile archive missing shield/fortress.js
- **[HIGH] T013 — Unit-VM / Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation**
  - Details: Equality mismatch: expected "Simulated DNR write failure", got "Duplicate DNR rule id: 31000"
- **[HIGH] T018 — Desktop-Chrome / Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls**
  - Details: Standard must block EasyList ad scripts: expected 0, got 1
- **[HIGH] T019 — Desktop-Chrome / Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST**
  - Details: Equality mismatch: expected 0, got 1
- **[CRITICAL] T021 — Desktop-Chrome / Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form**
  - Details: page.click: Timeout 12000ms exceeded.
Call log:
[2m  - waiting for locator('#www-canonical-link')[22m
[2m    - waiting for navigation to finish...[22m

- **[HIGH] T031 — Desktop-Brave / Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls**
  - Details: Standard must block EasyList ad scripts: expected 0, got 1
- **[HIGH] T032 — Desktop-Brave / Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST**
  - Details: Equality mismatch: expected 0, got 1
- **[CRITICAL] T034 — Desktop-Brave / Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form**
  - Details: page.click: Timeout 12000ms exceeded.
Call log:
[2m  - waiting for locator('#www-canonical-link')[22m
[2m    - waiting for navigation to finish...[22m

- **[CRITICAL] T043 — Android-Ink / InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind**
  - Details: CSP must block eval(): expected true, got false
- **[CRITICAL] T049 — Android-Emulator / Live APK rejects javascript:, file:, http:, userinfo, and internal ink.mangapro.invalid intents without crash**
  - Details: APK urlBar loaded forbidden URI (file URI): file:///etc/hosts: expected null, got {"attrs":{"index":"1","text":"file:///etc/hosts","resource-id":"","class":"android.widget.EditText","package":"com.mangapro.mobile","content-desc":"","checkable":"false","checked":"false","clickable":"true","enabled":"true","focusable":"true","focused":"false","scrollable":"false","long-clickable":"false","password":"false","selected":"false","bounds":"[170,680][869,746]"},"cx":520,"cy":713}
  - Remediation: Verify loadInput() and shouldOverrideUrlLoading() in MainActivity.kt strictly enforce HTTPS + non-Ink host.
- **[MEDIUM] T053 — Android-Emulator / Load Tower of God under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM**
  - Details: Expected WebView title containing "Tower of God", got "(untitled)"

### Warnings

- **[Brave Integration]** 8 host(s) in shield/brave.json also appear in Pro static allow rules (sample: ads-api.twitter.com, click.redditmail.com, cmp.huffingtonpost.fr, cmp.lemonde.fr, cmp.telerama.fr).
  - Suggested fix: Consider filtering cross-list @@|| exceptions in scripts/compile-brave.mjs or scripts/build-android-kotlin.mjs.
- **[Android-Kotlin]** InkEngine.kt does not override onRenderProcessGone

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **FAIL** | CRITICAL | Desktop-Static | Permissions & Manifest | manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets | 1 ms | CSP must not allow unsafe-inline, unsafe-eval, or remote script origins: found "unsafe-eval" matching /unsafe-inline\|unsafe-eval\|https?:\/\//i |
| T002 | **PASS** | CRITICAL | Desktop-Static | Security & Zero-Malware | Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches | 4 ms | 7 scripts (1368 LOC) syntax-verified · zero eval/credentials/public kill switches · handshake consistent |
| T003 | **PASS** | HIGH | Desktop-Static | Filter Integrity | Pro DNR rulesets, redirect surrogates, procedural AST & scriptlets meet Chrome MV3 caps | 202 ms | 1,29,820 DNR rules (0 regex, 550 redirects) · 1207 procedural rules · 43 surrogates |
| T004 | **WARN** | HIGH | Desktop-Static | Brave Integration | shield/brave.json domain hygiene, license notice, dynamic DNR headroom & shared-CDN safety check | 103 ms | 16,898 hosts (34 DNR chunks) · 0 CDN collisions · 8 overlap with Pro allowlist exceptions |
| T005 | **PASS** | MEDIUM | Desktop-Static | Security & Zero-Malware | Desktop release scripts & mobile packaging enforce strict allowlists with no local key/env leakage | 5 ms | Standard list 51,667 domains · strict allowlist verified |
| T006 | **FAIL** | MEDIUM | Desktop-Static | Mobile Archive Integrity | Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.0 | 22 ms | Mobile archive missing shield/fortress.js |
| T007 | **PASS** | CRITICAL | Android-Static | Permissions & Manifest | AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled | 1 ms | INTERNET-only · allowBackup=false · usesCleartextTraffic=false · 0 background components |
| T008 | **WARN** | CRITICAL | Android-Static | Security & Zero-Malware | Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks | 2 ms | 8 Kotlin files clean (zero malware/bridges) · 1 hardening warning(s): InkEngine.kt does not override onRenderProcessGone |
| T009 | **PASS** | HIGH | Android-Static | Filter Integrity | Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked | 41 ms | 16 shield assets (9.55 MiB) · pro=100422, std=51590, brave=16898 · synced with desktop |
| T010 | **PASS** | CRITICAL | Android-Static | Signed APK Integrity | Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest | 384 ms | 4.72 MiB · SHA-256 676a78396731 · 100% asset parity · apksigner OK (CN=Manga Pro Mobile) · apkanalyzer not found |
| T011 | **PASS** | CRITICAL | Unit-VM | Security Boundaries | Worker rejects cross-extension, webpage, and iframe spoofed control messages | 4 ms | Rejected 16 unauthorized control attempts across 4 spoofed origins |
| T012 | **PASS** | HIGH | Unit-VM | Mode Lifecycle | Full Off -> Standard -> Pro -> Fortress -> Compatibility -> Pause -> Off transitions & DNR budgets | 64 ms | All 6 state transitions verified · Fortress dynamic chunks=clean · 0 leaked rules on Off |
| T013 | **FAIL** | HIGH | Unit-VM | Resilience & Rollback | Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation | 52 ms | Equality mismatch: expected "Simulated DNR write failure", got "Duplicate DNR rule id: 31000" |
| T014 | **PASS** | HIGH | Unit-VM | Fortress Correlation | Fortress worker detects opener-child tab swaps and 3-hop noopener chains, then restores tab | 42 ms | Opener/child swap recovery + 3-hop noopener chain detection + goBack restore passed |
| T015 | **PASS** | HIGH | Unit-VM | Tamper Resistance | defuse.js + noop.js protect window.open descriptor, spoof adblock bait & reject non-trusted popups | 2 ms | Non-writable window.open, untrusted event rejection, private stop key & clean restore verified |
| T016 | **PASS** | MEDIUM | Unit-VM | Startup Reconciliation | reconcile() restores missing Fortress dynamic Brave rules and missing content scripts on browser startup/update | 220 ms | Startup & update reconciliation verified for Fortress dynamic rules and 5 content scripts |
| T017 | **PASS** | MEDIUM | Desktop-Chrome | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1343 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T018 | **FAIL** | HIGH | Desktop-Chrome | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1368 ms | Standard must block EasyList ad scripts: expected 0, got 1 |
| T019 | **FAIL** | HIGH | Desktop-Chrome | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 1823 ms | Equality mismatch: expected 0, got 1 |
| T020 | **PASS** | HIGH | Desktop-Chrome | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 1741 ms | Fortress active · Brave host (1.ftb.al) blocked · Pro rules intact |
| T021 | **FAIL** | CRITICAL | Desktop-Chrome | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 15509 ms | page.click: Timeout 12000ms exceeded. Call log: [2m  - waiting for locator('#www-canonical-link')[22m [2m    - waiting for navigation to finish...[22m  |
| T022 | **PASS** | CRITICAL | Desktop-Chrome | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 36 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T023 | **PASS** | HIGH | Desktop-Chrome | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 3267 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T024 | **PASS** | MEDIUM | Desktop-Chrome | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 5470 ms | off: p50=8.3ms p95=8.4ms heap=1403KiB (d=177KiB) \| standard: p50=8.3ms p95=8.6ms heap=1501KiB (d=105KiB) \| pro: p50=8.3ms p95=8.5ms heap=1516KiB (d=111KiB) \| fortress: p50=8.3ms p95=8.9ms heap=1524KiB (d=109KiB) |
| T025 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4726 ms | HTTP 200 · 736ms · blocked=0 · heap=1.6MiB · images=1 · wall=false |
| T026 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4511 ms | HTTP 200 · 480ms · blocked=15 · heap=10.7MiB · images=25 · wall=false |
| T027 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 5501 ms | HTTP 200 · 1470ms · blocked=0 · heap=6.6MiB · images=10 · wall=false |
| T028 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6611 ms | HTTP 200 · 2557ms · blocked=8 · heap=15.3MiB · images=35 · wall=false |
| T029 | **PASS** | MEDIUM | Public-Chrome | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6479 ms | HTTP 200 · 2268ms · blocked=5 · heap=30.2MiB · images=0 · wall=false |
| T030 | **PASS** | MEDIUM | Desktop-Brave | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1465 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T031 | **FAIL** | HIGH | Desktop-Brave | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1645 ms | Standard must block EasyList ad scripts: expected 0, got 1 |
| T032 | **FAIL** | HIGH | Desktop-Brave | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 2928 ms | Equality mismatch: expected 0, got 1 |
| T033 | **PASS** | HIGH | Desktop-Brave | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 2493 ms | Fortress active · Brave host (1.ftb.al) blocked · Pro rules intact |
| T034 | **FAIL** | CRITICAL | Desktop-Brave | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 15847 ms | page.click: Timeout 12000ms exceeded. Call log: [2m  - waiting for locator('#www-canonical-link')[22m [2m    - waiting for navigation to finish...[22m  |
| T035 | **PASS** | CRITICAL | Desktop-Brave | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 119 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T036 | **PASS** | HIGH | Desktop-Brave | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 6450 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T037 | **PASS** | MEDIUM | Desktop-Brave | Performance & Memory | 250-panel DOM churn (25 rounds) across Off/Standard/Pro/Fortress with 0 false positives | 6665 ms | off: p50=8.3ms p95=11.8ms heap=1393KiB (d=75KiB) \| standard: p50=8.3ms p95=8.5ms heap=1559KiB (d=146KiB) \| pro: p50=8.3ms p95=9ms heap=1574KiB (d=151KiB) \| fortress: p50=8.3ms p95=8.5ms heap=1582KiB (d=169KiB) |
| T038 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | Wikipedia loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4704 ms | HTTP 200 · 707ms · blocked=0 · heap=1.6MiB · images=1 · wall=false |
| T039 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | The Guardian loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4683 ms | HTTP 200 · 636ms · blocked=14 · heap=11.1MiB · images=25 · wall=false |
| T040 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | MANGA Plus (One Piece #001) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6600 ms | HTTP 200 · 2599ms · blocked=0 · heap=6.7MiB · images=10 · wall=false |
| T041 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | WEBTOON (Tower of God Ep 0) loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 6167 ms | HTTP 200 · 2117ms · blocked=8 · heap=15.5MiB · images=35 · wall=false |
| T042 | **PASS** | MEDIUM | Public-Brave | Live Public Sites (Fortress) | YouTube Home loads cleanly under Fortress with 0 popups and 0 anti-adblock walls | 4910 ms | HTTP 200 · 818ms · blocked=5 · heap=31.4MiB · images=0 · wall=false |
| T043 | **FAIL** | CRITICAL | Android-Ink | CSP & Isolation | InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind | 646 ms | CSP must block eval(): expected true, got false |
| T044 | **PASS** | LOW | Android-Ink | Mobile Layout & Stability | Ink home has zero horizontal overflow across 320px/393px/740px viewports and zero page errors | 13 ms | Responsive at 320/393/740px · 0 page errors |
| T045 | **PASS** | HIGH | Android-WebView-JS | Packaged Shield (document_start) | Android packaged page.js + defuse.js + fortress.js block overlays, walls, iframe popups & reverse popunders on mobile viewport | 1011 ms | Mobile WebView document_start Shield passed: overlays, walls, iframe popups, reverse popunder & zero kill switches |
| T046 | **PASS** | MEDIUM | Android-WebView-JS | Progressive Chapter Reader | reader-overlay.js completes 22+ section full-chapter sweep, restores scroll, skips duplicates & cleans detached panels | 347 ms | 22 sections swept · 15 overlays · scroll=540px · 0 duplicates |
| T047 | **PASS** | HIGH | Android-JUnit | Kotlin Unit Tests | Gradle testDebugUnitTest passes all AdBlockEngine, FilterIndex, NetworkFilters & NavigationPolicy assertions | 9797 ms | 6 JUnit test(s) passed (actualAndroidDomainListsKeepSharedHostingAvailable, matchingRespectsHostBoundariesAndScope, malformedPanelIsRejected, malformedAndInvertedBoxesAreRejected, androidIndexRoundTripsEveryHostAndCosmeticRecord, fortressRedirectChainsAndPopunders) |
| T048 | **PASS** | CRITICAL | Android-Emulator | APK Installation & Launch | Install signed APK, cold-launch MainActivity, verify Ink v18 home initializes & measure baseline RAM | 12812 ms | Installed & launched · Ink Home PSS=147.8 MiB (app=77.5, renderer=70.2) |
| T049 | **FAIL** | CRITICAL | Android-Emulator | APK Security Boundaries | Live APK rejects javascript:, file:, http:, userinfo, and internal ink.mangapro.invalid intents without crash | 7256 ms | APK urlBar loaded forbidden URI (file URI): file:///etc/hosts: expected null, got {"attrs":{"index":"1","text":"file:///etc/hosts","resource-id":"","class":"android.widget.EditText","package":"com.mangapro.mobile","content-desc":"","checkable":"false","checked":"false","clickable":"true","enabled":"true","focusable":"true","focused":"false","scrollable":"false","long-clickable":"false","password":"false","selected":"false","bounds":"[170,680][869,746]"},"cx":520,"cy":713} |
| T050 | **PASS** | HIGH | Android-Emulator | APK Shield 3.0 Modes | Cycle Off, Standard, Pro, Fortress & per-site Pro compatibility in live APK Shield 3.0 dialog | 50766 ms | Verified live APK transitions: Off -> Std -> Pro -> Fort |
| T051 | **PASS** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load Wikipedia under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 19371 ms | Title="Wikipedia" · Before=194.8MiB -> After=190.3MiB (app=84.7, renderer=105.6) |
| T052 | **PASS** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load One Piece under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 19263 ms | Title="[#001] One Piece \| MANGA Plus" · Before=273.2MiB -> After=269.1MiB (app=85.5, renderer=183.6) |
| T053 | **FAIL** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load Tower of God under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 33553 ms | Expected WebView title containing "Tower of God", got "(untitled)" |
| T054 | **PASS** | CRITICAL | Android-Emulator | Crash & Runtime Stability | Zero crashes, FATAL EXCEPTIONs, or SecurityExceptions in emulator logcat | 119 ms | logcat -b crash clean (0 crashes) |
