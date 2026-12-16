import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Compile both global namespace files together for type checking, then concatenate
// their ordinary script output in dependency order. No deprecated outFile/module:none.
const scratch = mkdtempSync(join(tmpdir(), 'manga-pro-ts-'));
try {
  const local = 'node_modules/typescript/bin/tsc';
  const args = ['-p', 'tsconfig.json', '--outDir', scratch];
  const r = existsSync(local)
    ? spawnSync(process.execPath, [local, ...args], { stdio: 'inherit' })
    : spawnSync('tsc', args, { stdio: 'inherit' });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`TypeScript compilation failed (${r.status ?? r.signal}). Existing dist files were not replaced.`);
  const core = ['core.js', 'studio.js'].map(f => readFileSync(join(scratch, f), 'utf8')).join('\n;\n');
  const bundle = (...files) => files.map(f=>readFileSync('src/'+f+'.js','utf8')).join('\n;\n');
  const content = bundle('timed-captions', 'subtitles-ui', 'content');
  const output = {
    'core.js': core,
    'capture.js': bundle('capture'),
    'pcm.js': bundle('pcm'),
    'background.js': bundle('background','subtitles','caption-worker'),
    'advanced_renderer.js': readFileSync('src/advanced_renderer.js', 'utf8'),
    'content.js': `(()=>{if(globalThis.__mangaPro15Injected)return;globalThis.__mangaPro15Injected=true;\n${content}\n})();`,
    'wasm-config.js': `globalThis.MANGA_WASM_ENABLED=${existsSync('dist/manga_core.wasm')};\n`,
  };
  mkdirSync('dist', { recursive: true });
  for (const [f, data] of Object.entries(output)) writeFileSync(join('dist', f), data);
  await import('./build17.mjs');
  await import('./build18.mjs');
  console.log(`Build complete. Rust/WASM file ${existsSync('dist/manga_core.wasm') ? 'present' : 'absent (TypeScript fallback)'}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(scratch, { recursive: true, force: true });
}

await import('./build-storage.mjs');
