// Optional Playwright smoke test. Only synthetic audio, local files and fake ports.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.join(__dirname,'..');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  const server=require('node:http').createServer((req,res)=>{
    const name=req.url.slice(1);
    if(name==='favicon.ico')return res.writeHead(204).end();
    if(name==='tone.wav'||name==='speech.wav'||name==='pause.wav'){
      const size=32000*18;
      const b=Buffer.alloc(size+44);
      b.write('RIFF');b.writeUInt32LE(size+36,4);b.write('WAVEfmt ',8);
      b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
      b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);
      b.write('data',36);b.writeUInt32LE(size,40);
      for(let i=0;i<size/2;i++)b.writeInt16LE(Math.round(9000*Math.sin(i*440*2*Math.PI/16000)),44+2*i);
      if(name==='pause.wav')b.fill(0,44+32000*3,44+32000*5);
      if(name==='speech.wav'){
        const input=fs.readFileSync(path.join(root,'fixtures/speech18.wav'));
        b.fill(0,44);
        input.copy(b,44,input.indexOf('data')+8);
      }
      const from=Number(req.headers.range?.match(/bytes=(\d+)/)?.[1]||0);
      res.writeHead(206,{'Content-Type':'audio/wav','Accept-Ranges':'bytes','Content-Length':b.length-from,
        'Content-Range':'bytes '+from+'-'+(b.length-1)+'/'+b.length});
      return res.end(b.subarray(from));
    }
    if (!/^(?:dist\/|fixtures\/|vendor\/)?[\w.\-]+\.(?:js|html|css|png)$/.test(name))return res.writeHead(404).end();
    const file=path.join(root,name);
    if (!fs.existsSync(file)) return res.writeHead(404).end();
    const mime={js:'application/javascript',css:'text/css',png:'image/png',html:'text/html'};
    res.setHeader('Content-Type',mime[name.split('.').pop()]+'; charset=utf-8');
    res.end(fs.readFileSync(file));
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const url='http://127.0.0.1:'+server.address().port;
  try {
    if(process.env.MANGA_EXTENSION_TEST)return await extensionSmoke(url);
    const p=await browser.newPage();
    p.setDefaultTimeout(5000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('dialog',d=>d.accept());
    await p.addInitScript(()=>{
      const attach=Element.prototype.attachShadow;
      Element.prototype.attachShadow=function(options){
        const shadow=attach.call(this,options);
        if(options.mode==='closed')window.caption=shadow;
        return shadow;
      };
      const event=name=>({addListener:f=>window[name]=f});
      window.chrome.runtime={id:'test',getURL:name=>location.origin+'/'+name,onMessage:event('listener'),connect:({name})=>{
        window.portName=name;
        return {postMessage:data=>window.sent=data,disconnect:()=>window.disconnected=true,
          onMessage:event('receive'),onDisconnect:event('drop')};
      },sendMessage:async m=>{
        if(m.action==='getStudioPrefs')return {success:true,prefs:{}};
        if(m.action==='keyDiagnostics')return {success:true,count:1,keys:[{index:0,access:'Not tested'}]};
        if(m.action==='getKeyStatus')return {success:true,totalKeys:1,eligible:1};
        if(m.action==='studioAnalytics')return {success:true,totals:{},engine:{},decodedBytes:0};
        return {success:true,count:1,mode:'off',prefs:{}};
      }};
      window.chrome.storage={
        local:{get:async()=>({})},session:{get:async()=>({inkExperiment:true})},
        onChanged:event('storageChanged')
      };
    });
    await p.goto(url+'/options.html');
    await p.click('[data-tab="credentials"]');
    assert.match(await p.innerText('#key-health-list'),/Not tested/);
    assert.equal(await p.locator('#project-select,#reset-quota').count(),0);
    await p.goto(url+'/fixtures/index.html');
    for(const name of ['core','advanced_renderer','content'])await p.addScriptTag({url:'/dist/'+name+'.js'});
    await p.evaluate(()=>listener({action:'initTranslation'},{id:'test'},()=>{}));
    await p.selectOption('#target-lang-selector','Russian');
    await p.click('#mp-live');
    assert.equal(await p.evaluate(()=>window.portName),'subtitles:Russian:Auto:live');
    await p.evaluate(()=>{receive({text:'Привет'});receive({text:' мир'});});
    assert.equal(await p.evaluate(()=>caption.querySelector('div').textContent),'Привет мир');
    await p.evaluate(()=>{receive({finished:true});receive({text:'次の行'});});
    assert.equal(await p.evaluate(()=>caption.querySelector('div').textContent),'次の行');
    await p.click('#mp-live');
    assert(await p.evaluate(()=>disconnected&&!caption.host.isConnected));
    console.log('Settings, Russian selection, streaming subtitles and Stop passed.');
    await p.evaluate(()=>{
      window.v=document.createElement('video');
      v.style.cssText='width:480px;height:270px;position:fixed;left:0;top:0';
      v.muted=true;
      v.src='/tone.wav';
      document.body.append(v);
      window.t=v.addTextTrack('subtitles','Japanese','ja');
      t.mode='showing';
      t.addCue(new VTTCue(0,2,'こんにちは'));
      t.addCue(new VTTCue(3,5,'次'));
    });
    await p.waitForFunction(()=>v.seekable.length>0);
    await p.selectOption('#mp-mode','track');
    await p.selectOption('#mp-source','Japanese');
    await p.click('#mp-live');
    await p.evaluate(()=>receive({ready:true}));
    assert.deepEqual(await p.evaluate(()=>sent.lines),['こんにちは','次']);
    await p.evaluate(()=>receive({id:sent.id,cues:[{id:0,text:'Привет'},{id:1,text:'Дальше'}]}));
    await p.waitForFunction(()=>caption.querySelector('div').textContent==='Привет');
    await p.evaluate(()=>{v.play();});
    await p.waitForFunction(()=>!v.paused);
    await p.evaluate(()=>{v.currentTime=3;});
    await p.waitForFunction(()=>v.paused && window.sent?.lines?.length===1);
    assert.deepEqual(await p.evaluate(()=>sent.lines),['次']);
    await p.evaluate(()=>receive({id:sent.id,cues:[{id:0,text:'Дальше'}]}));
    await p.waitForFunction(()=>!v.paused && caption.querySelector('div').textContent==='Дальше');
    await p.click('#mp-live');
    assert.equal(await p.evaluate(()=>t.mode),'showing');
    await p.evaluate(()=>{v.pause();v.load();});
    await p.waitForFunction(()=>v.seekable.length>0 && !v.seeking);
    console.log('Native timed captions and track restoration passed.');
    await p.selectOption('#mp-mode','ahead');
    await p.evaluate(()=>{window.sent=null;window.started=performance.now();});
    await p.click('#mp-live');
    await p.evaluate(()=>receive({ready:true}));
    await p.waitForFunction(()=>window.sent?.wav||!caption.host.isConnected,null,{timeout:9000});
    assert(await p.evaluate(()=>!!window.sent?.wav),await p.innerText('#mp-live-status'));
    const audio=await p.evaluate(()=>({wav:sent.wav,duration:sent.duration,elapsed:(performance.now()-started)/1000}));
    const bytes=Buffer.from(audio.wav,'base64');
    assert.equal(bytes.readUInt32LE(24),16000);
    assert.equal(audio.duration,6);
    let crossings=0;
    for(let i=44+32000;i<44+64000;i+=2)if(bytes.readInt16LE(i)<=0&&bytes.readInt16LE(i+2)>0)crossings++;
    console.log('6 s audio prepared in',audio.elapsed.toFixed(2),'s. Restored tone',crossings,'Hz');
    assert(Math.abs(crossings-440)<5);
    assert(audio.elapsed<audio.duration);
    await p.evaluate(()=>receive({id:sent.id,cues:[{start:0,end:1,text:'Test'}]}));
    await p.waitForFunction(()=>caption.querySelector('div').textContent==='Test');
    await p.evaluate(()=>v.play());
    const initialId=await p.evaluate(()=>{v.currentTime=4;return sent.id;});
    await p.waitForFunction(()=>v.paused && !caption.querySelector('div').textContent);
    await p.waitForFunction(id=>window.sent?.wav && sent.id>id,initialId,{timeout:9000});
    await p.evaluate(()=>receive({id:sent.id,cues:[{start:0,end:2,text:'After seek'}]}));
    await p.waitForFunction(()=>!v.paused && caption.querySelector('div').textContent==='After seek');
    await p.click('#mp-live');
    assert(await p.evaluate(()=>!v.paused && !caption.host.isConnected));
    console.log('Silent 2x look-ahead, cue timing, seek and cleanup passed.');
    await p.goto(url+'/capture.html');
    await p.evaluate(()=>{
      const audio=new AudioContext(),osc=audio.createOscillator(),out=audio.createMediaStreamDestination();
      osc.connect(out);osc.start();
      navigator.mediaDevices.getUserMedia=async()=>out.stream;
      listener({action:'captureForCaptions',id:'example'},{id:'test'},result=>window.result=result);
    });
    await p.waitForFunction(()=>window.result && (window.sent||!window.result.success));
    assert(await p.evaluate(()=>result.success && atob(sent).length===3200));
    await p.evaluate(()=>drop());
    assert.deepEqual(errors,[]);
    console.log('Real Web Audio graph and 16 kHz audio worklet passed with synthetic audio.');
  } finally {server.close();await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

// Additional full-port smoke test with an isolated test copy. The only host
// permission in this test copy is the synthetic loopback fixture.
async function extensionSmoke(url) {
  const os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'manga-caption-test-'));
  let ctx;
  try {
    if(process.env.MANGA_RELEASE){
      const zip=await require('../vendor/jszip.min.js').loadAsync(fs.readFileSync(path.join(root,'release/latest/Manga-Pro-store.zip')));
      for(const file of Object.values(zip.files)){
        if(file.dir)continue;
        if(!/^[\w./-]+$/.test(file.name)||file.name.startsWith('/')||file.name.includes('..'))throw Error('Invalid test file name');
        const dst=path.join(dir,file.name);
        fs.mkdirSync(path.dirname(dst),{recursive:true});
        fs.writeFileSync(dst,await file.async('nodebuffer'));
      }
    }else{
      for (const sub of ['dist','vendor','icons','shield'])fs.cpSync(path.join(root,sub),path.join(dir,sub),{recursive:true});
      for(const file of ['welcome.html','welcome.css','welcome.js','gpu.html','gpu.css','inference18.html','options18.html','reader18.html','options.html','options17.html','reader.html','reader.css','reader.js','capture.html','reader17.html','options.js','studio-options.js','studio.css','popup.html','popup.js','popup.css'])fs.copyFileSync(path.join(root,file),path.join(dir,file));
    }
    const manifest=JSON.parse(fs.readFileSync(path.join(process.env.MANGA_RELEASE?dir:root,'manifest.json'),'utf8'));
    manifest.host_permissions=['http://127.0.0.1/*'];
    manifest.optional_host_permissions=[];
    fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(manifest));
    if(process.env.MANGA_FAKE_LIVE){
      fs.copyFileSync(path.join(root,'fixtures/speech18.wav'),path.join(dir,'speech-test.wav'));
      fs.appendFileSync(path.join(dir,'dist/inference18.js'),'\n'+fs.readFileSync(path.join(root,'tests/live-fixture18.js'),'utf8'));
    }
    const alternate=process.env.MANGA_ASR_COMPARE;
    if(process.env.MANGA_SPEECH && ['tiny','small'].includes(alternate)){
      fs.cpSync(path.join(root,'node_modules/mp18runtime',alternate),path.join(dir,'vendor/ai18/whisper'),{recursive:true});
    }
    if(process.env.MANGA_BENCH==='baseline')await require('./bench17.cjs').installBaseline(root,dir);
    const chromeTest=process.env.MANGA_CHROME_TEST==='1';
    const launchArgs=chromeTest?['--enable-unsafe-extension-debugging']:['--disable-extensions-except='+dir,'--load-extension='+dir];
    // The branded Chrome test loads our localhost-only test build over Playwright's
    // private pipe into a disposable profile. Never attach to an existing browser.
    ctx=await chromium.launchPersistentContext('',{executablePath:process.env.CHROMIUM_PATH,headless:true,
      ignoreDefaultArgs:chromeTest?['--disable-extensions']:undefined,
      args:[...(process.env.GPU_HIGH?['--force-high-performance-gpu']:[]),...launchArgs]});
    if(chromeTest){
      const devtools=await ctx.browser().newBrowserCDPSession();
      await devtools.send('Extensions.loadUnpacked',{path:dir});
      await devtools.detach();
    }
    const worker=ctx.serviceWorkers()[0]||await ctx.waitForEvent('serviceworker',{timeout:7000});
    if(process.env.MANGA_BENCH!=='baseline')await require('./tour.cjs').skip(ctx,worker);
    if(process.env.MANGA_SPEECH)return await require('./speech18.cjs')(ctx,worker);
    if(process.env.MANGA_MODELS)return await require('./models18.cjs')(ctx,worker);
    const p=ctx.pages()[0];
    // This fixture exercises the original version-specific forms directly.
    await worker.evaluate(()=>chrome.storage.session.set({inkExperiment:true}));
    const settings=await ctx.newPage();
    settings.setDefaultTimeout(9000);
    await settings.goto(new URL('../options.html',worker.url()).href);
    await settings.click('[data-tab="credentials"]');
    const synthetic=Array.from('abcdef',c=>'AIza'+c.repeat(35));
    await settings.setInputFiles('#file',{name:'test.txt',mimeType:'text/plain',buffer:Buffer.from(synthetic.join('\n'))});
    await settings.click('#import');
    await settings.waitForFunction(()=>document.querySelector('#key-health-summary').textContent.includes('6 saved · 6 request slots'));
    await settings.selectOption('#manga-concurrency','2');
    await settings.waitForFunction(()=>document.querySelector('#key-health-summary').textContent.includes('2 request slots'));
    await settings.selectOption('#manga-concurrency','0');
    await settings.waitForFunction(()=>document.querySelector('#key-health-summary').textContent.includes('6 request slots'));
    await settings.close();
    await p.bringToFront();
    p.on('dialog',d=>d.accept());
    p.on('console',m=>{if(m.type()==='error')console.log('Browser:',m.text().slice(0,180));});
    p.setDefaultTimeout(9000);
    await p.goto(url+'/fixtures/index.html');
    if(process.env.MANGA_GPU_ONLY)return await require('./gpu-smoke.cjs')({ctx,p,worker,assert});
    if(process.env.MANGA_BENCH)return await require('./bench17.cjs').run(p,worker);
    await p.evaluate(()=>{
      const v=document.createElement('video');
      v.src='/tone.wav';v.muted=true;
      v.style.cssText='width:480px;height:270px;position:fixed;left:0;top:0';
      document.body.append(v);
    });
    await p.waitForFunction(()=>document.querySelector('video').seekable.length>0);
    await worker.evaluate(async()=>{
      globalThis.discoverModels=async()=>['fake-flash'];
      globalThis.fetchTextWithTimeout=async(url,opts)=>{
        const parts=JSON.parse(opts.body).contents[0].parts;
        globalThis.receivedAudio=parts.some(p=>p.inlineData?.mimeType==='audio/wav' && p.inlineData.data.length>100000);
        const text=JSON.stringify({cues:[{startMs:0,endMs:1700,text:'Example'}]});
        return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
      };
      const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
      await chrome.scripting.executeScript({target:{tabId:tab.id},files:['vendor/jszip.min.js','dist/core.js','dist/advanced_renderer.js','dist/content.js']});
      await chrome.tabs.sendMessage(tab.id,{action:'initTranslation'});
    });
    await p.selectOption('#mp-mode','ahead');
    await p.evaluate(()=>document.querySelector('video').play());
    await p.click('#mp-live');
    await p.waitForFunction(()=>/ready|Cannot|Could not|ended|failed|Unlock/.test(document.querySelector('#mp-live-status').textContent));
    const status=await p.innerText('#mp-live-status');
    assert.match(status,/subtitles ready/);
    assert(await worker.evaluate(()=>globalThis.receivedAudio));
    await p.waitForFunction(()=>!document.querySelector('video').paused);
    assert.equal(await p.evaluate(()=>document.querySelector('video').playbackRate),1);
    await p.click('#mp-live');
    console.log('Unpacked MV3 extension, audio worklet, worker and UI ports passed.');
    // Exercise the real queue, canvas encoding, slicing, document-scoped
    // progress, preview and final overlay. Hold all but the first mock response.
    await p.evaluate(()=>{
      document.querySelectorAll('section,video').forEach(el=>el.remove());
      const panel=document.createElement('canvas');
      panel.id='long-strip';
      panel.width=600;panel.height=9300;
      panel.style.cssText='width:480px;height:7440px';
      const c=panel.getContext('2d');
      c.fillStyle='#fff';c.fillRect(0,0,600,9300);c.fillStyle='#111';c.font='34px sans-serif';
      for(let y=125;y<9300;y+=400)c.fillText('안녕하세요',75,y);
      document.body.prepend(panel);
    });
    await worker.evaluate(()=>{
      globalThis.panelCalls=0;
      const hold=new Promise(resolve=>globalThis.releasePanel=resolve);
      globalThis.fetchTextWithTimeout=async(url,opts)=>{
        const call=++globalThis.panelCalls;
        if(call>1)await hold;
        const text=JSON.stringify({detectedLanguage:'Korean',translations:[
          {original_text:'안녕하세요',translated:'Hello '+call,text_type:'dialogue',box_2d:[20,100,95,470]}
        ]});
        return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
      };
    });
    await p.click('#ctrl-start-btn');
    try {
      await p.waitForSelector('[data-mp-preview=true]',{state:'attached'});
      assert.match(await p.innerText('#mp-panel-progress'),/1\/[2-9] slices.*API/);
    } catch(e) {
      console.log(await p.innerText('#hud-logs'),await p.innerText('#mp-panel-progress'));
      throw e;
    }
    assert.equal(await p.getAttribute('#long-strip','data-translated'),'queued');
    assert.equal(await p.getAttribute('#long-strip','data-translation-map'),null);
    await p.click('#ctrl-stop-btn');
    await p.waitForFunction(()=>!document.querySelector('[data-mp-preview=true]') && !document.querySelector('#mp-panel-progress').childElementCount);
    await worker.evaluate(()=>globalThis.releasePanel());
    await p.click('#ctrl-start-btn');
    await p.waitForSelector('#long-strip[data-translated=true]');
    await p.waitForFunction(()=>!document.querySelector('#mp-panel-progress').childElementCount);
    assert.equal(await p.locator('[data-mp-preview=true]').count(),0);
    const finalMap=JSON.parse(await p.getAttribute('#long-strip','data-translation-map'));
    assert(finalMap.length>1 && finalMap.some(item=>item.translated==='Hello 1'));
    assert.match(await p.innerText('#hud-logs'),/reused slices [1-9]/);
    console.log('Manhwa slice preview, progress, Stop, checkpoint resume and final overlay passed.');

    async function checkSix(){
      // Keep every response pending until six distinct keys are in use.
      await p.evaluate(()=>{
        document.querySelectorAll('#long-strip,#one,#blank').forEach(c=>c.remove());
        for(let n=0;n<6;n++){
          const panel=document.createElement('canvas');
          panel.width=480;panel.height=720;panel.className='independent';
          const c=panel.getContext('2d');
          c.fillStyle='#fff';c.fillRect(0,0,480,720);c.fillStyle='#111';c.font='32px sans-serif';
          c.fillText('Panel '+n,30,70);
          document.body.append(panel);
        }
      });
      await worker.evaluate(()=>{
        const request=globalThis.fetchTextWithTimeout;
        const pending=new Promise(resolve=>globalThis.resumeSix=resolve);
        globalThis.busyKeys=new Set();
        globalThis.fetchTextWithTimeout=async(url,opts)=>{
          globalThis.busyKeys.add(opts.headers['x-goog-api-key']);
          await pending;
          return request(url,opts);
        };
      });
      await p.click('#ctrl-start-btn');
      await p.waitForFunction(()=>document.querySelectorAll('#mp-panel-progress>div').length===6 &&
        [...document.querySelectorAll('#mp-panel-progress>div')].every(row=>row.textContent.includes('1 API call')));
      assert.equal(await worker.evaluate(()=>globalThis.busyKeys.size),6);
      assert(!synthetic.some(key=>p.url().includes(key)));
      await worker.evaluate(()=>globalThis.resumeSix());
      await p.waitForFunction(()=>document.querySelectorAll('.independent[data-translated=true]').length===6);
      const hud=await p.innerText('#gemini-manga-hud');
      assert(!synthetic.some(key=>hud.includes(key)));
      console.log('Six panels reached six distinct synthetic keys simultaneously and finished.');
    }
    await checkSix();
    await require('./dual-smoke.cjs')({ctx,p,worker,url,assert,checkSix});


  } finally {
    await ctx?.close();
    if(path.dirname(dir)===path.resolve(os.tmpdir()) && path.basename(dir).startsWith('manga-caption-test-'))
      fs.rmSync(dir,{recursive:true,force:true});
  }
}
