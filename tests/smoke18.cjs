module.exports=async({ctx,p,worker,assert,checkSix})=>{
  console.log('Picker opened v18.');
  assert.equal(await p.isChecked('#mp18-local'),false);
  assert.equal(await p.isChecked('#mp18-long'),true);
  await p.evaluate(()=>{
    document.querySelectorAll('section,canvas').forEach(c=>c.remove());
    const c=document.createElement('canvas');
    c.id='one';c.width=480;c.height=720;
    const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,480,720);
    g.strokeRect(2,2,475,715);
    g.fillStyle='black';g.font='52px sans-serif';g.fillText('5분',170,360);
    document.body.prepend(c);
  });
  await worker.evaluate(()=>{
    globalThis.calls18=[];
    globalThis.fetchTextWithTimeout=async(url,opts)=>{
      const body=JSON.parse(opts.body);
      globalThis.calls18.push(body.contents[0].parts[0].text);
      globalThis.schema18=body.generationConfig.responseSchema;
      const text=JSON.stringify({detectedLanguage:'Korean',
        translations:[{s:'5분',t:globalThis.calls18.length===1?'50 minutes':'5 minutes',k:'dialogue',box_2d:[380,260,570,650]}]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  await p.click('details:has(#mp18-series) summary');
  await p.fill('#mp18-series','Test series');
  await p.click('#mp18-load');
  await p.waitForFunction(()=>document.querySelector('#mp18-active').textContent.includes('Test'));
  await p.fill('#mp18-cast','Minsu = Formal with elders');
  await p.evaluate(()=>document.querySelector('#mp18-series-info').textContent='');
  await p.click('#mp18-save');
  await p.waitForFunction(()=>/Learning/i.test(document.querySelector('#mp18-series-info').textContent));
  await p.click('details:has(#mp18-deep) summary');
  await p.check('#mp18-deep');
  await p.click('#ctrl-start-btn');
  await p.waitForSelector('#one[data-translated=true]',{timeout:25000});
  const bubbles=JSON.parse(await p.getAttribute('#one','data-translation-map'));
  assert.deepEqual(bubbles.map(b=>b.translated),['5 minutes']);
  const calls=await worker.evaluate(()=>globalThis.calls18);
  assert.equal(calls.length,2);
  assert.match(calls[0],/Formal with elders/);
  assert.match(calls[1],/number mismatch/);
  assert.match(await p.innerText('#hud-logs'),/OCR (wasm|webgpu)/);
  assert.deepEqual(await worker.evaluate(()=>globalThis.schema18.properties.translations.items.required),['box_2d','s','t','k']);
  assert.equal(await p.locator('.gemini-bubble-toolbar').count(),0);
  await p.click('#reader-edit-btn');
  const box=p.locator('.gemini-bounding-box').filter({hasText:'5 minutes'}).first();
  await box.hover();
  const repair=box.locator('[title="Restore artwork locally"]');
  assert.equal(await repair.innerText(),'Repair');
  if(process.env.MANGA_PAINT){
    await repair.click();
    await p.waitForFunction(()=>/Artwork unchanged|Local artwork repair/.test(document.querySelector('#hud-logs').textContent),null,{timeout:99000});
    assert.equal(await repair.innerText(),'Undo');
    assert.equal(await box.locator('canvas').count(),1);
    await box.hover();
    await repair.click();
    assert.equal(await box.locator('canvas').count(),0);
    console.log('Local artwork restoration and undo passed.');
  }
  await p.click('#reader-edit-btn');
  await p.uncheck('#mp18-deep');
  console.log('Local detector, voice profile, compact response, number correction and deferred editing passed.');
  await checkSix();
  const count=await worker.evaluate(()=>globalThis.calls18.length);
  await p.evaluate(()=>{
    const video=document.createElement('video');
    video.src='/speech.wav';video.muted=true;
    video.style.cssText='width:480px;height:270px;position:fixed;left:0;top:0';
    document.body.append(video);
  });
  await p.waitForFunction(()=>document.querySelector('video').seekable.length>0);
  await p.selectOption('#mp-source','English');
  await p.selectOption('#mp-mode','ahead');
  await p.check('#mp18-local');
  await p.click('#mp-live');
  await p.waitForFunction(()=>/2×/.test(document.querySelector('#mp-live-status').textContent),null,{timeout:35000});
  await p.click('#mp-live');
  assert.equal(await worker.evaluate(()=>globalThis.calls18.length),count);
  const [download]=await Promise.all([p.waitForEvent('download'),p.click('#mp18-export')]);
  const transcript=require('node:fs').readFileSync(await download.path(),'utf8');
  assert.match(transcript,/train.*station/i);
  console.log('Local look ahead through real Whisper, SRT export and no Gemini audio or text requests passed.',transcript.slice(0,125));
  await p.uncheck('#mp18-local');
  await p.evaluate(()=>document.querySelector('video').src='/pause.wav');
  await p.waitForFunction(()=>document.querySelector('video').seekable.length>0);
  await worker.evaluate(()=>{
    globalThis.fetchTextWithTimeout=async(url,opts)=>{
      const parts=JSON.parse(opts.body).contents[0].parts;
      const audio=parts.find(part=>part.inlineData);
      if(audio)globalThis.duration18??=(atob(audio.inlineData.data).length-44)/32000;
      const text=JSON.stringify({cues:audio?[{startMs:0,endMs:2300,text:'Hello'}]:[]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  const start=Date.now();
  await p.click('#mp-live');
  await p.waitForFunction(()=>/4×/.test(document.querySelector('#mp-live-status').textContent));
  const elapsed=Date.now()-start;
  const duration=await worker.evaluate(()=>globalThis.duration18);
  assert(duration>=3 && duration<3.6,duration);
  console.log('v18 opening cloud clip',duration,'seconds prepared in',elapsed,'ms.');
  await p.click('#mp-live');
  await p.evaluate(()=>{
    const track=document.querySelector('video').addTextTrack('subtitles','Japanese','ja');
    track.mode='showing';
    track.addCue(new VTTCue(0,2,'あと５分です'));
    track.addCue(new VTTCue(2,4,'急げ！'));
  });
  await worker.evaluate(()=>{
    globalThis.checks18=[];
    globalThis.fetchTextWithTimeout=async(url,opts)=>{
      const parts=JSON.parse(opts.body).contents[0].parts;
      globalThis.checks18.push(parts);
      const text=JSON.stringify({cues:globalThis.checks18.length===1?
        [{id:0,text:'50 minutes left'},{id:1,text:'Hurry!'}]:[{id:0,text:'5 minutes left'}]});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
  });
  await p.selectOption('#mp-source','Japanese');
  await p.selectOption('#mp-mode','track');
  await p.click('#mp-live');
  await p.waitForFunction(()=>/Timed captions ready/.test(document.querySelector('#mp-live-status').textContent));
  await p.click('#mp-live');
  const [subs]=await Promise.all([p.waitForEvent('download'),p.click('#mp18-export')]);
  const trackFile=require('node:fs').readFileSync(await subs.path(),'utf8');
  assert.match(trackFile,/00:00:02,000\s+5 minutes left/);
  assert.match(trackFile,/00:00:04,000\s+Hurry!/);
  const checks=await worker.evaluate(()=>globalThis.checks18);
  assert.equal(checks.length,2);
  assert.match(checks[0][0].text,/Formal with elders/);
  assert.match(checks[1][0].text,/number mismatch/);
  assert(!checks.flat().some(part=>part.inlineData));
  console.log('Japanese timed captions, selective correction and unchanged timestamps passed.');
  await p.evaluate(()=>{
    const track=document.querySelector('video').addTextTrack('captions','English','en-US');
    track.mode='showing';
    track.addCue(new VTTCue(0.133,2.422,'Five minutes left.'));
    track.addCue(new VTTCue(2.422,4.651,'Hurry up!'));
  });
  await p.selectOption('#mp-source','Auto');
  const began=Date.now();
  await p.click('#mp-live');
  await p.waitForFunction(()=>/Timed captions ready/.test(document.querySelector('#mp-live-status').textContent));
  const elapsedNative=Date.now()-began;
  await p.click('#mp-live');
  assert.equal(await worker.evaluate(()=>globalThis.checks18.length),2);
  const [native]=await Promise.all([p.waitForEvent('download'),p.click('#mp18-export')]);
  const file=require('node:fs').readFileSync(await native.path(),'utf8');
  assert.match(file,/00:00:00,133 --> 00:00:02,422\s+Five minutes left\./);
  assert.match(file,/00:00:04,651\s+Hurry up!/);
  console.log('Matching track without API requests in',elapsedNative,'ms. Exact timestamps passed.');
  if(process.env.MANGA_FAKE_LIVE){
    await worker.evaluate(()=>{
      chrome.tabCapture.getMediaStreamId=async()=> 'synthetic-v18';
    });
    await p.selectOption('#mp-mode','live');
    await p.selectOption('#mp-source','English');
    await p.check('#mp18-local');
    await p.click('#mp-live');
    await p.waitForFunction(()=>/Listening · local Whisper/.test(document.querySelector('#mp-live-status').textContent));
    await p.waitForFunction(()=>/^1 lines/.test(document.querySelector('#mp18-count').textContent),null,{timeout:30000});
    await p.click('#mp-live');
    const [liveFile]=await Promise.all([p.waitForEvent('download'),p.click('#mp18-export')]);
    assert.match(require('node:fs').readFileSync(await liveFile.path(),'utf8'),/train.*station/i);
    assert.equal(await worker.evaluate(()=>globalThis.checks18.length),2);
    console.log('Local Live test with a generated MediaStream and a simulated tab grant passed.');
    // Keep Gemini traffic entirely inside the disposable worker. The actual
    // audio worklet, offscreen port, subtitle renderer and SRT exporter run.
    await worker.evaluate(()=>{
      globalThis.cloudFrames=0;
      let resolveInput;
      const buffered=new Promise(resolve=>resolveInput=resolve);
      chrome.runtime.onConnect.addListener(port=>{
        if(!port.name.startsWith('stream18:'))return;
        let count=0;
        port.onMessage.addListener(()=>{if(++count===12)resolveInput();});
      });
      globalThis.fetchTextWithTimeout=async url=>{
        if(!url.endsWith('/auth_tokens'))throw Error('Unexpected endpoint');
        return {ok:true,text:JSON.stringify({name:'fixture'})};
      };
      globalThis.WebSocket=class {
        static OPEN=1;
        constructor(){
          this.readyState=1;this.bufferedAmount=0;
          setTimeout(()=>this.onopen(),20);
        }
        send(data){
          const msg=JSON.parse(data);
          const emit=body=>this.onmessage({data:JSON.stringify(body)});
          if(msg.setup){
            if(!msg.setup.outputAudioTranscription)throw Error('Missing subtitles');
            return buffered.then(()=>emit({setupComplete:{}}));
          }
          const pcm=atob(msg.realtimeInput.audio.data);
          if(pcm.length!==640)throw Error('Invalid live frame');
          globalThis.cloudFrames++;
          if(!this.didSpeak && /[^\x00]/.test(pcm)){
            this.didSpeak=true;
            emit({serverContent:{outputTranscription:{text:'The train'}}});
            emit({serverContent:{outputTranscription:{text:' is here.',finished:true}}});
          }
        }
        close(){this.readyState=3;}
      };
    });
    await p.uncheck('#mp18-local');
    await p.selectOption('#mp-source','Japanese');
    await p.click('#mp-live');
    await p.waitForFunction(()=>/Listening · Gemini Live/.test(document.querySelector('#mp-live-status').textContent));
    await p.waitForFunction(()=>/^1 lines/.test(document.querySelector('#mp18-count').textContent));
    await p.click('#mp-live');
    const [cloudFile]=await Promise.all([p.waitForEvent('download'),p.click('#mp18-export')]);
    assert.match(require('node:fs').readFileSync(await cloudFile.path(),'utf8'),/The train is here\./);
    const nameBox=p.locator('#mp18-names');
    await nameBox.locator('..').locator('summary').click();
    await nameBox.fill('train = express');
    const [edited]=await Promise.all([p.waitForEvent('download'),p.click('#mp18-export')]);
    assert.match(require('node:fs').readFileSync(await edited.path(),'utf8'),/The express is here\./);
    await nameBox.fill('');
    const frames=await worker.evaluate(()=>globalThis.cloudFrames);
    assert(frames>=12,frames);
    console.log('Gemini Live simulation, 20 ms audio, initial buffering, incremental captions and SRT passed.',frames,'frames');
  }
  const settings=await ctx.newPage();
  await settings.goto(new URL('../options18.html',worker.url()).href);
  await settings.click('[data-tab="credentials"]');
  await settings.waitForFunction(()=>document.querySelector('#key-health-summary').textContent.includes('6 saved'));
  const series=await settings.evaluate(async()=>await MangaCore.studioList('series'));
  assert.equal(series[0].value.cast[0].name,'Minsu');
  await settings.close();
  await p.bringToFront();
};
