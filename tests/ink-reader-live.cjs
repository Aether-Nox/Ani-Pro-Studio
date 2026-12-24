// Isolated browser, explicit host access for a single public fixture. No API keys.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ink-reader-qa-'));
 let ctx;
 try{
  for(const f of ['icons','dist','shield','vendor/jszip.min.js',...fs.readdirSync('.').filter(x=>/^[\w.-]+\.(css|js|html)$/.test(x))])fs.cpSync(f,path.join(dir,f),{recursive:true});
  const manifest=require('../manifest.json');
  manifest.host_permissions.push('https://www.wikipedia.org/*');
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
  ctx=await chromium.launchPersistentContext('',{headless:true,executablePath:process.env.CHROMIUM_PATH,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging']});
  const dev=await ctx.browser().newBrowserCDPSession();
  const {id}=await dev.send('Extensions.loadUnpacked',{path:dir});await dev.detach();
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  await require('./tour.cjs').skip(ctx,worker);
  const popup=await ctx.newPage(),reader=await ctx.newPage();
  popup.setDefaultTimeout(8000);reader.setDefaultTimeout(8000);
  await reader.goto('https://www.wikipedia.org/',{waitUntil:'domcontentloaded'});
  await reader.bringToFront();
  await popup.goto('chrome-extension://'+id+'/popup.html');
  await popup.waitForSelector('#chapter-go:enabled');
  await popup.selectOption('#quick-lang','French');
  await popup.setViewportSize({width:400,height:600});
  await popup.screenshot({path:'reports/ink-next/active-launcher.png',fullPage:true});
  await popup.click('#chapter-go');
  const hud=reader.locator('#gemini-manga-hud');
  await hud.locator('.ink-root').waitFor();
  await reader.waitForTimeout(500);
  assert.equal(await hud.locator('#target-lang-selector').inputValue(),'French');
  await hud.locator('.ink-nav').getByText('Settings',{exact:true}).click();
  await hud.getByText('Reading comfort',{exact:true}).click();
  await hud.getByText('Dock to nearest edge',{exact:true}).click();
  await hud.getByText('Collapse to progress pill',{exact:true}).click();
  await hud.locator('.ink-pill').waitFor();
  await hud.locator('.ink-pill').press('Enter');
  await hud.locator('.ink-root').waitFor();
  console.log('PASS · Wikipedia, popup chapter shortcut, French target, dock, pill, expand');
 } finally {await ctx?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1});
