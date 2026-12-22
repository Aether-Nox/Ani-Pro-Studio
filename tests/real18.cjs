// Optional paid integration check. Run explicitly with named public fixtures only.
// Key material goes to ephemeral extension session storage. Never trace requests.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),os=require('node:os');
const {chromium}=require('playwright-core');
const engine=process.env.MANGA_ARC==='3'?'arc3':process.env.MANGA_ARC==='1'?'arc':18;
const samples=path.resolve('node_modules/mp18runtime/real');
const allowed=/^(?:(?:ko|ja)(?:pair)?\.webm|(?:ko|ja)talk\.wav|(?:manga|ja\d|kr\d|en\d)\.jpg|manhwa\d\.png)$/;
const mode=process.argv[2],names=process.argv.slice(3);
if((!names.length&&mode!=='chapters')||!names.every(n=>allowed.test(n))||!['live','ahead','sync','comic','chapters','prepare','voices','turns'].includes(mode))throw Error('Choose a fixture');
const paid=!['prepare','voices','turns'].includes(mode);
if(paid&&process.env.MANGA_REAL_TEST!=='yes')throw Error('Enable MANGA_REAL_TEST=yes for paid Gemini checks');
const keys=paid?[...new Set(fs.readFileSync('.env','utf8').match(/(?:AIza|AQ\.)[a-zA-Z0-9_.-]{16,}/g)||[])]:[];
const key=keys[Number(process.env.MANGA_KEY_SLOT||1)-1];
if(paid&&!key)throw Error('Set one project .env key');
let calls=0;
const server=http.createServer((req,res)=>{
  const file=req.url.slice(1);
  if(!file)return res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><meta charset=utf-8><title>Local language fixture</title><body></body>');
  if(!names.includes(file))return res.writeHead(404).end();
  const src=path.join(samples,file),size=fs.statSync(src).size;
  const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)/);
  const start=Number(range?.[1]||0),end=Math.min(size-1,Number(range?.[2]||size-1));
  if(start>end)return res.writeHead(416).end();
  res.writeHead(range?206:200,{'content-type':file.endsWith('wav')?'audio/wav':file.endsWith('webm')?'video/webm':file.endsWith('png')?'image/png':'image/jpeg','Accept-Ranges':'bytes','Content-Length':end-start+1,
    ...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})});
  fs.createReadStream(src,{start,end}).pipe(res);
});
async function run(){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'manga-real18-'));
 let ctx;
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  for(const row of fs.readFileSync('release/latest/SHA256SUMS.txt','utf8').trim().split(/\r?\n/)){
    const file=row.split('  ')[1];
    if(!/^[\w./-]+$/.test(file)||file.includes('..')||file.startsWith('/')||!file.match(/^(dist\/|vendor\/|icons\/|[\w.-]+\.(html|js|css|json)$)/))throw Error('Invalid runtime file');
    const dest=path.join(dir,file);
    fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(file,dest);
  }
  if((engine==='arc3'||['3','4'].includes(process.env.MANGA_PAIRED))&&!fs.existsSync(path.join(dir,'dist/arc3-content.js')))
    fs.copyFileSync('dist/arc3-content.js',path.join(dir,'dist/arc3-content.js'));
  const manifest=JSON.parse(fs.readFileSync('manifest.json','utf8'));
  manifest.host_permissions.push('http://127.0.0.1/*');manifest.optional_host_permissions=[];
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
  const content=path.join(dir,engine==='arc3'?'dist/arc3-content.js':engine==='arc'?'dist/arc-content.js':'dist/v18-content.js');
  fs.writeFileSync(content,fs.readFileSync(content,'utf8').replace('line.textContent=text;', 'line.textContent=text;if(text)document.dispatchEvent(new CustomEvent("fixture-render",{detail:JSON.stringify({text,ts:Date.now(),at:document.querySelector("video")?.currentTime})}));'));
  if(mode==='live'){
    // Replace the capture device in the isolated test with an actual public
    // video soundtrack. No access to any microphone or other tabs.
    if(names.length!==1)throw Error('Test one stream at a time');
    const clip='fixture'+path.extname(names[0]);fs.copyFileSync(path.join(samples,names[0]),path.join(dir,clip));
    fs.appendFileSync(path.join(dir,'dist/inference18.js'),String.raw`
navigator.mediaDevices.getUserMedia=async opts=>{
 if(opts.audio.mandatory.chromeMediaSourceId!=="fixture")throw Error();
 const ctx=new AudioContext(), player=new Audio(chrome.runtime.getURL("${clip}"));
 const dest=ctx.createMediaStreamDestination();
 ctx.createMediaElementSource(player).connect(dest);
 await ctx.resume();
 const play=async()=>{
 if(${process.env.MANGA_WARM==='1'})await new Promise(resolve=>{
   const ready=m=>{if(m.action==='fixturePlay'){chrome.runtime.onMessage.removeListener(ready);resolve();}};
   chrome.runtime.onMessage.addListener(ready);
 });
 await player.play();
 chrome.runtime.sendMessage({action:"fixtureStart",ts:Date.now()-player.currentTime*1000});
 };void play();
 const timer=setInterval(()=>{if(!dest.stream.active){clearInterval(timer);player.pause();ctx.close();}},100);
 return dest.stream;
};`);
  }
  ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH,headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--enable-unsafe-extension-debugging','--autoplay-policy=no-user-gesture-required','--mute-audio']});
  const pipe=await ctx.browser().newBrowserCDPSession();
  await pipe.send('Extensions.loadUnpacked',{path:dir});await pipe.detach();
  const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:10000});
  await require('./tour.cjs').skip(ctx,worker);
  const page=ctx.pages()[0];page.setDefaultTimeout(15000);
  page.on('dialog',d=>d.accept());
  if(paid)await worker.evaluate(async({key,mode,batch})=>{
    await chrome.storage.session.set({customGeminiKey:key});
    if(!(await translationKeys()).length)throw Error('Invalid key format');
    if(mode==='chapters'||batch.length>1){
      dynamicKeys.gemini=sanitizeKeyList(batch);
      if(dynamicKeys.gemini.length!==6)throw Error('Six distinct keys needed');
      configureTranslationPool();
    }
    if(mode==='live'){
      chrome.tabCapture.getMediaStreamId=async()=> 'fixture';
      chrome.runtime.onMessage.addListener(m=>{if(m.action==='fixtureStart')globalThis.audioStart=m.ts;});
    }
    globalThis.calls=[];
    const realFetch=globalThis.fetchTextWithTimeout;
    globalThis.fetchTextWithTimeout=async(url,o,j)=>{
      const u=new URL(url);
      if(u.origin!=='https://generativelanguage.googleapis.com')return realFetch(url,o,j);
      if(globalThis.calls.length>=(mode==="chapters"?36:24))throw Error('Test request limit');
      const entry={timeout:o.timeout,slot:batch.indexOf(new Headers(o.headers).get('x-goog-api-key'))+1,endpoint:u.pathname.split('/').pop(),start:Date.now()};
      globalThis.calls.push(entry);
      try{
        const r=await realFetch(url,o,j);
        entry.status=r.status;
        if(!r.ok)try{entry.reason=JSON.parse(r.text).error.status;}catch{}
        return r;
      }finally{entry.ms=Date.now()-entry.start;}
    };
  },{key,mode,batch:mode==='chapters'||process.env.MANGA_SIX==='1'?keys:[key]});
  if(mode==='chapters'){
    const sources=["https://comic.naver.com/webtoon/detail?titleId=20853&no=1","https://comic.naver.com/webtoon/detail?titleId=20853&no=2","https://comic.naver.com/webtoon/detail?titleId=799793&no=1","https://shonenjumpplus.com/episode/10834108156648240735","https://shonenjumpplus.com/episode/3269632237310729754"];
    const images=[];
    const reader=await ctx.newPage();
    await reader.setViewportSize({width:1350,height:1060});
    reader.on('popup',p=>p.close());
    for(const url of sources){
      await reader.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
      await reader.waitForTimeout(2800);
      const n=images.length;
      if(url.includes('naver.com')){
        for(const img of await reader.locator('img').all()){
          if(!await img.evaluate(i=>i.naturalHeight>=1400&&i.naturalWidth>=480&&i.clientWidth>=450))continue;
          await img.scrollIntoViewIfNeeded();
          await reader.waitForTimeout(300);
          images.push(await img.screenshot({timeout:5000}));
          if(images.length-n>=2)break;
        }
      }else{
        for(let step=0;step<3&&images.length===n;step++){
          if(step){await reader.keyboard.press('ArrowLeft');await reader.waitForTimeout(1400);}
          for(const canvas of await reader.locator('canvas.page-image').all()){
            const box=await canvas.boundingBox();
            if(!box||box.x<0||box.x+box.width>1351||box.height<550||box.y<0)continue;
            images.push(await canvas.screenshot({timeout:5000}));break;
          }
        }
      }
      console.log(await reader.title(),'rendered panels',images.length-n);
    }
    await reader.close();await page.bringToFront();await page.goto(origin);
    if(images.length<6)throw Error('Insufficient rendered pages');
    console.log('Sample IDs',images.map(b=>require('node:crypto').createHash('sha256').update(b).digest('hex').slice(0,12)));
    let previous=false;
    for(const selection of process.env.MANGA_PAIRED==='4'?[18,'arc','arc3']:process.env.MANGA_PAIRED==='3'?['arc3','arc',18]:process.env.MANGA_PAIRED==='1'?['arc',18]:process.env.MANGA_PAIRED==='2'?[18,'arc']:[engine]){
    if(previous&&process.env.MANGA_SPACED==='1'){
      // Keep the isolated worker alive while the service's minute window clears.
      for(let i=0;i<7;i++){
        await page.waitForTimeout(9500);
        await worker.evaluate(()=>chrome.runtime.getPlatformInfo());
      }
    }
    previous=true;
    await page.goto(origin);
    await worker.evaluate(()=>{globalThis.calls=[];});
    console.log('Engine',selection);
    for(const png of images)await page.evaluate(async b=>{
      const img=new Image();img.src='data:image/png;base64,'+b;await img.decode();
      const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
      c.getContext('2d').drawImage(img,0,0);c.style.display='block';document.body.append(c);
    },png.toString('base64'));
    await worker.evaluate(async e=>{const [t]=await chrome.tabs.query({active:true,currentWindow:true});await openEngine(t.id,e);},selection);
    const start=Date.now();await page.click('#ctrl-start-btn');
    await page.waitForFunction(()=>!document.querySelector('#ctrl-start-btn').disabled&&/Batch finished|failed|complete.*remaining/i.test(document.querySelector('#hud-logs').textContent),null,{timeout:205000}).catch(()=>{});
    console.log('batch ms',Date.now()-start);
    console.log((await page.innerText('#hud-logs')).slice(-970));
    console.log(await page.locator('body>canvas').evaluateAll(cs=>cs.map(c=>{
      const rows=JSON.parse(c.dataset.translationMap||'[]');
      const ref=rows.find(r=>/댓글|다음날|소설가|가우스생명|新連載|遠藤|怪奇/.test(r.original_text?.replace(/\s/g,'')))||rows[0];
      return [c.width,c.height,rows.length,ref?.original_text?.slice(0,25),ref?.translated?.slice(0,55)];
    })));
    console.log(await worker.evaluate(()=>globalThis.calls.filter(c=>c.endpoint.includes('generateContent')).map(c=>[c.slot,c.status,c.start-globalThis.calls[0].start,c.ms,c.timeout])));
    }
    return;
  }
  if(mode==='turns'){
    const vm=require('node:vm');
    const c=vm.createContext({});
    vm.runInContext(fs.readFileSync('src/v18/voice-match.js','utf8'),c);
    await page.goto(new URL('../inference18.html',worker.url()).href);
    for(const name of names){
      const turns=JSON.parse(fs.readFileSync(path.join(samples,name.replace('.wav','.json'))));
      const centers=[],rows=[],vectors=[],file=fs.readFileSync(path.join(samples,name));
      for(const [a,b,s] of turns){
        if(b-a<1.2||turns.some(([u,v,t])=>s!==t&&Math.min(b,v)-Math.max(a,u)>.15))continue;
        const pcm=file.subarray(44+Math.round(a*16000)*2,44+Math.round(Math.min(b,a+1.8)*16000)*2);
        const data=Buffer.concat([file.subarray(0,44),pcm]);
        data.writeUInt32LE(data.length-8,4);data.writeUInt32LE(pcm.length,40);
        const x=await page.evaluate(wav=>infer18({kind:'voice',wav}),data.toString('base64'));
        const v=x.rows?.[0]?.vector;
        if(!v){rows.push([s,0,a]);continue;}
        const sim=w=>v.reduce((n,y,i)=>n+y*w[i],0);
        const scores=[1,2].map(t=>Math.max(-1,...vectors.filter(o=>o.s===t).map(o=>sim(o.v))).toFixed(2));
        rows.push([s,c.voiceNumber(centers,v),a,...scores]);
        vectors.push({s,v});
        if(rows.length>=20)break;
      }
      console.log(name,'truth, label, start, best previous similarities',JSON.stringify(rows));
    }
    return;
  }
  if(mode==='voices'){
    const vm=require('node:vm');
    const c=vm.createContext({});
    vm.runInContext(fs.readFileSync('src/v18/voice-match.js','utf8'),c);
    await page.goto(new URL('../inference18.html',worker.url()).href);
    for(const duration of [2.8,1.8]){
      const centers=[],refs=[],rows=[];
      for(const [n,sec] of [[0,6.7],[1,.45],[0,10.3],[1,3.2],[0,13.1],[1,7],[0,16.2],[1,10.8]]){
        const pcm=fs.readFileSync(path.join(samples,names[n]+'.pcm')).subarray(Math.round(sec*32000),Math.round((sec+duration)*32000));
        const data=Buffer.concat([Buffer.alloc(44),pcm]);
        data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
        data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(16000,24);data.writeUInt32LE(32000,28);data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(pcm.length,40);
        const x=await page.evaluate(wav=>infer18({kind:'voice',wav}),data.toString('base64'));
        const v=x.rows?.[0]?.vector;
        if(!v){rows.push([n,'silence']);continue;}
        if(!refs[n])refs[n]=v;
        const score=r=>v.reduce((s,a,i)=>s+a*r[i],0).toFixed(2);
        rows.push([n+1,c.voiceNumber(centers,v),...refs.map(score),x.ms]);
      }
      console.log('comparison',duration,'expected, label, similarity to original(s), ms',rows);
    }
    return;
  }
  for(const name of names){
    await page.goto(origin);
    const video=/\.(webm|wav)$/.test(name);
    await page.evaluate(async({name,video})=>{
      window.renders=[];
      document.addEventListener('fixture-render',e=>window.renders.push(JSON.parse(e.detail)));
      const el=document.createElement(video?'video':'img');el.src='/'+name;el.width=660;
      el.muted=true;el.preload='auto';document.body.append(el);
      if(!video)await el.decode();
    },{name,video});
    if(video)await page.waitForFunction(()=>document.querySelector('video').seekable.length);
    if(mode==='prepare'){
      if(video){
        const data=await page.evaluate(async name=>{
          const ctx=new AudioContext({sampleRate:16000});
          const f=await ctx.decodeAudioData(await (await fetch('/'+name)).arrayBuffer());
          const pcm=f.getChannelData(0).slice(0,16000*30);
          const engine=process.env.MANGA_ARC==='3'?'arc3':process.env.MANGA_ARC==='1'?'arc':18;
const samples=Int16Array.from(pcm,x=>Math.round(Math.max(-1,Math.min(1,x))*32767));
          await ctx.close();return new Uint8Array(samples.buffer).toBase64();
        },name);
        fs.writeFileSync(path.join(samples,name+'.pcm'),Buffer.from(data,'base64'));
      }else{
        await page.locator('img').screenshot({path:path.join(samples,name+'.png')});
      }
      console.log('Ready',name);continue;
    }
    if(!video)await page.evaluate(()=>{
      const img=document.querySelector('body>img'),c=document.createElement('canvas');
      c.width=img.naturalWidth;c.height=img.naturalHeight;
      c.style.width='660px';c.getContext('2d').drawImage(img,0,0);img.replaceWith(c);
    });
    await worker.evaluate(async e=>{const [t]=await chrome.tabs.query({active:true,currentWindow:true});await openEngine(t.id,e);},engine);
    if(video){
      if(await page.locator('.ink-nav').count())await page.locator('.ink-nav button',{hasText:'Subtitles'}).click();
      await page.selectOption('#mp-source',name.startsWith('ja')?'Japanese':'Korean');
      await page.selectOption('#mp-mode',mode);
      if(process.env.MANGA_LABELS)await page.check('#mp18-voices');
      if(mode==='ahead'&&name==='ja.webm'){
        await page.evaluate(()=>{document.querySelector('video').currentTime=6;});
        await page.waitForFunction(()=>!document.querySelector('video').seeking);
      }
      const t=Date.now();
      if(mode==='ahead'||mode==='sync')await page.evaluate(()=>document.querySelector('video').play());
      if(mode==='sync')await page.evaluate(()=>{
        window.videoEvents=[];
        for(const event of ['pause','playing'])document.querySelector('video').addEventListener(event,e=>videoEvents.push([event,Date.now(),e.target.currentTime]));
      });
      await page.click('#mp-live');
      if(mode==='live'&&process.env.MANGA_WARM==='1'){
        await page.waitForFunction(()=>document.querySelector('#mp-live-status').textContent.includes('Listening'));
        await worker.evaluate(()=>chrome.runtime.sendMessage({action:'fixturePlay'}).catch(()=>{}));
      }
      await page.waitForFunction(()=>window.renders.length||!document.querySelector('#mp-live').innerText.startsWith('Stop'),null,{timeout:32000}).catch(()=>{});
      if(await page.evaluate(()=>window.renders.length))await page.waitForTimeout(name.endsWith('.wav')||name.includes('pair')?29500:10500);
      if(mode==='sync')console.log('Playback and caption onsets',await page.evaluate(t=>[videoEvents.map(([ev,at,pos])=>[ev,at-t,pos.toFixed(3)]),renders.map(r=>r.at.toFixed(3)).slice(0,12)],t));
      const status=await page.innerText('#mp-live-status');
      if((await page.innerText('#mp-live')).startsWith('Stop'))await page.click('#mp-live');
      const start=await worker.evaluate(()=>globalThis.audioStart)||t;
      const rows=await page.evaluate(()=>window.renders);
      if(!rows.length){console.log(name,'No subtitles rendered');process.exitCode=1;}
      else console.log(name,'first ms',rows[0].ts-Math.round(start),'last ms',rows.at(-1).ts-Math.round(start));
      console.log(name,mode,status,'input lag',Math.round(start-t),'ms',rows.filter((r,i)=>!i||i===rows.length-1||r.ts-rows[i-1].ts>440||rows[i+1]?.ts-r.ts>440).map(r=>[r.ts-Math.round(start),r.at.toFixed(2),r.text.slice(-75)]).slice(0,4));
      if(await page.isEnabled('#mp18-export')){
        const [d]=await Promise.all([page.waitForEvent('download'),page.click('#mp18-export')]);
        console.log(fs.readFileSync(await d.path(),'utf8').slice(0,800));
      }
    }else{
      const t=Date.now();
      await page.click('#ctrl-start-btn');
      await page.waitForFunction(()=>!document.querySelector('#ctrl-start-btn').disabled&&/Batch finished|failed|complete.*remaining/i.test(document.querySelector('#hud-logs').innerText),null,{timeout:65000}).catch(()=>{});
      console.log(name,Date.now()-t, (await page.innerText('#hud-logs')).split('\n').slice(-2).join(' '));
      const boxes=JSON.parse(await page.locator('body>canvas').first().getAttribute('data-translation-map')||'[]');
      console.log(boxes.map(b=>[b.original_text,b.translated]).slice(0,35));
    }
    const requests=await worker.evaluate(()=>globalThis.calls);
    console.log(requests.slice(calls).map(r=>[r.slot,r.endpoint,r.status,r.reason,r.ms]));
    calls=requests.length;
    if(requests.at(-1)?.status===429||requests.at(-1)?.status===403)break;
  }
 }finally{
  await ctx?.close();server.close();
  if(path.dirname(dir)===path.resolve(os.tmpdir())&&path.basename(dir).startsWith('manga-real18-'))fs.rmSync(dir,{recursive:true,force:true});
 }
}
run().catch(e=>{console.error('Fixture failure',e.name,String(e.message).split('\n')[0].replace(/(?:AQ\.|AIza)\S+/g,'[redacted]').slice(0,140));process.exitCode=1;});
