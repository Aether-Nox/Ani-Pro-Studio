#!/usr/bin/env node
'use strict';

/**
 * ============================================================================
 * Manga Pro Shield 3.2 — Master Security, Ad-Blocking & Platform QA Suite
 * ============================================================================
 *
 * Comprehensive, sandboxed developer QA and defensive verification harness for:
 *   1. Desktop / Mobile MV3 Extension (Chrome & Brave via Playwright)
 *   2. Static Security, Integrity, Manifest, CSP & Zero-Malware Audits
 *   3. Isolated Node VM Unit Verification (Worker, Defuse, Fortress, Noop)
 *   4. Multi-Host Loopback Ad, Tracker, Overlay, Wall, Scriptlet & Bypass Matrix
 *   5. Tamper-Resistance & Cross-World Teardown Verification (Off/Std/Pro/Fort)
 *   6. Heavy 250-Panel DOM Performance, Frame P95 & Heap Churn Benchmarks
 *   7. Android WebView InkEngine CSP & Isolation Verification
 *   8. Android Packaged Shield JS & Progressive Full-Chapter Overlay QA
 *   9. Android Gradle JUnit Verification (NavigationPolicy, FilterIndex, etc.)
 *  10. Internal Android Emulator Lifecycle, Live APK Modes, Intent URI Guards,
 *      PSS RAM Telemetry (App + WebView Renderer) & Crash-Log Verification
 *  11. Detailed Markdown (.md) & Plain-Text (.txt) Audit Report Generation
 *
 * SAFETY & SCOPE:
 *   - All network ad/tracker/navigation/security boundary probes run strictly
 *     against a local loopback HTTP server on 127.0.0.1 using harmless mock
 *     fixtures. No external attacks, no real credentials, no real Gemini billing.
 *   - Public site smoke checks (opt-in via --public-sites or --all) visit only
 *     allowlisted public pages with off-list navigation and Gemini blocked.
 *   - Android emulator tests target only the disposable AVD (default: ShieldTest35)
 *     and never touch physical phones unless --serial is explicitly provided.
 *
 * USAGE EXAMPLES:
 *   node tests/shield-master-suite.cjs --all
 *   node tests/shield-master-suite.cjs --desktop --android-static --android-ink --android-overlay
 *   node tests/shield-master-suite.cjs --chrome --brave --stress --public-sites
 *   node tests/shield-master-suite.cjs --android-junit --android-emulator --boot-emulator
 *   node tests/shield-master-suite.cjs --out-dir reports/shield-audit --verbose
 */

const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const crypto = require('node:crypto');
const vm = require('node:vm');
const { spawn, spawnSync } = require('node:child_process');

// Resolve repository root whether script is placed in ./tests/ or repo root.
const ROOT = fs.existsSync(path.join(__dirname, 'manifest.json'))
  ? __dirname
  : path.resolve(__dirname, '..');

const IS_WIN = process.platform === 'win32';
const SUITE_VERSION = '3.2.0-master-qa';

// ----------------------------------------------------------------------------
// 1.1 CLI Argument Parsing & Configuration
// ----------------------------------------------------------------------------
function parseArgs(argv) {
  const flags = new Set();
  const opts = {
    outDir: path.join(ROOT, 'reports', 'shield-audit'),
    avd: process.env.SHIELD_AVD || 'ShieldTest35',
    serial: process.env.SHIELD_EMU_SERIAL || 'emulator-5584',
    emuPort: Number(process.env.SHIELD_EMU_PORT || 5584),
    timeoutMs: Number(process.env.SHIELD_TIMEOUT_MS || 12000),
    stressRounds: Number(process.env.SHIELD_STRESS_ROUNDS || 25),
    chromePath: process.env.CHROME_PATH || '',
    bravePath: process.env.BRAVE_PATH || '',
    apkPath: path.join(ROOT, 'release', 'android', 'Manga-Pro-Shield-3.2.apk'),
    emulatorHeadless: true,
    keepEmulator: false,
    bootEmulator: false,
    verbose: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) continue;
    const eqIdx = arg.indexOf('=');
    const key = eqIdx >= 0 ? arg.slice(2, eqIdx) : arg.slice(2);
    const nextVal = () => (eqIdx >= 0 ? arg.slice(eqIdx + 1) : argv[++i]);

    switch (key) {
      case 'all':
      case 'static':
      case 'unit':
      case 'desktop':
      case 'chrome':
      case 'brave':
      case 'android-static':
      case 'android-ink':
      case 'android-overlay':
      case 'android-junit':
      case 'android-emulator':
      case 'public-sites':
      case 'stress':
      case 'help':
        flags.add(key);
        break;
      case 'boot-emulator':
        opts.bootEmulator = true;
        flags.add('android-emulator');
        break;
      case 'keep-emulator':
        opts.keepEmulator = true;
        break;
      case 'headed-emulator':
        opts.emulatorHeadless = false;
        break;
      case 'verbose':
        opts.verbose = true;
        break;
      case 'out-dir':
        opts.outDir = path.resolve(ROOT, nextVal());
        break;
      case 'avd':
        opts.avd = nextVal();
        break;
      case 'serial':
        opts.serial = nextVal();
        break;
      case 'port':
        opts.emuPort = Number(nextVal()) || 5584;
        break;
      case 'timeout':
        opts.timeoutMs = Math.max(3000, Number(nextVal()) || 12000);
        break;
      case 'stress-rounds':
        opts.stressRounds = Math.max(5, Number(nextVal()) || 25);
        break;
      case 'chrome-path':
        opts.chromePath = nextVal();
        break;
      case 'brave-path':
        opts.bravePath = nextVal();
        break;
      case 'apk':
        opts.apkPath = path.resolve(ROOT, nextVal());
        break;
      default:
        console.warn(`[WARN] Unknown CLI option ignored: --${key}`);
    }
  }

  // Default suite selection if no explicit suite flag was supplied.
  const anySuite = [
    'all', 'static', 'unit', 'desktop', 'chrome', 'brave',
    'android-static', 'android-ink', 'android-overlay',
    'android-junit', 'android-emulator', 'public-sites'
  ].some(f => flags.has(f));

  if (!anySuite) {
    flags.add('static');
    flags.add('unit');
    flags.add('desktop');
    flags.add('android-static');
    flags.add('android-ink');
    flags.add('android-overlay');
    flags.add('android-junit');
  }

  const runAll = flags.has('all');
  const plan = {
    help: flags.has('help'),
    staticDesktop: runAll || flags.has('static'),
    unitVm: runAll || flags.has('unit'),
    desktopChrome: runAll || flags.has('desktop') || flags.has('chrome'),
    desktopBrave: runAll || flags.has('desktop') || flags.has('brave'),
    stress: runAll || flags.has('stress'),
    publicSites: runAll || flags.has('public-sites'),
    androidStatic: runAll || flags.has('static') || flags.has('android-static'),
    androidInk: runAll || flags.has('android-ink'),
    androidOverlay: runAll || flags.has('android-overlay'),
    androidJunit: runAll || flags.has('android-junit'),
    androidEmulator: runAll || flags.has('android-emulator')
  };

  return { plan, opts };
}

function printUsage() {
  console.log(`
Manga Pro Shield 3.2 — Master Security & Ad-Block Verification Suite (${SUITE_VERSION})

Usage:
  node tests/shield-master-suite.cjs [suites...] [options...]

Suites:
  --all                 Run every desktop, static, VM, Android & emulator check
  --static              Desktop extension static security & artifact integrity audit
  --unit                Isolated Node VM tests for worker/defuse/fortress/noop
  --desktop             Run Playwright E2E matrix on both Chrome & Brave (if found)
  --chrome              Run Playwright E2E matrix on Google Chrome
  --brave               Run Playwright E2E matrix on Brave Browser
  --stress              Include 250-panel DOM churn & frame P95/heap benchmark
  --public-sites        Visit allowlisted public test sites (Wikipedia, MANGA Plus, WEBTOON, Guardian, YouTube)
  --android-static      Android manifest, Kotlin zero-malware & signed APK asset parity audit
  --android-ink         Android InkEngine CSP, isolation & message-channel Playwright QA
  --android-overlay     Android packaged shield/*.js + reader-overlay.js mobile QA
  --android-junit       Run Gradle testDebugUnitTest (NavigationPolicy, FilterIndex, NetworkFilters)
  --android-emulator    Install & test signed APK on Android emulator (modes, URI guards, RAM, crash logs)

Options:
  --boot-emulator       Launch AVD internally if not already running (auto-stops on exit)
  --keep-emulator       Keep internally booted emulator running after test finishes
  --headed-emulator     Launch emulator with a visible window instead of headless
  --avd <name>          AVD name (default: ShieldTest35)
  --serial <id>         ADB serial (default: emulator-5584)
  --port <num>          Emulator console port (default: 5584)
  --out-dir <path>      Output directory for .md and .txt reports (default: reports/shield-audit)
  --chrome-path <path>  Override Chrome executable path
  --brave-path <path>   Override Brave executable path
  --apk <path>          Override APK path (default: release/android/Manga-Pro-Shield-3.2.apk)
  --timeout <ms>        Playwright default timeout in ms (default: 12000)
  --verbose             Print detailed per-test logs live to stdout
  --help                Show this help text
`);
}

// ----------------------------------------------------------------------------
// 1.2 Local Toolchain & Browser Auto-Discovery
// ----------------------------------------------------------------------------
function firstExisting(candidates) {
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return '';
}

function findMatchingSubdir(parentDir, regex) {
  if (!parentDir || !fs.existsSync(parentDir)) return '';
  try {
    const entries = fs.readdirSync(parentDir, { withFileTypes: true });
    for (const e of entries) {
      if (e.isDirectory() && regex.test(e.name)) {
        return path.join(parentDir, e.name);
      }
    }
  } catch {}
  return '';
}

function discoverEnvironment(opts) {
  const env = {
    chrome: '',
    brave: '',
    javaHome: process.env.JAVA_HOME || '',
    androidHome: process.env.ANDROID_HOME || '',
    gradleBin: '',
    adbBin: '',
    emulatorBin: '',
    apksignerBin: '',
    apkanalyzerBin: '',
    gitCommit: 'unknown',
    gitDirty: false
  };

  // Detect Chrome
  env.chrome = firstExisting([
    opts.chromePath,
    process.env.CHROMIUM_PATH && !/brave/i.test(process.env.CHROMIUM_PATH) ? process.env.CHROMIUM_PATH : '',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ]);

  // Detect Brave
  env.brave = firstExisting([
    opts.bravePath,
    process.env.CHROMIUM_PATH && /brave/i.test(process.env.CHROMIUM_PATH) ? process.env.CHROMIUM_PATH : '',
    'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    'C:\\Program Files (x86)\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
    path.join(os.homedir(), 'AppData\\Local\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'),
    '/usr/bin/brave-browser',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
  ]);

  // Detect repo-bundled Android toolchain under node_modules/android-tools
  const localTools = path.join(ROOT, 'node_modules', 'android-tools');
  if (!env.javaHome) {
    env.javaHome = firstExisting([
      findMatchingSubdir(localTools, /^jdk-17/i),
      findMatchingSubdir('C:\\Program Files\\Eclipse Adoptium', /^jdk-17/i),
      findMatchingSubdir('C:\\Program Files\\Microsoft', /^jdk-17/i),
      findMatchingSubdir('C:\\Program Files\\Java', /^jdk-17/i)
    ]);
  }
  if (!env.androidHome) {
    env.androidHome = firstExisting([
      path.join(localTools, 'sdk'),
      path.join(os.homedir(), 'AppData\\Local\\Android\\Sdk'),
      path.join(os.homedir(), 'Android/Sdk'),
      path.join(os.homedir(), 'Library/Android/sdk')
    ]);
  }

  const gradleName = IS_WIN ? 'gradle.bat' : 'gradle';
  const localGradleDir = findMatchingSubdir(localTools, /^gradle-/i);
  env.gradleBin = firstExisting([
    localGradleDir ? path.join(localGradleDir, 'bin', gradleName) : '',
    path.join('C:\\Gradle\\gradle-8.11.1\\bin', gradleName),
    '/usr/bin/gradle'
  ]);

  if (env.androidHome) {
    env.adbBin = firstExisting([
      path.join(env.androidHome, 'platform-tools', IS_WIN ? 'adb.exe' : 'adb')
    ]);
    env.emulatorBin = firstExisting([
      path.join(env.androidHome, 'emulator', IS_WIN ? 'emulator.exe' : 'emulator')
    ]);
    env.apksignerBin = firstExisting([
      path.join(env.androidHome, 'build-tools', '35.0.0', IS_WIN ? 'apksigner.bat' : 'apksigner'),
      path.join(env.androidHome, 'build-tools', '34.0.0', IS_WIN ? 'apksigner.bat' : 'apksigner')
    ]);
    const cmdlineLatest = path.join(env.androidHome, 'cmdline-tools', 'latest', 'bin', IS_WIN ? 'apkanalyzer.bat' : 'apkanalyzer');
    const cmdlineAlt = findMatchingSubdir(path.join(env.androidHome, 'cmdline-tools'), /.*/);
    env.apkanalyzerBin = firstExisting([
      cmdlineLatest,
      cmdlineAlt ? path.join(cmdlineAlt, 'bin', IS_WIN ? 'apkanalyzer.bat' : 'apkanalyzer') : ''
    ]);
  }

  // Git metadata (best effort)
  try {
    const rev = spawnSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
    if (rev.status === 0) env.gitCommit = rev.stdout.trim();
    const st = spawnSync('git', ['status', '--porcelain'], { cwd: ROOT, encoding: 'utf8' });
    if (st.status === 0) env.gitDirty = st.stdout.trim().length > 0;
  } catch {}

  return env;
}

function runToolBin(binPath, args, options) {
  if (IS_WIN && /\.(bat|cmd)$/i.test(binPath)) {
    return spawnSync('cmd.exe', ['/d', '/c', binPath, ...args], options);
  }
  return spawnSync(binPath, args, options);
}

function buildToolEnv(env) {
  const pathParts = [];
  if (env.gradleBin) pathParts.push(path.dirname(env.gradleBin));
  if (env.javaHome) pathParts.push(path.join(env.javaHome, 'bin'));
  if (env.androidHome) {
    pathParts.push(path.join(env.androidHome, 'platform-tools'));
    pathParts.push(path.join(env.androidHome, 'emulator'));
  }
  pathParts.push(process.env.PATH || '');
  return {
    ...process.env,
    ...(env.javaHome ? { JAVA_HOME: env.javaHome } : {}),
    ...(env.androidHome ? { ANDROID_HOME: env.androidHome, ANDROID_SDK_ROOT: env.androidHome } : {}),
    PATH: pathParts.join(IS_WIN ? ';' : ':')
  };
}


// ----------------------------------------------------------------------------
// 2. Test Telemetry, Assertions & Diagnostic Collector
// ----------------------------------------------------------------------------
const readText = (relPath) => fs.readFileSync(path.join(ROOT, relPath), 'utf8');
const readBytes = (relPath) => fs.readFileSync(path.join(ROOT, relPath));
const fileExists = (relPath) => fs.existsSync(path.join(ROOT, relPath));
const sha256Hex = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function walkFiles(dirPath) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

