# Manga Pro Shield 3.0 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-23T09:35:35.256Z
- **Suite Version:** 3.0.0-master-qa
- **Duration:** 156.33 s
- **Repository Commit:** `7046405` (uncommitted changes present)
- **Extension Version:** `n/a`
- **Host Platform:** win32 10.0.26300 (x64) · Node v26.2.0
- **Browsers Detected:** Chrome=yes · Brave=yes
- **Android APK:** 4.72 MiB · SHA-256 `676a783967311a65...`

---

## 1. Executive Scorecard

| Metric | Value |
| :--- | :--- |
| **Overall Verdict** | **FAIL** |
| **Total Checks** | 16 (16 executed, 0 skipped) |
| **Passed / Failed / Warned** | 12 PASS / 3 FAIL / 1 WARN |
| **Pass Rate (Executed)** | 75% |
| **Security & Isolation Score** | 50% (3/6 security checks passed) |
| **Failed by Severity** | CRITICAL: 2 · HIGH: 0 · MEDIUM: 1 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Android-Static | 3 | 0 | 1 | 0 | 4 |
| Android-Ink | 1 | 1 | 0 | 0 | 2 |
| Android-WebView-JS | 2 | 0 | 0 | 0 | 2 |
| Android-JUnit | 1 | 0 | 0 | 0 | 1 |
| Android-Emulator | 5 | 2 | 0 | 0 | 7 |

## 2. Filter & Artifact Fingerprints

- **Android Shield Assets:** 9.55 MiB total · pro=1,00,422, std=51,590, brave=16,898

## 4. Security, Script-Injection & Bypass Resilience Matrix

| Platform | Test Vector | Expected Behavior | Result | Evidence |
| :--- | :--- | :--- | :---: | :--- |
| Android-APK | Intent URI injection: javascript URI | Rejected before WebView.loadUrl() | **BLOCKED/PASS** | `javascript:void(0)` |

## 5. Performance & RAM Telemetry

### Android Emulator PSS Memory Profile

| Screen | Phase | App PSS (MiB) | WebView Renderer PSS (MiB) | Combined Total PSS (MiB) |
| :--- | :--- | ---: | ---: | ---: |
| Ink Home | Initial | 73.2 | 72.7 | **145.9** |
| Wikipedia | Initial | 89.5 | 111.4 | **200.9** |
| Wikipedia | After 6 swipes | 84.9 | 93.9 | **178.7** |
| One Piece | Initial | 93 | 179.5 | **272.5** |
| One Piece | After 6 swipes | 88.9 | 182 | **270.8** |
| Tower of God | Initial | 86.5 | 138.6 | **225** |
| Tower of God | After 6 swipes | 86.4 | 134.4 | **220.8** |

## 7. Failures, Warnings & Remediations

### Failures

- **[CRITICAL] T005 — Android-Ink / InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind**
  - Details: CSP must block eval(): expected true, got false
- **[CRITICAL] T011 — Android-Emulator / Live APK rejects javascript:, file:, http:, userinfo, and internal ink.mangapro.invalid intents without crash**
  - Details: APK urlBar loaded forbidden URI (file URI): file:///etc/hosts: expected null, got {"attrs":{"index":"1","text":"file:///etc/hosts","resource-id":"","class":"android.widget.EditText","package":"com.mangapro.mobile","content-desc":"","checkable":"false","checked":"false","clickable":"true","enabled":"true","focusable":"true","focused":"false","scrollable":"false","long-clickable":"false","password":"false","selected":"false","bounds":"[170,680][869,746]"},"cx":520,"cy":713}
  - Remediation: Verify loadInput() and shouldOverrideUrlLoading() in MainActivity.kt strictly enforce HTTPS + non-Ink host.
- **[MEDIUM] T015 — Android-Emulator / Load Tower of God under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM**
  - Details: Expected WebView title containing "Tower of God", got "(untitled)"

### Warnings

