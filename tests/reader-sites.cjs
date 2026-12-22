// Opt-in public reader smoke tests. No credentials, API calls or artwork saved.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright-core');
const [mode,...links]=process.argv.slice(2);
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'mp-reader-sites-'));
const hosts=['comix.to','manhwabuddy.com','mangaforfree.com','toongod.org','www.webtoons.com','mangaplus.shueisha.co.jp','comix.li','www.youtube.com','www.wikipedia.org','www.theguardian.com'];
const allowed=h=>hosts.includes(h)||hosts.includes(h.replace(/^www\./,''));
(async()=>{
 let ctx;
 try{
  for(const name of fs.readdirSync('.').filter(s=>/^[\w.-]+\.(html|css|js)$/.test(s)).concat(['icons','shield','dist','vendor/jszip.min.js']))fs.cpSync(name,path.join(dir,name),{recursive:true});
  const ui=path.join(dir,mode==='spread'?'dist/arc3-content.js':'dist/v18-content.js');
  fs.writeFileSync(ui,fs.readFileSync(ui,'utf8').replace('function getRealImageSrc(img) {',
     'globalThis.probePanel={getRealImageSrc,getBase64Image,send17};function getRealImageSrc(img) {'));
  const m=JSON.parse(fs.readFileSync('manifest.json'));
  m.host_permissions=hosts.flatMap(h=>['https://'+h+'/*','https://www.'+h+'/*']);
  m.host_permissions.push('https://img03.manhwabuddy.com/*','https://img01.manhwabuddy.com/*','https://webtoon-phinf.pstatic.net/*');
  // Model a user's existing optional download permission for rotating image hosts.
  if(mode==='granted')m.host_permissions.push(...['wyr.thechrisblog.site','wyr.peacefulmindspace.site','wyr.thekyleblog.site','lov.everydayessentialsco.site','lov.softheartstories.site','lov.warmhomemarket.site'].map(h=>'https://'+h+'/*'));
  if(mode==='ads')m.host_permissions=m.optional_host_permissions;
  m.optional_host_permissions=[];
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(m));
  const brave=process.env.CHROMIUM_PATH.includes('Brave');
  const args=brave?['--disable-extensions-except='+dir,'--load-extension='+dir]:['--enable-unsafe-extension-debugging'];
  ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH,headless:true,acceptDownloads:false,ignoreDefaultArgs:brave?undefined:['--disable-extensions'],args:[...args,'--mute-audio']});
  if(!brave){
    const pipe=await ctx.browser().newBrowserCDPSession();
    await pipe.send('Extensions.loadUnpacked',{path:dir});await pipe.detach();
  }
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:12000});
  await require('./tour.cjs').skip(ctx,worker);
  // Count server responses separately from the final reader result. No URLs.
  await worker.evaluate(()=>{
    const original=globalThis.fetch;
    globalThis.imageStatuses=[];
    globalThis.fetch=async function(input,options){
      const result=await original(input,options);
      if(options?.headers?.Accept?.startsWith('image/'))globalThis.imageStatuses.push(result.status);
      return result;
    };
  });
  if(mode==='ads' && process.env.SHIELD_MODE!=='off'){
    const panel=await ctx.newPage();
    await panel.goto(new URL('../popup.html',worker.url()).href);
    const resp=await panel.evaluate(mode=>chrome.runtime.sendMessage({action:'inkShield',op:'mode',mode,enable:true}),process.env.SHIELD_MODE || 'pro');
    if(!resp?.state?.on)throw Error(resp?.error||'Failed to activate');
    console.log('Shield',resp.state.mode,resp.state.count, resp.state.health);
    await panel.close();
  }
  const readers=new Set();
  let popups=0,blocked=0;
  await ctx.route('**/*',async r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.protocol==='chrome-extension:')return r.continue();
    if(/^(localhost|127\.|192\.168\.|10\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|\[)/.test(u.hostname)||u.hostname==='generativelanguage.googleapis.com')return r.abort();
    if(req.isNavigationRequest()&&!req.serviceWorker()){
      let f;try{f=req.frame()}catch{blocked++;return r.abort();}
      if(!f.parentFrame()&&(!readers.has(f.page())||!allowed(u.hostname))){blocked++;return r.abort();}
    }
    return r.continue();
  });
  async function check(url){
    const p=await ctx.newPage();readers.add(p);
    const host=new URL(url).hostname;
    if(!allowed(host))throw Error('Unexpected domain');
    p.on('popup',q=>{popups++;q.close().catch(()=>{})});
    p.on('dialog',d=>d.dismiss().catch(()=>{}));
    let filtered=0;
    p.on('requestfailed',r=>{if(r.failure()?.errorText?.includes('BLOCKED_BY_CLIENT'))filtered++;});
    const failures={};
    p.on('response',r=>{if(r.status()>=400&&r.request().resourceType()==='image')failures[r.status()]=(failures[r.status()]||0)+1;});
    try{
      const start=Date.now();
      const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:22000});
      const domMs=Date.now()-start;
      await p.waitForTimeout(3500);
      console.log(url,response?.status(),(await p.title()).slice(0,85));
      if(mode==='ads'){
        if (host==='www.youtube.com' && new URL(url).pathname==='/watch') {
          await p.evaluate(()=>{const v=document.querySelector('video'); if(v){v.muted=true;v.play().catch(()=>{})}});
          let adState=false;
          for(let n=0;n<12;n++){
            await p.waitForTimeout(1000);
            adState ||= await p.evaluate(()=>!!document.querySelector('.ad-showing,.ad-interrupting'));
          }
          console.log('Playback',adState,await p.evaluate(()=>{
            const v=document.querySelector('video');
            return {time:v?.currentTime,paused:v?.paused,ready:v?.readyState,error:v?.error?.code,
              playerError:!!document.querySelector('.ytp-error')};
          }));
        }
        const client=await ctx.newCDPSession(p);
        const before=await client.send('Runtime.getHeapUsage');
        await p.evaluate(async()=>{for(let n=0;n<10;n++){scrollBy(0,innerHeight*.6);await new Promise(r=>setTimeout(r,150))}});
        await client.send('HeapProfiler.collectGarbage');
        const after=await client.send('Runtime.getHeapUsage');
        await client.detach();
        console.log({domMs,heapMB:[before,after].map(h=>+(h.usedSize/1048576).toFixed(1)),filtered,...await p.evaluate(()=>({
          panelImages:[...document.images].filter(i=>i.naturalHeight>=480 && i.naturalWidth>=300).length,
          text:document.body?.innerText.length,hidden:document.querySelectorAll('[data-ink-screen-ad]').length,
          images:[...document.images].filter(i=>i.naturalWidth>=180).length,
          video:document.querySelectorAll('video').length,wall:/disable (your )?ad ?block|turn off (your )?ad ?block/i.test(document.body?.innerText||'')
        }))});
      }else if(mode==='list'){
        console.log(host,await p.evaluate(()=>[...new Set(Array.from(document.links,a=>a.hostname===location.hostname?a.pathname+a.search:a.href.startsWith('https://comix')?a.hostname:'').filter(s=>s&&/comix|chapter|episode|read\/|viewer|manga\/|manhwa\/|title_no|comic\//i.test(s)))].slice(0,10)));
      }else if(response?.ok())await inspect(p,worker,()=>popups,failures,()=>blocked);else process.exitCode=1;
    }catch(e){process.exitCode=1;console.log(host,e.message.split('\n')[0].slice(0,150));}
    finally{await p.close().catch(()=>{});}
  }
  const urls=links.length?links:hosts.slice(0,6).map(h=>'https://'+h+'/');
  if(mode==='list'){while(urls.length)await Promise.all(urls.splice(0,3).map(check));}
  else for(const u of urls)await check(u);
 }finally{
  await ctx?.close();
  if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('mp-reader-sites-'))fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});

