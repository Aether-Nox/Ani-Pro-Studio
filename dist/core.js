"use strict";
var MangaCore;
(function (MangaCore) {
    function bubbleRect(box, w, h, manual = false) {
        if (!validBox(box) || !(w > 0 && h > 0))
            throw new Error("Invalid bubble geometry");
        const [y1, x1, y2, x2] = box, rawW = (x2 - x1) * w / 1000, rawH = (y2 - y1) * h / 1000;
        const width = Math.min(w, Math.max(1, rawW * (manual ? 1 : 1.10))), height = Math.min(h, Math.max(1, rawH * (manual ? 1 : 1.16)));
        const x = Math.max(0, Math.min(w - width, (x1 + x2) * w / 2000 - width / 2)), y = Math.max(0, Math.min(h - height, (y1 + y2) * h / 2000 - height / 2));
        return { x, y, width, height };
    }
    MangaCore.bubbleRect = bubbleRect;
    function flatSurface(data, w, h) {
        if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 4 || h < 4 || w * h > 16384 || data.length !== w * h * 4)
            return 0;
        const sides = [[], [], [], []];
        for (let x = 0; x < w; x++) {
            sides[0].push(x * 4);
            sides[1].push(((h - 1) * w + x) * 4);
        }
        for (let y = 0; y < h; y++) {
            sides[2].push(y * w * 4);
            sides[3].push((y * w + w - 1) * 4);
        }
        const indices = sides.flat(), rgb = [0, 1, 2].map(c => { const a = indices.map(i => data[i + c]).sort((a, b) => a - b); return a[Math.floor(a.length / 2)]; });
        const matches = (i) => data[i + 3] >= 250 && rgb.every((v, c) => Math.abs(data[i + c] - v) <= 18);
        if (indices.filter(matches).length / indices.length < .86 || sides.some(a => a.filter(matches).length / a.length < .75))
            return 0;
        return (0x1000000 | rgb[0] << 16 | rgb[1] << 8 | rgb[2]) >>> 0;
    }
    MangaCore.flatSurface = flatSurface;
    function smartSurface(data, w, h) { if (wasm?.flat_surface && w >= 4 && h >= 4 && w * h <= 16384 && data.length === w * h * 4 && data.length <= wasm.buffer_capacity()) {
        try {
            new Uint8Array(wasm.memory.buffer, wasm.buffer_ptr(), data.length).set(data);
            const n = wasm.flat_surface(w, h) >>> 0;
            if (n === 0 || validSurface(n))
                return n;
        }
        catch { }
    } return flatSurface(data, w, h); }
    MangaCore.smartSurface = smartSurface;
    function validSurface(n) { return typeof n === 'number' && Number.isInteger(n) && n >= 0x1000000 && n <= 0x1ffffff; }
    MangaCore.validSurface = validSurface;
    function tightRect(box, w, h, padding = 0) { if (!validBox(box) || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0)
        throw new Error('Invalid region'); const [y1, x1, y2, x2] = box; const pad = Math.max(0, Math.min(.08, Number(padding) || 0)); const dx = (x2 - x1) * pad, dy = (y2 - y1) * pad; const x = Math.max(0, x1 - dx) * w / 1000, y = Math.max(0, y1 - dy) * h / 1000; return { x, y, width: Math.min(w, (x2 + dx) * w / 1000) - x, height: Math.min(h, (y2 + dy) * h / 1000) - y }; }
    MangaCore.tightRect = tightRect;
    function styleRegion(kind, surface, mode, sfx, dark = false) {
        const selected = kind === 'sfx' ? (sfx === 'original' ? 'original' : sfx === 'caption' ? 'caption' : sfx === 'cover' ? 'cover' : 'outline') : mode;
        const resolved = selected === 'smart' ? (validSurface(surface) ? 'cover' : 'caption') : selected === 'soft' ? (validSurface(surface) ? 'cover' : 'fulloutline') : selected;
        const packed = validSurface(surface) ? surface : 0x1ffffff;
        const rgb = [(packed >> 16) & 255, (packed >> 8) & 255, packed & 255];
        const useSample = selected === 'smart' || selected === 'soft';
        const color = useSample ? `rgb(${rgb.join(',')})` : dark ? '#2d3436' : '#ffffff';
        const light = useSample ? (.2126 * rgb[0] + .7152 * rgb[1] + .0722 * rgb[2] > 145) : !dark;
        return { mode: resolved, background: resolved === 'cover' ? color : (resolved === 'caption' || resolved === 'topcaption') ? 'rgba(0,0,0,.72)' : 'transparent', color: resolved === 'cover' ? (light ? '#171717' : '#ffffff') : '#ffffff', stroke: resolved === 'outline' || resolved === 'fulloutline', maxOpacity: selected === 'soft' ? .55 : 1 };
    }
    MangaCore.styleRegion = styleRegion;
    function validBox(b) {
        return Array.isArray(b) && b.length === 4 && b.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1000) && b[2] > b[0] && b[3] > b[1];
    }
    MangaCore.validBox = validBox;
    function cleanTranslations(input) {
        if (!Array.isArray(input))
            return [];
        return input.slice(0, 120).filter(x => x && validBox(x.box_2d) && typeof x.translated === 'string' && x.translated.trim().length > 0).map(x => ({ box_2d: x.box_2d, original_text: String(x.original_text ?? '').slice(0, 2000), translated: x.translated.slice(0, 2000), text_type: x.text_type === 'sfx' ? 'sfx' : 'dialogue', manualBox: x.manualBox === true, surface: validSurface(x.surface) ? x.surface : undefined, renderMode: ['smart', 'cover', 'outline', 'caption', 'topcaption', 'fulloutline', 'soft', 'original'].includes(x.renderMode) ? x.renderMode : undefined, customFontSize: typeof x.customFontSize === 'number' && Number.isFinite(x.customFontSize) ? Math.max(6, Math.min(200, x.customFontSize)) : undefined }));
    }
    MangaCore.cleanTranslations = cleanTranslations;
    async function digest(blob) {
        return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())), x => x.toString(16).padStart(2, '0')).join('');
    }
    MangaCore.digest = digest;
    function sourceElements(root = document) {
        const result = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
        let el;
        let scanned = 0;
        while ((el = walker.nextNode()) && ++scanned <= 30000) {
            const node = el;
            if (node.shadowRoot)
                result.push(...sourceElements(node.shadowRoot));
            if (node.matches('img,canvas'))
                result.push(node);
            else if (node.matches('div,span,figure,section,a') && node.clientWidth >= 180 && node.clientHeight >= 180) {
                const s = getComputedStyle(node);
                if (/^url\(/.test(s.backgroundImage) && !s.backgroundImage.includes('),'))
                    result.push(node);
            }
        }
        return result;
    }
    MangaCore.sourceElements = sourceElements;
    function backgroundURL(el) {
        const m = getComputedStyle(el).backgroundImage.match(/^url\(["']?(.*?)["']?\)$/);
        return m?.[1] || '';
    }
    MangaCore.backgroundURL = backgroundURL;
    function bestRow(data, width, height, target) {
        if (width < 22 || height < 1 || data.length !== width * height * 4)
            return target;
        let best = target, score = Infinity;
        for (let y = 0; y < height; y++) {
            let sum = 0;
            for (let x = 10; x < width - 10; x++) {
                const i = (y * width + x) * 4;
                for (let c = 0; c < 3; c++)
                    sum += Math.abs(data[i + c] - data[i + c - 4]);
            }
            const v = sum + Math.abs(y - target) * .15;
            if (v < score) {
                score = v;
                best = y;
            }
        }
        return best;
    }
    MangaCore.bestRow = bestRow;
    let wasm = null;
    async function initWasm(url) { try {
        const response = await fetch(url);
        if (!response.ok)
            return false;
        const { instance } = await WebAssembly.instantiate(await response.arrayBuffer(), {});
        const e = instance.exports;
        if (!(e.memory instanceof WebAssembly.Memory) || typeof e.best_row !== 'function' || typeof e.buffer_ptr !== 'function' || typeof e.buffer_capacity !== 'function')
            return false;
        wasm = e;
        return true;
    }
    catch {
        return false;
    } }
    MangaCore.initWasm = initWasm;
    function smartRow(data, w, h, t) { if (wasm) {
        try {
            if (data.length <= wasm.buffer_capacity()) {
                new Uint8Array(wasm.memory.buffer, wasm.buffer_ptr(), data.length).set(data);
                const y = wasm.best_row(w, h, t);
                if (y >= 0 && y < h)
                    return y;
            }
        }
        catch { }
    } return bestRow(data, w, h, t); }
    MangaCore.smartRow = smartRow;
    function overlapMin(a, b) { if (!validBox(a) || !validBox(b))
        return 0; if (wasm?.overlap_min) {
        try {
            const n = wasm.overlap_min(...a, ...b);
            if (Number.isFinite(n) && n >= 0 && n <= 1)
                return n;
        }
        catch { }
    } const i = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1])); return i / Math.min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])); }
    MangaCore.overlapMin = overlapMin;
    function detailTiles(sx, sy, w, h) { const result = []; const spanX = Math.min(1600, w), spanY = Math.min(2100, h); const xs = [0], ys = [0]; for (let x = 0; x + spanX < w;) {
        x = Math.min(w - spanX, x + Math.max(1, Math.floor(spanX * .8)));
        xs.push(x);
    } for (let y = 0; y + spanY < h;) {
        y = Math.min(h - spanY, y + Math.max(1, Math.floor(spanY * .8)));
        ys.push(y);
    } if (xs.length * ys.length > 32)
        throw new Error('High-detail image needs more than 32 tiles. Select smaller regions.'); for (const y of ys)
        for (const x of xs)
            result.push({ index: result.length, sx: sx + x, sy: sy + y, sw: spanX, sh: spanY, relX: x, relY: y, requestsMade: 0, maxBudget: 6 }); return result; }
    MangaCore.detailTiles = detailTiles;
    let database;
    function db() { return database ??= new Promise((resolve, reject) => { const r = indexedDB.open('manga-pro-v15', 2); r.onupgradeneeded = () => { for (const name of ['cache', 'checkpoints'])
        if (!r.result.objectStoreNames.contains(name)) {
            const s = r.result.createObjectStore(name);
            s.createIndex('page', '__pageUrl');
            s.createIndex('access', '__lastAccessed');
        } }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); database = undefined; }; resolve(r.result); }; r.onerror = () => { database = undefined; reject(r.error); }; r.onblocked = () => { database = undefined; reject(new Error("Cache upgrade blocked; close old extension pages.")); }; }); }
    async function cacheGet(key) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('cache', 'readwrite'), s = tx.objectStore('cache'), r = s.get(key); let item = null; r.onsuccess = () => { if (r.result) {
        item = r.result;
        item.__lastAccessed = Date.now();
        s.put(item, key);
    } }; tx.oncomplete = () => resolve(item); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
    MangaCore.cacheGet = cacheGet;
    async function cachePut(key, value) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('cache', 'readwrite'), s = tx.objectStore('cache'); s.put({ ...value, __lastAccessed: Date.now() }, key); const count = s.count(); count.onsuccess = () => { let excess = count.result - 1000; if (excess > 0) {
        const r = s.index('access').openCursor();
        r.onsuccess = () => { const c = r.result; if (c && excess-- > 0) {
            c.delete();
            c.continue();
        } };
    } }; tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
    MangaCore.cachePut = cachePut;
    async function cacheDelete(key) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('cache', 'readwrite'); tx.objectStore('cache').delete(key); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); }
    MangaCore.cacheDelete = cacheDelete;
    async function checkpointHasPrefix(prefix) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('checkpoints', 'readonly'), r = tx.objectStore('checkpoints').count(IDBKeyRange.bound(prefix, prefix + '\uffff')); tx.oncomplete = () => resolve(r.result > 0); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.checkpointHasPrefix = checkpointHasPrefix;
    async function checkpointGet(key) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('checkpoints', 'readwrite'), store = tx.objectStore('checkpoints'), r = store.get(key); let result = null; r.onsuccess = () => { if (r.result) {
        result = r.result;
        result.__lastAccessed = Date.now();
        store.put(result, key);
    } }; tx.oncomplete = () => resolve(result); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.checkpointGet = checkpointGet;
    async function checkpointPut(key, value) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('checkpoints', 'readwrite'), store = tx.objectStore('checkpoints'); store.put({ ...value, __lastAccessed: Date.now() }, key); const count = store.count(); count.onsuccess = () => { let excess = count.result - 1000; if (excess > 0) {
        const r = store.index('access').openCursor();
        r.onsuccess = () => { const c = r.result; if (c && excess-- > 0) {
            c.delete();
            c.continue();
        } };
    } }; tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.checkpointPut = checkpointPut;
    async function checkpointDeletePrefix(prefix) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('checkpoints', 'readwrite'), r = tx.objectStore('checkpoints').openCursor(IDBKeyRange.bound(prefix, prefix + '\uffff')); r.onsuccess = () => { const c = r.result; if (c) {
        c.delete();
        c.continue();
    } }; tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.checkpointDeletePrefix = checkpointDeletePrefix;
    function validatedBackupRow(row, checkpoint = false) {
        if (!row || typeof row !== 'object')
            return null;
        const { key, value } = row;
        const pattern = checkpoint ? /^mstudio_v152_[a-f0-9]{64}:(?:partial|tile:\d+,\d+,\d+,\d+)$/ : /^mstudio_v152_[a-f0-9]{64}$/;
        if (typeof key !== 'string' || !pattern.test(key) || !value || !Array.isArray(value.translations) || value.translations.length > 120)
            return null;
        const translations = cleanTranslations(value.translations);
        if (translations.length !== value.translations.length)
            return null;
        const partial = Boolean(value.partial), truncated = Boolean(value.truncated), confirmedEmpty = Boolean(value.confirmedEmpty) && !translations.length && !partial && !truncated;
        if (!translations.length && !confirmedEmpty || !checkpoint && (partial || truncated))
            return null;
        if (checkpoint && key.includes(':tile:') && (partial || truncated))
            return null;
        let page;
        try {
            const u = new URL(value.__pageUrl);
            if (!['http:', 'https:', 'file:'].includes(u.protocol))
                return null;
            page = u.href.slice(0, 4096);
        }
        catch {
            return null;
        }
        return { key, value: { translations, detectedLanguage: String(value.detectedLanguage || 'Unknown').slice(0, 100), __pageUrl: page, partial, truncated, confirmedEmpty, isEmpty: confirmedEmpty, unconfirmedEmpty: false, warning: typeof value.warning === 'string' ? value.warning.slice(0, 500) : null, totalSlices: Math.max(0, Math.min(32, Number(value.totalSlices) || 0)), failedSlices: Array.isArray(value.failedSlices) ? value.failedSlices.filter((n) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 32).slice(0, 32) : [] } };
    }
    MangaCore.validatedBackupRow = validatedBackupRow;
    async function exportCacheBackup() { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(['cache', 'checkpoints'], 'readonly'), result = { version: 1, panels: [], checkpoints: [] }; let size = 0, oversize = false; for (const name of ['cache', 'checkpoints']) {
        const r = tx.objectStore(name).openCursor();
        r.onsuccess = () => { const c = r.result; if (c) {
            const row = validatedBackupRow({ key: c.key, value: c.value }, name === 'checkpoints');
            if (row) {
                size += JSON.stringify(row).length * 3;
                if (size > 24 * 1024 * 1024) {
                    oversize = true;
                    tx.abort();
                    return;
                }
                (name === 'cache' ? result.panels : result.checkpoints).push(row);
            }
            c.continue();
        } };
    } tx.oncomplete = () => resolve(result); tx.onerror = tx.onabort = () => reject(oversize ? new Error('Backup exceeds 24 MiB estimated limit. Export individual chapters instead.') : tx.error); }); }
    MangaCore.exportCacheBackup = exportCacheBackup;
    async function importCacheBackup(input) { if (!input || input.version !== 1 || !Array.isArray(input.panels) || !Array.isArray(input.checkpoints) || input.panels.length > 1000 || input.checkpoints.length > 1000)
        throw new Error('Invalid backup format or record limit'); const groups = [{ name: 'cache', rows: input.panels.map((r) => validatedBackupRow(r, false)) }, { name: 'checkpoints', rows: input.checkpoints.map((r) => validatedBackupRow(r, true)) }]; if (groups.some(g => g.rows.some((r) => !r)))
        throw new Error('Backup contains invalid records'); const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(['cache', 'checkpoints'], 'readwrite'); let imported = 0, skipped = 0; for (const g of groups) {
        const store = tx.objectStore(g.name);
        const count = store.count();
        count.onsuccess = () => { let slots = Math.max(0, 1000 - count.result); for (const row of g.rows) {
            const get = store.get(row.key);
            get.onsuccess = () => { if (get.result || slots <= 0) {
                skipped++;
                return;
            } slots--; store.put({ ...row.value, __lastAccessed: Date.now() }, row.key); imported++; };
        } };
    } tx.oncomplete = () => resolve({ imported, skipped }); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.importCacheBackup = importCacheBackup;
    async function cacheStats() { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(['cache', 'checkpoints'], 'readonly'), a = tx.objectStore('cache').count(), b = tx.objectStore('checkpoints').count(); tx.oncomplete = () => resolve({ panels: a.result, checkpoints: b.result }); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.cacheStats = cacheStats;
    async function clearPage(page) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(['cache', 'checkpoints'], 'readwrite'); for (const name of ['cache', 'checkpoints']) {
        const r = tx.objectStore(name).index('page').openCursor(IDBKeyRange.only(page));
        r.onsuccess = () => { const c = r.result; if (c) {
            c.delete();
            c.continue();
        } };
    } tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.clearPage = clearPage;
})(MangaCore || (MangaCore = {}));
