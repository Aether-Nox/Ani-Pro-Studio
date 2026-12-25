'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

function createWorkerHarness(initialStorage = {}, hasHostPermission = true) {
  let permission = hasHostPermission;
  const storage = { ...initialStorage };
  const dynamicRules = new Map();
  const enabledRulesets = new Set();
  const registeredScripts = new Map();
  const executedScripts = [];
  const tabMessages = [];
  const events={};
  let messageListener, permRemovedListener, installedListener, startupListener;

  const tabs = [
    { id: 1, active: true, url: 'https://reader.example/chapter/1' },
    { id: 2, active: false, url: 'https://news.example/article' }
  ];

  const chrome = {
    runtime: {
      id: 'ext-test-id',
      getURL: (p) => 'chrome-extension://ext-test-id/' + p.replace(/^\//, ''),
      onMessage: { addListener: (fn) => { messageListener = fn; } },
      onInstalled: { addListener: (fn) => { installedListener = fn; } },
      onStartup: { addListener: (fn) => { startupListener = fn; } }
    },
    permissions: {
      contains: async () => permission,
      onRemoved: { addListener: (fn) => { permRemovedListener = fn; } }
    },
    storage: {
      local: {
        get: async (k) => (typeof k === 'string' ? { [k]: storage[k] } : { ...storage }),
        set: async (obj) => Object.assign(storage, obj)
      }
    },
    declarativeNetRequest: {
      getDynamicRules: async () => [...dynamicRules.values()],
      updateDynamicRules: async ({ removeRuleIds = [], addRules = [] }) => {
        for (const id of removeRuleIds) dynamicRules.delete(id);
        for (const r of addRules) {
          assert.ok(Number.isInteger(r.id) && r.id > 0, 'Invalid DNR rule id: ' + r.id);
          assert.ok(!dynamicRules.has(r.id), 'Duplicate DNR rule id: ' + r.id);
          dynamicRules.set(r.id, r);
        }
      },
      getEnabledRulesets: async () => [...enabledRulesets],
      updateEnabledRulesets: async ({ enableRulesetIds = [], disableRulesetIds = [] }) => {
        for (const id of disableRulesetIds) enabledRulesets.delete(id);
        for (const id of enableRulesetIds) enabledRulesets.add(id);
      }
    },
    scripting: {
      getRegisteredContentScripts: async ({ ids } = {}) =>
        ids ? ids.map(id => registeredScripts.get(id)).filter(Boolean) : [...registeredScripts.values()],
      registerContentScripts: async (specs) => {
        for (const s of specs) registeredScripts.set(s.id, s);
      },
      unregisterContentScripts: async ({ ids }) => {
        for (const id of ids) registeredScripts.delete(id);
      },
      executeScript: async (call) => { executedScripts.push(call); }
    },
    tabs: {
      onCreated:{addListener:f=>events.created=f},onUpdated:{addListener:f=>events.updated=f},onRemoved:{addListener:f=>events.removed=f},
      goBack:async id=>{events.back=id},
      query: async () => tabs,
      get: async (id) => tabs.find(t => t.id === id),
      sendMessage: async (id, msg) => { tabMessages.push([id, msg]); }
    }
  };

  const fetchMock = async (url) => {
    const rel = url.replace('chrome-extension://ext-test-id/', '');
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) return { ok: false, status: 404 };
    const text = fs.readFileSync(full, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text), text: async () => text };
  };

  const ctx = vm.createContext({ chrome, fetch: fetchMock, URL, console, Promise, Set, Map });
  vm.runInContext(read('shield/worker.js'), ctx);

  const sendPopup = (payload) => new Promise((resolve) => {
    const handled = messageListener(
      { action: 'inkShield', ...payload },
      { id: 'ext-test-id', url: 'chrome-extension://ext-test-id/popup.html' },
      resolve
    );
    assert.equal(handled, true);
  });

  const sendTab = (payload, tabId = 1) => new Promise((resolve) => {
    const handled = messageListener(
      payload,
      { id: 'ext-test-id', tab: { id: tabId }, url: tabs[0].url },
      resolve
    );
    assert.equal(handled, true);
  });

  return {
    events,tabs,chrome, sendPopup, sendTab, dynamicRules, enabledRulesets, registeredScripts,
    executedScripts, tabMessages, storage,
    setPermission: (v) => { permission = v; },
    triggerPermRemoved: () => permRemovedListener(),
    triggerInstalled: () => installedListener(),
    triggerStartup: () => startupListener(),
    rawMessage: (msg, sender) => messageListener(msg, sender, () => assert.fail('Unauthorized sender received reply'))
  };
}

