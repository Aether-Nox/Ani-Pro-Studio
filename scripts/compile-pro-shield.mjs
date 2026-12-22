// scripts/compile-pro-shield.mjs
// Compiles EasyList + EasyPrivacy + uBlock uAssets + AdGuard Mobile/Annoyances/URL Tracking
// into static MV3 DNR rulesets, redirect surrogates, native CSS, procedural cosmetics, and zero-eval scriptlets.
import https from 'node:https';
import zlib from 'node:zlib';

import { mkdirSync, readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';
import { Filter, FilterConverter } from '@adguard/dnr-converter';
import { scriptlets } from '@adguard/scriptlets';
import { Redirects, getRedirectFilename } from '@adguard/scriptlets/redirects';
import { convertUboToAdg } from '@adguard/scriptlets/converters';
import { isValidScriptletName } from '@adguard/scriptlets/validators';

const OUT = process.env.SHIELD_STAGING === '1' ? 'node_modules/.cache/shield-stage/pro' : 'shield/pro';
const RULESETS_DIR = path.join(OUT, 'rulesets');
const REDIRECTS_DIR = path.join(OUT, 'redirects');
const CACHE_DIR = 'node_modules/.cache/pro-shield-lists';

const LISTS = [
  {
    id: 1,
    name: 'easylist',
    maxRules: 65000,
    maxRegex: 200,
    urls: ['https://easylist.to/easylist/easylist.txt']
  },
  {
    id: 2,
    name: 'easyprivacy',
    maxRules: 65000,
    maxRegex: 200,
    urls: ['https://easylist.to/easylist/easyprivacy.txt']
  },
  {
    id: 3,
    name: 'ublock',
    maxRules: 30000,
    maxRegex: 250,
    urls: [
      'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/filters.txt',
      'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/quick-fixes.txt',
      'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/privacy.txt',
      'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/badware.txt',
      'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/unbreak.txt'
    ]
  },
  {
    id: 4,
    name: 'annoyances_mobile',
    maxRules: 55000,
    maxRegex: 200,
    urls: [
      'https://filters.adtidy.org/extension/chromium/filters/11_optimized.txt', // AdGuard Mobile Ads
      'https://filters.adtidy.org/extension/chromium/filters/14_optimized.txt', // AdGuard Annoyances (cookies/popups/app banners)
      'https://filters.adtidy.org/extension/chromium/filters/17.txt',           // AdGuard URL Tracking ($removeparam)
      'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/annoyances-cookies.txt',
      'https://raw.githubusercontent.com/uBlockOrigin/uAssets/master/filters/annoyances-others.txt'
    ]
  }
];

function httpsGetText(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error(`Too many redirects for ${url}`));
    if (!url.startsWith('https://')) return reject(Error('Filter list must use HTTPS'));
    const req = https.get(url, {
      agent: false,
      timeout: 30000,
      headers: {
        'User-Agent': 'MangaPro-Shield-Compiler/1.1',
        'Accept-Encoding': 'gzip, deflate, br',
        'Connection': 'close'
      }
    }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        const nextUrl = new URL(res.headers.location, url).href;
        return resolve(httpsGetText(nextUrl, redirects + 1));
      }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        res.resume();
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      const enc = (res.headers['content-encoding'] || '').toLowerCase();
      const stream = enc === 'gzip' ? res.pipe(zlib.createGunzip())
        : enc === 'br' ? res.pipe(zlib.createBrotliDecompress())
        : enc === 'deflate' ? res.pipe(zlib.createInflate())
        : res;
      const chunks = [];
      let bytes = 0;
      stream.on('data', (c) => {
        bytes += c.length;
        if (bytes > 32 * 1024 * 1024) return stream.destroy(Error('Oversized filter list'));
        chunks.push(c);
      });
      stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      stream.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error(`Timeout fetching ${url}`)));
    req.on('error', reject);
  });
}

