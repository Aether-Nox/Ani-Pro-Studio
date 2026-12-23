// Run the exact packaged WebView overlay without any credentials or network access.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
  try {
    const page=await browser.newPage({viewport:{width:393,height:873},isMobile:true,hasTouch:true});
    await page.setContent('<meta name="viewport" content="width=device-width"><div id="head">Loading</div>');
    await page.addScriptTag({path:'android-app/app/src/main/assets/shield/reader-overlay.js'});
    assert.equal(await page.evaluate(()=>window.__mpReader.begin()),0);
    const info=await page.evaluate(async()=>{
      const c=document.createElement('canvas');
      c.width=800;c.height=8000;c.style.width='320px';document.body.append(c);
      const reader=window.__mpReader;
      const count=reader.begin();
      const im=new Image();im.src='data:image/jpeg;base64,'+reader.tile(0);await im.decode();
      reader.render(0,[{translated:'Hello',box_2d:[10,50,90,250]}]);
      reader.finish();
      return [count, im.naturalWidth, im.naturalHeight,reader.begin()];
    });
    assert.deepEqual(info,[1,800,2420,0]);
    assert.deepEqual(await page.evaluate(()=>{
      const r=window.__mpReader,wrap=document.querySelector('.mp-android-overlay');
      r.setDark(true);r.hideOverlays();
      const hidden=getComputedStyle(wrap).visibility;
      r.restoreOverlays();
      const style=getComputedStyle(wrap.firstChild);
      return [hidden,style.visibility,style.backgroundColor,parseInt(style.fontSize)>0];
    }),['hidden','visible','rgb(25, 30, 40)',true]);
    await page.waitForTimeout(120);
    await page.evaluate(()=>document.querySelector('#head').style.height='300px');
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(()=>document.querySelector('canvas').getBoundingClientRect().top-document.querySelector('.mp-android-overlay').getBoundingClientRect().top),0);
    assert(await page.evaluate(()=>{scrollTo(0,1300);return window.__mpReader.begin()>0}));
    await page.evaluate(()=>{document.querySelector('#head').style.height='6000px';scrollTo(0,0)});
    await page.locator('.mp-android-overlay').waitFor({state:'detached'});
    await page.evaluate(()=>document.querySelector('#head').style.height='300px');
    await page.locator('.mp-android-overlay').waitFor({state:'attached'});
    assert.equal(await page.locator('.mp-android-overlay').textContent(),'Hello');
    await page.evaluate(()=>document.querySelector('canvas').remove());
    await page.locator('.mp-android-overlay').waitFor({state:'detached'});
    const full=await page.evaluate(async()=>{
      document.body.replaceChildren();
      document.body.style.margin='0';
      for(let i=0;i<15;i++){
        const c=document.createElement('canvas');
        c.width=500;c.height=i===3?6300:800;c.style.cssText='display:block;width:360px';
        document.body.append(c);
      }
      const r=window.__mpReader;
      scrollTo(0,540);
      r.fullBegin();
      let sections=0, finished=false;
      for(let i=0;i<200;i++){
        const count=r.fullNext();
        if(count===-1){finished=true;break}
        if(count<0)break;
        for(let j=0;j<count;j++){
          if(typeof r.tile(j)!=='string')throw Error('Lost tile');
          r.render(j,[]);sections++;
        }
      }
      r.finish();
      const restored=scrollY;
      r.fullBegin();let duplicate=0;
      for(let i=0;i<200;i++){const count=r.fullNext();if(count<0)break;duplicate+=count}
      r.finish();
      if(r.begin()!==0)throw Error("Visible mode repeated a full-chapter translation");
      r.finish();
      document.body.replaceChildren();
      const c=document.createElement("canvas");
      c.width=500;c.height=800;c.style.width="360px";document.body.append(c);
      r.begin();r.render(0,[],false);r.finish();
      if(r.begin()!==1) throw Error("Partial marked complete");
      r.render(0,[]);r.finish();r.fullBegin();
      if(r.fullNext()>0) throw Error("Sweep repeated visible section");
      r.finish();
      return {sections,restored,finished,duplicate};
    });
    assert(full.sections>=22 && full.restored===540 && full.finished && !full.duplicate,JSON.stringify(full));
    console.log('Full chapter sweep',full);
    console.log('Android reader passed: empty, proportional slicing, resume, lazy layout, scroll and cleanup.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});