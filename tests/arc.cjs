const third=process.env.MP_ARC3_TEST==='1';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
// Patch only the disposable profile. Use a real audio context and PCM worklet.
exports.install=dir=>{
  const p=path.join(dir,'dist/arc-audio.js');
  if(third){
    const ui=path.join(dir,'dist/arc3-content.js');
    fs.writeFileSync(ui,fs.readFileSync(ui,'utf8').replace('line.textContent=text;', 'line.textContent=text;if(text)document.documentElement.dataset.captionAt=document.querySelector("video").currentTime;'));
  }
  function fake(){
    navigator.mediaDevices.getUserMedia=async()=>{
      const ctx=new AudioContext(),osc=ctx.createOscillator(),sink=ctx.createMediaStreamDestination();
      osc.connect(sink);osc.start();await ctx.resume();
      return sink.stream;
    };
    globalThis.WebSocket=class {
      static OPEN=1;
      readyState=1;bufferedAmount=0;count=0;
      constructor(url){
        if(!url.endsWith('access_token=auth_tokens%2Fmock'))throw Error('Unexpected credential');
        setTimeout(()=>this.onopen(),10);
      }
      send(data){
        const m=JSON.parse(data);
        if(m.setup)return this.reply({setupComplete:{}});
        if(atob(m.realtimeInput.audio.data).length!==640)throw Error('Bad PCM');
        if(++this.count===3)this.reply({serverContent:{outputTranscription:{text:'Hello',finished:true}}});
      }
      reply(m){this.onmessage({data:JSON.stringify(m)});}
      close(){setTimeout(()=>this.reply({serverContent:{outputTranscription:{text:'STALE'}}}),20);}
    };
  }
  fs.writeFileSync(p,'('+fake.toString()+')();\n'+fs.readFileSync(p,'utf8'));
};
exports.run=async({ctx,worker,base,origin,output})=>{
  const tab=ctx.pages()[0]||await ctx.newPage(),pop=await ctx.newPage();
  tab.setDefaultTimeout(6000);pop.setDefaultTimeout(6000);
  await tab.goto(origin);await tab.bringToFront();await pop.goto(base+'popup.html');
  await pop.waitForSelector('[data-index="2"]:enabled');
  assert.equal(await pop.getAttribute('[data-family=mana]','aria-pressed'),'true');
  await pop.click(third?'[data-family=arc3]':'[data-family=arc]');await pop.click('[data-ui=original]');
  assert(await pop.isVisible('#arc-start'));assert(!await pop.isVisible('#stable'));
  await pop.click('[data-ui=ink]');await pop.reload();
  await pop.waitForSelector('#arc-start:enabled');
  await pop.locator('body').screenshot({path:path.join(output,'arc.png')});
  await tab.bringToFront();await pop.click('#arc-start');
  await tab.waitForSelector('[data-ink=comics]');
  assert.equal(await tab.textContent('.ink-version'),third?'ARC 3':'ARC');
  const id=await worker.evaluate(async()=>{
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    await ensureKeysLoaded();
    dynamicKeys.gemini=Array.from({length:6},(_,i)=>'fake-credential-arc-'+i);
    configureTranslationPool();
    chrome.tabCapture.getMediaStreamId=async()=>'mock-capture';
    globalThis.mock={calls:[],tokens:0,mode:'ok'};
    globalThis.discoverModels=async()=>['gemini-flash-lite-latest','gemini-flash-latest'];
    globalThis.fetchTextWithTimeout=async(url,options,job)=>{
      if(url.endsWith('auth_tokens')){
        mock.tokens++;
        return {ok:true,text:JSON.stringify({name:'auth_tokens/mock'})};
      }
      mock.calls.push(options.headers['x-goog-api-key']);
      if(mock.mode==='chapter'){
        const data=JSON.parse(options.body).contents[0].parts[1].inlineData.data;
        mock.byImage??=new Map();
        if(!mock.byImage.has(data))mock.byImage.set(data,0);
        if(mock.byImage.size===14&&!mock.straggler)mock.straggler=data;
        const attempt=mock.byImage.get(data)+1;
        mock.byImage.set(data,attempt);
        if(data===mock.straggler&&attempt<=6)return {ok:false,status:429,headers:new Headers({'Retry-After':'1'}),text:'{}'};
      }
      if(mock.mode==='badCrop'&&mock.calls.length>=3)
        return {ok:false,status:429,text:JSON.stringify({error:{message:'daily'}})};
      if(mock.mode==='denied')return {ok:false,status:403,text:''};
      if(mock.mode==='fail'||(mock.mode==='rotate'&&mock.calls.length<6))return {ok:false,status:429,text:''};
      if(mock.mode==='partial'&&mock.calls.length>3)return {ok:false,status:429,text:''};
      if(mock.mode==='unsupported'&&options.body.includes('"thinkingConfig"'))return {ok:false,status:400,text:'thinkingConfig unsupported'};
      if(mock.mode==='block')return {ok:true,text:JSON.stringify({promptFeedback:{blockReason:'SAFETY'}})};
      if(mock.mode==='slow')await delay(5000,job);
      await delay(mock.mode==='bench'&&mock.calls.length===1?170:25,job);
      const schema=JSON.parse(options.body).generationConfig.responseSchema;
      const fix=options.body.includes('Recheck flagged');
      const payload=schema?.properties?.cues?.items?.properties?.startMs?{cues:[{startMs:100,endMs:1300,text:'Hello.',source:'こんにちは'}]}:schema?.properties?.cues?{cues:[{id:0,text:fix?'There are 12 people.':'There are 90 people.'}]}:
        {detectedLanguage:'Korean',translations:[{s:'안녕하세요',t:'Hello',k:'dialogue',box_2d:[90,100,300,440]}]};
      if(mock.mode==='badCrop'){
        if(mock.calls.length===1)payload.translations.push({s:'어디에 가세요?',t:'',k:'dialogue',box_2d:[600,500,770,830]});
        else payload.translations=[];
      }
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(payload)}]}}]})};
    };
    return tab.id;
  });
  const set=mode=>worker.evaluate(m=>{mock.calls=[];mock.mode=m;},mode);
  const state=()=>worker.evaluate(()=>({calls:mock.calls.length,distinct:new Set(mock.calls).size,tokens:mock.tokens,leases:activeKeyUses.size,jobs:jobs.size}));
  const send=args=>worker.evaluate(async({id,args})=>{
    const [r]=await chrome.scripting.executeScript({target:{tabId:id},args:[args],func:async a=>{
      if(a.kind==='sub'){
        globalThis.out=[];
        const p=globalThis.testPort=chrome.runtime.connect({name:(a.third?'subtitlesARC3:':'subtitlesARC:')+'English:Japanese:'+a.mode+'::'+a.engine});
        p.onMessage.addListener(m=>{
          out.push(m);
          if(m.ready)p.postMessage(a.mode==='ahead'?{id:3,duration:1.5,wav:'UklGRABC'}:{id:3,lines:['12人います。']});
        });return;
      }
      if(a.kind==='read')return out;
      if(a.kind==='seek')return testPort.postMessage('seek');
      if(a.kind==='stop')return testPort.disconnect();
      if(a.kind==='cancel')return chrome.runtime.sendMessage({action:'mp18',data:{action:'cancelJobs'}});
      const c=document.createElement('canvas');c.width=420;c.height=a.tall?23700:700;
      const g=c.getContext('2d');
      g.fillStyle='#eee';g.fillRect(0,0,c.width,c.height);g.fillStyle='#212121';g.font='32px sans-serif';
      for(let y=100;y<c.height;y+=180)g.fillText('안녕하세요 '+a.n+' '+y,60,y);
      const data={arc3:a.third&&!a.old&&!a.second,action:'translateImage',base64Data:c.toDataURL().split(',')[1],targetLang:'English',enableSlicing:true,cacheOnly:a.cacheOnly,boost:true};
      const start=performance.now();
      const reply=await chrome.runtime.sendMessage({action:a.old?'mp18':'mpArc',data});
      return {...reply,ms:Math.round(performance.now()-start)};
    }});
    return r.result;
  },{id,args:{...args,third}});
  const wait=async(pred,get=state)=>{
    for(let i=0;i<100;i++){
      const r=await get();if(pred(r))return r;
      await tab.waitForTimeout(65);
    }
    throw Error('Timeout '+JSON.stringify(await get()));
  };
  let r=await send({n:1,cacheOnly:true});assert(r.cacheMiss,JSON.stringify(r));
  await set('rotate');r=await send({n:1});assert.equal(r.translations?.[0]?.translated,'Hello',JSON.stringify(r));
  assert.equal((await state()).distinct,6);assert.equal(r.apiCalls,6);
  const hit=await send({n:1});assert(hit.fromCache&&hit.apiCalls===0);
  if(third){
    const times=[hit.ms];
    for(let i=0;i<8;i++){
      const cached=await send({n:1,cacheOnly:true});
      assert(cached.fromCache&&cached.apiCalls===0);
      times.push(cached.ms);
    }
    console.log('Nine local panel restores in ms',times.sort((a,b)=>a-b));
    const old=await send({n:1,cacheOnly:true,second:true});
    assert(old.cacheMiss,'ARC 3 results must not overwrite ARC 2');
    await set('ok');await send({n:1,second:true});
    assert((await send({n:1,cacheOnly:true})).fromCache);
    assert((await send({n:1,cacheOnly:true,second:true})).fromCache);
  }
  if(third){
    await set('badCrop');
    const crop=await send({n:32});
    assert(crop.partial&&!crop.rateLimited&&!crop.keysFailed&&crop.translations.length===1,JSON.stringify(crop).slice(-600));
    assert.equal(crop.apiCalls,8);
    assert.equal((await state()).leases,0);
    const saved=await send({n:32,cacheOnly:true});
    assert(saved.partial&&saved.apiCalls===0);
    await set('ok');
    const retry=await send({n:32});
    assert(!retry.partial&&retry.apiCalls===1&&retry.recovered===1&&retry.translations.length===2,JSON.stringify(retry).slice(0,800));
    console.log('Malformed crop plus six alternate limits preserved the good bubble and allowed retry.');
  }
  await set('block');r=await send({n:2});assert.match(r.error,/safety/i);assert.equal((await state()).calls,1);
  await set('fail');r=await send({n:3});assert(r.rateLimited&&!r.keysFailed,r.error);assert.equal((await state()).distinct,6);
  await set('denied');r=await send({n:33});assert(r.keysFailed&&!r.rateLimited);assert.equal((await state()).distinct,6);
  await set('slow');const slow=send({n:4});await wait(r=>r.calls);await send({kind:'cancel'});
  assert.match((await slow).error,/cancel/i);
  assert.equal((await state()).leases,0);
  console.log('Picker, fallback across six keys, cache, cancellation and safety passed');
  const timings=[];
  const engines=third?['MANA','ARC2','ARC3']:['MANA','ARC2'];
  for(let n=50;n<(process.env.MP_ARC_BENCH?62:53);n++)for(let i=0;i<engines.length;i++){
    const engine=engines[(i+n)%engines.length],old=engine==='MANA',second=engine==='ARC2';
    await set('bench');r=await send({old,second,n,tall:true});
    assert(r.translations?.length&&!r.partial,JSON.stringify(r).slice(-500));
    timings.push({engine,ms:r.ms,tiles:r.totalSlices,calls:r.apiCalls,distinct:(await state()).distinct});
  }
  console.table(timings);
  for(const engine of engines){
    const rows=timings.filter(x=>x.engine===engine),ms=rows.map(x=>x.ms).sort((a,b)=>a-b);
    const median=(ms[Math.floor(ms.length/2)]+ms[Math.floor((ms.length-1)/2)])/2;
    console.log(engine,{median,p90:ms[Math.ceil(ms.length*.9)-1],min:ms[0],max:ms.at(-1),samples:ms.length});
    assert(rows.every(x=>x.tiles===15&&x.calls===15&&x.distinct===6));
  }
  await set('partial');r=await send({n:10,tall:true});
  assert(r.partial&&r.failedSlices.length>0&&r.translations.length>0,JSON.stringify(r).slice(-500));
  await set('ok');
  const saved=await send({n:10,tall:true,cacheOnly:true});
  assert(saved.partial&&saved.reusedSlices===3&&saved.apiCalls===0,JSON.stringify(saved).slice(-400));
  const resumed=await send({n:10,tall:true});
  assert(!resumed.partial&&resumed.apiCalls===r.totalSlices-3);
  await set('ok');
  await tab.evaluate(()=>{
    const c=document.createElement('canvas');c.width=480;c.height=720;
    const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,480,720);
    g.fillStyle='black';g.font='36px sans-serif';g.fillText('안녕하세요',50,170);document.body.prepend(c);
  });
  tab.on('dialog',d=>d.accept());
  await tab.click('#ctrl-start-btn');
  await tab.waitForSelector('canvas[data-translated=true]').catch(async e=>{console.log((await tab.innerText('body')).slice(-940),await state());throw e;});
  const buffer=Buffer.from(await tab.locator('canvas[data-translated=true]').first().evaluate(c=>c.toDataURL().split(',')[1]),'base64');
  const local=await ctx.newPage();local.setDefaultTimeout(5000);
  await local.goto(base+'reader18.html');
  await local.setInputFiles('#files',{name:'page.png',mimeType:'image/png',buffer});
  await local.click('#load');
  local.on('dialog',d=>d.accept());
  await local.click('#translate');
  await local.waitForFunction(()=>document.querySelector('#reader-status').textContent.includes('translated'));
  assert.match(await local.textContent('#translate'),/ARC/);
  await local.close();await tab.bringToFront();
  await set('chapter');
  await tab.evaluate(()=>{
    for(let i=1;i<=47;i++){
      const c=document.createElement('canvas');c.width=420;c.height=710;
      const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,420,710);
      g.fillStyle='black';g.font='34px sans-serif';g.fillText('Chapter test '+i,40,185);
      c.className='arc-test';document.body.appendChild(c);
    }
  });
  await tab.click('#ctrl-start-btn');
  await tab.waitForFunction(()=>document.querySelectorAll('canvas.arc-test[data-translated=true]').length===47,null,{timeout:22000})
    .catch(async e=>{console.log((await tab.textContent('#hud-logs')).slice(-1000));throw e;});
  const counts=await worker.evaluate(()=>[...mock.byImage.values()].sort((a,b)=>b-a));
  assert.deepEqual(counts,[7,...Array(46).fill(1)]);
  assert.equal((await state()).calls,53);
  console.log('Six HTTP 429 responses on one of 47 panels recovered. No completed work repeated.');
  console.log('Partial recovery, zero-call restore, page HUD and local file passed');
  await set('ok');
  const read=()=>send({kind:'read'});
  for(const engine of ['native','cloud']){
    await send({kind:'sub',mode:'track',engine});
    const logs=await wait(out=>out.some(m=>m.cues||m.stopped),read);
    assert.equal(logs.at(-1)?.cues?.[0].text,engine==='native'?'12人います。':'There are 12 people.',JSON.stringify(logs));
    assert.equal((await state()).calls,engine==='native'?0:2);
    await send({kind:'stop'});
  }
  await set('ok');
  await send({kind:'sub',mode:'ahead',engine:'cloud'});
  const ahead=await wait(out=>out.some(m=>m.cues||m.stopped),read);
  assert.deepEqual(ahead.at(-1).cues,[{start:.1,end:1.3,text:'Hello.'}]);
  await send({kind:'stop'});
  await send({kind:'sub',mode:'live',engine:'cloud'});
  const first=await wait(out=>out.some(m=>m.text||m.stopped),read);
  assert(first.some(m=>m.text==='Hello'),JSON.stringify(first));
  await send({kind:'seek'});
  const next=await wait(out=>out.filter(m=>m.text==='Hello').length===2,read);
  assert(!JSON.stringify(next).includes('STALE'));
  assert(!JSON.stringify(next).includes('auth_tokens'));
  assert.equal((await state()).tokens,2);
  await send({kind:'stop'});
  if(third){
    await tab.getByRole('button',{name:'Subtitles',exact:true}).click();
    assert.equal(await tab.inputValue('#mp-mode'),'sync');
    const calls=(await state()).calls;
    await tab.evaluate(async wav=>{
      const v=document.createElement('video');
      v.width=640;v.height=360;v.muted=true;v.src='data:audio/wav;base64,'+wav;
      document.body.prepend(v);
      await new Promise(resolve=>v.onloadedmetadata=resolve);
      const track=v.addTextTrack('captions','English','en');
      track.mode='disabled';
      track.addCue(new VTTCue(.3,1.5,'Hello.'));
    },fs.readFileSync('fixtures/speech18.wav').toString('base64'));
    await tab.selectOption('#mp-source','Auto');
    await tab.selectOption('#target-lang-selector','English');
    await tab.click('#mp-live');
    await tab.waitForFunction(()=>document.querySelector('#mp-live-status').textContent.includes('ready'));
    await tab.evaluate(()=>document.querySelector('video').play());
    await tab.waitForFunction(()=>document.documentElement.dataset.captionAt);
    const lag=Math.round(1000*(Number(await tab.getAttribute('html','data-caption-at'))-.3));
    assert(lag>=0&&lag<300,'Caption lag '+lag);
    await tab.click('#mp-live');
    assert(await tab.isEnabled('#mp18-native'));
    assert.equal(await tab.evaluate(()=>document.querySelector('video').textTracks[0].mode),'disabled');
    assert.equal((await state()).calls,calls);
    console.log('Sync native track lag in ms',lag,'with zero requests');
    await tab.selectOption('#mp-mode','rolling');
    await tab.selectOption('#target-lang-selector','Korean');
    await tab.click('#mp-live');
    assert.match(await tab.innerText('#mp-live-status'),/No Korean track/);
    await tab.selectOption('#target-lang-selector','English');
    await tab.evaluate(()=>{
      const v=document.querySelector('video');
      v.pause();v.currentTime=0;
      v.textTracks[0].mode='hidden';v.textTracks[0].removeCue(v.textTracks[0].cues[0]);
      delete document.documentElement.dataset.captionAt;
    });
    await tab.click('#mp-live');
    await tab.waitForFunction(()=>document.querySelector('#mp-live-status').textContent.includes('Following'));
    await tab.evaluate(async()=>{
      const v=document.querySelector('video');
      await v.play();
      v.textTracks[0].addCue(new VTTCue(.25,1.5,'Fresh caption'));
    });
    await tab.waitForFunction(()=>document.documentElement.dataset.captionAt);
    const delay=Math.round(1000*(Number(await tab.getAttribute('html','data-caption-at'))-.25));
    assert(delay>=0&&delay<300);
    assert(await tab.evaluate(()=>!document.querySelector('video').paused));
    await tab.click('#mp-live');
    assert.equal((await state()).calls,calls);
    assert(await tab.isEnabled('#mp18-export'));
    console.log('Live caption cue lag in ms',delay,'with no capture or translation');
    await tab.selectOption('#mp-mode','live');
    assert(await tab.isEnabled('#mp-source'));
  }
  await set('unsupported');r=await send({n:13});assert.equal(r.apiCalls,2);assert(r.translations?.length);
  await worker.evaluate(async id=>{await launch({tabId:id,version:18});},id);
  await tab.waitForSelector('[data-ink=comics]');
  assert.equal(await tab.textContent('.ink-version'),'v18');
  console.log('Config fallback, native captions, Japanese number review, direct PCM, seek isolation and MANA switch passed');
};
