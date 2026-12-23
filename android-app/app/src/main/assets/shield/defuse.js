// shield/defuse.js — runs in MAIN world at document_start
(() => {
  if (window.__inkMainShield) return;
  window.__inkMainShield = true;
  window.__inkBlockedPopups=0;

  const saved = new Map();
  const noop = () => {};
  const defineConst = (obj, prop, value) => {
    try {
      saved.set(prop, Object.getOwnPropertyDescriptor(obj, prop));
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
  const origOpen = window.open;
  let lastClickTarget = null;
  let lastClickAt = 0;

  const track = (e) => {
    if (e.isTrusted) {
      lastClickTarget = e.target;
      lastClickAt = performance.now();
    }
  };
  window.addEventListener('pointerdown', track, true);

  const isSuspiciousPopup = (url) => {
    if ((!url || url === 'about:blank') && !lastClickTarget) return true;
    try {
      const parsed = new URL(url, location.href);
      // Allow same-origin popups (OAuth/print/reader views)
      if (parsed.origin === location.origin && url) return false;
      // If the user didn't click an explicit external link/button within 500ms, block it
      const recent = performance.now() - lastClickAt < 500;
      const explicitControl = lastClickTarget instanceof Element &&
        lastClickTarget.closest('a[href],button,[role="button"],input[type="submit"]');
      if (!recent || !explicitControl) return true;
      const label = [explicitControl.textContent, explicitControl.value, explicitControl.getAttribute?.('aria-label'), explicitControl.title].join(' ').trim();
      if (explicitControl.tagName === 'A' && explicitControl.href) {
        try { if (new URL(explicitControl.href, location.href).origin !== parsed.origin) return true; } catch { return true; }
      } else if (!/\b(log ?in|sign ?in|sign ?up|account|authenticate|authorize|pay|checkout|purchase|share|open|visit|support|connect|download|print|export|continue with)\b/i.test(label)) return true;
      if (url && url !== 'about:blank' && !/^https?:$/.test(parsed.protocol)) return true;
      lastClickTarget = null;
      // Block if the clicked <a> is an empty invisible overlay link
      if (explicitControl.tagName === 'A' && !explicitControl.textContent.trim() && !explicitControl.querySelector('img,svg')) {
        return true;
      }
    } catch {
      return true;
    }
    return false;
  };

  const guard = window.open = function(url, target, features) {
    if (isSuspiciousPopup(url)) {
      window.__inkBlockedPopups++;
      return { closed: false, close: noop, focus: noop, blur: noop, document: { write: noop, close: noop } };
    }
    return origOpen.call(window, url, target, features);
  };
  window.__inkShieldRestore = () => {
    window.__inkFortress?.stop?.();
    delete window.__inkBlockedPopups;
    window.removeEventListener('pointerdown', track, true);
    if (window.open === guard) window.open = origOpen;
    for (const [prop, desc] of saved) {
      try {
        if (Object.getOwnPropertyDescriptor(window, prop)?.set !== noop) continue;
        if (desc) Object.defineProperty(window, prop, desc);
        else delete window[prop];
      } catch {}
    }
    delete window.__inkMainShield;
    delete window.__inkShieldRestore;
  };
})();