test('Shield worker: rejects untrusted senders and unknown actions', () => {
  const h = createWorkerHarness();
  assert.equal(h.rawMessage({ action: 'inkShield', op: 'status' }, { id: 'foreign', url: 'chrome-extension://ext-test-id/popup.html' }), undefined);
  assert.equal(h.rawMessage({ action: 'inkShield', op: 'toggle', on: true }, { id: 'ext-test-id', url: 'https://evil.test/' }), undefined);
});

test('Shield worker: Standard mode loads dynamic rules, bait redirects, pause/resume & full teardown', async () => {
  const h = createWorkerHarness();
  const initial = await h.sendPopup({ op: 'status' });
  assert.equal(initial.state.on, false);
  assert.equal(initial.state.mode, 'standard');

  const enabled = await h.sendPopup({ op: 'toggle', on: true });
  assert.equal(enabled.state.on, true);
  assert.equal(enabled.state.mode, 'standard');
  assert.equal(h.enabledRulesets.size, 0);
  assert.ok(h.dynamicRules.size > 150, 'Expected EasyList + major servers + path + bait rules');

  // Verify bait redirects have higher priority than block rules
  const redirects = [...h.dynamicRules.values()].filter(r => r.action.type === 'redirect');
  assert.ok(redirects.length >= 10);
  const priority2 = redirects.filter(r => r.priority === 2);
  assert.ok(priority2.length >= 10);
  assert.ok(priority2.filter(r => r.action.redirect.extensionPath === '/shield/noop.js').length >= 9);
  assert.ok(priority2.some(r => r.action.redirect.extensionPath === '/shield/stubs/ima3.js'));
  assert.deepEqual(redirects.filter(r => r.priority !== 2).map(r => [r.priority, r.action.redirect.extensionPath]), [
    [10003, '/shield/stubs/vast.xml'], [10003, '/shield/stubs/vast.xml'], [10004, '/shield/stubs/ima3.js']
  ]);

  // Verify MAIN and ISOLATED scripts registered cleanly (top-frame defuser + all-frames page/player guards)
  assert.deepEqual(
    [...h.registeredScripts.keys()].sort(),
    ['ink-main-shield', 'ink-page-shield', 'ink-player-bridge', 'ink-player-shield']
  );
  assert.equal(h.registeredScripts.get('ink-main-shield').world, 'MAIN');
  assert.equal(h.registeredScripts.get('ink-main-shield').allFrames, false);
  assert.equal(h.registeredScripts.get('ink-page-shield').world, 'ISOLATED');
  assert.equal(h.registeredScripts.get('ink-page-shield').allFrames, true);
  assert.equal(h.registeredScripts.get('ink-player-shield').world, 'MAIN');
  assert.equal(h.registeredScripts.get('ink-player-shield').allFrames, true);
  assert.equal(h.registeredScripts.get('ink-player-bridge').world, 'ISOLATED');
  assert.equal(h.registeredScripts.get('ink-player-bridge').allFrames, true);

  // Pause on active host adds high priority allowAllRequests and excludes host from content scripts
  const paused = await h.sendPopup({ op: 'pause', host: 'reader.example', tabId: 1 });
  assert.deepEqual([...paused.state.paused], ['reader.example']);
  const allowRule = [...h.dynamicRules.values()].find(r => r.action.type === 'allowAllRequests');
  assert.equal(allowRule.priority, 2147483647);
  assert.deepEqual([...allowRule.condition.requestDomains], ['reader.example']);
  assert.deepEqual([...h.registeredScripts.get('ink-page-shield').excludeMatches], ['*://*.reader.example/*']);

  // Turn off removes all dynamic rules and scripts
  const off = await h.sendPopup({ op: 'toggle', on: false });
  assert.equal(off.state.on, false);
  assert.equal(h.dynamicRules.size, 0);
  assert.equal(h.registeredScripts.size, 0);
});

