// Optional paid smoke. The private Ink worker lives in a separate browser
// context. Reader pages never receive keys. No requests or panels are saved.
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium,sites,open}=require('./android-hybrid-sites.cjs');
const root=path.resolve('android-app/app/src/main/assets/ink');
const origin='https://ink.mangapro.invalid';
(async()=>{
  const dry=process.argv.includes('--fixture-only');
  if(!dry&&process.env.MANGA_REAL_TEST!=='yes')throw Error('Opt in to paid samples');
  const keys=dry?[]:[...new Set(fs.readFileSync('.env','utf8').match(/(?:AIza|AQ\.)[a-zA-Z0-9_.-]{16,}/g)||[])].slice(0,2);
  assert(dry||keys.length===2,'No test keys');
  const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try{
    const p=await b.newPage();
    let calls=0,denied=0;
    const statuses=[];
    p.context().on('response',r=>{if(new URL(r.url()).hostname==='generativelanguage.googleapis.com')statuses.push(r.status())});
    await p.context().route('**/*',async r=>{
      const u=new URL(r.request().url());
      if(u.origin===origin){
        const file=path.resolve(root,'.'+u.pathname);
        if(file.startsWith(root+path.sep)&&fs.existsSync(file))return r.fulfill({path:file});
      }
      if(u.origin==='https://generativelanguage.googleapis.com'&&u.pathname.startsWith('/v1beta/models')){
        if(r.request().method()!=='POST')return r.continue();
        if(calls<4){calls++;return r.continue()}
        denied++;
      }
      return r.abort();
    });
    if(!dry){
    await p.goto(origin+'/index.html');
    await p.evaluate(keys=>{
      const c=new MessageChannel();
      window.port=c.port1;
      port.onmessage=e=>{if(JSON.parse(e.data).action==='connected')port.postMessage(JSON.stringify({action:'boot',keys,language:'English',mode:'Pro'}))};
      window.postMessage('ink-private',location.origin,[c.port2]);
    },keys);
    await p.waitForFunction(()=>window.inkAndroid?.ready);
    }
    for(const url of (process.argv.includes('--manga-only')?[sites[0]]:[sites[0],sites[2]])){
      calls=denied=statuses.length=0;
      const reader=await open(b,url);
      await reader.waitForFunction(()=>/One Piece|Tower of God/i.test(document.title),null,{timeout:14000});
      assert.match(await reader.title(),/One Piece|Tower of God/i,'Unexpected chapter');
      await reader.evaluate(fs.readFileSync('android-app/app/src/main/assets/shield/reader-overlay.js','utf8'));
      const pair=await reader.evaluate(async()=>{
        const r=window.__mpReader;
        r.hybridBegin();
        const pause=()=>new Promise(ok=>setTimeout(ok,50));
        for(let n=0;n<200;n++){
          const size=r.hybridNext(2);
          if(size===0){await pause();continue}
          if(size<1)return [];
          if(size===2&&!window.skippedPair){window.skippedPair=true;continue}
          return Promise.all([0].map(async index=>{
            for(let i=0;i<160;i++){
              const data=r.hybridTile(index);
              if(data!=='wait')return data;
              await pause();
            }
          }));
        }
        return [];
      });
      assert(pair.length===1&&pair.every(v=>typeof v==='string'&&v.startsWith('/9j/')&&v.length<=4194304),'No valid chapter tile');
      if(dry){console.log('Fixture ready',new URL(url).hostname);await reader.close();continue}
      const start=Date.now(),before=calls;
      const send=()=>p.evaluate(async({pair,url})=>Promise.all(pair.map(async image=>{
        const v=await inkAndroid.request({action:'mp18',data:{action:'translateImage',targetLang:'English',api:'cascade',imageUrl:'',base64Data:image,series:new URL(url).hostname,enableSlicing:true,boost:true}},url);
        return {rows:v?.translations||[],ok:!!v&&!v.error&&!v.partial&&Array.isArray(v.translations),retryable:!v?.partial&&!v?.rateLimited&&!v?.keysFailed&&!v?.translations?.length&&/HTTP 50[234]/.test(v?.error||''),partial:!!v?.partial,limited:!!v?.rateLimited};
      })),{pair,url});
      let results=await send();
      if(results.some(r=>r.retryable)&&calls<4){
        await new Promise(ok=>setTimeout(ok,1600));
        results=await send();
      }
      const painted=await reader.evaluate(results=>results.map(({rows,ok},i)=>(ok||rows.length>0)&&window.__mpReader.render(i,rows,ok)),results);
      console.log({site:new URL(url).hostname,wallMs:Date.now()-start,calls:calls-before,denied,statuses,partial:results.map(r=>r.partial),painted,boxes:results.map(r=>r.rows.length),limited:results.some(r=>r.limited)});
      if(!painted.every(Boolean)||results.some(r=>!r.ok))process.exitCode=1;
      await reader.close();
    }
  }finally{await b.close()}
})().catch(e=>{console.error('Gemini smoke failed',e.name,e.stack?.match(/android-hybrid-gemini\.cjs:\d+/)?.[0]);process.exitCode=1});
