const assert=require('node:assert/strict');
const path=require('node:path');
module.exports=async({ctx,worker,origin,base,output})=>{
  const sizes=[[320,480],[360,700],[390,844],[640,300],[768,1024],[900,480],[1024,768],[1280,720],[1440,900],[1920,1080],[2560,1440],[3840,2160]];
  const page=await ctx.newPage();
  page.setDefaultTimeout(6000);
  const shoot=async (surface,name)=>surface.screenshot({path:path.join(output,'scene-'+name+'.png'),animations:'disabled'});
  const run=async(term,shortcut='Control+k')=>{
    await page.keyboard.press(shortcut);
    const field=page.locator('.ink-palette input');
    await field.fill(term);
    await field.press('Enter');
    await page.waitForSelector('.ink-palette[open]',{state:'detached'});
  };
  async function layout(selector){
    const dims=await page.locator(selector).evaluate(el=>{
      const r=el.getBoundingClientRect();
      return [r.left,r.right-innerWidth,el.scrollWidth-el.clientWidth];
    });
    assert(dims[0]>=-1&&dims[1]<=1&&dims[2]<=1,JSON.stringify([selector,page.viewportSize(),dims]));
  }
  await page.goto(base+'options18.html');
  await page.waitForSelector('.i-scenes',{state:'attached'});
  await page.evaluate(async()=>{
    for(let i=0;i<132;i++){
      const url='https://manga.example/chapters/'+i;
      const title=['紅葉の駅 · The last train','별빛 아래 · Chapter 20','The autumn crossing'][131-i]||'Long chapter title '.repeat(10);
      await MangaCore.studioPut('library',url,{url,title,progress:i===131?.7:i===130?.42:2,at:Date.now()-1000000+i*1000,bookmarked:i===131});
    }
    for(const url of ['javascript:alert(1)','data:text/html,hi','https://username:secret@manga.example/']){
      await MangaCore.studioPut('library',url,{url,title:'Rejected',at:Date.now()});
    }
  });
  await page.reload();
  await page.waitForSelector('.i-reading a');
  assert.equal(await page.locator('.i-books a').count(),3);
  assert.equal(await page.locator('.i-books a').first().getAttribute('href'),'https://manga.example/chapters/131');
  assert.deepEqual(await page.locator('.i-books progress').evaluateAll(els=>els.map(e=>e.value)),[.7,.42,1]);
  await page.click('[data-tab=appearance]');
  for(const name of ['mono','seasons','midnight','sakura']){
    await page.click('[data-scene='+name+']');
    await page.waitForSelector('body[data-ink-scene='+name+']');
    assert.equal(await page.locator('[data-scene][aria-pressed=true]').count(),1);
  }
  await page.click('.ink-theme-trigger');await page.click('[data-mode=dark]');
  await shoot(page,'appearance');
  await page.click('[data-tab=dashboard]');
  await page.waitForSelector('.i-reading a');
  await shoot(page,'reading');
  await run('theme midnight');await page.waitForSelector('[data-ink-scene=midnight]');
  await shoot(page,'midnight');
  for(const mode of ['private','encrypted']){
    await worker.evaluate(mode=>chrome.storage.local.set({mpStorage2:{mode}}),mode);
    await page.waitForSelector('.i-books',{state:'detached'});
  }
  await worker.evaluate(()=>chrome.storage.local.remove('mpStorage2'));
  await page.waitForSelector('.i-books');
  await page.click('[data-tab=appearance]');
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await layout('html');await layout('.i-scenes');
    await page.keyboard.press('Control+k');await layout('.ink-palette');await page.keyboard.press('Escape');
  }
  console.log('Dashboard, rejected URLs, bounded library reads, private mode, themes and settings layouts passed');
  await page.setViewportSize({width:400,height:575});
  await page.goto(base+'popup.html');await page.waitForSelector('.ink-find');
  await run('theme mono');await page.waitForSelector('[data-ink-scene=mono]');
  await page.click('.ink-find');await shoot(page,'popup');await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:760});
  await page.goto(origin);
  await page.bringToFront();
  await worker.evaluate(async()=>{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});await openEngine(tab.id,18);
  });
  const hud=page.locator('#gemini-manga-hud');
  await page.waitForSelector('[data-ink=comics][data-ink-scene=mono]');
  await run('theme sakura','Alt+Shift+k');await page.waitForSelector('[data-ink-scene=sakura]');
  await page.click('.ink-find');await shoot(page,'palette');await page.keyboard.press('Escape');
  const logs=text=>page.evaluate(text=>{
    const line=document.createElement('div');line.textContent=text;document.querySelector('#hud-logs').append(line);
  },text);
  await logs('6 × HTTP 429 rate limited');
  await page.waitForSelector('.ink-assist:not([hidden])');
  await shoot(hud,'tip');await page.click('.ink-assist:not([hidden]) button');await logs('HTTP 429');
  assert(!await page.locator('.ink-assist:visible').count());
  await logs('Request complete');
  const busy=active=>page.evaluate(active=>{
    document.querySelector('#ctrl-stop-btn').disabled=!active;
    document.querySelector('#ctrl-start-btn').disabled=active;
    document.querySelector('#ctrl-pause-btn').disabled=!active;
  },active);
  await busy(true);await page.waitForSelector('[data-ink-focus]');
  assert(!await page.isVisible('.ink-fields'));
  assert(await page.isVisible('#ctrl-stop-btn')&&await page.isVisible('#ctrl-pause-btn'));
  await shoot(hud,'adaptive');
  await page.click('.ink-expand');assert(await page.isVisible('.ink-fields'));
  await busy(false);await page.waitForSelector('.ink-expand',{state:'hidden'});
  await run('keep hud expanded','Alt+Shift+k');
  await page.waitForSelector('[data-ink-expanded]');await busy(true);
  assert(await page.isVisible('.ink-fields'));await busy(false);
  await worker.evaluate(()=>chrome.storage.local.remove('mpInkExpanded'));
  await page.waitForSelector('[data-ink-expanded]',{state:'detached'});
  await run('subtitles','Alt+Shift+k');
  await page.waitForSelector('[data-ink=subtitles]');
  await page.evaluate(()=>document.querySelector('#mp-live').textContent='Stop subtitles');
  await page.waitForSelector('[data-ink-focus]');
  assert(await page.isVisible('#mp-live')&&!await page.isVisible('#mp-source'));
  await shoot(hud,'adaptive-subs');
  await page.evaluate(()=>document.querySelector('#mp-live').textContent='Start live subtitles');
  await page.waitForSelector('#mp-source');
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height});
    await layout('#gemini-manga-hud');await layout('.ink-body');
    await page.click('.ink-find');await layout('.ink-palette');await page.keyboard.press('Escape');
  }
  await page.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await hud.locator('.ink-air').evaluate(e=>e.getAnimations({subtree:true}).length),0);
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.waitForFunction(()=>document.querySelector('.ink-air').getAnimations({subtree:true}).length>0);
  await run('disable ambient','Alt+Shift+k');await page.waitForSelector('[data-ink-quiet]');
  assert.equal(await hud.locator('.ink-air').evaluate(e=>e.getAnimations({subtree:true}).length),0);
  console.log('Live preferences, palette, assistance, both focus layouts, reduced motion and 12 window sizes passed');
};
