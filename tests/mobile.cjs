// Disposable real extension, local sites, simulated touch. No external network.
const fs=require('node:fs'),http=require('node:http'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const mobile=!process.env.DESKTOP_CHECK;
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mp-mobile-'));
let ads=0,ctx;
const server=http.createServer((req,res)=>{
  if(req.url==='/ad.js'){ads++;res.writeHead(200,{'content-type':'text/javascript'});return res.end('window.hit=1');}
  res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'});
  res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><div class="ad-slot">Sponsor</div>'+
    '<main>Article</main><video controls></video><ytd-ad-slot-renderer>promoted</ytd-ad-slot-renderer>'+
    '<dialog open><button>Login</button></dialog><a id="cover" href="http://other.test" style="position:fixed;inset:0;z-index:2147483647"></a>'+
    '<script src="http://pagead2.googlesyndication.com:'+server.address().port+'/ad.js"></script>');
});
(async()=>{
 try{
  if(mobile){
    const buf=fs.readFileSync('release/mobile/Manga-Pro-Mobile.crx');
    assert.equal(buf.toString('ascii',0,4),'Cr24');assert.equal(buf.readUInt32LE(4),3);
    const zipBytes=buf.subarray(12+buf.readUInt32LE(8));
    assert(zipBytes.equals(fs.readFileSync('release/mobile/Manga-Pro-Mobile.zip')));
    const zip=await require('../vendor/jszip.min.js').loadAsync(zipBytes);
    for(const [key,file] of Object.entries(zip.files)){
      assert(!key.includes('..')&&!path.isAbsolute(key)&&!key.includes('.onnx'));
      if(file.dir)continue;
      const dest=path.join(dir,key);fs.mkdirSync(path.dirname(dest),{recursive:true});
      fs.writeFileSync(dest,await file.async('nodebuffer'));
    }
  }else for(const file of ['manifest.json','dist','shield','icons','vendor/jszip.min.js',...fs.readdirSync('.').filter(n=>/\.(html|css|js)$/.test(n))])fs.cpSync(file,path.join(dir,file),{recursive:true});
  const mf=path.join(dir,'manifest.json'),manifest=JSON.parse(fs.readFileSync(mf));
  manifest.host_permissions=manifest.optional_host_permissions;
  manifest.optional_host_permissions=[];fs.writeFileSync(mf,JSON.stringify(manifest));
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const uri='http://reader.test:'+server.address().port;
  const brave=/brave/i.test(process.env.CHROMIUM_PATH);
  const args=brave?['--disable-extensions-except='+dir,'--load-extension='+dir]:['--enable-unsafe-extension-debugging'];
  ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH,headless:true,hasTouch:mobile,isMobile:mobile,viewport:{width:393,height:873},
    ignoreDefaultArgs:brave?undefined:['--disable-extensions'],args:[...args,'--no-proxy-server','--host-resolver-rules=MAP * 127.0.0.1']});
  ctx.setDefaultTimeout(6000);
  const errors=[];ctx.on('weberror',e=>errors.push(e.error().message));
  if(!brave){const pipe=await ctx.browser().newBrowserCDPSession();await pipe.send('Extensions.loadUnpacked',{path:dir});await pipe.detach();}
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker');
  const base=new URL('../',worker.url()).href;
  await require('./tour.cjs').skip(ctx,worker);
  const popup=await ctx.newPage(),page=await ctx.newPage();
  await page.goto(uri);await page.bringToFront();
  await popup.goto(base+'popup.html');
  const command=(op,data={})=>popup.evaluate(async({op,data})=>{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    return chrome.runtime.sendMessage({action:'inkShield',op,tabId:tab.id,host:'reader.test',...data});
  },{op,data});
  const toggle=async on=>{const resp=await command('toggle',{on});assert.equal(resp?.state?.on,on,JSON.stringify(resp));};
  assert(!(await command('status')).state.on);
  assert(await page.isVisible('.ad-slot'));
  const orig=ads;
  await toggle(true);
  console.log('Enabled',await command('status'));
  await page.reload();await page.waitForTimeout(550);
  assert(!await page.isVisible('.ad-slot'));
  assert(!await page.isVisible('#cover'));
  assert(await page.isVisible('dialog button')&&await page.isVisible('video'));
  assert.equal(ads,orig);
  await page.evaluate(()=>{const f=document.createElement('iframe');f.title='offer';f.style='position:fixed;inset:0;width:100%;height:100%;z-index:999999';document.body.append(f);});
  await page.locator('iframe').waitFor({state:'hidden'});
  const paused=await command('pause');assert.deepEqual(paused.state?.paused,['reader.test'],JSON.stringify(paused));
  await page.reload();assert(await page.isVisible('.ad-slot'));assert.equal(ads,orig+1);
  await command('pause');
  await page.route('https://www.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:'<ytd-ad-slot-renderer>Test</ytd-ad-slot-renderer><video controls></video>'}));
  await page.goto('https://www.youtube.com/watch?v=test');
  assert(!await page.isVisible('ytd-ad-slot-renderer'));assert(await page.isVisible('video'));
  await toggle(false);
  await page.locator('ytd-ad-slot-renderer').waitFor();
  assert.equal(await worker.evaluate(async()=>(await chrome.declarativeNetRequest.getDynamicRules()).length),0);
  console.log('Network blocking, dynamic offer, pause, resume, YouTube layout and teardown passed.');
  if(!mobile)return;
  await popup.bringToFront();
  await popup.screenshot({path:'node_modules/mp18runtime/mobile-menu.png'});
  assert(!await popup.isVisible('[data-index="3"]'));
  const limits=await worker.evaluate(()=>[imageLimiter.getLimit(),apiLimiter.getLimit(),MAX_DECODED_BYTES]);
  console.log('Limits',limits);assert.deepEqual(limits,[2,2,67108864]);
  for(const version of [18,16,17,'arc','arc3']){
    await page.goto(uri+'/reader');await page.bringToFront();
    await page.evaluate(()=>document.querySelector('#cover').remove());
    await worker.evaluate(async v=>{const [t]=await chrome.tabs.query({active:true,currentWindow:true});await openEngine(t.id,v);},version);
    const hud=page.locator('#gemini-manga-hud');
    await hud.waitFor();
    assert.equal(await page.inputValue('#mp-mode'),'track');
    for(const [width,height] of [[320,568],[873,393],[393,873]]){
      await page.setViewportSize({width,height});
      const box=await hud.boundingBox();
      assert(box.x>=-1&&box.x+box.width<=width+1&&box.y>=-1&&Math.abs(box.y+box.height-height)<2,JSON.stringify(box));
    }
    if(version===18)await page.screenshot({path:'node_modules/mp18runtime/mobile-hud.png'});
    await page.tap('#hud-minimize-btn');
    await page.tap('#mp-touch-dock');await hud.waitFor();
    await page.tap('.ink-nav button:nth-child(2)');
    assert.equal(await hud.getAttribute('data-ink'),'subtitles');
    await page.tap('#hud-close-btn');assert(!await page.isVisible('#mp-touch-dock'));
    console.log(version,'touch checks passed');
  }
  const cdp=await ctx.newCDPSession(page);
  await cdp.send('HeapProfiler.collectGarbage');
  console.log('Idle page JS heap',await cdp.send('Runtime.getHeapUsage'));
  assert.deepEqual(errors,[]);
 }finally{
  await ctx?.close();server.close();
  if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('mp-mobile-'))fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
