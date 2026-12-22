// Public-looking fixture hosts resolve only to this test's loopback server.
const assert=require('node:assert/strict');
const icon=require('node:fs').readFileSync('icons/ink128.png');
let seen=[];
exports.serve=(req,res)=>{
  const port=req.socket.localPort;
  const origin='http://comic.test:'+port+'/';
  if(req.url.startsWith('/img')){
    const {referer,cookie}=req.headers;
    if(!req.headers.accept.includes('image/apng')){
      seen.push({url:req.url,referer,cookie});
      if(req.url.includes('denied')||referer!==origin){
        res.writeHead(403,{'Cache-Control':'no-store'});res.end('Rejected');return;
      }
    }
    res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'no-store'});res.end(icon);return;
  }
  const image=(host,name)=>'<img style="display:block;width:330px;height:350px" src="http://'+host+'.test:'+port+'/img-'+name+'">';
  res.writeHead(200,{'Content-Type':'text/html','Referrer-Policy':'no-referrer'});
  res.end('<div id="reader">'+image('art','ok')+
    Array.from({length:16},(_,i)=>image('art','denied'+i)).join('')+
    image('other','no-grant')+image('comic','local')+'</div>'+
    '<script>window.hits=0;reader.onmousedown=()=>hits++;reader.onclick=()=>{hits++;window.open("about:blank")}</script>');
};
exports.run=async(ctx,worker,port)=>{
  await worker.evaluate(async()=>{
    await chrome.storage.session.set({customGeminiKey:'fake-key-for-ink-tests-only'});
    globalThis.discoverModels=async()=>['fake-flash'];
    globalThis.fetchTextWithTimeout=async()=>{
      const text=JSON.stringify({detectedLanguage:'Korean',translations:[{s:'안녕하세요',t:'Hello',original_text:'안녕하세요',translated:'Hello',box_2d:[90,100,300,440],k:'dialogue',text_type:'dialogue'}]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  const settings=await ctx.newPage();settings.setDefaultTimeout(4800);
  await settings.goto(new URL('../options18.html',worker.url()).href);
  await settings.click('[data-tab=storage]');
  await settings.fill('.i-host-access input','https://*.test/');
  assert.equal(await settings.inputValue('.i-host-access input'),'https://*.test/');
  await settings.click('.i-host-access button');
  assert.match(await settings.innerText('.i-host-access output'),/Enter just/);
  await settings.fill('.i-host-access input','http://art.test:'+port);
  await settings.click('.i-host-access button');
  await settings.waitForFunction(()=>document.querySelector('.i-host-access output').textContent.includes('Access granted'));
  await settings.close();
  for(const engine of [18,16,17,'arc','arc3']){
    const page=await ctx.newPage();page.setDefaultTimeout(30000);
    await page.goto('http://comic.test:'+port+'/read?private=secret');
    assert(await page.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth>0)));
    await page.bringToFront();
    await worker.evaluate(async version=>{
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      await openEngine(tab.id,version);
    },engine);
    await page.waitForSelector('[data-ink=comics]');
    await page.evaluate(()=>{
      const box=document.createElement('div'),frame=document.createElement('iframe'),link=document.createElement('a');
      link.href='/ad';link.id='ad-link';box.id='ad-box';
      box.style.cssText=link.style.cssText='position:fixed;inset:0;z-index:2147483647';
      frame.title='offer';
      frame.style.cssText='width:100%;height:100%;border:0';
      box.append(frame);document.body.append(link,box);
      frame.contentDocument.body.onclick=()=>window.hits++;
    });
    await page.evaluate(()=>Object.assign(document.querySelector('#reader img').style,{width:'900px',height:'600px'}));
    await page.waitForFunction(()=>document.querySelectorAll('[data-mp-panel-shield]').length===2,null,{timeout:2500});
    await page.mouse.click(55,80);
    assert.equal(await page.evaluate(()=>window.hits),0);
    await page.evaluate(()=>{
      document.querySelector('#ad-link').remove();document.querySelector('#ad-box').remove();
      const f=document.createElement('iframe');
      f.id='real-frame';f.style.cssText='position:fixed;inset:0;z-index:2147483647;width:100%;height:100%';
      document.body.append(f);f.contentDocument.body.innerHTML='<form><button>OK</button></form>';
    });
    await page.waitForTimeout(260);
    assert.equal(await page.getAttribute('#real-frame','data-mp-panel-shield'),null);
    await page.evaluate(()=>document.querySelector('#real-frame').remove());
    seen=[];
    page.on('dialog',d=>d.accept());
    await page.click('#ctrl-start-btn');
    await page.waitForFunction(()=>document.querySelector('#hud-logs').textContent.includes('API generation calls')).catch(async e=>{console.log((await page.textContent('#hud-logs')).slice(-880),seen.slice(0,4));throw e;});
    const logs=await page.textContent('#hud-logs');
    const attempts=seen.filter(r=>r.url==='/img-ok');
    assert.deepEqual(attempts.map(r=>r.referer),[undefined,'http://comic.test:'+port+'/'],logs.slice(-700)+JSON.stringify(attempts));
    assert(!seen.some(r=>r.cookie||r.referer?.includes('secret')||r.url.includes('no-grant')||r.url.includes('local')),JSON.stringify(seen.slice(-5))+logs.slice(-600));
    assert.match(logs,/CDN permission required for http:\/\/other\.test/);
    assert.match(logs,/blocked downloads left pending/);
    assert.doesNotMatch(logs,/Panel 1 Error/);
    assert(seen.length<=16,seen.length);
    assert.equal(await page.locator('[data-translated=queued]').count(),0);
    assert.equal(await worker.evaluate(async()=>(await chrome.declarativeNetRequest.getSessionRules()).length),0);
    const center=await ctx.newPage();
    await center.goto(new URL('../options18.html',worker.url()).href);
    await center.click('[data-tab=storage]');
    await center.click('.i-host-review button:first-child');
    const checkbox=center.locator('.i-host-choices input');
    await checkbox.waitFor({timeout:3500});
    assert.equal(await checkbox.inputValue(),'http://other.test/*');
    assert(!await checkbox.isChecked());
    await checkbox.check();assert(await center.locator('.i-host-review button').last().isEnabled());
    await center.close();
    await page.click('#hud-minimize-btn');
    const popup=page.waitForEvent('popup');
    await page.mouse.click(55,80);
    await (await popup).close();
    assert.equal(await page.evaluate(()=>window.hits),2);
    await page.close();
    console.log(engine,'image retries, permission, click guard, cleanup and partial chapter passed');
  }
};
