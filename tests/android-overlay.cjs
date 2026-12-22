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
    await page.waitForTimeout(120);
    await page.evaluate(()=>document.querySelector('#head').style.height='300px');
    await page.waitForTimeout(120);
    assert.equal(await page.evaluate(()=>document.querySelector('canvas').getBoundingClientRect().top-document.querySelector('.mp-android-overlay').getBoundingClientRect().top),0);
    assert(await page.evaluate(()=>{scrollTo(0,1300);return window.__mpReader.begin()>0}));
    await page.evaluate(()=>document.querySelector('canvas').remove());
    await page.locator('.mp-android-overlay').waitFor({state:'detached'});
    console.log('Android reader passed: empty, proportional slicing, resume, lazy layout, scroll and cleanup.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});