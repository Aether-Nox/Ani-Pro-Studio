// Transform only the mobile archive. Never write back to dist or desktop files.
import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { createHash, createPublicKey, generateKeyPairSync, sign, verify } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const Zip = createRequire(import.meta.url)('../vendor/jszip.min.js');
const root = 'release/mobile/';
const read = f => readFileSync(f, 'utf8');
const sha = b => createHash('sha256').update(b).digest();
const patch = (s, a, b) => { if (!s.includes(a)) throw Error('Missing mobile build marker ' + a); return s.replace(a, () => b); };
const css = read('mobile/touch.css');
export function transform(f, s) {
  if (f === 'manifest.json') {
    const m = JSON.parse(s);
    m.name = 'Manga Pro Mobile'; m.version_name = m.version + ' Mobile';
    m.description = 'Translate comics and timed captions with Gemini. Touch controls and optional site-wide ad filtering.';
    m.permissions = m.permissions.filter(p => !['tabCapture', 'offscreen'].includes(p));
    m.action.default_title = m.name;
    return JSON.stringify(m, null, 2);
  }
  if (f.endsWith('.html') && !s.includes('name="viewport"')) s = s.replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
  if (f === 'popup.html') s = s.replace('<strong>Manga Pro</strong>', '<strong>Manga Pro Mobile</strong>');
  if (f === 'popup.css') s += '\nbody.ink{width:min(400px,100vw)}.engine:has([data-index="3"]),#gpu,.gpu-label,.ink-air{display:none!important}.ink button{touch-action:manipulation;min-height:39px}.ink .mast strong{font-size:14px}.ink .mast{gap:6px}';
  if (f === 'popup.js') s = s.replace('...inkButtons.map', '...inkButtons.filter(b=>b.dataset.index!=="3").map').replace('Shared keys. v18 and v18.gpu share series and settings.', 'Mobile · Gemini');
  if (f === 'dist/ink-pages.js') s = s.replace("if(code==='18'){\n        const gpu=", "if(false){\n        const gpu=");
  if (f === 'dist/tri.js') s = patch(s, 'const gpu=version===', 'if(version==="18.gpu")throw Error("Local GPU models require the desktop build.");\n    const gpu=version===');
  if (f === 'dist/background.js') {
    s = patch(s, 'MAX_DECODED_BYTES = 128', 'MAX_DECODED_BYTES = 64');
    s = patch(s, 'MAX_PARALLEL_PANELS=6', 'MAX_PARALLEL_PANELS=2');
    s = patch(s, 'const limit=concurrencyOverride || automatic;', 'const limit=Math.min(2,concurrencyOverride || automatic);');
    s = patch(s, 'encodeLimiter = createSemaphore(2)', 'encodeLimiter = createSemaphore(1)');
    s = s.replace(/(apiLimiter|imageLimiter|sliceLimiter) = createSemaphore\(\d\)/g, '$1 = createSemaphore(2)');
  }
  if (/^dist\/(?:storage|v)(17|18)(?:-worker)?\.js$/.test(f)) s = s.replaceAll('Math.min(8,apiLimiter.getLimit()+2)', 'Math.min(2,apiLimiter.getLimit())');
  if (/^dist\/(?:v17-|v18-|arc3?-)?content\.js$/.test(f)) {
    s = patch(s, 'function initHUD() {', read('mobile/touch.js') + '\nfunction initHUD() {');
    s = patch(s, '  bindSubtitleControls(hud);', '  bindSubtitleControls(hud);\n  mobileReader(hud);');
    s = patch(s, '  watchPanelShields(hud);', '  watchPanelShields(hud);\n  {const mobileStyle=document.createElement("style");mobileStyle.textContent=' + JSON.stringify(css) + ';document.documentElement.append(mobileStyle);}');
    s = patch(s, 'activeImageEncodes>=3', 'activeImageEncodes>=1');
    s = patch(s, 'hud.addEventListener("mousedown", (e) => {', 'hud.addEventListener("mousedown", (e) => {\n    return;');
    s = s.replace('function addRepair(toolbar,box,bubble,img){', 'function addRepair(toolbar,box,bubble,img){return;');
    const start = s.indexOf('  const startDrag = (e) => {'), end = s.indexOf('function mountTranslations', start);
    if (start < 0 || end < 0) throw Error('Touch editing');
    const drag = s.slice(start, end).replaceAll('mousedown', 'pointerdown').replaceAll('mousemove', 'pointermove').replaceAll('mouseup', 'pointerup')
      .replaceAll('window.addEventListener("pointerup", onMouseUp);', 'window.addEventListener("pointerup", onMouseUp);window.addEventListener("pointercancel",onMouseUp);')
      .replaceAll('window.removeEventListener("pointerup", onMouseUp);', 'window.removeEventListener("pointerup", onMouseUp);window.removeEventListener("pointercancel",onMouseUp);');
    s = s.slice(0, start) + drag + s.slice(end);
    s = s.replace('overlay.onmousedown =', 'overlay.onpointercancel=cleanupLasso;\n  overlay.onpointerdown =').replace('overlay.onmousemove =', 'overlay.onpointermove =').replace('overlay.onmouseup =', 'overlay.onpointerup =');
  }
  return s;
}
export async function mobile(files) {
  const zip = new Zip();
  for (const name of files) {
    if (/^vendor\/(ai18|gpu18)\//.test(name)) continue;
    const raw = /\.(?:js|css|html|json)$/.test(name) ? transform(name, read(name)) : readFileSync(name);
    zip.file(name, raw, { date: new Date('2020-01-01T00:00:00Z') });
  }
  const archive = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
  await Zip.loadAsync(archive, { checkCRC32: true });
  mkdirSync(root, { recursive: true });
  writeFileSync(root + 'Manga-Pro-Mobile.zip', archive);
  console.log('Mobile ZIP', archive.length);
  if (process.platform !== 'win32') { console.log('Use Chromium pack extension to sign on this platform.'); return; }
  const ps = spawnSync('pwsh.exe', ['-v'], { stdio: 'ignore' }).status === 0 ? 'pwsh.exe' : 'powershell.exe';
  const seal = (args, input) => {
    const r = spawnSync(ps, ['-NoProfile', '-NonInteractive', '-File', 'scripts/mobile-key.ps1', ...args], { encoding: 'utf8', input });
    if (r.status !== 0) throw Error('Could not load the Windows-protected mobile signing key. ' + String(r.stderr || r.error?.message || '').slice(0, 200));
    return r.stdout.trim();
  };
  let keyB64 = seal([]);
  if (!keyB64) {
    const { privateKey: pem } = generateKeyPairSync('rsa', {
      modulusLength: 3072,
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'der' }
    });
    keyB64 = seal(['-Create'], Buffer.from(pem, 'ascii').toString('base64'));
  }
  const privateKey = Buffer.from(keyB64, 'base64').toString('ascii');
  const publicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'der' });
  const cat = (...parts) => Buffer.concat(parts);
  function varint(n) { const b = []; while (n >= 128) { b.push((n & 127) | 128); n >>>= 7; } return Buffer.from([...b, n]); }
  const field = (tag, bytes) => cat(varint(tag * 8 + 2), varint(bytes.length), bytes);
  const size = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
  const data = field(1, sha(publicKey).subarray(0, 16));
  const input = cat(Buffer.from('CRX3 SignedData\0'), size(data.length), data, archive);
  const sig = sign('sha256', input, privateKey);
  if (!verify('sha256', input, createPublicKey(privateKey), sig)) throw Error('Mobile signature');
  const header = cat(field(2, cat(field(1, publicKey), field(2, sig))), field(10000, data));
  const crx = cat(Buffer.from('Cr24'), size(3), size(header.length), header, archive);
  writeFileSync(root + 'Manga-Pro-Mobile.crx.partial', crx);
  renameSync(root + 'Manga-Pro-Mobile.crx.partial', root + 'Manga-Pro-Mobile.crx');
  writeFileSync(root + 'SHA256SUMS.txt', [['crx', crx], ['zip', archive]].map(([ext, bytes]) => sha(bytes).toString('hex') + '  Manga-Pro-Mobile.' + ext + '\n').join(''));
  console.log('Signed CRX3', crx.length);
}
