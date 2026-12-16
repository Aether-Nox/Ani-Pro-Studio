const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs');
function setup(){
  const s={keys:['fake']},calls=[],sent=[],errors=[];
  const c={AbortController,structuredClone,liveSession:s,captionRequest:(_,w)=>JSON.stringify({...w,contents:[{parts:[{text:""}]}]}),
    parseCaptionResponse:r=>r,trimOverlap18:()=>{},
    generate:(job,w,parse)=>new Promise((resolve,reject)=>calls.push({signal:job.signal,
      finish:()=>resolve(parse([{text:String(JSON.parse(w).id)}])),reject})),
    stopSubtitles:(_,msg)=>{errors.push(msg);c.cancelPrefetch(s);},
    deliver18:(_,w,r)=>sent.push([w.id,r[0].text]),
    ensureActive:j=>{if(j.signal?.aborted)throw Error('Cancelled');},
    completeTile:r=>!r.partial};
  vm.runInNewContext(fs.readFileSync('src/arc/v3.js','utf8'),c);
  return {s,c,calls,sent,errors};
}
test('ARC 3. Two different audio windows may finish in reverse order',async()=>{
  const {s,c,calls,sent}=setup();
  const a=c.prefetch(s,{id:1}),b=c.prefetch(s,{id:2});
  assert.equal(calls.length,2);
  calls[1].finish();await b;assert.deepEqual(sent,[]);
  calls[0].finish();await a;
  assert.deepEqual(sent,[[1,'1'],[2,'2']]);
  assert.equal(s.lastAudioLine,'2');
});
test('ARC 3. Seek aborts both windows and discards late success and failure',async()=>{
  const {s,c,calls,sent,errors}=setup();
  const a=c.prefetch(s,{id:1}),b=c.prefetch(s,{id:2});
  c.cancelPrefetch(s);assert(calls.every(x=>x.signal.aborted));
  const next=c.prefetch(s,{id:3});
  calls[1].reject(Error());calls[0].finish();calls[2].finish();
  await Promise.all([a,b,next]);
  assert.deepEqual(errors,[]);assert.deepEqual(sent,[[3,'3']]);
});
test('ARC 3. Reject duplicate window or overflow and cancel the queue',async()=>{
  for(const id of [1,3]){
    const {s,c,calls,errors}=setup();
    const a=c.prefetch(s,{id:1}),b=id===3&&c.prefetch(s,{id:2});
    await c.prefetch(s,{id});
    assert.equal(errors.length,1);
    calls.forEach(x=>{assert(x.signal.aborted);x.finish();});
    await Promise.all([a,b]);
  }
});
test('ARC 3. Deduplicate only simultaneous exact matches and clone the reply',async()=>{
  const {c}=setup();
  const j={owner:'tab',run:'a',key:'hash',q:{},context:'chapter'};
  let count=0;
  const task=async()=>({translations:[++count]});
  const execute=options=>c.singlePanel3({...j,...options},task);
  const [a,b]=await Promise.all([execute(),execute(),execute({context:'other'}),execute({run:'b'}),
    execute({owner:'other'}),execute({cacheOnly:true}),execute({q:{cropRect:{}}})]);
  assert.equal(count,6);assert.equal(b.apiCalls,0);
  a.translations.length=0;assert.deepEqual(b.translations,[1]);
  await execute();assert.equal(count,7);
  await assert.rejects(c.singlePanel3(j,async()=>{throw Error('fail');}));
  await execute();assert.equal(count,8);
});
test('ARC 3. Shared panel failure retains rate feedback and releases the slot',async()=>{
  const {c}=setup();
  const j={run:'run',key:'key',q:{}},other={...j};
  const run=()=>{j.pressure={waitMs:790};return Promise.reject(Error('rate'));};
  const r=await Promise.allSettled([c.singlePanel3(j,run),c.singlePanel3(other,run)]);
  assert(r.every(row=>row.status==='rejected'));
  assert.equal(other.pressure.waitMs,790);
});
test('ARC 3. Pair repairs preserve order, keep successful crops, stop on quota',async()=>{
  const {c}=setup();
  const j={recovered:0},r={missing:[1,2,3,4,5],translations:[]};
  let concurrent=0,peak=0;
  await c.parallelRepairs(j,r,async id=>{
    peak=Math.max(peak,++concurrent);
    await new Promise(resolve=>setTimeout(resolve,id%2?10:1));
    concurrent--;
    if(id===3)throw Object.assign(Error(),{rateLimited:true});
    return id;
  });
  assert.equal(peak,2);assert.equal(j.recovered,3);assert(r.partial&&j.keysError.rateLimited);
  assert.deepEqual(r.translations,[1,2,4]);
  await assert.rejects(c.parallelRepairs({},r,async()=>{throw Object.assign(Error('block'),{isSafetyBlock:true});}),/block/);
});

