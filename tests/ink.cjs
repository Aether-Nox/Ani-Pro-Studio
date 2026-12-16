// Disposable extension, loopback only, no account, requests to Gemini blocked.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mp-layout-'));
const output=path.resolve('node_modules/mp18runtime/screens');fs.mkdirSync(output,{recursive:true});
const server=require('node:http').createServer((_,res)=>res.end('<!doctype html><body style="background:#c5c8cc"><p>Chapter preview</p></body>'));
(async()=>{
 let ctx;
 try{
  for(const name of fs.readdirSync('.').filter(s=>/^[\w.-]+\.(html|css|js)$/.test(s)).concat(['icons','dist','vendor/jszip.min.js'])){
    fs.cpSync(name,path.join(dir,name),{recursive:true});
  }
  // Expose only fixture controls in the disposable isolated world. The real
  // engine still renders and replaces every checkpoint and progress row.
  const content=path.join(dir,'dist/v18-content.js');
  const fixture=function(kind){
    if(kind==='start'){
      const img=document.createElement('canvas');document.body.append(img);
      const src=getRealImageSrc(img);
      for(const n of [1,5,6,8,12,13]){
        const p=startPanelProgress(img,src,n,()=>true);
        p.receive({sequence:1,stage:'Translating',total:n===5?0:1,calls:n%3+3});
      }
      document.querySelector('#active-api-display').textContent='Gemini Smart Fallback';
      updateProgress(7,64);
    }else if(kind==='end'){
      for(const p of panelProgress.values())p.finish();
    }else{
      const total=kind==='long'?500:64,panels={};
      for(let i=1;i<=total;i++){
        if(kind!=='resolved'&&[2,11,35].includes(i))panels[i]={state:'failed'};
        else if(i===5&&kind!=='exact')panels[i]={state:'partial',saved:3,total:17};
        else if(i%2||[4,6,8,10].includes(i))panels[i]={state:'complete'};
      }
      chapterSnapshot={total,panels};showCheckpoints(chapterSnapshot);
      updateProgress(Object.values(panels).filter(p=>p.state==='complete').length,total);
    }
  };
  fs.writeFileSync(content,fs.readFileSync(content,'utf8').replace('function showCheckpoints(state)', 'globalThis.inkFixture='+fixture.toString()+';function showCheckpoints(state)'));
  for(const version of [17,18]){
    const file=path.join(dir,'dist/storage'+version+'.js');
    fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('inkPolicy.install(MangaCore', 'globalThis.testCore'+version+'=MangaCore;inkPolicy.install(MangaCore'));
  }
  fs.copyFileSync('manifest.json',path.join(dir,'manifest.json'));
  if(process.env.MP_LITE_TEST){
    const data=fs.readFileSync('release/latest/Manga-Pro-Lite.zip');
    const zip=await require('../vendor/jszip.min.js').loadAsync(data);
    for(const [file,part] of Object.entries(zip.files)){
      if(part.dir)continue;
      assert(!file.includes('..')&&!path.isAbsolute(file));
      fs.mkdirSync(path.dirname(path.join(dir,file)),{recursive:true});
      fs.writeFileSync(path.join(dir,file),await part.async('nodebuffer'));
    }
  }
  if(process.env.MP_ARC_TEST)require('./arc.cjs').install(dir);
  const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));m.host_permissions=['http://127.0.0.1/*'];m.optional_host_permissions=[];
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(m));
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const brave=process.env.CHROMIUM_PATH.toLowerCase().includes('brave');
  const args=brave?['--disable-extensions-except='+dir,'--load-extension='+dir]:['--enable-unsafe-extension-debugging'];
  ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH,headless:true,ignoreDefaultArgs:brave?undefined:['--disable-extensions'],args});
  const errors=[];
  ctx.on('weberror',e=>errors.push(e.error().message));
  if(!brave){
    const pipe=await ctx.browser().newBrowserCDPSession();
    await pipe.send('Extensions.loadUnpacked',{path:dir});await pipe.detach();
  }
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000});
  const base=new URL('../',worker.url()).href;
  if(process.env.MP_ARC_TEST){
    await require('./arc.cjs').run({ctx,worker,base,origin,output});
    assert.deepEqual(errors,[]);
    return;
  }
  if(process.env.MP_LITE_TEST){
    const page=await ctx.newPage();
    await page.goto(base+'popup.html');
    assert((await page.evaluate(()=>chrome.runtime.getManifest().version_name)).includes('Lite'));
    await page.waitForFunction(()=>document.querySelector('[data-index="3"] span').textContent.includes('Install GPU pack'));
    await page.goto(base+'options18.html');await page.click('[data-tab=ink-storage]');
    await page.click('[data-e=build]');await page.waitForFunction(()=>document.querySelector('.engine2 output').textContent.includes('index estimate'));
    const testTab=await ctx.newPage();await testTab.goto(origin);
    const message=await worker.evaluate(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      try{await openEngine(tab.id,'18.gpu');}catch(e){return e.message;}
    });
    assert.match(message,/Install the Whisper Small pack/);
    await worker.evaluate(async()=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await openEngine(tab.id,18);
    });
    await testTab.waitForSelector('[data-ink=comics]');
    assert.deepEqual(errors,[]);
    console.log('Packaged Lite: storage index, GPU pack guard and Gemini reader launched.');
    return;
  }
  if(process.env.MP_STORAGE_BENCH){
    const page=await ctx.newPage();await page.goto(base+'options18.html');
    await require('./bench-storage.cjs')(page,brave);
    return;
  }
  if(process.env.MP_STORAGE_ONLY){
    const page=await ctx.newPage();
    await worker.evaluate(()=>chrome.storage.local.set({mpInterface:'ink',mpInkTheme:'dark'}));
    await require('./storage-ink.cjs')(page,base,output);
    assert.deepEqual(errors,[]);
    return;
  }
  const tab=ctx.pages()[0]||await ctx.newPage(),pop=await ctx.newPage();
  tab.setDefaultTimeout(4200);pop.setDefaultTimeout(4200);
  const snap=async(locator,name)=>locator.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
  await tab.goto(origin);await tab.bringToFront();await pop.goto(base+'popup.html');
  await pop.waitForTimeout(350);
  const scheme=(page,value)=>page.waitForSelector('[data-ink-scheme='+value+']',{state:'attached'});
  await pop.emulateMedia({colorScheme:'light'});
  await scheme(pop,'light');
  await snap(pop.locator('body'),'launcher');
  await pop.emulateMedia({colorScheme:'dark'});await scheme(pop,'dark');
  await pop.locator('.ink-appearance select').press('End');
  await pop.waitForFunction(async()=> (await chrome.storage.local.get('mpInkTheme')).mpInkTheme==='dark');
  await pop.emulateMedia({colorScheme:'light'});await pop.reload();
  await scheme(pop,'dark');
  await pop.waitForSelector('[data-index="2"]:enabled');
  assert(await pop.evaluate(()=>document.body.scrollHeight<=600));
  await snap(pop.locator('body'),'launcher-dark');
  await pop.click('[data-ui=original]');await snap(pop.locator('body'),'original');
  assert.equal(await pop.locator('[data-ink-scheme],.ink-appearance').count(),0);
  await pop.click('[data-ui=ink]');await pop.click('[data-work=comics]');
  await tab.bringToFront();
  tab.on('dialog',d=>d.accept());
  await pop.click('[data-index="2"]');
  await tab.waitForSelector('[data-ink=comics]');
  await worker.evaluate(async()=>{
    await chrome.storage.session.set({customGeminiKey:'fake-key-for-ink-tests-only'});
    globalThis.discoverModels=async()=>['fake-flash'];
    globalThis.fetchTextWithTimeout=async()=>{
      const text=JSON.stringify({detectedLanguage:'Korean',translations:[{s:'안녕하세요',t:'Hello',box_2d:[90,100,300,440],k:'dialogue'}]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  await tab.evaluate(()=>{
    const c=document.createElement('canvas');c.width=480;c.height=720;
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,480,720);g.fillStyle='black';g.font='36px sans-serif';
    g.fillText('안녕하세요',50,170);document.body.prepend(c);
  });
  await tab.click('#ctrl-start-btn');
  await tab.waitForSelector('canvas[data-translated=true]',{timeout:12000});
  const picker=await ctx.newPage();await tab.bringToFront();await picker.goto(base+'popup.html');
  await picker.waitForSelector('[data-index="2"]:enabled',{timeout:3500});
  await scheme(tab,'dark');
  assert(await picker.evaluate(()=>document.body.scrollHeight<=600));
  await picker.locator('.ink-appearance select').press('ArrowUp');await scheme(tab,'light');
  await picker.click('[data-ui=original]');
  await tab.waitForSelector('#gemini-manga-hud:not([data-ink])');
  await picker.click('[data-ui=ink]');
  await tab.waitForSelector('[data-ink=comics]');
  assert(await tab.locator('canvas[data-translated=true]').count());
  await picker.close();
  console.log('Picker, mock translation, switch in place and overlay retention passed');
  const hud=tab.locator('#gemini-manga-hud');
  const simulate=kind=>worker.evaluate(async kind=>{
    const [t]=await chrome.tabs.query({active:true,currentWindow:true});
    await chrome.scripting.executeScript({target:{tabId:t.id},args:[kind],func:k=>globalThis.inkFixture(k)});
  },kind);
  const checkRows=async()=>{
    assert(await tab.locator('#mp-panel-progress>div').evaluateAll(rows=>rows.length===6&&rows.every((row,i)=>{
      const box=row.getBoundingClientRect();
      return box.height>=30&&row.scrollHeight<=row.clientHeight&&row.scrollWidth<=row.clientWidth&&
        (!i||box.top>=rows[i-1].getBoundingClientRect().bottom);
    })),'Progress rows overlap or overflow');
    assert.equal(await tab.locator('#hud-progress-bar').evaluate(el=>el.clientHeight),5);
  };
  const checkStates=async()=>{
    const styles=await tab.locator('#mp-checkpoint-list').evaluate(list=>['complete','failed','partial','pending'].map(state=>{
      const card=list.querySelector('[data-state='+state+']'),css=getComputedStyle(card);
      return [css.color,css.backgroundColor,getComputedStyle(card,'::before').content];
    }));
    for(const i of [0,1,2])assert.equal(new Set(styles.map(state=>state[i])).size,4);
  };
  for(const v of [18,16,17,'18.gpu']){
    await tab.reload();
    await worker.evaluate(async v=>{const [t]=await chrome.tabs.query({active:true,currentWindow:true});await openEngine(t.id,v);},v);
    await tab.waitForSelector('[data-ink=comics]');
    const ids=async()=>hud.locator('button[id],select[id],textarea[id],input[id]').evaluateAll(els=>els.map(e=>e.id).sort());
    const active=await ids();
    await tab.selectOption('#target-lang-selector','Korean');
    for(const key of ['comics','subtitles','tools','settings']){
      await hud.locator('.ink-nav button',{hasText:key==='comics'?'Comics':key==='settings'?'Settings':key==='tools'?'Tools':'Subtitles'}).click();
      assert.equal(await hud.locator('.ink-pane:visible').count(),1);
      assert(await hud.locator('.ink-'+key).isVisible());
      const widths=await hud.evaluate(h=>[h.clientWidth,h.scrollWidth,h.clientHeight,h.querySelector('.ink-body').scrollWidth]);
      assert(widths[0]>=widths[1]&&widths[0]>=widths[3],String([v,key,widths]));
      if(v===18||v==='18.gpu'&&key==='subtitles')await snap(hud,key+v);
    }
    if(v===18){
      await hud.locator('.ink-appearance select').press('End');await scheme(tab,'dark');
      for(const key of ['Settings','Tools','Subtitles','Comics']){
        await hud.locator('.ink-nav button',{hasText:key}).click();
        await snap(hud,key.toLowerCase()+'-dark');
      }
      await tab.mouse.move(0,0);
      await simulate('start');await checkRows();await snap(hud,'queue-dark');
      await hud.evaluate(h=>h.style.width='314px');await checkRows();
      await hud.locator('.ink-appearance select').press('ArrowUp');await scheme(tab,'light');
      await checkRows();await snap(hud,'queue-light');
      await hud.evaluate(h=>{
        const row=document.querySelector('#mp-panel-progress').children[1];
        row.append(' · A very long translated stage description '.repeat(3));
      });
      await checkRows();
      await simulate('end');assert.equal(await tab.locator('#mp-panel-progress>div').count(),0);
      await tab.click('#mp-checkpoint-details summary');
      await simulate('exact');
      const filters=tab.locator('.ink-filters button'),cards=tab.locator('.mp-checkpoint-card:visible');
      await tab.waitForSelector('.ink-filters:not([hidden])');
      assert.deepEqual(await filters.allTextContents(),['34 complete','0 partial','3 failed','27 pending']);
      assert.equal(await cards.count(),64);
      await simulate('mixed');await checkStates();
      await snap(tab.locator('#mp-checkpoint-details'),'checkpoints-light');
      await hud.evaluate(h=>h.style.width='362px');
      await hud.locator('.ink-appearance select').press('End');await scheme(tab,'dark');await checkStates();
      await tab.setViewportSize({width:1280,height:790});
      await hud.evaluate(h=>{h.style.height='745px';const b=h.querySelector('.ink-body');b.scrollTop=h.querySelector('#mp-checkpoint-details').getBoundingClientRect().top-b.getBoundingClientRect().top+b.scrollTop-12;});
      await hud.locator('.ink-appearance select').blur();
      await tab.mouse.move(0,0);
      await snap(hud,'checkpoints-dark');
      await hud.evaluate(h=>h.style.removeProperty('height'));
      await tab.setViewportSize({width:1280,height:720});
      assert.equal(await tab.locator('.ink-saved').innerText(),'3/17');
      await filters.filter({hasText:'pending'}).click();assert.equal(await cards.count(),27);
      await tab.click('.ink-clear-filter');assert.equal(await cards.count(),64);
      const failed=filters.filter({hasText:'failed'});
      await failed.click();assert.equal(await cards.count(),3);
      await cards.nth(1).click();assert.equal(await tab.inputValue('#mp-resume-from'),'11');
      assert.equal(await cards.nth(1).getAttribute('aria-current'),'true');
      await failed.click();assert.equal(await cards.count(),64);
      await failed.click();await simulate('resolved');assert.equal(await cards.count(),64);
      await tab.evaluate(()=>{document.querySelector('#mp-checkpoint-list').replaceChildren();});
      assert.equal(await tab.locator('.ink-filters:visible,.ink-clear-filter:visible').count(),0);
      assert(await tab.locator('#mp-checkpoint-summary').isVisible());
      await simulate('long');assert.equal(await cards.count(),500);
      await filters.filter({hasText:'partial'}).click();assert.equal(await cards.count(),1);
      console.log('Appearance sync, six live rows, 64/500 checkpoints, filters and resume passed');
    }
    await worker.evaluate(async()=>{await chrome.storage.local.set({mpInterface:'original'});const [t]=await chrome.tabs.query({active:true,currentWindow:true});await showInterface(t.id);});
    assert.deepEqual(await ids(),active);
    assert.equal(await tab.inputValue('#target-lang-selector'),'Korean');
    assert.equal(await hud.locator('.ink-nav,.ink-filters,.ink-appearance,[data-ink-filter],.mp-checkpoint-card[aria-current]').count(),0);
    assert.equal(await hud.getAttribute('data-ink-scheme'),null);
    if(v===18){
      assert.equal(await tab.locator('.mp-checkpoint-card:visible').count(),500);
      assert.equal(await tab.locator('.mp-checkpoint-card[data-state=partial]').innerText(),'5 · 3/17');
      assert.equal(await tab.locator('.ink-saved,.ink-clear-filter').count(),0);
    }
    await worker.evaluate(async()=>{await chrome.storage.local.set({mpInterface:'ink',mpWorkspace:'subtitles'});const [t]=await chrome.tabs.query({active:true,currentWindow:true});await showInterface(t.id);});
    await tab.waitForSelector('[data-ink=subtitles] #mp-live');
    assert.deepEqual(await ids(),active);
    assert.equal(await tab.inputValue('#target-lang-selector'),'Korean');
    await tab.click('#hud-minimize-btn');await hud.waitFor({state:'hidden'});
    await worker.evaluate(()=>chrome.storage.local.set({mpWorkspace:'comics'}));
  }
  const settings=await ctx.newPage();settings.setDefaultTimeout(4000);
  for(const page of ['options','reader','options17','reader17','options18','reader18','gpu']){
    const pop=settings;
    await pop.goto(base+page+'.html');await pop.waitForSelector('[data-ink-page]');await pop.waitForTimeout(320);
    await scheme(pop,'dark');
    await pop.screenshot({path:path.join(output,page+'-dark.png')});
    if(page==='options18'){
      await pop.locator('.ink-appearance select').press('Home');
      await pop.emulateMedia({colorScheme:'light'});await scheme(pop,'light');
      await pop.screenshot({path:path.join(output,page+'.png')});
      await pop.locator('.ink-appearance select').press('End');await scheme(pop,'dark');
    }
    if(page.startsWith('options')){
      const tabs=pop.locator('#studio-tabs button');
      for(const btn of await tabs.all()){
        const id=await btn.getAttribute('data-tab');
        await btn.click();await pop.waitForSelector('#'+id+'.active');
      }
      await pop.click('[data-tab=credentials]');
      for(const btn of await pop.locator('.i-keys button').all()){
        await btn.click();
        assert.equal(await pop.locator('#credentials section:visible').count(),1);
      }
      await pop.click('.i-keys button:first-child');
    }
    if(page==='options18'){
      await pop.setViewportSize({width:320,height:600});
      for(const btn of await pop.locator('#studio-tabs button').all()){
        await btn.click();
        assert(await pop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),await btn.getAttribute('data-tab'));
      }
      await pop.setViewportSize({width:1280,height:720});
      await pop.click('[data-tab=credentials]');await pop.screenshot({path:path.join(output,'credentials.png')});
    }
    await pop.setViewportSize({width:375,height:720});
    assert(await pop.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),page);
    await pop.setViewportSize({width:1280,height:720});
    await pop.click('.i-revert');
    await pop.waitForSelector('[data-ink-page]',{state:'detached'});
    assert.equal(await pop.locator('.ink-appearance,[data-ink-scheme]').count(),0);
    await worker.evaluate(()=>chrome.storage.local.set({mpInterface:'ink'}));
    await pop.waitForSelector('[data-ink-page]');
  }
  await require('./storage-ink.cjs')(settings,base,output);
  assert.deepEqual(errors,[]);
  const gallery=await ctx.newPage();
  await gallery.setViewportSize({width:1260,height:810});
  for(const dark of [false,true]){
  const screens=(dark?['launcher-dark','queue-dark','checkpoints-dark']:['launcher','comics18','subtitles18']).map(n=>fs.readFileSync(path.join(output,n+'.png'),'base64'));
  await gallery.setContent('<style>body{margin:0;background:'+(dark?'#111114':'#eae5dc')+';display:flex;align-items:center;justify-content:center;gap:28px;height:100vh}img{border-radius:16px;box-shadow:0 15px 32px #33271e22,0 1px 5px #33271e19}</style>'+screens.map(b=>'<img src="data:image/png;base64,'+b+'">').join(''));
  await gallery.screenshot({path:path.join(output,dark?'Ink-dark.png':'Ink-preview.png')});
  }
 }finally{
  await ctx?.close();server.close();
  if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('mp-layout-'))fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1});
