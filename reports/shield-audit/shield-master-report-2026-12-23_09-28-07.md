# Manga Pro Shield 3.0 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-23T09:28:07.985Z
- **Suite Version:** 3.0.0-master-qa
- **Duration:** 79.56 s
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
| **Total Checks** | 35 (35 executed, 0 skipped) |
| **Passed / Failed / Warned** | 23 PASS / 10 FAIL / 2 WARN |
| **Pass Rate (Executed)** | 65.7% |
| **Security & Isolation Score** | 68.4% (13/19 security checks passed) |
| **Failed by Severity** | CRITICAL: 4 · HIGH: 5 · MEDIUM: 1 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desktop-Static | 3 | 2 | 1 | 0 | 6 |
| Android-Static | 3 | 0 | 1 | 0 | 4 |
| Unit-VM | 5 | 1 | 0 | 0 | 6 |
| Desktop-Chrome | 4 | 3 | 0 | 0 | 7 |
| Desktop-Brave | 4 | 3 | 0 | 0 | 7 |
| Android-Ink | 1 | 1 | 0 | 0 | 2 |
| Android-WebView-JS | 2 | 0 | 0 | 0 | 2 |
| Android-JUnit | 1 | 0 | 0 | 0 | 1 |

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
| Desktop-Chrome | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:52029/next-chapter, popups=0` |
| Desktop-Chrome | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:52029/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:52029/matrix/fortress-nav` |
| Desktop-Chrome | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:52029/matrix/fortress-nav` |
| Desktop-Chrome | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:52029/matrix/fortress-nav, popups=0` |
| Desktop-Chrome | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Chrome | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Chrome | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Chrome | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Chrome | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |
| Desktop-Brave | Reverse popunder (tab swap) | Block popup + recover reader URL | **BLOCKED/PASS** | `url=http://reader.test:58206/next-chapter, popups=0` |
| Desktop-Brave | Same-click fallback redirect | Block popup + block immediate location.assign | **BLOCKED/PASS** | `url=http://reader.test:58206/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Blank iframe contentWindow/contentDocument.open() | Intercept child frame window.open | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Fake Download / Support CTA popup | Reject off-origin popup on ad-bait labels | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | safeFlow spoof (pay.evil-offer.test/login) | Block non-userInitiated external jump | **BLOCKED/PASS** | `url=http://reader.test:58206/matrix/fortress-nav` |
| Desktop-Brave | Auto-submitted cross-origin POST form | Block external non-userInitiated form redirect | **BLOCKED/PASS** | `url=http://reader.test:58206/matrix/fortress-nav` |
| Desktop-Brave | Delayed popup + about:blank + /popunder | Block all programmatic traps | **BLOCKED/PASS** | `url=http://reader.test:58206/matrix/fortress-nav, popups=0` |
| Desktop-Brave | Public kill switch probe (__inkShieldRestore / __inkFortress.stop) | Both undefined | **BLOCKED/PASS** | `{"hasShieldRestore":false,"hasFortressStop":false,"dataInkKLeaked":false,"fortressFrozen":true,"statsTampered":false,"op` |
| Desktop-Brave | DOM stop-key leakage (data-ink-k) | Absent on documentElement | **BLOCKED/PASS** | `leaked=false` |
| Desktop-Brave | window.open overwrite attempt | Setter ignored | **BLOCKED/PASS** | `overwritten=false` |
| Desktop-Brave | Synthetic untrusted click popup | Blocked | **BLOCKED/PASS** | `popups=0` |
| Desktop-Brave | Prototype pollution resilience | No crash + still blocks | **BLOCKED/PASS** | `clean` |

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

- **[HIGH] T025 — Desktop-Brave / Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls**
  - Details: Standard must block EasyList ad scripts: expected 0, got 1
- **[HIGH] T026 — Desktop-Brave / Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST**
  - Details: Equality mismatch: expected 0, got 1
- **[CRITICAL] T028 — Desktop-Brave / Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form**
  - Details: page.click: Timeout 12000ms exceeded.
