// shield/worker.js — Dual-engine controller: Standard (dynamic) & Pro (static DNR + @adguard/scriptlets)
(() => {
  const matches = ['http://*/*', 'https://*/*'];
  const PRO_RULESETS = ['pro_easylist', 'pro_easyprivacy', 'pro_ublock', 'pro_annoyances'];
  const scriptIds = ['ink-fortress', 'ink-main-shield', 'ink-page-shield', 'ink-pro-scriptlets', 'ink-pro-cosmetics'];
  const base = 31000;
  const maxRules = 5000;
  const dnr = chrome.declarativeNetRequest, script = chrome.scripting;
  const owned = r => r.id >= base && r.id < base + maxRules;
  const hasAccess = () => chrome.permissions.contains({ origins: matches });
  const available = () => !!(dnr?.updateDynamicRules && script?.registerContentScripts);
  const hostOf = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname : '' } catch { return '' } };
  const excluded = (host, paused) => paused.some(h => h === host || host.endsWith('.' + h));

  let cosmeticsPromise = null;
  function loadCosmetics() {
    if (!cosmeticsPromise) {
      cosmeticsPromise = Promise.all([
        fetch(chrome.runtime.getURL('shield/pro/cosmetics.json')).then(r => (r.ok ? r.json() : {})).catch(() => ({})),
        fetch(chrome.runtime.getURL('shield/pro/procedural.json')).then(r => (r.ok ? r.json() : {})).catch(() => ({}))
      ]).then(([c, procedural]) => ({
        byDomain: c.byDomain || {},
        styles: c.styles || {},
        procedural: procedural || {}
      }));
    }
    return cosmeticsPromise;
  }

  async function proMetadata() {
    try {
      const r = await fetch(chrome.runtime.getURL('shield/pro/meta.json'));
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  }

  const read = async () => {
    const { inkShield } = await chrome.storage.local.get('inkShield');
    return {
      on: inkShield?.on === true,
      mode: ['pro', 'fortress'].includes(inkShield?.mode) ? inkShield.mode : 'standard',
      compatible: inkShield?.compatible || [],
      paused: inkShield?.paused || [],
      version: inkShield?.version || '',
      count: inkShield?.count || 0,
      health: inkShield?.health || '', lists: inkShield?.lists || [],
      braveHosts: inkShield?.braveHosts||0,
      dynamicRuleCount: Number.isInteger(inkShield?.dynamicRuleCount) ? inkShield.dynamicRuleCount : null
    };
  };

  async function syncStaticRulesets(ids) {
    const enabled = new Set(await dnr.getEnabledRulesets?.() || []);
    const enableRulesetIds = ids.filter(id => !enabled.has(id));
    const disableRulesetIds = PRO_RULESETS.filter(id => enabled.has(id) && !ids.includes(id));
    if (enableRulesetIds.length || disableRulesetIds.length) {
      await dnr.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
    }
  }

  const size = (meta, id) => meta.rulesetCounts[id === 'pro_annoyances' ? 'annoyances_mobile' : id.slice(4)];
  async function plan(meta, current) {
    if (!dnr.updateEnabledRulesets) return [];
    let budget = await dnr.getAvailableStaticRuleCount?.() ?? Infinity;
    for (const id of current) budget += size(meta, id);
    return PRO_RULESETS.filter(id => {
      if (budget < size(meta, id)) return false;
      budget -= size(meta, id);
      return true;
    });
  }

  async function loadDomains() {
    const r = await fetch(chrome.runtime.getURL('shield/pro/hosts.json'));
    if (!r.ok) throw Error('Missing scriptlet index');
    return new Set(await r.json());
  }

  function covered(host, domains) {
    for (let h = host; h.includes('.'); h = h.slice(h.indexOf('.') + 1)) {
      if (domains.has(h)) return true;
    }
    return false;
  }

  async function apply(state, prior) {
    const registered = await script.getRegisteredContentScripts({ ids: scriptIds });
    const old = (await dnr.getDynamicRules()).filter(owned);
    const removeRuleIds = old.map(r => r.id), addRules = [];
    const paused = state.paused;
    const previous = (await dnr.getEnabledRulesets?.() || []).filter(id => PRO_RULESETS.includes(id));
    let usePro = state.on && state.mode !== 'standard';
    let domainsIndex;
    state.braveHosts=0;
    if (!usePro) cosmeticsPromise = null;
    state.health = '';
    state.lists = [];
    if (usePro) {
      try {
        const meta = await proMetadata();
        if (!meta?.totalDnrRules) throw Error('Missing Pro filters');
        state.lists = await plan(meta, previous);
        if (!state.lists.includes('pro_easylist')) throw Error('Insufficient static rule capacity');
        domainsIndex = await loadDomains();
        const data = await loadCosmetics();
        if (!domainsIndex.size || !Object.keys(data.byDomain).length || !Object.keys(data.procedural).length) throw Error('Missing cosmetic filters');
        state.version = meta.version;
        state.count = state.lists.reduce((n, id) => n + size(meta, id), 0);
        if (state.lists.length < PRO_RULESETS.length) state.health = 'Limited capacity · ' + state.lists.length + '/4 lists';
      } catch (e) {
        cosmeticsPromise = null;
        usePro = false;
        state.lists = [];
        state.mode = 'standard';
        state.health = 'Standard fallback · ' + e.message;
      }
    }

    if (state.on) {
      if (!await hasAccess()) throw Error('Allow website access to enable ad blocking.');

      const addRule = (rule) => addRules.push({ id: base + addRules.length, ...rule });

      if (!usePro) {
        const { version, domains } = await (await fetch(chrome.runtime.getURL('shield/domains.json'))).json();
        state.version = version;
        state.count = domains.length;

        const subTypes = ['script', 'image', 'sub_frame', 'xmlhttprequest', 'media', 'ping', 'websocket', 'other'];

        for (let i = 0; i < domains.length; i += 500) {
          const chunk = domains.slice(i, i + 500);
          addRule({
            priority: 1,
            action: { type: 'block' },
            condition: { domainType: 'thirdParty', resourceTypes: subTypes, requestDomains: chunk }
          });
          addRule({
            priority: 1,
            action: { type: 'block' },
            condition: { domainType: 'thirdParty', resourceTypes: ['main_frame'], requestDomains: chunk }
          });
        }

        addRule({
          priority: 1,
          action: { type: 'block' },
          condition: {
            domainType: 'thirdParty',
            resourceTypes: subTypes,
            requestDomains: [
              'pagead2.googlesyndication.com', 'tpc.googlesyndication.com',
              'securepubads.g.doubleclick.net', 'googleads.g.doubleclick.net',
              'ad.doubleclick.net', 'adservice.google.com',
              'partner.googleadservices.com', 'pagead2.googleadservices.com',
              'ads.pubmatic.com', 'ads.adfox.ru',
              'aax.amazon-adsystem.com', 'fundingchoicesmessages.google.com'
            ]
          }
        });

        // Third-party bait stubs (Standard only; Pro/Fortress use AdGuard static surrogates)
        for (const cond of [
          { requestDomains: ['pagead2.googlesyndication.com'], urlFilter: '/pagead/js/adsbygoogle.js' },
          { requestDomains: ['securepubads.g.doubleclick.net'], urlFilter: '/tag/js/gpt.js' },
          { requestDomains: ['imasdk.googleapis.com'], urlFilter: '/js/sdkloader/ima3.js' },
          { requestDomains: ['c.amazon-adsystem.com'], urlFilter: '/aax2/apstag.js' }
        ]) {
          addRule({
            priority: 2,
            action: { type: 'redirect', redirect: { extensionPath: '/shield/noop.js' } },
            condition: { ...cond, resourceTypes: ['script', 'xmlhttprequest'] }
          });
        }
      }

      if (state.mode === 'fortress') {
        const { hosts } = await (await fetch(chrome.runtime.getURL('shield/brave.json'))).json();
        const exceptions = [...new Set([...paused, ...state.compatible])];

        for (let i = 0; i < hosts.length; i += 500) {
          const condition = { requestDomains: hosts.slice(i, i + 500), resourceTypes: ['script', 'xmlhttprequest', 'ping'] };
          if (exceptions.length) condition.excludedInitiatorDomains = exceptions;
          addRule({ priority: 1, action: { type: 'block' }, condition });

        }
        state.braveHosts=hosts.length;
      }

      // Shared across Standard, Pro & Fortress: self-hosted ad paths & generic bait scripts.
      // Scoped to firstParty when Pro static rulesets are active so static surrogates stay untouched.
      const pathScope = usePro ? { domainType: 'firstParty' } : {};
      for (const urlFilter of ['/popunder', '/popads', '/adserver/', '/pagead/', '/doubleclick/', '/adsystem/']) {
        addRule({
          priority: 1,
          action: { type: 'block' },
          condition: { urlFilter, resourceTypes: ['script', 'sub_frame', 'xmlhttprequest'], ...pathScope }
        });
      }
      for (const urlFilter of ['/ads.js^', '/advert.js^', '/adframe.js^', '/prebid.js^', '/fuckadblock', '/blockadblock']) {
        addRule({
          priority: 2,
          action: { type: 'redirect', redirect: { extensionPath: '/shield/noop.js' } },
          condition: { urlFilter, resourceTypes: ['script', 'xmlhttprequest'], ...pathScope }
        });
      }

      // Per-site pause works identically in Standard, Pro & Fortress modes
      if (paused.length) {
        addRules.push({
          id: base + maxRules - 1,
          priority: 2147483647,
          action: { type: 'allowAllRequests' },
          condition: { requestDomains: paused, resourceTypes: ['main_frame'] }
        });
      }
    }

    const excludeMatches = paused.map(h => '*://*.' + h + '/*');
    const specs = state.on ? [
      {
        id: 'ink-page-shield', matches, js: ['shield/page.js'], runAt: 'document_start',
        world: 'ISOLATED', allFrames: false, persistAcrossSessions: true, excludeMatches
      },
      ...(state.mode === 'fortress' ? [{
        id: 'ink-fortress', matches, js: ['shield/sites.js','shield/fortress.js'], runAt: 'document_start', world: 'MAIN',
        allFrames: false, persistAcrossSessions: true, excludeMatches: [...new Set([...excludeMatches, ...state.compatible.map(h => '*://*.' + h + '/*')])]
      }] : []),
      {
        id: 'ink-main-shield', matches, js: ['shield/defuse.js'], runAt: 'document_start',
        world: 'MAIN', allFrames: false, persistAcrossSessions: true, excludeMatches
      },
      ...(usePro ? [
        {
          id: 'ink-pro-scriptlets', matches: [...domainsIndex].map(h => '*://*.' + h + '/*'), js: ['shield/pro/scriptlets.js'], runAt: 'document_start',
          world: 'MAIN', allFrames: false, persistAcrossSessions: true, excludeMatches
        },
        {
          id: 'ink-pro-cosmetics', matches, js: ['shield/pro/cosmetic-runner.js'], runAt: 'document_start',
          world: 'ISOLATED', allFrames: false, persistAcrossSessions: true, excludeMatches
        }
      ] : [])
    ] : [];

    try {
      try { await syncStaticRulesets(state.lists); }
      catch (err) {
        if (!usePro) throw err;
        const fallback = await apply({ ...state, mode: 'standard' }, prior);
        fallback.health = 'Standard fallback · Pro lists could not be enabled';
        await chrome.storage.local.set({ inkShield: fallback });
        return fallback;
      }
      await dnr.updateDynamicRules({ removeRuleIds, addRules });
      if (registered.length) await script.unregisterContentScripts({ ids: registered.map(r => r.id) });
      if (specs.length) await script.registerContentScripts(specs);
      state.dynamicRuleCount = addRules.length;
      await chrome.storage.local.set({ inkShield: state });
    } catch (e) {
      await syncStaticRulesets(previous);
      await dnr.updateDynamicRules({
        removeRuleIds: [...new Set([...removeRuleIds, ...addRules.map(r => r.id)])],
        addRules: old
      });
      const current = await script.getRegisteredContentScripts({ ids: scriptIds });
      if (current.length) await script.unregisterContentScripts({ ids: current.map(r => r.id) });
      if (registered.length) await script.registerContentScripts(registered);
      throw e;
    }

    gestures.clear(); children.clear(); recoveries.clear();
    if (usePro) void loadCosmetics();

    const tabs = (await chrome.tabs.query({})).filter(t => t.id && !t.discarded);
    // Finish each tab's cleanup before injecting its replacement. Bound startup work on large sessions.
    async function refresh(t) {
      const host = hostOf(t.url);
      const skip = !state.on || !host || excluded(host, paused);

      const switching =
        prior.mode !== state.mode ||
        strict(prior, host) !== strict(state, host);

      if (skip || switching) {
        // Stop isolated-world shield first.
        await chrome.tabs.sendMessage(t.id, {
          action: 'inkShieldStop'
        }).catch(() => { });

      }

      if (
        !skip &&
        (!prior.on || switching || excluded(host, prior.paused))
      ) {
        const mainFiles = ['shield/defuse.js'];

        if (strict(state, host)) {
          mainFiles.unshift('shield/sites.js','shield/fortress.js');
        }

        if (usePro && covered(host, domainsIndex)) {
          mainFiles.push('shield/pro/scriptlets.js');
        }

        const isoFiles = usePro
          ? ['shield/page.js', 'shield/pro/cosmetic-runner.js']
          : ['shield/page.js'];

        // Register isolated-world stop listeners first.
        await script.executeScript({
          target: { tabId: t.id },
          files: isoFiles,
          world: 'ISOLATED',
          injectImmediately: true
        }).catch(() => { });

        // Then inject MAIN-world protections.
        await script.executeScript({
          target: { tabId: t.id },
          files: mainFiles,
          world: 'MAIN',
          injectImmediately: true
        }).catch(() => { });
      }
    }
    for (let i = 0; i < tabs.length; i += 6) await Promise.allSettled(tabs.slice(i, i + 6).map(refresh));
    return state;
  }


  // Ephemeral correlation only. Never persist browsing URLs or act on a page-supplied tab ID.
  const gestures = new Map(), children = new Map(), recoveries = new Map();
  const strict = (state, h) => state.on && state.mode === 'fortress' && h &&
    !excluded(h, state.paused) && !excluded(h, state.compatible);
  const recent = (item, ms = 6000) => item && Date.now() - item.at < ms;
  function remember(map, id, data) {
    for (const [key, r] of map) if (!recent(r, 60000)) map.delete(key);
    if (map.size >= 128) map.delete(map.keys().next().value);
    map.set(id, { ...data, at: Date.now() });
  }
  function pair(id, g) {
    if (!recent(g) || !g.childMatch || !g.swap || g.swap === g.site) return;
    remember(recoveries, id, { site: g.site, other: g.swap, hops: g.hops || 1 });
  }
  chrome.tabs.onCreated?.addListener(tab => {
    const id = tab.openerTabId;
    if (!id) return;
    const g = gestures.get(id);
    if (!recent(g)) return;
    remember(children, tab.id, { id, g });
    checkChild(tab.id, tab.pendingUrl || tab.url);
  });
  function checkChild(id, href) {
    const child = children.get(id);
    if (!recent(child) || !recent(child.g) || !href) return;
    if (href.split(/[?#]/)[0] === child.g.dest) {
      child.g.childMatch = true;
      pair(child.id, child.g);
    }
  }
  chrome.tabs.onUpdated?.addListener((id, change) => {
    if (!change.url) return;
    checkChild(id, change.url);
    const g = gestures.get(id);
    if (!recent(g)) return;
    const next = hostOf(change.url);
    if (!next || next === g.site) { recoveries.delete(id); g.swap = null; return }
    if (next !== g.swap) {
      g.hops = (g.hops || 0) + 1;
      g.swap = next;
      // A rapid chain after an explicitly internal link merits a recovery
      // offer even when the site used noopener to sever the opener link.
      if (g.hops >= 3) remember(recoveries, id, { site: g.site, other: next, hops: g.hops });
      else pair(id, g);
    }
  });
  chrome.tabs.onRemoved?.addListener(id => {
    children.delete(id); gestures.delete(id); recoveries.delete(id);
  });
  async function dashboard(state, id) {
    const tab = id && await chrome.tabs.get(id).catch(() => null);
    const host = hostOf(tab?.url), r = recoveries.get(id);
    if (!tab?.active || !host || !state.on) return {};
    const out = { hops: recent(r, 60000) ? r.hops : 0, compatible: excluded(host, state.compatible), canRestore: !!(recent(r, 60000) && r.other === host && strict(state, r.site)) };
    if (excluded(host, state.paused)) return out;
    const target = { tabId: id };
    try {
      const [a, b] = await Promise.all([
        script.executeScript({ target, world: 'MAIN', func: () => { const s = window.__inkFortress?.stats; return [window.__inkBlockedPopups || 0, s?.popups || 0, s?.redirects || 0, s?.recovered || 0] } }),
        script.executeScript({ target, world: 'ISOLATED', func: () => globalThis.__inkOverlayCount || 0 })
      ]);
      const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
      const [base, extra, redirects, recovered] = (a?.[0]?.result || []).map(count);
      Object.assign(out, { popups: base + extra, redirects, recovered, overlays: count(b?.[0]?.result) });
    } catch { }
    try {
      const matches = await dnr.getMatchedRules({ tabId: id });
      out.matches = matches.rulesMatchedInfo.length;
    } catch { }
    return out;
  }

  let queue = Promise.resolve();
  function change(task) {
    const pending = queue.then(task);
    queue = pending.catch(() => { });
    return pending;
  }

  chrome.runtime.onMessage.addListener((m, s, reply) => {
    if (s.id !== chrome.runtime.id) return;

    if (m?.action === 'inkClick' && s.tab?.id && s.frameId === 0 && typeof m.dest === 'string' && m.dest.length < 4096) {
      const site = hostOf(s.url);
      if (site && hostOf(m.dest) === site) {
        const at = Date.now();
        void read().then(st => {
          if (strict(st, site) && Date.now() - at < 750) remember(gestures, s.tab.id, { site, dest: m.dest.split(/[?#]/)[0] });
        });
      }
      return;
    }
    // Serve hostname-specific cosmetic CSS rules for Pro mode from worker memory
    if (m?.action === 'inkProCosmetics' && s.tab?.id && typeof m.host === 'string') {
      (async () => {
        const st = await read();
        if (!st.on || st.mode === 'standard' || excluded(m.host, st.paused)) return { css: '', procedural: [] };
        const { byDomain, styles, procedural } = await loadCosmetics();
        const parts = m.host.toLowerCase().split('.');
        const selectors = [], styleRules = [], procRules = [];
        for (let i = 0; i <= parts.length - 2; i++) {
          const d = parts.slice(i).join('.');
          if (byDomain[d]) selectors.push(...byDomain[d]);
          if (styles[d]) styleRules.push(...styles[d]);
          if (procedural[d]) procRules.push(...procedural[d]);
        }
        const css = (selectors.length ? selectors.join('{display:none!important}\n') + '{display:none!important}\n' : '') + styleRules.join('\n');
        return { css, procedural: procRules };
      })().then(reply, () => reply({ css: '', procedural: [] }));
      return true;
    }

    if (m?.action !== 'inkShield' || s.url !== chrome.runtime.getURL('popup.html')) return;
    change(async () => {
      if (!available()) throw Error('This browser lacks extension filtering support.');
      const prior = await read(), state = { ...prior };
      const proReady = Boolean((await proMetadata())?.totalDnrRules);
      if (m.op === 'status') return { ...state, on: state.on && await hasAccess(), proReady, dashboard: await dashboard(state, m.tabId) };
      if (m.op === 'restore') {
        if (!(await dashboard(state, m.tabId)).canRestore) throw Error('No recent redirect to restore.');
        recoveries.delete(m.tabId); gestures.delete(m.tabId);
        await chrome.tabs.goBack(m.tabId);
        return { ...state, proReady };
      }
      if (m.op === 'toggle') state.on = m.on === true;
      else if (m.op === 'mode') {
        state.mode = ['pro', 'fortress'].includes(m.mode) ? m.mode : 'standard';
        if (m.enable === true) state.on = true;
      } else if (m.op === 'pause' || m.op === 'profile') {
        const tab = await chrome.tabs.get(m.tabId);
        const host = hostOf(tab.url);
        if (!host || host !== m.host || !state.on || !tab.active || !/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(host)) {
          throw Error('Open this menu on the website again.');
        }
        if (m.op === 'profile') {
          state.compatible = excluded(host, prior.compatible) ? prior.compatible.filter(h => !excluded(host, [h])) : [...prior.compatible, host];
        } else state.paused = excluded(host, prior.paused)
          ? prior.paused.filter(h => !excluded(host, [h]))
          : [...prior.paused, host];
      } else throw Error('Unknown ad setting.');
      return { ...(await apply(state, prior)), proReady };
    }).then(state => reply({ state }), e => reply({ error: e.message }));
    return true;
  });

  function reconcile(update = false) {
    if (!available()) return;

    change(async () => {
      const prior = await read();
      if (!prior.on) {
        const [scripts, rules, enabled] = await Promise.all([
          script.getRegisteredContentScripts({ids:scriptIds}), dnr.getDynamicRules(), dnr.getEnabledRulesets?.()||[]
        ]);
        if(scripts.length || rules.some(owned) || enabled.some(id=>PRO_RULESETS.includes(id)))
          await apply({...prior},prior);
        return;
      }

      if (!await hasAccess()) {
        await apply({ ...prior, on: false }, prior);
        return;
      }

      if (update) {
        await apply({ ...prior }, prior);
        return;
      }

      const expectedScripts = scriptIds.filter(id =>
        id==='ink-fortress' ? prior.mode==='fortress' :
        !id.startsWith('ink-pro-') || prior.mode!=='standard');

      const [registered, enabledRulesets, dynamicRules] = await Promise.all([
        script.getRegisteredContentScripts({ ids: scriptIds }),
        dnr.getEnabledRulesets ? dnr.getEnabledRulesets() : [],
        dnr.getDynamicRules()
      ]);

      const rulesets = enabledRulesets.filter(id => PRO_RULESETS.includes(id));
      const ownedRules = dynamicRules.filter(owned);
      const dynamicInvalid = prior.dynamicRuleCount === null
        ? ownedRules.length === 0
        : ownedRules.length !== prior.dynamicRuleCount ||
          ownedRules.some(r=>r.id!==base+maxRules-1 && r.id>=base+prior.dynamicRuleCount) ||
          (prior.mode==='fortress' && ownedRules.reduce((n,r)=>n+(r.condition?.requestDomains?.length && r.action.type==='block' ? r.condition.requestDomains.length:0),0)!==prior.braveHosts);

      const invalid =
        registered.length !== expectedScripts.length ||
        expectedScripts.some(id=>!registered.some(s=>s.id===id)) ||
        registered.some(x=>x.id==='ink-fortress') !== (prior.mode==='fortress') ||
        (prior.mode==='fortress' && !prior.braveHosts) ||
        (prior.mode==='standard' && rulesets.length>0) ||
        prior.lists.some(id=>!rulesets.includes(id)) ||
        (prior.mode !== 'standard' &&
          (prior.lists.length !== PRO_RULESETS.length ||
           rulesets.length !== prior.lists.length)) ||
        dynamicInvalid;

      if (invalid) {
        await apply({ ...prior }, prior);
      }
    }).catch(e => console.warn('Shield settings', e.message));
  }

  chrome.permissions?.onRemoved?.addListener(() => reconcile());
  chrome.runtime.onInstalled.addListener(() => reconcile(true));
  chrome.runtime.onStartup?.addListener(() => reconcile());
})();