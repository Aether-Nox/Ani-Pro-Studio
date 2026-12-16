const assert=require('node:assert/strict'),path=require('node:path');
module.exports=async(page,output)=>{
  const p=page.locator('#ink-storage'),worker=page.context().serviceWorkers()[0];
  const engine=p.locator('.engine2');
  const wait=async text=>page.waitForFunction(text=>document.querySelector('.engine2 output').textContent.includes(text),text);
  const search=async value=>{await p.locator('[type=search]').fill(value);await page.waitForTimeout(340);};
  const rows=p.locator('.is-item');
  const password='archival testing passphrase';
  await engine.locator('[data-e=build]').click();
  await wait('index estimate');
  await page.screenshot({path:path.join(output,'storage2-index.png')});
  await search('夜の駅');assert.equal(await rows.count(),2);
  await engine.locator('[data-e=fuzzy]').check();
  await search('Shall we gox');assert.equal(await rows.count(),3);
  await search('');
  await engine.locator('[data-e=issues]').check();
  await rows.nth(1).waitFor();
  assert(await rows.count()>=2);
  await engine.locator('[data-e=drop]').click();
  await engine.locator('details>summary').last().click();
  const mode=async name=>{
    await engine.locator('[name=mode]').selectOption(name);
    if(name==='encrypted'){
      await engine.locator('[name=secret]').fill(password);
      await engine.locator('[name=repeat]').fill(password);
    }
    await engine.locator('.e-config button').click();
    await wait('Mode applied');
    await worker.evaluate(async wanted=>{
      if((await inkPolicy.state()).mode!==wanted)throw Error('Worker did not apply '+wanted);
    },name);
  };
  await mode('private');
  const privateResult=await worker.evaluate(async()=>{
    const results=[];
    for(const core of [MangaCore,testCore17,testCore18]){
      const before=await core.cacheStats();
      await core.cachePut('private',{translations:[{translated:'Private test'}]});
      await core.checkpointPut('private',{translations:[]});
      await core.studioPut('resume','private',{panels:{}});
      const after=await core.cacheStats();
      results.push(JSON.stringify(before)===JSON.stringify(after)&&!(await core.studioGet('resume','private')));
    }
    return results;
  });
  assert.deepEqual(privateResult,[true,true,true]);
  await mode('optimized');
  assert(await worker.evaluate(async()=>{
    const before=(await MangaCore.studioGet('stats','totals'))?.panels||0;
    await Promise.all(Array.from({length:8},()=>MangaCore.studioMetric({panels:1})));
    const initial=await MangaCore.cacheGet('sample-');
    const fresh=await MangaCore.studioGet('cache','sample-');
    await MangaCore.cacheGet('sample-');
    return initial&&fresh.__lastAccessed===(await MangaCore.studioGet('cache','sample-')).__lastAccessed&&
      (await MangaCore.studioGet('stats','totals')).panels===before+8;
  }));
  await mode('encrypted');
  await worker.evaluate(async()=>{
    for(const core of [MangaCore,testCore17,testCore18]){
      await core.studioPut('resume','test-auto',{title:'Secret train 135',total:1,panels:{}});
      inkPolicy.invalidate();
      const v=await core.studioGet('resume','test-auto');
      if(v?.title!=='Secret train 135')throw Error('Encrypted read failure');
    }
  });
  assert.equal(await page.evaluate(async()=>await MangaCore.studioGet('resume','test-auto')??null),null);
  await engine.locator('[data-e=unlock]').click();
  await p.locator('dialog input').fill(password);
  await p.locator('dialog .primary').click();
  await wait('index estimate');
  await search('Secret train 135');assert.equal(await rows.count(),3);
  await engine.locator('[data-e=drop]').click();
  await search('');
  // Corrupt the most recent generation and force a cold worker read.
  assert(await worker.evaluate(async()=>{
    await MangaCore.studioPut('resume','recover',{title:'First'});
    await MangaCore.studioPut('resume','recover',{title:'Second'});
    const entries=await inkStorage.collect((await inkStorage.inventory()).filter(s=>s.store==='sealed'),new AbortController().signal);
    for(const entry of entries){
      const item=await inkStorage.load(entry);
      if(!item.previous)continue;
      item.data=new Blob(['damaged']);
      await inkStorage.access(entry,true,s=>inkStorage.request(s.put(item,entry.key)));
      inkPolicy.invalidate();
      return (await MangaCore.studioGet('resume','recover')).title==='First'&&(await inkStorage.load(entry)).recovered;
    }
    return false;
  }));
  await page.evaluate(()=>chrome.storage.session.remove('mpStorageAccess'));
  assert(await worker.evaluate(async()=> (await inkPolicy.state()).locked));
  // Reopen with an explicitly enabled age rule. Only the stale fixture moves.
  await page.evaluate(async password=>{
    await MangaCore.studioPut('cache','stale-target',{__lastAccessed:Date.now()-3*86400000,translations:[]});
    await inkPolicy.set({mode:'encrypted',days:2,memory:64,budget:0},password);
  },password);
  await page.click('[data-tab=ink-storage]');
  await wait('older records archived');
  assert.equal(await page.evaluate(async()=>await MangaCore.studioGet('cache','stale-target')??null),null);
  assert(await page.evaluate(async()=>!!await MangaCore.studioGet('cache','sample-18')));
  await mode('compatible');
  await page.evaluate(async()=>{
    const sealed=(await inkStorage.inventory()).filter(s=>s.store==='sealed');
    await inkStorage.remove(await inkStorage.collect(sealed,new AbortController().signal),false);
  });
  const result=await page.evaluate(async password=>{
    const codec=await storageCodec();
    for(const n of [0,1,2,3,4,127,128,129,2049,65535]){
      for(const data of [crypto.getRandomValues(new Uint8Array(n)),new Uint8Array(n).fill(99)]){
        const encoded=codec.encode(data),decoded=codec.decode(encoded,n);
        if(String(decoded)!==String(data))throw Error('Codec mismatch at '+n);
      }
    }
    let rejected=false;
    try{codec.decode(Uint8Array.of(128,0,0),3);}catch{rejected=true;}
    if(!rejected)throw Error('Invalid match accepted');
    for(const k of ['dupe-a','dupe-b'])await MangaCore.studioPut('glossary',k,{original:'duplicate',translation:'copy'});
    const {file,count,saved}=await inkPortable.backup(password);
    const badByte=new Uint8Array(await file.slice(32,33).arrayBuffer());badByte[0]^=1;
    await MangaCore.studioDelete('offline','localChapter');
    let failures=0;
    for(const [bad,pw] of [[file,'bad password'],[file.slice(0,-1),password],
      [new Blob([file.slice(0,32),badByte,file.slice(33)]),password]]){
      try{await inkPortable.restore(bad,pw);}catch{failures++;}
    }
    if(await MangaCore.studioGet('offline','localChapter'))throw Error('Failed import wrote data');
    const restored=await inkPortable.restore(file,password);
    const data=await MangaCore.studioGet('offline','localChapter');
    for(const k of ['dupe-a','dupe-b'])await MangaCore.studioDelete('glossary',k);
    return {failures,restored,count,saved,blob:await data.pages[0].blob.text()};
  },password);
  assert.equal(result.failures,3);assert.equal(result.restored.restored,1);assert.equal(result.blob,'file-data');
  assert(result.saved>0);
  await engine.locator('details>summary').last().click();
  await p.locator('[data-action=refresh]').click();
  await p.locator('.is-item').first().waitFor();
  console.log('Storage 2.0 worker, fuzzy and encrypted search, private writes, optimized metrics, Rust codec and encrypted backup passed');
};
