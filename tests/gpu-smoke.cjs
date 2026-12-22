module.exports=async({ctx,p,worker,assert})=>{
  await worker.evaluate(()=>chrome.storage.session.set({inkExperiment:true}));
  p.setDefaultTimeout(13000);
  const choose=async(id,text)=>{
    const pop=await ctx.newPage();
    await p.bringToFront();
    await pop.goto(new URL('../popup.html',worker.url()).href);
    await pop.click('#'+id);
    try{await p.waitForFunction(t=>document.querySelector('#hud-logs')?.innerText.includes(t),text);}
    catch(e){if(!pop.isClosed())console.log(await pop.innerText('body'));throw e;}
    finally{if(!pop.isClosed())await pop.close();}
    assert.equal(await p.locator('#gemini-manga-hud').count(),1);
  };
  await worker.evaluate(()=>{
    globalThis.discoverModels=async()=>['fake-flash'];
    globalThis.gpuCalls=[];
    globalThis.fetchTextWithTimeout=async(url,opts)=>{
      const body=JSON.parse(opts.body);
      globalThis.gpuCalls.push({prompt:body.contents[0].parts[0].text,required:body.generationConfig.responseSchema.properties.translations.items.required});
      const text=JSON.stringify({detectedLanguage:'Korean',translations:[{s:'안녕하세요',t:'Hello',box_2d:[90,100,300,440],k:'dialogue',p:1}]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  await choose('local','18.2.2');
  await choose('gpu','18.gpu');
  const settings=await ctx.newPage();
  await settings.goto(new URL('../gpu.html',worker.url()).href);
  await settings.waitForFunction(()=>!document.querySelector('#adapter').textContent.includes('Checking'));
  console.log(await settings.innerText('#adapter'));
  if(!process.env.GPU_SKIP_WARM){
    await settings.click('#warm');
    await settings.waitForFunction(()=>!document.querySelector('#warm').disabled,null,{timeout:65000});
    const result=await settings.innerText('#result');
    console.log(result);
    assert.match(result,/Speech recognized/);
    assert.match(result,/Voice model ready/);
  }
  await settings.close();
  await p.bringToFront();
  await p.evaluate(()=>{
    document.querySelectorAll('section,canvas').forEach(el=>el.remove());
    for(let n=0;n<3;n++){
      const panel=document.createElement('canvas');panel.width=480;panel.height=720;
      const g=panel.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,480,720);
      g.fillStyle='black';g.font='36px sans-serif';g.fillText('안녕하세요',50,170);
      document.body.prepend(panel);
    }
  });
  assert(await p.isChecked('#mp18-local'));
  await p.click('details:has(#mp18-series) summary');
  await p.fill('#mp18-series','GPU series');
  await p.click('#mp18-load');
  await p.waitForFunction(()=>document.querySelector('#mp18-active').textContent.includes('GPU series'));
  await p.fill('#mp18-cast','Minsu | red scarf = formal');
  await p.evaluate(()=>document.querySelector('#mp18-series-info').textContent='');
  await p.click('#mp18-save');
  await p.waitForFunction(()=>document.querySelector('#mp18-series-info').textContent.includes('Learning'));
  await p.click('#ctrl-start-btn');
  await p.waitForFunction(()=>document.querySelectorAll('canvas[data-translated=true]').length===3);
  const calls=await worker.evaluate(()=>globalThis.gpuCalls);
  assert.equal(calls.length,1);
  assert(calls[0].required.includes('p'));
  assert.match(calls[0].prompt,/red scarf/);
  const title=await p.locator('.gemini-text-bubble').first().getAttribute('title');
  assert.match(title,/Minsu/);
  console.log('Three identical panels, one request. Visual cast profile and likely speaker tooltip passed.');
  if(!process.env.GPU_SKIP_WARM){
    await p.evaluate(()=>{
      const v=document.createElement('video');v.muted=true;v.src='/speech.wav';
      v.style.cssText='width:480px;height:270px;position:fixed;left:0;top:0';
      document.body.append(v);
    });
    await p.waitForFunction(()=>document.querySelector('video').seekable.length>0);
    await p.selectOption('#mp-source','English');
    await p.selectOption('#mp-mode','ahead');
    await p.check('#mp18-voices');
    await p.click('#mp-live');
    await p.waitForFunction(()=>/2×/.test(document.querySelector('#mp-live-status').textContent),null,{timeout:40000});
    console.log(await p.innerText('#mp18-adapter'));
    assert.match(await p.innerText('#mp18-adapter'),/Whisper Small/);
    await p.click('#mp-live');
    const [download]=await Promise.all([p.waitForEvent('download'),p.click('#mp18-export')]);
    const srt=require('node:fs').readFileSync(await download.path(),'utf8');
    console.log(srt.slice(0,140));
    assert.match(srt,/train.*station/i);
    assert.match(srt,/\[Voice 1\]/);
    assert.equal(await worker.evaluate(()=>globalThis.gpuCalls.length),1);
  }
  await choose('local','18.2.2');
  assert.equal(await p.isChecked('#mp18-voices'),false);
  console.log('Switch back to regular v18 passed.');
};