test('Shield worker: Pro mode activates all 4 static rulesets, shared dynamic rules, 6 scripts & cosmetics', async () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'shield/pro/meta.json')), 'Run npm run compile:shield first');
  const h = createWorkerHarness();

  const pro = await h.sendPopup({ op: 'mode', mode: 'pro', enable: true });
  assert.equal(pro.state.on, true);
  assert.equal(pro.state.mode, 'pro');
  assert.ok(pro.state.count > 100000);
  assert.deepEqual(
    [...h.registeredScripts.keys()].sort(),
    ['ink-main-shield', 'ink-page-shield', 'ink-player-bridge', 'ink-player-shield', 'ink-pro-cosmetics', 'ink-pro-scriptlets']
  );
  assert.equal(h.dynamicRules.size, 17, 'Pro must keep 12 path rules plus five dedicated player rules');
  assert.deepEqual(
    [...h.registeredScripts.keys()].sort(),
    ['ink-main-shield', 'ink-page-shield', 'ink-player-bridge', 'ink-player-shield', 'ink-pro-cosmetics', 'ink-pro-scriptlets']
  );
  assert.equal(h.registeredScripts.get('ink-pro-scriptlets').world, 'MAIN');
  assert.equal(h.registeredScripts.get('ink-pro-cosmetics').world, 'ISOLATED');

  // Test hostname cosmetic + procedural lookup (including subdomain inheritance)
  const cosmeticsData = JSON.parse(read('shield/pro/cosmetics.json'));
  const sampleDomain = Object.keys(cosmeticsData.byDomain)[0];
  const res = await h.sendTab({ action: 'inkProCosmetics', host: 'sub.' + sampleDomain });
  assert.ok(res.css.includes('{display:none!important}'));
  assert.ok(Array.isArray(res.procedural));

  // Switching back to Standard disables all static rulesets cleanly
  const back = await h.sendPopup({ op: 'mode', mode: 'standard', enable: true });
  assert.equal(back.state.mode, 'standard');
  assert.equal(h.enabledRulesets.size, 0);
  assert.ok(h.dynamicRules.size > 150);
  assert.deepEqual([...h.registeredScripts.keys()].sort(),
    ['ink-main-shield','ink-page-shield','ink-player-bridge','ink-player-shield']);

  // Permission revocation automatically disables shield
  h.setPermission(false);
  h.triggerPermRemoved();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(h.storage.inkShield.on, false);
  assert.equal(h.dynamicRules.size, 0);
  assert.equal(h.registeredScripts.size, 0);
});