async function inspect(p,w,popups,failures,blocked){
  await p.bringToFront();
  console.log('final',new URL(p.url()).hostname);
  const id=await w.evaluate(async ({url,engine})=>{
    const t=(await chrome.tabs.query({})).find(t=>t.url===url);if(!t)throw Error('Reader moved');
    await openEngine(t.id,engine);
    return t.id;
  },{url:p.url(),engine:mode==='spread'?'arc3':18});
  const action=(op,i=0)=>w.evaluate(async({id,op,i})=>{
    const [res]=await chrome.scripting.executeScript({target:{tabId:id},args:[op,i],func:async(op,i)=>{
      const {getRealImageSrc,getBase64Image,send17}=globalThis.probePanel;
      const all=MangaCore.sourceElements().filter(el=>!el.closest('#gemini-manga-hud')&&el.matches('img,canvas')&&el.width>=200&&(el.height>=150||!el.naturalWidth));
      const host=el=>{try{return new URL(getRealImageSrc(el)).hostname||'inline'}catch{return 'unknown'}};
      if(op==='info')return {count:all.length,loaded:all.filter(el=>el.naturalWidth>150||el.tagName==='CANVAS').length,hosts:[...new Set(all.map(host))].slice(0,5),first:all.slice(0,4).map(el=>[el.tagName,el.width,el.height,el.naturalWidth,el.naturalHeight,el.className.slice(0,30)])};
      const el=all[i];if(!el)return null;
      if(op==='scroll'){el.scrollIntoView({block:'center'});return true}
      if(op==='probe'){
        const imageUrl=getRealImageSrc(el),base64Data=await getBase64Image(el);
        if(imageUrl!==getRealImageSrc(el))return {changed:true};
        const result=await send17({action:'translateImage',imageUrl,base64Data,cacheOnly:true,targetLang:'English',enableSlicing:true});
        const r=el.getBoundingClientRect(),x=Math.round(r.left+r.width*.35),y=Math.round(Math.max(30,(Math.max(r.top,0)+Math.min(r.bottom,innerHeight))/2));
        const top=document.elementFromPoint(x,y);
        return {top:top?.tagName,shields:document.querySelectorAll('[data-mp-panel-shield]').length,host:host(el),loaded:el.naturalWidth,local:!!base64Data,miss:result?.cacheMiss,error:result?.error?.slice(0,95),click:document.elementFromPoint(x,y)===el&&r.height>=150&&el.naturalWidth>=200?[x,y]:null};
      }
    }});
    return res.result;
  },{id,op,i});
  const reject=p.locator('#onetrust-reject-all-handler');
  if(await reject.isVisible())await reject.click({timeout:2000}).catch(()=>{});
  const info=await action('info');console.log(JSON.stringify(info));
  const initial=popups(),initialBlocked=blocked(),start=p.url();
  let clicks=0,processed=0;
  for(const i of (mode==='spread'?[0,Math.floor(info.count/2),info.count-1]:[0,1,2])){
    if(!await action('scroll',i))break;
    await p.waitForTimeout(850);
    const data=await action('probe',i);
    console.log(i,JSON.stringify(data));
    if(data?.miss&&!data.error)processed++;
    if(data?.click){
      await p.mouse.click(...data.click);clicks++;await p.waitForTimeout(850);
      if(p.url()!==start)break;
    }
  }
  const status=await w.evaluate(()=>globalThis.imageStatuses.splice(0));
  const summary={processed,clicks,popups:popups()-initial,navigated:p.url()!==start,blocked:blocked()-initialBlocked,status,failures};
  if(processed!==3||summary.popups||summary.navigated||summary.blocked)process.exitCode=1;
  console.log(JSON.stringify(summary));
}
