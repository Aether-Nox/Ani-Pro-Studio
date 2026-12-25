// node tests/iqoo-compare.cjs reports/iqoo42.txt reports/render49{a,b,c}.txt
// Input is the unmodified output of iqoo-session.ps1. Use explicit paths on Windows.
const fs = require('node:fs');
const assert = require('node:assert/strict');

function read(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r/g, '');
  const number = (pattern, source = text) => {
    const m = source.match(pattern);
    assert.ok(m, file + ' missing ' + pattern);
    return Number(m[1]);
  };
  assert.match(text, /LaunchState: COLD[\s\S]+Wikipedia\n[\s\S]+MANGA Plus\n[\s\S]+After scroll\n/);
  assert.equal(number(/Targeted log lines (\d+)/), 0, file);
  const end = text.split('After scroll\n')[1];
  const frames = number(/Total frames rendered: (\d+)/, end);
  const slow = number(/Janky frames: (\d+)/, end);
  assert.ok(frames > 0 && slow <= frames, file);
  return {
    file, build: number(/Build (\d+)/), launch: number(/TotalTime: (\d+)/),
    frames, slow, jank: 100 * slow / frames,
    p50: number(/50th percentile: (\d+)ms/, end),
    p95: number(/95th percentile: (\d+)ms/, end),
    p99: number(/99th percentile: (\d+)ms/, end),
    graphicsMiB: number(/Graphics:\s+(\d+)/, end) / 1024,
    pssMiB: number(/TOTAL PSS:\s+(\d+)/, end) / 1024
  };
}

function median(rows, key) {
  const sorted = rows.map(row => row[key]).sort((a,b) => a-b);
  const mid = Math.floor(sorted.length / 2);
  return (sorted[mid] + sorted[sorted.length - 1 - mid]) / 2;
}

const [baseline, ...runs] = process.argv.slice(2).map(read);
assert.ok(runs.length >= 3, 'Use a baseline followed by at least three cold runs');
assert.equal(new Set(runs.map(r => r.file)).size, runs.length, 'Duplicate report');
assert.equal(new Set(runs.map(r => r.build)).size, 1, 'Mixed builds');
const summary = {file: 'median'};
for (const key of Object.keys(baseline).slice(1)) summary[key] = median(runs, key);
console.table([baseline, ...runs, summary].map(row => Object.fromEntries(
  Object.entries(row).map(([key, value]) => [key, typeof value === 'number' ? +value.toFixed(2) : value])
)));
if (!(summary.pssMiB < baseline.pssMiB && summary.jank < baseline.jank)) {
  console.error('Median PSS and jank must both be below the baseline');
  process.exitCode = 1;
}
