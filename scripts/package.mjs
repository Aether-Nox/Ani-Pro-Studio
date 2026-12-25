// Strict allowlist: no source, tests, .git, keys, local cache or build toolchain.
import { pipeline } from 'node:stream/promises'; import { createWriteStream, renameSync } from 'node:fs'; import { createRequire } from 'node:module'; import { readFileSync, readdirSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto'; const require = createRequire(import.meta.url); const JSZip = require('../vendor/jszip.min.js'); const zip = new JSZip();
const files = ['manifest.json', 'dist/strip_scan.wasm', 'popup.html', 'popup.css', 'popup.js', 'options17.html', 'reader17.html', ...['auto', 'dual', 'core17', 'v17-worker', 'v17-content', 'v17-pcm', 'options17', 'studio-options17', 'reader17', 'memory-options'].map(f => 'dist/' + f + '.js'), 'options.html', 'options.js', 'studio-options.js', 'studio.css', 'reader.html', 'reader.js', 'reader.css', 'dist/background.js', 'capture.html', 'dist/capture.js', 'dist/pcm.js', 'dist/content.js', 'dist/core.js', 'dist/advanced_renderer.js', 'dist/wasm-config.js', 'vendor/jszip.min.js', 'vendor/JSZip-LICENSE.md', ...['16', '32', '48', '128'].map(s => `icons/icon${s}.png`)]; if (existsSync('dist/manga_core.wasm')) files.push('dist/manga_core.wasm');
files.push(...readdirSync('icons/type').map(f=>'icons/type/'+f),'browser.html','browser.js','ink2.css','welcome.html', 'welcome.css', 'welcome.js', 'icons/ink-day.webp', 'icons/ink-night.webp', 'icons/ink-spring.webp', 'icons/ink-winter.webp',
  'dist/storage.wasm', 'dist/storage-policy.js', 'dist/storage-worker.js', 'dist/storage17.js', 'dist/storage18.js', 'dist/ink-icons.js', 'dist/ink-hud.js', 'dist/ink-pages.css', 'dist/ink-pages.js', 'icons/skyline.jpg',
  ...[16, 32, 48, 128].map(n => 'icons/ink' + n + '.png'));
files.push(
  ...Array.from({length:64},(_,i)=>'shield/idx/'+i+'.dat'),
  ...['policy.js','center.js','center.css','control.html','indexed.js','runtime.js','regional.js','index.wasm','fortress31.js','navigation.js'].map(n=>'shield/'+n),
  'shield/player-bridge.js','shield/player-shield.js','shield/stubs/vast.xml','shield/stubs/noop.js','shield/stubs/ima3.js',
  'shield/sites.js','shield/fortress.js','shield/brave.json','shield/BRAVE-LICENSE.txt','shield/worker.js', 'shield/page.js', 'shield/defuse.js', 'shield/noop.js',
  'shield/menu.js', 'shield/domains.json', 'shield/NOTICE.txt','shield/pro/procedural.json','shield/pro/rulesets/annoyances_mobile.json',
  'shield/pro/cosmetic-runner.js', 'shield/pro/cosmetics.json',
  'shield/pro/scriptlets.js', 'shield/pro/meta.json', 'shield/pro/hosts.json',
  'shield/pro/rulesets/easylist.json', 'shield/pro/rulesets/easyprivacy.json', 'shield/pro/rulesets/ublock.json',
  ...readdirSync('shield/pro/redirects').map(f => 'shield/pro/redirects/' + f)
);
const mobileOnly = process.argv.includes("--mobile");
const lite = process.argv.includes('--ink-lite');
const modelFiles = mobileOnly ? {} : { ...JSON.parse(readFileSync('scripts/ai18-files.json', 'utf8')), ...JSON.parse(readFileSync('scripts/gpu18-files.json', 'utf8')) };
if(lite) for(const file of Object.keys(modelFiles)) {
  if(file.startsWith('vendor/gpu18/whisper-small/'))delete modelFiles[file];
}
for (const [file, digest] of Object.entries(modelFiles)) {
  if (!/^vendor\/(?:ai18|gpu18)\/(?:(?:whisper|whisper-small|speaker)\/(?:onnx\/)?)?[a-zA-Z0-9_-][\w.-]*$/.test(file) || file.includes('..')) throw Error('Invalid model file ' + file);
  if (createHash('sha256').update(readFileSync(file)).digest('hex') !== digest) throw Error('Local AI integrity check failed for ' + file);
}
files.push('dist/arc3-content.js', 'dist/arc-content.js', 'dist/arc-audio.js', 'dist/live18-pcm.js', 'gpu.css', 'gpu.html', 'dist/gpu-settings.js', 'dist/gpu18.mjs', 'dist/voices18.mjs', 'inference18.html', 'reader18.html', 'options18.html', 'dist/ai18.mjs',
  ...['tri', 'core18', 'v18-worker', 'v18-content', 'options18', 'studio-options18', 'reader18', 'memory-options18', 'inference18'].map(name => 'dist/' + name + '.js'),
  ...Object.keys(modelFiles));
if (files.some(f => !existsSync(f))) throw new Error('Missing runtime file; run npm run build first'); const config = readFileSync('dist/wasm-config.js', 'utf8'); const match = /^\s*globalThis\.MANGA_WASM_ENABLED\s*=\s*(true|false)\s*;?\s*$/.exec(config); if (!match) throw new Error('Invalid WASM config; run npm run build'); const enabled = match[1] === 'true'; if (enabled !== files.includes('dist/manga_core.wasm')) throw new Error('WASM config mismatch; run npm run build:rust, then npm run build'); if (enabled) { const bytes = readFileSync('dist/manga_core.wasm'); if (!WebAssembly.validate(bytes)) throw new Error('Invalid WASM binary; run npm run build:rust'); const exports = new Map(WebAssembly.Module.exports(new WebAssembly.Module(bytes)).map(x => [x.name, x.kind])); const required = ['best_row', 'buffer_capacity', 'buffer_ptr', 'overlap_min', 'flat_surface', 'glyph_mask', 'bubble_boundary']; if (exports.get('memory') !== 'memory' || required.some(n => exports.get(n) !== 'function')) throw new Error('Outdated WASM binary: missing V16.3 exports; run npm run build:rust'); } const scanner = new WebAssembly.Instance(new WebAssembly.Module(readFileSync('dist/strip_scan.wasm'))).exports;
if (scanner.capacity() !== 262144 || scanner.solid_pixels(16, 0) !== 16) throw Error('Invalid strip scanner');
if (mobileOnly) { await (await import("./mobile.mjs")).mobile(files); process.exit(0); }
const sha = []; for (const f of files) { let b = readFileSync(f);
if (lite && f === 'manifest.json') {
  const m = JSON.parse(b);
  m.version_name = m.version + ' Lite';
  b = Buffer.from(JSON.stringify(m,null,2)+'\n');
}
zip.file(f, b, { date: new Date('2020-01-01T00:00:00Z'), compression: f.endsWith('.onnx') ? 'STORE' : 'DEFLATE' }); sha.push(`${createHash('sha256').update(b).digest('hex')}  ${f}`); } mkdirSync('release/latest', { recursive: true });
// Stream the large local model package without a second in-memory ZIP copy.
const output = lite ? 'release/latest/Manga-Pro-Ink-2-Lite.zip' : 'release/latest/Manga-Pro-store.zip';
const staged = output+'.partial';
await pipeline(zip.generateNodeStream({ streamFiles: true, compression: 'DEFLATE', compressionOptions: { level: 9 } }), createWriteStream(staged));
// On Windows a scanner can hold the newly closed archive for several seconds.
// Keep the previous valid package until the complete replacement is ready.
for (let retry = 0; ; retry++) {
  try { renameSync(staged, output); break; }
  catch (error) {
    if (!['EPERM', 'EBUSY', 'EACCES'].includes(error.code) || retry >= 30) throw error;
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
}
writeFileSync(lite ? output+'.sha256sums.txt' : 'release/latest/SHA256SUMS.txt', sha.join('\n') + '\n'); console.log('Created '+output+' (runtime files only)');