async function fetchText(url) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cacheFile = path.join(CACHE_DIR, url.replace(/[^a-z0-9.-]+/gi, '_'));
  if (process.argv.includes('--cached')) return readFileSync(cacheFile,'utf8');
  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const text = await httpsGetText(url);
      if (text.length < 1000 || /^\s*</.test(text)) throw Error('Invalid filter list');
      writeFileSync(cacheFile, text, 'utf8');
      return text;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 800 * attempt));
    }
  }
  if (existsSync(cacheFile) && !process.env.CI) {
    console.warn(`Using cached list for ${url}: ${lastErr.message}`);
    return readFileSync(cacheFile, 'utf8');
  }
  throw lastErr;
}
// 1. Extract all @adguard/scriptlets redirect surrogates into shield/pro/redirects/
function extractRedirects() {
  rmSync(REDIRECTS_DIR, { recursive: true, force: true });
  mkdirSync(REDIRECTS_DIR, { recursive: true });

  const ymlPath = 'node_modules/@adguard/scriptlets/dist/redirects.yml';
  const rawYaml = readFileSync(ymlPath, 'utf8');
  const redirects = new Redirects(rawYaml);
  const titles = [...rawYaml.matchAll(/^\s*(?:-\s*)?title:\s*['"]?([^'"\r\n]+)['"]?\s*$/gm)].map(m => m[1].trim());
  const written = new Set();

  for (const title of titles) {
    const item = redirects.getRedirect(title);
    if (!item || typeof item.content !== 'string') continue;
    let filename;
    try { filename = getRedirectFilename(title); } catch { continue; }
    if (!filename || filename.includes('/') || filename.includes('..') || written.has(filename)) continue;

    const isBase64 = /;base64/i.test(item.contentType || '');
    const payload = isBase64
      ? Buffer.from(item.content.replace(/^data:[^;]+;base64,/i, '').trim(), 'base64')
      : Buffer.from(item.content, 'utf8');
    writeFileSync(path.join(REDIRECTS_DIR, filename), payload);
    written.add(filename);
  }
  return written;
}

function parseAdgScriptletArgs(callText) {
  const m = /^\/\/scriptlet\(([\s\S]*)\)$/.exec(callText.trim());
  if (!m) return null;
  const inner = m[1].trim();
  if (!inner) return null;
  const args = [];
  let i = 0;
  while (i < inner.length) {
    while (i < inner.length && /[\s,]/.test(inner[i])) i++;
    if (i >= inner.length) break;
    const quote = inner[i];
    if (quote !== "'" && quote !== '"') return null;
    i++;
    let val = '';
    while (i < inner.length && inner[i] !== quote) {
      if (inner[i] === '\\' && i + 1 < inner.length) { val += inner[i + 1]; i += 2; }
      else val += inner[i++];
    }
    if (inner[i] !== quote) return null;
    i++;
    args.push(val);
  }
  return args.length ? { name: args[0], args: args.slice(1) } : null;
}

function splitDomains(raw) {
  const include = [], exclude = [];
  for (const part of raw.split(',')) {
    const d = part.trim().toLowerCase();
    if (!d || d.includes('*') || d.includes('/')) continue;
    if (d.startsWith('~')) exclude.push(d.slice(1));
    else include.push(d);
  }
  return { include, exclude };
}

