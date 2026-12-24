'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('playwright-core');
const code=fs.readFileSync('android-app/app/src/main/assets/shield/reader-overlay.js','utf8');
(async()=>{
 const b=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_PATH});
 try{
  const p=await b.newPage({viewport:{width:390,height:780},isMobile:true,hasTouch:true});
  const fixture=await p.evaluate(()=>{
    const c=document.createElement('canvas');c.width=580;c.height=880;
    c.getContext('2d').fillRect(30,20,300,340);
    return c.toDataURL('image/jpeg').split(',')[1]
  });
  let inflight=0,peak=0;
  await p.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width"><body style="margin:0"></body>'});
    if(url.hostname==='restricted.test'&&route.request().headers().origin)return route.abort();
    inflight++;peak=Math.max(peak,inflight);
    await new Promise(r=>setTimeout(r,45));
    inflight--;
    return route.fulfill({contentType:'image/jpeg',body:Buffer.from(fixture,'base64'),headers:url.hostname==='restricted.test'?{'Access-Control-Allow-Origin':'https://other.test'}:{'Access-Control-Allow-Origin':'*'}});
  });
  await p.goto('https://reader.test/');
  await p.evaluate(code);
  const results=await p.evaluate(async()=>{
    const r=window.__mpReader;
    const wait=ms=>new Promise(ok=>setTimeout(ok,ms));
    const expect=(value,msg)=>{if(!value)throw Error(msg)};
    function image(i){
      const img=new Image();
      img.width=380;img.height=600;img.style.display='block';
      img.dataset.src='https://cdn.test/'+i;
      document.body.append(img);return img;
    }
    async function drain(lanes){
      let sent=0;
      for(let n=0;n<240;n++){
        const size=r.hybridNext(lanes);
        if(size<0){expect(size===-1,'incomplete '+size);r.finish();return sent}
        if(!size){await wait(25);continue}
        expect(size<=12,'metadata budget');
        for(let j=0;j<size;j+=lanes)await Promise.all(Array.from({length:Math.min(lanes,size-j)},async(_,k)=>{
          const index=j+k;
          let v=r.hybridTile(index);
          for(let t=0;t<160&&v==='wait';t++){await wait(12);v=r.hybridTile(index)}
          expect(typeof v==='string'&&v.startsWith('/9j/'),'direct JPEG');
          expect(r.render(index,[{translated:'ok',box_2d:[30,30,140,200]}]),'render');
          sent++;
        }));
      }
      throw Error('did not settle');
    }
    const imgs=Array.from({length:8},(_,i)=>image(i));
    expect(r.hybridBegin()===8,'lazy discovery');
    scrollTo(0,700);
    setTimeout(()=>image(8),55);
    expect(await drain(2)===9,'late lazy discovery');
    expect(scrollY===700,'changed reading position');
    imgs[0].src=imgs[0].dataset.src;await imgs[0].decode();
    scrollTo(0,0);await wait(120);
    expect(document.querySelector('.mp-android-overlay')?.textContent==='ok','lazy overlay missing');
    r.hybridBegin();expect(await drain(1)===0,'resume duplicated');
    imgs[1].dataset.src='https://cdn.test/replaced';
    r.hybridBegin();expect(await drain(1)===1,'replaced image not retried');
    document.body.replaceChildren();
    const img=image(0);img.removeAttribute('data-src');
    img.src='https://restricted.test/panel';await img.decode();
    r.hybridBegin();let size=0;
    for(let i=0;i<70&&!size;i++){size=r.hybridNext(1);await wait(20)}
    expect(size>0,'no fallback');
    const rect=r.hybridTile(0);
    expect(Array.isArray(rect)&&r.cropMatches(0,rect),'invalid crop '+JSON.stringify([size,typeof rect,Array.isArray(rect)?rect:null,img.getBoundingClientRect(),innerHeight]));
    img.style.marginTop='40px';
    expect(!r.cropMatches(0,rect),'stale crop accepted');
    window.dispatchEvent(new Event('touchstart'));
    expect(r.hybridNext(1)===-3,'manual interruption');
    r.finish();
    document.body.replaceChildren();
    image(11);r.hybridBegin();r.hybridNext(1);r.finish();
    await wait(150);expect(r.hybridTile(0)===null,'late job');
    document.body.replaceChildren();
    const parent=document.createElement('div');parent.style.cssText='overflow:auto;height:470px';document.body.append(parent);
    function panel(){const c=document.createElement('canvas');c.width=400;c.height=780;c.style.width='375px';parent.append(c)}
    panel();panel();
    parent.onscroll=()=>{if(parent.scrollTop&&parent.children.length<5)panel()};
    r.hybridBegin();expect(await drain(1)===5,'nested lazy discovery');
    expect(parent.scrollTop===0,'nested scroll restoration');
    document.body.replaceChildren();
    parent.className='zao-surface';parent.replaceChildren();
    parent.onscroll=null;
    document.body.append(parent);
    const label=document.createElement('div');
    label.className='Viewer-module_pageNumber_qa';label.textContent='1 / 3';
    document.body.append(label);
    function slot(banner){
      const holder=document.createElement('div');
      holder.className='zao-page '+(banner?'zao-html-container':'');
      parent.append(holder);
      const canvas=document.createElement('canvas');canvas.width=360;canvas.height=600;
      if(!banner)canvas.className='zao-image';
      holder.append(canvas);
    }
    slot(false);slot(true);
    expect(r.hybridBegin()===1,'included banner');
    let status;
    for(let i=0;i<90;i++){
      status=r.hybridNext(1);
      if(status<0)break;
    }
    expect(status===-2,'incomplete site counter reported success');
    r.finish();
    slot(false);r.hybridBegin();
    expect(await drain(2)===2,'banner exclusion or delayed pages failed');
    for(let i=0;i<2;i++){
      const page=document.createElement('div');
      page.className='zao-page';
      page.innerHTML='<div class="zao-html-container" style="height:280px"></div>';
      parent.append(page);
    }
    label.textContent='1 / 9';
    r.hybridBegin();
    for(let i=0;i<100;i++){
      status=r.hybridNext(1);
      if(status<0)break;
    }
    expect(status===-4,'unverified footer conflated with image failure');
    r.finish();
    return 'lazy URLs, append, read position, resume, replacement, crop consent boundary, stale crop, touch, cancellation, nested scrolling';
  });
  assert.equal(peak,2);
  console.log('Passed',results,'peak simultaneous detached requests',peak);
 }finally{await b.close()}
})().catch(e=>{console.error(e.message.slice(0,240));process.exitCode=1});
