module.exports=async({ctx,p,worker,url,assert,checkSix})=>{
  await worker.evaluate(()=>chrome.storage.session.set({inkExperiment:true}));
  assert(await worker.evaluate(()=>globalThis.mp17Ready));
  async function choose(number){
    const popup=await ctx.newPage();
    await p.bringToFront();
    popup.setDefaultTimeout(6000);
    await popup.goto(new URL('../popup.html',worker.url()).href);
    try{
      await popup.click(number===16?'#stable':number===17?'#next':'#local');
      await p.waitForFunction(n=>document.querySelector('#hud-logs')?.innerText.includes('Manga Pro '+n+'.'),number);
    }catch(e){
      console.log('Picker:',popup.isClosed()?'closed':await popup.innerText('body'));
      throw e;
    }finally{if(!popup.isClosed())await popup.close();}
    assert.equal(await p.locator('#gemini-manga-hud').count(),1);
  }
  const baseline=await worker.evaluate(()=>MangaCore.cacheStats());
  await choose(17);
  console.log('Picker switched v16 → v17.');
  await p.evaluate(()=>{
    document.querySelectorAll('section').forEach(el=>el.remove());
    for(const [id,blank] of [['one',false],['blank',true]]){
      const c=document.createElement('canvas');
      c.id=id;c.width=480;c.height=720;
      const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,480,720);
      if(!blank){g.fillStyle='black';g.font='38px sans-serif';g.fillText('민수',50,200);g.fillText('안녕하세요',50,400);}
      document.body.prepend(c);
    }
  });
  const alteredBytes=await p.evaluate(()=>{
    const c=document.querySelector('#blank');
    const bytes=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
    return bytes.reduce((n,b)=>n+(b!==255),0);
  });
  if(alteredBytes)console.log('Blank white canvas has',alteredBytes,'non-white bytes on readback.');
  await worker.evaluate(noisy=>{
    globalThis.count17=0;
    globalThis.blankChecks=[];
    // Some browsers perturb canvas bytes. The legacy reader must then use
    // two independent model confirmations instead of skipping the image.
    if(noisy)globalThis.discoverModels=async(key,preferred)=>preferred.slice(0,1);
    globalThis.fetchTextWithTimeout=async(url,opts)=>{
      if(noisy && globalThis.count17<3){
        const parts=JSON.parse(opts.body).contents[0].parts;
        const image=parts.find(p=>p.inline_data)?.inline_data;
        if(image){
          const blob=new Blob([Uint8Array.from(atob(image.data),c=>c.charCodeAt(0))],{type:'image/jpeg'});
          const bitmap=await createImageBitmap(blob);
          const wholePanel=bitmap.width*3===bitmap.height*2;
          const ctx=new OffscreenCanvas(80,120).getContext('2d');
          ctx.drawImage(bitmap,0,0,80,120);
          bitmap.close();
          if(wholePanel&&ctx.getImageData(0,0,80,120).data.every(b=>b>240)){
            globalThis.blankChecks.push(url.split('/models/').pop().split(':')[0]);
            const text=JSON.stringify({detectedLanguage:'None',translations:[]});
            return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
          }
        }
      }
      const n=++globalThis.count17;
      if(n===2)globalThis.repairPrompt=JSON.parse(opts.body).contents[0].parts[0].text;
      const text=JSON.stringify({detectedLanguage:'Korean',
        terms:[{source:'민수',target:'Minsu'}],
        translations:n===1?[
          {original_text:'민수',translated:'Minsu',box_2d:[60,50,260,300],text_type:'dialogue'},
          {original_text:'안녕하세요',translated:'안녕하세요',box_2d:[620,50,850,600],text_type:'dialogue'}]:
          [{original_text:'안녕하세요',translated:n===2?'Hello':'Greetings',box_2d:[50,50,850,750],text_type:'dialogue'}]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  },alteredBytes>0);
  await p.click('details:has(#mp17-series) summary');
  await p.fill('#mp17-series','Test series');
  await p.click('#mp17-load');
  await p.waitForFunction(()=>document.querySelector('#mp17-active').textContent.includes('Test'));
  await p.click('#ctrl-start-btn');
  try{
    await p.waitForSelector('#one[data-translated=true]');
    await p.waitForSelector('#blank[data-translated=empty]');
    await p.click('#mp17-load');
    await p.waitForFunction(()=>document.querySelector('#mp17-terms').value.includes('Minsu'));
  }catch(e){console.log(await p.innerText('#hud-logs'),await p.innerText('#mp17-series-info'));throw e;}
  const bubbles=JSON.parse(await p.getAttribute('#one','data-translation-map'));
  assert.deepEqual(bubbles.map(b=>b.translated),['Minsu','Hello']);
  assert.equal(await worker.evaluate(()=>globalThis.count17),2);
  const blankChecks=await worker.evaluate(()=>globalThis.blankChecks);
  assert.equal(blankChecks.length,alteredBytes?2:0);
  assert.equal(new Set(blankChecks).size,blankChecks.length);
  assert.match(await worker.evaluate(()=>globalThis.repairPrompt),/Nearby dialogue.*Minsu/);
  await p.click('#reader-edit-btn');
  const box=p.locator('.gemini-bounding-box').filter({hasText:'Hello'}).first();
  await box.hover();
  await box.locator('[title="Retranslate only this bubble"]').click();
  try{
    await p.waitForFunction(()=>document.querySelector('#one').dataset.translationMap.includes('Greetings'));
  }catch(e){console.log(await p.innerText('#hud-logs'));throw e;}
  const edited=JSON.parse(await p.getAttribute('#one','data-translation-map'));
  assert.deepEqual(edited.map(b=>b.translated),['Minsu','Greetings']);
  assert.equal(await worker.evaluate(()=>globalThis.count17),3);
  await p.click('#reader-edit-btn');
  console.log(alteredBytes?'Perturbed canvas confirmed empty twice.':'Uniform panel bypass passed.', 'Single-bubble recovery and learned terms passed.');
  await checkSix();
  await p.evaluate(()=>{
    document.querySelectorAll('canvas').forEach(el=>el.remove());
    const c=document.createElement('canvas');
    c.id='extra-tall';c.width=600;c.height=12500;
    const g=c.getContext('2d');
    g.fillStyle='white';g.fillRect(0,0,600,c.height);
    g.fillStyle='#232041';
    for(let y=0;y<c.height;y+=2500)g.fillRect(35,y+160,420,2180);
    document.body.prepend(c);
  });
  await worker.evaluate(()=>{
    globalThis.tallCalls=0;
    globalThis.fetchTextWithTimeout=async()=>{
      globalThis.tallCalls++;
      const text=JSON.stringify({detectedLanguage:'Korean',translations:[
        {original_text:'어',translated:'Oh',box_2d:[450,90,455,170],text_type:'dialogue'}
      ]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  await p.click('#ctrl-start-btn');
  await p.waitForSelector('#extra-tall[data-translated=true]');
  const tallCalls=await worker.evaluate(()=>globalThis.tallCalls);
  // A gutter containing changed pixels is no longer provably safe. Allow
  // only the original overlapping plan in addition to the verified cuts.
  assert(tallCalls===5 || (alteredBytes>0&&tallCalls===6), 'Unexpected tall strip plan, '+tallCalls+' calls');
  await p.waitForFunction(n=>document.querySelectorAll('.gemini-bounding-box').length===n,tallCalls);
  const map=JSON.parse(await p.getAttribute('#extra-tall','data-translation-map'));
  assert.equal(map.length,tallCalls);
  for(const {box_2d:b} of map)assert(b[2]>b[0]&&b[2]-b[0]<2);
  console.log('12,500px reader,',tallCalls===5?'verified gutters':'overlapping fallback', 'and sub-unit text boxes passed.');
  await p.evaluate(()=>{
    const video=document.createElement('video');
    video.src='/tone.wav';video.muted=true;
    video.style.cssText='width:480px;height:270px;position:fixed;left:0;top:0';
    document.body.append(video);
    const track=video.addTextTrack('subtitles','Korean','ko');
    track.mode='showing';
    track.addCue(new VTTCue(0,2,'민수'));
    track.addCue(new VTTCue(3,6,'어디'));
  });
  await p.waitForFunction(()=>document.querySelector('video').seekable.length>0);
  await worker.evaluate(()=>{
    globalThis.clips=[];
    globalThis.fetchTextWithTimeout=async(url,opts)=>{
      const parts=JSON.parse(opts.body).contents[0].parts;
      const audio=parts.find(part=>part.inlineData);
      let hz=0,duration=0;
      if(audio){
        const raw=atob(audio.inlineData.data);
        const bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
        const wav=new DataView(bytes.buffer);
        duration=(bytes.byteLength-44)/32000;
        for(let i=44+32000;i<44+64000 && i<bytes.byteLength-2;i+=2)
          if(wav.getInt16(i,true)<=0 && wav.getInt16(i+2,true)>0)hz++;
      }
      globalThis.clips.push({audio:!!audio,hz,duration,terms:parts[0].text.includes('Minsu')});
      const text=JSON.stringify({cues:audio?[{startMs:0,endMs:1800,text:'Minsu'}]:
        [{id:0,text:'Minsu'},{id:1,text:'Where?'}]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  await p.selectOption('#mp-source','Korean');
  await p.selectOption('#mp-mode','track');
  await p.check('#mp17-cache');
  const waitLine=async pattern=>{
    try{await p.waitForFunction(re=>new RegExp(re).test(document.querySelector('#mp-live-status').textContent),pattern);}
    catch(e){console.log(await p.innerText('#mp-live-status'),await p.innerText('#mp17-count'));throw e;}
  };
  await p.click('#mp-live');
  await waitLine('Timed captions ready');
  await p.click('#mp-live');
  assert.match(await p.innerText('#mp17-count'),/2 lines · local cache/);
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#mp17-export')]);
  const exportText=require('node:fs').readFileSync(await download.path(),'utf8');
  assert.match(exportText,/00:00:03,000 --> 00:00:06,000\s+Where\?/);
  await p.click('#mp-live');
  await waitLine('Reusing timed subtitles');
  await p.click('#mp-live');
  assert.equal(await worker.evaluate(()=>globalThis.clips.length),1);
  assert(await worker.evaluate(()=>globalThis.clips[0].terms));
  await p.click('#mp17-clear');
  await p.waitForFunction(()=>document.querySelector('#mp17-count').textContent==='Cleared');
  console.log('Saved subtitle replay without repeat translation, SRT download, cache deletion and shared series prompts passed.');
  await p.selectOption('#mp-mode','ahead');
  const start=Date.now();
  await p.click('#mp-live');
  await waitLine('4×');
  const elapsed=Date.now()-start;
  const clip=await worker.evaluate(()=>globalThis.clips[1]);
  assert(clip.audio && Math.abs(clip.hz-440)<6,JSON.stringify(clip));
  console.log('First 6 s in adaptive mode:',elapsed,'ms. Restored tone:',clip.hz,'Hz.');
  await p.click('#mp-live');
  await p.click('#mp-live');
  await waitLine('Reusing timed subtitles');
  await p.click('#mp-live');
  await p.uncheck('#mp17-cache');
  await p.evaluate(()=>document.querySelector('video').src='/pause.wav');
  await p.waitForFunction(()=>document.querySelector('video').seekable.length>0);
  const pausedStart=Date.now();
  await p.click('#mp-live');
  await waitLine('4×');
  const pauseElapsed=Date.now()-pausedStart;
  const opening=await worker.evaluate(()=>globalThis.clips.at(-1));
  assert(opening.audio && opening.duration>=3.6 && opening.duration<6 && Math.abs(opening.hz-440)<6,JSON.stringify(opening));
  console.log('First paused audio clip:',opening.duration,'s in',pauseElapsed,'ms. Restored tone:',opening.hz,'Hz.');
  await p.click('#mp-live');
  const settings=await ctx.newPage();
  settings.setDefaultTimeout(7000);
  await settings.goto(new URL('../options17.html',worker.url()).href);
  await settings.click('[data-tab="credentials"]');
  await settings.waitForFunction(()=>document.querySelector('#key-health-summary').textContent.includes('6 saved'));
  assert.equal(await settings.evaluate(async()=> (await MangaCore.studioList('series')).length),1);
  assert((await settings.evaluate(async()=> (await MangaCore.cacheStats()).panels))>=2);
  assert.deepEqual(await worker.evaluate(()=>MangaCore.cacheStats()),baseline);
  assert.equal(await settings.locator('#clear-captions').count(),1);
  settings.on('dialog',d=>d.accept());
  await settings.click('[data-tab="storage"]');
  for(const store of ['captions','series']){
    assert.equal(await settings.evaluate(async name=>(await MangaCore.studioList(name)).length,store),1);
    await settings.click('#clear-'+store);
    await settings.waitForFunction(async name=>(await MangaCore.studioList(name)).length===0,store);
  }
  await settings.close();
  await p.bringToFront();
  console.log('v17 preferences, series and separate IndexedDB with unchanged v16 cache passed.');
  await choose(16);
  assert.equal(await p.locator('#mp17-series').count(),0);
  console.log('Picker switched v17 → v16.');
  assert(await worker.evaluate(()=>globalThis.mp18Ready));
  await choose(18);
  try{await require('./smoke18.cjs')({ctx,p,worker,assert,checkSix});}
  catch(e){console.log(await p.innerText('#hud-logs'),await p.innerText('#mp-live-status'),await p.innerText('#mp18-series-info'));throw e;}
  await choose(17);
  await choose(16);
  const image=require('node:fs').readFileSync(require('node:path').join(__dirname,'../fixtures/panel.png'));
  const JSZip=require('../vendor/jszip.min.js');
  const archive=await new JSZip().file('panel.png',image).generateAsync({type:'nodebuffer'});
  for(const file of ['reader.html','reader17.html','reader18.html']){
    const reader=await ctx.newPage();
    reader.setDefaultTimeout(6000);
    await reader.goto(new URL('../'+file,worker.url()).href);
    for(const [name,buffer] of [['panel.png',image],['book.cbz',archive]]){
      await reader.setInputFiles('#files',{name,mimeType:name.endsWith('png')?'image/png':'application/zip',buffer});
      const prior=await reader.getAttribute('#page','src');
      await reader.click('#load');
      try{
        await reader.waitForFunction(prev=>{
          const page=document.querySelector('#page');
          return page.src!==prev&&page.src.startsWith('blob:')&&page.naturalWidth>0;
        },prior);
      }catch(e){console.log(await reader.innerText('#reader-status'));throw e;}
      assert.match(await reader.innerText('#reader-status'),/Page 1\/1/);
    }
    await reader.close();
  }
  console.log('All three local readers opened PNG and CBZ chapters.');
};