- **[Android-Kotlin]** InkEngine.kt does not override onRenderProcessGone

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **PASS** | CRITICAL | Android-Static | Permissions & Manifest | AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled | 1 ms | INTERNET-only · allowBackup=false · usesCleartextTraffic=false · 0 background components |
| T002 | **WARN** | CRITICAL | Android-Static | Security & Zero-Malware | Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks | 2 ms | 8 Kotlin files clean (zero malware/bridges) · 1 hardening warning(s): InkEngine.kt does not override onRenderProcessGone |
| T003 | **PASS** | HIGH | Android-Static | Filter Integrity | Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked | 41 ms | 16 shield assets (9.55 MiB) · pro=100422, std=51590, brave=16898 · synced with desktop |
| T004 | **PASS** | CRITICAL | Android-Static | Signed APK Integrity | Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest | 391 ms | 4.72 MiB · SHA-256 676a78396731 · 100% asset parity · apksigner OK (CN=Manga Pro Mobile) · apkanalyzer not found |
| T005 | **FAIL** | CRITICAL | Android-Ink | CSP & Isolation | InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind | 620 ms | CSP must block eval(): expected true, got false |
| T006 | **PASS** | LOW | Android-Ink | Mobile Layout & Stability | Ink home has zero horizontal overflow across 320px/393px/740px viewports and zero page errors | 32 ms | Responsive at 320/393/740px · 0 page errors |
| T007 | **PASS** | HIGH | Android-WebView-JS | Packaged Shield (document_start) | Android packaged page.js + defuse.js + fortress.js block overlays, walls, iframe popups & reverse popunders on mobile viewport | 1027 ms | Mobile WebView document_start Shield passed: overlays, walls, iframe popups, reverse popunder & zero kill switches |
| T008 | **PASS** | MEDIUM | Android-WebView-JS | Progressive Chapter Reader | reader-overlay.js completes 22+ section full-chapter sweep, restores scroll, skips duplicates & cleans detached panels | 352 ms | 22 sections swept · 15 overlays · scroll=540px · 0 duplicates |
| T009 | **PASS** | HIGH | Android-JUnit | Kotlin Unit Tests | Gradle testDebugUnitTest passes all AdBlockEngine, FilterIndex, NetworkFilters & NavigationPolicy assertions | 9338 ms | 6 JUnit test(s) passed (actualAndroidDomainListsKeepSharedHostingAvailable, matchingRespectsHostBoundariesAndScope, malformedPanelIsRejected, malformedAndInvertedBoxesAreRejected, androidIndexRoundTripsEveryHostAndCosmeticRecord, fortressRedirectChainsAndPopunders) |
| T010 | **PASS** | CRITICAL | Android-Emulator | APK Installation & Launch | Install signed APK, cold-launch MainActivity, verify Ink v18 home initializes & measure baseline RAM | 13885 ms | Installed & launched · Ink Home PSS=145.9 MiB (app=73.2, renderer=72.7) |
| T011 | **FAIL** | CRITICAL | Android-Emulator | APK Security Boundaries | Live APK rejects javascript:, file:, http:, userinfo, and internal ink.mangapro.invalid intents without crash | 7117 ms | APK urlBar loaded forbidden URI (file URI): file:///etc/hosts: expected null, got {"attrs":{"index":"1","text":"file:///etc/hosts","resource-id":"","class":"android.widget.EditText","package":"com.mangapro.mobile","content-desc":"","checkable":"false","checked":"false","clickable":"true","enabled":"true","focusable":"true","focused":"false","scrollable":"false","long-clickable":"false","password":"false","selected":"false","bounds":"[170,680][869,746]"},"cx":520,"cy":713} |
| T012 | **PASS** | HIGH | Android-Emulator | APK Shield 3.0 Modes | Cycle Off, Standard, Pro, Fortress & per-site Pro compatibility in live APK Shield 3.0 dialog | 50317 ms | Verified live APK transitions: Off -> Std -> Pro -> Fort |
| T013 | **PASS** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load Wikipedia under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 19118 ms | Title="Wikipedia" · Before=200.9MiB -> After=178.7MiB (app=84.9, renderer=93.9) |
| T014 | **PASS** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load One Piece under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 19154 ms | Title="[#001] One Piece \| MANGA Plus" · Before=272.5MiB -> After=270.8MiB (app=88.9, renderer=182) |
| T015 | **FAIL** | MEDIUM | Android-Emulator | Live APK Browsing & RAM | Load Tower of God under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM | 33448 ms | Expected WebView title containing "Tower of God", got "(untitled)" |
| T016 | **PASS** | CRITICAL | Android-Emulator | Crash & Runtime Stability | Zero crashes, FATAL EXCEPTIONs, or SecurityExceptions in emulator logcat | 130 ms | logcat -b crash clean (0 crashes) |
