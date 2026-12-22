(() => {
  if (window.__mpAndroidReady) return;
  window.__mpAndroidReady = true;

  let nextReqId = 1;
  const pending = new Map();

  window.__mpOnTranslate = (id, rawJson) => {
    const resolve = pending.get(id);
    if (!resolve) return;
    pending.delete(id);
    resolve(rawJson);
  };

  function requestNativeTranslate(b64, src, pageUrl) {
    return new Promise((resolve) => {
      const id = nextReqId++;
      pending.set(id, resolve);
      MangaProNative.translatePanelAsync(id, b64, src, pageUrl);
    });
  }

  function renderBubbles(img, translations) {
    if (!translations || !translations.length) return;
    if (img._mpOverlay) img._mpOverlay.remove();
    const wrap = document.createElement('div');
    wrap.className = 'mp-android-overlay';
    wrap.style.cssText = 'position:absolute;pointer-events:none;z-index:2147483640;overflow:hidden;';
    const sync = () => {
      const r = img.getBoundingClientRect();
      wrap.style.left = (r.left + scrollX) + 'px';
      wrap.style.top = (r.top + scrollY) + 'px';
      wrap.style.width = r.width + 'px';
      wrap.style.height = r.height + 'px';
    };
    for (const t of translations) {
      if (!Array.isArray(t.box_2d) || t.box_2d.length !== 4 || !t.translated) continue;
      const [y1, x1, y2, x2] = t.box_2d;
      const box = document.createElement('div');
      box.style.cssText = [
        'position:absolute',
        'left:' + (x1 / 10) + '%',
        'top:' + (y1 / 10) + '%',
        'width:' + ((x2 - x1) / 10) + '%',
        'height:' + ((y2 - y1) / 10) + '%',
        'background:rgba(255,255,255,0.95)',
        'color:#111',
        'display:flex;align-items:center;justify-content:center;text-align:center',
        'font:600 clamp(10px,2.4vw,16px)/1.15 system-ui,sans-serif',
        'padding:2px;box-sizing:border-box;overflow:hidden;border-radius:3px'
      ].join(';');
      box.textContent = t.translated;
      wrap.appendChild(box);
    }
    document.body.appendChild(wrap);
    sync();
    new ResizeObserver(sync).observe(img);
    window.addEventListener('resize', sync, { passive: true });
    img._mpOverlay = wrap;
    img.dataset.mpTranslated = '1';
  }

  let translating = false;
  window.__mpTranslateVisible = async () => {
    if (translating) { MangaProNative.toast('Translation already running...'); return; }
    const imgs = [...document.querySelectorAll('img,canvas')].filter(el => {
      if (el.dataset.mpTranslated === '1') return false;
      const r = el.getBoundingClientRect();
      return r.width >= 180 && r.height >= 180 && r.bottom > -400 && r.top < innerHeight + 800;
    });
    if (!imgs.length) { MangaProNative.toast('No untranslated comic panels in view.'); return; }
    translating = true;
    MangaProNative.toast('Translating ' + imgs.length + ' panel(s)...');
    let ok = 0;
    try {
      for (const img of imgs) {
        let b64 = '';
        try {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          const w = Math.min(1100, nw);
          const scale = w / Math.max(1, nw);
          const h = Math.min(2600, Math.round(nh * scale));
          if (w > 0 && h > 0) {
            const c = document.createElement('canvas');
            c.width = w; c.height = h;
            c.getContext('2d').drawImage(img, 0, 0, w, h);
            b64 = c.toDataURL('image/jpeg', 0.84).split(',')[1];
            c.width = c.height = 0;
          }
        } catch {
          b64 = '';
        }
        const src = img.currentSrc || img.src || '';
        const raw = await requestNativeTranslate(b64, src, location.href);
        try {
          const parsed = JSON.parse(raw);
          if (parsed.translations?.length) { renderBubbles(img, parsed.translations); ok++; }
          else if (parsed.error) { MangaProNative.toast(parsed.error); break; }
        } catch {}
      }
      MangaProNative.toast('Done: ' + ok + '/' + imgs.length + ' panels translated.');
    } finally {
      translating = false;
      MangaProNative.finishBatch();
    }
  };
})();
