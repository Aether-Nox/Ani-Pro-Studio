// shield/defuse.js — runs in MAIN world at document_start
(() => {
  function reportGuard(detail) {
    // Diagnostics must never interrupt a blocked navigation.
    try { window.dispatchEvent(new CustomEvent('ink-guard-activity', {detail})); } catch {}
  }
  if (window.__inkMainShield) return;
  window.__inkMainShield = true;
  window.__inkBlockedPopups = 0;

  const saved = new Map();
  const noop = () => { };
  const defineConst = (obj, prop, value) => {
    try {
      saved.set(prop, Object.getOwnPropertyDescriptor(obj, prop));
      Object.defineProperty(obj, prop, {
        configurable: true,
        get: () => value,
        set: noop
      });
    } catch { }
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
  let allowOnce=false,lastBlocked=-Infinity;
  const ownPopup = !window.__inkFortress;
  const openDesc = Object.getOwnPropertyDescriptor(window, 'open');
  const origOpen = window.open;
  let lastClickTarget = null;
  let lastClickAt = 0;

  const track = (e) => {
    if (e.isTrusted && !e.defaultPrevented) {
      lastClickTarget = e.target;
      lastClickAt = performance.now();
    }
  };
  if(ownPopup)window.addEventListener('click', track, true);

  const isSuspiciousPopup = (url) => {
    if ((!url || url === 'about:blank') && !lastClickTarget) return true;
    try {
      const parsed = new URL(url, location.href);
      // Allow same-origin popups (OAuth/print/reader views)
      if (/\b(?:adsterra|popunder|popads?|adclick|doubleclick|adredirect)\b/i.test(parsed.hostname + parsed.pathname)) return true;
      if (parsed.origin === location.origin && url) return false;
      // If the user didn't click an explicit external link/button within 750ms, block it
      const recent = performance.now() - lastClickAt < 750;
      const explicitControl = lastClickTarget instanceof Element &&
        lastClickTarget.closest('a[href],button,[role="button"],input[type="submit"]');
      if (!recent || !explicitControl) return true;
      const label = [explicitControl.textContent, explicitControl.value, explicitControl.getAttribute?.('aria-label'), explicitControl.title].join(' ').trim();
      if (explicitControl.tagName === 'A' && explicitControl.href) {
        try { if (new URL(explicitControl.href, location.href).origin !== parsed.origin) return true; } catch { return true; }
      } else if (!/\b(log ?in|sign ?in|sign ?up|account|authenticate|authorize|pay|checkout|purchase|open source|print|continue with)\b/i.test(label)) return true;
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

  const guard = function (url, target, features) {
    if (!allowOnce && isSuspiciousPopup(url)) {
      const now=performance.now();
      if(now-lastBlocked>=200){window.__inkBlockedPopups++;reportGuard('Popup');lastBlocked=now}
      return { closed: false, close: noop, focus: noop, blur: noop, document: { write: noop, close: noop } };
    }
    return origOpen.call(window, url, target, features);
  };
  const openGetter = () => guard;
  try {
    if(ownPopup)Object.defineProperty(window, 'open', {
      configurable: true,
      enumerable: openDesc?.enumerable ?? true,
      get: openGetter,
      set: noop
    });
  } catch { }

  const restore = () => {
    delete window.__inkBlockedPopups;
    if (typeof window.removeEventListener === 'function') {
      window.removeEventListener('click', track, true);
    }
    try {
      if (Object.getOwnPropertyDescriptor(window, 'open')?.get === openGetter) {
        if (openDesc) Object.defineProperty(window, 'open', openDesc);
        else delete window.open;
      }
    } catch { }
    for (const [prop, desc] of saved) {
      try {
        if (Object.getOwnPropertyDescriptor(window, prop)?.set !== noop) continue;
        if (desc) Object.defineProperty(window, prop, desc);
        else delete window[prop];
      } catch { }
    }
    delete window.__inkMainShield;

  };


  // A synchronous, one-shot handshake to the isolated extension listener.
  // Never serialize teardown tokens into DOM attributes or persistent storage.
  if (typeof CustomEvent==='function' && globalThis.crypto?.getRandomValues) {
    const key='ink-d-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const bind=()=>{
      const event=new CustomEvent('__ink_bind_stop',{cancelable:true,detail:key});
      if(!dispatchEvent(event)){
        const permit=e=>{allowOnce=e.detail===true};
        window.addEventListener(key+'-allow',permit);
        window.addEventListener(key,()=>{window.removeEventListener(key+'-allow',permit);restore()},{once:true});
        return true;
      }
      return false;
    };
    if(!bind())window.addEventListener('__ink_ready',bind,{once:true});
  }
})();
