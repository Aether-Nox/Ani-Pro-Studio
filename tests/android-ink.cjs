'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const root=path.resolve('android-app/app/src/main/assets/ink');
const config=fs.readFileSync(path.resolve(root,'../../kotlin/com/mangapro/mobile/InkEngine.kt'),'utf8');
const csp=[...config.split('const val POLICY = ')[1].split('    }')[0].matchAll(/"([^"]+)"/g)].map(m=>m[1]).join('');
assert.match(csp,/default-src 'none'/);
const server=http.createServer((req,res)=>{
  const f=path.resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
  if(!f.startsWith(root+path.sep)||!fs.existsSync(f))return res.writeHead(404).end();
  res.setHeader('Content-Security-Policy',csp);
  res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.css':'text/css','.wasm':'application/wasm','.webp':'image/webp'})[path.extname(f)]||'application/octet-stream');
  res.end(fs.readFileSync(f));
});
(async()=>{
  let browser;
  try{
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true});
    const p=await browser.newPage({viewport:{width:393,height:852},isMobile:true,hasTouch:true});
    p.setDefaultTimeout(10000);
    let hits=0, audioHits=0, throttle=false;
    const routes=[];
    await p.exposeFunction('recordEngine', (name,arc)=>routes.push([name,arc]));
    await p.addInitScript(()=>{
      const native=Worker.prototype.postMessage;
      Worker.prototype.postMessage=function(m,...args){
        if(m?.request?.data?.action==='translateImage')window.recordEngine(m.request.action,m.request.data.arc3);
        return native.call(this,m,...args);
      };
    });
    const errors=[];
    p.on('pageerror',e=>{errors.push(e.message);console.log('error',e.message)});
    p.on('console',m=>{if(m.type()==='error')console.log('console',m.text().slice(0,135))});
    await p.context().route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.origin===origin)return r.continue();
      if(u.hostname!=='generativelanguage.googleapis.com')return r.abort();
      hits++;
      if(throttle)return r.fulfill({status:429,headers:{'Access-Control-Allow-Origin':'*'},json:{error:{code:429,status:'RESOURCE_EXHAUSTED',message:'Requests per minute. Please retry in 2s.'}}});
      const audio=r.request().postData()?.includes('Transcribe and translate spoken');
      if(audio)audioHits++;
      const response=audio?{cues:[{source:'こんにちは',text:'Hi!',startMs:10,endMs:350}]}:r.request().postData()?.includes('Translate each numbered caption')?{cues:[{id:0,text:'Hello'},{id:1,text:'Welcome'}]}:{detectedLanguage:'Japanese',translations:[{box_2d:[240,120,530,600],s:'こんにちは',t:'Hello',k:'dialogue'}]};
      return r.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*'},json:{candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(response)}]}}]}});
    });
    await p.goto(origin+'/index.html');
    await p.evaluate(()=>{
      const c=new MessageChannel();
      window.out=[];window.port=c.port1;
      window.port.onmessage=e=>{
        const m=JSON.parse(e.data);out.push(m);
        if(m.action==='connected')port.postMessage(JSON.stringify({action:'boot',keys:['A'.repeat(36)],mode:'Pro',language:'English'}));
      };
      window.postMessage('ink-private',location.origin,[c.port2]);
    });
    await p.waitForFunction(()=>out.some(m=>['ready','failed'].includes(m.action)));
    console.log(await p.locator('#notice').textContent());
    assert(await p.evaluate(()=>inkAndroid.ready));
    assert.equal(await p.evaluate(()=>inkIdleHome()),'');
    await p.fill('#address','https://example.org/unsent');
    assert.equal(await p.evaluate(()=>inkIdleHome()),'https://example.org/unsent');
    await p.fill('#address','');
    await p.evaluate(()=>document.querySelector('#pages').append(document.createElement('img')));
    assert.equal(await p.evaluate(()=>inkIdleHome()),null);
    await p.evaluate(()=>document.querySelector('#pages').replaceChildren());
    await p.evaluate(()=>port.postMessage(JSON.stringify({action:'shieldView',data:{prefs:ShieldPolicy.normalize(),mode:'Pro',stats:{},host:'reader.example',native:'Kotlin',pack:ShieldPolicy.empty()}})));
    await p.locator('#shieldCenter').waitFor();
    await p.getByRole('button',{name:'Eco',exact:true}).click();
    await p.fill('#custom31','ads.example');
    await p.click('#save31');
    await p.waitForFunction(()=>out.some(m=>m.op==='save'&&m.prefs.memory==='eco'&&m.hosts.includes('ads.example')));
    await p.click('#close31');
    assert.equal(await p.evaluate(()=>inkIdleHome()),null,'preserve settings and active workspace');
    assert(!await p.evaluate(()=>JSON.stringify(localStorage).includes('A'.repeat(36))));
    await p.locator('#theme').click();
    await p.locator('#theme').click();
    assert(await p.evaluate(()=>document.documentElement.classList.contains('dark')));
    await p.locator('#theme').click();
    for(const width of [320,393,740]){
      await p.setViewportSize({width,height:820});
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await p.setViewportSize({width:393,height:852});
    fs.mkdirSync('node_modules/mp18runtime',{recursive:true});
    await p.screenshot({path:'node_modules/mp18runtime/ink-android.png'});
    const data=await p.evaluate(()=>{
      const c=document.createElement('canvas');c.width=640;c.height=850;
      const x=c.getContext('2d');x.fillStyle='white';x.fillRect(0,0,640,850);x.fillStyle='black';x.font='70px sans-serif';x.fillText('HELLO',100,350);x.strokeRect(55,190,470,290);
      return c.toDataURL('image/jpeg',.92).split(',')[1];
    });
    const translate=()=>p.evaluate(async image=>inkAndroid.request({action:'mp18',data:{action:'translateImage',targetLang:'English',api:'cascade',imageUrl:'',base64Data:image,series:'reader',enableSlicing:true,boost:true}}),data);
    const r=await translate();console.log('v18',r?.error,r?.translations?.[0]?.translated,r?.apiCalls);
    assert.equal(r.translations[0].translated,'Hello');assert(hits>0);
    const previous=hits;assert((await translate()).fromCache);assert.equal(hits,previous);
    await p.locator('#files').setInputFiles({name:'panel.jpg',mimeType:'image/jpeg',buffer:Buffer.from(data,'base64')});
    await p.waitForTimeout(500);
    console.log(await p.locator('#status').textContent());
    await p.locator('#gemini-manga-hud').waitFor();
    await p.screenshot({path:'node_modules/mp18runtime/ink-android-hud.png'});
    p.on('dialog',d=>d.accept());
    await p.locator('#ctrl-start-btn').click();
    await p.waitForSelector('#pages img[data-translated="true"]');
    const rows=JSON.parse(await p.locator('#pages img').getAttribute('data-translation-map'));
    assert.equal(rows[0].translated,'Hello');
    const track=await p.evaluate(()=>new Promise(resolve=>{
      const port=chrome.runtime.connect({name:'subtitles18:English:Auto:track::native'});
      port.onMessage.addListener(m=>{
        if(m.ready)port.postMessage({id:1,lines:['First speaker','Second speaker']});
        else if(m.cues||m.stopped){port.disconnect();resolve(m)}
      });
      setTimeout(()=>resolve({error:'timeout'}),3000);
    }));
    assert.deepEqual(track.cues?.map(c=>c.text),['First speaker','Second speaker'],JSON.stringify(track));

    const send=async m=>p.evaluate(msg=>port.postMessage(JSON.stringify(msg)),m);
    const reply=async id=>{
      await p.waitForFunction(k=>out.some(m=>m.id===k),id);
      return p.evaluate(k=>out.find(m=>m.id===k),id);
    };
    await send({action:'panel',language:'English',image:data,url:origin+'/chapters/raw',series:'reader',id:504});
    assert.equal((await reply(504)).result.translations[0].translated,'Hello');
    assert.deepEqual(routes.at(-1),['mpArc',true]);
    const probe=async(id,language)=>{
      await send({action:'panel',language,image:data,url:origin+'/chapters/probe',series:'reader',id});
      return (await reply(id)).result;
    };
    throttle=true;
    const limited=await probe(880,'German');
    throttle=false;
    assert.equal(limited.rateLimited,true,JSON.stringify(limited));
    assert.equal(limited.daily,false);
    assert.equal((await probe(881,'German')).translations[0].translated,'Hello');
    await p.evaluate(()=>chrome.storage.local.set({inkArc:false}));
    assert.equal((await probe(882,'Italian')).translations[0].translated,'Hello');
    assert.deepEqual(routes.at(-1),['mp18',false]);
    await p.evaluate(()=>chrome.storage.local.set({inkArc:true}));
    console.log('ARC default, simulated HTTP 429, recovery and MANA fallback passed');
    await send({action:'track',language:'English',lines:['こんにちは','안녕하세요'],id:505});
    const sub=await reply(505);
    assert.deepEqual(sub.result.cues?.map(x=>x.text),['Hello','Welcome'],JSON.stringify(sub));
    await send({action:'stopTrack'});
    await p.evaluate(()=>document.querySelector('#ctrl-export-pdf').click());
    await p.waitForFunction(()=>out.some(m=>m.action==='export'));
    const saved=await p.evaluate(()=>out.find(m=>m.action==='export'));
    assert.match(saved.name,/\.pdf$/);
    await send({action:'exportRead',token:saved.token,offset:0,size:4,id:506});
    assert.equal(Buffer.from((await reply(506)).result.data,'base64').toString(),'%PDF');
    await send({action:'exportDone',token:saved.token});
    await send({action:'newChapter',url:origin+'/another'});
    await send({action:'addPage',image:data,id:507});
    assert.equal((await reply(507)).action,'added');
    await send({action:'showTools',message:'Imported.'});
    await p.waitForFunction(()=>document.getElementById('status').textContent==='Imported.');
    assert.equal(await p.locator('#pages img[data-translated]').count(),0);
    await send({action:'home'});
    await p.waitForSelector('#home',{state:'visible'});
    assert.equal(await p.evaluate(()=>inkIdleHome()),null,'opened workspace remains pinned after returning home');
    const zip=new (require('../vendor/jszip.min.js'))();
    zip.file('10.jpg',Buffer.from(data,'base64'));zip.file('2.jpg',Buffer.from(data,'base64'));
    const cbz=await zip.generateAsync({type:'nodebuffer'});
    await p.locator('#files').setInputFiles({name:'test.cbz',mimeType:'application/zip',buffer:cbz});
    await p.waitForFunction(()=>document.querySelectorAll('#pages img').length===2);
    await send({action:'home'});
    await p.waitForSelector('#home',{state:'visible'});
    assert.equal(await p.evaluate(()=>inkIdleHome()),null,'opened workspace remains pinned after returning home');
    const wav=Buffer.alloc(44+16000*2*7);
    wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
    wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);
    wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(wav.length-44,40);
    for(let i=44;i<wav.length;i+=2)wav.writeInt16LE(Math.round(10500*Math.sin(i*.1)),i);
    await p.locator('#media').setInputFiles({name:'sample.wav',mimeType:'audio/wav',buffer:wav});
    await p.waitForFunction(()=>document.querySelector('video')?.readyState>=2);
    await p.locator('#captions').setInputFiles({name:'test.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,150 --> 00:00:01,230\nこんにちは\n\n2\n00:00:02,100 --> 00:00:04,000\n안녕하세요\n')});
    await p.waitForFunction(()=>document.querySelector('video').textTracks[0]?.cues?.length===2);
    assert.deepEqual(await p.evaluate(()=>[...document.querySelector('video').textTracks[0].cues].map(c=>c.startTime)),[.15,2.1]);
    await p.evaluate(fs.readFileSync(path.resolve(root,'../shield/reader-overlay.js'),'utf8'));
    const readTrack=await p.evaluate(()=>{
      if(!__mpReader.openTrack())return {};
      const lines=__mpReader.nextLines();
      __mpReader.putLines([{id:0,text:'Hello'},{id:1,text:'Welcome'}]);
      const cues=[...document.querySelector('video').textTracks[1].cues].map(c=>[c.startTime,c.endTime,c.text]);
      __mpReader.closeTrack();
      return {lines,cues};
    });
    assert.deepEqual(readTrack,{lines:['こんにちは','안녕하세요'],cues:[[.15,1.23,'Hello'],[2.1,4,'Welcome']]});
    await p.evaluate(()=>document.getElementById('controls').click());
    await p.waitForTimeout(350);
    assert.equal(await p.locator('#mp-mode option[value=live]').count(),0);
    console.log('Caption port, SRT timing, website video cues, CBZ, PDF and chapter switching passed.');

    await p.evaluate(()=>{
      const mode=document.getElementById('mp-mode');mode.value='ahead';mode.dispatchEvent(new Event('change'));
    });
    await p.locator('#mp-live').click();
    for(let i=0;i<25&&!audioHits;i++)await p.waitForTimeout(250);
    console.log('Look-ahead audio windows',audioHits,await p.locator('#mp-live-status').textContent());
    assert(audioHits>0);
    assert.deepEqual(errors,[]);
    console.log('V18 worker, compact translation, exact cache, file inputs and Ink HUD passed.');
  }finally{await browser?.close();server.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