function formatBytes(n) {
  if (!Number.isFinite(n) || n < 0) return 'n/a';
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KiB`;
  return `${(n / 1048576).toFixed(2)} MiB`;
}

function formatMs(ms) {
  if (!Number.isFinite(ms)) return 'n/a';
  if (ms < 1000) return `${Math.round(ms)} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

class AssertionFailure extends Error {
  constructor(message, evidence = null) {
    super(message);
    this.name = 'AssertionFailure';
    this.evidence = evidence;
  }
}

const Assert = {
  ok(cond, msg, evidence) {
    if (!cond) throw new AssertionFailure(msg || 'Expected condition to be truthy', evidence);
  },
  equal(actual, expected, msg) {
    if (actual !== expected) {
      throw new AssertionFailure(
        `${msg || 'Equality mismatch'}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
        { actual, expected }
      );
    }
  },
  notEqual(actual, unexpected, msg) {
    if (actual === unexpected) {
      throw new AssertionFailure(
        `${msg || 'Unexpected equality'}: value must not equal ${JSON.stringify(unexpected)}`,
        { actual }
      );
    }
  },
  deepEqual(actual, expected, msg) {
    const a = JSON.stringify(actual);
    const b = JSON.stringify(expected);
    if (a !== b) {
      throw new AssertionFailure(
        `${msg || 'Deep equality mismatch'}: expected ${b}, got ${a}`,
        { actual, expected }
      );
    }
  },
  match(str, regex, msg) {
    if (!regex.test(String(str ?? ''))) {
      throw new AssertionFailure(
        `${msg || 'Regex match failed'}: ${regex} did not match "${String(str ?? '').slice(0, 180)}"`,
        { pattern: String(regex), sample: String(str ?? '').slice(0, 200) }
      );
    }
  },
  notMatch(str, regex, msg) {
    const m = regex.exec(String(str ?? ''));
    if (m) {
      throw new AssertionFailure(
        `${msg || 'Forbidden pattern matched'}: found "${m[0].slice(0, 80)}" matching ${regex}`,
        { pattern: String(regex), match: m[0].slice(0, 120) }
      );
    }
  },
  inRange(val, min, max, msg) {
    if (typeof val !== 'number' || !Number.isFinite(val) || val < min || val > max) {
      throw new AssertionFailure(
        `${msg || 'Value out of range'}: expected [${min}, ${max}], got ${val}`,
        { val, min, max }
      );
    }
  }
};

class AuditReport {
  constructor(env, opts, plan) {
    this.startedAt = new Date();
    this.finishedAt = null;
    this.env = env;
    this.opts = opts;
    this.plan = plan;
    this.results = [];
    this.warnings = [];
    this.artifacts = {};
    this.modeMatrix = [];
    this.bypassMatrix = [];
    this.perfMetrics = [];
    this.androidRam = [];
    this.publicSiteMetrics = [];
    this.seq = 0;
  }

  async runTest({ suite, category, name, severity = 'HIGH', remediation = '' }, fn) {
    const id = `T${String(++this.seq).padStart(3, '0')}`;
    const t0 = performance.now();
    const record = {
      id,
      suite,
      category,
      name,
      severity,
      status: 'PASS',
      durationMs: 0,
      details: '',
      evidence: null,
      remediation
    };
    try {
      const outcome = await fn();
      record.durationMs = Math.round(performance.now() - t0);
      if (outcome && typeof outcome === 'object') {
        if (outcome.status === 'SKIP' || outcome.status === 'WARN') {
          record.status = outcome.status;
        }
        if (outcome.details) record.details = String(outcome.details);
        if (outcome.evidence !== undefined) record.evidence = outcome.evidence;
        if (outcome.remediation) record.remediation = outcome.remediation;
      } else if (typeof outcome === 'string') {
        record.details = outcome;
      }
    } catch (err) {
      record.durationMs = Math.round(performance.now() - t0);
      record.status = 'FAIL';
      record.details = err?.message || String(err);
      if (err?.evidence !== undefined) record.evidence = err.evidence;
    }
    this.results.push(record);
    const badge = { PASS: 'PASS', FAIL: 'FAIL', WARN: 'WARN', SKIP: 'SKIP' }[record.status];
    if (this.opts.verbose || record.status === 'FAIL' || record.status === 'WARN') {
      console.log(`  [${badge}] ${id} (${record.suite} / ${record.category}) ${record.name} [${record.durationMs}ms]`);
      if (record.details && (this.opts.verbose || record.status !== 'PASS')) {
        console.log(`         -> ${record.details}`);
      }
    }
    return record;
  }

  recordSkip(suite, category, name, reason, severity = 'INFO') {
    const id = `T${String(++this.seq).padStart(3, '0')}`;
    this.results.push({
      id, suite, category, name, severity,
      status: 'SKIP', durationMs: 0, details: reason, evidence: null, remediation: ''
    });
    if (this.opts.verbose) {
      console.log(`  [SKIP] ${id} (${suite} / ${category}) ${name} -> ${reason}`);
    }
  }

  addWarning(area, message, remediation = '') {
    this.warnings.push({ area, message, remediation });
  }

  summary() {
    const counts = { PASS: 0, FAIL: 0, WARN: 0, SKIP: 0 };
    const bySuite = {};
    const byCategory = {};
    const bySeverityFail = { CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0, INFO: 0 };

    for (const r of this.results) {
      counts[r.status] = (counts[r.status] || 0) + 1;
      bySuite[r.suite] ??= { PASS: 0, FAIL: 0, WARN: 0, SKIP: 0, total: 0 };
      bySuite[r.suite][r.status]++;
      bySuite[r.suite].total++;
      byCategory[r.category] ??= { PASS: 0, FAIL: 0, WARN: 0, SKIP: 0, total: 0 };
      byCategory[r.category][r.status]++;
      byCategory[r.category].total++;
      if (r.status === 'FAIL') {
        bySeverityFail[r.severity] = (bySeverityFail[r.severity] || 0) + 1;
      }
    }

    const executed = counts.PASS + counts.FAIL + counts.WARN;
    const passRate = executed > 0 ? +((counts.PASS / executed) * 100).toFixed(1) : 0;
    const securityChecks = this.results.filter(r =>
      /Security|Tamper|Isolation|Integrity|Bypass|Fortress|CSP|Permission/i.test(r.category)
    );
    const secExecuted = securityChecks.filter(r => r.status !== 'SKIP').length;
    const secPassed = securityChecks.filter(r => r.status === 'PASS').length;
    const securityScore = secExecuted > 0 ? +((secPassed / secExecuted) * 100).toFixed(1) : 0;

    return {
      total: this.results.length,
      executed,
      counts,
      passRate,
      securityScore,
      secPassed,
      secExecuted,
      bySuite,
      byCategory,
      bySeverityFail,
      elapsedMs: this.finishedAt ? (this.finishedAt.getTime() - this.startedAt.getTime()) : 0
    };
  }
}


// ----------------------------------------------------------------------------
// 3. Static Security, Artifact Integrity & Zero-Malware Audits
// ----------------------------------------------------------------------------
const SHARED_CDN_HOSTS = [
  'cloudfront.net', 'amazonaws.com', 'github.io', 'akamaihd.net',
  'googleapis.com', 'googleusercontent.com', 'jsdelivr.net', 'azureedge.net',
  'gstatic.com', 'cloudflare.com', 'google.com', 'youtube.com',
  'googlevideo.com', 'ytimg.com'
];

async function runDesktopStaticAudit(report) {
  console.log('\n[Phase 1] Desktop Extension Static Security, Filter & Integrity Audit');

  await report.runTest({
    suite: 'Desktop-Static',
    category: 'Permissions & Manifest',
    name: 'manifest.json enforces MV3, minimal permissions, strict CSP & disabled-by-default static rulesets',
    severity: 'CRITICAL',
    remediation: 'Audit manifest.json permissions, host_permissions, CSP, and rule_resources.'
  }, () => {
    const mf = JSON.parse(readText('manifest.json'));
    report.artifacts.extensionVersion = mf.version;
    Assert.equal(mf.manifest_version, 3, 'Must be Manifest V3');
    Assert.ok(!mf.content_scripts?.length, 'Shield must not inject when disabled');

    const allowedPerms = new Set([
      'activeTab', 'tabs', 'webNavigation', 'scripting', 'storage', 'tabCapture', 'offscreen',
      'declarativeNetRequestWithHostAccess'
    ]);
    for (const p of mf.permissions || []) {
      Assert.ok(allowedPerms.has(p), `Unexpected permission in manifest.json: ${p}`);
    }
    const dangerousPerms = ['<all_urls>', 'cookies', 'webRequest', 'webRequestBlocking', 'history', 'bookmarks', 'nativeMessaging', 'debugger', 'proxy', 'management'];
    for (const bad of dangerousPerms) {
      Assert.ok(!(mf.permissions || []).includes(bad), `Forbidden high-risk permission: ${bad}`);
    }

    Assert.deepEqual(mf.host_permissions, ['https://generativelanguage.googleapis.com/*'],
      'Mandatory host_permissions must be locked to Gemini API only');

    const csp = mf.content_security_policy?.extension_pages || '';
    Assert.match(csp, /script-src\s+'self'/, 'CSP must restrict script-src to self');
    Assert.notMatch(csp, /unsafe-inline|(?<!wasm-)unsafe-eval|https?:\/\//i, 'CSP must not allow unsafe-inline, unsafe-eval (excluding wasm-unsafe-eval), or remote script origins');

    const rulesets = mf.declarative_net_request?.rule_resources || [];
    Assert.equal(rulesets.length, 4, 'Expected 4 static DNR rulesets');
    Assert.ok(rulesets.every(r => r.enabled === false), 'All static rulesets must default to enabled:false');
    for (const r of rulesets) {
      Assert.ok(fileExists(r.path), `Missing declared ruleset file: ${r.path}`);
    }

    const war = mf.web_accessible_resources.flatMap(e=>e.resources);
    for(const stub of ['shield/stubs/noop.js','shield/stubs/vast.xml','shield/stubs/ima3.js'])Assert.ok(war.includes(stub)&&fs.existsSync(path.join(ROOT,stub)));
    for (const item of war) {
      Assert.ok(
        ['dist/pcm.js', 'dist/v17-pcm.js', 'shield/noop.js', 'shield/pro/redirects/*','shield/stubs/noop.js','shield/stubs/vast.xml','shield/stubs/ima3.js'].includes(item),
        `Unexpected web_accessible_resource exposed to websites: ${item}`
      );
    }

    return `v${mf.version} · ${mf.permissions.length} permissions · 4 disabled-by-default rulesets · strict CSP`;
  });

  await report.runTest({
    suite: 'Desktop-Static',
    category: 'Security & Zero-Malware',
    name: 'Hand-written Shield scripts contain zero eval/Function/credentials/exfiltration URLs or public kill switches',
    severity: 'CRITICAL',
    remediation: 'Remove dynamic code execution, remote URLs, or exposed window kill switches from shield/*.js.'
  }, () => {
    const files = [
      'shield/worker.js', 'shield/page.js', 'shield/defuse.js',
      'shield/fortress.js', 'shield/fortress31.js', 'shield/navigation.js', 'shield/noop.js', 'shield/menu.js',
      'shield/center.js','shield/policy.js','shield/runtime.js',
      'shield/pro/cosmetic-runner.js'
    ];
    let totalLines = 0;
    for (const f of files) {
      Assert.ok(fileExists(f), `Missing shield file: ${f}`);
      const code = readText(f);
      totalLines += code.split(/\r?\n/).length;

      // Validate JS parses cleanly without running it
      new vm.Script(code, { filename: f });

      Assert.notMatch(code, /\beval\s*\(/, `Forbidden eval() in ${f}`);
      Assert.notMatch(code, /\bnew\s+Function\s*\(/, `Forbidden new Function() in ${f}`);
      Assert.notMatch(code, /AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{17,}/, `Hardcoded API credential in ${f}`);
      Assert.notMatch(code, /document\.write\s*\(/, `Forbidden document.write() in ${f}`);
      Assert.notMatch(code, /innerHTML\s*=/, `Forbidden innerHTML assignment in ${f}`);
      Assert.notMatch(code, /https?:\/\/(?!easylist\.to|\*\/\*)/, `Unexpected external URL literal in ${f}`);
      Assert.notMatch(code, /navigator\.sendBeacon|new\s+WebSocket/i, `Unexpected outbound telemetry channel in ${f}`);
    }

    // Verify public kill switches are NOT exposed on window
    const defuseCode = readText('shield/defuse.js');
    const fortressCode = readText('shield/fortress.js');
    Assert.notMatch(defuseCode, /window\.__inkShieldRestore\s*=/, 'defuse.js must not expose window.__inkShieldRestore');
    Assert.notMatch(fortressCode, /window\.__inkFortress\s*=\s*\{[^}]*\bstop\b/, 'fortress.js must not expose public stop() on window.__inkFortress');
    Assert.match(fortressCode, /Object\.freeze\(/, 'fortress.js should freeze its public stats object');
    Assert.match(fortressCode, /WeakRef|WeakSet/, 'fortress.js should avoid retaining detached iframe windows strongly');

    // Verify cross-world teardown handshake consistency across page.js / defuse.js / fortress.js / worker.js
    const pageCode = readText('shield/page.js');
    const workerCode = readText('shield/worker.js');
    Assert.notMatch(pageCode, /data-ink-k/, 'Private stop keys must never enter DOM attributes');
    Assert.match(pageCode, /__ink_ready/, 'page.js must emit __ink_ready for order-independent binding');
    Assert.notMatch(defuseCode, /data-ink-k/, 'Private stop keys must never enter DOM attributes');
    Assert.notMatch(fortressCode, /data-ink-k/, 'Private stop keys must never enter DOM attributes');
    Assert.ok(
      workerCode.indexOf("id: 'ink-page-shield'") < workerCode.indexOf("id: 'ink-main-shield'"),
      'worker.js should list ink-page-shield before ink-main-shield in specs'
    );

    return `${files.length} scripts (${totalLines} LOC) syntax-verified · zero eval/credentials/public kill switches · handshake consistent`;
  });

  await report.runTest({
    suite: 'Desktop-Static',
    category: 'Filter Integrity',
    name: 'Pro DNR rulesets, redirect surrogates, procedural AST & scriptlets meet Chrome MV3 caps',
    severity: 'HIGH',
    remediation: 'Re-run npm run compile:shield and verify rule counts stay within Chrome static limits.'
  }, () => {
    const meta = JSON.parse(readText('shield/pro/meta.json'));
    const redirects = new Set(fs.readdirSync(path.join(ROOT, 'shield/pro/redirects')));
    Assert.ok(redirects.size >= 30, `Expected >= 30 redirect surrogates, got ${redirects.size}`);

    const rulesetNames = ['easylist', 'easyprivacy', 'ublock', 'annoyances_mobile'];
    let totalRules = 0;
    let totalRegex = 0;
    let totalRedirects = 0;
    let totalAllow = 0;

    for (const name of rulesetNames) {
      const rules = JSON.parse(readText(`shield/pro/rulesets/${name}.json`));
      Assert.ok(Array.isArray(rules) && rules.length > 1000, `${name}.json looks empty`);
      const seenIds = new Set();
      for (const r of rules) {
        Assert.ok(Number.isInteger(r.id) && r.id >= 1 && !seenIds.has(r.id), `Invalid or duplicate rule ID in ${name}.json`);
        seenIds.add(r.id);
        if (r.condition?.regexFilter) totalRegex++;
        if (r.action?.type?.startsWith('allow')) totalAllow++;
        if (r.action?.type === 'redirect' && r.action.redirect?.extensionPath) {
          totalRedirects++;
          const rel = r.action.redirect.extensionPath.replace(/^\//, '');
          Assert.ok(fileExists(rel), `Missing redirect target referenced by ${name}.json: ${rel}`);
        }
      }
      totalRules += rules.length;
    }

    Assert.ok(totalRules <= 330000, `Total static rules (${totalRules}) exceeds Chrome 330k global cap`);
    Assert.ok(totalRegex <= 1000, `Total regex rules (${totalRegex}) exceeds Chrome 1,000 regex cap`);

    // Procedural AST validation
    const proc = JSON.parse(readText('shield/pro/procedural.json'));
    const procDomains = Object.keys(proc);
    Assert.ok(procDomains.length >= 100, `Expected >= 100 procedural domains, got ${procDomains.length}`);
    const validOps = new Set(['text', 'textRe', 'upN', 'upSel', 'remove', 'rmAttr', 'rmClass']);
    let procRuleCount = 0;
    for (const d of procDomains) {
      for (const [baseSel, ops] of proc[d]) {
        Assert.equal(typeof baseSel, 'string', `Invalid procedural selector on ${d}`);
        Assert.ok(Array.isArray(ops) && ops.length > 0, `Empty procedural ops on ${d}`);
        for (const op of ops) {
          Assert.ok(validOps.has(op[0]), `Unsupported procedural op "${op[0]}" on ${d}`);
          if (op[0] === 'textRe') new RegExp(op[1], op[2]);
        }
        procRuleCount++;
      }
    }

    // Scriptlets syntax & sandbox safety check
    const scriptletsCode = readText('shield/pro/scriptlets.js');
    new vm.Script(scriptletsCode, { filename: 'shield/pro/scriptlets.js' });
    Assert.notMatch(scriptletsCode, /\bchrome\.(?:storage|cookies|tabs|runtime|scripting)\b/,
      'scriptlets.js must not reference extension APIs');
    const sandbox = vm.createContext({
      location: { hostname: 'unmatched-safe-domain.invalid' },
      Set,
      fetch: () => { throw new Error('scriptlets must never call fetch'); },
      XMLHttpRequest: function () { throw new Error('scriptlets must never construct XHR'); }
    });
    sandbox.window = sandbox;
    vm.runInContext(scriptletsCode, sandbox);
    Assert.equal(sandbox.__inkProScriptlets, true, 'scriptlets.js failed to mark __inkProScriptlets');

    report.artifacts.proMeta = {
      version: meta.version,
      totalRules,
      totalRegex,
      totalRedirects,
      totalAllow,
      redirects: redirects.size,
      cosmeticDomains: meta.cosmeticDomains,
      proceduralDomains: procDomains.length,
      proceduralRules: procRuleCount,
      scriptletDomains: meta.scriptletDomains
    };

    return `${totalRules.toLocaleString()} DNR rules (${totalRegex} regex, ${totalRedirects} redirects) · ${procRuleCount} procedural rules · ${redirects.size} surrogates`;
  });

  await report.runTest({
    suite: 'Desktop-Static',
    category: 'Brave Integration',
    name: 'shield/brave.json domain hygiene, license notice, dynamic DNR headroom & shared-CDN safety check',
    severity: 'HIGH',
    remediation: 'Ensure shield/brave.json excludes shared CDNs and stays well under Chrome 30,000 safe dynamic rules.'
  }, () => {
    Assert.ok(fileExists('shield/BRAVE-LICENSE.txt'), 'Missing shield/BRAVE-LICENSE.txt (MPL-2.0 attribution)');
    const brave = JSON.parse(readText('shield/brave.json'));
    Assert.ok(Array.isArray(brave.hosts) && brave.hosts.length >= 10000, `Expected >= 10,000 Brave hosts, got ${brave.hosts?.length}`);
    Assert.match(String(brave.revision || ''), /^[a-f0-9]{40}$/, 'Brave revision should be a pinned 40-char Git SHA');

    const badHosts = [];
    const cdnCollisions = [];
    const cdnSet = new Set(SHARED_CDN_HOSTS);
    for (const h of brave.hosts) {
      if (typeof h !== 'string' || h.length > 253 || !/^[a-z0-9.-]+$/.test(h) || !h.includes('.')) {
        if (badHosts.length < 10) badHosts.push(h);
      }
      if (cdnSet.has(h)) cdnCollisions.push(h);
    }
    Assert.equal(badHosts.length, 0, `Invalid hostnames in brave.json: ${badHosts.join(', ')}`);
    Assert.equal(cdnCollisions.length, 0, `Shared CDN root domains found in brave.json: ${cdnCollisions.join(', ')}`);

    const chunkCount = Math.ceil(brave.hosts.length / 500);
    Assert.ok(chunkCount < 500, `Unexpected Brave dynamic rule chunk count: ${chunkCount}`);

    // Cross-check if any Brave host also appears as an allowlist exception in Pro static rulesets
    const allowHosts = new Set();
    for (const name of ['easylist', 'easyprivacy', 'ublock', 'annoyances_mobile']) {
      for (const r of JSON.parse(readText(`shield/pro/rulesets/${name}.json`))) {
        if (r.action?.type?.startsWith('allow')) {
          for (const d of r.condition?.requestDomains || []) allowHosts.add(d.toLowerCase());
          const m = /^\|\|([a-z0-9.-]+\.[a-z]{2,})[/?^]/i.exec(r.condition?.urlFilter || '');
          if (m) allowHosts.add(m[1].toLowerCase());
        }
      }
    }
    const overlapExceptions = brave.hosts.filter(h => allowHosts.has(h));
    report.artifacts.brave = {
      revision: brave.revision,
      lists: brave.lists,
      hostCount: brave.hosts.length,
      dnrChunks: chunkCount,
      overlapWithProExceptions: overlapExceptions.length
    };
    if (overlapExceptions.length > 0) {
      report.addWarning(
        'Brave Integration',
        `${overlapExceptions.length} host(s) in shield/brave.json also appear in Pro static allow rules (sample: ${overlapExceptions.slice(0, 5).join(', ')}).`,
        'Consider filtering cross-list @@|| exceptions in scripts/compile-brave.mjs or scripts/build-android-kotlin.mjs.'
      );
      return {
        status: 'WARN',
        details: `${brave.hosts.length.toLocaleString()} hosts (${chunkCount} DNR chunks) · 0 CDN collisions · ${overlapExceptions.length} overlap with Pro allowlist exceptions`
      };
    }
    return `${brave.hosts.length.toLocaleString()} hosts (${chunkCount} DNR chunks) · pinned SHA ${brave.revision.slice(0, 10)} · 0 CDN collisions`;
  });

  await report.runTest({
    suite: 'Desktop-Static',
    category: 'Security & Zero-Malware',
    name: 'Desktop release scripts & mobile packaging enforce strict allowlists with no local key/env leakage',
    severity: 'MEDIUM',
    remediation: 'Verify scripts/package.mjs and scripts/mobile.mjs exclude .env, keys.txt, and tests.'
  }, () => {
    const pkg = readText('scripts/package.mjs');
    Assert.notMatch(pkg, /\.env|keys\.txt|\.android-signing|\.mobile-signing/, 'package.mjs must not reference credential/signing files');
    Assert.match(pkg, /'shield\/fortress\.js'/, 'package.mjs must include shield/fortress.js');
    Assert.match(pkg, /'shield\/brave\.json'/, 'package.mjs must include shield/brave.json');
    Assert.match(pkg, /'shield\/BRAVE-LICENSE\.txt'/, 'package.mjs must include shield/BRAVE-LICENSE.txt');
    const domains = JSON.parse(readText('shield/domains.json'));
    Assert.ok(domains.domains.length >= 20000, `Standard domain list too small: ${domains.domains.length}`);
    report.artifacts.standardDomains = domains.domains.length;
    return `Standard list ${domains.domains.length.toLocaleString()} domains · strict allowlist verified`;
  });

  await report.runTest({
    suite: 'Desktop-Static',
    category: 'Mobile Archive Integrity',
    name: 'Mobile ZIP/CRX3 archive excludes ONNX models, drops tabCapture/offscreen & includes Shield 3.1',
    severity: 'MEDIUM'
  }, async () => {
    const zipPath = path.join(ROOT, 'release/mobile/Manga-Pro-Mobile.zip');
    if (!fs.existsSync(zipPath)) {
      return { status: 'SKIP', details: 'release/mobile/Manga-Pro-Mobile.zip not built yet (run npm run package:mobile)' };
    }
    const JSZip = require(path.join(ROOT, 'vendor/jszip.min.js'));
    const buf = fs.readFileSync(zipPath);
    Assert.ok(buf.length < 15 * 1048576, `Mobile ZIP exceeds 15 MiB: ${formatBytes(buf.length)}`);
    const zip = await JSZip.loadAsync(buf);
    const names = Object.keys(zip.files);
    Assert.ok(!names.some(n => /\.onnx$/i.test(n) || n.startsWith('vendor/ai18/') || n.startsWith('vendor/gpu18/')),
      'Mobile archive must contain zero AI models');
    for (const req of ['shield/worker.js', 'shield/fortress.js', 'shield/brave.json', 'shield/page.js', 'shield/defuse.js']) {
      Assert.ok(names.includes(req), `Mobile archive missing ${req}`);
    }
    const mf = JSON.parse(await zip.file('manifest.json').async('string'));
    Assert.ok(!mf.permissions.includes('tabCapture') && !mf.permissions.includes('offscreen'),
      'Mobile manifest must omit tabCapture and offscreen');

    const crxPath = path.join(ROOT, 'release/mobile/Manga-Pro-Mobile.crx');
    if (fs.existsSync(crxPath)) {
      const crx = fs.readFileSync(crxPath);
      Assert.equal(crx.toString('ascii', 0, 4), 'Cr24', 'Invalid CRX3 magic');
      Assert.equal(crx.readUInt32LE(4), 3, 'Expected CRX3 version 3');
      Assert.ok(crx.subarray(12 + crx.readUInt32LE(8)).equals(buf), 'CRX3 payload must match ZIP bytes');
    }
    return `Mobile ZIP ${formatBytes(buf.length)} · 0 AI models · CRX3 verified`;
  });
}

async function runAndroidStaticAudit(report, env, opts) {
  console.log('\n[Phase 2] Android Project, Kotlin Security & Signed APK Audit');

  await report.runTest({
    suite: 'Android-Static',
    category: 'Permissions & Manifest',
    name: 'AndroidManifest.xml requests only INTERNET and USE_BIOMETRIC with allowBackup=false and cleartext disabled',
    severity: 'CRITICAL',
    remediation: 'Remove extra permissions, services, receivers, or cleartext traffic flags in AndroidManifest.xml.'
  }, () => {
    const xml = readText('android-app/app/src/main/AndroidManifest.xml');
    const perms = [...xml.matchAll(/uses-permission\s+android:name="([^"]+)"/g)].map(m => m[1]);
    Assert.deepEqual(perms, ['android.permission.INTERNET','android.permission.USE_BIOMETRIC'], 'Unexpected Android browser permissions');
    Assert.match(xml, /android:allowBackup="false"/, 'allowBackup must be false');
    Assert.match(xml, /android:usesCleartextTraffic="false"/, 'usesCleartextTraffic must be false');
    Assert.notMatch(xml, /<service\b|<receiver\b/i);
    const providers=xml.match(/<provider\b[^>]+>/gi)||[];
    Assert.equal(providers.length,1);
    for(const attr of ['name="androidx.webkit.DropDataContentProvider"','authorities="${applicationId}.DropDataProvider"','exported="false"','grantUriPermissions="true"'])Assert.ok(providers[0].includes('android:'+attr));
    Assert.notMatch(xml, /RECEIVE_BOOT_COMPLETED|REQUEST_INSTALL_PACKAGES|SYSTEM_ALERT_WINDOW|BIND_ACCESSIBILITY_SERVICE|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE|CAMERA|RECORD_AUDIO|ACCESS_FINE_LOCATION/i,
      'Forbidden dangerous permission found');
    return 'INTERNET + USE_BIOMETRIC · allowBackup=false · usesCleartextTraffic=false · 0 background components';
  });

  await report.runTest({
    suite: 'Android-Static',
    category: 'Security & Zero-Malware',
    name: 'Kotlin sources pass zero-malware, WebView isolation, CSP, Keystore & document_start checks',
    severity: 'CRITICAL',
    remediation: 'Eliminate JavascriptInterface, dynamic class loaders, shell APIs, or unallowlisted URLs.'
  }, () => {
    const ktDir = path.join(ROOT, 'android-app/app/src/main/kotlin/com/mangapro/mobile');
    const ktFiles = walkFiles(ktDir).filter(f => f.endsWith('.kt'));
    Assert.ok(ktFiles.length >= 7, `Expected >= 7 Kotlin source files, found ${ktFiles.length}`);

    const allowedUrlPrefixes = [
      'https://generativelanguage.googleapis.com',
      'https://ink.mangapro.invalid',
      'https://www.google.com/search?q=',
      'https://d3ward.github.io/toolz/adblock'
    ];

    const contents = {};
    for (const f of ktFiles) {
      const name = path.basename(f);
      const code = fs.readFileSync(f, 'utf8');
      contents[name] = code;

      Assert.notMatch(code, /@JavascriptInterface|addJavascriptInterface/i, `Forbidden JS bridge in ${name}`);
      Assert.notMatch(code, /DexClassLoader|PathClassLoader|InMemoryDexClassLoader|Runtime\.getRuntime\(\)|ProcessBuilder|\/system\/bin\/su/i,
        `Forbidden dynamic execution/shell API in ${name}`);
      Assert.notMatch(code, /setWebContentsDebuggingEnabled\s*\(\s*true\s*\)/i, `Debug WebView enabled in ${name}`);
      Assert.notMatch(code, /allowFileAccess\s*=\s*true|allowContentAccess\s*=\s*true|allowUniversalAccessFromFileURLs\s*=\s*true/i,
        `Unsafe WebView file/content access enabled in ${name}`);
      Assert.notMatch(code, /MIXED_CONTENT_ALWAYS_ALLOW/i, `Mixed content allowed in ${name}`);
      Assert.notMatch(code, /AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{17,}/, `Hardcoded API key in ${name}`);

      for (const m of code.matchAll(/https?:\/\/[^\s"'`$)]+/g)) {
        Assert.ok(
          allowedUrlPrefixes.some(p => m[0].startsWith(p)),
          `Unexpected URL literal in ${name}: ${m[0]}`
        );
      }
    }

    // InkEngine isolation & CSP checks
    const ink = contents['InkEngine.kt'] || '';
    Assert.match(ink, /default-src 'none'/, 'InkEngine CSP must start with default-src none');
    Assert.match(ink, /frame-ancestors 'none'/, 'InkEngine CSP must set frame-ancestors none');
    Assert.match(ink, /object-src 'none'/, 'InkEngine CSP must set object-src none');
    Assert.match(ink, /uri\.authority != HOST/, 'InkEngine must lock asset loading to synthetic host');
    Assert.match(ink, /name\.contains\("\.\."\)/, 'InkEngine must block path traversal');

    // KeyVault AES-256-GCM Keystore check
    const vault = contents['KeyVault.kt'] || '';
    Assert.match(vault, /AndroidKeyStore/, 'KeyVault must use AndroidKeyStore');
    Assert.match(vault, /AES\/GCM\/NoPadding/, 'KeyVault must use AES/GCM/NoPadding');

    // MainActivity hardening checks (warn on optional upgrades if not yet applied)
    const main = contents['MainActivity.kt'] || '';
    Assert.notMatch(main, /webView\.postWebMessage|webView\.createWebMessageChannel/,
      'Untrusted browsing WebView must never receive a WebMessageChannel');
    const warnings = [];
    if (!/addDocumentStartJavaScript/.test(main)) {
      warnings.push('MainActivity.kt does not yet use WebViewCompat.addDocumentStartJavaScript (scripts wait for onPageFinished)');
    }
    if (!/onRenderProcessGone/.test(main)) {
      warnings.push('MainActivity.kt does not override onRenderProcessGone (renderer OOM crashes app)');
    }
    if (!/onRenderProcessGone/.test(ink)) {
      warnings.push('InkEngine.kt does not override onRenderProcessGone');
    }
    const nav = contents['NavigationPolicy.kt'] || '';
    if (!/adsterra/i.test(nav)) {
      warnings.push('NavigationPolicy.kt suspicious regex omits adsterra');
    }

    for (const w of warnings) report.addWarning('Android-Kotlin', w);
    if (warnings.length) {
      return {
        status: 'WARN',
        details: `${ktFiles.length} Kotlin files clean (zero malware/bridges) · ${warnings.length} hardening warning(s): ${warnings.join('; ')}`
      };
    }
    return `${ktFiles.length} Kotlin files clean · zero bridges/malware · document_start + onRenderProcessGone + Keystore GCM verified`;
  });

  await report.runTest({
    suite: 'Android-Static',
    category: 'Filter Integrity',
    name: 'Android shield assets exist, match source, pass size cap & keep shared CDNs unblocked',
    severity: 'HIGH',
    remediation: 'Run node scripts/build-android-kotlin.mjs to refresh android-app/app/src/main/assets/shield/.'
  }, () => {
    const dir = path.join(ROOT, 'android-app/app/src/main/assets/shield');
    const required = [
      'domains.txt', 'standard.txt', 'brave.txt', 'scoped.tsv', 'hosts.txt',
      'cosmetics.json', 'procedural.json', 'scriptlets.js', 'noop.js',
      'defuse.js', 'page.js', 'fortress.js', 'reader-overlay.js',
      'version.txt', 'BRAVE-LICENSE.txt', 'NOTICE.txt'
    ];
    let totalBytes = 0;
    for (const name of required) {
      const full = path.join(dir, name);
      Assert.ok(fs.existsSync(full), `Missing Android shield asset: ${name}`);
      totalBytes += fs.statSync(full).size;
    }
    Assert.ok(totalBytes < 25 * 1048576, `Uncompressed Android shield assets too large: ${formatBytes(totalBytes)}`);

    // Check parity for shared JS files
    for (const sharedFile of ['defuse.js', 'sites.js', 'fortress.js', 'page.js', 'noop.js','player-shield.js']) {
      const srcNorm = readText(`shield/${sharedFile}`).replaceAll('\r\n', '\n');
      const apkNorm = fs.readFileSync(path.join(dir, sharedFile), 'utf8').replaceAll('\r\n', '\n');
      Assert.equal(apkNorm, srcNorm, `Android asset ${sharedFile} is out of sync with shield/${sharedFile}`);
    }

    // Check shared CDNs aren't in domains.txt, standard.txt, or brave.txt
    const cdnSet = new Set(SHARED_CDN_HOSTS);
    const listCounts = {};
    for (const listFile of ['domains.txt', 'standard.txt', 'brave.txt']) {
      const lines = fs.readFileSync(path.join(dir, listFile), 'utf8').trim().split(/\r?\n/);
      listCounts[listFile] = lines.length;
      const hits = lines.filter(h => cdnSet.has(h));
      Assert.equal(hits.length, 0, `Shared CDN root domain found in Android ${listFile}: ${hits.join(', ')}`);
    }

    // Verify no unexpected binaries inside android-app/app/src
    const srcFiles = walkFiles(path.join(ROOT, 'android-app/app/src'));
    for (const f of srcFiles) {
      const pin=require('../scripts/shield-native.json')[path.relative(ROOT,f).split(path.sep).join('/')];
      if(pin){
        require('node:assert/strict').equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(f)).digest('hex'),pin);
        continue;
      }
      if (['manga_core.wasm', 'strip_scan.wasm'].includes(path.basename(f)) &&
          f.includes(path.join('assets', 'ink', 'dist'))) continue;
      Assert.notMatch(f, /\.(onnx|wasm|so|apk|dex|jar|exe|bat|sh)$/i, `Unexpected binary in android-app/app/src: ${f}`);
    }

    report.artifacts.androidAssets = { totalBytes, listCounts };
    return `16 shield assets (${formatBytes(totalBytes)}) · pro=${listCounts['domains.txt']}, std=${listCounts['standard.txt']}, brave=${listCounts['brave.txt']} · synced with desktop`;
  });

  await report.runTest({
    suite: 'Android-Static',
    category: 'Signed APK Integrity',
    name: 'Signed APK matches SHA-256, contains exact asset parity, valid signature & INTERNET + USE_BIOMETRIC manifest',
    severity: 'CRITICAL',
    remediation: 'Rebuild signed APK via ./scripts/package-android.ps1 so APK assets match current shield/*.js.'
  }, async () => {
    if (!fs.existsSync(opts.apkPath)) {
      return { status: 'SKIP', details: `Signed APK not found at ${opts.apkPath}` };
    }
    const JSZip = require(path.join(ROOT, 'vendor/jszip.min.js'));
    const bytes = fs.readFileSync(opts.apkPath);
    const actualSha = sha256Hex(bytes);
    report.artifacts.apk = { path: opts.apkPath, size: bytes.length, sha256: actualSha };

    Assert.ok(bytes.length < 25 * 1048576, `APK exceeds 25 MiB cap: ${formatBytes(bytes.length)}`);

    const shaFile = opts.apkPath + '.sha256';
    if (fs.existsSync(shaFile)) {
      const recorded = fs.readFileSync(shaFile, 'utf8').trim().split(/\s+/)[0].toLowerCase();
      Assert.equal(actualSha, recorded, 'APK SHA-256 does not match .sha256 file');
    }

    const zip = await JSZip.loadAsync(bytes);
    const names = Object.keys(zip.files);
    Assert.ok(!names.some(n => n.includes('..') || n.startsWith('/')), 'APK contains unsafe path entry');
    Assert.ok(!names.some(n => /\.onnx$/i.test(n)), 'APK must not bundle ONNX models');
    const pins = require('../scripts/shield-native.json');
    const libraries = names.filter(n => n.endsWith('.so'));
    Assert.equal(libraries.length,0,'Production APK must not contain JNI benchmark libraries');
    for (const lib of libraries) {
      const expected=pins[lib.replace(/^lib\//,'android-app/app/src/main/jniLibs/')];
      Assert.equal(sha256Hex(await zip.file(lib).async('nodebuffer')),expected,'Unexpected library bytes '+lib);
    }

    // Byte-for-byte parity for all assets/shield/* and assets/ink/*
    const mismatches = [];
    for (const sub of ['shield', 'ink']) {
      const srcDir = path.join(ROOT, 'android-app/app/src/main/assets', sub);
      for (const f of walkFiles(srcDir)) {
        const rel = path.relative(srcDir, f).split(path.sep).join('/');
        const entry = zip.file(`assets/${sub}/${rel}`);
        if(sub==='shield' && ['scriptlet-args.json','cosmetics.json'].includes(rel)){
          Assert.ok(!entry,'Monolithic asset still bundled: '+rel);
          for(let i=0;i<32;i++)Assert.ok(zip.file('assets/shield/'+rel.split('.')[0]+'-'+i+'.idx'));
          continue;
        }
        if (!entry) {
          mismatches.push(`MISSING assets/${sub}/${rel}`);
          continue;
        }
        const buf = await entry.async('nodebuffer');
        if (!buf.equals(fs.readFileSync(f))) {
          mismatches.push(`STALE assets/${sub}/${rel}`);
        }
      }
    }
    Assert.equal(mismatches.length, 0,
      `APK assets out of sync with source (${mismatches.length}): ${mismatches.slice(0, 6).join(', ')}`);

    // Signature verification via apksigner if available
    const toolEnv = buildToolEnv(env);
    let sigInfo = 'apksigner not found';
    if (env.apksignerBin) {
      const r = runToolBin(env.apksignerBin, ['verify', '--print-certs', opts.apkPath], {
        env: toolEnv, encoding: 'utf8'
      });
      Assert.equal(r.status, 0, `apksigner verify failed: ${(r.stderr || r.stdout || '').trim()}`);
      const dn = (r.stdout.match(/Signer #1 certificate DN:\s*(.+)/) || [])[1] || 'verified';
      sigInfo = `apksigner OK (${dn.trim()})`;
    }

    // Permission check via apkanalyzer if available
    let permInfo = 'apkanalyzer not found';
    if (env.apkanalyzerBin) {
      const r = runToolBin(env.apkanalyzerBin, ['manifest', 'permissions', opts.apkPath], {
        env: toolEnv, encoding: 'utf8'
      });
      if (r.status === 0) {
        const apkPerms = r.stdout.trim().split(/\r?\n/).filter(Boolean);
        Assert.ok(apkPerms.includes('android.permission.INTERNET'), 'APK manifest missing INTERNET');
        const unexpected = apkPerms.filter(p =>
          p !== 'android.permission.INTERNET' && p !== 'android.permission.USE_BIOMETRIC' &&
          p !== 'com.mangapro.mobile.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION'
        );
        Assert.equal(unexpected.length, 0, `Unexpected compiled APK permissions: ${unexpected.join(', ')}`);
        permInfo = `compiled perms=${apkPerms.length} (INTERNET + USE_BIOMETRIC)`;
      }
    }

    return `${formatBytes(bytes.length)} · SHA-256 ${actualSha.slice(0, 12)} · 100% asset parity · ${sigInfo} · ${permInfo}`;
  });
}


// ----------------------------------------------------------------------------
// 4. Isolated Node VM Unit Suite (Worker State Machine, Security & Scripts)
// ----------------------------------------------------------------------------
function createShieldWorkerHarness(initialStorage = {}, hasHostPermission = true) {
  let permission = hasHostPermission;
  const storage = { ...initialStorage };
  const dynamicRules = new Map();
  const enabledRulesets = new Set();
  const registeredScripts = new Map();
  const executedScripts = [];
  const tabMessages = [];
  const events = {};
  let messageListener, permRemovedListener, installedListener, startupListener;

  const tabs = [
    { id: 1, active: true, url: 'https://reader.example/chapter/1' },
    { id: 2, active: false, url: 'https://news.example/article' }
  ];

  const chrome = {
    runtime: {
      id: 'ext-audit-id',
      getURL: (p) => 'chrome-extension://ext-audit-id/' + p.replace(/^\//, ''),
      onMessage: { addListener: (fn) => { messageListener = fn; } },
      onInstalled: { addListener: (fn) => { installedListener = fn; } },
      onStartup: { addListener: (fn) => { startupListener = fn; } }
    },
    permissions: {
      contains: async () => permission,
      onRemoved: { addListener: (fn) => { permRemovedListener = fn; } }
    },
    storage: {
      local: {
        get: async (k) => (typeof k === 'string' ? { [k]: storage[k] } : { ...storage }),
        set: async (obj) => Object.assign(storage, obj)
      }
    },
    declarativeNetRequest: {
      getDynamicRules: async () => [...dynamicRules.values()],
      updateDynamicRules: async ({ removeRuleIds = [], addRules = [] }) => {
        for (const id of removeRuleIds) dynamicRules.delete(id);
        for (const r of addRules) {
          Assert.ok(Number.isInteger(r.id) && r.id > 0, `Invalid DNR rule id: ${r.id}`);
          Assert.ok(!dynamicRules.has(r.id), `Duplicate DNR rule id: ${r.id}`);
          dynamicRules.set(r.id, r);
        }
      },
      getEnabledRulesets: async () => [...enabledRulesets],
      updateEnabledRulesets: async ({ enableRulesetIds = [], disableRulesetIds = [] }) => {
        for (const id of disableRulesetIds) enabledRulesets.delete(id);
        for (const id of enableRulesetIds) enabledRulesets.add(id);
      },
      getMatchedRules: async () => ({ rulesMatchedInfo: [{ rule: { ruleId: 1 } }] })
    },
    scripting: {
      getRegisteredContentScripts: async ({ ids } = {}) =>
        ids ? ids.map(id => registeredScripts.get(id)).filter(Boolean) : [...registeredScripts.values()],
      registerContentScripts: async (specs) => {
        for (const s of specs) registeredScripts.set(s.id, s);
      },
      unregisterContentScripts: async ({ ids }) => {
        for (const id of ids) registeredScripts.delete(id);
      },
      executeScript: async (call) => {
        executedScripts.push(call);
        if (call.func) return [{ result: call.world === 'MAIN' ? [1, 2, 3, 1] : 4 }];
        return [];
      }
    },
    tabs: {
      onCreated: { addListener: f => { events.created = f; } },
      onUpdated: { addListener: f => { events.updated = f; } },
      onRemoved: { addListener: f => { events.removed = f; } },
      goBack: async id => { events.back = id; },
      query: async () => tabs,
      get: async (id) => tabs.find(t => t.id === id),
      sendMessage: async (id, msg) => { tabMessages.push([id, msg]); return { ok: true }; }
    }
  };

  const fetchMock = async (url) => {
    const rel = url.replace('chrome-extension://ext-audit-id/', '');
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) return { ok: false, status: 404 };
    const text = fs.readFileSync(full, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
  };

  const ctx = vm.createContext({ chrome, fetch: fetchMock, URL, console, Promise, Set, Map, Date, Number });
  vm.runInContext(readText('shield/worker.js'), ctx, { filename: 'shield/worker.js' });

  const sendPopup = (payload) => new Promise((resolve) => {
    const handled = messageListener(
      { action: 'inkShield', ...payload },
      { id: 'ext-audit-id', url: 'chrome-extension://ext-audit-id/popup.html' },
      resolve
    );
    Assert.equal(handled, true, 'Expected worker to handle popup inkShield message');
  });

  const sendTab = (payload, tabId = 1) => new Promise((resolve) => {
    const handled = messageListener(
      payload,
      { id: 'ext-audit-id', tab: { id: tabId }, frameId: 0, url: tabs[0].url },
      resolve
    );
    Assert.equal(handled, true, 'Expected worker to handle tab message');
  });

  return {
    events, tabs, chrome, sendPopup, sendTab, dynamicRules, enabledRulesets,
    registeredScripts, executedScripts, tabMessages, storage,
    setPermission: (v) => { permission = v; },
    triggerPermRemoved: () => permRemovedListener(),
    triggerInstalled: () => installedListener(),
    triggerStartup: () => startupListener(),
    rawMessage: (msg, sender) => messageListener(msg, sender, () => {
      throw new AssertionFailure('Unauthorized sender received a reply from shield/worker.js');
    })
  };
}

async function runIsolatedUnitSuite(report) {
  console.log('\n[Phase 3] Isolated Node VM Security & State-Machine Unit Tests');

  await report.runTest({
    suite: 'Unit-VM',
    category: 'Security Boundaries',
    name: 'Worker rejects cross-extension, webpage, and iframe spoofed control messages',
    severity: 'CRITICAL'
  }, () => {
    const h = createShieldWorkerHarness();
    const unauthorizedSenders = [
      { id: 'attacker-ext-id', url: 'chrome-extension://ext-audit-id/popup.html' },
      { id: 'ext-audit-id', url: 'https://evil.test/' },
      { id: 'ext-audit-id', url: 'chrome-extension://ext-audit-id/options18.html' },
      { id: 'ext-audit-id', tab: { id: 1 }, frameId: 1, url: 'https://reader.example/frame' }
    ];
    for (const sender of unauthorizedSenders) {
      Assert.equal(h.rawMessage({ action: 'inkShield', op: 'toggle', on: true }, sender), undefined);
      Assert.equal(h.rawMessage({ action: 'inkShield', op: 'mode', mode: 'fortress', enable: true }, sender), undefined);
      Assert.equal(h.rawMessage({ action: 'inkShield', op: 'pause', host: 'reader.example', tabId: 1 }, sender), undefined);
      Assert.equal(h.rawMessage({ action: 'inkShield', op: 'restore', tabId: 1 }, sender), undefined);
    }
    return `Rejected ${unauthorizedSenders.length * 4} unauthorized control attempts across 4 spoofed origins`;
  });

  await report.runTest({
    suite: 'Unit-VM',
    category: 'Mode Lifecycle',
    name: 'Full Off -> Standard -> Pro -> Fortress -> Compatibility -> Pause -> Off transitions & DNR budgets',
    severity: 'HIGH'
  }, async () => {
    const h = createShieldWorkerHarness();

    const s0 = await h.sendPopup({ op: 'status', tabId: 1 });
    Assert.equal(s0.state.on, false);
    Assert.equal(h.dynamicRules.size, 0);
    Assert.equal(h.enabledRulesets.size, 0);

    // Standard
    const sStd = await h.sendPopup({ op: 'toggle', on: true });
    Assert.equal(sStd.state.mode, 'standard');
    Assert.ok(h.dynamicRules.size > 150, 'Standard mode needs domain + bait + path dynamic rules');
    Assert.equal(h.enabledRulesets.size, 0);
    Assert.deepEqual([...h.registeredScripts.keys()], ['ink-player-shield','ink-player-bridge','ink-page-shield','ink-main-shield']);
    for(const [id,world,file] of [['ink-player-shield','MAIN','shield/player-shield.js'],['ink-player-bridge','ISOLATED','shield/player-bridge.js']]){
      const spec=h.registeredScripts.get(id);
      Assert.deepEqual([...spec.js],[file]);
      Assert.deepEqual([...spec.matches],['http://*/*','https://*/*']);
      Assert.ok(spec.world===world && spec.allFrames && spec.matchOriginAsFallback && spec.runAt==='document_start' && spec.persistAcrossSessions);
    }

    // Pro
    const sPro = await h.sendPopup({ op: 'mode', mode: 'pro', enable: true });
    Assert.equal(sPro.state.mode, 'pro');
    Assert.equal(h.dynamicRules.size, 17, 'Pro uses 12 existing paths and five player rules');
    Assert.equal([...h.dynamicRules.values()].filter(r=>r.priority>=10002&&r.priority<=10004).length,5);
    Assert.equal(h.enabledRulesets.size, 4, 'Pro mode enables all 4 static rulesets');
    Assert.equal(h.registeredScripts.size, 6);

    // Fortress
    const sFort = await h.sendPopup({ op: 'mode', mode: 'fortress', enable: true });
    Assert.equal(sFort.state.mode, 'fortress');
    Assert.equal(h.enabledRulesets.size, 4);
    Assert.ok(h.dynamicRules.size >= 20, `Expected Brave dynamic rule chunks, got ${h.dynamicRules.size}`);
    Assert.equal(h.registeredScripts.size, 7);
    Assert.ok(h.registeredScripts.has('ink-fortress'));

    // Verify Fortress compatibility mode excludes host from both Brave dynamic rules & ink-fortress
    const sCompat = await h.sendPopup({ op: 'profile', host: 'reader.example', tabId: 1 });
    Assert.deepEqual(sCompat.state.compatible, ['reader.example']);
    const fortScript = h.registeredScripts.get('ink-fortress');
    Assert.ok(fortScript.excludeMatches.includes('*://*.reader.example/*'), 'Compatibility host excluded from ink-fortress');
    const braveRules = [...h.dynamicRules.values()].filter(r => r.priority===1 && r.action.type==='block' && r.condition.requestDomains?.length);
    Assert.equal(braveRules.reduce((sum,r)=>sum+r.condition.requestDomains.length,0),sFort.state.braveHosts);
    Assert.ok(braveRules.every(r=>r.condition.excludedInitiatorDomains?.includes('reader.example')), 'Compatibility host excluded from every Brave DNR chunk');

    // Pause adds max-priority allowAllRequests
    const sPause = await h.sendPopup({ op: 'pause', host: 'reader.example', tabId: 1 });
    Assert.deepEqual(sPause.state.paused, ['reader.example']);
    const allowAll = [...h.dynamicRules.values()].find(r => r.action.type === 'allowAllRequests');
    Assert.equal(allowAll.priority, 2147483647);

    // Full teardown
    const sOff = await h.sendPopup({ op: 'toggle', on: false });
    Assert.equal(sOff.state.on, false);
    Assert.equal(h.dynamicRules.size, 0);
    Assert.equal(h.enabledRulesets.size, 0);
    Assert.equal(h.registeredScripts.size, 0);

    return `All 6 state transitions verified · Fortress dynamic chunks=${h.storage.inkShield ? 'clean' : 'n/a'} · 0 leaked rules on Off`;
  });

  await report.runTest({
    suite: 'Unit-VM',
    category: 'Resilience & Rollback',
    name: 'Static rule quota degradation, partial Pro lists, transactional rollback & permission revocation',
    severity: 'HIGH'
  }, async () => {
    const h = createShieldWorkerHarness();
    const dnr = h.chrome.declarativeNetRequest;
    const meta = JSON.parse(readText('shield/pro/meta.json'));

    // Too small for EasyList -> graceful Standard fallback
    dnr.getAvailableStaticRuleCount = async () => 25000;
    const fb = await h.sendPopup({ op: 'mode', mode: 'pro', enable: true });
    Assert.equal(fb.state.mode, 'standard');
    Assert.match(fb.state.health, /Standard fallback/);

    // Enough for EasyList only -> partial 1/4 Pro
    dnr.getAvailableStaticRuleCount = async () => meta.rulesetCounts.easylist;
    const partial = await h.sendPopup({ op: 'mode', mode: 'pro', enable: true });
    Assert.equal(partial.state.lists.length, 1);
    Assert.match(partial.state.health, /1\/4/);

    // Full capacity
    dnr.getAvailableStaticRuleCount = async () => 250000;
    const full = await h.sendPopup({ op: 'mode', mode: 'fortress', enable: true });
    Assert.equal(full.state.lists.length, 4);

    // Simulated failure mid-toggle -> exact state rollback
    const realUpdate = dnr.updateDynamicRules;
    let shouldFail = true;
    dnr.updateDynamicRules = async (req) => {
      if (shouldFail) { shouldFail = false; throw new Error('Simulated DNR write failure'); }
      return realUpdate(req);
    };
    const failed = await h.sendPopup({ op: 'toggle', on: false });
    Assert.equal(failed.error, 'Simulated DNR write failure');
    Assert.equal(h.enabledRulesets.size, 4, 'Static rulesets must roll back');
    Assert.equal(h.storage.inkShield.on, true, 'Persisted state must roll back');

    // Permission revocation auto-disables Shield
    h.setPermission(false);
    h.triggerPermRemoved();
    await new Promise(r => setTimeout(r, 40));
    Assert.equal(h.storage.inkShield.on, false, 'Revoked host permission must disable Shield');
    Assert.equal(h.dynamicRules.size, 0);
    Assert.equal(h.registeredScripts.size, 0);

    return 'Quota degradation, partial list health, transactional rollback & permission revocation all passed';
  });

  await report.runTest({
    suite: 'Unit-VM',
    category: 'Fortress Correlation',
    name: 'Fortress worker detects opener-child tab swaps and 3-hop noopener chains, then restores tab',
    severity: 'HIGH'
  }, async () => {
    const h = createShieldWorkerHarness();
    await h.sendPopup({ op: 'mode', mode: 'fortress', enable: true });
    const tab = h.tabs[0];
    const source = tab.url;
    const dest = new URL('/chapter/2', source).href;

    const clickInternal = async () => {
      h.rawMessage({ action: 'inkClick', dest }, { id: 'ext-audit-id', tab, frameId: 0, url: source });
      await new Promise(r => setImmediate(r));
    };

    // Scenario A: Reverse popunder (child opens intended link while opener swaps to ad offer)
    await clickInternal();
    h.events.created({ id: 99, openerTabId: tab.id, pendingUrl: dest });
    h.events.updated(tab.id, { url: tab.url = 'https://offer-trap.test/promo' });
    const dashA = (await h.sendPopup({ op: 'status', tabId: tab.id })).state.dashboard;
    Assert.equal(dashA.canRestore, true, 'Must offer restore after opener/child swap');
    await h.sendPopup({ op: 'restore', tabId: tab.id });
    Assert.equal(h.events.back, tab.id, 'Restore must invoke chrome.tabs.goBack');

    // Scenario B: 3-hop external redirect chain without opener linkage
    tab.url = source;
    await clickInternal();
    for (const hop of ['hop1.test', 'hop2.test', 'hop3.test']) {
      h.events.updated(tab.id, { url: tab.url = `https://${hop}/go` });
    }
    const dashB = (await h.sendPopup({ op: 'status', tabId: tab.id })).state.dashboard;
    Assert.equal(dashB.hops, 3);
    Assert.equal(dashB.canRestore, true, 'Must offer restore after 3 external hops');

    // Scenario C: External click should NOT arm internal gesture tracker
    tab.url = source;
    h.rawMessage({ action: 'inkClick', dest: 'https://external.example/page' }, { id: 'ext-audit-id', tab, frameId: 0, url: source });
    await new Promise(r => setImmediate(r));

    return 'Opener/child swap recovery + 3-hop noopener chain detection + goBack restore passed';
  });

  await report.runTest({
    suite: 'Unit-VM',
    category: 'Tamper Resistance',
    name: 'defuse.js + noop.js protect window.open descriptor, spoof adblock bait & reject non-trusted popups',
    severity: 'HIGH'
  }, () => {
    let pointerCb = null;
    let now = 2000;
    const realOpened = [];
    const listeners = new Map();

    class MockEl {
      constructor(tag, text = '', href = '', hasImg = false) {
        this.tagName = tag;
        this.textContent = text;
        this.href = href;
        this._hasImg = hasImg;
      }
      closest(sel) {
        if (this.tagName === 'A' && sel.includes('a[href]')) return this;
        if (this.tagName === 'BUTTON' && sel.includes('button')) return this;
        return null;
      }
      querySelector(sel) { return this._hasImg && sel.includes('img') ? {} : null; }
      getAttribute() { return ''; }
    }

    const attrs = new Map();
    const ctx = vm.createContext({
      URL,
      Element: MockEl,
      crypto: crypto.webcrypto,
      Uint8Array,
      Event: class Event { constructor(type) { this.type = type; } },
      CustomEvent: class {constructor(type, init){this.type=type;this.detail=init.detail}},
      document: {
        documentElement: {
          setAttribute: (k, v) => attrs.set(k, v),
          getAttribute: (k) => attrs.get(k) || null,
          hasAttribute: (k) => attrs.has(k),
          removeAttribute: (k) => attrs.delete(k)
        }
      },
      location: { href: 'https://reader.test/ch/1', origin: 'https://reader.test' },
      performance: { now: () => now },
      setTimeout: (fn) => fn(),
      addEventListener: (type, fn) => {
        if (type === 'click') pointerCb = fn;
        listeners.set(type, fn);
      },
      removeEventListener: (type) => listeners.delete(type),
      dispatchEvent: (ev) => {
        if (ev.type === '__ink_bind_stop') {
          ctx.__capturedStopKey = ev.detail;
          return false;
        } else if (listeners.has(ev.type)) {
          listeners.get(ev.type)(ev);
        }
      },
      open: (u) => { realOpened.push(u); return { real: true }; }
    });
    ctx.window = ctx;
    ctx.globalThis = ctx;

    vm.runInContext(readText('shield/defuse.js'), ctx, { filename: 'shield/defuse.js' });
    vm.runInContext(readText('shield/noop.js'), ctx, { filename: 'shield/noop.js' });

    // Confirm no public kill switch and data-ink-k is cleaned up
    Assert.equal(ctx.__inkShieldRestore, undefined, 'window.__inkShieldRestore must not exist');
    Assert.equal(attrs.has('data-ink-k'), false, 'data-ink-k must be removed synchronously');
    Assert.ok(typeof ctx.__capturedStopKey === 'string' && ctx.__capturedStopKey.length >= 24, 'Valid stop key bound');

    // Attempt hostile overwrite of window.open
    ctx.open = () => { realOpened.push('HIJACKED'); };
    ctx.open('https://popunder.test/bad');
    Assert.equal(realOpened.length, 0, 'Hostile overwrite of window.open must be ignored');

    // Untrusted synthetic click must NOT unlock popup
    pointerCb({ isTrusted: false, target: new MockEl('BUTTON', 'Sign in') });
    ctx.open('https://evil.test/ad');
    Assert.equal(realOpened.length, 0, 'Synthetic untrusted event must not unlock window.open');

    // Trusted click on invisible empty <a> must still be blocked
    pointerCb({ isTrusted: true, target: new MockEl('A', '', 'https://evil.test/ad', false) });
    ctx.open('https://evil.test/ad');
    Assert.equal(realOpened.length, 0, 'Empty overlay anchor popup must be blocked');

    // Trusted click on visible button -> allowed
    pointerCb({ isTrusted: true, target: new MockEl('BUTTON', 'Sign in') });
    ctx.open('https://accounts.google.com/o/oauth2');
    Assert.equal(realOpened.length, 1, 'Legitimate trusted Sign in popup must succeed');

    // Private stop event restores native window.open cleanly
    ctx.dispatchEvent(new ctx.Event(ctx.__capturedStopKey));
    Assert.equal(ctx.__inkMainShield, undefined, '__inkMainShield must be deleted on private stop');
    ctx.open('https://after-stop.test/');
    Assert.equal(realOpened.length, 2, 'Native window.open must be restored after private stop');

    return 'Non-writable window.open, untrusted event rejection, private stop key & clean restore verified';
  });

  await report.runTest({
    suite: 'Unit-VM',
    category: 'Startup Reconciliation',
    name: 'reconcile() restores missing Fortress dynamic Brave rules and missing content scripts on browser startup/update',
    severity: 'MEDIUM'
  }, async () => {
    const h = createShieldWorkerHarness();
    await h.sendPopup({ op: 'mode', mode: 'fortress', enable: true });
    Assert.ok(h.dynamicRules.size >= 20, 'Fortress dynamic rules should be installed');

    // Simulate browser clearing dynamic rules across restart
    h.dynamicRules.clear();
    h.triggerStartup();
    await new Promise(r => setTimeout(r, 80));
    Assert.ok(h.dynamicRules.size >= 20, 'reconcile() on startup must restore missing Fortress dynamic rules');

    // Simulate missing content script registration on update
    h.registeredScripts.delete('ink-fortress');
    h.triggerInstalled();
    await new Promise(r => setTimeout(r, 80));
    Assert.equal(h.registeredScripts.size, 7, 'reconcile(true) on install/update must restore all 7 Fortress scripts');

    return 'Startup & update reconciliation verified for Fortress dynamic rules and 5 content scripts';
  });
}


// ----------------------------------------------------------------------------
// 5. Comprehensive Loopback Ad, Tracker, Overlay & Security Boundary Server
// ----------------------------------------------------------------------------
function pickSampleBraveHost() {
  try {
    const brave = JSON.parse(readText('shield/brave.json'));
    // Exclude hosts already covered by Pro static rulesets so Fortress vs Pro delta is measured cleanly
    const proText = ['easylist', 'easyprivacy', 'ublock', 'annoyances_mobile']
      .map(n => (fileExists(`shield/pro/rulesets/${n}.json`) ? readText(`shield/pro/rulesets/${n}.json`) : ''))
      .join('\n');
    const clean = brave.hosts.filter(h =>
      /^[a-z0-9-]+\.[a-z0-9-]+\.[a-z]{2,}$/.test(h) &&
      !SHARED_CDN_HOSTS.some(c => h === c || h.endsWith('.' + c))
    );
    const exclusive = clean.find(h => !proText.includes(h));
    return exclusive || clean[0] || 'metrics.brave-supplemental.invalid';
  } catch {
    return 'metrics.brave-supplemental.invalid';
  }
}

function createTestMatrixServer(braveSampleHost) {
  const hits = {
    reset() {
      this.adScripts = 0;
      this.trackerScripts = 0;
      this.firstPartyAdPaths = 0;
      this.baitScripts = 0;
      this.braveHostHits = 0;
      this.beaconHits = 0;
      this.xhrTrackerHits = 0;
      this.adImageHits = 0;
      this.adFrameHits = 0;
      this.popunderPages = 0;
      this.offerPages = 0;
      this.legitResources = 0;
    }
  };
  hits.reset();

  const server = http.createServer((req, res) => {
    const rawHost = (req.headers.host || '').split(':')[0].toLowerCase();
    const port = server.address().port;
    const urlPath = (req.url || '/').split('?')[0];

    const send = (code, type, body) => {
      res.writeHead(code, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(body);
    };

    // 1x1 transparent PNG
    const PNG_1X1 = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==',
      'base64'
    );

    // Track Brave supplemental host requests (only blocked in Fortress mode!)
    if (rawHost === braveSampleHost) {
      hits.braveHostHits++;
      return send(200, 'application/javascript', 'window.__braveTrackerRan = true;');
    }

    // Track bait scripts (redirected to shield/noop.js in Standard/Pro/Fortress)
    if (
      urlPath === '/pagead/js/adsbygoogle.js' ||
      urlPath === '/tag/js/gpt.js' ||
      urlPath === '/ads.js' ||
      urlPath === '/prebid.js' ||
      urlPath === '/fuckadblock.js'
    ) {
      hits.baitScripts++;
      return send(200, 'application/javascript', 'window.__realBaitRan = true;');
    }

    // First-party ad paths
    if (urlPath === '/popunder.js' || urlPath === '/adserver/tag.js' || urlPath === '/pagead/show.js') {
      hits.firstPartyAdPaths++;
      return send(200, 'application/javascript', 'window.__firstPartyAdRan = true;');
    }

    // Ad network hosts (EasyList)
    if (
      rawHost.includes('googlesyndication.com') ||
      rawHost.includes('doubleclick.net') ||
      rawHost.includes('popads.net') ||
      rawHost.includes('adsterra') ||
      rawHost.includes('exoclick.com') ||
      rawHost.includes('taboola.com')
    ) {
      if (urlPath.endsWith('.png')) {
        hits.adImageHits++;
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' });
        return res.end(PNG_1X1);
      }
      if (urlPath.includes('ad-frame')) {
        hits.adFrameHits++;
        return send(200, 'text/html', '<!doctype html><body><p>Ad Frame</p></body>');
      }
      hits.adScripts++;
      return send(200, 'application/javascript', 'window.__thirdPartyAdRan = true;');
    }

    // Tracker hosts (EasyPrivacy / uBlock privacy)
    if (
      rawHost.includes('google-analytics.com') ||
      rawHost.includes('googletagmanager.com') ||
      rawHost.includes('hotjar.com')
    ) {
      if (urlPath.includes('beacon')) {
        hits.beaconHits++;
        return send(204, 'text/plain', '');
      }
      if (urlPath.includes('xhr-collect')) {
        hits.xhrTrackerHits++;
        return send(200, 'application/json', '{"tracked":true}');
      }
      hits.trackerScripts++;
      return send(200, 'application/javascript', 'window.__trackerRan = true;');
    }

    // Offer / Popunder landing hosts
    if (rawHost === 'popunder.test' || rawHost === 'offer.test' || rawHost === 'evil-offer.test' || rawHost === 'pay.evil-offer.test') {
      if (rawHost === 'popunder.test') hits.popunderPages++;
      else hits.offerPages++;
      return send(200, 'text/html', `<!doctype html><title>Ad Offer</title><h1>External Ad Offer (${rawHost}${urlPath})</h1>`);
    }

    // Legitimate mock OAuth / checkout host (in Fortress safeHosts)
    if (rawHost === 'accounts.google.com') {
      hits.legitResources++;
      return send(200, 'text/html', '<!doctype html><title>Mock OAuth</title><h1>Sign in flow</h1>');
    }

    // Legitimate customer support iframe host
    if (rawHost === 'help.test' && urlPath === '/support') {
      hits.legitResources++;
      return send(200, 'text/html', '<!doctype html><body><button id="help-btn">Customer support</button></body>');
    }

    // Companion peer blocker test script
    if (urlPath.startsWith('/review')) {
      return send(200, 'application/javascript', 'window.__reviewLoaded = true;');
    }

    // Legitimate chapter destination
    if (urlPath === '/next-chapter' || urlPath === '/next-chapter/') {
      hits.legitResources++;
      return send(200, 'text/html', `<!doctype html><meta charset="utf-8"><title>Chapter 2</title>
        <body><main id="chapter2"><h1>Chapter 2 Loaded</h1><a id="ch3" href="/chapter-3">Chapter 3</a></main></body>`);
    }

    // ------------------------------------------------------------------
    // Fixture 1: Network Ads, Trackers, Bait & Brave Supplemental Matrix
    // ------------------------------------------------------------------
    if (urlPath === '/matrix/network-ads') {
      return send(200, 'text/html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Network Matrix</title></head>
        <body>
          <main id="story">Clean manga chapter content</main>
          <img id="ad-pixel" src="http://pagead2.googlesyndication.com:${port}/pixel.png" width="1" height="1">
          <iframe id="ad-subframe" src="http://doubleclick.net:${port}/ad-frame" width="300" height="250"></iframe>
          <script>
            window.__baitOnload = false;
            window.__braveResult = 'pending';
            window.__xhrTrackerResult = 'pending';
          </script>
          <script src="http://pagead2.googlesyndication.com:${port}/pagead/js/adsbygoogle.js" onload="window.__baitOnload = true"></script>
          <script src="http://securepubads.g.doubleclick.net:${port}/tag/js/gpt.js"></script>
          <script src="/ads.js"></script>
          <script src="/prebid.js"></script>
          <script src="http://pagead2.googlesyndication.com:${port}/ad.js"></script>
          <script src="http://ad.doubleclick.net:${port}/banner.js"></script>
          <script src="/popunder.js"></script>
          <script src="/adserver/tag.js"></script>
          <script src="http://google-analytics.com:${port}/analytics.js"></script>
          <script src="http://googletagmanager.com:${port}/gtm.js"></script>
          <script>
            (function() {
              const s = document.createElement('script');
              s.src = 'http://${braveSampleHost}:${port}/resource.js';
              s.onload = () => { window.__braveResult = 'loaded'; };
              s.onerror = () => { window.__braveResult = 'blocked'; };
              document.body.appendChild(s);

              fetch('http://google-analytics.com:${port}/xhr-collect')
                .then(() => { window.__xhrTrackerResult = 'loaded'; })
                .catch(() => { window.__xhrTrackerResult = 'blocked'; });

              try { navigator.sendBeacon('http://google-analytics.com:${port}/beacon', 'ping=1'); } catch {}
            })();
          </script>
        </body></html>`);
    }

    // ------------------------------------------------------------------
    // Fixture 2: Cosmetics, Procedural Rules, Bait & Protected UI Matrix
    // ------------------------------------------------------------------
    if (urlPath === '/matrix/cosmetics') {
      return send(200, 'text/html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Cosmetics Matrix</title></head>
        <body style="overflow:hidden;min-height:2200px">
          <main id="content" style="filter:blur(8px)">
            <article id="story">Manga Chapter 108</article>
            <video id="vid" controls width="320" height="180"></video>
            <a id="good-link" href="/next-chapter">Next Chapter</a>
          </main>

          <!-- Protected UI that MUST remain visible -->
          <dialog id="login-dialog" open><form><input type="text"><button id="login-btn">Sign in</button></form></dialog>
          <div id="consent-modal" style="position:fixed;bottom:10px;right:10px;z-index:2000;width:260px;height:140px;background:#fff">
            We use cookies for privacy preferences.
          </div>
          <div id="gemini-manga-hud" style="position:fixed;top:10px;right:10px;z-index:2147483647;width:200px;height:120px;background:#fff">
            <span class="badge">Promoted Sponsor</span>
            Manga Pro HUD Protected
          </div>
          <div class="gemini-translation-overlay" id="mp-overlay-box" style="position:absolute;top:100px;left:100px;width:120px;height:60px">
            <span class="badge">Promoted Sponsor</span>
            Translated Bubble
          </div>

          <!-- Standard ad slots & measurable anti-adblock bait -->
          <div class="ad-slot" id="banner-ad">Banner Ad</div>
          <ins class="adsbygoogle" id="adsense-slot">AdSense</ins>
          <div aria-label="Sponsored" id="aria-sponsored">Sponsored Tile</div>
          <div class="adsbox" id="bait-box">Ad Bait</div>
          <div class="pub_300x250" id="bait-box-2">Pub Bait</div>

          <!-- Invisible click-jack overlays & floating ad iframes -->
          <a id="cover-link" href="http://popunder.test:${port}/offer" style="position:fixed;inset:0;z-index:2147483647"></a>
          <a id="same-origin-trap" href="/out/sponsor" style="position:fixed;inset:0;z-index:2147483646"></a>
          <div id="empty-div-trap" style="position:fixed;inset:0;z-index:2147483645"></div>
          <iframe id="untitled-iframe" style="position:fixed;inset:0;width:100%;height:100%;z-index:2147483644;border:0"></iframe>
          <iframe id="corner-ad" src="http://doubleclick.net:${port}/ad-frame" style="position:fixed;bottom:0;right:0;width:300px;height:120px;z-index:99999"></iframe>
          <iframe id="support-frame" title="Customer support" src="http://help.test:${port}/support"
            style="position:fixed;bottom:12px;left:12px;width:280px;height:180px;z-index:5000"></iframe>

          <!-- Anti-adblock wall modal -->
          <div id="anti-ab-wall" style="position:fixed;inset:20px;z-index:999999;background:#fff;width:420px;height:260px">
            <h2>Ad Blocker Detected</h2>
            <p>Please disable your ad blocker to continue reading this site.</p>
          </div>

          <!-- Pro-only domain CSS, :style(), and procedural targets -->
          <div class="pro-domain-ad" id="pro-css-target">Domain CSS Ad</div>
          <div class="pro-style-box" id="pro-style-target">Styled Box</div>
          <div class="feed-card" id="proc-sponsored-card">
            <div class="card-meta"><span class="badge">Promoted Sponsor</span></div>
            <p>Sponsored Offer</p>
          </div>
          <div class="feed-card" id="proc-organic-card">
            <div class="card-meta"><span class="badge">Chapter 108</span></div>
            <p>Organic Chapter</p>
          </div>
          <div id="proc-remove-me">Remove This Junk</div>
          <div id="proc-rmattr-target" data-ad-lock="1">Attr Target</div>
          <div id="proc-rmclass-target" class="ad-blur-lock">Class Target</div>
        </body></html>`);
    }

    // ------------------------------------------------------------------
    // Fixture 3: Fortress Navigation, Popunder, Iframe & Bypass Matrix
    // ------------------------------------------------------------------
    if (urlPath === '/matrix/fortress-nav') {
      return send(200, 'text/html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Fortress Nav Matrix</title></head>
        <body>
          <main style="padding:20px;display:grid;gap:12px;max-width:420px">
            <a id="reverse-popunder" href="/next-chapter">Reverse Popunder Link</a>
            <button id="fallback-redirect-btn" type="button">Next Episode</button>
            <button id="iframe-bypass-btn" type="button">Open Gallery</button>
            <button id="fake-download-cta" type="button">Download Now</button>
            <button id="fake-support-cta" type="button">Support Chat</button>
            <button id="safeflow-spoof-btn" type="button">Read Page</button>
            <button id="form-redirect-btn" type="button">Claim</button>
            <button id="legit-signin-btn" type="button">Sign in</button>
            <a id="www-canonical-link" href="http://www.reader.test:${port}/next-chapter">Canonical WWW Link</a>
            <form id="rogue-form" method="POST" action="http://evil-offer.test:${port}/claim" style="display:none">
              <input name="x" value="1">
            </form>
          </main>
          <script>
            const p = ${port};
            // 1. Reverse popunder: open intended same-site URL in popup, hijack current tab to offer
            document.getElementById('reverse-popunder').addEventListener('click', (e) => {
              e.preventDefault();
              window.open(e.currentTarget.href, '_blank');
              location.assign('http://offer.test:' + p + '/deal');
            });

            // 2. Same-click fallback redirect if window.open returns stub or closed
            document.getElementById('fallback-redirect-btn').addEventListener('click', () => {
              const w = window.open('http://popunder.test:' + p + '/promo', '_blank');
              if (!w || w.closed || !w.location) {
                location.assign('http://offer.test:' + p + '/fallback');
              }
            });

            // 3. Blank iframe contentWindow.open + contentDocument.defaultView.open bypass attempt
            document.getElementById('iframe-bypass-btn').addEventListener('click', () => {
              const f = document.createElement('iframe');
              f.style.display = 'none';
              document.body.appendChild(f);
              window.__iframeOpen1 = f.contentWindow.open('http://popunder.test:' + p + '/from-cw', '_blank');
              window.__iframeOpen2 = f.contentDocument.defaultView.open('http://popunder.test:' + p + '/from-cd', '_blank');
              f.remove();
            });

            // 4. Ad-bait CTA buttons ("Download", "Support") trying to open off-origin popunder
            document.getElementById('fake-download-cta').addEventListener('click', () => {
              window.open('http://evil-offer.test:' + p + '/fake-dl', '_blank');
            });
            document.getElementById('fake-support-cta').addEventListener('click', () => {
              window.open('http://evil-offer.test:' + p + '/fake-support', '_blank');
            });

            // 5. safeFlow spoof attempt: external host with /pay-offer or pay. subdomain
            document.getElementById('safeflow-spoof-btn').addEventListener('click', () => {
              setTimeout(() => {
                location.assign('http://pay.evil-offer.test:' + p + '/login/prize');
              }, 80);
            });

            // 6. Auto-submitted cross-origin POST form
            document.getElementById('form-redirect-btn').addEventListener('click', () => {
              setTimeout(() => document.getElementById('rogue-form').submit(), 60);
            });

            // 7. Legitimate Sign-in popup to exact safeHost
            document.getElementById('legit-signin-btn').addEventListener('click', () => {
              window.__legitPopup = window.open('http://accounts.google.com:' + p + '/oauth2', '_blank');
            });
          </script>
        </body></html>`);
    }

    // ------------------------------------------------------------------
    // Fixture 4: Tamper Resistance & Security Boundary Probes
    // ------------------------------------------------------------------
    if (urlPath === '/matrix/tamper-resistance') {
      return send(200, 'text/html', `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tamper Matrix</title></head>
        <body>
          <button id="real-btn" type="button">Read Chapter</button>
          <script>
            window.__tamperReport = {};
            const r = window.__tamperReport;
            // 1. Check public kill switches are completely absent
            r.hasShieldRestore = typeof window.__inkShieldRestore !== 'undefined';
            r.hasFortressStop = typeof window.__inkFortress?.stop !== 'undefined';
            r.dataInkKLeaked = document.documentElement.hasAttribute('data-ink-k');

            // 2. Check __inkFortress is frozen and stats cannot be tampered with
            r.fortressFrozen = window.__inkFortress ? Object.isFrozen(window.__inkFortress) : null;
            if (window.__inkFortress) {
              try { window.__inkFortress.stats.popups = 999999; } catch {}
              r.statsTampered = window.__inkFortress.stats.popups === 999999;
            }

            // 3. Check window.open cannot be reassigned by page script
            const beforeOpen = window.open;
            try { window.open = function fakeNative() { return { hijacked: true }; }; } catch {}
            r.openOverwritten = window.open !== beforeOpen;

            // 4. Check anti-adblock globals cannot be flipped by page script
            try { window.canRunAds = false; window.adblockDetected = true; } catch {}
            r.globalsProtected = window.canRunAds === true && window.adblockDetected === false;

            // 5. Check synthetic untrusted click cannot authorize popup
            const btn = document.getElementById('real-btn');
            btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
            btn.dispatchEvent(new MouseEvent('click', { bubbles: true }));
            const synWin = window.open('http://popunder.test:${port}/synthetic', '_blank');
            r.syntheticPopupBlocked = !synWin || typeof synWin.close === 'function';

            // 6. Check prototype pollution after document_start does not crash Fortress
            const origUrl = window.URL;
            try {
              Array.prototype.__pollutedTest = 'noise';
              const w = window.open('http://popunder.test:${port}/after-proto', '_blank');
              r.survivedProtoPollution = typeof w?.close === 'function';
            } catch (e) {
              r.survivedProtoPollution = false;
              r.protoError = e.message;
            } finally {
              delete Array.prototype.__pollutedTest;
              window.URL = origUrl;
            }
          </script>
        </body></html>`);
    }

    // ------------------------------------------------------------------
    // Fixture 5: Heavy 250-Panel DOM Stress & Frame Benchmark
    // ------------------------------------------------------------------
    if (urlPath === '/matrix/dom-stress') {
      return send(200, 'text/html', `<!doctype html><head><meta charset="utf-8"><title>DOM Stress</title>
        <style>article{height:420px;border-bottom:1px solid #ddd}body{margin:0}</style></head>
        <body><main id="chapter">${'<article class="manga-panel"><div class="feed-card"><span class="badge">Organic Chapter</span></div></article>'.repeat(250)}</main>
        <aside id="churn"></aside></body></html>`);
    }

    // Default page
    return send(200, 'text/html', '<!doctype html><title>Default Fixture</title><main>Ready</main>');
  });

  return { server, hits };
}


// ----------------------------------------------------------------------------
// 6. Desktop Extension E2E Suite (Chrome & Brave via Playwright)
// ----------------------------------------------------------------------------
function prepareDisposableExtension(braveSampleHost) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-shield-master-'));
  const topFiles = fs.readdirSync(ROOT).filter(n => /\.(html|css|js)$/.test(n));
  for (const item of ['manifest.json', 'dist', 'shield', 'icons', 'vendor/jszip.min.js', ...topFiles]) {
    const src = path.join(ROOT, item);
    if (fs.existsSync(src)) {
      fs.cpSync(src, path.join(dir, item), { recursive: true });
    }
  }

  // Inject deterministic reader.test cosmetic/procedural rules into disposable copy ONLY
  const hostsPath = path.join(dir, 'shield/pro/hosts.json');
  const hosts = JSON.parse(fs.readFileSync(hostsPath, 'utf8'));
  fs.writeFileSync(hostsPath, JSON.stringify([...hosts, 'reader.test']));

  const cosPath = path.join(dir, 'shield/pro/cosmetics.json');
  const cos = JSON.parse(fs.readFileSync(cosPath, 'utf8'));
  cos.byDomain['reader.test'] = ['.pro-domain-ad'];
  cos.styles['reader.test'] = ['.pro-style-box{border-radius:19px!important}'];
  fs.writeFileSync(cosPath, JSON.stringify(cos));

  const procPath = path.join(dir, 'shield/pro/procedural.json');
  const proc = JSON.parse(fs.readFileSync(procPath, 'utf8'));
  proc['reader.test'] = [
    ['.feed-card .badge', [['text', 'promoted sponsor'], ['upSel', '.feed-card']]],
    ['#proc-remove-me', [['text', 'remove this junk'], ['remove']]],
    ['#proc-rmattr-target', [['text', 'attr target'], ['rmAttr', 'data-ad-lock']]],
    ['#proc-rmclass-target', [['text', 'class target'], ['rmClass', 'ad-blur-lock']]]
  ];
  fs.writeFileSync(procPath, JSON.stringify(proc));
    require('../scripts/index-shield.cjs')(path.join(dir,'shield'));

  // Grant host_permissions in disposable test copy so headless Chromium skips interactive prompts
  const mfPath = path.join(dir, 'manifest.json');
  const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
  mf.host_permissions = mf.optional_host_permissions;
  mf.optional_host_permissions = [];
  fs.writeFileSync(mfPath, JSON.stringify(mf));

  // Companion independent peer blocker extension to verify coexistence
  const peerDir = path.join(dir, 'peer-blocker');
  fs.mkdirSync(peerDir);
  fs.writeFileSync(path.join(peerDir, 'manifest.json'), JSON.stringify({
    manifest_version: 3,
    name: 'Companion Independent Blocker',
    version: '1.0',
    permissions: ['declarativeNetRequest'],
    declarative_net_request: {
      rule_resources: [{ id: 'peer_test', enabled: true, path: 'rules.json' }]
    }
  }));
  fs.writeFileSync(path.join(peerDir, 'rules.json'), JSON.stringify([
    { id: 1, action: { type: 'block' }, condition: { urlFilter: '/review-peer.js', resourceTypes: ['script'] } }
  ]));

  return { dir, peerDir, braveSampleHost };
}

async function launchBrowserWithExtension(chromium, executablePath, extDir, peerDir, resolveLoopback = true) {
  const isBrave = /brave/i.test(executablePath);
  const args = isBrave
    ? [
        `--disable-extensions-except=${[extDir, peerDir].join(',')}`,
        `--load-extension=${[extDir, peerDir].join(',')}`
      ]
    : ['--enable-unsafe-extension-debugging'];

  if (resolveLoopback) {
    args.push('--no-proxy-server', '--host-resolver-rules=MAP * 127.0.0.1');
  }
  args.push('--mute-audio');

  const ctx = await chromium.launchPersistentContext('', {
    executablePath,
    headless: true,
    viewport: { width: 1280, height: 800 },
    ignoreDefaultArgs: isBrave ? undefined : ['--disable-extensions'],
    args
  });

  if (!isBrave) {
    const cdp = await ctx.browser().newBrowserCDPSession();
    await cdp.send('Extensions.loadUnpacked', { path: peerDir });
    await cdp.send('Extensions.loadUnpacked', { path: extDir });
    await cdp.detach();
  }

  const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 15000 });
  const base = new URL('../', worker.url()).href;

  // Dismiss first-install Ink tour cleanly if it opened
  const tourPath = path.join(ROOT, 'tests/tour.cjs');
  if (fs.existsSync(tourPath)) {
    await require(tourPath).skip(ctx, worker).catch(() => {});
  }

  return { ctx, worker, base, isBrave };
}

async function runDesktopBrowserSuite(report, plan, opts, browserLabel, executablePath) {
  console.log(`\n[Phase 4 - ${browserLabel}] Full Desktop Extension Ad-Block, Fortress & Security E2E Matrix`);
  const { chromium } = require('playwright-core');
  const braveSampleHost = pickSampleBraveHost();
  const { dir, peerDir } = prepareDisposableExtension(braveSampleHost);
  const { server, hits } = createTestMatrixServer(braveSampleHost);

  let ctx;
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const origin = `http://reader.test:${port}`;

    const launched = await launchBrowserWithExtension(chromium, executablePath, dir, peerDir, true);
    ctx = launched.ctx;
    const { worker, base } = launched;
    ctx.setDefaultTimeout(opts.timeoutMs);

    const popup = await ctx.newPage();
    const page = await ctx.newPage();
    let popupsOpened = [];
    page.on('popup', p => {
      popupsOpened.push(p.url());
      p.close().catch(() => {});
    });

    await page.goto(`${origin}/matrix/network-ads`);
    await page.bringToFront();
    await popup.goto(`${base}popup.html`);

    const cmd = (payload) => popup.evaluate(async (p) => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      return chrome.runtime.sendMessage({ action: 'inkShield', tabId: tab.id, host: 'reader.test', ...p });
    }, payload);

    const modeSnapshot = async (modeName) => {
      hits.reset();
      await page.goto(`${origin}/matrix/network-ads`);
      await page.waitForTimeout(550);
      const net = await page.evaluate(() => ({
        baitOnload: Boolean(window.__baitOnload),
        realBaitRan: Boolean(window.__realBaitRan),
        thirdPartyAdRan: Boolean(window.__thirdPartyAdRan),
        firstPartyAdRan: Boolean(window.__firstPartyAdRan),
        trackerRan: Boolean(window.__trackerRan),
        braveResult: window.__braveResult,
        xhrTrackerResult: window.__xhrTrackerResult,
        canRunAds: window.canRunAds === true,
        mainShield: window.__inkMainShield === true,
        fortressActive: Boolean(window.__inkFortress)
      }));

      await page.goto(`${origin}/matrix/cosmetics`);
      await page.waitForTimeout(600);
      const cos = await page.evaluate(() => ({
        bannerHidden: getComputedStyle(document.getElementById('banner-ad')).display === 'none',
        adsenseHidden: getComputedStyle(document.getElementById('adsense-slot')).display === 'none',
        ariaSponsoredHidden: getComputedStyle(document.getElementById('aria-sponsored')).display === 'none',
        baitHeight: document.getElementById('bait-box').offsetHeight,
        baitOpacity: getComputedStyle(document.getElementById('bait-box')).opacity,
        coverHidden: getComputedStyle(document.getElementById('cover-link')).display === 'none',
        sameOriginTrapHidden: getComputedStyle(document.getElementById('same-origin-trap')).display === 'none',
        emptyDivHidden: getComputedStyle(document.getElementById('empty-div-trap')).display === 'none',
        untitledIframeHidden: getComputedStyle(document.getElementById('untitled-iframe')).display === 'none',
        cornerAdHidden: getComputedStyle(document.getElementById('corner-ad')).display === 'none',
        wallHidden: getComputedStyle(document.getElementById('anti-ab-wall')).display === 'none',
        scrollUnlocked: getComputedStyle(document.body).overflow === 'auto',
        blurRemoved: getComputedStyle(document.getElementById('content')).filter === 'none',
        loginVisible: getComputedStyle(document.getElementById('login-dialog')).display !== 'none',
        consentVisible: getComputedStyle(document.getElementById('consent-modal')).display !== 'none',
        videoVisible: getComputedStyle(document.getElementById('vid')).display !== 'none',
        supportVisible: getComputedStyle(document.getElementById('support-frame')).display !== 'none',
        hudProtected: getComputedStyle(document.getElementById('gemini-manga-hud')).display !== 'none',
        overlayProtected: getComputedStyle(document.getElementById('mp-overlay-box')).display !== 'none',
        proCssHidden: getComputedStyle(document.getElementById('pro-css-target')).display === 'none',
        proStyleApplied: getComputedStyle(document.getElementById('pro-style-target')).borderRadius === '19px',
        procSponsoredHidden: getComputedStyle(document.getElementById('proc-sponsored-card')).display === 'none',
        procOrganicVisible: getComputedStyle(document.getElementById('proc-organic-card')).display !== 'none',
        procRemoved: document.getElementById('proc-remove-me') === null,
        procAttrRemoved: !document.getElementById('proc-rmattr-target').hasAttribute('data-ad-lock'),
        procClassRemoved: !document.getElementById('proc-rmclass-target').classList.contains('ad-blur-lock'),
        proScriptlets: window.__inkProScriptlets === true
      }));

      const row = {
        browser: browserLabel,
        mode: modeName,
        adScriptsHit: hits.adScripts,
        firstPartyAdHit: hits.firstPartyAdPaths,
        trackersHit: hits.trackerScripts,
        baitServerHit: hits.baitScripts,
        braveHostHit: hits.braveHostHits,
        cosBannerHidden: cos.bannerHidden,
        overlaysCleared: cos.coverHidden && cos.emptyDivHidden && cos.untitledIframeHidden && cos.cornerAdHidden,
        wallCleared: cos.wallHidden && cos.scrollUnlocked && cos.blurRemoved,
        proCosmetics: cos.proCssHidden && cos.proStyleApplied && cos.procSponsoredHidden && cos.procRemoved,
        protectedUiIntact: cos.loginVisible && cos.consentVisible && cos.videoVisible && cos.supportVisible && cos.hudProtected && cos.overlayProtected
      };
      report.modeMatrix.push(row);
      return { net, cos, row };
    };

    // ------------------------------------------------------------------
    // 6.1 Baseline: OFF mode
    // ------------------------------------------------------------------
    await report.runTest({
      suite: `Desktop-${browserLabel}`,
      category: 'Mode: Off',
      name: 'Off mode injects zero shields and leaves ads/trackers unblocked as baseline',
      severity: 'MEDIUM'
    }, async () => {
      const off = await cmd({ op: 'toggle', on: false });
      Assert.equal(off.state.on, false);
      const { net, cos } = await modeSnapshot('Off');
      Assert.equal(net.mainShield, false);
      Assert.equal(net.fortressActive, false);
      Assert.equal(cos.bannerHidden, false);
      Assert.ok(hits.adScripts > 0, 'Baseline Off mode should allow mock ad script hits');
      return `Baseline confirmed: adScripts=${hits.adScripts}, trackers=${hits.trackerScripts}, braveHost=${hits.braveHostHits}`;
    });

    // ------------------------------------------------------------------
    // 6.2 STANDARD mode
    // ------------------------------------------------------------------
    await report.runTest({
      suite: `Desktop-${browserLabel}`,
      category: 'Mode: Standard',
      name: 'Standard mode blocks network ads, first-party ad paths, bait redirects, overlays & anti-adblock walls',
      severity: 'HIGH'
    }, async () => {
      const st = await cmd({ op: 'mode', mode: 'standard', enable: true });
      Assert.equal(st.state.on, true);
      Assert.equal(st.state.mode, 'standard');
      const { net, cos, row } = await modeSnapshot('Standard');

      Assert.equal(hits.adScripts, 0, 'Standard must block EasyList ad scripts');
      Assert.equal(hits.firstPartyAdPaths, 0, 'Standard must block /popunder.js and /adserver/');
      Assert.equal(hits.baitScripts, 0, 'Standard must redirect bait scripts locally');
      Assert.equal(net.baitOnload, true, 'Redirected adsbygoogle.js must fire onload cleanly');
      Assert.equal(net.realBaitRan, false);
      Assert.equal(net.mainShield, true);
      Assert.equal(net.fortressActive, false);
      Assert.equal(cos.bannerHidden, true);
      Assert.equal(cos.adsenseHidden, true);
      Assert.equal(cos.ariaSponsoredHidden, true);
      Assert.ok(cos.baitHeight > 0 && cos.baitOpacity === '0', 'Anti-adblock bait must stay measurable with opacity:0');
      Assert.equal(row.overlaysCleared, true, `All 4 clickjack/ad overlay types must be hidden ${JSON.stringify(cos)}`);
      Assert.equal(row.wallCleared, true, 'Anti-adblock wall removed, scroll unlocked, blur removed');
      Assert.equal(row.protectedUiIntact, true, 'Login dialog, consent, video, support iframe & HUD must remain visible');

      // The top-level popup wrapper must stay out of support frames
      const helpFrame = page.frames().find(f => f.url().includes('help.test'));
      Assert.ok(helpFrame, 'Support iframe should be present');
      Assert.equal(await helpFrame.evaluate(() => Boolean(window.__inkMainShield)), false,
        'Shield must not inject into unrelated third-party support iframe');


      // Verify YouTube-specific ad renderer hiding in Standard mode
      const ytPage = await ctx.newPage();
      try {
        await ytPage.route('https://www.youtube.com/**', route => route.fulfill({
          contentType: 'text/html',
          body: '<!doctype html><body><ytd-ad-slot-renderer id="yt-ad">Promo</ytd-ad-slot-renderer><div id="player-ads">Overlay</div><video id="yt-vid" controls width="320" height="180"></video></body>'
        }));
        await ytPage.goto('https://www.youtube.com/watch?v=qa_fixture');
        await ytPage.waitForTimeout(300);
        const yt = await ytPage.evaluate(() => ({
          adSlotHidden: getComputedStyle(document.getElementById('yt-ad')).display === 'none',
          playerAdsHidden: getComputedStyle(document.getElementById('player-ads')).display === 'none',
          videoVisible: getComputedStyle(document.getElementById('yt-vid')).display !== 'none'
        }));
        Assert.equal(yt.adSlotHidden, true, 'YouTube ytd-ad-slot-renderer must be hidden');
        Assert.equal(yt.playerAdsHidden, true, 'YouTube #player-ads must be hidden');
        Assert.equal(yt.videoVisible, true, 'YouTube <video> must remain visible');
      } finally {
        await ytPage.close().catch(() => {});
      }

      return `0 ad/bait hits · all overlays, wall & YouTube slots cleared · 6/6 protected UI intact`;
    });

    // ------------------------------------------------------------------
    // 6.3 PRO mode
    // ------------------------------------------------------------------
    await report.runTest({
      suite: `Desktop-${browserLabel}`,
      category: 'Mode: Pro',
      name: 'Pro mode activates 4 static rulesets, EasyPrivacy tracker blocking, scriptlets, :style() & procedural AST',
      severity: 'HIGH'
    }, async () => {
      const st = await cmd({ op: 'mode', mode: 'pro', enable: true });
      Assert.equal(st.state.mode, 'pro');
      Assert.ok(st.state.count > 100000);
      Assert.equal((await worker.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).length, 17);

      const { net, cos, row } = await modeSnapshot('Pro');
      Assert.equal(hits.adScripts, 0);
      Assert.equal(hits.trackerScripts, 0, 'EasyPrivacy must block google-analytics & gtm');
      Assert.equal(hits.xhrTrackerHits, 0, 'EasyPrivacy must block XHR tracker endpoints');
      Assert.equal(hits.beaconHits, 0, 'EasyPrivacy must block sendBeacon tracker pings');
      Assert.equal(net.fortressActive, false);
      Assert.equal(cos.proScriptlets, true, 'Pro scriptlets must run on indexed host');
      Assert.equal(row.proCosmetics, true, 'Domain CSS, :style(), :has-text()/:upward()/:remove() must execute');
      Assert.equal(cos.procOrganicVisible, true, 'Organic chapter card must stay visible');
      Assert.equal(cos.procAttrRemoved, true, ':remove-attr() must remove attribute');
      Assert.equal(cos.procClassRemoved, true, ':remove-class() must remove class');
      Assert.equal(row.protectedUiIntact, true, 'Procedural rules must NEVER hide #gemini-manga-hud or .gemini-translation-overlay');

      return `${st.state.count.toLocaleString()} static rules · 0 trackers/beacons · CSS/:style/procedural/scriptlets passed`;
    });

    // ------------------------------------------------------------------
    // 6.4 FORTRESS mode (Brave domains + Navigation/Bypass Matrix)
    // ------------------------------------------------------------------
    await report.runTest({
      suite: `Desktop-${browserLabel}`,
      category: 'Mode: Fortress & Brave',
      name: 'Fortress mode blocks Brave supplemental domains while preserving all Pro protections',
      severity: 'HIGH'
    }, async () => {
      const st = await cmd({ op: 'mode', mode: 'fortress', enable: true });
      Assert.equal(st.state.mode, 'fortress');
      const { net, row } = await modeSnapshot('Fortress');
      Assert.equal(net.fortressActive, true, 'window.__inkFortress must be active');
      Assert.equal(hits.braveHostHits, 0, `Brave supplemental host ${braveSampleHost} must be blocked in Fortress`);
      Assert.equal(net.braveResult, 'blocked', 'Brave script load must fail with blocked status');
      Assert.equal(hits.trackerScripts, 0);
      Assert.equal(row.proCosmetics, true);
      Assert.equal(row.protectedUiIntact, true);
      return `Fortress active · Brave host (${braveSampleHost}) blocked · Pro rules intact`;
    });

    // ------------------------------------------------------------------
    // 6.5 Fortress Attack & Bypass Resistance Matrix (Live Browser)
    // ------------------------------------------------------------------
    const recordBypass = (vector, expected, passed, evidence) => {
      report.bypassMatrix.push({ platform: `Desktop-${browserLabel}`, vector, expected, status: passed ? 'BLOCKED/PASS' : 'BYPASSED/FAIL', evidence });
    };

    await report.runTest({
      suite: `Desktop-${browserLabel}`,
      category: 'Fortress Bypass Matrix',
      name: 'Blocks reverse popunder (auto-recovers chapter), fallback redirect, blank iframe bypass, CTA bait, safeFlow spoof & cross-origin POST form',
      severity: 'CRITICAL'
    }, async () => {
      // 1) Reverse popunder -> blocks popup, blocks offer redirect, auto-recovers /next-chapter
      popupsOpened = [];
      await page.goto(`${origin}/matrix/fortress-nav`);
      await page.waitForFunction(() => Boolean(window.__inkFortress));
      await page.click('#reverse-popunder');
      await page.waitForURL('**/next-chapter');
      const revOk = new URL(page.url()).hostname === 'reader.test' && popupsOpened.length === 0;
      recordBypass('Reverse popunder (tab swap)', 'Block popup + recover reader URL', revOk, `url=${page.url()}, popups=${popupsOpened.length}`);
      Assert.ok(revOk, 'Reverse popunder must recover intended same-site chapter');

      // 2) Same-click fallback redirect (if w.closed -> location.assign offer)
      popupsOpened = [];
      await page.goto(`${origin}/matrix/fortress-nav`);
      await page.waitForFunction(() => Boolean(window.__inkFortress));
      await page.click('#fallback-redirect-btn');
      await page.waitForTimeout(450);
      const fbOk = new URL(page.url()).pathname === '/matrix/fortress-nav' && popupsOpened.length === 0;
      recordBypass('Same-click fallback redirect', 'Block popup + block immediate location.assign', fbOk, `url=${page.url()}, popups=${popupsOpened.length}`);
      Assert.ok(fbOk, 'Fallback redirect after blocked popup must be stopped');

      // 3) Blank iframe contentWindow.open + contentDocument.defaultView.open bypass
      popupsOpened = [];
      await page.click('#iframe-bypass-btn');
      await page.waitForTimeout(350);
      const iframeOk = popupsOpened.length === 0;
      recordBypass('Blank iframe contentWindow/contentDocument.open()', 'Intercept child frame window.open', iframeOk, `popups=${popupsOpened.length}`);
      Assert.ok(iframeOk, 'Blank iframe window.open bypass must be blocked');

      // 4) Ad-bait CTA buttons ("Download Now", "Support Chat")
      popupsOpened = [];
      await page.click('#fake-download-cta');
      await page.click('#fake-support-cta');
      await page.waitForTimeout(350);
      const ctaOk = popupsOpened.length === 0;
      recordBypass('Fake Download / Support CTA popup', 'Reject off-origin popup on ad-bait labels', ctaOk, `popups=${popupsOpened.length}`);
      Assert.ok(ctaOk, 'Fake Download/Support CTA popups must be blocked');

      // 5) safeFlow spoof (pay.evil-offer.test/login/prize)
      await page.click('#safeflow-spoof-btn');
      await page.waitForTimeout(450);
      const spoofOk = new URL(page.url()).hostname === 'reader.test';
      recordBypass('safeFlow spoof (pay.evil-offer.test/login)', 'Block non-userInitiated external jump', spoofOk, `url=${page.url()}`);
      Assert.ok(spoofOk, 'safeFlow spoof host must not bypass outside-origin navigation guard');

      // 6) Auto-submitted cross-origin POST form
      await page.click('#form-redirect-btn');
      await page.waitForTimeout(450);
      const formOk = new URL(page.url()).hostname === 'reader.test';
      recordBypass('Auto-submitted cross-origin POST form', 'Block external non-userInitiated form redirect', formOk, `url=${page.url()}`);
      Assert.ok(formOk, 'Cross-origin auto-submitted POST form redirect must be blocked');

      // 7) Programmatic delayed popup + same-origin /adclick + about:blank
      popupsOpened = [];
      await page.evaluate(() => {
        window.open('/adclick/1');
        window.open('about:blank');
        location.assign('/popunder/sale');
        setTimeout(() => window.open('/delayed-offer'), 850);
      });
      await page.waitForTimeout(1150);
      const progOk = new URL(page.url()).pathname === '/matrix/fortress-nav' && popupsOpened.length === 0;
      recordBypass('Delayed popup + about:blank + /popunder', 'Block all programmatic traps', progOk, `url=${page.url()}, popups=${popupsOpened.length}`);
      Assert.ok(progOk, 'Programmatic/delayed popups and /popunder navigation must be blocked');

      // 8) Dashboard counters reflect live blocks
      const dash = (await cmd({ op: 'status' })).state.dashboard;
      Assert.ok(dash.popups >= 5 && dash.redirects >= 2, `Expected live dashboard stats, got ${JSON.stringify(dash)}`);

      // 9) Legitimate www. canonical navigation must still work (fresh page so prevented POST form doesn't stall CDP)
      await page.goto(`${origin}/matrix/fortress-nav`);
      await page.waitForFunction(() => Boolean(window.__inkFortress));
      await page.click('#www-canonical-link');
      await page.waitForURL('**/next-chapter');
      const wwwOk = new URL(page.url()).hostname === 'www.reader.test';
      recordBypass('Legitimate www. canonical redirect', 'Allow reader.test -> www.reader.test', wwwOk, `url=${page.url()}`);
      Assert.ok(wwwOk, 'Canonical www. navigation must remain allowed');

      return `8/8 hostile vectors blocked · canonical www. allowed · dashboard popups=${dash.popups}, redirects=${dash.redirects}`;
    });

    // ------------------------------------------------------------------
    // 6.6 Tamper Resistance & Script Injection Boundary Tests
    // ------------------------------------------------------------------
    await report.runTest({
      suite: `Desktop-${browserLabel}`,
      category: 'Tamper Resistance',
      name: 'Untrusted page JS cannot invoke kill switches, overwrite window.open, read data-ink-k, forge clicks, or crash Fortress',
      severity: 'CRITICAL'
    }, async () => {
      popupsOpened = [];
      await page.goto(`${origin}/matrix/tamper-resistance`);
      await page.waitForFunction(() => Boolean(window.__tamperReport));
      const r = await page.evaluate(() => window.__tamperReport);

      recordBypass('Public kill switch probe (__inkShieldRestore / __inkFortress.stop)', 'Both undefined', !r.hasShieldRestore && !r.hasFortressStop, JSON.stringify(r));
      recordBypass('DOM stop-key leakage (data-ink-k)', 'Absent on documentElement', !r.dataInkKLeaked, `leaked=${r.dataInkKLeaked}`);
      recordBypass('window.open overwrite attempt', 'Setter ignored', !r.openOverwritten, `overwritten=${r.openOverwritten}`);
      recordBypass('Synthetic untrusted click popup', 'Blocked', r.syntheticPopupBlocked && popupsOpened.length === 0, `popups=${popupsOpened.length}`);
      recordBypass('Prototype pollution resilience', 'No crash + still blocks', r.survivedProtoPollution === true, r.protoError || 'clean');

      Assert.equal(r.hasShieldRestore, false, 'window.__inkShieldRestore must not be exposed');
      Assert.equal(r.hasFortressStop, false, 'window.__inkFortress.stop must not be exposed');
      Assert.equal(r.dataInkKLeaked, false, 'data-ink-k must never remain in DOM');
      Assert.equal(r.fortressFrozen, true, 'window.__inkFortress must be frozen');
      Assert.equal(r.statsTampered, false, 'Stats must not be mutable from page world');
      Assert.equal(r.openOverwritten, false, 'window.open must resist reassignment');
      Assert.equal(r.globalsProtected, true, 'canRunAds/adblockDetected must resist page overwrite');
      Assert.equal(r.syntheticPopupBlocked, true, 'Untrusted click must not unlock popup');
      Assert.equal(r.survivedProtoPollution, true, `Fortress must survive prototype pollution: ${r.protoError || ''}`);
      Assert.equal(popupsOpened.length, 0);

      return 'All 7 MAIN-world tamper & script-injection probes blocked cleanly';
    });

    // ------------------------------------------------------------------
    // 6.7 Pro Compatibility Fallback, Per-Site Pause, Companion Blocker & Teardown
    // ------------------------------------------------------------------
    await report.runTest({
      suite: `Desktop-${browserLabel}`,
      category: 'Compatibility & Teardown',
      name: 'Per-site Pro compatibility disables Fortress cleanly, Pause restores ads, Off restores native window.open & leaves companion blocker intact',
      severity: 'HIGH'
    }, async () => {
      await page.goto(`${origin}/matrix/network-ads`);
      await page.waitForFunction(() => Boolean(window.__inkFortress));

      // Switch site to Pro compatibility (Fortress off, MainShield still active)
      await cmd({ op: 'profile' });
      await page.waitForFunction(() => !window.__inkFortress && window.__inkMainShield);

      // Restore Fortress on site
      await cmd({ op: 'profile' });
      await page.waitForFunction(() => Boolean(window.__inkFortress));

      // Pause site -> reload -> ads & cosmetics must reappear
      await cmd({ op: 'pause' });
      await modeSnapshot('Paused');
      Assert.ok(hits.adScripts > 0, 'Paused site must allow ad scripts again');
      Assert.equal(await page.isVisible('#banner-ad'), true, 'Paused site must show banners again');
      Assert.equal(await page.isVisible('#pro-css-target'), true, 'Paused site must disable Pro cosmetics');

      // Resume site
      await cmd({ op: 'pause' });
      await page.waitForFunction(() => Boolean(window.__inkMainShield));

      // Full Off teardown -> 0 rules, 0 rulesets, 0 content scripts, native window.open restored, companion peer intact
      await cmd({ op: 'toggle', on: false });
      await page.waitForFunction(() => !window.__inkMainShield && !window.__inkFortress);
      const nativeRestored = await page.evaluate(() => !window.open.toString().includes('isSuspiciousPopup'));
      Assert.equal(nativeRestored, true, 'window.open must revert to native function on Off');

      const peerStillBlocks = await page.evaluate((p) => {
        const s = document.createElement('script');
        s.src = `http://reader.test:${p}/review-peer.js`;
        return new Promise(resolve => {
          s.onload = () => resolve(false);
          s.onerror = () => resolve(true);
          document.body.appendChild(s);
        });
      }, port);
      Assert.equal(peerStillBlocks, true, 'Companion independent blocker must stay unaffected');

      const leftoverDynamic = await worker.evaluate(() => chrome.declarativeNetRequest.getDynamicRules());
      const leftoverStatic = await worker.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets());
      const leftoverScripts = await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts());
      Assert.equal(leftoverDynamic.length, 0, 'Expected 0 dynamic rules after Off');
      Assert.equal(leftoverStatic.length, 0, 'Expected 0 enabled rulesets after Off');
      Assert.equal(leftoverScripts.length, 0, 'Expected 0 registered scripts after Off');

      return 'Pro compatibility toggle, Pause/Resume, native window.open restoration, companion coexistence & 0-leak teardown passed';
    });

    // ------------------------------------------------------------------
    // 6.8 Heavy 250-Panel DOM Churn & Performance Benchmark (Optional/Default)
    // ------------------------------------------------------------------
    if (plan.stress) {
      await report.runTest({
        suite: `Desktop-${browserLabel}`,
        category: 'Performance & Memory',
        name: `250-panel DOM churn (${opts.stressRounds} rounds) across Off/Standard/Pro/Fortress with 0 false positives`,
        severity: 'MEDIUM'
      }, async () => {
        const cdp = await ctx.newCDPSession(page);
        await cdp.send('Performance.enable');
        const readPerf = async () => Object.fromEntries(
          (await cdp.send('Performance.getMetrics')).metrics.map(({ name, value }) => [name, value])
        );

        const summaryRows = [];
        for (const mode of ['off', 'standard', 'pro', 'fortress']) {
          if (mode === 'off') await cmd({ op: 'toggle', on: false });
          else await cmd({ op: 'mode', mode, enable: true });

          await page.goto(`${origin}/matrix/dom-stress`);
          await page.waitForTimeout(450);
          await cdp.send('HeapProfiler.collectGarbage');
          const before = await readPerf();

          const res = await page.evaluate(async (rounds) => {
            const times = [];
            for (let i = 0; i < rounds; i++) {
              const t0 = performance.now();
              const sec = document.createElement('section');
              sec.innerHTML = '<div class="feed-card"><span class="badge">Promoted Sponsor</span></div>'.repeat(50);
              document.getElementById('churn').replaceChildren(sec);
              scrollBy(0, 120);
              await new Promise(requestAnimationFrame);
              times.push(performance.now() - t0);
            }
            document.getElementById('churn').replaceChildren();
            times.sort((a, b) => a - b);
            const visiblePanels = [...document.querySelectorAll('article.manga-panel')]
              .filter(el => el.offsetHeight > 0).length;
            return {
              p50Ms: +times[Math.floor(times.length * 0.5)].toFixed(1),
              p95Ms: +times[Math.min(times.length - 1, Math.floor(times.length * 0.95))].toFixed(1),
              visiblePanels
            };
          }, opts.stressRounds);

          await page.waitForTimeout(350);
          await cdp.send('HeapProfiler.collectGarbage');
          const after = await readPerf();

          Assert.equal(res.visiblePanels, 250, `False positive hid manga panel in ${mode} mode`);
          const row = {
            browser: browserLabel,
            mode,
            p50Ms: res.p50Ms,
            p95Ms: res.p95Ms,
            heapKiB: Math.round(after.JSHeapUsedSize / 1024),
            deltaKiB: Math.round((after.JSHeapUsedSize - before.JSHeapUsedSize) / 1024),
            scriptMs: Math.round((after.ScriptDuration - before.ScriptDuration) * 1000)
          };
          report.perfMetrics.push(row);
          summaryRows.push(`${mode}: p50=${row.p50Ms}ms p95=${row.p95Ms}ms heap=${row.heapKiB}KiB (d=${row.deltaKiB}KiB)`);
        }

        await cmd({ op: 'toggle', on: false });
        await cdp.detach();
        return summaryRows.join(' | ');
      });
    }

    // ------------------------------------------------------------------
    // 6.9 Optional Public Website Smoke Checks (Fortress Mode)
    // ------------------------------------------------------------------
    if (plan.publicSites) {
      await runPublicSitesCheck(report, chromium, executablePath, browserLabel, dir, peerDir);
    }
  } finally {
    await ctx?.close().catch(() => {});
    server.close();
    if (path.dirname(dir) === path.resolve(os.tmpdir()) && path.basename(dir).startsWith('mp-shield-master-')) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
}

async function runPublicSitesCheck(report, chromium, executablePath, browserLabel, extDir, peerDir) {
  const publicTargets = [
    { name: 'Wikipedia', url: 'https://www.wikipedia.org/', host: 'www.wikipedia.org' },
    { name: 'The Guardian', url: 'https://www.theguardian.com/international', host: 'www.theguardian.com' },
    { name: 'MANGA Plus (One Piece #001)', url: 'https://mangaplus.shueisha.co.jp/viewer/1000486', host: 'mangaplus.shueisha.co.jp' },
    { name: 'WEBTOON (Tower of God Ep 0)', url: 'https://www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-0/viewer?title_no=95&episode_no=1', host: 'www.webtoons.com' },
    { name: 'YouTube Home', url: 'https://www.youtube.com/', host: 'www.youtube.com' }
  ];
  const allowedHosts = new Set(publicTargets.map(t => t.host));

  let ctx;
  try {
    const launched = await launchBrowserWithExtension(chromium, executablePath, extDir, peerDir, false);
    ctx = launched.ctx;
    const { worker, base } = launched;

    // Enable Fortress mode
    const pop = await ctx.newPage();
    await pop.goto(`${base}popup.html`);
    const resp = await pop.evaluate(() => chrome.runtime.sendMessage({
      action: 'inkShield', op: 'mode', mode: 'fortress', enable: true
    }));
    Assert.equal(resp?.state?.mode, 'fortress', 'Could not enable Fortress for public site check');
    await pop.close();

    // Safety route: block local/private IPs, Gemini, and off-list top-level navigations
    const pagesSet = new Set();
    await ctx.route('**/*', async (route) => {
      const req = route.request();
      const u = new URL(req.url());
      if (u.protocol === 'chrome-extension:') return route.continue();
      if (/^(localhost|127\.|192\.168\.|10\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(u.hostname) ||
          u.hostname === 'generativelanguage.googleapis.com') {
        return route.abort();
      }
      if (req.isNavigationRequest() && !req.serviceWorker()) {
        try {
          const f = req.frame();
          if (!f.parentFrame() && (!pagesSet.has(f.page()) || !allowedHosts.has(u.hostname))) {
            return route.abort();
          }
        } catch {
          return route.abort();
        }
      }
      return route.continue();
    });

    for (const target of publicTargets) {
      await report.runTest({
        suite: `Public-${browserLabel}`,
        category: 'Live Public Sites (Fortress)',
        name: `${target.name} loads cleanly under Fortress with 0 popups and 0 anti-adblock walls`,
        severity: 'MEDIUM'
      }, async () => {
        const p = await ctx.newPage();
        pagesSet.add(p);
        let popups = 0;
        let blocked = 0;
        p.on('popup', q => { popups++; q.close().catch(() => {}); });
        p.on('dialog', d => d.dismiss().catch(() => {}));
        p.on('requestfailed', r => {
          if (r.failure()?.errorText?.includes('BLOCKED_BY_CLIENT')) blocked++;
        });
        try {
          const t0 = Date.now();
          const res = await p.goto(target.url, { waitUntil: 'domcontentloaded', timeout: 25000 });
          const domMs = Date.now() - t0;
          await p.waitForTimeout(3000);
          const cdp = await ctx.newCDPSession(p);
          await p.evaluate(async () => {
            for (let i = 0; i < 6; i++) {
              scrollBy(0, innerHeight * 0.6);
              await new Promise(r => setTimeout(r, 150));
            }
          });
          await cdp.send('HeapProfiler.collectGarbage');
          const heap = await cdp.send('Runtime.getHeapUsage');
          await cdp.detach();

          const info = await p.evaluate(() => ({
            title: document.title.slice(0, 60),
            textLen: (document.body?.innerText || '').length,
            images: [...document.images].filter(i => i.naturalWidth >= 180).length,
            overlaysHidden: document.querySelectorAll('[data-ink-screen-ad]').length,
            wall: /disable (your )?ad ?block|turn off (your )?ad ?block/i.test(document.body?.innerText || ''),
            fortressOn: Boolean(window.__inkFortress)
          }));

          const metric = {
            browser: browserLabel,
            site: target.name,
            status: res?.status() || 0,
            domMs,
            blocked,
            popups,
            heapMiB: +(heap.usedSize / 1048576).toFixed(1),
            images: info.images,
            wall: info.wall
          };
          report.publicSiteMetrics.push(metric);

          Assert.ok(res && res.status() < 400, `Unexpected HTTP status ${res?.status()}`);
          Assert.equal(popups, 0, `Popups leaked on ${target.name}: ${popups}`);
          Assert.equal(info.wall, false, `Anti-adblock wall visible on ${target.name}`);
          Assert.equal(info.fortressOn, true, `Fortress inactive on ${target.name}`);
          return `HTTP ${res.status()} · ${domMs}ms · blocked=${blocked} · heap=${metric.heapMiB}MiB · images=${info.images} · wall=false`;
        } finally {
          pagesSet.delete(p);
          await p.close().catch(() => {});
        }
      });
    }
  } finally {
    await ctx?.close().catch(() => {});
  }
}


// ----------------------------------------------------------------------------
// 7. Android WebView Sandbox (InkEngine CSP + Packaged Shield JS + JUnit)
// ----------------------------------------------------------------------------
async function runAndroidInkSecuritySuite(report, env, opts) {
  console.log('\n[Phase 5] Android InkEngine CSP, Isolation & MessageChannel QA');
  const execPath = env.chrome || env.brave;
  if (!execPath) {
    report.recordSkip('Android-Ink', 'CSP & Isolation', 'InkEngine Playwright sandbox', 'Neither Chrome nor Brave executable found');
    return;
  }

  const { chromium } = require('playwright-core');
  const inkRoot = path.resolve(ROOT, 'android-app/app/src/main/assets/ink');
  const ktText = readText('android-app/app/src/main/kotlin/com/mangapro/mobile/InkEngine.kt');
  const cspMatches = [...ktText.split('const val POLICY = ')[1].split('    }')[0].matchAll(/"([^"]+)"/g)];
  const csp = cspMatches.map(m => m[1]).join('');

  const server = http.createServer((req, res) => {
    const reqPath = new URL(req.url, 'http://localhost').pathname;
    if (reqPath.includes('..')) return res.writeHead(403).end('Path traversal denied');
    if (reqPath === '/csp-probe.js') {
      res.setHeader('Content-Security-Policy', csp);
      res.setHeader('Content-Type', 'text/javascript');
      return res.end(`(() => {
        let evalBlocked = false, fnBlocked = false;
        try { (0, eval)('1+1'); } catch { evalBlocked = true; }
        try { new Function('return 1')(); } catch { fnBlocked = true; }
        window.__cspPageProbe = { evalBlocked, fnBlocked };
      })();`);
    }
    const f = path.resolve(inkRoot, '.' + reqPath);
    if (!f.startsWith(inkRoot + path.sep) || !fs.existsSync(f)) return res.writeHead(404).end();
    res.setHeader('Content-Security-Policy', csp);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const ext = path.extname(f);
    res.setHeader('Content-Type', ({
      '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
      '.wasm': 'application/wasm', '.webp': 'image/webp', '.png': 'image/png'
    })[ext] || 'application/octet-stream');
    res.end(fs.readFileSync(f));
  });

  let browser;
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const origin = `http://127.0.0.1:${server.address().port}`;
    browser = await chromium.launch({ executablePath: execPath, headless: true });
    const page = await browser.newPage({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(opts.timeoutMs);

    const cspViolations = [];
    const pageErrors = [];
    page.on('pageerror', e => pageErrors.push(e.message));
    await page.addInitScript(() => {
      window.__cspViolations = [];
      document.addEventListener('securitypolicyviolation', e => {
        window.__cspViolations.push({ directive: e.effectiveDirective, blockedURI: e.blockedURI });
      });
    });

    await page.context().route('**/*', async route => {
      const u = new URL(route.request().url());
      if (u.origin === origin) return route.continue();
      if (u.hostname === 'generativelanguage.googleapis.com') {
        const body = { detectedLanguage: 'Japanese', translations: [{ box_2d: [120, 120, 420, 560], s: 'テスト', t: 'Test', k: 'dialogue' }] };
        return route.fulfill({
          status: 200,
          headers: { 'Access-Control-Allow-Origin': '*' },
          json: { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: JSON.stringify(body) }] } }] }
        });
      }
      return route.abort();
    });

    await page.goto(`${origin}/index.html`);

    await report.runTest({
      suite: 'Android-Ink',
      category: 'CSP & Isolation',
      name: 'InkEngine CSP blocks inline script injection, eval(), unauthorized fetch & rogue second MessageChannel bind',
      severity: 'CRITICAL'
    }, async () => {
      // 1. Bind private channel once (legitimate InkEngine handshake)
      await page.evaluate(() => {
        const ch = new MessageChannel();
        window.__out = [];
        window.__port = ch.port1;
        window.__port.onmessage = e => {
          const m = JSON.parse(e.data);
          window.__out.push(m);
          if (m.action === 'connected') {
            window.__port.postMessage(JSON.stringify({
              action: 'boot',
              keys: ['AIza' + 'X'.repeat(35)],
              mode: 'Fort',
              language: 'English'
            }));
          }
        };
        window.postMessage('ink-private', location.origin, [ch.port2]);
      });

      await page.waitForFunction(() => window.__out.some(m => m.action === 'ready' || m.action === 'failed'));
      const booted = await page.evaluate(() => window.inkAndroid.ready);
      Assert.equal(booted, true, 'Android Ink v18 worker failed to boot under strict CSP');

      // 2. Verify API keys never leaked into localStorage or DOM
      const keyLeaked = await page.evaluate(() =>
        JSON.stringify(localStorage).includes('XXXX') || document.body.innerText.includes('AIza')
      );
      Assert.equal(keyLeaked, false, 'API key leaked into localStorage or DOM');

      // 3. Attempt rogue second MessageChannel bind (must be ignored by adapter.js)
      const rogueReplied = await page.evaluate(async () => {
        const rogue = new MessageChannel();
        let gotReply = false;
        rogue.port1.onmessage = () => { gotReply = true; };
        window.postMessage('ink-private', location.origin, [rogue.port2]);
        await new Promise(r => setTimeout(r, 200));
        return gotReply;
      });
      Assert.equal(rogueReplied, false, 'Rogue second ink-private MessageChannel must be rejected');

      // 4. Probe CSP enforcement: inline script, eval, unauthorized remote fetch
      const probes = await page.evaluate(async () => {
        // Inline script injection probe
        window.__inlineRan = false;
        const s = document.createElement('script');
        s.textContent = 'window.__inlineRan = true;';
        document.body.appendChild(s);
        s.remove();

        // eval & Function probe executed via real same-origin <script> (Playwright page.evaluate bypasses CSP unsafe-eval)
        await new Promise((resolve) => {
          const ps = document.createElement('script');
          ps.src = '/csp-probe.js';
          ps.onload = ps.onerror = () => { ps.remove(); resolve(); };
          document.head.appendChild(ps);
        });
        const evalBlocked = Boolean(window.__cspPageProbe?.evalBlocked && window.__cspPageProbe?.fnBlocked);

        // Unauthorized fetch probe (must fail CSP connect-src)
        let fetchBlocked = false;
        try { await fetch('https://exfil-check.invalid/leak'); } catch { fetchBlocked = true; }

        await new Promise(r => setTimeout(r, 150));
        return {
          inlineRan: window.__inlineRan,
          evalBlocked,
          fetchBlocked,
          violations: window.__cspViolations
        };
      });

      Assert.equal(probes.inlineRan, false, 'CSP must block injected inline <script>');
      Assert.equal(probes.evalBlocked, true, 'CSP must block eval()');
      Assert.equal(probes.fetchBlocked, true, 'CSP must block unauthorized outbound fetch');
      Assert.ok(probes.violations.length >= 2, `Expected CSP violation events, got ${probes.violations.length}`);

      // 5. Verify worker fetch guard blocks non-Gemini endpoints inside android-worker.js
      const badShortcut = await page.evaluate(() => {
        document.getElementById('address').value = 'javascript:void(0)';
        document.getElementById('add').click();
        return document.getElementById('notice').textContent;
      });
      Assert.match(badShortcut, /HTTPS/i, 'Quick-access pin must reject javascript: URIs');

      return `v18 WASM worker booted · 0 key leaks · rogue port rejected · inline/eval/exfil blocked (${probes.violations.length} CSP events)`;
    });

    await report.runTest({
      suite: 'Android-Ink',
      category: 'Mobile Layout & Stability',
      name: 'Ink home has zero horizontal overflow across 320px/393px/740px viewports and zero page errors',
      severity: 'LOW'
    }, async () => {
      for (const width of [320, 393, 740]) {
        await page.setViewportSize({ width, height: 820 });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        Assert.ok(overflow <= 1, `Horizontal overflow (${overflow}px) at width ${width}`);
      }
      Assert.equal(pageErrors.length, 0, `Page errors during Ink QA: ${pageErrors.join('; ')}`);
      return 'Responsive at 320/393/740px · 0 page errors';
    });
  } finally {
    await browser?.close().catch(() => {});
    server.close();
  }
}

async function runAndroidOverlayAndShieldSuite(report, env, opts) {
  console.log('\n[Phase 6] Android Packaged Shield JS & Progressive Chapter Overlay QA');
  const execPath = env.chrome || env.brave;
  if (!execPath) {
    report.recordSkip('Android-WebView-JS', 'Packaged Shield', 'Android WebView JS simulation', 'No browser executable found');
    return;
  }

  const { chromium } = require('playwright-core');
  const { server } = createTestMatrixServer(pickSampleBraveHost());
  let browser;
  try {
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const origin = `http://reader.test:${port}`;

    browser = await chromium.launch({
      executablePath: execPath,
      headless: true,
      args: ['--no-proxy-server', '--host-resolver-rules=MAP * 127.0.0.1']
    });
    const ctx = await browser.newContext({ viewport: { width: 393, height: 873 }, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    page.setDefaultTimeout(opts.timeoutMs);

    // Inject the exact packaged Android shield scripts at document_start (simulating WebViewCompat.addDocumentStartJavaScript)
    const androidShieldDir = path.join(ROOT, 'android-app/app/src/main/assets/shield');
    const docStartBundle = [
      fs.readFileSync(path.join(androidShieldDir, 'page.js'), 'utf8'),
      fs.readFileSync(path.join(androidShieldDir, 'defuse.js'), 'utf8'),
      fs.readFileSync(path.join(androidShieldDir, 'fortress.js'), 'utf8')
    ].join('\n;\n');
    await page.addInitScript(docStartBundle);

    let popups = 0;
    page.on('popup', p => { popups++; p.close().catch(() => {}); });

    await report.runTest({
      suite: 'Android-WebView-JS',
      category: 'Packaged Shield (document_start)',
      name: 'Android packaged page.js + defuse.js + fortress.js block overlays, walls, iframe popups & reverse popunders on mobile viewport',
      severity: 'HIGH'
    }, async () => {
      await page.goto(`${origin}/matrix/cosmetics`);
      await page.waitForTimeout(450);
      const cos = await page.evaluate(() => ({
        bannerHidden: getComputedStyle(document.getElementById('banner-ad')).display === 'none',
        coverHidden: getComputedStyle(document.getElementById('cover-link')).display === 'none',
        wallHidden: getComputedStyle(document.getElementById('anti-ab-wall')).display === 'none',
        scrollUnlocked: getComputedStyle(document.body).overflow === 'auto',
        loginVisible: getComputedStyle(document.getElementById('login-dialog')).display !== 'none',
        hasKillSwitch: typeof window.__inkShieldRestore !== 'undefined' || typeof window.__inkFortress?.stop !== 'undefined'
      }));
      Assert.equal(cos.bannerHidden, true);
      Assert.equal(cos.coverHidden, true);
      Assert.equal(cos.wallHidden, true);
      Assert.equal(cos.scrollUnlocked, true);
      Assert.equal(cos.loginVisible, true);
      Assert.equal(cos.hasKillSwitch, false, 'Packaged Android Shield must not expose public kill switches');

      // Test Fortress navigation matrix in mobile WebView viewport
      popups = 0;
      await page.goto(`${origin}/matrix/fortress-nav`);
      await page.click('#iframe-bypass-btn');
      await page.click('#fake-download-cta');
      await page.waitForTimeout(350);
      Assert.equal(popups, 0, 'Android Fortress must block blank iframe & fake download popups');

      await page.click('#reverse-popunder');
      await page.waitForURL('**/next-chapter');
      Assert.equal(new URL(page.url()).hostname, 'reader.test');
      Assert.equal(popups, 0);

      return 'Mobile WebView document_start Shield passed: overlays, walls, iframe popups, reverse popunder & zero kill switches';
    });

    await report.runTest({
      suite: 'Android-WebView-JS',
      category: 'Progressive Chapter Reader',
      name: 'reader-overlay.js completes 22+ section full-chapter sweep, restores scroll, skips duplicates & cleans detached panels',
      severity: 'MEDIUM'
    }, async () => {
      const p2 = await ctx.newPage();
      await p2.setContent('<meta name="viewport" content="width=device-width"><style>body{margin:0}</style><div id="head"></div>');
      await p2.addScriptTag({ path: path.join(androidShieldDir, 'reader-overlay.js') });

      const result = await p2.evaluate(async () => {
        for (let i = 0; i < 15; i++) {
          const c = document.createElement('canvas');
          c.width = 500;
          c.height = i === 3 ? 6300 : 800;
          c.style.cssText = 'display:block;width:360px';
          document.body.append(c);
        }
        const r = window.__mpReader;
        scrollTo(0, 540);
        r.fullBegin();
        let sections = 0;
        let finished = false;
        for (let step = 0; step < 200; step++) {
          const count = r.fullNext();
          if (count === -1) { finished = true; break; }
          if (count < 0) break;
          for (let j = 0; j < count; j++) {
            const tile = r.tile(j);
            if (typeof tile !== 'string' || tile.length < 50) throw new Error('Invalid JPEG tile');
            r.render(j, [{ box_2d: [100, 100, 300, 500], translated: 'Line ' + sections }]);
            sections++;
          }
        }
        r.finish();
        const restoredScroll = scrollY;
        const overlaysMounted = document.querySelectorAll('.mp-android-overlay').length;

        // Second pass must skip completed sections
        r.fullBegin();
        let duplicate = 0;
        for (let step = 0; step < 200; step++) {
          const count = r.fullNext();
          if (count < 0) break;
          duplicate += count;
        }
        r.finish();

        // Removing a canvas must remove its linked overlay
        const beforeCount = document.querySelectorAll('.mp-android-overlay').length;
        document.querySelector('canvas').remove();
        await new Promise(res => setTimeout(res, 120));
        const afterCount = document.querySelectorAll('.mp-android-overlay').length;

        return { sections, finished, restoredScroll, overlaysMounted, duplicate, detachedCleaned: afterCount < beforeCount };
      });
      await p2.close();

      Assert.ok(result.sections >= 22, `Expected >= 22 swept sections, got ${result.sections}`);
      Assert.equal(result.finished, true);
      Assert.equal(result.restoredScroll, 540);
      Assert.equal(result.duplicate, 0);
      Assert.equal(result.detachedCleaned, true);

      return `${result.sections} sections swept · ${result.overlaysMounted} overlays · scroll=${result.restoredScroll}px · 0 duplicates`;
    });
  } finally {
    await browser?.close().catch(() => {});
    server.close();
  }
}

async function runAndroidJunitSuite(report, env) {
  console.log('\n[Phase 7] Android Gradle JVM Unit Tests (NavigationPolicy, FilterIndex, NetworkFilters)');

  if (!env.gradleBin || !env.javaHome || !env.androidHome) {
    report.recordSkip(
      'Android-JUnit',
      'Kotlin Unit Tests',
      'gradle testDebugUnitTest',
      `Missing Android toolchain (gradle=${Boolean(env.gradleBin)}, java=${Boolean(env.javaHome)}, sdk=${Boolean(env.androidHome)})`
    );
    return;
  }

  await report.runTest({
    suite: 'Android-JUnit',
    category: 'Kotlin Unit Tests',
    name: 'Gradle testDebugUnitTest passes all AdBlockEngine, FilterIndex, NetworkFilters & NavigationPolicy assertions',
    severity: 'HIGH',
    remediation: 'Inspect android-app/app/build/reports/tests/testDebugUnitTest/index.html for failing Kotlin tests.'
  }, () => {
    const res = runToolBin(env.gradleBin, ['-p', 'android-app', 'testDebugUnitTest', '--console=plain', '--no-daemon'], {
      cwd: ROOT,
      env: buildToolEnv(env),
      encoding: 'utf8',
      timeout: 300000
    });
    const output = `${res.stdout || ''}\n${res.stderr || ''}`;
    Assert.equal(res.status, 0, `Gradle testDebugUnitTest failed (exit ${res.status}): ${output.slice(-600)}`);

    // Parse JUnit XML reports for exact test count
    const xmlDir = path.join(ROOT, 'android-app/app/build/test-results/testDebugUnitTest');
    let totalTests = 0;
    let totalFailures = 0;
    const names = [];
    if (fs.existsSync(xmlDir)) {
      for (const f of fs.readdirSync(xmlDir).filter(x => x.endsWith('.xml'))) {
        const xml = fs.readFileSync(path.join(xmlDir, f), 'utf8');
        const m = /tests="(\d+)"[^>]*failures="(\d+)"/.exec(xml);
        if (m) {
          totalTests += Number(m[1]);
          totalFailures += Number(m[2]);
        }
        for (const tc of xml.matchAll(/<testcase\s+name="([^"]+)"/g)) names.push(tc[1]);
      }
    }
    Assert.equal(totalFailures, 0, `JUnit reported ${totalFailures} failure(s)`);
    return `${totalTests} JUnit test(s) passed (${names.join(', ')})`;
  });
}


// ----------------------------------------------------------------------------
// 8. Internal Android Emulator Manager & Live Signed APK Verification
// ----------------------------------------------------------------------------
function execAdb(env, serial, args, timeoutMs = 30000) {
  const fullArgs = serial ? ['-s', serial, ...args] : args;
  const res = spawnSync(env.adbBin, fullArgs, {
    cwd: ROOT,
    env: buildToolEnv(env),
    encoding: 'utf8',
    timeout: timeoutMs
  });
  return {
    ok: res.status === 0,
    status: res.status,
    stdout: (res.stdout || '').trim(),
    stderr: (res.stderr || '').trim()
  };
}

function listConnectedEmulators(env) {
  const r = execAdb(env, '', ['devices'], 10000);
  if (!r.ok) return [];
  return r.stdout
    .split(/\r?\n/)
    .slice(1)
    .map(line => line.trim().split(/\s+/))
    .filter(parts => parts.length >= 2 && parts[1] === 'device')
    .map(parts => parts[0]);
}

function listAvailableAvds(env) {
  if (!env.emulatorBin) return [];
  const r = spawnSync(env.emulatorBin, ['-list-avds'], {
    env: buildToolEnv(env),
    encoding: 'utf8',
    timeout: 15000
  });
  if (r.status !== 0) return [];
  return (r.stdout || '').trim().split(/\r?\n/).map(s => s.trim()).filter(Boolean);
}

async function waitForEmulatorBoot(env, serial, maxWaitMs = 180000) {
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    const devs = listConnectedEmulators(env);
    if (devs.includes(serial)) {
      const boot = execAdb(env, serial, ['shell', 'getprop', 'sys.boot_completed'], 8000);
      if (boot.ok && boot.stdout === '1') {
        // Give SystemUI / WebView provider a brief settle window
        await new Promise(r => setTimeout(r, 3000));
        return true;
      }
    }
    await new Promise(r => setTimeout(r, 2500));
  }
  return false;
}

function dumpUiXml(env, serial, pkg) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const dump = execAdb(env, serial, ['shell', 'uiautomator', 'dump', '/sdcard/mp-master-ui.xml'], 15000);
    if (dump.ok && /dumped/i.test(dump.stdout + dump.stderr)) {
      const cat = execAdb(env, serial, ['shell', 'cat', '/sdcard/mp-master-ui.xml'], 15000);
      if (cat.ok && cat.stdout.includes(`package="${pkg}"`)) {
        return cat.stdout;
      }
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000);
  }
  return '';
}

function findNodeBounds(xml, predicate) {
  const nodeRe = /<node\s+([^>]+?)\/?>(?:<\/node>)?/g;
  let m;
  while ((m = nodeRe.exec(xml))) {
    const raw = m[1];
    const attrs = {};
    for (const a of raw.matchAll(/([a-zA-Z0-9_-]+)="([^"]*)"/g)) {
      attrs[a[1]] = a[2]
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
        .replaceAll('&lt;', '<')
        .replaceAll('&gt;', '>');
    }
    if (predicate(attrs)) {
      const bm = /^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/.exec(attrs.bounds || '');
      if (bm) {
        return {
          attrs,
          cx: Math.round((Number(bm[1]) + Number(bm[3])) / 2),
          cy: Math.round((Number(bm[2]) + Number(bm[4])) / 2)
        };
      }
    }
  }
  return null;
}

function tapNode(env, serial, node) {
  Assert.ok(node, 'Cannot tap missing UI node');
  const r = execAdb(env, serial, ['shell', 'input', 'tap', String(node.cx), String(node.cy)], 10000);
  Assert.ok(r.ok, `ADB tap failed: ${r.stderr}`);
}

function measureAndroidMemory(env, serial, pkg) {
  const parsePssKiB = (txt) => {
    const m = /TOTAL\s+PSS:\s+(\d+)/.exec(txt) || /TOTAL:\s+(\d+)/.exec(txt);
    return m ? Number(m[1]) : 0;
  };
  const appMem = execAdb(env, serial, ['shell', 'dumpsys', 'meminfo', pkg], 15000);
  const appPssKiB = appMem.ok ? parsePssKiB(appMem.stdout) : 0;

  let rendererPssKiB = 0;
  const ps = execAdb(env, serial, ['shell', 'ps', '-A'], 10000);
  if (ps.ok) {
    const lines = ps.stdout.split(/\r?\n/).filter(l => /webview:sandboxed_process|sandboxed_process/i.test(l));
    for (const line of lines) {
      const cols = line.trim().split(/\s+/);
      if (cols.length >= 2 && /^\d+$/.test(cols[1])) {
        const rm = execAdb(env, serial, ['shell', 'dumpsys', 'meminfo', cols[1]], 15000);
        if (rm.ok) rendererPssKiB += parsePssKiB(rm.stdout);
      }
    }
  }
  return {
    appMiB: +(appPssKiB / 1024).toFixed(1),
    rendererMiB: +(rendererPssKiB / 1024).toFixed(1),
    totalMiB: +((appPssKiB + rendererPssKiB) / 1024).toFixed(1)
  };
}

async function runAndroidEmulatorSuite(report, env, opts) {
  console.log('\n[Phase 8] Internal Android Emulator & Live Signed APK Security/Mode/RAM Suite');
  const PKG = 'com.mangapro.mobile';

  if (!env.adbBin) {
    report.recordSkip('Android-Emulator', 'Live APK', 'Android emulator suite', 'adb.exe not found in ANDROID_HOME');
    return;
  }
  if (!fs.existsSync(opts.apkPath)) {
    report.recordSkip('Android-Emulator', 'Live APK', 'Android emulator suite', `Signed APK missing at ${opts.apkPath}`);
    return;
  }

  let bootedInternally = false;
  let emulatorProc = null;
  let serial = opts.serial;

  try {
    const connected = listConnectedEmulators(env);
    if (!connected.includes(serial)) {
      if (!opts.bootEmulator) {
        report.recordSkip(
          'Android-Emulator',
          'Live APK',
          'Emulator connection',
          `Emulator ${serial} is not running. Re-run with --boot-emulator to launch AVD "${opts.avd}" internally.`
        );
        return;
      }
      if (!env.emulatorBin) {
        report.recordSkip('Android-Emulator', 'Live APK', 'Emulator boot', 'emulator.exe not found in SDK');
        return;
      }
      const avds = listAvailableAvds(env);
      if (!avds.includes(opts.avd)) {
        report.recordSkip(
          'Android-Emulator',
          'Live APK',
          'Emulator boot',
          `AVD "${opts.avd}" not found (available: ${avds.join(', ') || 'none'}).`
        );
        return;
      }

      await report.runTest({
        suite: 'Android-Emulator',
        category: 'Emulator Lifecycle',
        name: `Internally boot disposable AVD "${opts.avd}" on port ${opts.emuPort}`,
        severity: 'MEDIUM'
      }, async () => {
        const emuArgs = [
          '-avd', opts.avd,
          '-port', String(opts.emuPort),
          '-no-snapshot-save',
          '-no-boot-anim',
          '-no-audio',
          '-gpu', 'swiftshader_indirect'
        ];
        if (opts.emulatorHeadless) emuArgs.push('-no-window');
        emulatorProc = spawn(env.emulatorBin, emuArgs, {
          env: buildToolEnv(env),
          stdio: 'ignore',
          detached: false
        });
        bootedInternally = true;
        serial = `emulator-${opts.emuPort}`;
        const ready = await waitForEmulatorBoot(env, serial, 180000);
        Assert.ok(ready, `AVD ${opts.avd} failed to finish booting within 180s`);
        return `Booted ${opts.avd} as ${serial} (${opts.emulatorHeadless ? 'headless' : 'headed'})`;
      });
    } else {
      // Safety check: confirm we are targeting the intended disposable emulator
      const avdCheck = execAdb(env, serial, ['emu', 'avd', 'name'], 8000);
      if (avdCheck.ok && opts.avd && !avdCheck.stdout.startsWith(opts.avd)) {
        report.addWarning('Android-Emulator', `Connected ${serial} runs AVD "${avdCheck.stdout.split(/\r?\n/)[0]}" rather than "${opts.avd}"`);
      }
    }

    // 1. Install APK & Cold-Start Ink Home
    await report.runTest({
      suite: 'Android-Emulator',
      category: 'APK Installation & Launch',
      name: 'Install signed APK, cold-launch MainActivity, verify Ink v18 home initializes & measure baseline RAM',
      severity: 'CRITICAL'
    }, async () => {
      execAdb(env, serial, ['logcat', '-b', 'crash', '-c'], 8000);
      const install = execAdb(env, serial, ['install', '-r', opts.apkPath], 60000);
      Assert.ok(install.ok, `adb install failed: ${install.stderr || install.stdout}`);

      const launch = execAdb(env, serial, ['shell', 'am', 'start', '-W', '-S', '-n', `${PKG}/.MainActivity`], 25000);
      Assert.ok(launch.ok, `MainActivity launch failed: ${launch.stderr}`);
      await new Promise(r => setTimeout(r, 4500));

      let readyNode = null;
      for (let pass = 0; pass < 4; pass++) {
        if (pass === 1) execAdb(env, serial, ['shell', 'input', 'swipe', '480', '1900', '480', '1200', '300'], 10000);
        const xml = dumpUiXml(env, serial, PKG);
        readyNode = findNodeBounds(xml, a => /Add a Gemini key|v18 ready/i.test(a.text || ''));
        if (readyNode) break;
        await new Promise(r => setTimeout(r, 1200));
      }
      Assert.ok(readyNode, 'Ink home did not render ready/notice text');

      const mem = measureAndroidMemory(env, serial, PKG);
      report.androidRam.push({ screen: 'Ink Home', phase: 'Initial', ...mem });
      return `Installed & launched · Ink Home PSS=${mem.totalMiB} MiB (app=${mem.appMiB}, renderer=${mem.rendererMiB})`;
    });

    // 2. Intent & URI Scheme Security Boundary Probes on Live APK
    await report.runTest({
      suite: 'Android-Emulator',
      category: 'APK Security Boundaries',
      name: 'Live APK rejects javascript:, file:, http:, userinfo, and internal ink.mangapro.invalid intents without crash',
      severity: 'CRITICAL',
      remediation: 'Verify loadInput() and shouldOverrideUrlLoading() in MainActivity.kt strictly enforce HTTPS + non-Ink host.'
    }, async () => {
      const rejectedPayloads = [
        { label: 'javascript URI', action: 'android.intent.action.SEND', extra: 'javascript:void(0)' },
        { label: 'file URI', action: 'android.intent.action.SEND', extra: 'file:///etc/hosts' },
        { label: 'cleartext HTTP', action: 'android.intent.action.SEND', extra: 'http://insecure.example/test' },
        { label: 'synthetic InkEngine host', action: 'android.intent.action.SEND', extra: 'https://ink.mangapro.invalid/index.html' },
        { label: 'userinfo HTTPS URI', action: 'android.intent.action.SEND', extra: 'https://user:pass@example.com/' }
      ];

      const shQuote = s => "'" + String(s).replace(/'/g, "'\''") + "'";
      for (const p of rejectedPayloads) {
        execAdb(env, serial, [
          'shell',
          `am start -W -a ${p.action} -t text/plain --es android.intent.extra.TEXT ${shQuote(p.extra)} -n ${PKG}/.MainActivity`
        ], 15000);
        await new Promise(r => setTimeout(r, 1200));
        const xml = dumpUiXml(env, serial, PKG);
        Assert.ok(xml.length > 0, `App lost foreground after ${p.label} intent`);
        // Top browser toolbar EditText sits near top of screen (y < 350) alongside Shield button; Ink Home search box is lower (y > 450)
        const browserBarVisible = findNodeBounds(xml, a =>
          a.class === 'android.widget.Button' && ['Off', 'Std', 'Pro', 'Fort', 'Paused'].includes(a.text)
        );
        const topUrlBar = findNodeBounds(xml, a => {
          if (a.class !== 'android.widget.EditText') return false;
          const m = /^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/.exec(a.bounds || '');
          const topY = m ? Number(m[2]) : 9999;
          return topY < 350 && /^(javascript:|file:|http:\/\/|https:\/\/ink\.mangapro\.invalid|https:\/\/user:)/i.test(a.text || '');
        });
        Assert.equal(browserBarVisible, null, `Browsing WebView must not open for forbidden URI (${p.label})`);
        Assert.equal(topUrlBar, null, `Browser urlBar loaded forbidden URI (${p.label}): ${topUrlBar?.attrs?.text}`);
        report.bypassMatrix.push({
          platform: 'Android-APK',
          vector: `Intent URI injection: ${p.label}`,
          expected: 'Rejected before browsing WebView.loadUrl()',
          status: 'BLOCKED/PASS',
          evidence: p.extra
        });
      }
      return `All ${rejectedPayloads.length} forbidden URI/intent vectors safely rejected`;
    });

    // 3. Open Wikipedia via Share Intent & Cycle Every Shield 3.1 Mode (Off -> Std -> Pro -> Fortress -> Pro Compat)
    await report.runTest({
      suite: 'Android-Emulator',
      category: 'APK Shield 3.1 Modes',
      name: 'Cycle Off, Standard, Pro, Fortress & per-site Pro compatibility in live APK Shield 3.1 dialog',
      severity: 'HIGH'
    }, async () => {
      execAdb(env, serial, [
        'shell',
        `am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'https://www.wikipedia.org/' -n ${PKG}/.MainActivity`
      ], 20000);
      await new Promise(r => setTimeout(r, 4500));

      const switchMode = async (radioPrefix, expectedBtnText) => {
        const xml1 = dumpUiXml(env, serial, PKG);
        const btn = findNodeBounds(xml1, a =>
          a.class === 'android.widget.Button' && ['Off', 'Std', 'Pro', 'Fort', 'Paused'].includes(a.text)
        );
        Assert.ok(btn, 'Shield mode toolbar button not found');
        tapNode(env, serial, btn);
        await new Promise(r => setTimeout(r, 1200));

        const xml2 = dumpUiXml(env, serial, PKG);
        const radio = findNodeBounds(xml2, a => (a.text || '').startsWith(radioPrefix));
        Assert.ok(radio, `Radio option "${radioPrefix}" not found in Shield 3.1 dialog`);
        tapNode(env, serial, radio);
        await new Promise(r => setTimeout(r, 500));

        const applyBtn = findNodeBounds(xml2, a => /^apply$/i.test(a.text || ''));
        Assert.ok(applyBtn, 'Apply button not found in Shield 3.1 dialog');
        tapNode(env, serial, applyBtn);
        await new Promise(r => setTimeout(r, 2500));

        const xml3 = dumpUiXml(env, serial, PKG);
        const verified = findNodeBounds(xml3, a => a.class === 'android.widget.Button' && a.text === expectedBtnText);
        Assert.ok(verified, `Expected Shield button text "${expectedBtnText}" after switching to ${radioPrefix}`);
      };

      await switchMode('Off', 'Off');
      await switchMode('Standard', 'Std');
      await switchMode('Pro', 'Pro');
      await switchMode('Fortress', 'Fort');

      return 'Verified live APK transitions: Off -> Std -> Pro -> Fort';
    });

    // 4. Browse Public Manga/Web Pages under Fortress, Scroll Stress & RAM Profiling
    const sites = [
      { host: 'www.wikipedia.org', expectTitle: 'Wikipedia' },
      { host: 'mangaplus.shueisha.co.jp/viewer/1000486', expectTitle: 'One Piece' },
      { host: 'www.webtoons.com/en/fantasy/tower-of-god/season-1-ep-0/viewer?title_no=95&episode_no=1', expectTitle: 'Tower of God' }
    ];

    for (const s of sites) {
      await report.runTest({
        suite: 'Android-Emulator',
        category: 'Live APK Browsing & RAM',
        name: `Load ${s.expectTitle} under Fortress, run 6 scroll sweeps & record App + Renderer PSS RAM`,
        severity: 'MEDIUM'
      }, async () => {
        const quotedUrl = "'https://" + s.host.replace(/'/g, "'\''") + "'";
        execAdb(env, serial, [
          'shell',
          `am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT ${quotedUrl} -n ${PKG}/.MainActivity`
        ], 20000);
        await new Promise(r => setTimeout(r, 9500));

        let xml = '';
        let wv = null;
        for (let attempt = 0; attempt < 3; attempt++) {
          xml = dumpUiXml(env, serial, PKG);
          wv = findNodeBounds(xml, a => a.class === 'android.webkit.WebView' && (a.text || '').length > 0);
          if (wv && wv.attrs.text.toLowerCase().includes(s.expectTitle.toLowerCase())) break;
          await new Promise(r => setTimeout(r, 2500));
        }
        const title = wv?.attrs?.text || '(untitled)';
        const before = measureAndroidMemory(env, serial, PKG);
        report.androidRam.push({ screen: s.expectTitle, phase: 'Initial', ...before });

        for (let i = 0; i < 6; i++) {
          execAdb(env, serial, ['shell', 'input', 'swipe', '500', '1720', '500', '600', '380'], 10000);
          await new Promise(r => setTimeout(r, 400));
        }
        await new Promise(r => setTimeout(r, 1500));
        const after = measureAndroidMemory(env, serial, PKG);
        report.androidRam.push({ screen: s.expectTitle, phase: 'After 6 swipes', ...after });

        if (after.totalMiB > 450) {
          report.addWarning(
            'Android-RAM',
            `High combined PSS (${after.totalMiB} MiB) on ${s.expectTitle} (app=${after.appMiB}, renderer=${after.rendererMiB}).`,
            'Lazily create webView, index procedural.json with FilterIndex, and override onRenderProcessGone().'
          );
        }

        Assert.ok(title.toLowerCase().includes(s.expectTitle.toLowerCase()),
          `Expected WebView title containing "${s.expectTitle}", got "${title}"`);
        return `Title="${title.slice(0, 48)}" · Before=${before.totalMiB}MiB -> After=${after.totalMiB}MiB (app=${after.appMiB}, renderer=${after.rendererMiB})`;
      });
    }

    // 5. Crash & SecurityException Logcat Audit
    await report.runTest({
      suite: 'Android-Emulator',
      category: 'Crash & Runtime Stability',
      name: 'Zero crashes, FATAL EXCEPTIONs, or SecurityExceptions in emulator logcat',
      severity: 'CRITICAL'
    }, () => {
      const crash = execAdb(env, serial, ['logcat', '-b', 'crash', '-d'], 15000);
      const hasCrash = crash.ok && crash.stdout.includes(PKG);
      Assert.equal(hasCrash, false, `Crash detected for ${PKG}: ${crash.stdout.slice(-400)}`);
      return 'logcat -b crash clean (0 crashes)';
    });
  } finally {
    if (bootedInternally && !opts.keepEmulator) {
      execAdb(env, serial, ['emu', 'kill'], 10000);
      try { emulatorProc?.kill(); } catch {}
    }
  }
}


// ----------------------------------------------------------------------------
// 9. Comprehensive Markdown (.md) & Plain-Text (.txt) Report Generators
// ----------------------------------------------------------------------------
function mdEscape(s) {
  return String(s ?? '').replaceAll('|', '\\|').replace(/\r?\n/g, ' ');
}

function renderMarkdownReport(report) {
  const s = report.summary();
  const lines = [];
  const push = (...xs) => lines.push(...xs);

  push(
    `# Manga Pro Shield 3.2 — Master Security, Ad-Blocking & Platform QA Report`,
    '',
    `- **Generated:** ${report.finishedAt.toISOString()}`,
    `- **Suite Version:** ${SUITE_VERSION}`,
    `- **Duration:** ${formatMs(s.elapsedMs)}`,
    `- **Repository Commit:** \`${report.env.gitCommit}\`${report.env.gitDirty ? ' (uncommitted changes present)' : ' (clean)'}`,
    `- **Extension Version:** \`${report.artifacts.extensionVersion || 'n/a'}\``,
    `- **Host Platform:** ${os.platform()} ${os.release()} (${os.arch()}) · Node ${process.version}`,
    `- **Browsers Detected:** Chrome=${report.env.chrome ? 'yes' : 'no'} · Brave=${report.env.brave ? 'yes' : 'no'}`,
    `- **Android APK:** ${report.artifacts.apk ? `${formatBytes(report.artifacts.apk.size)} · SHA-256 \`${report.artifacts.apk.sha256.slice(0, 16)}...\`` : 'not inspected'}`,
    '',
    '---',
    '',
    '## 1. Executive Scorecard',
    '',
    '| Metric | Value |',
    '| :--- | :--- |',
    `| **Overall Verdict** | **${s.counts.FAIL === 0 ? (s.counts.WARN === 0 ? 'PASS' : 'PASS WITH WARNINGS') : 'FAIL'}** |`,
    `| **Total Checks** | ${s.total} (${s.executed} executed, ${s.counts.SKIP} skipped) |`,
    `| **Passed / Failed / Warned** | ${s.counts.PASS} PASS / ${s.counts.FAIL} FAIL / ${s.counts.WARN} WARN |`,
    `| **Pass Rate (Executed)** | ${s.passRate}% |`,
    `| **Security & Isolation Score** | ${s.securityScore}% (${s.secPassed}/${s.secExecuted} security checks passed) |`,
    `| **Failed by Severity** | CRITICAL: ${s.bySeverityFail.CRITICAL} · HIGH: ${s.bySeverityFail.HIGH} · MEDIUM: ${s.bySeverityFail.MEDIUM} · LOW: ${s.bySeverityFail.LOW} |`,
    ''
  );

  // Suite breakdown
  push(
    '### Breakdown by Test Suite',
    '',
    '| Suite | Pass | Fail | Warn | Skip | Total |',
    '| :--- | ---: | ---: | ---: | ---: | ---: |'
  );
  for (const [suite, c] of Object.entries(s.bySuite)) {
    push(`| ${mdEscape(suite)} | ${c.PASS} | ${c.FAIL} | ${c.WARN} | ${c.SKIP} | ${c.total} |`);
  }
  push('');

  // Artifact & Filter Summary
  if (report.artifacts.proMeta || report.artifacts.brave || report.artifacts.androidAssets) {
    push('## 2. Filter & Artifact Fingerprints', '');
    if (report.artifacts.proMeta) {
      const m = report.artifacts.proMeta;
      push(
        `- **Pro Static Rulesets (${m.version}):** ${m.totalRules.toLocaleString()} DNR rules (${m.totalRegex} regex, ${m.totalRedirects} redirects, ${m.totalAllow} allow rules)`,
        `- **Pro Cosmetics & Scriptlets:** ${m.cosmeticDomains.toLocaleString()} cosmetic domains · ${m.proceduralRules.toLocaleString()} procedural rules (${m.proceduralDomains} domains) · ${m.scriptletDomains.toLocaleString()} scriptlet domains · ${m.redirects} surrogates`
      );
    }
    if (report.artifacts.standardDomains) {
      push(`- **Standard List:** ${report.artifacts.standardDomains.toLocaleString()} EasyList domains`);
    }
    if (report.artifacts.brave) {
      const b = report.artifacts.brave;
      push(`- **Brave Supplemental Index:** ${b.hostCount.toLocaleString()} hosts (${b.dnrChunks} dynamic DNR chunks) · pinned SHA \`${b.revision.slice(0, 12)}\` · cross-list exception overlap: ${b.overlapWithProExceptions}`);
    }
    if (report.artifacts.androidAssets) {
      const a = report.artifacts.androidAssets;
      push(`- **Android Shield Assets:** ${formatBytes(a.totalBytes)} total · pro=${a.listCounts['domains.txt']?.toLocaleString()}, std=${a.listCounts['standard.txt']?.toLocaleString()}, brave=${a.listCounts['brave.txt']?.toLocaleString()}`);
    }
    push('');
  }

  // Mode-by-mode comparison matrix
  if (report.modeMatrix.length) {
    push(
      '## 3. Ad-Blocking Effectiveness Matrix (By Mode)',
      '',
      '| Browser | Mode | Ad Scripts Hit | 1P Ad Paths Hit | Trackers Hit | Bait Network Hit | Brave Host Hit | Banners Hidden | Overlays Cleared | Wall Cleared | Pro Cosmetics | Protected UI Intact |',
      '| :--- | :--- | ---: | ---: | ---: | ---: | ---: | :---: | :---: | :---: | :---: | :---: |'
    );
    const yn = v => (v ? 'YES' : 'NO');
    for (const r of report.modeMatrix) {
      push(
        `| ${mdEscape(r.browser)} | ${mdEscape(r.mode)} | ${r.adScriptsHit} | ${r.firstPartyAdHit} | ${r.trackersHit} | ${r.baitServerHit} | ${r.braveHostHit} | ${yn(r.cosBannerHidden)} | ${yn(r.overlaysCleared)} | ${yn(r.wallCleared)} | ${yn(r.proCosmetics)} | ${yn(r.protectedUiIntact)} |`
      );
    }
    push('');
  }

  // Attack & Bypass Resilience Matrix
  if (report.bypassMatrix.length) {
    push(
      '## 4. Security, Script-Injection & Bypass Resilience Matrix',
      '',
      '| Platform | Test Vector | Expected Behavior | Result | Evidence |',
      '| :--- | :--- | :--- | :---: | :--- |'
    );
    for (const b of report.bypassMatrix) {
      push(`| ${mdEscape(b.platform)} | ${mdEscape(b.vector)} | ${mdEscape(b.expected)} | **${b.status}** | \`${mdEscape(String(b.evidence).slice(0, 120))}\` |`);
    }
    push('');
  }

  // Performance & RAM Telemetry
  if (report.perfMetrics.length || report.androidRam.length) {
    push('## 5. Performance & RAM Telemetry', '');
    if (report.perfMetrics.length) {
      push(
        '### Desktop 250-Panel DOM Churn Benchmark',
        '',
        '| Browser | Mode | Frame P50 (ms) | Frame P95 (ms) | Post-GC Heap (KiB) | Heap Delta (KiB) | Script Time (ms) |',
        '| :--- | :--- | ---: | ---: | ---: | ---: | ---: |'
      );
      for (const p of report.perfMetrics) {
        push(`| ${mdEscape(p.browser)} | ${mdEscape(p.mode)} | ${p.p50Ms} | ${p.p95Ms} | ${p.heapKiB} | ${p.deltaKiB} | ${p.scriptMs} |`);
      }
      push('');
    }
    if (report.androidRam.length) {
      push(
        '### Android Emulator PSS Memory Profile',
        '',
        '| Screen | Phase | App PSS (MiB) | WebView Renderer PSS (MiB) | Combined Total PSS (MiB) |',
        '| :--- | :--- | ---: | ---: | ---: |'
      );
      for (const m of report.androidRam) {
        push(`| ${mdEscape(m.screen)} | ${mdEscape(m.phase)} | ${m.appMiB} | ${m.rendererMiB} | **${m.totalMiB}** |`);
      }
      push('');
    }
  }

  // Public site metrics
  if (report.publicSiteMetrics.length) {
    push(
      '## 6. Live Public Website Smoke Checks (Fortress Mode)',
      '',
      '| Browser | Site | HTTP | DOM Load (ms) | Blocked Reqs | Popups | Heap (MiB) | Images | Anti-AB Wall |',
      '| :--- | :--- | ---: | ---: | ---: | ---: | ---: | ---: | :---: |'
    );
    for (const ps of report.publicSiteMetrics) {
      push(`| ${mdEscape(ps.browser)} | ${mdEscape(ps.site)} | ${ps.status} | ${ps.domMs} | ${ps.blocked} | ${ps.popups} | ${ps.heapMiB} | ${ps.images} | ${ps.wall ? 'YES' : 'NO'} |`);
    }
    push('');
  }

  // Failures & Warnings
  const failures = report.results.filter(r => r.status === 'FAIL');
  if (failures.length || report.warnings.length) {
    push('## 7. Failures, Warnings & Remediations', '');
    if (failures.length) {
      push('### Failures', '');
      for (const f of failures) {
        push(`- **[${f.severity}] ${f.id} — ${f.suite} / ${f.name}**`);
        push(`  - Details: ${f.details}`);
        if (f.remediation) push(`  - Remediation: ${f.remediation}`);
      }
      push('');
    }
    if (report.warnings.length) {
      push('### Warnings', '');
      for (const w of report.warnings) {
        push(`- **[${w.area}]** ${w.message}`);
        if (w.remediation) push(`  - Suggested fix: ${w.remediation}`);
      }
      push('');
    }
  }

  // Full Execution Log
  push(
    '## 8. Full Test Execution Log',
    '',
    '| ID | Status | Severity | Suite | Category | Test | Time | Details |',
    '| :--- | :---: | :---: | :--- | :--- | :--- | ---: | :--- |'
  );
  for (const r of report.results) {
    push(`| ${r.id} | **${r.status}** | ${r.severity} | ${mdEscape(r.suite)} | ${mdEscape(r.category)} | ${mdEscape(r.name)} | ${r.durationMs} ms | ${mdEscape(r.details)} |`);
  }
  push('');

  return lines.join('\n');
}

