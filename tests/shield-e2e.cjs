'use strict';
// Comprehensive real-browser E2E test for Standard + Pro Ad Blocker (HUD closed).
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright-core');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mp-shield-e2e-'));
const hits = { ads: 0, trackers: 0, baitServer: 0, popunderPage: 0 };

const server = http.createServer((req, res) => {
  const host = (req.headers.host || '').split(':')[0];
  const port = server.address().port;

  if (req.url.startsWith('/tab-fixture')) {res.writeHead(200,{'Content-Type':'text/html'});return res.end('<main>Reader</main>')}
  if (req.url === '/benchmark') {
    res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'});
    return res.end('<!doctype html><style>article{height:400px}body{margin:0}</style><body><main>' +
      '<article><div class="feed-card"><span class="badge">Normal chapter</span></div></article>'.repeat(Number(process.env.SHIELD_PANELS||250)) +
      '</main><aside id="churn"></aside></body>');
  }
  if (req.url.startsWith('/review')) {
    res.writeHead(200, {'Cache-Control':'no-store','Content-Type':'application/javascript'});
    return res.end('window.reviewLoaded = true;');
  }
  if (req.url === '/support') {
    res.writeHead(200,{'Content-Type':'text/html'});
    return res.end('<body><button>Customer support</button></body>');
  }
  if (req.url === '/pagead/js/adsbygoogle.js') {
    hits.baitServer++;
    res.writeHead(200, { 'content-type': 'application/javascript' });
    return res.end('window.__realBaitLoaded = true;');
  }
  if (req.url === '/ad.js' || req.url === '/popunder.js') {
    hits.ads++;
    res.writeHead(200, { 'content-type': 'application/javascript' });
    return res.end('window.__adScriptRan = true;');
  }
  if (req.url === '/analytics.js') {
    hits.trackers++;
    res.writeHead(200, { 'content-type': 'application/javascript' });
    return res.end('window.__trackerRan = true;');
  }
  if (host === 'popunder.test') {
    hits.popunderPage++;
    res.writeHead(200, { 'content-type': 'text/html' });
    return res.end('<h1>Popunder Offer</h1>');
  }

  res.writeHead(200, { 'content-type': 'text/html', 'cache-control': 'no-store' });
  res.end(`<!doctype html>
  <html lang="en"><head><meta charset="utf-8"><title>Shield E2E Fixture</title></head>
  <body style="overflow:hidden;min-height:2000px">
    <main id="content" style="filter:blur(6px)">
      <article id="story">Readable manga chapter content</article>
      <video id="vid" controls width="320" height="180"></video>
      <a id="good-link" href="/next-chapter">Next Chapter</a>
    </main>

    <!-- Protected UI that MUST NOT be hidden -->
    <dialog id="login-dialog" open><form><input type="text"><button id="login-btn">Sign in</button></form></dialog>
    <div id="consent-modal" style="position:fixed;bottom:10px;right:10px;z-index:2000;width:260px;height:140px;background:#fff">
      We use cookies for privacy preferences.
    </div>

    <!-- Standard ad slots & measurable anti-adblock bait -->
    <div class="ad-slot" id="banner-ad">Banner Ad</div>
    <div class="adsbox" id="bait-box">Ad Bait</div>

    <!-- Invisible click-jack overlays -->
    <a id="cover-link" href="http://popunder.test:${port}/offer" style="position:fixed;inset:0;z-index:2147483647"></a>
    <a id="same-origin-trap" href="/out/sponsor" style="position:fixed;inset:0;z-index:2147483646"></a>
    <div id="empty-div-trap" style="position:fixed;inset:0;z-index:2147483645"></div>
    <iframe id="untitled-iframe" style="position:fixed;inset:0;width:100%;height:100%;z-index:2147483644;border:0"></iframe>
    <iframe id="corner-ad" src="http://doubleclick.net:${port}/ad-frame" style="position:fixed;bottom:0;right:0;width:300px;height:120px;z-index:99999"></iframe>

    <!-- Anti-adblock wall modal -->
    <div id="anti-ab-wall" style="position:fixed;inset:20px;z-index:999999;background:#fff;width:420px;height:260px">
      <h2>Ad Blocker Detected</h2>
      <p>Please disable your ad blocker to continue reading this site.</p>
    </div>

    <!-- Pro-only domain CSS, :style(), and procedural :has-text() + :upward() targets -->
    <div class="pro-domain-ad" id="pro-css-target">Domain CSS Ad</div>
    <div class="pro-style-box" id="pro-style-target">Styled Box</div>
    <div class="feed-card" id="proc-sponsored-card">
      <div class="card-meta"><span class="badge">Promoted Sponsor</span></div>
      <p>Buy now</p>
    </div>
    <div class="feed-card" id="proc-organic-card">
      <div class="card-meta"><span class="badge">Chapter 105</span></div>
      <p>Real chapter</p>
    </div>
    <div id="proc-remove-me">Remove This Junk</div>

    <!-- Network ad, tracker & bait script requests -->
    <script>window.__baitOnload = false;</script>
    <script src="http://pagead2.googlesyndication.com:${port}/pagead/js/adsbygoogle.js" onload="window.__baitOnload = true"></script>
    <script src="http://pagead2.googlesyndication.com:${port}/ad.js"></script>
    <script src="http://google-analytics.com:${port}/analytics.js"></script>
    <script src="/popunder.js"></script>
  </body></html>`);
});

