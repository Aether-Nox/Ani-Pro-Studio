// A disposable extension profile and two independent HTTP origins. Public Anikoto page checks, no video requests or downloads.
const assert=require('node:assert/strict'), fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright-core');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'ink-player-'));
(async()=>{let ctx;try{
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
  ctx=await chromium.launchPersistentContext('',{headless:true,acceptDownloads:false,executablePath:process.env.CHROMIUM_PATH,ignoreDefaultArgs:['--disable-extensions'],args:['--mute-audio','--autoplay-policy=user-gesture-required','--enable-unsafe-extension-debugging']});
  const pipe=await ctx.browser().newBrowserCDPSession();
  const {id}=await pipe.send('Extensions.loadUnpacked',{path:root});await pipe.detach();
  const popup=await ctx.newPage();await popup.goto('chrome-extension://'+id+'/popup.html');
  const mode=process.env.MODE||'fortress';
  const st=await popup.evaluate(mode=>chrome.runtime.sendMessage({action:'inkShield',op:mode==='off'?'toggle':'mode',mode,enable:true,on:false}),mode);
  if(mode!=='off')assert.equal(st.state.mode,mode);assert.equal(st.state.on,mode!=='off');
  const p=await ctx.newPage();let extras=0;
  ctx.on('page',q=>{extras++;q.close().catch(()=>{})});
  if(process.env.MDN_VIDEO){
    await p.goto('https://developer.mozilla.org/shared-assets/videos/flower.mp4',{waitUntil:'domcontentloaded'});
    await p.waitForFunction(()=>window.__mpPlayerShield&&document.querySelector('video')?.readyState>=2);
    const result=await p.evaluate(async()=>{
      const v=document.querySelector('video');v.muted=true;v.currentTime=0;
      await v.play();await new Promise(ok=>setTimeout(ok,800));
      const progressed=v.currentTime;v.pause();v.currentTime=Math.min(v.duration*.5,2);
      return {progressed,paused:v.paused,seek:v.currentTime};
    });
    console.log('MDN CC0 video',mode,result,'extra pages',extras);
    assert.ok(result.progressed>0&&result.paused&&result.seek>0);assert.equal(extras,0);return;
  }
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.resourceType()==='media'||/\.(m3u8|mp4|ts|mp3|mpd|m4s|webm|aac)$/i.test(u.pathname))return r.abort();
    if(req.isNavigationRequest()&&!req.frame().parentFrame()&&!['anikototv.bz','www.anikototv.bz'].includes(u.hostname))return r.abort();
    return r.continue();
  });
  p.on("framenavigated",f=>console.log("location",f.url().split(/[?#]/)[0].slice(0,115)));p.on('response',r=>{if(r.request().isNavigationRequest()||r.status()>=400&&r.request().resourceType()==='xhr')console.log(r.status(),r.url().split(/[?#]/)[0].slice(0,110))}); const res=await p.goto(new URL(process.env.WATCH_PATH||'/','https://anikototv.bz/').href,{waitUntil:'domcontentloaded',timeout:30000});
  if(process.env.CLICK_EPISODE){
    const episodes=p.locator('a[href*="/watch/"]');
    const episode=episodes.filter({visible:true}).first();
    if(await episode.count())await episode.click({timeout:8000});
  }
  await p.waitForTimeout(4500);
  console.log(mode,res.status(),await p.title(),'extra pages',extras);
  console.log(await p.evaluate(()=>[...new Set([...document.links].filter(l=>l.origin===location.origin).map(l=>l.pathname))].slice(0,13)));
  for(const f of p.frames())console.log(new URL(f.url()).hostname,await f.evaluate(()=>({marker:window.__mpPlayerShield,video:document.querySelectorAll('video').length,players:[...document.querySelectorAll('[id*=player],[class*=player], [class*=server]')].map(x=>x.id||x.className).slice(0,8),ads:[...document.querySelectorAll('[class*="advert"],[class*="ad-"],[id*="ad-"],[class*="popup"]')].filter(x=>x.offsetWidth).map(x=>x.id||x.className).slice(0,8)})).catch(()=>null));
 }finally{await ctx?.close();fs.rmSync(root,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message.slice(0,160));process.exitCode=1});
