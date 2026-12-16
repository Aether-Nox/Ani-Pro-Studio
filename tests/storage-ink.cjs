// Used only from tests/ink.cjs in its temporary, network-isolated extension.
const assert=require('node:assert/strict'),path=require('node:path');
module.exports=async function storage(page,base,output){
  page.setDefaultTimeout(8000);
  for(const v of ['','17','18']){
    await page.goto(base+'options'+v+'.html');
    await page.waitForSelector('[data-tab=storage]+[data-tab=ink-storage]');
    await page.evaluate(async v=>{
      const url='https://example.org/chapter/'+(v||16);
      await MangaCore.studioPut('resume',url,{at:Date.now(),title:'Chapter '+(v||16),total:64,panels:{1:{state:'failed'}}});
      await MangaCore.studioPut('cache','sample-'+v,{__pageUrl:url,translations:[{original_text:'출발할까요?',translated:'Shall we go?'}]});
      if(v)await MangaCore.studioPut('captions','demo-'+v,{at:Date.now(),rows:[{start:0,end:3,text:'夜の駅で会いましょう'}]});
      if(v==='18'){
        await MangaCore.studioPut('offline','localChapter',{at:Date.now(),pages:[{name:'test.png',blob:new File(['file-data'],'test.png',{type:'image/png'})}]});
        for(let i=0;i<52;i++)await MangaCore.studioPut('glossary','term-'+i,{original:'Word '+i,translation:'語 '+i});
        await chrome.storage.session.set({customGeminiKey:'fake-credential-hidden'});
        await chrome.storage.local.set({imported_api_keys:{gemini:['fake-credential-hidden']}});
      }
    },v);
    await page.click('[data-tab=ink-storage]');
    await page.waitForSelector('#ink-storage .is-item');
  }
  const panel=page.locator('#ink-storage');
  const field=panel.locator('input[type=search]'),category=panel.locator('.is-search select').nth(1);
  const action=name=>panel.locator('[data-action="'+name+'"]');
  const items=panel.locator('.is-item'),dialog=panel.locator('dialog');
  const ready=async()=>page.waitForFunction(()=>document.querySelector('#ink-storage .is-status').textContent!=='Reading storage…');
  const choose=async value=>{await category.selectOption(value);await ready();};
  const search=async value=>{await field.fill(value);await page.waitForTimeout(280);await ready();};
  const check=async i=>items.nth(i).locator('input').check();
  const submit=async(password,confirm=false)=>{
    await dialog.locator('input').first().fill(password);
    if(confirm)await dialog.locator('input').last().fill(password);
    await dialog.locator('button[type=submit],.is-actions button:last-child').last().click();
    await page.waitForFunction(()=>!document.querySelector('#ink-storage').inert);
    await ready();
  };
  const password='unique testing phrase 2026';
  await ready();
  assert(!(await panel.textContent()).includes('fake-credential-hidden'));
  await page.screenshot({path:path.join(output,'storage-dark.png')});
  await require('./storage2.cjs')(page,output);
  await page.setViewportSize({width:320,height:640});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.setViewportSize({width:1280,height:720});
  await search('출발할까요');
  assert.equal(await items.count(),3);
  await panel.locator('.is-search select').first().selectOption({label:'v16'});await ready();
  assert.equal(await items.count(),1);
  await items.first().locator('button').click();
  await dialog.locator('.is-pair').waitFor();
  assert.match(await dialog.textContent(),/Shall we go/);await page.keyboard.press('Escape');
  await panel.locator('.is-search select').first().selectOption('');await ready();
  await search('夜の駅');assert.equal(await items.count(),2);
  await search('');
  await choose('resume');
  await items.filter({hasText:'Chapter 16'}).first().locator('button').click();
  await dialog.locator('.resume-grid').waitFor();
  assert.equal(await dialog.locator('.resume-grid span').count(),64);
  assert.equal(await dialog.locator('.resume-grid [data-state=failed]').count(),1);
  await page.keyboard.press('Escape');
  await choose('glossary');
  await action('matches').click();
  await panel.getByText('52 selected').waitFor();
  await action('clear').click();
  assert.equal(await items.count(),25);
  await check(0);await action('next').click();await ready();await check(1);
  await action('remove').click();await page.keyboard.press('Escape');
  await action('remove').click();await dialog.locator('.is-actions button:last-child').click();
  await page.waitForFunction(()=>!document.querySelector('#ink-storage').inert);
  await ready();
  assert.equal(await page.evaluate(async()=> (await MangaCore.studioList('glossary')).length),50);
  await action('next').click();await ready();assert(await action('next').isDisabled());
  await choose('captions');await check(0);
  await action('protect').click();await submit(password,true);
  assert.equal(await items.count(),1,await panel.locator('.is-status').textContent());
  await choose('offline');await check(0);await action('protect').click();await submit(password,true);
  assert.equal(await items.count(),0,await panel.locator('.is-status').textContent());
  await choose('sealed');assert.equal(await items.count(),2);
  await items.first().locator('button').click();
  await dialog.locator('input').fill(password);await dialog.locator('button.primary').click();
  await dialog.locator('.is-detail').waitFor();
  assert.match(await dialog.textContent(),/test.png|夜の駅/);
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(async()=> (await MangaCore.studioGet('offline','localChapter'))??null),null);
  await panel.locator('.is-tools input').check();
  await action('restore').click();await submit('incorrect passphrase');
  assert.match(await panel.locator('.is-status').textContent(),/Incorrect passphrase/);
  assert.equal(await items.count(),2);
  await panel.locator('.is-tools input').check();await action('restore').click();await submit(password);
  assert.match(await panel.locator('.is-status').textContent(),/Restored 2/);
  assert.equal(await page.evaluate(async()=> (await MangaCore.studioGet('offline','localChapter')).pages[0].blob.text()),'file-data');
  await panel.locator('.is-tools input').check();await action('restore').click();await submit(password);
  assert.match(await panel.locator('.is-status').textContent(),/2 skipped/);
  await choose('captions');assert.equal(await items.count(),2);
  await choose('session');await check(0);await action('remove').click();
  await dialog.locator('.is-actions button:last-child').click();
  await page.waitForFunction(()=>!document.querySelector('#ink-storage').inert);
  await ready();
  assert.equal(await items.count(),0,await panel.locator('.is-status').textContent());
  await choose('credentials');assert.equal(await items.count(),1);
  await items.first().locator('button').click();
  assert(!(await dialog.textContent()).includes('fake-credential-hidden'));
  await page.keyboard.press('Escape');
  await action('protect-all').click();await submit(password,true);
  assert(!(await page.evaluate(async()=> (await inkStorage.inventory()).some(inkStorage.canProtect))));
  await action('restore-all').click();await submit(password);
  assert.equal(await page.evaluate(async()=> (await MangaCore.studioList('glossary')).length),50);
  const bench=await page.evaluate(async()=>{
    // Abort the source deletion after a verified archive write. Both copies
    // must be present, and altered encrypted content must be rejected.
    const r={db:'manga-pro-v18',store:'glossary',key:'interrupted'};
    await MangaCore.studioPut(r.store,r.key,{original:'Protected text'});
    const proto=IDBObjectStore.prototype,remove=proto.delete;
    const sealed=()=>inkStorage.inventory().then(list=>inkStorage.collect(list.filter(s=>s.store==='sealed'),new AbortController().signal));
    const before=new Set((await sealed()).map(r=>r.key));
    proto.delete=function(key){if(key===r.key)throw Error('Simulated interruption');return remove.call(this,key);};
    try{await inkStorage.protect([r],'disposable test phrase',()=>{});throw Error('Expected interruption');}
    catch(e){if(e.message!=='Simulated interruption')throw e;}
    finally{proto.delete=remove;}
    const archived=(await sealed()).find(row=>!before.has(row.key));
    if(!archived||!(await inkStorage.load(r)))throw Error('Missing copy');
    const open=name=>new Promise((resolve,reject)=>{
      const req=indexedDB.open(name);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
    const db=await open(archived.db);
    const item=await inkStorage.load(archived);
    item.data=new Blob([item.data,'!']);
    await new Promise((ok,fail)=>{
      const tx=db.transaction('sealed','readwrite');tx.oncomplete=ok;tx.onabort=fail;
      tx.objectStore('sealed').put(item,archived.key);
    });
    db.close();
    let rejected=false;
    try{await inkStorage.inspect(archived,'disposable test phrase');}catch{rejected=true;}
    if(!rejected)throw Error('Modified archive was accepted');
    const testDB=await open(r.db);
    await new Promise((ok,fail)=>{
      const tx=testDB.transaction('checkpoints','readwrite');tx.oncomplete=ok;tx.onabort=fail;
      const store=tx.objectStore('checkpoints');
      for(let i=0;i<1000;i++)store.put({translations:[{translated:'sample '.repeat(64)+(i===999?'needle':'')} ]},'perf-'+String(i).padStart(4,'0'));
    });
    testDB.close();
    const sources=(await inkStorage.inventory()).filter(s=>s.db===r.db&&s.store==='checkpoints');
    const signal=new AbortController().signal;
    const t=performance.now();
    const first=await inkStorage.page(sources,{index:0},'',signal);
    const mid=performance.now();
    const found=await inkStorage.page(sources,{index:0},'needle',signal);
    if(first.hits.length!==25||found.hits.length!==1)throw Error('Benchmark data not found');
    return {first25ms:Math.round(mid-t),scan1000ms:Math.round(performance.now()-mid)};
  });
  console.log('Tamper rejection and interrupted archive passed. Synthetic checkpoint timings',bench);
  await action('erase').click();await page.keyboard.press('Escape');
  await action('erase').click();await submit('DELETE');
  await page.waitForFunction(()=>document.querySelector('#ink-storage .is-status').textContent.includes('Deletion complete'));
  assert.deepEqual(await page.evaluate(async()=>await inkStorage.inventory()),[]);
  console.log('Storage across all versions, Unicode search, 25-row pagination, deletion, archive and restore passed');
};
