'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const JSZip = require('../vendor/jszip.min.js');

const ROOT = path.resolve(__dirname, '..');

function walkFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

test('Mobile extension archive: zero AI models, low-RAM limits, Pro shield included & valid CRX3', async (t) => {
  const zipPath = path.join(ROOT, 'release/mobile/Manga-Pro-Mobile.zip');
  if (!fs.existsSync(zipPath)) return t.skip('Run npm run package:mobile to verify mobile archive');

  const buf = fs.readFileSync(zipPath);
  // Ensure archive stays lightweight without ONNX/Whisper models
  assert.ok(buf.length < 15 * 1024 * 1024, `Mobile ZIP too large (${(buf.length / 1048576).toFixed(1)} MB)`);

  const zip = await JSZip.loadAsync(buf);
  const names = Object.keys(zip.files);

  assert.ok(!names.some(n => /\.onnx$/i.test(n) || n.startsWith('vendor/ai18/') || n.startsWith('vendor/gpu18/')),
    'Mobile build must not contain local AI models');

  for (const required of [
    'shield/worker.js', 'shield/page.js', 'shield/defuse.js', 'shield/noop.js',
    'shield/pro/hosts.json', 'shield/pro/cosmetic-runner.js', 'shield/pro/scriptlets.js', 'shield/pro/procedural.json',
    'shield/pro/rulesets/easylist.json', 'shield/pro/rulesets/easyprivacy.json',
    'shield/pro/rulesets/ublock.json', 'shield/pro/rulesets/annoyances_mobile.json'
  ]) {
    assert.ok(names.includes(required), `Mobile ZIP missing ${required}`);
  }

  const mf = JSON.parse(await zip.file('manifest.json').async('string'));
  assert.ok(!mf.permissions.includes('tabCapture') && !mf.permissions.includes('offscreen'));

  const bg = await zip.file('dist/background.js').async('string');
  assert.match(bg, /MAX_DECODED_BYTES = 64/);
  assert.match(bg, /MAX_PARALLEL_PANELS=2/);

  const crxPath = path.join(ROOT, 'release/mobile/Manga-Pro-Mobile.crx');
  if (fs.existsSync(crxPath)) {
    const crx = fs.readFileSync(crxPath);
    assert.equal(crx.toString('ascii', 0, 4), 'Cr24');
    assert.equal(crx.readUInt32LE(4), 3);
    assert.ok(crx.subarray(12 + crx.readUInt32LE(8)).equals(buf), 'CRX3 payload must match ZIP bytes');
  }
});

