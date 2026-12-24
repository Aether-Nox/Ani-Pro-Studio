// Run on a new, disposable Chromium profile against the packaged runtime.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright-core');
const zip=require('../vendor/jszip.min.js');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'ink2-')),out='reports/ink2';
 fs.mkdirSync(out,{recursive:true});
 let ctx;
 try{
  const archive=await zip.loadAsync(fs.readFileSync('release/latest/Manga-Pro-Ink-2-Lite.zip'),{checkCRC32:true});
  for(const file of Object.values(archive.files)){
   if(file.dir)continue;
   assert.match(file.name,/^(?:[a-z0-9_-]+\.(?:js|html|css)|manifest\.json|(?:dist|icons|shield|vendor)\/[^:]+)$/i);
   assert(!file.name.includes('..')&&!/\.env|\.p12|\.dpapi|whisper-small|\.apk/i.test(file.name));
   const target=path.join(dir,file.name);
   fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,await file.async('nodebuffer'));
  }
  assert.match(JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'))).version_name,/Lite$/);
  for(const index of ['ai18','gpu18']){
   for(const [name,sha] of Object.entries(require('../scripts/'+index+'-files.json'))){
    if(name.startsWith('vendor/gpu18/whisper-small/'))continue;
    assert.equal(require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(dir,name))).digest('hex'),sha);
   }
  }
  ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging']});
  const pipe=await ctx.browser().newBrowserCDPSession();
  const {id}=await pipe.send('Extensions.loadUnpacked',{path:dir});await pipe.detach();
  const base='chrome-extension://'+id+'/',p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(7000);p.on('pageerror',e=>errors.push(e.message));
  const snap=async name=>p.screenshot({path:out+'/'+name+'.png',fullPage:true,animations:'disabled'});
  await p.setViewportSize({width:400,height:600});await p.goto(base+'popup.html');
  await p.waitForSelector('#launch-now');await snap('popup');
  assert(!await p.isVisible('#family'));await p.click('#engine-options');await p.click('[data-family=arc3]');
  assert.match(await p.textContent('#launch-now'),/ARC 3/);await p.click('[data-work=subtitles]');
  assert.match(await p.textContent('#launch-now'),/subtitles/);
  await p.click('#shield-options');await p.waitForSelector('#shield');
  await p.goto(base+'browser.html#privacy');await p.waitForSelector('#record');
  assert(!await p.isChecked('#record'));assert.equal(await p.inputValue('#days'),'30');
  await p.check('#record');await p.fill('#exclude','hidden.test');await p.locator('#exclude').blur();
  await p.evaluate(async()=>{
    for(const tab of [{url:'https://hidden.test'},{url:'https://s.hidden.test'},{url:'https://site.test/a',incognito:true},{url:'https://site.test/?token=test'}])await InkLibrary.remember(tab);
    for(let i=0;i<26;i++)await InkLibrary.remember({url:'https://reader.test/'+i,title:'Story '+i});
  });
  await p.click('#recent');await p.waitForSelector('#next:enabled');assert.equal(await p.locator('#entries a').count(),25);
  await p.click('#next');await p.waitForSelector('#prev:enabled');assert.equal(await p.locator('#entries a').count(),1);
  await p.fill('#search','Story 21');await p.waitForSelector('#entries a:text("Story 21")');await p.check('#entries input');
  p.on('dialog',d=>d.accept());await p.click('#remove');await p.waitForSelector('#entries:text("No visits")');
  await p.click('#design');await p.click('button:text("Forest")');await p.waitForSelector('[data-ink-scene=forest]');
  for(const width of [320,390,768,1440]){
    await p.setViewportSize({width,height:690});
    for(const button of ['recent','privacy','design']){
      await p.click('#'+button);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),button+' overflow '+width);
    }
  }
  await p.click('button:text("Midnight")');await p.waitForSelector('[data-ink-scheme=dark]');await snap('desktop-library');
  await p.click('#privacy');
  await p.check('#visits');await p.fill('#origin','https://reader.test/unsafe');
  await p.click('#clear');assert.match(await p.textContent('#notice'),/hostname/);
  await p.fill('#origin','');await p.click('#clear');await p.waitForSelector('#notice:text("completed")');
  await p.click('#recent');await p.waitForSelector('#entries:text("No visits")');
  await p.evaluate(async()=>{
    for(const [url,title] of [['https://series.test/1','First'],['https://series.test/2','Second'],['https://other.test/a','Unrelated']])await InkLibrary.remember({url,title});
  });
  await p.fill('#search','First');await p.waitForSelector('#entries a:text("First")');
  await p.check('#entries input');await p.click('#removeSites');await p.waitForSelector('#entries:text("No visits")');
  await p.fill('#search','');await p.waitForSelector('#entries a:text("Unrelated")');await p.waitForSelector('#entries a:text("Unrelated"):only-of-type');
  assert.equal(await p.locator('#entries a').count(),1);
  await p.click('#privacy');
  await p.fill('#from','2024-06-01');await p.fill('#until','2024-01-01');await p.click('#clear');
  assert.match(await p.textContent('#notice'),/valid start/);
  await p.evaluate(()=>new Promise((ok,bad)=>{
    const q=indexedDB.open('manga-pro-v17',4);
    q.onupgradeneeded=()=>{for(const name of ['cache','captions','resume','checkpoints','library','glossary'])q.result.createObjectStore(name)};
    q.onsuccess=()=>{
      const db=q.result,t=db.transaction([...db.objectStoreNames],'readwrite');
      for(const name of db.objectStoreNames)t.objectStore(name).put('fixture',1);
      t.oncomplete=()=>{db.close();ok()};t.onabort=bad;
    };q.onerror=bad;
  }));
  await p.check('#points');await p.check('#subs');await p.click('#clearReader');await p.waitForSelector('#notice:text("Selected reader data cleared")');
  const counts=await p.evaluate(()=>new Promise(ok=>{
    const q=indexedDB.open('manga-pro-v17');
    q.onsuccess=()=>{
      const db=q.result,t=db.transaction([...db.objectStoreNames]),out={};
      for(const name of db.objectStoreNames)t.objectStore(name).count().onsuccess=e=>out[name]=e.target.result;
      t.oncomplete=()=>{db.close();ok(out)};
    };
  }));
  assert.deepEqual(counts,{cache:1,captions:0,checkpoints:0,resume:0,glossary:1,library:1});
  console.log('PASS · host deletion across pages, invalid range, selective caption and checkpoint deletion, unrelated records retained');
  await p.goto(base+'options18.html');await p.waitForSelector('a[href*="browser.html"]');await snap('desktop-settings');
  const labels=await p.locator('#studio-tabs :is(button,a)').allTextContents();
  assert.equal(new Set(labels.map(label=>label.trim())).size,labels.length,'Control Center entries must be distinct');
  assert.equal(await p.locator('#studio-tabs a[href="reader18.html"]').count(),1);
  for(const work of ['subtitles','comics']){
    await p.click('[data-tab="ink-'+work+'"]');
    const pane=p.locator('#ink-'+work+'.active');
    await pane.locator('button.primary').click({timeout:5000});
    await pane.locator('[role=status]').getByText(/Saved for/).waitFor({timeout:5000});
    assert.equal(await p.evaluate(async()=>(await chrome.storage.local.get('mpWorkspace')).mpWorkspace),work);
    await snap('desktop-'+work);
  }
  await p.click('#ink-comics .i-work-links button:first-child');
  await p.waitForSelector('#resume.active',{timeout:5000});
  for(const suffix of ['','17','18']){
    await p.setViewportSize({width:360,height:750});
    await p.goto(base+'options'+suffix+'.html');
    await p.click('[data-tab=ink-comics]');
    await p.waitForSelector('#ink-comics.active');
    assert.equal(await p.locator('#studio-tabs a[href="reader'+suffix+'.html"]').count(),1);
    await p.click('[data-tab=ink-subtitles]');
    await p.waitForSelector('#ink-subtitles.active');
    await p.click('[data-tab=dashboard]');
    await p.waitForSelector('#dashboard.active');
  }
  console.log('PASS · control center translation, subtitles, reader links and dashboard return at 360px for 16, 17 and 18');
  for(const adaptive of [true,false]){
    const page=await ctx.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    await page.evaluate(value=>{window.inkAndroidPolicy={adaptive:value,memory:'eco'}},adaptive);
    await page.addScriptTag({path:path.join(dir,'shield/page.js')});
    const log=await page.evaluate(()=>{
      for(let i=0;i<21;i++)dispatchEvent(new CustomEvent('ink-guard-activity',{detail:i%2?'Popup':'Redirect'}));
      dispatchEvent(new CustomEvent('ink-guard-activity',{detail:'Untrusted'}));
      return window.__inkEvents32;
    });
    assert.equal(log.length,adaptive?16:0);
    assert(log.every(([t,k])=>Number.isFinite(t)&&['Popup','Redirect'].includes(k)));
    await page.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS · ZIP integrity, popup, engine switcher, Shield menu, history privacy, retention default, pagination, selection, search, deletion, themes, 320–1440px, settings, clear data, Shield 3.2 activity cap and 3.1 fallback');
 }finally{await ctx?.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
