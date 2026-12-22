// shield/defuse.js — runs in MAIN world at document_start
(() => {
  if (window.__inkMainShield) return;
  window.__inkMainShield = true;

  const noop = () => {};
  const defineConst = (obj, prop, value) => {
    try {
      Object.defineProperty(obj, prop, {
        configurable: true,
        get: () => value,
        set: noop
      });
    } catch {}
  };

  // 1. Pre-populate ad-ready globals that anti-adblock scripts inspect
  defineConst(window, 'canRunAds', true);
  defineConst(window, 'isAdBlockActive', false);
  defineConst(window, 'adblock', false);
  defineConst(window, 'adblockDetected', false);
  defineConst(window, 'adBlockEnabled', false);
  defineConst(window, 'noBlocker', true);

  // Defuse BlockAdBlock / FuckAdBlock libraries
  const fakeFab = {
    on(detected, fn) { if (!detected && typeof fn === 'function') setTimeout(fn, 1); return this; },
    onDetected() { return this; },
    onNotDetected(fn) { if (typeof fn === 'function') setTimeout(fn, 1); return this; },
    check() { return false; },
    setOption() { return this; },
    clearEvent() { return this; }
  };
  for (const name of ['fuckAdBlock', 'blockAdBlock', 'sniffAdBlock', 'FuckAdBlock', 'BlockAdBlock']) {
    defineConst(window, name, fakeFab);
  }

  // 2. Guard window.open() against popunder/click-hijack scripts
  const origOpen = window.open.bind(window);
  let lastClickTarget = null;
  let lastClickAt = 0;

  window.addEventListener('pointerdown', (e) => {
    if (e.isTrusted) {
      lastClickTarget = e.target;
      lastClickAt = performance.now();
    }
  }, true);

  const isSuspiciousPopup = (url) => {
    if (!url || url === 'about:blank') return true;
    try {
      const parsed = new URL(url, location.href);
      // Allow same-origin popups (OAuth/print/reader views)
      if (parsed.origin === location.origin) return false;
      // If the user didn't click an explicit external link/button within 500ms, block it
      const recent = performance.now() - lastClickAt < 500;
      const explicitControl = lastClickTarget instanceof Element &&
        lastClickTarget.closest('a[href],button,[role="button"],input[type="submit"]');
      if (!recent || !explicitControl) return true;
      // Block if the clicked <a> is an empty invisible overlay link
      if (explicitControl.tagName === 'A' && !explicitControl.textContent.trim() && !explicitControl.querySelector('img,svg')) {
        return true;
      }
    } catch {
      return true;
    }
    return false;
  };

  window.open = function(url, target, features) {
    if (isSuspiciousPopup(url)) {
      return { closed: false, close: noop, focus: noop, blur: noop, document: { write: noop, close: noop } };
    }
    return origOpen(url, target, features);
  };
})();