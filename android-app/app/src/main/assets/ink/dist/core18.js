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
        return input.slice(0, 120).filter(x => x && validBox(x.box_2d) && typeof x.translated === 'string' && x.translated.trim().length > 0).map(x => ({ box_2d: x.box_2d, original_text: String(x.original_text ?? '').slice(0, 2000), translated: x.translated.slice(0, 2000), text_type: x.text_type === 'sfx' ? 'sfx' : 'dialogue', manualBox: x.manualBox === true, surface: validSurface(x.surface) ? x.surface : undefined, glyphMask: MangaCore.validMask(x.glyphMask) ? x.glyphMask : undefined, boundaryMask: MangaCore.validBoundary(x.boundaryMask) ? x.boundaryMask : undefined, renderMode: ['smart', 'cover', 'outline', 'caption', 'topcaption', 'fulloutline', 'soft', 'original'].includes(x.renderMode) ? x.renderMode : undefined, customFontSize: typeof x.customFontSize === 'number' && Number.isFinite(x.customFontSize) ? Math.max(6, Math.min(200, x.customFontSize)) : undefined }));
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
    function smartGlyphMask(data, surface) { if (data.length !== 16384 || !validSurface(surface))
        return []; if (wasm?.glyph_mask) {
        try {
            const ptr = wasm.buffer_ptr();
            new Uint8Array(wasm.memory.buffer, ptr, data.length).set(data);
            if (wasm.glyph_mask(surface) === 1) {
                const v = new DataView(wasm.memory.buffer, ptr, 32);
                const rows = Array.from({ length: 16 }, (_, i) => v.getUint16(i * 2, true));
                if (MangaCore.validMask(rows))
                    return rows;
            }
            else
                return [];
        }
        catch { }
    } return MangaCore.glyphMask(data, 64, 64, surface); }
    MangaCore.smartGlyphMask = smartGlyphMask;
    function smartBoundary(data, surface) { if (data.length !== 16384 || !validSurface(surface))
        return []; if (wasm?.bubble_boundary) {
        try {
            const ptr = wasm.buffer_ptr();
            new Uint8Array(wasm.memory.buffer, ptr, data.length).set(data);
            if (wasm.bubble_boundary(surface) === 1) {
                const v = new DataView(wasm.memory.buffer, ptr, 32);
                return Array.from({ length: 16 }, (_, i) => v.getUint16(i * 2, true));
            }
            return [];
        }
        catch { }
    } return MangaCore.bubbleBoundary(data, surface); }
    MangaCore.smartBoundary = smartBoundary;
    function wasmFeatures() { return { active: Boolean(wasm), glyph: Boolean(wasm?.glyph_mask), surface: Boolean(wasm?.flat_surface), boundary: Boolean(wasm?.bubble_boundary) }; }
    MangaCore.wasmFeatures = wasmFeatures;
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
            result.push({ index: result.length, sx: sx + x, sy: sy + y, sw: spanX, sh: spanY, relX: x, relY: y }); return result; }
    MangaCore.detailTiles = detailTiles;
    let database;
    function db() { return database ??= new Promise((resolve, reject) => { const r = indexedDB.open('manga-pro-v18', 4); r.onupgradeneeded = () => { for (const name of ['cache', 'checkpoints'])
        if (!r.result.objectStoreNames.contains(name)) {
            const s = r.result.createObjectStore(name);
            s.createIndex('page', '__pageUrl');
            s.createIndex('access', '__lastAccessed');
        } for (const name of ['library', 'stats', 'fingerprints', 'offline', 'glossary', 'resume', 'series', 'captions'])
        if (!r.result.objectStoreNames.contains(name))
            r.result.createObjectStore(name); }; r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); database = undefined; }; resolve(r.result); }; r.onerror = () => { database = undefined; reject(r.error); }; r.onblocked = () => { database = undefined; reject(new Error("Cache upgrade blocked; close old extension pages.")); }; }); }
    async function cacheGet(key) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('cache', 'readwrite'), s = tx.objectStore('cache'), r = s.get(key); let item = null; r.onsuccess = () => { if (r.result) {
        item = r.result;
        item.__lastAccessed = Date.now();
        s.put(item, key);
    } }; tx.oncomplete = () => resolve(item); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error); }); }
    MangaCore.cacheGet = cacheGet;
    async function cacheRecoveryLookup(keys) {
        if (keys.length > 12 || keys.some(k => !/^mstudio_v152_[a-f0-9]{64}$/.test(k)))
            throw new Error('Invalid recovery keys');
        const d = await db();
        return new Promise((resolve, reject) => {
            const tx = d.transaction(['cache', 'checkpoints'], 'readonly'), cache = tx.objectStore('cache'), cp = tx.objectStore('checkpoints'), out = {};
            for (const key of keys) {
                const row = out[key] = { complete: null, partial: null, tiles: 0 };
                const a = cache.get(key), b = cp.get(key + ':partial'), c = cp.count(IDBKeyRange.bound(key + ':tile:', key + ':tile:\uffff'));
                a.onsuccess = () => { row.complete = a.result || null; };
                b.onsuccess = () => { row.partial = b.result || null; };
                c.onsuccess = () => { row.tiles = c.result; };
            }
            tx.oncomplete = () => resolve(out);
            tx.onerror = tx.onabort = () => reject(tx.error || new Error('Cache recovery transaction failed'));
        });
    }
    MangaCore.cacheRecoveryLookup = cacheRecoveryLookup;
    async function chapterCacheStats(page) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(['cache', 'checkpoints'], 'readonly'), a = tx.objectStore('cache').index('page').count(IDBKeyRange.only(page)), b = tx.objectStore('checkpoints').index('page').count(IDBKeyRange.only(page)); tx.oncomplete = () => resolve({ panels: a.result, checkpoints: b.result }); tx.onerror = tx.onabort = () => reject(tx.error || new Error('Chapter cache count failed')); }); }
    MangaCore.chapterCacheStats = chapterCacheStats;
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
            if (!['http:', 'https:', 'file:'].includes(u.protocol) && !(u.protocol === 'chrome-extension:' && u.pathname === '/reader18.html' && u.hostname.length === 32))
                return null;
            page = u.href.slice(0, 4096);
        }
        catch {
            return null;
        }
        return { key, value: { translations, detectedLanguage: String(value.detectedLanguage || 'Unknown').slice(0, 100), __pageUrl: page, partial, truncated, confirmedEmpty, isEmpty: confirmedEmpty, unconfirmedEmpty: false, warning: typeof value.warning === 'string' ? value.warning.slice(0, 500) : null, totalSlices: Math.max(0, Math.min(32, Number(value.totalSlices) || 0)), failedSlices: Array.isArray(value.failedSlices) ? value.failedSlices.filter((n) => Number.isInteger(n) && Number(n) >= 1 && Number(n) <= 32).slice(0, 32) : [] } };
    }
    MangaCore.validatedBackupRow = validatedBackupRow;
    async function exportCacheBackup(page) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(['cache', 'checkpoints'], 'readonly'), result = { version: 1, panels: [], checkpoints: [] }; let size = 0, oversize = false; for (const name of ['cache', 'checkpoints']) {
        const store = tx.objectStore(name), r = page ? store.index('page').openCursor(IDBKeyRange.only(page)) : store.openCursor();
        r.onsuccess = () => { const c = r.result; if (c) {
            const row = validatedBackupRow({ key: c.primaryKey, value: c.value }, name === 'checkpoints');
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
    async function studioGet(store, key) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(store, 'readonly'), r = tx.objectStore(store).get(key); tx.oncomplete = () => resolve(r.result); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.studioGet = studioGet;
    async function studioPut(store, key, value) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(store, 'readwrite'), s = tx.objectStore(store); s.put(value, key); const count = s.count(); count.onsuccess = () => { if (count.result > 1000)
        tx.abort(); }; tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error || new Error('Studio storage limit reached')); }); }
    MangaCore.studioPut = studioPut;
    async function studioDelete(store, key) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(store, 'readwrite'); tx.objectStore(store).delete(key); tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.studioDelete = studioDelete;
    async function studioList(store, limit = 1000) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction(store, 'readonly'), r = tx.objectStore(store).openCursor(), rows = []; r.onsuccess = () => { const c = r.result; if (c && rows.length < Math.min(1000, limit)) {
        rows.push({ key: String(c.key), value: c.value });
        c.continue();
    } }; tx.oncomplete = () => resolve(rows); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.studioList = studioList;
    async function studioMetric(values) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('stats', 'readwrite'), s = tx.objectStore('stats'), r = s.get('totals'); r.onsuccess = () => { const v = r.result || {}; for (const [k, n] of Object.entries(values))
        if (/^[a-zA-Z]+$/.test(k) && Number.isFinite(n) && n >= 0)
            v[k] = (Number(v[k]) || 0) + n; s.put(v, 'totals'); }; tx.oncomplete = () => resolve(); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.studioMetric = studioMetric;
    async function historySearch(query, limit = 100) { const d = await db(); return new Promise((resolve, reject) => { const tx = d.transaction('cache', 'readonly'), r = tx.objectStore('cache').index('access').openCursor(null, 'prev'), rows = []; let bytes = 0; const q = query.toLowerCase().slice(0, 400); r.onsuccess = () => { const c = r.result; if (c && rows.length < Math.min(100, limit) && bytes < 4 * 1024 * 1024) {
        const v = c.value;
        if (!q || String(v.__pageUrl || '').toLowerCase().includes(q) || v.translations?.some((x) => (String(x.original_text) + ' ' + String(x.translated)).toLowerCase().includes(q))) {
            bytes += JSON.stringify(v).length * 3;
            if (bytes <= 4 * 1024 * 1024)
                rows.push({ key: String(c.primaryKey), value: v });
        }
        c.continue();
    } }; tx.oncomplete = () => resolve(rows); tx.onerror = tx.onabort = () => reject(tx.error); }); }
    MangaCore.historySearch = historySearch;
})(MangaCore || (MangaCore = {}));