test('Android Kotlin project: structure, compact size, and strict zero-malware security audit', (t) => {
  const androidDir = path.join(ROOT, 'android-app');
  if (!fs.existsSync(androidDir)) return t.skip('Run npm run build:android to audit Kotlin project');

  const files = walkFiles(path.join(androidDir,'app/src'));

  // 1. Zero AI models, zero native .so/.exe/.apk binaries hidden inside project
  for (const f of files) {
    assert.doesNotMatch(f, /\.(onnx|wasm|so|apk|dex|jar|exe|bat|sh)$/i, `Unexpected binary/model in android-app: ${f}`);
  }

  // 2. Compact asset footprint check
  const assetsDir = path.join(androidDir, 'app/src/main/assets/shield');
  const requiredAssets = ['domains.txt', 'noop.js', 'defuse.js', 'page.js', 'scriptlets.js', 'cosmetics.json', 'procedural.json', 'reader-overlay.js'];
  let totalAssetBytes = 0;
  for (const name of requiredAssets) {
    const full = path.join(assetsDir, name);
    assert.ok(fs.existsSync(full), `Missing Android shield asset: ${name}`);
    totalAssetBytes += fs.statSync(full).size;
  }
  const domains = fs.readFileSync(path.join(assetsDir, 'domains.txt'), 'utf8').trim().split('\n');
  assert.ok(domains.length > 50000, `Expected >50k blocked domains, got ${domains.length}`);
  assert.ok(totalAssetBytes < 25 * 1024 * 1024, `Uncompressed Android assets too large: ${(totalAssetBytes / 1048576).toFixed(1)} MB`);

  // 3. Strict AndroidManifest.xml security audit (zero spyware permissions)
  const manifestXml = fs.readFileSync(path.join(androidDir, 'app/src/main/AndroidManifest.xml'), 'utf8');
  const perms = [...manifestXml.matchAll(/uses-permission\s+android:name="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(perms, ['android.permission.INTERNET'], 'Android app must ONLY request INTERNET permission');
  assert.match(manifestXml, /android:allowBackup="false"/);
  assert.doesNotMatch(manifestXml, /<service\b|<receiver\b|RECEIVE_BOOT_COMPLETED|REQUEST_INSTALL_PACKAGES|SYSTEM_ALERT_WINDOW|BIND_ACCESSIBILITY_SERVICE/i);

  // 4. Kotlin source zero-malware & privacy audit
  const ktFiles = files.filter(f => f.endsWith('.kt'));
  assert.ok(ktFiles.length >= 3, 'Expected AdBlockEngine.kt, GeminiTranslator.kt, MainActivity.kt');
  const allowedUrls = [
    'https://generativelanguage.googleapis.com/',
    'https://d3ward.github.io/toolz/adblock'
  ];

  for (const f of ktFiles) {
    const code = fs.readFileSync(f, 'utf8');
    // No dynamic code execution, shell commands, root escalation, or reflection loaders
    assert.doesNotMatch(code, /DexClassLoader|PathClassLoader|InMemoryDexClassLoader|Runtime\.getRuntime\(\)|ProcessBuilder|exec\s*\(|\/system\/bin\/su/i,
      `Forbidden dynamic execution / shell API in ${path.basename(f)}`);
    // No hardcoded credentials
    assert.doesNotMatch(code, /AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{17,}/,
      `Hardcoded API key in ${path.basename(f)}`);
    // Verify every literal URL in Kotlin code is on the explicit allowlist
    for (const match of code.matchAll(/https?:\/\/[^\s"'`$)]+/g)) {
      assert.ok(
        allowedUrls.some(prefix => match[0].startsWith(prefix)),
        `Unexpected hardcoded URL in ${path.basename(f)}: ${match[0]}`
      );
    }
  }

  // 5. Verify reader-overlay.js is clean and contains no eval/fetch/exfiltration
  const overlay = fs.readFileSync(path.join(assetsDir, 'reader-overlay.js'), 'utf8');
  new Function(overlay);
  assert.doesNotMatch(overlay, /\beval\s*\(|\bnew\s+Function\s*\(|\bfetch\s*\(|XMLHttpRequest|WebSocket/);
});
test('Shield 2 APK assets match source, with no bridge or debug signing fallback',async t=>{
  const root = path.join(ROOT,'android-app/app');
  const activity = fs.readFileSync(path.join(root,'src/main/kotlin/com/mangapro/mobile/MainActivity.kt'),'utf8');
  assert.doesNotMatch(activity,/addJavascriptInterface|@JavascriptInterface/);
  assert.match(activity,/epoch == id/);
  assert.doesNotMatch(fs.readFileSync(path.join(root,'build.gradle.kts'),'utf8'),/getByName\("debug"\)/);
  assert.doesNotMatch(fs.readFileSync(path.join(ROOT,'scripts/build-android-kotlin.mjs'),'utf8'),/rmSync/);
  const apk=path.join(ROOT,'release/android/Manga-Pro-Shield-2.0.apk');
  if(!fs.existsSync(apk))return t.skip('Build signed APK first');
  const bytes=fs.readFileSync(apk);
  const sum = require('node:crypto').createHash('sha256').update(bytes).digest('hex');
  assert.equal(sum, fs.readFileSync(apk+'.sha256','utf8').trim().split(' ')[0].toLowerCase());
  const zip=await JSZip.loadAsync(bytes);
  const dir=path.join(root,'src/main/assets/shield');
  for(const name of fs.readdirSync(dir)){
    const actual=await zip.file('assets/shield/'+name).async('nodebuffer');
    assert(actual.equals(fs.readFileSync(path.join(dir,name))),name);
  }
});