// Parse balanced procedural pseudo-classes into a compact AST:
// [baseSelector, opsArray] where op = [type, arg]
const PROCEDURAL_PSEUDO_RE = /:(has-text|contains|upward|nth-ancestor|remove|remove-attr|remove-class)\(/i;
const UNSUPPORTED_PSEUDO_RE = /:(xpath|matches-css(?:-before|-after)?|matches-path|matches-attr|matches-prop|min-text-length|others|watch-attr|shadow)\(/i;

function parseProceduralSelector(raw) {
  if (UNSUPPORTED_PSEUDO_RE.test(raw)) return null;
  const firstMatch = PROCEDURAL_PSEUDO_RE.exec(raw);
  if (!firstMatch) return null;

  const base = raw.slice(0, firstMatch.index).trim() || '*';
  if (base === '*' || base.includes(':-abp-')) return null;

  const ops = [];
  let pos = firstMatch.index;
  while (pos < raw.length) {
    if (raw[pos] !== ':') return null;
    const paren = raw.indexOf('(', pos);
    if (paren < 0) return null;
    const name = raw.slice(pos + 1, paren).toLowerCase();
    if (!['has-text', 'contains', 'upward', 'nth-ancestor', 'remove', 'remove-attr', 'remove-class'].includes(name)) {
      return null;
    }
    // Walk balanced parentheses
    let depth = 1, i = paren + 1;
    while (i < raw.length && depth > 0) {
      if (raw[i] === '\\') { i += 2; continue; }
      if (raw[i] === '(') depth++;
      else if (raw[i] === ')') depth--;
      i++;
    }
    if (depth !== 0) return null;
    const arg = raw.slice(paren + 1, i - 1).trim();

    if (name === 'has-text' || name === 'contains') {
      if (!arg) return null;
      const reMatch = /^\/(.+)\/([imsu]*)$/.exec(arg);
      if (reMatch) {
        try { new RegExp(reMatch[1], reMatch[2]); } catch { return null; }
        ops.push(['textRe', reMatch[1], reMatch[2]]);
      } else {
        const clean = arg.replace(/^["']|["']$/g, '');
        if (!clean) return null;
        ops.push(['text', clean.toLowerCase()]);
      }
    } else if (name === 'upward' || name === 'nth-ancestor') {
      if (/^\d+$/.test(arg)) {
        const n = Number(arg);
        if (n < 1 || n > 20) return null;
        ops.push(['upN', n]);
      } else if (arg) {
        ops.push(['upSel', arg]);
      } else return null;
    } else if (name === 'remove') {
      ops.push(['remove']);
    } else if (name === 'remove-attr' || name === 'remove-class') {
      const clean = arg.replace(/^["']|["']$/g, '');
      if (!clean || clean.startsWith('/')) return null;
      ops.push([name === 'remove-attr' ? 'rmAttr' : 'rmClass', clean]);
    }
    pos = i;
  }
  return ops.length ? [base, ops] : null;
}

function collectCosmeticsAndScriptlets(allLines) {
  const cssByDomain = new Map();
  const cssExceptions = new Map();
  const stylesByDomain = new Map();
  const proceduralByDomain = new Map();
  const scriptletCalls = new Map();
  const scriptletExceptions = new Map();

  const addToMapSet = (map, key, val) => {
    let set = map.get(key);
    if (!set) { set = new Set(); map.set(key, set); }
    set.add(val);
  };

  for (const rawLine of allLines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('!') || line.startsWith('[')) continue;

    // 1. Scriptlets (##+js / #%#//scriptlet)
    if (line.includes('##+js(') || line.includes('#@#+js(') || line.includes('#%#//scriptlet(') || line.includes('#@%#//scriptlet(')) {
      let adgRules = [line];
      if (line.includes('+js(')) {
        try { adgRules = convertUboToAdg(line); } catch { continue; }
      }
      for (const adg of adgRules) {
        const isException = adg.includes('#@%#');
        const sep = isException ? '#@%#' : '#%#';
        const idx = adg.indexOf(sep);
        if (idx <= 0) continue;
        const { include, exclude } = splitDomains(adg.slice(0, idx));
        if (!include.length || exclude.length) continue;
        const parsed = parseAdgScriptletArgs(adg.slice(idx + sep.length));
        if (!parsed || !isValidScriptletName(parsed.name)) continue;
        for (const d of include) {
          if (isException) addToMapSet(scriptletExceptions, d, parsed.name);
          else addToMapSet(scriptletCalls, d, JSON.stringify([parsed.name, parsed.args]));
        }
      }
      continue;
    }

    // 2. AdGuard CSS injection: domain#$#selector { declarations }
    const adgStyleIdx = line.indexOf('#$#');
    if (adgStyleIdx > 0 && !line.includes('#@$#')) {
      const ruleBody = line.slice(adgStyleIdx + 3).trim();
      if (ruleBody && !PROCEDURAL_PSEUDO_RE.test(ruleBody) && !UNSUPPORTED_PSEUDO_RE.test(ruleBody) && !ruleBody.includes('@import') && !ruleBody.includes('url(')) {
        const { include, exclude } = splitDomains(line.slice(0, adgStyleIdx));
        if (include.length && !exclude.length) {
          for (const d of include) addToMapSet(stylesByDomain, d, ruleBody);
        }
      }
      continue;
    }

    // 3. Cosmetic & procedural rules (##, #@#, #?#)
    const sep = line.includes('#@#') ? '#@#' : line.includes('#?#') ? '#?#' : line.includes('##') ? '##' : null;
    if (!sep) continue;
    const idx = line.indexOf(sep);
    if (idx <= 0) continue;
    const selector = line.slice(idx + sep.length).trim();
    if (!selector || selector.startsWith('^') || selector.startsWith('+js(')) continue;

    const { include, exclude } = splitDomains(line.slice(0, idx));
    if (!include.length || exclude.length) continue;

    if (sep === '#@#') {
      for (const d of include) addToMapSet(cssExceptions, d, selector);
      continue;
    }

    // uBlock :style(...) -> native CSS rule
    const styleMatch = /^(.+?):style\(([^)]+)\)$/.exec(selector);
    if (styleMatch) {
      const sel = styleMatch[1].trim(), decl = styleMatch[2].trim();
      if (sel && decl && !PROCEDURAL_PSEUDO_RE.test(sel) && !UNSUPPORTED_PSEUDO_RE.test(sel) && !decl.includes('url(')) {
        for (const d of include) addToMapSet(stylesByDomain, d, `${sel}{${decl}}`);
      }
      continue;
    }

    // Procedural cosmetic selectors (:has-text, :contains, :upward, :remove, etc.)
    if (PROCEDURAL_PSEUDO_RE.test(selector) || sep === '#?#') {
      const compiled = parseProceduralSelector(selector);
      if (compiled) {
        const serialized = JSON.stringify(compiled);
        for (const d of include) addToMapSet(proceduralByDomain, d, serialized);
      }
      continue;
    }

    if (UNSUPPORTED_PSEUDO_RE.test(selector) || selector.includes(':-abp-')) continue;

    // Standard CSS (including native Chromium :has())
    for (const d of include) addToMapSet(cssByDomain, d, selector);
  }

  const byDomain = {};
  for (const [domain, set] of cssByDomain) {
    const exc = cssExceptions.get(domain);
    const list = [...set].filter(sel => !exc?.has(sel));
    if (list.length) byDomain[domain] = list;
  }

  const styles = {};
  for (const [domain, set] of stylesByDomain) {
    styles[domain] = [...set];
  }

  const procedural = {};
  let totalProcedural = 0;
  for (const [domain, set] of proceduralByDomain) {
    procedural[domain] = [...set].map(s => JSON.parse(s));
    totalProcedural += procedural[domain].length;
  }

  // Zero-eval static scriptlets bundle
  const fnNames = [], fnIndex = new Map(), fnBodies = [];
  const SENTINEL = '__MP_ARGS_MARKER__';

  function compileScriptletFn(name) {
    if (fnIndex.has(name)) return fnIndex.get(name);
    let code;
    try { code = scriptlets.invoke({ name, args: [SENTINEL] }); } catch { return -1; }
    if (!code) return -1;
    const dq = `["${SENTINEL}"]`, sq = `['${SENTINEL}']`;
    const replaced = code.includes(dq) ? code.replaceAll(dq, 'a') : code.includes(sq) ? code.replaceAll(sq, 'a') : null;
    if (!replaced) return -1;
    try { new Function('a', replaced); } catch { return -1; }
    const idx = fnNames.length;
    fnNames.push(name);
    fnIndex.set(name, idx);
    fnBodies.push(`function(a){try{${replaced}}catch{}}`);
    return idx;
  }

  const domainTable = {};
  let totalScriptletEntries = 0;
  for (const [domain, set] of scriptletCalls) {
    const exc = scriptletExceptions.get(domain);
    const entries = [];
    for (const raw of set) {
      const [name, args] = JSON.parse(raw);
      if (exc?.has(name)) continue;
      const idx = compileScriptletFn(name);
      if (idx >= 0) entries.push([idx, args]);
    }
    if (entries.length) {
      domainTable[domain] = entries;
      totalScriptletEntries += entries.length;
    }
  }

  const scriptletsJs = `// Generated by scripts/compile-pro-shield.mjs — MAIN world, zero eval.
(() => {
  if (window.__inkProScriptlets) return;
  window.__inkProScriptlets = true;
  const FNS = [${fnBodies.join(',\n')}];
  const MAP = ${JSON.stringify(domainTable)};
  const host = (location.hostname || '').toLowerCase();
  if (!host) return;
  const parts = host.split('.');
  const seen = new Set();
  for (let i = 0; i <= parts.length - 2; i++) {
    const list = MAP[parts.slice(i).join('.')];
    if (!list) continue;
    for (const entry of list) {
      const key = entry[0] + '|' + entry[1].join('\\0');
      if (seen.has(key)) continue;
      seen.add(key);
      FNS[entry[0]](entry[1]);
    }
  }
})();
`;

  return {
    hosts: Object.keys(domainTable),
    cosmetics: { byDomain, styles },
    procedural,
    scriptletsJs,
    stats: {
      cosmeticDomains: Object.keys(byDomain).length,
      styleDomains: Object.keys(styles).length,
      proceduralDomains: Object.keys(procedural).length,
      proceduralRules: totalProcedural,
      scriptletFns: fnNames.length,
      scriptletDomains: Object.keys(domainTable).length,
      scriptletEntries: totalScriptletEntries
    }
  };
}

async function compileDnrRuleset(spec, text, availableRedirects) {
  const converter = new FilterConverter();
  const filter = new Filter(spec.id, text);
  const raw = await converter.convert([filter], {
    resourcesPath: '/shield/pro/redirects',
    maxNumberOfRules: spec.maxRules,
    maxNumberOfRegexRules: spec.maxRegex
  });
  const entry = Array.isArray(raw) ? raw[0] : raw;
  const converted = await entry.ruleset.getDeclarativeRules();

  const valid = [];
  for (const rule of converted) {
    if (!rule?.action || !rule?.condition) continue;
    if (rule.condition.urlFilter === 'dummy.rule.adguard.com') continue;
    if (rule.action.type === 'redirect' && rule.action.redirect?.extensionPath) {
      const file = path.basename(rule.action.redirect.extensionPath);
      if (!availableRedirects.has(file)) continue;
    }
    valid.push({ ...rule, id: valid.length + 1 });
    if (valid.length >= spec.maxRules) break;
  }
  return valid;
}

async function main() {
  mkdirSync(RULESETS_DIR, { recursive: true });
  console.log('1/4 Extracting @adguard/scriptlets redirect surrogates...');
  const redirectFiles = extractRedirects();
  console.log(`    Extracted ${redirectFiles.size} redirect files.`);

  const allLines = [];
  const rulesetCounts = {};
  let totalDnrRules = 0;

  console.log('2/4 Downloading & compiling static DNR rulesets (EasyList, EasyPrivacy, uAssets, Mobile & Annoyances)...');
  for (const spec of LISTS) {
    const chunks = [];
    for (const url of spec.urls) {
      console.log(`    Fetching ${url}`);
      chunks.push(await fetchText(url));
    }
    const merged = chunks.join('\n');
    allLines.push(...merged.split(/\r?\n/));

    const rules = await compileDnrRuleset(spec, merged, redirectFiles);
    if (rules.length < 1000) throw Error('Incomplete filter list: ' + spec.name);
    writeFileSync(path.join(RULESETS_DIR, `${spec.name}.json`), JSON.stringify(rules));
    rulesetCounts[spec.name] = rules.length;
    totalDnrRules += rules.length;
    console.log(`    Compiled ${spec.name}.json: ${rules.length.toLocaleString()} DNR rules`);
  }

  console.log('3/4 Compiling native CSS, procedural cosmetics & zero-eval scriptlets...');
  const { hosts, cosmetics, procedural, scriptletsJs, stats } = collectCosmeticsAndScriptlets(allLines);
  writeFileSync(path.join(OUT, 'hosts.json'), JSON.stringify(hosts.filter(h => /^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(h))));
  writeFileSync(path.join(OUT, 'cosmetics.json'), JSON.stringify(cosmetics));
  writeFileSync(path.join(OUT, 'procedural.json'), JSON.stringify(procedural));
  writeFileSync(path.join(OUT, 'scriptlets.js'), scriptletsJs, 'utf8');

  const meta = {
    version: new Date().toISOString().slice(0, 10),
    totalDnrRules,
    rulesetCounts,
    redirects: redirectFiles.size,
    ...stats
  };
  writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log('4/4 Done!', meta);
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});