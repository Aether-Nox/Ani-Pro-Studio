// shield/worker.js — Dual-engine controller: Standard (dynamic) & Pro (static DNR + @adguard/scriptlets)
(() => {
  const matches = ['http://*/*', 'https://*/*'];
  const PRO_RULESETS = ['pro_easylist', 'pro_easyprivacy', 'pro_ublock', 'pro_annoyances'];
  const scriptIds = ['ink-main-shield', 'ink-page-shield', 'ink-pro-scriptlets', 'ink-pro-cosmetics'];
  const base = 31000;
  const maxRules = 5000;
  const dnr = chrome.declarativeNetRequest, script = chrome.scripting;
  const owned = r => r.id >= base && r.id < base + maxRules;
  const hasAccess = () => chrome.permissions.contains({ origins: matches });
  const available = () => !!(dnr?.updateDynamicRules && script?.registerContentScripts);
  const hostOf = url => /^https?:\/\//.test(url || '') ? new URL(url).hostname : '';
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
      mode: inkShield?.mode === 'pro' ? 'pro' : 'standard',
      paused: inkShield?.paused || [],
      version: inkShield?.version || '',
      count: inkShield?.count || 0,
      health: inkShield?.health || '', lists: inkShield?.lists || []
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
    let usePro = state.on && state.mode === 'pro';
    let domainsIndex;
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

      if (!usePro) {
        const { version, domains } = await (await fetch(chrome.runtime.getURL('shield/domains.json'))).json();
        state.version = version;
        state.count = domains.length;

        const subTypes = ['script', 'image', 'sub_frame', 'xmlhttprequest', 'media', 'ping', 'websocket', 'other'];
        const addRule = (rule) => addRules.push({ id: base + addRules.length, ...rule });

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

        for (const urlFilter of ['/popunder', '/popads', '/adserver/', '/pagead/', '/doubleclick/', '/adsystem/']) {
          addRule({
            priority: 1,
            action: { type: 'block' },
            condition: { urlFilter, resourceTypes: ['script', 'sub_frame', 'xmlhttprequest'] }
          });
        }

        const baitRules = [
          { requestDomains: ['pagead2.googlesyndication.com'], urlFilter: '/pagead/js/adsbygoogle.js' },
          { requestDomains: ['securepubads.g.doubleclick.net'], urlFilter: '/tag/js/gpt.js' },
          { requestDomains: ['imasdk.googleapis.com'], urlFilter: '/js/sdkloader/ima3.js' },
          { requestDomains: ['c.amazon-adsystem.com'], urlFilter: '/aax2/apstag.js' },
          { urlFilter: '/ads.js^' },
          { urlFilter: '/advert.js^' },
          { urlFilter: '/adframe.js^' },
          { urlFilter: '/prebid.js^' },
          { urlFilter: '/fuckadblock' },
          { urlFilter: '/blockadblock' }
        ];
        for (const cond of baitRules) {
          addRule({
            priority: 2,
            action: { type: 'redirect', redirect: { extensionPath: '/shield/noop.js' } },
            condition: { ...cond, resourceTypes: ['script', 'xmlhttprequest'] }
          });
        }
      }

      // Per-site pause works identically in both Standard and Pro modes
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
        id: 'ink-main-shield', matches, js: ['shield/defuse.js'], runAt: 'document_start',
        world: 'MAIN', allFrames: false, persistAcrossSessions: true, excludeMatches
      },
      {
        id: 'ink-page-shield', matches, js: ['shield/page.js'], runAt: 'document_start',
        world: 'ISOLATED', allFrames: false, persistAcrossSessions: true, excludeMatches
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
      await chrome.storage.local.set({ inkShield: state });
    } catch (e) {
      await syncStaticRulesets(previous);
      await dnr.updateDynamicRules({ removeRuleIds: addRules.map(r => r.id), addRules: old });
      const current = await script.getRegisteredContentScripts({ ids: scriptIds });
      if (current.length) await script.unregisterContentScripts({ ids: current.map(r => r.id) });
      if (registered.length) await script.registerContentScripts(registered);
      throw e;
    }

    if (usePro) void loadCosmetics();

    const tabs = (await chrome.tabs.query({})).filter(t => t.id && !t.discarded);
    // Finish each tab's cleanup before injecting its replacement. Bound startup work on large sessions.
    async function refresh(t) {
      const host = hostOf(t.url);
      const skip = !state.on || !host || excluded(host, paused);
      const switching = prior.mode !== state.mode;
      if (skip || switching) {
        await chrome.tabs.sendMessage(t.id, { action: 'inkShieldStop' }).catch(() => {});
        if (prior.on && host) await script.executeScript({
          target: { tabId: t.id }, world: 'MAIN',
          func: () => { if (typeof window.__inkShieldRestore === 'function') window.__inkShieldRestore(); }
        }).catch(() => {});
      }
      if (!skip && (!prior.on || switching || excluded(host, prior.paused))) {
        const mainFiles = ['shield/defuse.js'];
        if (usePro && covered(host, domainsIndex)) mainFiles.push('shield/pro/scriptlets.js');
        const isoFiles = usePro ? ['shield/page.js', 'shield/pro/cosmetic-runner.js'] : ['shield/page.js'];
        await Promise.allSettled([
          script.executeScript({ target: { tabId: t.id }, files: mainFiles, world: 'MAIN', injectImmediately: true }),
          script.executeScript({ target: { tabId: t.id }, files: isoFiles, world: 'ISOLATED', injectImmediately: true })
        ]);
      }
    }
    for (let i = 0; i < tabs.length; i += 6) await Promise.allSettled(tabs.slice(i, i+6).map(refresh));
    return state;
  }

  let queue = Promise.resolve();
  function change(task) {
    const pending = queue.then(task);
    queue = pending.catch(() => { });
    return pending;
  }

  chrome.runtime.onMessage.addListener((m, s, reply) => {
    if (s.id !== chrome.runtime.id) return;

    // Serve hostname-specific cosmetic CSS rules for Pro mode from worker memory
    if (m?.action === 'inkProCosmetics' && s.tab?.id && typeof m.host === 'string') {
      (async () => {
        const st = await read();
        if (!st.on || st.mode !== 'pro' || excluded(m.host, st.paused)) return { css: '', procedural: [] };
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
      if (m.op === 'status') return { ...state, on: state.on && await hasAccess(), proReady };
      if (m.op === 'toggle') state.on = m.on === true;
      else if (m.op === 'mode') {
        state.mode = m.mode === 'pro' ? 'pro' : 'standard';
        if (m.enable === true) state.on = true;
      } else if (m.op === 'pause') {
        const tab = await chrome.tabs.get(m.tabId);
        const host = hostOf(tab.url);
        if (!host || host !== m.host || !state.on || !tab.active || !/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(host)) {
          throw Error('Open this menu on the website again.');
        }
        state.paused = excluded(host, prior.paused)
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
      if (!prior.on) return;
      const expectedScripts = prior.mode === 'pro' ? 4 : 2;
      if (!await hasAccess()) await apply({ ...prior, on: false }, prior);
      else if (update || (await script.getRegisteredContentScripts({ ids: scriptIds })).length !== expectedScripts || (prior.mode === 'pro' && (prior.lists.length !== 4 || (await dnr.getEnabledRulesets()).length !== prior.lists.length)) || (prior.mode === 'standard' && !(await dnr.getDynamicRules()).some(owned))) {
        await apply({ ...prior }, prior);
      }
    }).catch(e => console.warn('Shield settings', e.message));
  }

  chrome.permissions?.onRemoved?.addListener(() => reconcile());
  chrome.runtime.onInstalled.addListener(() => reconcile(true));
  chrome.runtime.onStartup?.addListener(() => reconcile());
})();