;
"use strict";
var MangaCore;
(function (MangaCore) {
    MangaCore.themes = [
        ['Sakura Chibi', '#fff0f6', '#fff', '#a93c68', '#71334e', '✿', '20px', 'system-ui'],
        ['Midnight Anime', '#111322', '#22263d', '#b6a9ff', '#f1edff', '☾', '13px', 'system-ui'],
        ['Cyberpunk', '#101822', '#182a36', '#38ebd0', '#c9fff4', '⌬', '2px', 'monospace'],
        ['Manga Monochrome', '#eeeeee', '#fff', '#252525', '#111', '▤', '2px', 'serif'],
        ['Glassmorphism', '#dce8f5', '#f6fbff', '#385ca8', '#243e62', '◇', '18px', 'system-ui'],
        ['OLED Black', '#000', '#121212', '#adf04c', '#eee', '◉', '8px', 'system-ui'],
        ['Japanese Zen', '#eae6da', '#faf8ef', '#506344', '#394536', '葉', '7px', 'serif'],
        ['Pastel Kawaii', '#f2eaff', '#fffaff', '#7954b5', '#54396d', '♡', '24px', 'system-ui'],
        ['Terminal Hacker', '#05100a', '#0c1b10', '#65ef8b', '#a5fbc0', '>_', '0px', 'monospace'],
        ['Manhwa Royal', '#21192d', '#332747', '#e2c37e', '#f7e9d0', '♛', '10px', 'serif'],
        ['Nord Frost', '#2e3440', '#3b4252', '#a0d8e8', '#eceff4', '❄', '8px', 'system-ui'],
        ['Retro Arcade', '#211d3b', '#382c55', '#ffd08a', '#fff4d7', '★', '2px', 'monospace'],
        ['Minimal Studio', '#f1f4f8', '#fff', '#2456a5', '#263447', 'M', '8px', 'system-ui'],
        ['Cat Café', '#f4e8dc', '#fffaf3', '#995b37', '#634230', 'ฅ', '22px', 'system-ui'],
        ['Aurora', '#132038', '#263650', '#84e0c3', '#e7f4ff', '✧', '16px', 'system-ui'],
        ['E-Ink Reader', '#e9e6de', '#faf8f1', '#575750', '#252421', '▧', '3px', 'serif']
    ];
    MangaCore.layouts = ['Floating HUD', 'Compact bar', 'Side dock', 'Command palette', 'Developer console', 'Distraction-free'];
    MangaCore.iconPacks = ['Studio line', 'Sakura', 'Midnight', 'Neon', 'Manga ink', 'Glass', 'Zen', 'Arcade', 'Royal', 'Chibi', 'Nord', 'Minimal'];
    MangaCore.toolbarModes = ['Elegant', 'Compact', 'Anime', 'Chibi', 'Floating dock', 'Minimal'];
    MangaCore.fontPacks = [['Clean sans', 'Arial, sans-serif'], ['Manga rounded', '"Comic Sans MS", Arial, sans-serif'], ['Editorial serif', 'Georgia, serif'], ['Condensed', '"Arial Narrow", Arial, sans-serif'], ['Humanist', '"Segoe UI", sans-serif'], ['Monospace', 'Consolas, monospace'], ['Japanese fallback', '"Yu Gothic", Meiryo, sans-serif'], ['Korean fallback', '"Malgun Gothic", Arial, sans-serif']];
    function studioPrefs(v) { return { theme: Math.max(0, Math.min(15, Number.isInteger(v?.theme) ? v.theme : 0)), layout: Math.max(0, Math.min(5, Number.isInteger(v?.layout) ? v.layout : 0)), icons: Math.max(0, Math.min(MangaCore.iconPacks.length - 1, Number.isInteger(v?.icons) ? v.icons : 0)), toolbar: Math.max(0, Math.min(MangaCore.toolbarModes.length - 1, Number.isInteger(v?.toolbar) ? v.toolbar : 0)), fontPack: Math.max(0, Math.min(MangaCore.fontPacks.length - 1, Number.isInteger(v?.fontPack) ? v.fontPack : 0)), sfxScale: Math.max(.35, Math.min(1, typeof v?.sfxScale === 'number' && Number.isFinite(v.sfxScale) ? v.sfxScale : .65)), boundary: v?.boundary !== false, batch: v?.batch === true, priority: v?.priority !== false, mask: v?.mask === true, reducedMotion: v?.reducedMotion !== false }; }
    MangaCore.studioPrefs = studioPrefs;
    function validBoundary(m) { return Array.isArray(m) && m.length === 16 && m.every(v => Number.isInteger(v) && v >= 0 && v <= 65535) && m.some(Boolean); }
    MangaCore.validBoundary = validBoundary;
    function boundaryPath(m) { if (!validBoundary(m))
        return ''; const paths = []; for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++)
            if (m[y] & (1 << x))
                paths.push(`M${x / 16} ${y / 16}h.0625v.0625h-.0625Z`); return paths.join(''); }
    MangaCore.boundaryPath = boundaryPath;
    function resumeRecord(v) { const n = Math.max(0, Math.min(500, Math.floor(Number(v?.total) || 0))); const panels = {}; if (v?.panels && typeof v.panels === 'object')
        for (const [i, r] of Object.entries(v.panels)) {
            if (!/^\d{1,3}$/.test(i) || Number(i) < 1 || Number(i) > n || !['complete', 'partial', 'failed', 'pending'].includes(r?.state))
                continue;
            const total = Math.max(0, Math.min(32, Math.floor(Number(r.total) || 0)));
            panels[i] = { state: r.state, total, saved: Math.max(0, Math.min(total, Math.floor(Number(r.saved) || 0))) };
        } const q = v?.settings; const settings = q && typeof q.lang === 'string' && q.lang.length <= 40 && ['cascade', 'gemini-flash', 'gemini-flash-lite'].includes(q.api) ? { lang: q.lang, api: q.api, slicing: q.slicing === true, detail: q.detail === true, context: q.context === true } : undefined; return { title: String(v?.title || 'Chapter').slice(0, 200), total: n, panels, settings, at: typeof v?.at === 'number' && Number.isFinite(v.at) ? Math.max(0, Math.min(Date.now(), v.at)) : Date.now(), scroll: Math.max(0, Math.min(1e8, Number(v?.scroll) || 0)) }; }
    MangaCore.resumeRecord = resumeRecord;
    function resumeOrder(items, isPartial, distance, priority) { return [...items].sort((a, b) => Number(isPartial(b)) - Number(isPartial(a)) || (priority ? distance(a) - distance(b) : 0)); }
    MangaCore.resumeOrder = resumeOrder;
    function applyTheme(el, input) { const p = studioPrefs(input), t = MangaCore.themes[p.theme]; for (const [i, k] of ['--mp-bg', '--mp-panel', '--mp-accent', '--mp-ink', '--mp-symbol', '--mp-radius', '--mp-font'].entries())
        el.style.setProperty(k, t[i + 1]); el.dataset.studioLayout = String(p.layout); el.dataset.studioTheme = String(p.theme); el.dataset.studioReduced = String(p.reducedMotion); el.dataset.iconPack = String(p.icons); el.dataset.toolbarMode = String(p.toolbar); }
    MangaCore.applyTheme = applyTheme;
    function validGeminiKey(value) { return typeof value === 'string' && /^(?:[A-Za-z0-9_-]{20,512}|AQ\.[A-Za-z0-9_-]{17,509})$/.test(value); }
    MangaCore.validGeminiKey = validGeminiKey;
    function credentialFormatCounts(keys) { return { legacy: keys.filter(k => k.startsWith('AIza')).length, auth: keys.filter(k => k.startsWith('AQ.')).length, other: keys.filter(k => !k.startsWith('AIza') && !k.startsWith('AQ.')).length }; }
    MangaCore.credentialFormatCounts = credentialFormatCounts;
    const byteArray = (v, n, max = n) => Array.isArray(v) && v.length >= n && v.length <= max && v.every(x => Number.isInteger(x) && x >= 0 && x <= 255);
    async function vaultKey(password, salt, iterations) { if (typeof password !== 'string' || password.length < 12 || password.length > 1024)
        throw new Error('Use a passphrase of at least 12 characters.'); const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt).buffer, iterations }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']); }
    async function sealKeys(keys, password) { if (!Array.isArray(keys) || keys.length > 1000 || keys.some(k => !validGeminiKey(k)))
        throw new Error('Invalid credential list'); const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iterations = 600000, key = await vaultKey(password, salt, iterations); const bytes = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: new TextEncoder().encode('Manga Pro vault v1') }, key, new TextEncoder().encode(JSON.stringify(keys))); return { version: 1, iterations, salt: Array.from(salt), iv: Array.from(iv), cipher: Array.from(new Uint8Array(bytes)) }; }
    MangaCore.sealKeys = sealKeys;
    async function openKeys(v, password) { if (!v || v.version !== 1 || v.iterations !== 600000 || !byteArray(v.salt, 16) || !byteArray(v.iv, 12) || !byteArray(v.cipher, 16, 550000))
        throw new Error('Invalid vault format'); const key = await vaultKey(password, new Uint8Array(v.salt), v.iterations); let keys; try {
        keys = JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(v.iv), additionalData: new TextEncoder().encode('Manga Pro vault v1') }, key, new Uint8Array(v.cipher))));
    }
    catch {
        throw new Error('Incorrect passphrase or damaged vault.');
    } if (!Array.isArray(keys) || keys.length > 1000 || keys.some(k => !validGeminiKey(k)))
        throw new Error('Invalid vault contents'); return keys; }
    MangaCore.openKeys = openKeys;
    function differenceHash(data) { if (data.length !== 9 * 8 * 4)
        return ''; let result = ''; for (let y = 0; y < 8; y++) {
        let b = 0;
        for (let x = 0; x < 8; x++) {
            const i = (y * 9 + x) * 4, j = i + 4;
            const l = (p) => data[p] * 299 + data[p + 1] * 587 + data[p + 2] * 114;
            b = (b << 1) | Number(l(i) > l(j));
        }
        result += b.toString(16).padStart(2, '0');
    } return result; }
    MangaCore.differenceHash = differenceHash;
    function hashDistance(a, b) { if (!/^[0-9a-f]{16}$/.test(a) || !/^[0-9a-f]{16}$/.test(b))
        return 65; let count = 0; for (let i = 0; i < 16; i++) {
        let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
        while (x) {
            count++;
            x &= x - 1;
        }
    } return count; }
    MangaCore.hashDistance = hashDistance;
    function validMask(m) { return Array.isArray(m) && m.length === 16 && m.every(v => Number.isInteger(v) && v >= 0 && v <= 65535) && m.some(Boolean) && m.reduce((n, v) => n + popcount(v), 0) <= 100; }
    MangaCore.validMask = validMask;
    function popcount(v) { let n = 0; while (v) {
        n++;
        v &= v - 1;
    } return n; }
    function glyphMask(data, w, h, surface) { if (w !== 64 || h !== 64 || data.length !== w * h * 4 || !MangaCore.validSurface(surface))
        return []; const rgb = [surface >> 16 & 255, surface >> 8 & 255, surface & 255], rows = Array(16).fill(0); for (let y = 2; y < 14; y++)
        for (let x = 2; x < 14; x++) {
            let n = 0;
            for (let dy = 0; dy < 4; dy++)
                for (let dx = 0; dx < 4; dx++) {
                    const i = ((y * 4 + dy) * w + x * 4 + dx) * 4;
                    if (data[i + 3] >= 250 && rgb.some((v, c) => Math.abs(v - data[i + c]) > 55))
                        n++;
                }
            if (n >= 2)
                rows[y] |= 1 << x;
        } const out = rows.map((r, y) => { if (!y || y === 15)
        return 0; const n = r | rows[y - 1] | rows[y + 1]; return (n | n << 1 | n >> 1) & 0x7ffe; }); return validMask(out) ? out : []; }
    MangaCore.glyphMask = glyphMask;
    function bubbleBoundary(data, surface) { if (data.length !== 16384 || !MangaCore.validSurface(surface))
        return []; const rgb = [surface >> 16 & 255, surface >> 8 & 255, surface & 255]; const good = (p) => data[p * 4 + 3] >= 250 && rgb.every((v, c) => Math.abs(v - data[p * 4 + c]) <= 25); let seed = -1, d = Infinity; for (let p = 0; p < 4096; p++)
        if (good(p)) {
            const n = Math.abs(p % 64 - 32) + Math.abs(Math.floor(p / 64) - 32);
            if (n < d) {
                d = n;
                seed = p;
            }
        } if (seed < 0)
        return []; const seen = new Uint8Array(4096), q = [seed]; seen[seed] = 1; for (let i = 0; i < q.length; i++) {
        const p = q[i], x = p % 64, y = Math.floor(p / 64);
        for (const n of [x > 0 ? p - 1 : -1, x < 63 ? p + 1 : -1, y > 0 ? p - 64 : -1, y < 63 ? p + 64 : -1])
            if (n >= 0 && !seen[n] && good(n)) {
                seen[n] = 1;
                q.push(n);
            }
    } if (q.length < 2048)
        return []; const out = Array(16).fill(0); for (let y = 0; y < 16; y++) {
        let min = 16, max = 0;
        for (let x = 0; x < 16; x++) {
            let n = 0;
            for (let dy = 0; dy < 4; dy++)
                for (let dx = 0; dx < 4; dx++)
                    n += seen[(y * 4 + dy) * 64 + x * 4 + dx];
            if (n >= 8) {
                min = Math.min(min, x);
                max = Math.max(max, x);
            }
        }
        for (let x = min; x <= max; x++)
            out[y] |= 1 << x;
    } return out; }
    MangaCore.bubbleBoundary = bubbleBoundary;
    function polygonMask(m) { if (!validMask(m))
        return ''; const paths = []; for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++)
            if (m[y] & (1 << x))
                paths.push(`M${x / 16} ${y / 16}h.0625v.0625h-.0625Z`); return paths.join(''); }
    MangaCore.polygonMask = polygonMask;
    function batchResults(raw, ids) { if (!raw || !Array.isArray(raw.panels) || raw.panels.length !== ids.length)
        throw new Error('Invalid batch size'); const map = new Map(); for (const p of raw.panels) {
        if (!p || !ids.includes(p.id) || map.has(p.id) || typeof p.detectedLanguage !== 'string' || !Array.isArray(p.translations) || p.translations.length > 120)
            throw new Error('Invalid batch mapping');
        map.set(p.id, p);
    } return map; }
    MangaCore.batchResults = batchResults;
})(MangaCore || (MangaCore = {}));
