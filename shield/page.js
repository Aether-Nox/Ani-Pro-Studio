// shield/page.js — isolated-world cosmetic, overlay & anti-adblock wall shield (top frame + player subframes)
(() => {
  if (globalThis.__inkPageShield) return;

  const isTop = window === window.top;
  globalThis.__inkOverlayCount = 0;
  let muted=false,pace=160,adaptive=false,quiet=0;
  const incidents=[];
  function incident(kind){
    if(!adaptive)return;
    quiet=0;
    if(incidents.length===16)incidents.shift();
    incidents.push([Date.now(),kind]);
  }
  globalThis.__inkEvents32=incidents;
  // Keep the isolated teardown channel even when visual filtering is disabled.
  function configure(p){
    if(!p||p.legacy)return;
    adaptive=p.adaptive===true;
    pace=({eco:380,performance:95})[p.memory]||160;
    if(p.muted||Object.entries(p.sites||{}).some(([h,s])=>(location.hostname===h||location.hostname.endsWith('.'+h))&&s.disabled.includes('cosmetic'))){
      muted=true;observer.disconnect();style.remove();clearTimeout(timer);
      for(const el of hidden)el.removeAttribute('data-ink-screen-ad');
    }
  }
  const style = document.createElement('style');
  style.textContent = [
    // Major ad networks, slots, banners & native ad widgets
    'ins.adsbygoogle,[data-ad-slot],[data-ad-client^="ca-pub-"],[data-ad-unit-path],[data-google-query-id]',
    '[id^="div-gpt-ad-"],[id^="google_ads_iframe_"],[id^="ad-container-"],[id^="ad_unit"],[id^="taboola-"],[id^="outbrain_widget"]',
    '.ad-slot,.ad-banner,.ad-wrapper,.ad-container,.ad-placement,.ad-leaderboard,.ad-sidebar,.ad-footer,.ad-header',
    '.advertisement,.advertisement-container,.sponsored-ads,.sponsored-content,.native-ad,.promo-banner',
    '.ad-interstitial,.interstitial-ad,.ad-overlay,.popup-ad,.sticky-ad,.floating-ad,.mgbox,.OUTBRAIN,.trc_related_container',
    '[aria-label="Advertisement" i],[aria-label="Sponsored" i]',
    'iframe[src*="doubleclick.net/"],iframe[src*="googlesyndication.com/"],iframe[src*="exoclick"],iframe[src*="juicyads"],iframe[src*="trafficjunky"],iframe[src*="adsterra"],iframe[src*="popads"],iframe[src*="hilltopads"],iframe[src*="a-ads.com"],iframe[title="Advertisement" i]',
    '[data-ink-screen-ad]'
  ].join(',') + '{display:none!important;pointer-events:none!important}' +
    // Keep common anti-adblock bait elements measurable (offsetHeight > 0) but invisible
    '.adsbox,.ad-bait,.pub_300x250,.pub_300x250m,.pub_728x90,.text-ad,.textAd,.text_ad{opacity:0!important;pointer-events:none!important;position:fixed!important;left:-9999px!important;top:-9999px!important;width:1px!important;height:1px!important;display:block!important}' +
    // Scroll/blur unlock applied only when an anti-adblock wall is removed
    'html[data-ink-unlocked],body[data-ink-unlocked]{overflow:auto!important;position:static!important;filter:none!important}';

  if (/(^|\.)youtube\.com$/.test(location.hostname)) {
    style.textContent +=
      'ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-sparkles-web-renderer,ytd-display-ad-renderer,' +
      'ytd-companion-slot-renderer,ytd-promoted-video-renderer,ytm-promoted-sparkles-web-renderer,ytm-promoted-video-renderer,' +
      'ytm-ad-slot-renderer,#masthead-ad,#player-ads,.video-ads,.ytp-ad-module,.ytp-ad-overlay-container,' +
      '.ytp-ad-player-overlay,.ytp-ad-player-overlay-layout,.ytp-ad-action-interstitial,.ytd-enforcement-message-view-model{display:none!important}';
  }

  const hidden = new Set();
  const pending = new Set();
  const blurred = new Map();
  const wallSelector = 'div,section,aside,dialog,[role="dialog"],[aria-modal="true"]';
  function enqueue(node) {
    if (!isTop || !(node instanceof Element) || pending.size >= 128) return;
    if (node.matches(wallSelector)) pending.add(node);
    const parent = node.parentElement?.closest(wallSelector);
    if (parent) pending.add(parent);
  }
  const abort = new AbortController();
  let timer = 0;
  const opts = { capture: true, passive: true, signal: abort.signal };

  const protectedUI = 'dialog,[role=dialog],[aria-modal=true],form,input,textarea,select,button,video,audio,canvas,[contenteditable],#gemini-manga-hud,.gemini-translation-overlay';
  const authOrConsentRe = /consent|privacy|cookie|sign in|log in|login|register|verify|captcha|age gate|are you 18/i;
  const antiAdblockRe = /(?:disable|turn off|pause|whitelist|allowlist).{0,35}(?:ad\s*block|blocker|ads)|ad\s*blocker\s*(?:detected|enabled|found|is on)|we noticed you(?:'re| are) using an ad\s*block|please support us by disabling/i;

  function markHidden(el) {
    if (!el || hidden.size >= 64 || hidden.has(el)) return;
    el.setAttribute('data-ink-screen-ad', '');
    incident(el.tagName==='IFRAME'?'Frame':'Overlay');
    hidden.add(el);
    globalThis.__inkOverlayCount++;
  }

  // 1. Detect invisible full-page overlays, untitled ad iframes, empty <a>/<div> traps
  function inspectOverlay(el) {
    if (!el || el === document.body || el === document.documentElement) return;
    if (el.closest('#gemini-manga-hud,.gemini-translation-overlay')) return;
    if (!el.matches('a[href],iframe,div,ins')) return;

    const frame = el.tagName === 'IFRAME';
    const css = getComputedStyle(el);
    const layer = frame && css.position !== 'fixed' && css.position !== 'absolute' ? el.parentElement : el;
    if (!layer || layer === document.body || layer === document.documentElement) return;
    if (layer.closest('#gemini-manga-hud,.gemini-translation-overlay')) return;

    const r = el.getBoundingClientRect();
    const s = getComputedStyle(layer);
    const z = Number(s.zIndex) || 0;
    const isFloating = s.position === 'fixed' || s.position === 'absolute';
    const coversViewport = r.left <= 8 && r.top <= 8 && r.right >= innerWidth - 24 && r.bottom >= innerHeight - 24;
    const transparentBg = s.backgroundImage === 'none' && (s.backgroundColor === 'rgba(0, 0, 0, 0)' || s.backgroundColor === 'transparent' || Number(s.opacity) < 0.05);

    if (!isFloating || z < 999 || layer.closest(protectedUI)) return;
    if (frame) {
      const src = el.getAttribute('src') || '';
      if (authOrConsentRe.test(el.title + ' ' + src) || /support|chat|payment|checkout|stripe|paypal|player|youtube|vimeo|embed|auth|turnstile/i.test(src + ' ' + el.title)) return;
      const ad = /^(ad|offer|advertisement|sponsored)$/i.test(el.title) ||
        /(?:^|[./_-])(doubleclick|googlesyndication|popads|adserver|ads?|advert|sponsor)(?:[./_?-]|$)/i.test(src);
      const empty = (!src || src === 'about:blank') && !el.hasAttribute('srcdoc') && !el.title && !el.contentDocument?.body?.childElementCount;
      if (!ad && !(empty && coversViewport) && !(coversViewport && Number(css.opacity) < .05)) return;
    }

    // Case A: Full-viewport invisible click-jacking sheet (iframe, empty <a>, or empty <div>)
    if (coversViewport && transparentBg && !layer.querySelector(protectedUI)) {
      if (frame) {
        if (layer !== el && layer.childElementCount !== 1) return;
        if (!/^(?:ad|offer|advertisement|sponsored)?$/i.test((el.title || '').trim())) return;
        let doc = null;
        try { doc = el.contentDocument; } catch { }
        if (doc?.querySelector(protectedUI) || authOrConsentRe.test(doc?.body?.innerText || '')) return;
        markHidden(layer);
        return;
      }
      if (el.tagName === 'A' && !el.children.length && !el.textContent.trim() && !el.hasAttribute('download') && /^https?:$/.test(el.protocol)) {
        markHidden(layer);
        return;
      }
      if (el.tagName === 'DIV' && !el.hasAttribute('role') && !el.shadowRoot && !el.children.length && !el.textContent.trim()) {
        markHidden(layer);
        return;
      }
    }

    // Case B: Floating/sticky ad iframe container (corner popups, bottom sticky bars)
    if (frame && s.position === 'fixed' && r.width >= 120 && r.height >= 40) {
      const src = el.getAttribute('src') || '';
      const isCrossOrigin = /^https?:/.test(src) && !src.startsWith(location.origin);
      const isBlank = !src || src === 'about:blank' || el.hasAttribute('srcdoc');
      const looksLikeVideo = /youtube|vimeo|dailymotion|twitch|player|embed|captcha|turnstile|hcaptcha|recaptcha|auth|login|oauth|accounts\.google/i.test(src);
      let doc = null;
      try { doc = el.contentDocument; } catch { }
      if (doc?.querySelector(protectedUI) || authOrConsentRe.test(doc?.body?.innerText || '')) return;
      if ((isCrossOrigin || isBlank) && !looksLikeVideo && !layer.querySelector('form,input,video,audio')) {
        markHidden(layer);
      }
    }
  }

  // 2. Detect & remove anti-adblock modals / blur overlays and unlock scroll (top frame only)
  function scanAntiAdblockWalls() {
    if (!isTop || !document.body) return;
    let removedWall = false;
    const candidates = [...pending];
    pending.clear();
    for (const el of candidates) {
      if (!el.isConnected || hidden.has(el) || el.closest('#gemini-manga-hud,.gemini-translation-overlay')) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.visibility === 'hidden') continue;
      if (s.position !== 'fixed' && s.position !== 'absolute') continue;
      if ((Number(s.zIndex) || 0) < 100) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 220 || r.height < 120) continue;
      const text = (el.innerText || '').trim();
      if (!text || text.length > 1500) continue;
      if (antiAdblockRe.test(text) && !authOrConsentRe.test(text)) {
        markHidden(el);
        removedWall = true;
      }
    }
    if (removedWall) {
      document.documentElement.setAttribute('data-ink-unlocked', '');
      document.body.setAttribute('data-ink-unlocked', '');
      // Remove backdrop blur on main page containers if applied by the anti-adblock script
      for (const child of document.body.children) {
        if (child.id === 'gemini-manga-hud') continue;
        const f = getComputedStyle(child).filter;
        if (f && f.includes('blur(') && !blurred.has(child)) {
          blurred.set(child, [child.style.filter, child.style.getPropertyPriority('filter')]);
          child.style.setProperty('filter', 'none', 'important');
        }
      }
    }
  }

  function scan() {
    timer = 0;
    if (document.hidden || abort.signal.aborted) return;
    for (const el of hidden) if (!el.isConnected) hidden.delete(el);
    for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.5], [0.75, 0.5], [0.5, 0.2], [0.5, 0.88]]) {
      for (const el of document.elementsFromPoint(innerWidth * fx, innerHeight * fy)) {
        inspectOverlay(el);
        enqueue(el);
      }
    }
    for (const iframe of document.querySelectorAll('iframe')) inspectOverlay(iframe);
    if (isTop) scanAntiAdblockWalls();
    if(adaptive)quiet=Math.min(4,quiet+1);
  }

  function schedule() {
    if (!muted && !timer && !document.hidden) timer = setTimeout(scan, adaptive?Math.min(800,pace*(1+quiet)):pace);
  }

  let paint=0;
  const observer = new MutationObserver((records) => {
    if(muted||document.hidden||abort.signal.aborted)return;
    if (!style.isConnected && document.documentElement) document.documentElement.append(style);
    for (const r of records) {
      if (pending.size >= 128) break;
      if(adaptive&&r.addedNodes.length&&Array.prototype.slice.call(r.addedNodes,0,6).some(n=>n.nodeName==='IFRAME'||n.nodeName==='DIALOG')){
        quiet=0;clearTimeout(timer);timer=0;
      }
      enqueue(r.target);
      for (const node of r.addedNodes) {
        enqueue(node);
        if (pending.size >= 128) break;
      }
    }
    if(!paint)paint=requestAnimationFrame(()=>{paint=0;if(!abort.signal.aborted)schedule()});
  });

  if (document.documentElement) document.documentElement.append(style);
  observer.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  document.addEventListener('visibilitychange', schedule, opts);
  window.addEventListener('resize', schedule, opts);
  window.addEventListener('scroll', schedule, opts);
  document.addEventListener('load', schedule, opts);

  // Stop click-hijack events hitting invisible overlays before page listeners fire
  function guardClick(e) {
    if (!e.isTrusted) return;
    if (isTop && !temporary && strictClicks && e.type === 'click' && !e.button && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey && globalThis.chrome?.runtime?.id) {
      const dest = e.target?.closest?.('a[href]')?.href;
      if (typeof dest === 'string' && dest.startsWith(location.origin + '/'))
        chrome.runtime.sendMessage({ action: 'inkClick', dest:dest.split(/[?#]/)[0] }).catch(() => { });
    }
    if(muted)return;
    if (e.target instanceof Element) inspectOverlay(e.target);
    if (e.target?.closest?.('[data-ink-screen-ad]')) {
      e.stopImmediatePropagation();
      if (e.cancelable) e.preventDefault();
    }
  }
  for (const type of ['pointerdown', 'mousedown', 'click']) {
    window.addEventListener(type, guardClick, { capture: true, signal: abort.signal });
  }

  let temporary=false;
  window.addEventListener('ink-guard-activity',e=>{
    if(e.detail==='Popup'||e.detail==='Redirect')incident(e.detail);
  },{signal:abort.signal});
  const mainStopKeys = [];
  function permit(value){
    temporary=value;
    for(const key of mainStopKeys)window.dispatchEvent(new CustomEvent(key+'-allow',{detail:value}));
  }
  let strictClicks=false;
  window.addEventListener('__ink_bind_stop', e=>{
    if(!/^ink-[df]-[a-f0-9]{32}$/.test(e.detail)||mainStopKeys.length>=2)return;
    e.stopImmediatePropagation();
    e.preventDefault();
    mainStopKeys.push(e.detail);
    if(e.detail.startsWith('ink-f-'))strictClicks=true;
    if(temporary)queueMicrotask(()=>permit(true));
  },{capture:true,signal:abort.signal});
  window.dispatchEvent(new Event('__ink_ready'));

  function stop(m, sender, reply) {
    if(m?.action==='shieldTemporary'&&sender.id===chrome.runtime.id){permit(!!m.enabled);reply?.({ok:true});return}
    if (m?.action !== 'inkShieldStop' || sender.id !== chrome.runtime.id) return;
    observer.disconnect();
    clearTimeout(timer);
    // Tear down MAIN-world guards in reverse registration order.
    for (const key of mainStopKeys.splice(0).reverse()) {
      window.dispatchEvent(new Event(key));
    }
    abort.abort();
    style.remove();
    pending.clear();
    for (const [el, [value, priority]] of blurred) {
      if (el.style.filter === 'none') el.style.setProperty('filter', value, priority);
    }
    blurred.clear();
    document.documentElement.removeAttribute('data-ink-unlocked');
    document.body?.removeAttribute('data-ink-unlocked');
    for (const el of hidden) el.removeAttribute('data-ink-screen-ad');
    chrome.runtime.onMessage.removeListener(stop);
    delete globalThis.__inkEvents32;
    delete globalThis.__inkOverlayCount;
    delete globalThis.__inkPageShield;
    reply?.({ ok: true });
  }

  if(typeof inkAndroidPolicy!=='undefined'){configure(inkAndroidPolicy);if(inkAndroidPolicy.permit)window.addEventListener(inkAndroidPolicy.permit,e=>permit(e.detail===true),{signal:abort.signal})}
  else if(globalThis.chrome?.runtime?.id)chrome.runtime.sendMessage({action:'shieldPageConfig'}).then(p=>{
    if(!abort.signal.aborted){configure(p);if(p?.temporary)permit(true)}
  }).catch(()=>{});
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){observer.disconnect();clearTimeout(timer);timer=0;pending.clear()}
    else if(!muted){observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class']});schedule()}
  },opts);
  globalThis.__inkPageShield = true;
  globalThis.chrome?.runtime?.onMessage?.addListener(stop);
  schedule();
})();