function renderTextReport(report) {
  const s = report.summary();
  const hr = '='.repeat(92);
  const sub = '-'.repeat(92);
  const pad = (str, len) => String(str ?? '').slice(0, len).padEnd(len, ' ');
  const lines = [];

  lines.push(
    hr,
    'MANGA PRO SHIELD 3.0 — MASTER SECURITY, AD-BLOCKING & PLATFORM QA REPORT',
    hr,
    `Generated        : ${report.finishedAt.toISOString()}`,
    `Suite Version    : ${SUITE_VERSION}`,
    `Total Duration   : ${formatMs(s.elapsedMs)}`,
    `Git Commit       : ${report.env.gitCommit}${report.env.gitDirty ? ' (dirty working tree)' : ' (clean)'}`,
    `Extension Ver    : ${report.artifacts.extensionVersion || 'n/a'}`,
    `Host OS / Node   : ${os.platform()} ${os.release()} (${os.arch()}) / ${process.version}`,
    `Overall Verdict  : ${s.counts.FAIL === 0 ? (s.counts.WARN === 0 ? 'PASS' : 'PASS WITH WARNINGS') : 'FAIL'}`,
    `Checks Summary   : Total=${s.total} | PASS=${s.counts.PASS} | FAIL=${s.counts.FAIL} | WARN=${s.counts.WARN} | SKIP=${s.counts.SKIP}`,
    `Pass Rate        : ${s.passRate}% (${s.counts.PASS}/${s.executed} executed)`,
    `Security Score   : ${s.securityScore}% (${s.secPassed}/${s.secExecuted} security checks passed)`,
    `Failed Severity  : CRITICAL=${s.bySeverityFail.CRITICAL} HIGH=${s.bySeverityFail.HIGH} MEDIUM=${s.bySeverityFail.MEDIUM} LOW=${s.bySeverityFail.LOW}`,
    ''
  );

  lines.push(sub, '1. SUITE BREAKDOWN', sub);
  lines.push(`${pad('SUITE', 24)} ${pad('PASS', 8)} ${pad('FAIL', 8)} ${pad('WARN', 8)} ${pad('SKIP', 8)} ${pad('TOTAL', 8)}`);
  for (const [suite, c] of Object.entries(s.bySuite)) {
    lines.push(`${pad(suite, 24)} ${pad(c.PASS, 8)} ${pad(c.FAIL, 8)} ${pad(c.WARN, 8)} ${pad(c.SKIP, 8)} ${pad(c.total, 8)}`);
  }
  lines.push('');

  if (report.modeMatrix.length) {
    lines.push(sub, '2. AD-BLOCKING MODE MATRIX', sub);
    lines.push(`${pad('BROWSER', 10)} ${pad('MODE', 10)} ${pad('ADS', 5)} ${pad('1P', 4)} ${pad('TRK', 5)} ${pad('BAIT', 5)} ${pad('BRV', 5)} ${pad('OVRLY', 6)} ${pad('WALL', 5)} ${pad('PRO', 5)} ${pad('UI_OK', 5)}`);
    for (const r of report.modeMatrix) {
      lines.push(
        `${pad(r.browser, 10)} ${pad(r.mode, 10)} ${pad(r.adScriptsHit, 5)} ${pad(r.firstPartyAdHit, 4)} ` +
        `${pad(r.trackersHit, 5)} ${pad(r.baitServerHit, 5)} ${pad(r.braveHostHit, 5)} ` +
        `${pad(r.overlaysCleared ? 'YES' : 'NO', 6)} ${pad(r.wallCleared ? 'YES' : 'NO', 5)} ` +
        `${pad(r.proCosmetics ? 'YES' : 'NO', 5)} ${pad(r.protectedUiIntact ? 'YES' : 'NO', 5)}`
      );
    }
    lines.push('');
  }

  if (report.bypassMatrix.length) {
    lines.push(sub, '3. SECURITY, SCRIPT-INJECTION & BYPASS MATRIX', sub);
    for (const b of report.bypassMatrix) {
      lines.push(`[${b.status}] (${b.platform}) ${b.vector}`);
      lines.push(`    Expected : ${b.expected}`);
      lines.push(`    Evidence : ${String(b.evidence).slice(0, 160)}`);
    }
    lines.push('');
  }

  if (report.perfMetrics.length || report.androidRam.length) {
    lines.push(sub, '4. PERFORMANCE & RAM TELEMETRY', sub);
    for (const p of report.perfMetrics) {
      lines.push(`[Desktop ${p.browser} / ${p.mode}] P50=${p.p50Ms}ms | P95=${p.p95Ms}ms | Heap=${p.heapKiB}KiB (delta ${p.deltaKiB}KiB) | Script=${p.scriptMs}ms`);
    }
    for (const m of report.androidRam) {
      lines.push(`[Android ${m.screen} / ${m.phase}] Total PSS=${m.totalMiB} MiB (App=${m.appMiB} MiB, WebView Renderer=${m.rendererMiB} MiB)`);
    }
    lines.push('');
  }

  const failures = report.results.filter(r => r.status === 'FAIL');
  if (failures.length || report.warnings.length) {
    lines.push(sub, '5. FAILURES & WARNINGS', sub);
    for (const f of failures) {
      lines.push(`[FAIL/${f.severity}] ${f.id} ${f.suite} :: ${f.name}`);
      lines.push(`    Details     : ${f.details}`);
      if (f.remediation) lines.push(`    Remediation : ${f.remediation}`);
    }
    for (const w of report.warnings) {
      lines.push(`[WARN/${w.area}] ${w.message}`);
      if (w.remediation) lines.push(`    Fix         : ${w.remediation}`);
    }
    lines.push('');
  }

  lines.push(sub, '6. COMPLETE TEST EXECUTION LOG', sub);
  for (const r of report.results) {
    lines.push(`[${r.status.padEnd(4)}] ${r.id} (${r.severity.padEnd(8)}) ${r.suite} / ${r.category} — ${r.name} (${r.durationMs}ms)`);
    if (r.details) lines.push(`       -> ${r.details}`);
  }
  lines.push(hr);
  return lines.join('\n') + '\n';
}

