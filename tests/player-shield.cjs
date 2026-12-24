// A disposable extension profile and two independent HTTP origins. No production ad servers contacted.
const assert=require('node:assert/strict'), fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright-core');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ink-player-'));
const media='#EXTM3U\n#EXTINF:3,\nfirst.ts\n#EXT-X-CUE-OUT:8\n#EXTINF:8,\ncommercial.ts\n#EXT-X-CUE-IN\n#EXT-X-DISCONTINUITY\n#EXTINF:1,\nhttps://proxy.cdn.yandex.net/ad.ts\n#EXT-X-DISCONTINUITY\n#EXTINF:2,\nsecond.ts\n#EXT-X-ENDLIST\n';
let adHits=0;
const server=http.createServer((req,res)=>{
  res.setHeader('Content-Type','text/html; charset=utf-8');
  if(req.url.includes('.m3u8')){
    res.setHeader('Content-Type','application/vnd.apple.mpegurl');
    return res.end(req.url.includes('ordinary')?media.replaceAll('proxy.cdn.yandex.net','media.example').replaceAll('CUE-','OTHER-'):media);
  }
  if(req.url.includes('vast.xml')){adHits++;return res.end('not stubbed')}
  if(req.url==='/embed')return res.end('<style>*{margin:0}video{background:black;width:380px;height:240px}#trap{position:absolute;top:0;left:0;width:350px;height:230px;opacity:0}button{position:absolute;top:170px;left:4px;width:80px;height:38px}</style><video muted controls></video><a id="trap" href="/adclick" target="_blank"></a><button id="play">Play</button><a id="auto" target="_blank" href="/new">test</a><script>const video=document.querySelector("video"),canvas=document.createElement("canvas");play.onclick=()=>{video.srcObject??=canvas.captureStream(5);window.open("/adclick");if(video.paused){video.play();canvas.getContext("2d").fillRect(0,0,10,10);play.textContent="Pause"}else{video.pause();play.textContent="Play"}};</script>');
  res.end('<title>Chapter</title><iframe width="410" height="300" src="http://localhost:'+server.address().port+'/embed"></iframe><a href="/next" id="next">Next chapter</a><iframe id="help" src="http://localhost:'+server.address().port+'/support"></iframe>'.replace(req.url==='/support'?/.*/s:/^$/,'Support'));
});
(async()=>{
 await new Promise(ok=>server.listen(0,ok));
 let ctx;
 try{
  const manifest=JSON.parse(fs.readFileSync('manifest.json'));
  const ids=new Set();
  for(const {path:file} of manifest.declarative_net_request.rule_resources){
    const local=new Set();
    for(const r of JSON.parse(fs.readFileSync(file))){assert(!local.has(r.id));local.add(r.id);ids.add(r.id)}
  }
  // Grant site access in the disposable copy. Feedback is for verifying actual DNR matches only.
  manifest.permissions.push('declarativeNetRequestFeedback');
  manifest.host_permissions=manifest.optional_host_permissions;manifest.optional_host_permissions=[];
  for(const dir of ['dist','shield','icons'])fs.cpSync(dir,path.join(root,dir),{recursive:true});
  for(const f of ['browser.js','popup.html','options.html'])fs.copyFileSync(f,path.join(root,f));
  fs.writeFileSync(path.join(root,'manifest.json'),JSON.stringify(manifest));
  ctx=await chromium.launchPersistentContext('',{headless:true,executablePath:process.env.CHROMIUM_PATH,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging']});
  const pipe=await ctx.browser().newBrowserCDPSession();
  const {id}=await pipe.send('Extensions.loadUnpacked',{path:root});await pipe.detach();
  const popup=await ctx.newPage();await popup.goto('chrome-extension://'+id+'/popup.html');
  const setting=on=>popup.evaluate(async on=>chrome.runtime.sendMessage({action:'inkShield',op:'toggle',on}),on);
  const state=await setting(true);
  assert.equal(state?.state?.on,true,JSON.stringify(state?.error));
  const mode=process.env.PLAYER_MODE||'pro';
  const config=await popup.evaluate(mode=>chrome.runtime.sendMessage({action:'inkShield',op:'mode',mode,enable:true}),mode);
  assert.equal(config.state.mode,mode);
  console.log('Testing '+mode);
  const rules=await popup.evaluate(()=>chrome.declarativeNetRequest.getDynamicRules());
  assert.equal(new Set(rules.map(r=>r.id)).size,rules.length);
  const player=rules.filter(r=>r.priority>=10002&&r.priority<=10004);
  assert.equal(player.length,5);
  for(const [url,type,priority] of [['https://proxy.cdn.yandex.net/movie.mp4','media',10002],['https://imasdk.googleapis.com/js/sdkloader/ima3.js','script',10004],['https://other.test/vast.xml','xmlhttprequest',10003],['https://cdn.cloudfront.net/content.m3u8','xmlhttprequest',0]]){
    const hits=await popup.evaluate(({url,type})=>chrome.declarativeNetRequest.testMatchOutcome({url,type,initiator:'https://watch.test'}),{url,type});
    const match=player.find(rule=>hits.matchedRules.some(r=>r.ruleId===rule.id));
    assert.equal(match?.priority||0,priority,url);
  }
  console.log('PASS DNR domain blocks, SDK and XML redirects, shared CDN, per-ruleset ID uniqueness');
  const p=await ctx.newPage();
  const base='http://127.0.0.1:'+server.address().port;
  p.setDefaultTimeout(10000);await p.goto(base,{timeout:30000});
  const f=p.frames().find(x=>x.url().endsWith('/embed'));
  assert.ok(f);await f.waitForFunction(()=>window.__mpPlayerShield===true);
  await f.waitForFunction(()=>getComputedStyle(document.querySelector('#trap')).pointerEvents==='none' && !document.querySelector('#trap').getClientRects().length);
  const pages=ctx.pages().length;
  await f.click('#play');assert.equal(await f.textContent('#play'),'Pause');
  await f.waitForFunction(()=>!document.querySelector('video').paused && document.querySelector('video').readyState>=2);
  await f.click('#play');assert.ok(await f.evaluate(()=>document.querySelector('video').paused));
  assert.equal(await f.evaluate(()=>{document.querySelector('#auto').click();return window.open('/adclick')===null}),true);
  for(const stage of [p,f]){
    await stage.evaluate(()=>{
      const v=document.querySelector("video,iframe");v.setAttribute("allowfullscreen","");
      const mk=(id,html,style,cls='')=>{
        const el=document.createElement('div');el.id=id;el.className=cls;el.innerHTML=html;
        el.style.cssText='position:absolute;z-index:4000;'+style;document.body.append(el);
      };
      mk('adTest','<a target="_blank" href="/adclick"><img alt="Buy"></a><button>×</button>','left:12px;top:15px;width:110px;height:50px','ad-banner');
      mk('mask','<a target="_blank" href="/promo"><img alt="Go"></a>','left:5px;top:5px;width:370px;height:235px;opacity:0');
      mk('settings','<button>Quality</button>','left:60px;top:50px;width:160px;height:80px','player-controls');
    });
    await stage.waitForFunction(()=>!document.querySelector('#adTest').offsetWidth&&!document.querySelector('#mask').offsetWidth);
    assert.ok(await stage.locator('#settings').isVisible());
    await stage.evaluate(()=>{const el=document.querySelector('#adTest');el.className='video-captions';el.textContent='Episode one'});
    await stage.waitForFunction(()=>document.querySelector('#adTest').offsetWidth>0);
    await stage.evaluate(()=>document.querySelector('#adTest').className='ima-ad-container');
    await stage.waitForFunction(()=>!document.querySelector('#adTest').offsetWidth);
  }
  console.log('PASS nested transparent trap, visible corner popup, parent frame overlays, dynamic ad replacement, legitimate settings');
  if(await f.evaluate(()=>!!window.navigation)){
    await f.evaluate(()=>{location.href='/adclick/redirect'});
    await p.waitForTimeout(200);
    assert.ok(f.url().endsWith('/embed'));
  }
  const values=await f.evaluate(async()=>{
    const xhr=u=>new Promise((resolve,reject)=>{const x=new XMLHttpRequest();x.open('GET',u);x.onload=()=>resolve([x.status,x.responseText,x.response]);x.onerror=reject;x.send()});
    const r=await fetch('/vast.xml');
    return [r.status,await r.text(),await xhr('/vast.xml'),await (await fetch('/test.m3u8')).text(),await xhr('/test.m3u8'),await(await fetch('/ordinary.m3u8')).text()];
  });
  const xml=fs.readFileSync('shield/stubs/vast.xml','utf8');
  assert.equal(values[0],200);assert.equal(values[1],xml);assert.deepEqual(values[2],[200,xml,xml]);
  const edited=values[3];assert.match(edited,/first.ts/);assert.match(edited,/second.ts/);assert.doesNotMatch(edited,/ad\.ts|commercial|CUE-/);
  assert.deepEqual(values[4],[200,edited,edited]);assert.equal(values[5],media.replaceAll('proxy.cdn.yandex.net','media.example').replaceAll('CUE-','OTHER-'));
  assert.equal(ctx.pages().length,pages);assert.equal(adHits,0);
  console.log('PASS cross-origin MAIN marker, click layer, video play/pause, no popup, VAST 200 fetch/XHR, marked and ordinary HLS');
  assert.equal((await setting(false)).state.on,false);
  await f.waitForFunction(()=>!window.__mpPlayerShield);
  assert.equal(await f.evaluate(()=>document.querySelector('#trap').style.pointerEvents),'');
  assert.equal(await f.evaluate(()=>document.querySelector('#trap').style.display),'');
  assert.equal(await f.evaluate(async()=>await(await fetch('/vast.xml')).text()),'not stubbed');
  assert.ok(await f.locator('#adTest').isVisible());
  await p.click('#next');assert.equal(p.url(),base+'/next');
  console.log('PASS Shield off, original player styles and network restored, top chapter link');
 }finally{await ctx?.close();server.closeAllConnections();server.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