test('ARC 3. A slow first window survives later failure, safety blocks end immediately',async()=>{
  for(const safety of [false,true]){
    const {c,s,calls,sent,errors}=setup();
    const a=c.prefetch(s,{id:1}),b=c.prefetch(s,{id:2});
    calls[1].reject(Object.assign(Error('blocked'),{isSafetyBlock:safety}));
    await b;
    assert.equal(errors.length,Number(safety));
    calls[0].finish();await a;
    assert.deepEqual(sent,safety?[]:[[1,'1']]);
    assert.equal(errors.length,1);
  }
});
test('ARC 3. Quiet lead-in correction ignores a click and never seeks through a whole cue',()=>{
  const code=fs.readFileSync('dist/arc3-content.js','utf8');
  const frames=Array.from({length:10},()=>new Int16Array(1600));
  const opening=vm.runInNewContext('('+code.slice(code.indexOf('function openingSound()'),code.indexOf('function flush(final=false)')).trim()+')',{frames});
  assert.equal(opening(),0);
  frames[2][0]=30000;assert.equal(opening(),0);
  frames[4].fill(1800);assert.equal(opening(),.32);
  frames[0].fill(1800);assert.equal(opening(),0);
});

test('ARC 3 alternates models after consecutive 503s without racing or dropping a key', async()=>{
  const sent=[],released=[];
  const c={
    dynamicKeys:{gemini:['keyA','keyB','keyC']},vaultBusy:false,modelLists:new Map(),ensureActive(){},
    acquireMangaKey:(keys,n,tried)=>{const k=keys.find(x=>!tried.has(x));tried.add(k);return k;},
    releaseMangaKey:k=>released.push(k),isThinkingConfigError:()=>false,httpError:r=>r,
    fetchTextWithTimeout:async(url,opt)=>{
      sent.push([opt.headers['x-goog-api-key'],opt.timeout,url.includes("flash-lite")]);
      return sent.length<=2?{ok:false,status:503}:{ok:true,status:200};
    }
  };
  vm.runInNewContext(fs.readFileSync('src/arc/requests.js','utf8'),c);
  const job={v3:true,apiCalls:0,q:{},keys:c.dynamicKeys.gemini};
  assert.equal(await c.generate(job,'{}',()=>17,{timeout:45000}),17);
  assert.deepEqual(sent,[['keyA',45000,true],['keyB',15000,true],['keyC',15000,false]]);
  assert.deepEqual(released,job.keys);
  assert.equal(job.counts.fallback,2);
});

test('ARC 3. Sync can split at sustained background noise without cutting voiced frames',()=>{
  const code=fs.readFileSync('dist/arc3-content.js','utf8');
  const pause=vm.runInNewContext('('+code.slice(code.indexOf('function openingPause('),code.indexOf('// Advance an index')).trim()+')');
  const sync=pause(true),old=pause(false),frame=n=>new Int16Array(1600).fill(n);
  for(const n of [80,80,80,8000,80,80,400,80,80]){
    assert.equal(sync(frame(n)),false);assert.equal(old(frame(n)),false);
  }
  assert.equal(sync(frame(80)),true);assert.equal(old(frame(80)),false);
});

test('ARC 3. An ambiguous repair and alternate-model limits leave other panels running',async()=>{
  for(const recover of [true,false]){
    const keys=['a','b','c','d','e','f'],seen=[],released=[];
    const c={dynamicKeys:{gemini:keys},vaultBusy:false,modelLists:new Map(),ensureActive(){},
      acquireMangaKey:(all,n,tried)=>{const key=all.find(x=>!tried.has(x));tried.add(key);return key;},
      releaseMangaKey:k=>released.push(k),isThinkingConfigError:()=>false,httpError:r=>r,
      fetchTextWithTimeout:async url=>{
        const lite=url.includes('flash-lite');
        seen.push(lite);
        if(lite||recover&&seen.length===4)return {ok:true,status:200,lite};
        return {ok:false,status:seen.length%2===0?429:503,text:'daily'};
      }
    };
    vm.runInNewContext(fs.readFileSync('src/arc/requests.js','utf8'),c);
    const job={v3:true,apiCalls:0,q:{},keys};
    const task=c.generate(job,'{}',r=>{if(r.lite)throw Error('Ambiguous');return 42;},{reason:'repair'});
    if(recover)assert.equal(await task,42);
    else await assert.rejects(task,e=>e.isInvalidTranslationOutput&&!e.keysFailed&&!e.rateLimited);
    assert.equal(seen.filter(Boolean).length,1);
    assert.equal(job.pressure,undefined);
    assert.deepEqual(released,recover?keys.slice(0,3):keys);
  }
});
