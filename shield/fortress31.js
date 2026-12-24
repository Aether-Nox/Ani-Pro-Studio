// Shared top-level navigation guard. No credentials, history, storage, or remote policy.
(() => {
  function reportGuard(detail) {
    // Diagnostics must never interrupt a blocked navigation.
    try { window.dispatchEvent(new CustomEvent('ink-guard-activity', {detail})); } catch {}
  }
  const siteOf = window.__inkSiteOf;
  delete window.__inkSiteOf;
  if (window.__inkFortress) return;
  const events = new AbortController(), opts = { capture: true, signal: events.signal };
  const perfNow = performance.now.bind(performance);
  const URLCtor = URL;
  const locAssign = location.assign.bind(location);
  const openDesc = Object.getOwnPropertyDescriptor(window, 'open');
  const baseOpen = window.open;
  const stats = { popups: 0, redirects: 0, recovered: 0 };
  const self = location.origin;
  const selfHost = location.hostname.toLowerCase();

  const url = raw => { try { return new URLCtor(raw, location.href); } catch { return null; } };
  const isHttp = u => !!u && (u.protocol === 'http:' || u.protocol === 'https:');
  const hostOf = h => String(h || '').toLowerCase().replace(/\.$/, '');
  const bareHost = h => hostOf(h).replace(/^www\./, '');
  const sameSite = (a, b) => bareHost(a) !== '' && (siteOf || bareHost)(a) === (siteOf || bareHost)(b);

  const trap = u => !!u && /(?:^|[./_-])(?:popunder|popads?|adclick|clickunder|adserver|adredirect|adsterra|doubleclick|go2offer)(?:[./_-]|$)/i.test(u.hostname + u.pathname);
  const same = (a, b) => !!a && !!b && a.protocol === b.protocol && a.port === b.port && sameSite(a.hostname,b.hostname) &&
    a.pathname.replace(/\/+$/, '') === b.pathname.replace(/\/+$/, '') && a.search === b.search;

  const safeHosts = new Set([
    'accounts.google.com', 'login.microsoftonline.com', 'appleid.apple.com',
    'github.com', 'discord.com', 'stripe.com', 'checkout.stripe.com',
    'paypal.com', 'www.paypal.com', 'razorpay.com', 'adyen.com',
    'challenges.cloudflare.com'
  ]);
  const safePath = /^\/(?:oauth2?|authorize|auth|sso|login|signin|logout|checkout|pay(?:ment)?|callback|cdn-cgi\/challenge-platform)(?:\/|$)/i;
  const safeFlow = u => !!u && !trap(u) && (
    u.protocol === 'https:' && safeHosts.has(hostOf(u.hostname)) && (!['github.com','discord.com'].includes(hostOf(u.hostname)) || safePath.test(u.pathname) || u.pathname.startsWith('/api/oauth2/')) ||
    (sameSite(u.hostname, selfHost) && safePath.test(u.pathname))
  );

  let temporary=false, lastBlocked=-Infinity;
  let click = null, opened = null;
  function track(e) {
    if (temporary || !e.isTrusted || e.defaultPrevented) return;
    const element = e.composedPath().find(n => n?.matches?.('a[href],button,[role=button],input[type=submit]'));
    const anchor = element?.matches('a[href]') ? element : null;
    const dest = anchor ? url(anchor.href) : null;
    const label = element ? [element.textContent, element.value, element.title, element.getAttribute('aria-label')].join(' ').trim() : '';
    const r = element?.getBoundingClientRect?.();
    const visibleControl = !!(r && r.width > 0 && r.height > 0 && !(r.width >= innerWidth - 24 && r.height >= innerHeight - 24 && !label));
    if(element && (!visibleControl || Number(getComputedStyle(element).opacity)<0.05 || getComputedStyle(element).visibility==='hidden')){
      click=null;opened=null;return;
    }
    const flow = !!(visibleControl && (
      element.closest('form') ||
      /\b(log ?in|sign ?in|checkout|pay|purchase|authorize|print|continue with)\b/i.test(label)
    ));
    const now = perfNow();

    click = { at: now, element, dest, flow, used: false, modified: e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button === 1 };
    opened = null;
    if (dest && trap(dest) && !click.modified) {
      e.preventDefault(); e.stopImmediatePropagation(); stats.redirects++;reportGuard('Redirect');
    }
  }
  for (const name of ['click','auxclick']) addEventListener(name, track, opts);

  const blocked = () => {
    if(perfNow()-lastBlocked>=200){stats.popups++;reportGuard('Popup');lastBlocked=perfNow()}
    return { closed: false, close() { }, focus() { }, blur() { }, document: { write() { }, close() { } } };
  };

  function guarded(raw, target, features) {
    if(temporary)return Reflect.apply(baseOpen,this||window,arguments);
    const dest = url(raw || 'about:blank'), t = perfNow();
    const fresh = !!click && t - click.at < 750 && !click.used;
    const blockClick = () => {
      if (fresh) opened = { dest: click.dest || url(location.href), t, blocked: true };
      return blocked();
    };
    if (!dest || trap(dest) || !fresh) return blockClick();
    const blank = dest.href === 'about:blank';
    if(blank && click.flow && click.element && !click.used){
      // Delay opening until the site supplies an eligible destination.
      const intent=click, until=t+8000;
      let closed=false,child=null;
      const go=href=>{
        if(closed||child||temporary||intent!==click||perfNow()>until)return;
        const next=url(href);
        if(!isHttp(next)||(!safeFlow(next)&&!same(intent.dest,next))||trap(next)){
          closed=true;blockClick();return;
        }
        opened={dest:next,t:perfNow(),blocked:false};
        child=Reflect.apply(baseOpen,window,[next.href,target,features]);
        closed=!child;
      };
      click.used=true;
      const locationProxy={assign:go,replace:go,set href(href){go(href)}};
      return {get closed(){return closed||!!child?.closed},close(){closed=true;child?.close()},focus(){child?.focus()},
        get location(){return locationProxy},set location(href){go(href)},document:{write(){},close(){}}};
    }
    if (!blank && !isHttp(dest)) return blockClick();
    if (!(click.flow && safeFlow(dest))) {
      if (blank || !click.element) return blockClick();
      if (click.dest && !same(dest, click.dest)) return blockClick();
      if (!click.dest && !sameSite(dest.hostname, selfHost)) return blockClick();
      if (click.dest && same(dest, click.dest) && dest.origin === self &&
        !click.element.target && !click.element.hasAttribute('download') &&
        (!target || target === '_blank')) {
        opened = { dest, t, blocked: true };
        return blocked();
      }
    }
    click.used = true;
    if (!click.modified && !click.flow) opened = { dest, t, blocked: false };
    return Reflect.apply(baseOpen, this || window, arguments);
  }

  const openGetter = () => guarded;
  try {
    Object.defineProperty(window, 'open', {
      configurable: true,
      enumerable: openDesc?.enumerable ?? true,
      get: openGetter,
      set() { }
    });
  } catch { }

  // Guard about:blank / srcdoc / same-origin child iframes without retaining detached windows
  const patchedFrames = new WeakMap();
  const framePatches = [];
  const winDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow');
  const docDesc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument');
  const frameOpenGetter = () => guarded;

  function patchFrameWin(win) {
    if (!win) return win;
    try {
      if (win.open === guarded || typeof WeakRef!=="function") return win;
      const original = Object.getOwnPropertyDescriptor(win, 'open');
      Object.defineProperty(win, 'open', {
        configurable: true,
        enumerable: original?.enumerable ?? true,
        get: frameOpenGetter,
        set() { }
      });
      patchedFrames.set(win,original);
      if (framePatches.length >= 64) {
        for (let i = framePatches.length - 1; i >= 0; i--) {
          if (!framePatches[i].ref.deref()) framePatches.splice(i, 1);
        }
      }
      framePatches.push({ ref: new WeakRef(win), getter: frameOpenGetter });
    } catch { }
    return win;
  }

  const frameWinGetter = function () { return patchFrameWin(winDesc.get.call(this)); };
  const frameDocGetter = function () {
    const doc = docDesc.get.call(this);
    if (doc) patchFrameWin(doc.defaultView);
    return doc;
  };
  let frameWinPatched = false, frameDocPatched = false;
  try {
    if (winDesc?.get && winDesc.configurable) {
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
        configurable: true, enumerable: winDesc.enumerable, get: frameWinGetter
      });
      frameWinPatched = true;
    }
  } catch { }
  try {
    if (docDesc?.get && docDesc.configurable) {
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', {
        configurable: true, enumerable: docDesc.enumerable, get: frameDocGetter
      });
      frameDocPatched = true;
    }
  } catch { }

  function guardNavigation(e) {
    if (temporary || !e.isTrusted || !e.cancelable || e.hashChange || e.downloadRequest != null ||
      ['reload', 'traverse'].includes(e.navigationType)) return;
    const dest = url(e.destination.url);
    if (!isHttp(dest)) return;
    const t = perfNow(), fresh = !!click && t - click.at < 8000;
    if (e.formData && e.userInitiated && sameSite(dest.hostname, selfHost) && !trap(dest)) return;
    if (!trap(dest) && fresh && ((click.flow && safeFlow(dest)) || same(click.dest, dest))) return;
    const swap = !!opened && t - opened.t < 8000 && !same(opened.dest, dest);
    const mismatch = fresh && click.dest && !sameSite(click.dest.hostname, dest.hostname);
    const outside = !sameSite(dest.hostname, selfHost) && !e.userInitiated && !(fresh && click.flow && safeFlow(dest));
    if (!trap(dest) && !swap && !mismatch && !outside) return;
    e.preventDefault(); stats.redirects++;reportGuard('Redirect');
    if (swap && opened.blocked && fresh && click.dest?.origin === self && !trap(click.dest)) {
      const intended = click.dest.href;
      opened = null;
      queueMicrotask(() => {
        const cur = url(location.href);
        if (!same(cur, url(intended))) { stats.recovered++; locAssign(intended); }
      });
    }
  }
  window.navigation?.addEventListener('navigate', guardNavigation, opts);

  const api = Object.freeze({ get stats() { return { ...stats }; } });
  Object.defineProperty(window, '__inkFortress', { configurable: true, enumerable: false, value: api });

  function stop() {
    events.abort();
    try {
      if (Object.getOwnPropertyDescriptor(window, 'open')?.get === openGetter) {
        if (openDesc) Object.defineProperty(window, 'open', openDesc);
        else delete window.open;
      }
    } catch { }
    for (const patch of framePatches) {
      const win = patch.ref.deref();
      if (!win) continue;
      try {
        if (Object.getOwnPropertyDescriptor(win, 'open')?.get === patch.getter) {
          const original=patchedFrames.get(win);
          if (original) Object.defineProperty(win, 'open', original);
          else delete win.open;
        }
      } catch { }
    }
    framePatches.length = 0;
    try {
      if (frameWinPatched && Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')?.get === frameWinGetter) {
        Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', winDesc);
      }
    } catch { }
    try {
      if (frameDocPatched && Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentDocument')?.get === frameDocGetter) {
        Object.defineProperty(HTMLIFrameElement.prototype, 'contentDocument', docDesc);
      }
    } catch { }
    if (window.__inkFortress === api) delete window.__inkFortress;
  }


  // A synchronous, one-shot handshake to the isolated extension listener.
  // Never serialize teardown tokens into DOM attributes or persistent storage.
  if (typeof CustomEvent==='function' && globalThis.crypto?.getRandomValues) {
    const key='ink-f-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('');
    const bind=()=>{
      const event=new CustomEvent('__ink_bind_stop',{cancelable:true,detail:key});
      if(!dispatchEvent(event)){
        window.addEventListener(key+'-allow',e=>{temporary=e.detail===true;click=null;opened=null},opts);
        window.addEventListener(key,stop,{once:true});
        return true;
      }
      return false;
    };
    if(!bind())window.addEventListener('__ink_ready',bind,{once:true});
  }
})();
