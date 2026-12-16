// Optional local integration benchmark run by browser-live.cjs.
// No third-party content, real API calls, or persistent browser profile.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

exports.installBaseline=async(root,dir)=>{
  const zip=fs.readFileSync(path.join(root,'release/history/Manga-Pro-17.0.0.zip'));
  assert.equal(require('node:crypto').createHash('sha256').update(zip).digest('hex'),
    'f62a0790918dae7cf5624baac0cc76b2158012748eac2c2d5c22950732f644f5');
  const prev=await require('../vendor/jszip.min.js').loadAsync(zip);
  for(const file of ['dist/v17-content.js','dist/v17-worker.js','dist/v17-pcm.js']){
    fs.writeFileSync(path.join(dir,file),await prev.file(file).async('nodebuffer'));
  }
};

exports.run=async(p,worker)=>{
  p.setDefaultTimeout(30000);
  const gpu=process.env.MANGA_BENCH==='gpu';
  const layout=process.env.MANGA_BENCH==='strips';
  const compare=layout||gpu||process.env.MANGA_BENCH==='compare';
  const engines=layout?['original','optimized']:gpu?[18,'18.gpu']:compare?[17,18]:[process.env.MANGA_BENCH==='v18'?18:17];
  const pages=new Map();
  for(const id of engines){
    const page=pages.size?await p.context().newPage():p;
    if(page!==p){
      page.on('dialog',dialog=>dialog.accept());
      await page.goto(p.url());
    }
    await page.bringToFront();
    await worker.evaluate(async engine=>{
    globalThis.discoverModels=async()=>['fake-flash'];
    globalThis.requests=0;
    globalThis.active=0;
    globalThis.peak=0;
    globalThis.fetchTextWithTimeout=async(url,opts)=>{
      ++globalThis.requests;
      globalThis.peak=Math.max(globalThis.peak,++globalThis.active);
      await new Promise(resolve=>setTimeout(resolve,300));
      --globalThis.active;
      const text=JSON.stringify({detectedLanguage:'Korean',
        translations:Array.from({length:8},(_,n)=>({
          original_text:'안녕하세요',translated:'Hello there, it is good to see you again.',
          box_2d:[40+n*120,80,90+n*120,500],text_type:'dialogue'
        }))});
      return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text}]}}]})};
    };
    const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
    await openEngine(tab.id,engine);
    },layout?18:id);
    if(layout)await page.evaluate(enabled=>{document.querySelector('#mp18-long').checked=enabled;},id==='optimized');
    const version=layout?id:(await page.innerText('#hud-logs')).match(/Manga Pro (\d+\.\d+\.\d+|18\.gpu)/)[1];
    pages.set(id,{page,version});
  }
  for(const gaps of [true,false]){
    const results=new Map(engines.map(id=>[id,[]]));
    for(let n=0;n<(compare?6:3);n++){
      for(const id of n%2?[...engines].reverse():engines){
      const p=pages.get(id).page;
      await p.bringToFront();
      await p.evaluate(({gaps,n})=>{
        document.querySelectorAll('section,canvas').forEach(c=>c.remove());
        for(let k=0;k<3;k++){
          const c=document.createElement('canvas');
          c.width=600;c.height=12000;
          c.style.display='block';
          const ctx=c.getContext('2d');
          ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
          // Five scenes, either continuous or with 320px unbroken white gutters.
          for(let y=0;y<c.height;y+=2400){
            const gradient=ctx.createLinearGradient(0,y,600,y+2400);
            gradient.addColorStop(0,'#f3cddb');gradient.addColorStop(1,'#8d94b3');
            ctx.fillStyle=gradient;ctx.fillRect(0,y+(gaps?160:0),600,gaps?2080:2400);
            ctx.font='32px sans-serif';ctx.fillStyle='#182936';
            for(let i=0;i<8;i++)ctx.fillText('안녕하세요 · '+[n,k,i,y].join(' '),60,y+230+i*280);
          }
          document.body.append(c);
        }
      },{gaps,n:layout?n*2+Number(id==='optimized'):n});
      await worker.evaluate(()=>{globalThis.requests=0;globalThis.peak=0;});
      const start=performance.now();
      await p.click('#ctrl-start-btn');
      try{
        await p.waitForFunction(()=>document.querySelectorAll('canvas[data-translated=true]').length===3 &&
          !document.querySelector('#ctrl-start-btn').disabled);
      }catch(e){console.log(await p.innerText('#hud-logs'));throw e;}
      const ms=Math.round(performance.now()-start);
      const {calls,peak}=await worker.evaluate(()=>({calls:globalThis.requests,peak:globalThis.peak}));
      assert(calls>0&&peak<=6);
      results.get(id).push({ms,calls,peak});
      }
    }
    for(const [id,rows] of results){
      const times=rows.map(r=>r.ms).sort((a,b)=>a-b);
      const median=(times[Math.floor(times.length/2)]+times[Math.floor((times.length-1)/2)])/2;
      console.log(pages.get(id).version,gaps?'gutters':'continuous',times.join(','),'median',median,'calls',rows.map(r=>r.calls).join(','),'peak',Math.max(...rows.map(r=>r.peak)));
    }
  }
};