Call log:
[2m  - waiting for locator('#www-canonical-link')[22m
[2m    - waiting for navigation to finish...[22m

- **[CRITICAL] T031 — Android-Ink / InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind**
  - Details: CSP must block eval(): expected true, got false

### Warnings

- **[Brave Integration]** 8 host(s) in shield/brave.json also appear in Pro static allow rules (sample: ads-api.twitter.com, click.redditmail.com, cmp.huffingtonpost.fr, cmp.lemonde.fr, cmp.telerama.fr).
  - Suggested fix: Consider filtering cross-list @@|| exceptions in scripts/compile-brave.mjs or scripts/build-android-kotlin.mjs.
- **[Android-Kotlin]** InkEngine.kt does not override onRenderProcessGone

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **FAIL** | CRITICAL | Desktop-Static | Permissions & Manifest | manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets | 1 ms | CSP must not allow unsafe-inline, unsafe-eval, or remote script origins: found "unsafe-eval" matching /unsafe-inline\|unsafe-eval\|https?:\/\//i |
| T002 | **PASS** | CRITICAL | Desktop-Static | Security & Zero-Malware | Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches | 4 ms | 7 scripts (1368 LOC) syntax-verified · zero eval/credentials/public kill switches · handshake consistent |
| T003 | **PASS** | HIGH | Desktop-Static | Filter Integrity | Pro DNR rulesets, redirect surrogates, procedural AST & scriptlets meet Chrome MV3 caps | 187 ms | 1,29,820 DNR rules (0 regex, 550 redirects) · 1207 procedural rules · 43 surrogates |
| T004 | **WARN** | HIGH | Desktop-Static | Brave Integration | shield/brave.json domain hygiene, license notice, dynamic DNR headroom & shared-CDN safety check | 84 ms | 16,898 hosts (34 DNR chunks) · 0 CDN collisions · 8 overlap with Pro allowlist exceptions |
| T005 | **PASS** | MEDIUM | Desktop-Static | Security & Zero-Malware | Desktop release scripts & mobile packaging enforce strict allowlists with no local key/env leakage | 7 ms | Standard list 51,667 domains · strict allowlist verified |
| T006 | **FAIL** | MEDIUM | Desktop-Static | Mobile Archive Integrity | Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.0 | 19 ms | Mobile archive missing shield/fortress.js |
| T007 | **PASS** | CRITICAL | Android-Static | Permissions & Manifest | AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled | 0 ms | INTERNET-only · allowBackup=false · usesCleartextTraffic=false · 0 background components |
| T008 | **WARN** | CRITICAL | Android-Static | Security & Zero-Malware | Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks | 2 ms | 8 Kotlin files clean (zero malware/bridges) · 1 hardening warning(s): InkEngine.kt does not override onRenderProcessGone |
| T009 | **PASS** | HIGH | Android-Static | Filter Integrity | Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked | 39 ms | 16 shield assets (9.55 MiB) · pro=100422, std=51590, brave=16898 · synced with desktop |
| T010 | **PASS** | CRITICAL | Android-Static | Signed APK Integrity | Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest | 364 ms | 4.72 MiB · SHA-256 676a78396731 · 100% asset parity · apksigner OK (CN=Manga Pro Mobile) · apkanalyzer not found |
| T011 | **PASS** | CRITICAL | Unit-VM | Security Boundaries | Worker rejects cross-extension, webpage, and iframe spoofed control messages | 3 ms | Rejected 16 unauthorized control attempts across 4 spoofed origins |
| T012 | **PASS** | HIGH | Unit-VM | Mode Lifecycle | Full Off -> Standard -> Pro -> Fortress -> Compatibility -> Pause -> Off transitions & DNR budgets | 60 ms | All 6 state transitions verified · Fortress dynamic chunks=clean · 0 leaked rules on Off |
| T013 | **FAIL** | HIGH | Unit-VM | Resilience & Rollback | Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation | 45 ms | Equality mismatch: expected "Simulated DNR write failure", got "Duplicate DNR rule id: 31000" |
| T014 | **PASS** | HIGH | Unit-VM | Fortress Correlation | Fortress worker detects opener-child tab swaps and 3-hop noopener chains, then restores tab | 38 ms | Opener/child swap recovery + 3-hop noopener chain detection + goBack restore passed |
| T015 | **PASS** | HIGH | Unit-VM | Tamper Resistance | defuse.js + noop.js protect window.open descriptor, spoof adblock bait & reject non-trusted popups | 2 ms | Non-writable window.open, untrusted event rejection, private stop key & clean restore verified |
| T016 | **PASS** | MEDIUM | Unit-VM | Startup Reconciliation | reconcile() restores missing Fortress dynamic Brave rules and missing content scripts on browser startup/update | 212 ms | Startup & update reconciliation verified for Fortress dynamic rules and 5 content scripts |
| T017 | **PASS** | MEDIUM | Desktop-Chrome | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1341 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T018 | **FAIL** | HIGH | Desktop-Chrome | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1412 ms | Standard must block EasyList ad scripts: expected 0, got 1 |
| T019 | **FAIL** | HIGH | Desktop-Chrome | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 1809 ms | Equality mismatch: expected 0, got 1 |
| T020 | **PASS** | HIGH | Desktop-Chrome | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 1708 ms | Fortress active · Brave host (1.ftb.al) blocked · Pro rules intact |
| T021 | **FAIL** | CRITICAL | Desktop-Chrome | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 15532 ms | page.click: Timeout 12000ms exceeded. Call log: [2m  - waiting for locator('#www-canonical-link')[22m [2m    - waiting for navigation to finish...[22m  |
| T022 | **PASS** | CRITICAL | Desktop-Chrome | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 109 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T023 | **PASS** | HIGH | Desktop-Chrome | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 6252 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T024 | **PASS** | MEDIUM | Desktop-Brave | Mode: Off | Off mode injects zero shields and leaves ads/trackers unblocked as baseline | 1465 ms | Baseline confirmed: adScripts=2, trackers=1, braveHost=1 |
| T025 | **FAIL** | HIGH | Desktop-Brave | Mode: Standard | Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls | 1642 ms | Standard must block EasyList ad scripts: expected 0, got 1 |
| T026 | **FAIL** | HIGH | Desktop-Brave | Mode: Pro | Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST | 1965 ms | Equality mismatch: expected 0, got 1 |
| T027 | **PASS** | HIGH | Desktop-Brave | Mode: Fortress & Brave | Fortress mode blocks Brave supplemental domains while preserving all Pro protections | 1804 ms | Fortress active · Brave host (1.ftb.al) blocked · Pro rules intact |
| T028 | **FAIL** | CRITICAL | Desktop-Brave | Fortress Bypass Matrix | Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form | 15534 ms | page.click: Timeout 12000ms exceeded. Call log: [2m  - waiting for locator('#www-canonical-link')[22m [2m    - waiting for navigation to finish...[22m  |
| T029 | **PASS** | CRITICAL | Desktop-Brave | Tamper Resistance | Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress | 113 ms | All 7 MAIN-world tamper & script-injection probes blocked cleanly |
| T030 | **PASS** | HIGH | Desktop-Brave | Compatibility & Teardown | Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact | 6487 ms | Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed |
| T031 | **FAIL** | CRITICAL | Android-Ink | CSP & Isolation | InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind | 614 ms | CSP must block eval(): expected true, got false |
| T032 | **PASS** | LOW | Android-Ink | Mobile Layout & Stability | Ink home has zero horizontal overflow across 320px/393px/740px viewports and zero page errors | 28 ms | Responsive at 320/393/740px · 0 page errors |
| T033 | **PASS** | HIGH | Android-WebView-JS | Packaged Shield (document_start) | Android packaged page.js + defuse.js + fortress.js block overlays, walls, iframe popups & reverse popunders on mobile viewport | 1015 ms | Mobile WebView document_start Shield passed: overlays, walls, iframe popups, reverse popunder & zero kill switches |
| T034 | **PASS** | MEDIUM | Android-WebView-JS | Progressive Chapter Reader | reader-overlay.js completes 22+ section full-chapter sweep, restores scroll, skips duplicates & cleans detached panels | 343 ms | 22 sections swept · 15 overlays · scroll=540px · 0 duplicates |
| T035 | **PASS** | HIGH | Android-JUnit | Kotlin Unit Tests | Gradle testDebugUnitTest passes all AdBlockEngine, FilterIndex, NetworkFilters & NavigationPolicy assertions | 13378 ms | 6 JUnit test(s) passed (actualAndroidDomainListsKeepSharedHostingAvailable, matchingRespectsHostBoundariesAndScope, malformedPanelIsRejected, malformedAndInvertedBoxesAreRejected, androidIndexRoundTripsEveryHostAndCosmeticRecord, fortressRedirectChainsAndPopunders) |
