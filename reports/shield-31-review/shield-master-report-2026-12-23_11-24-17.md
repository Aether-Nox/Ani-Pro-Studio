# Manga Pro Shield 3.1 — Master Security, Ad-Blocking & Platform QA Report

- **Generated:** 2026-12-23T11:24:17.782Z
- **Suite Version:** 3.1.0-master-qa
- **Duration:** 1.63 s
- **Repository Commit:** `a48fd49` (uncommitted changes present)
- **Extension Version:** `18.2.6`
- **Host Platform:** win32 10.0.26300 (x64) · Node v26.2.0
- **Browsers Detected:** Chrome=yes · Brave=yes
- **Android APK:** 4.95 MiB · SHA-256 `c2d137431aab3cc4...`

---

## 1. Executive Scorecard

| Metric | Value |
| :--- | :--- |
| **Overall Verdict** | **FAIL** |
| **Total Checks** | 16 (16 executed, 0 skipped) |
| **Passed / Failed / Warned** | 14 PASS / 2 FAIL / 0 WARN |
| **Pass Rate (Executed)** | 87.5% |
| **Security & Isolation Score** | 83.3% (10/12 security checks passed) |
| **Failed by Severity** | CRITICAL: 2 · HIGH: 0 · MEDIUM: 0 · LOW: 0 |

### Breakdown by Test Suite

| Suite | Pass | Fail | Warn | Skip | Total |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desktop-Static | 5 | 1 | 0 | 0 | 6 |
| Android-Static | 3 | 1 | 0 | 0 | 4 |
| Unit-VM | 6 | 0 | 0 | 0 | 6 |

## 2. Filter & Artifact Fingerprints

- **Pro Static Rulesets (2026-12-22):** 1,29,820 DNR rules (0 regex, 550 redirects, 4236 allow rules)
- **Pro Cosmetics & Scriptlets:** 31,254 cosmetic domains · 1,207 procedural rules (926 domains) · 13,589 scriptlet domains · 43 surrogates
- **Standard List:** 51,667 EasyList domains
- **Brave Supplemental Index:** 16,890 hosts (34 dynamic DNR chunks) · pinned SHA `2089b8aaa649` · cross-list exception overlap: 0
- **Android Shield Assets:** 8.42 MiB total · pro=1,00,422, std=51,590, brave=16,890

## 7. Failures, Warnings & Remediations

### Failures

- **[CRITICAL] T002 — Desktop-Static / Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches**
  - Details: Forbidden innerHTML assignment in shield/center.js: found "innerHTML=" matching /innerHTML\s*=/
  - Remediation: Remove dynamic code execution, remote URLs, or exposed window kill switches from shield/*.js.
- **[CRITICAL] T010 — Android-Static / Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest**
  - Details: APK assets out of sync with source (2): STALE assets/ink/adapter.js, STALE assets/ink/center.js: expected 0, got 2
  - Remediation: Rebuild signed APK via ./scripts/package-android.ps1 so APK assets match current shield/*.js.

## 8. Full Test Execution Log

| ID | Status | Severity | Suite | Category | Test | Time | Details |
| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |
| T001 | **PASS** | CRITICAL | Desktop-Static | Permissions & Manifest | manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets | 1 ms | v18.2.6 · 6 permissions · 4 disabled-by-default rulesets · strict CSP |
| T002 | **FAIL** | CRITICAL | Desktop-Static | Security & Zero-Malware | Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches | 7 ms | Forbidden innerHTML assignment in shield/center.js: found "innerHTML=" matching /innerHTML\s*=/ |
| T003 | **PASS** | HIGH | Desktop-Static | Filter Integrity | Pro DNR rulesets, redirect surrogates, procedural AST & scriptlets meet Chrome MV3 caps | 370 ms | 1,29,820 DNR rules (0 regex, 550 redirects) · 1207 procedural rules · 43 surrogates |
| T004 | **PASS** | HIGH | Desktop-Static | Brave Integration | shield/brave.json domain hygiene, license notice, dynamic DNR headroom & shared-CDN safety check | 136 ms | 16,890 hosts (34 DNR chunks) · pinned SHA 2089b8aaa6 · 0 CDN collisions |
| T005 | **PASS** | MEDIUM | Desktop-Static | Security & Zero-Malware | Desktop release scripts & mobile packaging enforce strict allowlists with no local key/env leakage | 7 ms | Standard list 51,667 domains · strict allowlist verified |
| T006 | **PASS** | MEDIUM | Desktop-Static | Mobile Archive Integrity | Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.1 | 59 ms | Mobile ZIP 7.90 MiB · 0 AI models · CRX3 verified |
| T007 | **PASS** | CRITICAL | Android-Static | Permissions & Manifest | AndroidManifest.xml requests ONLY android.permission.INTERNET with allowBackup=false and cleartext disabled | 1 ms | INTERNET-only · allowBackup=false · usesCleartextTraffic=false · 0 background components |
| T008 | **PASS** | CRITICAL | Android-Static | Security & Zero-Malware | Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks | 8 ms | 10 Kotlin files clean · zero bridges/malware · document_start + onRenderProcessGone + Keystore GCM verified |
| T009 | **PASS** | HIGH | Android-Static | Filter Integrity | Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked | 72 ms | 16 shield assets (8.42 MiB) · pro=100422, std=51590, brave=16890 · synced with desktop |
| T010 | **FAIL** | CRITICAL | Android-Static | Signed APK Integrity | Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET-only manifest | 252 ms | APK assets out of sync with source (2): STALE assets/ink/adapter.js, STALE assets/ink/center.js: expected 0, got 2 |
| T011 | **PASS** | CRITICAL | Unit-VM | Security Boundaries | Worker rejects cross-extension, webpage, and iframe spoofed control messages | 3 ms | Rejected 16 unauthorized control attempts across 4 spoofed origins |
| T012 | **PASS** | HIGH | Unit-VM | Mode Lifecycle | Full Off -> Standard -> Pro -> Fortress -> Compatibility -> Pause -> Off transitions & DNR budgets | 134 ms | All 6 state transitions verified · Fortress dynamic chunks=clean · 0 leaked rules on Off |
| T013 | **PASS** | HIGH | Unit-VM | Resilience & Rollback | Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation | 181 ms | Quota degradation, partial list health, transactional rollback & permission revocation all passed |
| T014 | **PASS** | HIGH | Unit-VM | Fortress Correlation | Fortress worker detects opener-child tab swaps and 3-hop noopener chains, then restores tab | 113 ms | Opener/child swap recovery + 3-hop noopener chain detection + goBack restore passed |
| T015 | **PASS** | HIGH | Unit-VM | Tamper Resistance | defuse.js + noop.js protect window.open descriptor, spoof adblock bait & reject non-trusted popups | 8 ms | Non-writable window.open, untrusted event rejection, private stop key & clean restore verified |
| T016 | **PASS** | MEDIUM | Unit-VM | Startup Reconciliation | reconcile() restores missing Fortress dynamic Brave rules and missing content scripts on browser startup/update | 272 ms | Startup & update reconciliation verified for Fortress dynamic rules and 5 content scripts |