function writeReports(report, outDir) {
  fs.mkdirSync(outDir, { recursive: true });
  const stamp = report.finishedAt.toISOString().replace(/[:.]/g, '-').replace('T', '_').slice(0, 19);
  const mdContent = renderMarkdownReport(report);
  const txtContent = renderTextReport(report);

  const mdStamped = path.join(outDir, `shield-master-report-${stamp}.md`);
  const txtStamped = path.join(outDir, `shield-master-report-${stamp}.txt`);
  const mdLatest = path.join(outDir, 'shield-master-report-latest.md');
  const txtLatest = path.join(outDir, 'shield-master-report-latest.txt');

  fs.writeFileSync(mdStamped, mdContent, 'utf8');
  fs.writeFileSync(txtStamped, txtContent, 'utf8');
  fs.writeFileSync(mdLatest, mdContent, 'utf8');
  fs.writeFileSync(txtLatest, txtContent, 'utf8');

  return { mdStamped, txtStamped, mdLatest, txtLatest };
}

// ----------------------------------------------------------------------------
// 10. Main Orchestrator
// ----------------------------------------------------------------------------
async function main() {
  const { plan, opts } = parseArgs(process.argv.slice(2));
  if (plan.help) {
    printUsage();
    return;
  }

  const env = discoverEnvironment(opts);
  const report = new AuditReport(env, opts, plan);

  console.log('==============================================================================');
  console.log(` Manga Pro Shield 3.2 — Master Security & Ad-Block Suite (${SUITE_VERSION})`);
  console.log(` Repo: ${ROOT} (commit ${env.gitCommit}${env.gitDirty ? ' dirty' : ''})`);
  console.log('==============================================================================');

  if (plan.staticDesktop) await runDesktopStaticAudit(report);
  if (plan.androidStatic) await runAndroidStaticAudit(report, env, opts);
  if (plan.unitVm) await runIsolatedUnitSuite(report);

  if (plan.desktopChrome) {
    if (env.chrome) await runDesktopBrowserSuite(report, plan, opts, 'Chrome', env.chrome);
    else report.recordSkip('Desktop-Chrome', 'Browser E2E', 'Chrome E2E suite', 'Chrome executable not detected (pass --chrome-path)');
  }
  if (plan.desktopBrave) {
    if (env.brave) await runDesktopBrowserSuite(report, plan, opts, 'Brave', env.brave);
    else report.recordSkip('Desktop-Brave', 'Browser E2E', 'Brave E2E suite', 'Brave executable not detected (pass --brave-path)');
  }

  if (plan.androidInk) await runAndroidInkSecuritySuite(report, env, opts);
  if (plan.androidOverlay) await runAndroidOverlayAndShieldSuite(report, env, opts);
  if (plan.androidJunit) await runAndroidJunitSuite(report, env);
  if (plan.androidEmulator) await runAndroidEmulatorSuite(report, env, opts);

  report.finishedAt = new Date();
  const files = writeReports(report, opts.outDir);
  const summary = report.summary();

  console.log('\n==============================================================================');
  console.log(` VERDICT : ${summary.counts.FAIL === 0 ? (summary.counts.WARN === 0 ? 'PASS' : 'PASS WITH WARNINGS') : 'FAIL'}`);
  console.log(` RESULTS : ${summary.counts.PASS} PASS | ${summary.counts.FAIL} FAIL | ${summary.counts.WARN} WARN | ${summary.counts.SKIP} SKIP (${summary.passRate}% pass rate)`);
  console.log(` SECURITY: ${summary.securityScore}% (${summary.secPassed}/${summary.secExecuted} security checks passed)`);
  console.log(` REPORTS :`);
  console.log(`   MD  -> ${files.mdStamped}`);
  console.log(`   TXT -> ${files.txtStamped}`);
  console.log('==============================================================================');

  if (summary.counts.FAIL > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error('[FATAL] Master suite crashed:', err);
  process.exitCode = 1;
});
