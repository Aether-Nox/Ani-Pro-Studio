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
      count: inkShield?.count || 0
    };
  };

  async function syncStaticRulesets(enablePro) {
    if (!dnr?.updateEnabledRulesets) return;
    const enabled = new Set(await dnr.getEnabledRulesets());
    const enableRulesetIds = enablePro ? PRO_RULESETS.filter(id => !enabled.has(id)) : [];
    const disableRulesetIds = enablePro ? [] : PRO_RULESETS.filter(id => enabled.has(id));
    if (enableRulesetIds.length || disableRulesetIds.length) {
      await dnr.updateEnabledRulesets({ enableRulesetIds, disableRulesetIds });
    }
  }

  async function apply(state, prior) {
    const registered = await script.getRegisteredContentScripts({ ids: scriptIds });
    const old = (await dnr.getDynamicRules()).filter(owned);
    const removeRuleIds = old.map(r => r.id), addRules = [];
    const paused = state.paused;
    const usePro = state.on && state.mode === 'pro';

    if (state.on) {
      if (!await hasAccess()) throw Error('Allow website access to enable ad blocking.');

      if (usePro) {
        const meta = await proMetadata();
        if (!meta?.totalDnrRules) throw Error('Pro rulesets not compiled yet. Run: npm run compile:shield');
        state.version = meta.version;
        state.count = meta.totalDnrRules;
      } else {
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
          priority: 100,
          action: { type: 'allowAllRequests' },
          condition: { requestDomains: paused, resourceTypes: ['main_frame'] }
        });
      }
    }

    const excludeMatches = paused.map(h => '*://*.' + h + '/*');
    const specs = state.on ? [
      {
        id: 'ink-main-shield', matches, js: ['shield/defuse.js'], runAt: 'document_start',
        world: 'MAIN', allFrames: true, persistAcrossSessions: true, excludeMatches
      },
      {
        id: 'ink-page-shield', matches, js: ['shield/page.js'], runAt: 'document_start',
        world: 'ISOLATED', allFrames: true, persistAcrossSessions: true, excludeMatches
      },
      ...(usePro ? [
        {
          id: 'ink-pro-scriptlets', matches, js: ['shield/pro/scriptlets.js'], runAt: 'document_start',
          world: 'MAIN', allFrames: true, persistAcrossSessions: true, excludeMatches
        },
        {
          id: 'ink-pro-cosmetics', matches, js: ['shield/pro/cosmetic-runner.js'], runAt: 'document_start',
          world: 'ISOLATED', allFrames: true, persistAcrossSessions: true, excludeMatches
        }
      ] : [])
    ] : [];

    await syncStaticRulesets(usePro);
    await dnr.updateDynamicRules({ removeRuleIds, addRules });
    try {
      if (registered.length) await script.unregisterContentScripts({ ids: registered.map(r => r.id) });
      if (specs.length) await script.registerContentScripts(specs);
      await chrome.storage.local.set({ inkShield: state });
    } catch (e) {
      await syncStaticRulesets(prior.on && prior.mode === 'pro');
      await dnr.updateDynamicRules({ removeRuleIds: addRules.map(r => r.id), addRules: old });
      const current = await script.getRegisteredContentScripts({ ids: scriptIds });
      if (current.length) await script.unregisterContentScripts({ ids: current.map(r => r.id) });
      if (registered.length) await script.registerContentScripts(registered);
      throw e;
    }

    if (usePro) void loadCosmetics();

    for (const t of await chrome.tabs.query({})) {
      if (!t.id) continue;
      const host = hostOf(t.url);
      if (!state.on || !host || excluded(host, paused)) {
        void chrome.tabs.sendMessage(t.id, { action: 'inkShieldStop' }).catch(() => { });
      } else if (!prior.on || prior.mode !== state.mode || excluded(host, prior.paused)) {
        const mainFiles = usePro ? ['shield/defuse.js', 'shield/pro/scriptlets.js'] : ['shield/defuse.js'];
        const isoFiles = usePro ? ['shield/page.js', 'shield/pro/cosmetic-runner.js'] : ['shield/page.js'];
        void script.executeScript({ target: { tabId: t.id, allFrames: true }, files: mainFiles, world: 'MAIN' }).catch(() => { });
        void script.executeScript({ target: { tabId: t.id, allFrames: true }, files: isoFiles, world: 'ISOLATED' }).catch(() => { });
      }
    }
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
        const css = (selectors.length ? selectors.join(',') + '{display:none!important}\n' : '') + styleRules.join('\n');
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
      else if (update || (await script.getRegisteredContentScripts({ ids: scriptIds })).length < expectedScripts) {
        await apply({ ...prior }, prior);
      }
    }).catch(e => console.warn('Shield settings', e.message));
  }

  chrome.permissions?.onRemoved?.addListener(() => reconcile());
  chrome.runtime.onInstalled.addListener(() => reconcile(true));
  chrome.runtime.onStartup?.addListener(() => reconcile());
})();