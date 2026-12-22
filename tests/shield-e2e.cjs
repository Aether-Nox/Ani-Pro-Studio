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

    // Grant host permissions in disposable copy so headless Chromium skips OS prompts
    const mfPath = path.join(dir, 'manifest.json');
    const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
    mf.host_permissions = mf.optional_host_permissions;
    mf.optional_host_permissions = [];
    fs.writeFileSync(mfPath, JSON.stringify(mf));

    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;
    const url = `http://reader.test:${port}/chapter`;

    const brave = /brave/i.test(process.env.CHROMIUM_PATH || '');
    const args = brave
      ? ['--disable-extensions-except=' + dir, '--load-extension=' + dir]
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
    assert.equal((await worker.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).length, 0);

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
      await new Promise(r => setTimeout(r, 350));
      const hiddenPanels = [...document.querySelectorAll('.manga-panel')].filter(el => getComputedStyle(el).display === 'none').length;
      return { elapsedMs: Math.round(performance.now() - t0), hiddenPanels };
    });
    assert.equal(perf.hiddenPanels, 0, 'No legitimate manga panels may be hidden');
    assert.ok(perf.elapsedMs < 1500, `Heavy DOM scan took too long: ${perf.elapsedMs}ms`);
    console.log(`✔ Heavy 250-panel DOM test passed (${perf.elapsedMs}ms, 0 false positives)`);

    // =========================================================================
    // TEST 4: PAUSE / RESUME / TEARDOWN
    // =========================================================================
    await cmd({ op: 'pause' });
    await page.reload();
    await page.waitForTimeout(400);
    assert.equal(await page.isVisible('#banner-ad'), true, 'Paused site must show ads again');
    assert.equal(await page.isVisible('#pro-css-target'), true, 'Paused site must disable Pro cosmetics');

    await cmd({ op: 'pause' }); // Resume
    await cmd({ op: 'toggle', on: false }); // Full teardown
    assert.equal((await worker.evaluate(() => chrome.declarativeNetRequest.getDynamicRules())).length, 0);
    assert.equal((await worker.evaluate(() => chrome.declarativeNetRequest.getEnabledRulesets())).length, 0);
    assert.equal((await worker.evaluate(() => chrome.scripting.getRegisteredContentScripts())).length, 0);
    console.log('✔ Pause, resume, and full teardown (0 dynamic rules, 0 static rulesets, 0 scripts) passed');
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