const assert=require('node:assert/strict');
const path=require('node:path');
module.exports=async({ctx,worker,base,output})=>{
  const url=base+'welcome.html';
  const list=()=>ctx.pages().filter(p=>p.url()===url);
  for(let i=0;!list().length&&i<80;i++)await new Promise(r=>setTimeout(r,100));
  assert.equal(list().length,1,'Fresh unpacked installation should open the tour exactly once');
  const page=list()[0];
  page.setDefaultTimeout(5000);
  const step=n=>page.waitForSelector('body[data-step="'+n+'"]');
  const next=()=>page.click('#next');
  const snap=async name=>page.screenshot({path:path.join(output,'tour-'+name+'.png'),animations:'disabled',fullPage:true});
  const theme=async value=>{
    await page.click('.ink-theme-trigger');
    await page.click('[data-mode="'+value+'"]');
    await page.waitForSelector('[data-ink-mode="'+value+'"]');
  };
  await page.waitForSelector('body.entered');
  await page.bringToFront();
  const ordinary=async page=>{
    const extra=await page.evaluate(()=>performance.getEntriesByType('resource').map(r=>r.name).filter(s=>/welcome\.(css|js)|ink-(day|night)\.webp/.test(s)));
    assert.deepEqual(extra,[],'Artwork and playback must be exclusive to the tour');
  };
  await page.waitForSelector('.ink-year .print-night',{state:'attached'});
  assert.equal(await page.locator('.ink-year>div').count(),5);
  assert.equal(await page.locator('.ink-year i').count(),28);
  for(const [print,ms] of [['spring',940],['summer',2300],['autumn',3940],['winter',5700],['nightfall',7530]]){
    await page.evaluate(t=>{for(const a of document.getAnimations())if(a.animationName){a.pause();a.currentTime=t;}},ms);
    await page.screenshot({path:path.join(output,'season-'+print+'.png')});
  }
  await page.evaluate(()=>document.getAnimations().forEach(a=>a.play()));
  await page.waitForFunction(()=>!document.getAnimations().some(a=>a.playState==='running'),null,{timeout:16000});
  assert.equal(await page.locator('.ink-year').count(),0);
  assert.equal(await page.locator('.opening').count(),0);
  assert(await page.evaluate(()=>getComputedStyle(document.querySelector('#print')).backgroundImage.includes('.webp')));
  await page.setViewportSize({width:1440,height:850});
  await theme('light');await snap('day');
  await theme('dark');await snap('night');
  await next();await step(1);await page.click('#compare');
  assert.equal(await page.textContent('#bubble span'),'I made it!');
  await snap('comic');
  await page.keyboard.press('Alt+Shift+t');
  assert.equal(await page.textContent('#bubble span'),'間に合った！');
  await next();await step(2);await page.waitForSelector('#play[title="Pause demo"]');
  await page.click('#play');await page.locator('input[type=range]').press('End');
  assert.equal(await page.textContent('.subtitle b'),'Hana');
  await page.click('#play');await page.click('#play');
  await page.locator('input[type=range]').press('Home');
  assert.equal(await page.textContent('.subtitle span'),'I made it!');
  await page.locator('input[type=range]').blur();await snap('subs');await next();await step(3);
  await page.click('[data-theme=light]');
  await page.waitForSelector('[data-ink-scheme=light]');
  await snap('setup');
  await page.click('#motion');
  await page.waitForSelector('body[data-ink-still]');
  for(const [width,height] of [[320,568],[390,844],[768,1024],[900,600],[1024,768],[1366,600],[1920,1080]]){
    await page.setViewportSize({width,height});
    for(let i=0;i<4;i++){
      await page.locator('nav button').nth(i).click();
      await step(i);
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width+' step '+i);
      assert.deepEqual(await page.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').map(a=>[a.animationName||a.transitionProperty,a.effect.target.className])),[]);
      if([320,390,1024,1366].includes(width))await snap(width+'-'+i);
    }
  }
  await next();
  await page.waitForSelector('#credentials.active');await ordinary(page);
  await page.waitForSelector('body[data-ink-still]');
  await page.click('[data-tab=appearance]');
  assert(await page.locator('.i-comfort input').isChecked());
  await page.locator('.i-comfort input').uncheck();
  await page.waitForSelector('[data-ink-still]',{state:'detached'});
  await page.click('[data-tab=dashboard]');
  const replay=async(p,selector)=>{
    const [tour]=await Promise.all([ctx.waitForEvent('page',{timeout:5000}),p.click(selector)]);
    tour.setDefaultTimeout(5000);
    await tour.waitForSelector('body.entered[data-step="0"]');
    await tour.emulateMedia({reducedMotion:'reduce'});
    await tour.waitForSelector('#motion:disabled');await tour.waitForSelector('.ink-year',{state:'detached'});
    await tour.keyboard.press('ArrowRight');await tour.keyboard.press('ArrowRight');
    await tour.waitForSelector('#play[title="Play demo"]');
    await Promise.all([tour.waitForEvent('close'),tour.click('#skip')]);
  };
  await replay(page,'.i-replay');
  await page.goto(base+'popup.html');await replay(page,'#quick-tour');
  await page.reload();await page.waitForSelector('#quick-tour');await ordinary(page);
  assert.equal(list().length,0,'No recurring welcome tabs');
  const prefs=await worker.evaluate(()=>chrome.storage.local.get(['mpEngine','mpWorkspace','mpInkTheme','mpInkMotion']));
  assert.deepEqual(prefs,{mpInkTheme:'light',mpInkMotion:'system'});
  console.log('Install, 28 layouts, two themes, motion, keyboard, silent demo, setup and both replay paths passed');
};

// Finish the same onboarding path as a user before active-tab engine tests.
module.exports.skip=async(ctx,worker)=>{
  const welcome=new URL('../welcome.html',worker.url()).href;
  for(let i=0;i<100;i++){
    const page=ctx.pages().find(p=>p.url()===welcome);
    if(page){
      await Promise.all([page.waitForEvent('close',{timeout:8000}),page.click('#skip',{timeout:5000})]);
      return;
    }
    await new Promise(r=>setTimeout(r,80));
  }
  throw Error('Fresh test installation did not open Ink onboarding');
};