test('Shield defuse.js & noop.js: spoof anti-adblock globals and block popunders safely', () => {
  let clickCb = null;
  let now = 1000;
  let realOpened = [];

  class MockElement {
    constructor(tag, text = '', hasImg = false) {
      this.tagName = tag;
      this.textContent = text;
      this._hasImg = hasImg;
    }
    closest(sel) {
      if (this.tagName === 'A' && sel.includes('a[href]')) return this;
      if (this.tagName === 'BUTTON' && sel.includes('button')) return this;
      return null;
    }
    querySelector(sel) { return this._hasImg && sel.includes('img') ? {} : null; }
  }

  const ctx = vm.createContext({
    URL,
    Element: MockElement,
    location: { href: 'https://manga.test/ch1', origin: 'https://manga.test' },
    performance: { now: () => now },
    setTimeout: (fn) => fn(),
    addEventListener: (type, fn) => { if (type === 'click') clickCb = fn; },
    open: (url) => { realOpened.push(url); return { real: true }; }
  });
  ctx.window = ctx;

  vm.runInContext(read('shield/defuse.js'), ctx);
  vm.runInContext(read('shield/noop.js'), ctx);

  // Anti-adblock globals spoofed
  assert.equal(ctx.canRunAds, true);
  assert.equal(ctx.isAdBlockActive, false);
  assert.equal(ctx.adblockDetected, false);
  assert.equal(ctx.fuckAdBlock.check(), false);

  let notDetectedFired = false;
  ctx.blockAdBlock.onNotDetected(() => { notDetectedFired = true; });
  assert.equal(notDetectedFired, true);

  // Google ad stubs work without throwing
  let gptRan = false;
  ctx.googletag.cmd.push(() => { gptRan = true; });
  assert.equal(gptRan, true);
  assert.equal(ctx.adsbygoogle.loaded, true);

  // 1. Script-triggered popunder without click -> blocked
  const fakeWin = ctx.open('https://popunder-ads.test/offer');
  assert.equal(realOpened.length, 0);
  assert.equal(typeof fakeWin.close, 'function');

  // 2. Click on invisible empty <a> overlay -> blocked
  clickCb({ isTrusted: true, target: new MockElement('A', '', false) });
  ctx.open('https://redirect-trap.test/ad');
  assert.equal(realOpened.length, 0);

  // 3. Same-origin popup -> allowed
  ctx.open('https://manga.test/reader-view');
  assert.equal(realOpened.length, 1);

  for(const word of ['Download','Support','Share','Connect']){
    clickCb({isTrusted:true,target:new MockElement('BUTTON',word)});
    ctx.open('https://redirect-trap.test/pay-offer');
    assert.equal(realOpened.length,1);
  }

  // 4. Recent trusted click on real visible button -> allowed
  clickCb({ isTrusted: true, target: new MockElement('BUTTON', 'Open Source') });
  ctx.open('https://trusted-partner.test/page');
  assert.equal(realOpened.length, 2);
});

