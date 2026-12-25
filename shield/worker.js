// shield/worker.js — Dual-engine controller: Standard (dynamic) & Pro (static DNR + @adguard/scriptlets)
(() => {
  if(typeof importScripts==='function')importScripts(...['policy','runtime','regional'].map(f=>chrome.runtime.getURL('shield/'+f+'.js')));
  const policy=globalThis.ShieldPolicy, fast=globalThis.Shield31;
  let indexFailure=false;
  const disabled=(state,key)=>policy?policy.exclusions(state.prefs,key):[];
  const matchList=hosts=>hosts.map(h=>'*://*.'+h+'/*');
  const matches = ['http://*/*', 'https://*/*'];
  const PRO_RULESETS = ['pro_easylist', 'pro_easyprivacy', 'pro_ublock', 'pro_annoyances'];
  const scriptIds = ['ink-player-shield', 'ink-player-bridge', 'ink-navigation', 'ink-fortress', 'ink-main-shield', 'ink-page-shield', 'ink-pro-scriptlets', 'ink-pro-cosmetics'];
  const base = 31000;
  const maxRules = 5000;
  const dnr = chrome.declarativeNetRequest, script = chrome.scripting;
  const owned = r => r.id >= base && r.id < base + maxRules;
  const hasAccess = () => chrome.permissions.contains({ origins: matches });
  const available = () => !!(dnr?.updateDynamicRules && script?.registerContentScripts);
  const hostOf = url => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) ? u.hostname : '' } catch { return '' } };
  const excluded = (host, paused) => !!host && paused.some(h => h === host || host.endsWith('.' + h));

  const PLAYER_AD_DOMAINS = [
    'proxy.cdn.yandex.net', 'an.yandex.ru', 'mc.yandex.ru', 'adfox.ru', 'adfox.net',
    'exoclick.com', 'exosrv.com', 'realsrv.com', 'exdynsrv.com', 'magsrv.com',
    'juicyads.com', 'trafficjunky.net', 'hilltopads.net', 'clickadu.com',
    'propellerads.com', 'monetag.com', 'acscdn.com', 'adsco.re', 'adspyglass.com',
    'tsyndicate.com', 'adtng.com', 'onclkds.com', 'profitablegatecpm.com',
    'highperformanceformat.com', 'effectivegatecpm.com', 'springserve.com',
    'spotxchange.com', 'fwmrm.net', 'innovid.com', 'aniview.com', 'vidazoo.com',
    'vidoomy.com', 'connatix.com', 'lkqd.net', '2mdn.net', 'adsrvr.org',
    'pubmatic.com', 'rubiconproject.com', 'openx.net', 'smartadserver.com', 'mgid.com',
    'popads.net', 'popcash.net', 'adsterra.com'
  ];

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
      prefs:policy?(()=>{try{return policy.normalize(inkShield?.prefs)}catch{return policy.normalize({legacy:true})}})():{legacy:true},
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

  async function apply(state, prior, extra={}) {
    const modern=!state.prefs.legacy;
    indexFailure=false;
    if(modern || prior.prefs.legacy!==state.prefs.legacy) cosmeticsPromise=null;
    if(fast && (state.prefs.memory!==prior.prefs.memory || !state.on || !modern)) fast.reset(state.prefs.memory);
    const off=k=>disabled(state,k);
    const noPopup=off('popup'), noNavigation=off('navigation');
    const excludedFor=(baseList,key)=>[...new Set([...baseList,...matchList(off(key))])];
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
        const data = modern ? null : await loadCosmetics();
        if (!domainsIndex.size || (data && (!Object.keys(data.byDomain).length || !Object.keys(data.procedural).length))) throw Error('Missing cosmetic filters');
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
        for (const [cond, stubPath] of [
          [{ requestDomains: ['pagead2.googlesyndication.com'], urlFilter: '/pagead/js/adsbygoogle.js' }, '/shield/noop.js'],
          [{ requestDomains: ['securepubads.g.doubleclick.net'], urlFilter: '/tag/js/gpt.js' }, '/shield/noop.js'],
          [{ requestDomains: ['imasdk.googleapis.com'], urlFilter: '/js/sdkloader/ima3.js' }, '/shield/stubs/ima3.js'],
          [{ requestDomains: ['c.amazon-adsystem.com'], urlFilter: '/aax2/apstag.js' }, '/shield/noop.js']
        ]) {
          addRule({
            priority: 2,
            action: { type: 'redirect', redirect: { extensionPath: stubPath } },
            condition: { ...cond, resourceTypes: ['script', 'xmlhttprequest'] }
          });
        }
      }

      if (state.mode === 'fortress') {
        const { hosts } = await (await fetch(chrome.runtime.getURL('shield/brave.json'))).json();
        const exceptions = [...new Set([...paused, ...state.compatible,...off("brave")])];

        for (let i = 0; i < hosts.length; i += 500) {
          const condition = { requestDomains: hosts.slice(i, i + 500), resourceTypes: ['script', 'xmlhttprequest', 'ping'] };
          if (exceptions.length) condition.excludedInitiatorDomains = exceptions;
          addRule({ priority: 1, action: { type: 'block' }, condition });
        }
        state.braveHosts=hosts.length;
      }

      if(modern){
        const pack=extra.shieldPack || (await chrome.storage.local.get('shieldPack')).shieldPack || policy.empty();
        const {hosts,allow}=policy.lists(state.prefs,pack,ShieldRegions[state.prefs.region]);
        for(const [list,type,priority] of [[hosts,'block',3],[allow,'allow',4]]){
          for(let i=0;i<list.length;i+=500)addRule({priority,action:{type},condition:{
            requestDomains:list.slice(i,i+500),resourceTypes:['script','image','sub_frame','xmlhttprequest','media','ping','websocket','other'],
            domainType:'thirdParty',...(paused.length?{excludedInitiatorDomains:paused}:{})
          }});
        }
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

      // Dynamic IDs follow the existing single ownership/rollback range. A paused
      // main frame inherits the higher-priority allowAllRequests rule below.
      const playerExclusions=[...new Set([...paused,...off('player')])];
      function playerRule(priority,condition,extensionPath){
        const action=extensionPath?{type:'redirect',redirect:{extensionPath}}:{type:'block'};
        addRule({priority,action,condition:{...condition,...(playerExclusions.length?{excludedInitiatorDomains:playerExclusions}:{})}});
      }
      const xml='/shield/stubs/vast.xml';
      const videoTypes=['media','xmlhttprequest','script','sub_frame'];
      playerRule(10003,{regexFilter:'[/?&._=-](vast[0-9]*|vmap|adtag|preroll|midroll|postroll|vpaid|adbreak|adpod|adschedule|gampad|pubads|adfox)([/?&._=-]|$)',isUrlFilterCaseSensitive:false,resourceTypes:['xmlhttprequest']},xml);
      playerRule(10003,{requestDomains:['adfox.ru','adfox.net','doubleclick.net','an.yandex.ru','yandex.ru'],regexFilter:'(/ads([/?]|$)|[.]xml([?]|$))',isUrlFilterCaseSensitive:false,resourceTypes:['xmlhttprequest']},xml);
      playerRule(10004,{requestDomains:['imasdk.googleapis.com'],resourceTypes:['script','xmlhttprequest']},'/shield/stubs/ima3.js');
      playerRule(10002,{requestDomains:PLAYER_AD_DOMAINS,resourceTypes:videoTypes});
      playerRule(10002,{requestDomains:['yastatic.net','yandex.ru'],regexFilter:'/(ads|adfox|adserver|pagead)([./_-]|$)',isUrlFilterCaseSensitive:false,resourceTypes:videoTypes});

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
    const playerExcludeMatches = excludedFor(excludeMatches, 'player');
    const specs = state.on ? [
      {
        id: 'ink-player-shield', matches, js: ['shield/player-shield.js'], runAt: 'document_start',
        world: 'MAIN', allFrames: true, matchOriginAsFallback: true, persistAcrossSessions: true, excludeMatches: playerExcludeMatches
      },
      {
        id: 'ink-player-bridge', matches, js: ['shield/player-bridge.js'], runAt: 'document_start',
        world: 'ISOLATED', allFrames: true, matchOriginAsFallback: true, persistAcrossSessions: true, excludeMatches: playerExcludeMatches
      },
      {
        id: 'ink-page-shield', matches, js: ['shield/page.js'], runAt: 'document_start',
        world: 'ISOLATED', allFrames: true, matchOriginAsFallback: true, persistAcrossSessions: true, excludeMatches
      },
      ...(state.mode === 'fortress' ? [{
        id: 'ink-fortress', matches, js: ['shield/sites.js',modern?'shield/fortress31.js':'shield/fortress.js'], runAt: 'document_start', world: 'MAIN',
        allFrames: false, persistAcrossSessions: true, excludeMatches: [...new Set([...excludeMatches, ...matchList([...state.compatible,...noPopup,...noNavigation])])]
      }] : []),
      ...(state.mode==='fortress' && noPopup.length?[{
        id:'ink-navigation',matches:matchList(noPopup),js:['shield/sites.js','shield/navigation.js'],runAt:'document_start',
        world:'MAIN',allFrames:false,persistAcrossSessions:true,excludeMatches:[...new Set([...excludeMatches,...matchList([...state.compatible,...noNavigation])])]
      }]:[]),
      {
        id: 'ink-main-shield', matches, js: ['shield/defuse.js'], runAt: 'document_start',
        world: 'MAIN', allFrames: false, persistAcrossSessions: true, excludeMatches:excludedFor(excludeMatches,'popup')
      },
      ...(usePro ? [
        {
          id: 'ink-pro-scriptlets', matches: [...domainsIndex].map(h => '*://*.' + h + '/*'), js: [modern?'shield/indexed.js':'shield/pro/scriptlets.js'], runAt: 'document_start',
          world: 'MAIN', allFrames: true, matchOriginAsFallback: true, persistAcrossSessions: true, excludeMatches:excludedFor(excludeMatches,'scriptlets')
        },
        {
          id: 'ink-pro-cosmetics', matches, js: ['shield/pro/cosmetic-runner.js'], runAt: 'document_start',
          world: 'ISOLATED', allFrames: true, matchOriginAsFallback: true, persistAcrossSessions: true, excludeMatches
        }
      ] : [])
    ] : [];

    try {
      try { await syncStaticRulesets(state.lists); }
      catch (err) {
        if (!usePro) throw err;
        const fallback = await apply({ ...state, mode: 'standard' }, prior,extra);
        fallback.health = 'Standard fallback · Pro lists could not be enabled';
        await chrome.storage.local.set({ inkShield: fallback });
        return fallback;
      }
      // Leave unchanged rules installed and replace only changed IDs atomically.
      const previousRules=new Map(old.map(r=>[r.id,r]));
      const changed=addRules.filter(r=>JSON.stringify(r)!==JSON.stringify(previousRules.get(r.id)));
      const unchanged=new Set(addRules.filter(r=>!changed.includes(r)).map(r=>r.id));
      const removed=removeRuleIds.filter(id=>!unchanged.has(id));
      if(removed.length||changed.length)await dnr.updateDynamicRules({removeRuleIds:removed,addRules:changed});
      const sameSpec=(a,b)=>a && b && ['id','runAt','world','allFrames','matchOriginAsFallback','persistAcrossSessions','js','matches','excludeMatches'].every(k=>
        JSON.stringify(a[k]??(k==='excludeMatches'?[]:k==='matchOriginAsFallback'?false:undefined))===JSON.stringify(b[k]??(k==='excludeMatches'?[]:k==='matchOriginAsFallback'?false:undefined)));
      // Register MAIN-world scripts together whenever any changes.
      const reorder=specs.some(b=>b.world==='MAIN'&&!sameSpec(registered.find(a=>a.id===b.id),b)) ||
        registered.some(a=>a.world==='MAIN'&&!specs.some(b=>a.id===b.id));
      const modified=specs.filter(b=>reorder&&b.world==="MAIN"||!sameSpec(registered.find(a=>a.id===b.id),b));
      const remove=registered.filter(a=>reorder&&a.world==="MAIN"||!sameSpec(a,specs.find(b=>b.id===a.id)));
      if(remove.length)await script.unregisterContentScripts({ids:remove.map(r=>r.id)});
      if(modified.length)await script.registerContentScripts(modified);
      state.dynamicRuleCount = addRules.length;
      await chrome.storage.local.set({ inkShield: state,...extra });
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

    if(!state.on && policy)await clearTemporary().catch(()=>{});
    gestures.clear(); children.clear(); recoveries.clear();
    if (usePro && !modern) void loadCosmetics();
    if(usePro && modern && state.prefs.memory==='performance')void Promise.allSettled(['youtube.com','google.com','reddit.com','webtoons.com'].map(h=>fast.read(h,'performance')));

    const tabs = (await chrome.tabs.query({})).filter(t => t.id && !t.discarded);
    // Finish each tab's cleanup before injecting its replacement. Bound startup work on large sessions.
    async function refresh(t) {
      const host = hostOf(t.url);
      const skip = !state.on || !host || excluded(host, paused);
      if(host)await chrome.tabs.sendMessage(t.id,{action:'inkPlayerRefresh'}).catch(()=>{});

      const switching =
        prior.prefs.legacy!==state.prefs.legacy || prior.prefs.classic!==state.prefs.classic || prior.prefs.memory!==state.prefs.memory ||
        policy?.names.some(k=>excluded(host,disabled(prior,k))!==excluded(host,off(k))) ||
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
        const topMainFiles = excluded(host,noPopup)?[]:['shield/defuse.js'];

        if (strict(state, host)) {
          topMainFiles.unshift('shield/sites.js',!modern?'shield/fortress.js':excluded(host,noPopup)?'shield/navigation.js':'shield/fortress31.js');
        }

        const isoFiles = usePro
          ? ['shield/page.js', 'shield/pro/cosmetic-runner.js']
          : ['shield/page.js'];
        if (!excluded(host, off('player'))) isoFiles.push('shield/player-bridge.js');

        // Register isolated-world stop listeners first across all frames.
        await script.executeScript({
          target: { tabId: t.id, allFrames: true },
          files: isoFiles,
          world: 'ISOLATED',
          injectImmediately: true
        }).catch(() => { });

        if (!excluded(host, off('player'))) {
          await script.executeScript({
            target: { tabId: t.id, allFrames: true },
            files: ['shield/player-shield.js'],
            world: 'MAIN',
            injectImmediately: true
          }).catch(() => { });
        }

        if (usePro && !excluded(host,off('scriptlets')) && covered(host, domainsIndex)) {
          await script.executeScript({
            target: { tabId: t.id, allFrames: true },
            files: [modern?'shield/indexed.js':'shield/pro/scriptlets.js'],
            world: 'MAIN',
            injectImmediately: true
          }).catch(() => { });
        }

        if (topMainFiles.length) {
          await script.executeScript({
            target: { tabId: t.id },
            files: topMainFiles,
            world: 'MAIN',
            injectImmediately: true
          }).catch(() => { });
        }
      }
    }
    for (let i = 0; i < tabs.length; i += 6) await Promise.allSettled(tabs.slice(i, i + 6).map(refresh));
    return state;
  }

  // Ephemeral correlation only. Never persist browsing URLs or act on a page-supplied tab ID.
  const gestures = new Map(), children = new Map(), recoveries = new Map();
  const strict = (state, h) => state.on && state.mode === 'fortress' && h &&
    !excluded(h, state.paused) && !excluded(h, state.compatible) && !excluded(h,disabled(state,'navigation'));
  const recent = (item, ms = 8000) => item && Date.now() - item.at < ms;
  function remember(map, id, data) {
    for (const [key, r] of map) if (!recent(r, 60000)) map.delete(key);
    if (map.size >= 128) map.delete(map.keys().next().value);
    map.set(id, { ...data, at: Date.now() });
  }
  function pair(id, g) {
    if (!recent(g) || !g.childMatch || !g.swap || g.swap === g.site) return;
    remember(recoveries, id, { site: g.site, other: g.swap, hops: g.hops || 1 });
  }
  chrome.webNavigation?.onCreatedNavigationTarget?.addListener(async details=>{
    if(!(details.sourceFrameId>0)||details.tabId<0||details.tabId===details.sourceTabId)return;
    const ad=url=>{
      try{
        const u=new URL(url);
        const h=u.hostname.toLowerCase();
        return PLAYER_AD_DOMAINS.some(d=>h===d||h.endsWith('.'+d))||
          /(?:^|\.)(?:doubleclick\.net|googlesyndication\.com)$/i.test(h)||
          /(?:^|[./_-])(?:popunder|adclick|clickunder|adredirect|adsterra|popads|go2offer)(?:[./_-]|$)/i.test(h+u.pathname);
      }catch{return false}
    };
    const blank=details.url==='about:blank';
    if(!blank&&!ad(details.url))return;
    try{
      // Allow blank targets used by sign-in to commit their real destination first.
      if(blank)await new Promise(resolve=>setTimeout(resolve,350));
      const [state,source,target]=await Promise.all([read(),chrome.tabs.get(details.sourceTabId),chrome.tabs.get(details.tabId)]);
      const host=hostOf(source.url);
      if(!state.on||!host||temporaryTabs.has(details.sourceTabId)||excluded(host,[...state.paused,...disabled(state,'popup'),...disabled(state,'player')]))return;
      if(!await hasAccess())return;
      const actual=target.pendingUrl||target.url||details.url;
      if(ad(actual)||(blank&&actual==='about:blank'&&!target.active))await chrome.tabs.remove(details.tabId);
    }catch{/* Tab closed or host permission revoked. */}
  });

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
  async function dashboard(state, id, background=false) {
    const tab = id && await chrome.tabs.get(id).catch(() => null);
    const host = hostOf(tab?.url), r = recoveries.get(id);
    if ((!background && !tab?.active) || !host || !state.on) return {};
    const out = { hops: recent(r, 60000) ? r.hops : 0, compatible: excluded(host, state.compatible), canRestore: !!(recent(r, 60000) && r.other === host && strict(state, r.site)) };
    if (excluded(host, state.paused)) return out;
    const target = { tabId: id };
    try {
      const [a, b] = await Promise.all([
        script.executeScript({ target, world: 'MAIN', func: () => { const s = window.__inkFortress?.stats; return [window.__inkBlockedPopups || 0, s?.popups || 0, s?.redirects || 0, s?.recovered || 0] } }),
        script.executeScript({ target, world: 'ISOLATED', func: () => [globalThis.__inkOverlayCount || 0,Math.round((performance.memory?.usedJSHeapSize||0)/1048576),globalThis.__inkEvents32||[]] })
      ]);
      const count = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;
      const [baseCount, extraCount, redirects, recovered] = (a?.[0]?.result || []).map(count);
      Object.assign(out, { popups: baseCount + extraCount, redirects, recovered, overlays: count(b?.[0]?.result?.[0]??b?.[0]?.result),events:b?.[0]?.result?.[2]||[],heap:count(b?.[0]?.result?.[1]) });
    } catch { }
    try {
      const matches = await dnr.getMatchedRules({ tabId: id });
      out.matches = matches.rulesMatchedInfo.length;
      out.ads=matches.rulesMatchedInfo.filter(r=>r.rule?.rulesetId==='pro_easylist').length;
      out.trackers=matches.rulesMatchedInfo.filter(r=>r.rule?.rulesetId==='pro_easyprivacy').length;
      out.reasons=[...new Set(matches.rulesMatchedInfo.map(x=>x.rule?.rulesetId&&x.rule.rulesetId+' #'+x.rule.ruleId).filter(Boolean))].slice(0,6);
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

    // Only a Boolean leaves the worker. Local and session storage stay TRUSTED_CONTEXTS.
    if(m?.action==='inkPlayerStatus' && s.tab?.id){
      const host=hostOf(s.tab.url)||hostOf(s.tab.pendingUrl)||hostOf(s.origin);
      const frame=hostOf(s.url)||hostOf(s.origin);
      if(!host){reply(false);return}
      Promise.all([read(),hasAccess(),dnr.getSessionRules()]).then(([state,access,rules])=>{
        const temporary=rules.some(r=>r.id===tempId(s.tab.id)&&r.condition.initiatorDomains?.includes(host));
        const muted=[...state.paused,...disabled(state,'player')];
        reply(Boolean(state.on&&access&&!temporary&&!excluded(host,muted)&&!excluded(frame,muted)));
      }).catch(()=>reply(false));
      return true;
    }
    if(m?.action==='shieldPageConfig' && s.tab?.id){
      const pageHost=hostOf(s.tab.url)||hostOf(s.url);
      const frameHost=hostOf(s.url)||pageHost;
      Promise.all([read(),dnr.getSessionRules()]).then(([st,rules])=>{
        const temporary=rules.some(r=>r.id===tempId(s.tab.id)&&r.condition.initiatorDomains?.includes(pageHost));
        if(temporary)temporaryTabs.add(s.tab.id);
        const cosmeticOff=disabled(st,'cosmetic');
        const isMuted=!st.on||excluded(pageHost,st.paused)||excluded(frameHost,st.paused)||excluded(pageHost,cosmeticOff)||excluded(frameHost,cosmeticOff);
        reply({adaptive:!st.prefs.classic&&!st.prefs.legacy,memory:st.prefs.memory,legacy:st.prefs.legacy,muted:isMuted,temporary});
      }).catch(()=>reply({}));
      return true;
    }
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
    // Serve hostname-specific cosmetic CSS rules for Pro mode from worker memory (top frame + player subframes)
    if (m?.action === 'inkProCosmetics' && s.tab?.id && typeof m.host === 'string') {
      (async () => {
        const st = await read();
        const tabHost = hostOf(s.tab.url);
        if (!st.on || st.mode === 'standard' || excluded(m.host, st.paused) || excluded(tabHost, st.paused)) return { css: '', procedural: [] };
        const cosmeticMuted = excluded(m.host, disabled(st, 'cosmetic')) || excluded(tabHost, disabled(st, 'cosmetic'));
        const procMuted = excluded(m.host, disabled(st, 'procedural')) || excluded(tabHost, disabled(st, 'procedural'));
        if(!st.prefs.legacy){
          const selectors=[],styles=[],proc=[];
          const labels=m.host.toLowerCase().split('.');
          try{
            for(let i=0;i<labels.length-1;i++){
              const [c,sRules,p]=await fast.read(labels.slice(i).join('.'),st.prefs.memory);
              selectors.push(...c);styles.push(...sRules);proc.push(...p);
            }
            return {css:cosmeticMuted?'':selectors.map(q=>q+'{display:none!important}').join('\n')+styles.join('\n'),
              procedural:procMuted?[]:proc};
          }catch{indexFailure=true;fast.reset(st.prefs.memory)}
        }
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
        return { css:cosmeticMuted?'':css, procedural:procMuted?[]:procRules };
      })().then(reply, () => reply({ css: '', procedural: [] }));
      return true;
    }

    if(m?.action==='openShieldCenter' && s.url===chrome.runtime.getURL('popup.html')){
      // Keep the options URL exact so existing settings and vault checks still apply.
      (async()=>{
        const target=await chrome.tabs.create({url:'about:blank',active:false});
        const key='openShield:'+target.id;
        try{
          await chrome.storage.session.set({[key]:{source:m.tabId||0,at:Date.now()}});
          await chrome.tabs.update(target.id,{url:chrome.runtime.getURL('options18.html'),active:true});
          reply({ok:true});
        }catch(err){await chrome.storage.session.remove(key);throw err}
      })().catch(()=>reply({error:'Could not open Shield settings.'}));
      return true;
    }
    if(policy && m?.action==='shieldCenter' && s.url?.split('?')[0]===chrome.runtime.getURL('shield/control.html')){
      change(()=>control(m)).then(reply,e=>reply({error:e.message}));return true;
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

  const temporaryTabs=new Set();
  const tempId=id=>base+maxRules+id;
  async function control(m){
    const prior=await read();
    let {shieldPack:pack=policy.empty(),previousPack,packHistory:history=[],lastChecked=0}=await chrome.storage.local.get(['shieldPack','previousPack','packHistory','lastChecked']);
    let prefs=prior.prefs,extra={},state=prior;
    const tab=Number.isInteger(m.tabId)?await chrome.tabs.get(m.tabId).catch(()=>null):null;
    const host=hostOf(tab?.url);
    if(m.op==='save'){
      prefs=policy.normalize(m.prefs);
      if(prefs.pin!==prior.prefs.pin){
        pack=policy.empty();extra={shieldPack:pack,previousPack:null,lastChecked:0};previousPack=null;lastChecked=0;
      }
    }else if(m.op==='temporary'){
      if(!host||host!==m.host||!prior.on||prefs.legacy)throw Error('Open the dashboard from an active website.');
      const id=tempId(tab.id);
      await dnr.updateSessionRules({removeRuleIds:[id],addRules:m.clear?[]:[{
        id,priority:2147483646,action:{type:'allow'},condition:{tabIds:[tab.id],initiatorDomains:[host],
        resourceTypes:['script','image','sub_frame','xmlhttprequest','media','ping','websocket','other']}
      }]});
      if(m.clear)temporaryTabs.delete(tab.id);else temporaryTabs.add(tab.id);
      await chrome.tabs.sendMessage(tab.id,{action:'shieldTemporary',enabled:!m.clear}).catch(()=>{});
    }else if(m.op==='update'||m.op==='rollback'){
      if(prefs.legacy)throw Error('Select Shield 3.1 first.');
      if(m.op==='update'&&!prefs.feed)throw Error('Configure a trusted update source first.');
      const next=m.op==='rollback'?previousPack:await fast.update(prefs,pack);
      if(!next)throw Error('No previous version.');
      previousPack=pack;pack=next;lastChecked=Date.now();
      history=[{version:pack.version,at:lastChecked,op:m.op},...history].slice(0,10);
      extra={shieldPack:pack,previousPack,packHistory:history,lastChecked};
    }
    if(['save','update','rollback'].includes(m.op)){
      state=await apply({...prior,prefs},prior,extra);
      if(!state.on||prefs.legacy)await clearTemporary();
    }
    if(m.automatic)return {};
    const rules=await dnr.getSessionRules().catch(()=>[]);
    const d=await dashboard(state,m.tabId,true);
    return {message:m.op==="status"?"Settings loaded":"Settings applied",prefs,host,mode:state.on?state.mode:'Off',stats:d,health:state.health,version:pack.version,history,
      filters:state.count,canRollback:!!previousPack,temporary:rules.some(r=>r.id===tempId(m.tabId)&&r.condition.initiatorDomains?.includes(host)),cache:fast.info(),native:prefs.legacy?'Browser DNR + original filters':indexFailure?'Index unavailable · original filters':'Browser DNR + Rust WebAssembly'};
  }
  async function clearTemporary(id){
    if(!dnr?.getSessionRules)return;
    const rules=await dnr.getSessionRules();
    const removeRuleIds=rules.filter(r=>r.condition?.tabIds?.length===1 && r.id===tempId(r.condition.tabIds[0]) && (id===undefined||r.id===tempId(id))).map(r=>r.id);
    if(removeRuleIds.length)await dnr.updateSessionRules({removeRuleIds});
  }
  chrome.tabs.onRemoved?.addListener(id=>{if(policy && temporaryTabs.delete(id))void clearTemporary(id).catch(()=>{})});
  async function checkUpdates(){
    const {prefs,on}=await read();
    if(!policy||!on||prefs.legacy||!prefs.auto||!prefs.feed||!await hasAccess())return;
    const {lastChecked=0}=await chrome.storage.local.get('lastChecked');
    if(Date.now()-lastChecked<86400000)return;
    await control({op:'update',automatic:true});
  }
  if(policy)chrome.runtime.onStartup?.addListener(()=>change(checkUpdates).catch(()=>{}));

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
        id==='ink-navigation' ? prior.mode==='fortress' && disabled(prior,'popup').length>0 :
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
          (prior.mode==='fortress' && ownedRules.reduce((n,r)=>n+(r.condition?.requestDomains?.length && r.priority===1 && r.action.type==='block' ? r.condition.requestDomains.length:0),0)!==prior.braveHosts);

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