(async () => {
  let ctx;
  try {
    for (const file of ['manifest.json', 'dist', 'shield', 'icons', 'vendor/jszip.min.js', ...fs.readdirSync('.').filter(n => /\.(html|css|js)$/.test(n))]) {
      fs.cpSync(file, path.join(dir, file), { recursive: true });
    }

    // Add deterministic test rules for reader.test in the disposable copy only
    const hostsPath = path.join(dir, 'shield/pro/hosts.json');
    const hosts = JSON.parse(fs.readFileSync(hostsPath));
    fs.writeFileSync(hostsPath, JSON.stringify([...hosts, 'reader.test']));
    const cosPath = path.join(dir, 'shield/pro/cosmetics.json');
    const cos = JSON.parse(fs.readFileSync(cosPath, 'utf8'));
    cos.byDomain['reader.test'] = ['.pro-domain-ad'];
    cos.styles['reader.test'] = ['.pro-style-box{border-radius:19px!important}'];
    fs.writeFileSync(cosPath, JSON.stringify(cos));

    const procPath = path.join(dir, 'shield/pro/procedural.json');
    const proc = JSON.parse(fs.readFileSync(procPath, 'utf8'));
    proc['reader.test'] = [
      ['.feed-card .badge', [['text', 'promoted sponsor'], ['upSel', '.feed-card']]],
      ['#proc-remove-me', [['text', 'remove this junk'], ['remove']]]
    ];
    fs.writeFileSync(procPath, JSON.stringify(proc));
    require('../scripts/index-shield.cjs')(path.join(dir,'shield'));

    // Grant host permissions in disposable copy so headless Chromium skips OS prompts
    const mfPath = path.join(dir, 'manifest.json');
    const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
    mf.host_permissions = mf.optional_host_permissions;
    mf.optional_host_permissions = [];
    fs.writeFileSync(mfPath, JSON.stringify(mf));

    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const url = `http://reader.test:${port}/chapter`;

    // A second blocker has its own independent static rule and is never managed by Shield.
    const peer = path.join(dir,'peer');
    fs.mkdirSync(peer);
    fs.writeFileSync(path.join(peer,'manifest.json'),JSON.stringify({
      manifest_version:3,name:'Test companion filter',version:'1.0',
      permissions:['declarativeNetRequest'],
      declarative_net_request:{rule_resources:[{id:'test',enabled:true,path:'test.json'}]}
    }));
    fs.writeFileSync(path.join(peer,'test.json'),JSON.stringify([
      {id:1,action:{type:'block'},condition:{urlFilter:'/review-peer.js',resourceTypes:['script']}}
    ]));
    const brave = /brave/i.test(process.env.CHROMIUM_PATH || '');
    const args = brave
      ? ['--disable-extensions-except=' + [dir,peer].join(','), '--load-extension=' + [dir,peer].join(',')]
      : ['--enable-unsafe-extension-debugging'];

    ctx = await chromium.launchPersistentContext('', {
      executablePath: process.env.CHROMIUM_PATH,
      headless: true,
      viewport: { width: 1280, height: 800 },
      ignoreDefaultArgs: brave ? undefined : ['--disable-extensions'],
      args: [...args, '--no-proxy-server', '--host-resolver-rules=MAP * 127.0.0.1']
    });
    ctx.setDefaultTimeout(8000);

    if (!brave) {
      const pipe = await ctx.browser().newBrowserCDPSession();
      await pipe.send('Extensions.loadUnpacked', { path: peer });
      await pipe.send('Extensions.loadUnpacked', { path: dir });
      await pipe.detach();
    }

    const worker = ctx.serviceWorkers()[0] || await ctx.waitForEvent('serviceworker', { timeout: 12000 });
    const base = new URL('../', worker.url()).href;
    await require('./tour.cjs').skip(ctx, worker);

    const popup = await ctx.newPage();
    const page = await ctx.newPage();
    let popupsOpened = 0;
    page.on('popup', p => { popupsOpened++; p.close().catch(() => {}); });

    await page.goto(url);
    await page.bringToFront();
    await popup.goto(base + 'popup.html');

    const cmd = (data) => popup.evaluate(async (payload) => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      return chrome.runtime.sendMessage({ action: 'inkShield', tabId: tab.id, host: 'reader.test', ...payload });
    }, data);

    // Confirm HUD is NEVER injected in this entire test
    assert.equal(await page.locator('#gemini-manga-hud').count(), 0);

    // =========================================================================
    // TEST 1: STANDARD MODE (with HUD closed)
    // =========================================================================
    const stdState = await cmd({ op: 'mode', mode: 'standard', enable: true });
    assert.equal(stdState.state.on, true);
    assert.equal(stdState.state.mode, 'standard');

    hits.ads = hits.trackers = hits.baitServer = 0;
    await page.reload();
    await page.waitForTimeout(600);

    assert.equal(hits.ads, 0, 'Standard mode must block third-party /ad.js and first-party /popunder.js');
    assert.equal(hits.baitServer, 0, 'Standard mode must redirect adsbygoogle.js locally instead of hitting network');

    const stdCheck = await page.evaluate((p) => {
      // Try programmatic popunder
      const w = window.open(`http://popunder.test:${p}/offer`);
      const bait = document.getElementById('bait-box');
      return {
        hudCount: document.querySelectorAll('#gemini-manga-hud').length,
        mainShield: window.__inkMainShield === true,
        canRunAds: window.canRunAds === true,
        baitOnload: window.__baitOnload === true,
        baitHeight: bait.offsetHeight,
        baitOpacity: getComputedStyle(bait).opacity,
        adScriptRan: Boolean(window.__adScriptRan),
        bannerHidden: getComputedStyle(document.getElementById('banner-ad')).display === 'none',
        coverHidden: getComputedStyle(document.getElementById('cover-link')).display === 'none',
        sameOriginTrapHidden: getComputedStyle(document.getElementById('same-origin-trap')).display === 'none',
        emptyDivHidden: getComputedStyle(document.getElementById('empty-div-trap')).display === 'none',
        untitledIframeHidden: getComputedStyle(document.getElementById('untitled-iframe')).display === 'none',
        cornerAdHidden: getComputedStyle(document.getElementById('corner-ad')).display === 'none',
        wallHidden: getComputedStyle(document.getElementById('anti-ab-wall')).display === 'none',
        scrollUnlocked: getComputedStyle(document.body).overflow === 'auto',
        blurRemoved: getComputedStyle(document.getElementById('content')).filter === 'none',
        loginVisible: getComputedStyle(document.getElementById('login-dialog')).display !== 'none',
        consentVisible: getComputedStyle(document.getElementById('consent-modal')).display !== 'none',
        videoVisible: getComputedStyle(document.getElementById('vid')).display !== 'none',
        fakeWinSafe: typeof w?.close === 'function'
      };
    }, port);

    for (const [k, v] of Object.entries(stdCheck)) {
      if (k === 'hudCount') assert.equal(v, 0);
      else if (k === 'adScriptRan') assert.equal(v, false);
      else if (k === 'baitHeight') assert.ok(v > 0, 'Bait element must remain measurable (offsetHeight > 0)');
      else if (k === 'baitOpacity') assert.equal(v, '0');
      else assert.equal(v, true, `Standard check failed: ${k}`);
    }
    assert.equal(popupsOpened, 0, 'Popunder window must not open');
    console.log('✔ Standard mode passed (network, bait redirect, all overlays, anti-adblock wall, scroll/blur unlock, popunder guard)');

    // =========================================================================
    // TEST 2: PRO · uASSETS MODE (static rulesets + scriptlets + procedural)
    // =========================================================================
    const proState = await cmd({ op: 'mode', mode: 'pro', enable: true });
    assert.equal(proState.state.on, true);
    assert.equal(proState.state.mode, 'pro');
    assert.ok(proState.state.count > 100000);

    const rulesets = await worker.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets());
    assert.deepEqual(rulesets.sort(), ['pro_annoyances', 'pro_easylist', 'pro_easyprivacy', 'pro_ublock']);
    assert.equal((await worker.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).length, 12);

    hits.ads = hits.trackers = hits.baitServer = 0;
    await page.reload();
    await page.waitForTimeout(700);

    assert.equal(hits.trackers, 0, 'Pro mode EasyPrivacy must block google-analytics.com');
    assert.equal(hits.baitServer, 0, 'Pro mode must block/redirect adsbygoogle.js');

    const proCheck = await page.evaluate(() => ({
      proScriptlets: window.__inkProScriptlets === true,
      proCosmetics: Boolean(document.querySelector('style[data-ink-pro-css]')),
      domainCssHidden: getComputedStyle(document.getElementById('pro-css-target')).display === 'none',
      styleRuleApplied: getComputedStyle(document.getElementById('pro-style-target')).borderRadius === '19px',
      proceduralSponsoredHidden: getComputedStyle(document.getElementById('proc-sponsored-card')).display === 'none',
      proceduralOrganicVisible: getComputedStyle(document.getElementById('proc-organic-card')).display !== 'none',
      proceduralRemoved: document.getElementById('proc-remove-me') === null,
      wallHidden: getComputedStyle(document.getElementById('anti-ab-wall')).display === 'none',
      trackerRan: Boolean(window.__trackerRan)
    }));

    assert.equal(proCheck.proScriptlets, true);
    assert.equal(proCheck.proCosmetics, true);
    assert.equal(proCheck.domainCssHidden, true);
    assert.equal(proCheck.styleRuleApplied, true);
    assert.equal(proCheck.proceduralSponsoredHidden, true);
    assert.equal(proCheck.proceduralOrganicVisible, true);
    assert.equal(proCheck.proceduralRemoved, true);
    assert.equal(proCheck.wallHidden, true);
    assert.equal(proCheck.trackerRan, false);
    console.log('✔ Pro · uAssets mode passed (4 static rulesets, EasyPrivacy, scriptlets, domain CSS, :style(), :has-text()/:upward()/:remove())');

    // =========================================================================
    // TEST 3: PERFORMANCE ON HEAVY 250-PANEL MANGA DOM
    // =========================================================================
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('HeapProfiler.collectGarbage');
    const heapStart = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    const perf = await page.evaluate(async () => {
      const t0 = performance.now();
      const frag = document.createDocumentFragment();
      for (let i = 0; i < 250; i++) {
        const d = document.createElement('div');
        d.className = 'manga-panel';
        d.style.cssText = 'width:800px;height:1200px';
        d.textContent = 'Panel ' + i;
        frag.append(d);
      }
      document.getElementById('content').append(frag);
      window.scrollTo(0, 5000);
      const probe = document.createElement('div');
      probe.style.cssText='position:fixed;inset:0;z-index:2147483647';
      document.body.append(probe);
      while (getComputedStyle(probe).display !== 'none' && performance.now()-t0 < 2000) {
        await new Promise(requestAnimationFrame);
      }
      probe.remove();
      const hiddenPanels = [...document.querySelectorAll('.manga-panel')].filter(el => getComputedStyle(el).display === 'none').length;
      return { elapsedMs: Math.round(performance.now() - t0), hiddenPanels };
    });
    assert.equal(perf.hiddenPanels, 0, 'No legitimate manga panels may be hidden');
    assert.ok(perf.elapsedMs < 1500, `Heavy DOM scan took too long: ${perf.elapsedMs}ms`);
    console.log(`✔ Heavy 250-panel DOM test passed (${perf.elapsedMs}ms, 0 false positives)`);

    // =========================================================================
    // TEST 4: PAUSE / RESUME / TEARDOWN
    // =========================================================================
    const until=Date.now()+Number(process.env.SHIELD_ENDURANCE_MS||0);
    if(process.env.SHIELD_CHURN==='8200'){
      await page.evaluate(async()=>{
        const c=document.createElement('aside');document.body.append(c);
        for(let i=0;i<8200;i++){
          const d=document.createElement('div');d.textContent='Chapter '+i;c.replaceChildren(d);
          if(i%50===0)await new Promise(r=>setTimeout(r,0));
        }
        c.remove();
      });
      console.log('8200 batched DOM replacements completed');
    }
    const rounds = Number(process.env.SHIELD_STRESS_ROUNDS || 5);
    for (let i=0; i<rounds||Date.now()<until; i++) {
      await page.evaluate(()=> {
        const chunk=document.createElement('section');
        chunk.innerHTML='<div class="feed-card"><span class="badge">Promoted Sponsor</span></div>'.repeat(100);
        document.body.append(chunk);
        document.querySelector('#cycle')?.remove();
        chunk.id='cycle';
      });
      if(process.env.SHIELD_FAST_CHURN!=='1')await page.waitForTimeout(220);
    }
    await page.evaluate(()=>document.querySelector('#cycle')?.remove());
    await cdp.send('HeapProfiler.collectGarbage');
    const heapEnd = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    console.log('Page JS heap KiB before/after DOM churn',rounds, Math.round(heapStart/1024),Math.round(heapEnd/1024));
    await cdp.detach();

    const checkRequest = (path='/review.js?x=1&refer=http') => page.evaluate(src=>{
      const s=document.createElement('script');s.src=src;
      return new Promise(resolve=>{
        s.onload=()=>resolve(true);s.onerror=()=>resolve(false);document.body.append(s);
      });
    },path);
    const widget = async () => {
      await page.evaluate(()=>{
        const f=document.createElement('iframe');f.id='support';f.title='Customer support';
        f.src='http://help.test:'+location.port+'/support';
        f.style='position:fixed;bottom:12px;right:12px;width:300px;height:400px;z-index:5000';
        document.body.append(f);
      });
      await page.waitForTimeout(450);
      assert(await page.isVisible('#support'));
      assert.equal(await page.frames().find(f=>f.url().includes('help.test')).evaluate(()=>!!window.__inkMainShield),false);
    };
    assert.equal(await checkRequest(),false);
    await widget();
    await page.evaluate(()=>{
      const b=document.createElement('button');b.id='readerbtn';b.textContent='Next chapter';
      b.style='position:fixed;left:10px;top:10px;z-index:2147483647';
      b.onclick=()=>window.open('http://popunder.test:'+location.port+'/','_blank');
      document.body.append(b);
    });
    await page.click('#readerbtn');
    await page.waitForTimeout(300);
    assert.equal(popupsOpened,0);
    const fortress=await cmd({op:'mode',mode:'fortress',enable:true});
    assert.equal(fortress.state.mode,'fortress');
    await page.waitForFunction(()=>window.__inkFortress);
    await page.evaluate(()=>{
      const a=document.createElement('a');a.id='reverse';a.href='/next-chapter';a.textContent='Manhwa title';
      a.style='position:fixed;left:12px;top:60px;z-index:2147483647';
      a.onclick=e=>{e.preventDefault();window.open(a.href,'_blank');location.assign('http://offer.test:'+location.port+'/deal')};
      document.body.append(a);
    });
    await page.click('#reverse');
    await page.waitForURL('**/next-chapter');
    assert.equal(new URL(page.url()).hostname,'reader.test');
    assert.equal(popupsOpened,0);
    await page.waitForFunction(()=>window.__inkFortress);
    await page.evaluate(()=>{
      if(window.__inkFortress.stop || window.__inkShieldRestore || document.documentElement.hasAttribute('data-ink-k'))throw Error('public teardown');
      const f=document.createElement('iframe');
      document.body.append(f);
      f.contentWindow.open('http://offer.test:'+location.port+'/pay-offer');
      f.contentDocument.defaultView.open('http://offer.test:'+location.port+'/login');
      f.remove();
      window.open('/adclick/1');
      window.open('about:blank');
      location.assign('/popunder/sale');
      setTimeout(()=>window.open('/ordinary-delayed'),850);
    });
    await page.waitForTimeout(1100);
    assert.equal(new URL(page.url()).pathname,'/next-chapter');
    assert.equal(popupsOpened,0);
    const metrics=(await cmd({op:'status'})).state.dashboard;
    assert(metrics.popups>=2&&metrics.popups<5&&metrics.redirects>=1,JSON.stringify(metrics));
    await cmd({op:'profile'});
    await page.waitForFunction(()=>!window.__inkFortress&&window.__inkMainShield);
    await cmd({op:'profile'});
    await page.waitForFunction(()=>window.__inkFortress);
    await page.evaluate(()=>{
      const b=document.createElement('button');b.id='login-flow';b.textContent='Sign in';
      b.style='position:fixed;left:10px;top:10px;z-index:2147483647';
      b.onclick=()=>{
        const w=window.open('about:blank','_blank');
        w.location.href='http://offer.test:'+location.port+'/pay-offer';
        b.dataset.blocked=String(w.closed);
      };
      document.body.append(b);
    });
    await page.click('#login-flow');
    assert.equal(await page.getAttribute('#login-flow','data-blocked'),'true');
    assert.equal(popupsOpened,0);
    const dashboardTab=await popup.evaluate(async()=> (await chrome.tabs.query({active:true,currentWindow:true}))[0].id);
    let center=await ctx.newPage();
    await center.goto(base+'shield/control.html?tab='+dashboardTab);
    const changeProfile=async(legacy)=>{
      await center.locator('.choiceLine').first().locator('button').nth(legacy).click();
      await center.click('#save31');
      await center.waitForFunction(v=>document.querySelector('output').textContent==='Settings applied' && document.querySelector('#summary31').textContent.startsWith(v?'3.0':'3.1'),legacy);
    };
    await center.waitForFunction(()=>document.querySelector('#host31').textContent==='reader.test');
    assert(await worker.evaluate(()=>Shield31.info().miss>0 && Shield31.info().buckets>0),'WASM path must be active');
    for(const width of [320,393,768,1366]){
      await center.setViewportSize({width,height:760});
      assert(await center.evaluate(()=>shieldCenter.scrollWidth<=shieldCenter.clientWidth));
    }
    await center.getByRole('button',{name:'Eco',exact:true}).click();
    await center.fill('#custom31','ads.custom.test');
    await center.uncheck('#setting-cosmetic');
    await changeProfile(0);
    await page.waitForFunction(()=>!Array.from(document.querySelectorAll('style')).some(s=>s.textContent.includes('data-ink-screen-ad')));
    await center.check('#setting-cosmetic');
    await changeProfile(0);
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('style')).some(s=>s.textContent.includes('data-ink-screen-ad')));
    await center.click('#temp31');
    await center.waitForFunction(()=>document.querySelector('#temp31').textContent.startsWith('Resume'));
    const before=await page.evaluate(()=>window.__inkFortress.stats.popups);
    const [allowed]=await Promise.all([page.waitForEvent('popup',{timeout:7000}),page.evaluate(()=>{window.open('/adclick/temp-probe','_blank')})]);
    if(!allowed.isClosed()) await allowed.close().catch(()=>{});
    assert.equal(await page.evaluate(()=>window.__inkFortress.stats.popups),before);
    await center.click('#temp31');
    await center.waitForFunction(()=>document.querySelector('#temp31').textContent.startsWith('Allow'));
    await page.evaluate(()=>{window.open('/adclick/temp-probe','_blank')});
    assert((await page.evaluate(()=>window.__inkFortress.stats.popups))>before);
    await center.uncheck('#setting-popup');
    await changeProfile(0);
    const config=()=>worker.evaluate(async()=>({scripts:(await chrome.scripting.getRegisteredContentScripts()).map(s=>s.id),
      custom:(await chrome.declarativeNetRequest.getDynamicRules()).some(r=>r.condition.requestDomains?.includes('ads.custom.test'))}));
    assert((await config()).scripts.includes('ink-navigation'));
    assert((await config()).custom);
    await center.click('#temp31');
    await center.waitForFunction(()=>document.querySelector('#temp31').textContent.startsWith('Resume'));
    await changeProfile(1);
    assert(!(await config()).custom);
    assert.equal(await worker.evaluate(async()=> (await chrome.declarativeNetRequest.getSessionRules()).length),0);
    await changeProfile(0);
    assert((await config()).custom);
    await center.check('#setting-popup');
    await center.fill('#custom31','');
    await changeProfile(0);
    if(process.env.SHIELD_TABS==='100'){
      const tabs=await popup.evaluate(async url=>{
        const ids=[];
        for(let i=0;i<100;i++)ids.push((await chrome.tabs.create({active:false,url:new URL('/tab-fixture?test-tab='+i,url).href})).id);
        return ids;
      },url);
      try{
        await center.waitForFunction(async ids=>{
          const states=await Promise.all(ids.map(id=>chrome.tabs.get(id)));
          return states.every(t=>t.status==='complete');
        },tabs,{timeout:90000});
        assert.equal((await cmd({op:'mode',mode:'pro'})).state.mode,'pro');
        assert.equal((await cmd({op:'mode',mode:'fortress'})).state.mode,'fortress');
        console.log('100 concurrent local reader tabs and two mode switches passed');
      }finally{await popup.evaluate(ids=>chrome.tabs.remove(ids),tabs)}
    }
    await center.close();
    const nextCenter=ctx.waitForEvent('page');
    await popup.evaluate(tabId=>chrome.runtime.sendMessage({action:'openShieldCenter',tabId}),dashboardTab);
    center=await nextCenter;
    await center.waitForURL(base+'options18.html');
    assert.equal(center.url(),base+'options18.html');
    await center.locator('button[data-tab="ink-shield"] + button[data-tab="ink-trial"]').waitFor();
    await center.frameLocator('#ink-shield iframe').locator('#save31').waitFor();
    await center.frameLocator('#ink-shield iframe').getByText('reader.test',{exact:true}).waitFor();
    assert(!await center.getByText('Manage API keys from extension options.').isVisible());
    if(process.env.SHIELD_LAYOUT){
      fs.mkdirSync('reports/shield-31-audit',{recursive:true});
      for(const [width,height] of [[1440,900],[768,900],[393,852],[320,640],[844,390]]){
        await center.setViewportSize({width,height});
        await center.waitForTimeout(300);
        const metrics=await center.evaluate(()=>{
          const frame=document.querySelector('#ink-shield iframe');
          const r=frame.getBoundingClientRect(), panel=frame.contentDocument.querySelector('#shieldCenter');
          return [document.documentElement.scrollWidth,innerWidth,Math.round(r.left),Math.round(r.right),panel.scrollWidth,panel.clientWidth];
        });
        assert(metrics[0]<=metrics[1]+1 && metrics[2]>=0 && metrics[3]<=metrics[1]+1 && metrics[4]<=metrics[5]+1);
        console.log('Embedded dimensions',width,metrics);
        await center.screenshot({path:'reports/shield-31-audit/center-'+width+'.png'});
      }
    }
    for(const width of [320,393,768,1366]){
      await center.setViewportSize({width,height:760});
      assert(await center.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Overflow '+width);
    }
    await center.close();
    await page.bringToFront();
    console.log('Shield 3.1 dashboard, site exception, temporary rules, responsive layout and fallback passed');
    console.log('Fortress reverse popunder, same-site trap, blank window, delayed popup, dashboard and compatibility passed');
    await page.goto(url);
    await cmd({op:'mode',mode:'standard',enable:true});
    await page.locator('#pro-css-target').waitFor({state:'visible'});
    await cmd({op:'mode',mode:'pro',enable:true});
    await cmd({ op: 'pause' });
    await page.reload();
    assert.equal(await checkRequest(),true);
    await widget();
    await page.waitForTimeout(400);
    assert.equal(await page.isVisible('#banner-ad'), true, 'Paused site must show ads again');
    assert.equal(await page.isVisible('#pro-css-target'), true, 'Paused site must disable Pro cosmetics');

    await cmd({ op: 'pause' }); // Resume
    await page.waitForFunction(()=>window.__inkMainShield);
    await cmd({ op: 'toggle', on: false });
    assert.equal(await page.evaluate(()=>window.open.toString().includes('isSuspiciousPopup')),false);
    assert.equal(await checkRequest(),true);
    assert.equal(await checkRequest('/review-peer.js'),false,'Second blocker remains independent');
    console.log('Independent blocker, support iframe, chapter button, request pause, mode change and native popup restoration passed');
    assert.equal((await worker.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).length, 0);
    assert.equal((await worker.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets())).length, 0);
    assert.equal((await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).length, 0);
    console.log('✔ Pause, resume, and full teardown (0 dynamic rules, 0 static rulesets, 0 scripts) passed');
    if (process.env.SHIELD_BENCH) {
      const session=await ctx.newCDPSession(page);
      await session.send('Performance.enable');
      const metrics=async()=>Object.fromEntries((await session.send('Performance.getMetrics')).metrics.map(({name,value})=>[name,value]));
      for(const mode of ['off','standard','pro','fortress']){
        if(mode!=='off')assert.equal((await cmd({op:'mode',mode,enable:true})).state.mode,mode);
        await page.goto(new URL('/benchmark',url).href);
        await page.waitForTimeout(600);
        await session.send('HeapProfiler.collectGarbage');
        const before=await metrics();
        const result=await page.evaluate(async()=>{
          const times=[];
          for(let i=0;i<180;i++){
            const t=performance.now();
            const chunk=document.createElement('section');
            chunk.innerHTML='<div class="feed-card"><span class="badge">Promoted Sponsor</span></div>'.repeat(60);
            document.querySelector('#churn').replaceChildren(chunk);
            scrollBy(0, 125);
            await new Promise(requestAnimationFrame);
            times.push(performance.now()-t);
          }
          document.querySelector('#churn').replaceChildren();
          times.sort((a,b)=>a-b);
          return {medianFrameMs:+times[90].toFixed(1),p95FrameMs:+times[170].toFixed(1),
            visiblePanels:[...document.querySelectorAll('article')].filter(a=>a.offsetHeight>0).length};
        });
        await page.waitForTimeout(450);
        await session.send('HeapProfiler.collectGarbage');
        const after=await metrics();
        assert.equal(result.visiblePanels,Number(process.env.SHIELD_PANELS||250));
        console.log('Benchmark',mode,JSON.stringify({...result,heapKiB:Math.round(after.JSHeapUsedSize/1024),
          deltaKiB:Math.round((after.JSHeapUsedSize-before.JSHeapUsedSize)/1024),
          scriptMs:Math.round((after.ScriptDuration-before.ScriptDuration)*1000),
          layoutMs:Math.round((after.LayoutDuration-before.LayoutDuration)*1000)}));
      }
      await session.detach();
    }
  } finally {
    await ctx?.close();
    server.close();
    if (path.dirname(dir) === path.resolve(os.tmpdir()) && path.basename(dir).startsWith('mp-shield-e2e-')) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});