test('Pro compiled artifacts: valid MV3 DNR rulesets, redirects, procedural AST & zero-malware audit', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const resources = manifest.declarative_net_request?.rule_resources || [];
  assert.equal(resources.length, 4);
  assert.ok(resources.every(r => r.enabled === false), 'Static rulesets must default to disabled');

  const redirectSet = new Set(fs.readdirSync(path.join(ROOT, 'shield/pro/redirects')));
  assert.ok(redirectSet.size >= 30, 'Expected extracted AdGuard redirect surrogates');

  let totalRules = 0;
  let totalRegex = 0;
  for (const res of resources) {
    const rules = JSON.parse(read(res.path));
    assert.ok(Array.isArray(rules) && rules.length > 1000, `${res.path} looks empty`);
    totalRules += rules.length;
    for (const r of rules) {
      assert.ok(Number.isInteger(r.id) && r.id >= 1);
      if (r.condition.regexFilter) totalRegex++;
      if (r.action.type === 'redirect' && r.action.redirect?.extensionPath) {
        const target = r.action.redirect.extensionPath.replace(/^\//, '');
        assert.ok(fs.existsSync(path.join(ROOT, target)), `Missing redirect target: ${target}`);
      }
    }
  }
  assert.ok(totalRules <= 330000, `Total static rules (${totalRules}) exceeds Chrome 330k global cap`);
  assert.ok(totalRegex <= 1000, `Total regex rules (${totalRegex}) exceeds Chrome 1,000 cap`);

  // Validate procedural AST structure
  const procedural = JSON.parse(read('shield/pro/procedural.json'));
  const procDomains = Object.keys(procedural);
  assert.ok(procDomains.length > 50, 'Expected procedural domains compiled');
  for (const domain of procDomains.slice(0, 200)) {
    for (const [base, ops] of procedural[domain]) {
      assert.equal(typeof base, 'string');
      assert.ok(Array.isArray(ops) && ops.length > 0);
      for (const op of ops) {
        assert.ok(['text', 'textRe', 'upN', 'upSel', 'remove', 'rmAttr', 'rmClass'].includes(op[0]));
      }
    }
  }

  // Validate scriptlets.js parses cleanly and executes with zero network / chrome API access
  const scriptletsCode = read('shield/pro/scriptlets.js');
  new Function(scriptletsCode); // Syntax check only
  assert.ok(!/\bchrome\.(?:storage|cookies|tabs|runtime)\b/.test(scriptletsCode), 'scriptlets.js must not access extension APIs');
  const sandbox = vm.createContext({
    location: { hostname: 'unmatched-safe-domain.invalid' },
    Set,
    fetch: () => assert.fail('scriptlets must never call fetch'),
    XMLHttpRequest: function() { assert.fail('scriptlets must never use XHR'); }
  });
  sandbox.window = sandbox;
  vm.runInContext(scriptletsCode, sandbox);
  assert.equal(sandbox.__inkProScriptlets, true);

  // Security / zero-malware audit on all hand-written shield scripts
  for (const file of ['shield/worker.js', 'shield/page.js', 'shield/defuse.js', 'shield/noop.js', 'shield/menu.js', 'shield/pro/cosmetic-runner.js']) {
    const code = read(file);
    assert.doesNotMatch(code, /\beval\s*\(/, `Forbidden eval() in ${file}`);
    assert.doesNotMatch(code, /\bnew\s+Function\s*\(/, `Forbidden new Function() in ${file}`);
    assert.doesNotMatch(code, /AIza[0-9A-Za-z_-]{30,}|AQ\.[0-9A-Za-z_-]{17,}/, `Hardcoded credential in ${file}`);
    assert.doesNotMatch(code, /https?:\/\/(?!easylist\.to|\*\/\*)/, `Unexpected external URL in ${file}`);
  }
});
test('Shield 2 capacity-aware fallback, limited lists, recovery and state rollback', async () => {
  const h = createWorkerHarness();
  const d = h.chrome.declarativeNetRequest;
  d.getAvailableStaticRuleCount = async () => 30000;
  const enable = () => h.sendPopup({op:'mode',mode:'pro',enable:true});
  assert.equal((await enable()).state.mode,'standard');
  assert.ok(h.dynamicRules.size > 100);
  d.getAvailableStaticRuleCount = async () => JSON.parse(read('shield/pro/meta.json')).rulesetCounts.easylist;
  const limited = await enable();
  assert.equal(limited.state.count, JSON.parse(read('shield/pro/meta.json')).rulesetCounts.easylist);
  assert.match(limited.state.health,/1\/4/);
  d.getAvailableStaticRuleCount = async () => 200000;
  assert.equal((await enable()).state.lists.length,4);
  const update = d.updateDynamicRules;
  let fail = true;
  d.updateDynamicRules = async req => {
    if (fail) { fail=false; throw Error('simulated error'); }
    return update(req);
  };
  assert.equal((await h.sendPopup({op:'toggle',on:false})).error,'simulated error');
  assert.equal(h.enabledRulesets.size,4);
  assert.equal(h.storage.inkShield.on,true);
});

test('Fortress links opener, child and redirect chain, without lingering recovery on disable',async()=>{
  const h=createWorkerHarness();
  const state=await h.sendPopup({op:'mode',mode:'fortress',enable:true});
  assert.equal(state.state.mode,'fortress');
  const tab=h.tabs[0],source=tab.url, dest=new URL('/chapter/9',source).href;
  const click=async()=>{
    h.rawMessage({action:'inkClick',dest},{id:'ext-test-id',tab,frameId:0,url:source});
    await new Promise(r=>setImmediate(r));
  };
  const status=async()=> (await h.sendPopup({op:'status',tabId:tab.id})).state.dashboard;
  await click();
  h.events.created({id:66,openerTabId:tab.id,pendingUrl:dest});
  h.events.updated(tab.id,{url:tab.url='https://offer.test/'});
  assert.equal((await status()).canRestore,true);
  await h.sendPopup({op:'restore',tabId:tab.id});
  assert.equal(h.events.back,tab.id);
  tab.url=source;
  await click();
  for(const host of ['a','b','c'])h.events.updated(tab.id,{url:tab.url='https://'+host+'.test/'});
  assert.equal((await status()).hops,3);
  assert.equal((await status()).canRestore,true);
  await h.sendPopup({op:'toggle',on:false});
  assert.equal(h.dynamicRules.size,0);
  assert.equal(h.registeredScripts.size,0);
});

test('Android and Fortress agree on public suffixes, private tenants, exceptions and IPs',()=>{
  const window={};
  vm.runInNewContext(read('shield/sites.js'),{window});
  const site=window.__inkSiteOf;
  assert.equal(site('login.ONE.co.uk.'),'one.co.uk');
  assert.equal(site('chapter.one.co.uk'),'one.co.uk');
  assert.notEqual(site('a.github.io'),site('b.github.io'));
  assert.notEqual(site('1.2.3.4'),site('4.2.3.4'));
  assert.equal(site('a.www.ck'),'www.ck');
  assert.equal(site('a.b.ck'),'a.b.ck');
  assert.equal(site('[::1]'),'[::1]');
  const list=JSON.parse(read('shield/sites.js').match(/const suffixData=("[^\n]+");/)[1]);
  assert.equal(list.trim(),read('android-app/app/src/main/assets/shield/suffixes.txt').replaceAll('\r','').trim());
});

test('Fortress repairs a lost supplemental rule and removes orphaned rules when off',async()=>{
  const h=createWorkerHarness();
  const {state}=await h.sendPopup({op:'mode',mode:'fortress',enable:true});
  const hosts=JSON.parse(read('shield/brave.json')).hosts;
  assert.equal(state.braveHosts,hosts.length);
  const id=[...h.dynamicRules].find(([,r])=>r.condition.requestDomains?.includes(hosts[0]))[0];
  const rule=h.dynamicRules.get(id);
  const waitFor=async condition=>{
    for(let i=0;i<80&&!condition();i++)await new Promise(resolve=>setTimeout(resolve,20));
    assert(condition());
  };
  h.dynamicRules.delete(id);
  h.triggerStartup();
  await waitFor(()=>h.dynamicRules.has(id));
  await h.sendPopup({op:'toggle',on:false});
  h.dynamicRules.set(id,rule);
  h.dynamicRules.set(12,{id:12});
  h.triggerStartup();
  await waitFor(()=>!h.dynamicRules.has(id));
  assert(h.dynamicRules.has(12));
});

test('Android scriptlet arguments match every compiled hostname',()=>{
  const src=read('shield/pro/scriptlets.js');
  const map=JSON.parse(src.match(/  const MAP = (\{[^\n]+\});/)[1]);
  const root='android-app/app/src/main/assets/shield/';
  assert.deepEqual(JSON.parse(read(root+'scriptlet-args.json')),map);
  assert.equal(read(root+'scriptlets.js').replaceAll('\r',''),src.replaceAll('\r','').replace(/  const MAP = \{[^\n]+\};/,'  const MAP = /*host-table*/{};'));
  assert.deepEqual(JSON.parse(read(root+'procedural.json')),JSON.parse(read('shield/pro/procedural.json')));
});

test('Shield refreshes 100 simulated tabs and serializes rapid concurrent switches',async()=>{
  const h=createWorkerHarness();
  for(let i=3;i<=100;i++)h.tabs.push({id:i,active:false,url:'https://reader'+i+'.example/page'});
  await h.sendPopup({op:'toggle',on:true});
  assert(h.executedScripts.length>=200);
  const updates=await Promise.all(['fortress','pro','standard','fortress','standard'].map(mode=>h.sendPopup({op:'mode',mode})));
  assert(updates.every(x=>x.state?.on));
  assert.equal(h.storage.inkShield.mode,'standard');
  assert.equal(h.enabledRulesets.size,0);
  assert.equal(h.registeredScripts.size, 4);
});
