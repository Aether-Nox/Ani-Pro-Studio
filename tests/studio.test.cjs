const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),crypto=require('node:crypto').webcrypto;
const root=path.resolve(__dirname,'..'),coreSrc=fs.readFileSync(path.join(root,'dist/core.js'),'utf8');
function ctx(){const c=vm.createContext({crypto,Blob,URL,Uint8Array,Uint8ClampedArray,WebAssembly,TextEncoder,TextDecoder,console,DataView});vm.runInContext(coreSrc,c);return c;}
const c=ctx(),core=c.MangaCore;
test('all sixteen distinct themes and six layouts; reject out of range preferences',()=>{assert.equal(core.themes.length,16);assert.equal(new Set(core.themes.map(t=>t[0])).size,16);assert.equal(core.layouts.length,6);assert.equal(core.studioPrefs({theme:99,layout:-8}).theme,15);assert.equal(core.studioPrefs({theme:'7',batch:'true'}).batch,false);});
test('vault encrypts, decrypts, rejects wrong passphrase, tampering and malformed KDF parameters',async()=>{const keys=['AIza'+'a'.repeat(35),'AIza'+'b'.repeat(35)];const v=await core.sealKeys(keys,'test only long passphrase');assert(!JSON.stringify(v).includes(keys[0]));assert.deepEqual(Array.from(await core.openKeys(v,'test only long passphrase')),keys);await assert.rejects(core.openKeys(v,'different long passphrase'));const corrupt={...v,cipher:[...v.cipher]};corrupt.cipher[0]^=1;await assert.rejects(core.openKeys(corrupt,'test only long passphrase'));await assert.rejects(core.openKeys({...v,iterations:999999999},'test only long passphrase'));});
test('vault randomizes salt and IV',async()=>{const a=await core.sealKeys([],'long test passphrase'),b=await core.sealKeys([],'long test passphrase');assert.notDeepEqual(Array.from(a.salt),Array.from(b.salt));assert.notDeepEqual(Array.from(a.iv),Array.from(b.iv));});
test('perceptual candidate distance; no collision guarantee',()=>{const flat=new Uint8ClampedArray(9*8*4);assert.equal(core.differenceHash(flat),'0000000000000000');assert.equal(core.hashDistance('0000000000000000','000000000000000f'),4);assert.equal(core.hashDistance('bad','bad'),65);});
test('sparse glyph mask, boundary clipping, polygon path; uniform/complex areas fail closed',()=>{const a=new Uint8ClampedArray(64*64*4).fill(255);for(let y=28;y<36;y++)for(let x=28;x<36;x++)a.fill(0,(y*64+x)*4,(y*64+x)*4+3);const m=core.glyphMask(a,64,64,0x1ffffff),boundary=core.bubbleBoundary(a,0x1ffffff);assert(core.validMask(m));assert.equal(boundary.length,16);assert(core.validMask(m.map((v,i)=>v&boundary[i])));assert(core.polygonMask(m).startsWith('M'));assert.equal(core.polygonMask(Array(16).fill(65535)),'');assert.equal(core.glyphMask(new Uint8ClampedArray(16384).fill(255),64,64,0x1ffffff).length,0);assert.equal(core.bubbleBoundary(new Uint8ClampedArray(16384),0x1ffffff).length,0);});
test('glyph mask survives cache cleaning; oversized mask rejected',()=>{const b={box_2d:[0,0,20,20],translated:'hi',glyphMask:Array(16).fill(1)};assert.equal(core.cleanTranslations([b])[0].glyphMask.length,16);assert.equal(core.cleanTranslations([{...b,glyphMask:Array(16).fill(65535)}])[0].glyphMask,undefined);});
test('batch mapping rejects missing, duplicate and foreign IDs',()=>{const p=id=>({id,detectedLanguage:'Japanese',translations:[]});assert.equal(core.batchResults({panels:[p('2'),p('1')]},['1','2']).get('1').id,'1');for(const panels of [[p('1')],[p('1'),p('1')],[p('1'),p('3')]])assert.throws(()=>core.batchResults({panels},['1','2']));});
function worker(initial={}){const handlers={},event=name=>({addListener(fn){handlers[name]=fn;}}),local={...initial},session={};const storage=data=>({get:async k=>typeof k==='string'?{[k]:data[k]}:Object.fromEntries(k.map(x=>[x,data[x]])),set:async v=>Object.assign(data,v),remove:async keys=>keys.forEach(k=>delete data[k]),setAccessLevel:async()=>{}});const chrome={runtime:{id:'test',getURL:p=>'chrome-extension://test/'+p,onMessage:event('message')},storage:{local:storage(local),session:storage(session)},tabs:{onRemoved:event('removed'),onUpdated:event('updated')},action:{onClicked:event('click')}};const w=vm.createContext({chrome,console,URL,Blob,crypto,fetch:async()=>new Response('',{status:404}),setTimeout,clearTimeout,AbortController,WebAssembly,TextEncoder,TextDecoder,Uint8Array,Uint8ClampedArray,DataView});w.importScripts=()=>vm.runInContext(coreSrc,w);vm.runInContext(fs.readFileSync(path.join(root,'dist/background.js'),'utf8'),w);w.MangaCore.studioMetric=async()=>{};return {w,handlers,local,session};}
test('worker actually combines 3 images in one request and maps reordered response',async()=>{const {w}=worker();let requests=0;w.geminiRequest=async(url,opts,j)=>{requests++;j.apiCalls++;const body=JSON.parse(opts.body);assert.equal(body.contents[0].parts.filter(p=>p.inline_data).length,3);return {ok:true,status:200,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({panels:['3','1','2'].map(id=>({id,detectedLanguage:'Japanese',translations:[{translated:id}]}))})}]}}]})};};const entries=[1,2,3].map(()=>({job:{owner:'doc',deadline:Date.now()+5000,signal:new AbortController().signal},key:'test',model:'gemini-test',lang:'English',base64:'abc',state:{requestsMade:0}}));const r=await Promise.all(entries.map(e=>w.enqueueBatch(e)));assert.equal(requests,1);assert.deepEqual(r.map(x=>x.translations[0].translated),['1','2','3']);assert.equal(entries.reduce((n,e)=>n+(e.job.apiCalls||0),0),1);});
test('vault worker migrates plaintext and locks without leaving session keys; page cannot unlock',async()=>{const {handlers,local,session}=worker();const msg=(action,extra={},trusted=true)=>new Promise(resolve=>handlers.message({action,...extra},{id:'test',url:trusted?'chrome-extension://test/options.html':'https://example.com'},resolve));const key='AIza'+'q'.repeat(35);assert((await msg('saveImportedKeys',{keys:{gemini:[key]}})).success);assert((await msg('vaultEnable',{password:'long test passphrase'})).success);assert.equal(local.imported_api_keys,null);assert(local.credentialVaultV16);assert.equal(session.vaultKeysV16[0],key);assert((await msg('vaultLock')).success);assert.equal(session.vaultKeysV16,undefined);assert.equal((await msg('vaultUnlock',{password:'long test passphrase'},false)).success,false);assert.equal((await msg('saveImportedKeys',{keys:{gemini:[key]}})).success,false);assert((await msg('vaultUnlock',{password:'long test passphrase'})).success);assert.equal(session.vaultKeysV16[0],key);});
test('production package source allowlist excludes source, tests, local keys and development files',()=>{const script=fs.readFileSync(path.join(root,'scripts/package.mjs'),'utf8');assert(script.includes("'dist/background.js'"));assert(!script.includes("'src/background.js'"));assert(!script.includes("'keys.txt'"));const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.json'),'utf8'));assert.equal(manifest.version,'18.2.4');assert(!manifest.host_permissions.includes('<all_urls>'));});

test('V16.4 preference presets, boundary cache, bounded checkpoints and partial-first scheduling',()=>{assert.equal(core.iconPacks.length,12);assert.equal(core.toolbarModes.length,6);assert.equal(core.fontPacks.length,8);const p=core.studioPrefs({icons:900,toolbar:-5,fontPack:3,sfxScale:99});assert.equal(p.icons,11);assert.equal(p.toolbar,0);assert.equal(p.sfxScale,1);const m=Array(16).fill(0xffff);assert(core.validBoundary(m));assert(!core.validMask(m));assert(core.boundaryPath(m).startsWith('M'));assert.equal(core.cleanTranslations([{box_2d:[1,1,20,20],translated:'hello',boundaryMask:m}])[0].boundaryMask.length,16);const r=core.resumeRecord({total:60,panels:{'18':{state:'partial',saved:1,total:2},'600':{state:'complete'},'1':{state:'invalid'}}});assert.equal(r.panels['18'].saved,1);assert(!r.panels['600']);assert(!r.panels['1']);const items=[{i:1,p:false,d:0},{i:18,p:true,d:1000},{i:15,p:true,d:200}];assert.deepEqual(Array.from(core.resumeOrder(items,x=>x.p,x=>x.d,true),x=>x.i),[15,18,1]);});
test('saved credentials take priority and public status exposes real counts without secrets',async()=>{const {w,handlers,session}=worker();await w.ensureKeysLoaded();const keys=['AIza'+'a'.repeat(35),'AIza'+'b'.repeat(35),'AIza'+'c'.repeat(35)];const msg=(action,extra={},trusted=true)=>new Promise(resolve=>handlers.message({action,...extra},{id:'test',url:trusted?'chrome-extension://test/options.html':'https://example.test',tab:{id:1},frameId:0},resolve));assert((await msg('saveImportedKeys',{keys:{gemini:[...keys,keys[0]]}})).success);session.customGeminiKey='AIza'+'x'.repeat(35);const r=await msg('getKeyStatus',{},false);assert.equal(r.totalKeys,3);assert.equal(r.sessionActive,true);assert.equal(r.eligible,4);assert(!JSON.stringify(r).includes(keys[0]));assert.deepEqual(Array.from(await w.translationKeys()),[...keys,session.customGeminiKey]);assert.equal((await msg('keyDiagnostics',{},false)).success,false);});
test('resume policy requires optional host permission, exact chapter and trusted options to disable',async()=>{const {w,handlers,local}=worker();await w.ensureKeysLoaded();const scripts=[];let permission=false;w.chrome.permissions={contains:async()=>permission};w.chrome.scripting={getRegisteredContentScripts:async filter=>filter?scripts.filter(x=>filter.ids.includes(x.id)):scripts.slice(),registerContentScripts:async ss=>scripts.push(...ss),unregisterContentScripts:async ({ids})=>{for(let i=scripts.length-1;i>=0;i--)if(ids.includes(scripts[i].id))scripts.splice(i,1);}};const sender={id:'test',url:'https://manga.example/chapter/1',tab:{id:1},frameId:0};const msg=(action,extra={},from=sender)=>new Promise(resolve=>handlers.message({action,...extra},from,resolve));assert((await msg('setResumePolicy',{mode:'resume'})).error);permission=true;assert((await msg('setResumePolicy',{mode:'cache',settings:{lang:'English'}})).success);assert.equal(scripts.length,1);assert.equal((await msg('getResumePolicy')).mode,'cache');assert.equal((await msg('getResumePolicy',{}, {...sender,url:'https://manga.example/chapter/2'})).mode,'off');assert.equal((await msg('disableResumePolicy')).success,false);assert((await msg('disableResumePolicy',{}, {id:'test',url:'chrome-extension://test/options.html'})).success);assert.equal(scripts.length,0);assert.equal(Object.keys(local.resumePoliciesV164).length,0);});


test('restore recovery matches exact content and target language across old processing profiles only',async()=>{
 const {w}=worker(),req={api:'cascade',targetLang:'English',cropRect:null,enableSlicing:true,highDetail:false},page='https://example.com/chapter/1',digest='image-digest';
 const exact=await w.panelCacheKey(digest,req,page,''),old=await w.panelCacheKey(digest,{...req,api:'gemini-flash',highDetail:true},page,'');
 const variants=await w.restoreProfileCandidates(digest,req,page,'',exact);assert.equal(variants.length,11);assert(variants.some(v=>v.key===old));assert(!variants.some(v=>v.key===exact));
 const record={translations:[{translated:'hello'}],__pageUrl:page};w.MangaCore.cacheRecoveryLookup=async keys=>Object.fromEntries(keys.map(k=>[k,{complete:k===old?record:null,partial:null,tiles:0}]));
 const r=await w.findRestoreProfile(digest,req,page,'',exact);assert.equal(r.key,old);assert.equal(r.profile.highDetail,true);assert.equal(r.result,record);
 assert.equal(await w.findRestoreProfile('another-image',req,page,'',exact),null);assert.equal(await w.findRestoreProfile(digest,{...req,targetLang:'French'},page,'',exact),null);assert.equal(await w.findRestoreProfile(digest,req,page+'x','',exact),null);assert.equal(await w.findRestoreProfile(digest,req,page,'previous dialogue',exact),null);
});
test('recovery distinguishes partial records, saved tile layouts and database errors',async()=>{
 const {w}=worker(),req={api:'cascade',targetLang:'English',cropRect:null,enableSlicing:true,highDetail:false},page='https://example.com/chapter/1',digest='image-digest';const exact=await w.panelCacheKey(digest,req,page,'');const old=await w.panelCacheKey(digest,{...req,highDetail:true},page,'');
 const partial={translations:[{translated:'first'}],partial:true,__pageUrl:page};w.MangaCore.cacheRecoveryLookup=async()=>({[old]:{complete:null,partial,tiles:1}});assert.equal((await w.findRestoreProfile(digest,req,page,'',exact)).result,partial);
 w.MangaCore.cacheRecoveryLookup=async()=>({[old]:{complete:null,partial:null,tiles:1}});const r=await w.findRestoreProfile(digest,req,page,'',exact);assert.equal(r.key,old);assert.equal(r.result,undefined);
 w.MangaCore.cacheGet=async()=>{throw new Error('database blocked')};await assert.rejects(w.safeCacheGet(exact,true),/Cache database read failed: database blocked/);
 w.MangaCore.cacheRecoveryLookup=async()=>{throw new Error('database blocked')};await assert.rejects(w.findRestoreProfile(digest,req,page,'',exact),/database blocked/);
});
test('chapter translation preferences survive checkpoint validation',()=>{const r=core.resumeRecord({total:60,settings:{lang:'English',api:'gemini-flash',slicing:false,detail:true,context:true}});assert.equal(r.settings.api,'gemini-flash');assert.equal(r.settings.detail,true);assert.equal(r.settings.slicing,false);assert.equal(r.settings.context,true);assert.equal(core.resumeRecord({settings:{lang:'English',api:'arbitrary'}}).settings,undefined);});

// Synthetic credentials only; no network requests or real secrets.
test('AQ credentials survive worker import, encrypted vault, lock and unlock',async()=>{const {w,handlers,local,session}=worker();await w.ensureKeysLoaded();const a='AQ.Ab8'+ 'x'.repeat(47),b='AIza'+'a'.repeat(35);const msg=(action,extra={})=>new Promise(resolve=>handlers.message({action,...extra},{id:'test',url:'chrome-extension://test/options.html'},resolve));assert.deepEqual(Array.from(w.sanitizeKeyList([a,b,a,'AQ.short','AQ.'+'a'.repeat(20)+'.bad'])),[a,b]);assert((await msg('saveImportedKeys',{keys:{gemini:[a,b,a]}})).success);assert.equal((await msg('listGeminiKeys')).count,2);assert((await msg('vaultEnable',{password:'long synthetic passphrase'})).success);assert.deepEqual(Array.from(session.vaultKeysV16),[a,b]);assert.equal(local.imported_api_keys,null);assert((await msg('vaultLock')).success);assert((await msg('vaultUnlock',{password:'long synthetic passphrase'})).success);assert.deepEqual(Array.from(session.vaultKeysV16),[a,b]);assert((await msg('setCustomKey',{key:a})).success);assert.equal(session.customGeminiKey,a);assert.equal((await msg('setCustomKey',{key:a+'\ninvalid'})).success,false);});

test('six mixed keys persist; invalid or mismatched import does not replace saved list',async()=>{const {w,handlers,local}=worker();await w.ensureKeysLoaded();const keys=['AIza'+'a'.repeat(35),'AIza'+'b'.repeat(35),...['c','d','e','f'].map(c=>'AQ.Ab8'+c.repeat(47))];const msg=(action,extra={})=>new Promise(resolve=>handlers.message({action,...extra},{id:'test',url:'chrome-extension://test/options.html'},resolve));assert((await msg('saveImportedKeys',{keys:{gemini:keys},expectedCount:6})).success);const d=await msg('listGeminiKeys');assert.equal(d.credentialProtocol,3);assert.equal(d.count,6);assert.equal(d.formatCounts.auth,4);assert.equal(d.formatCounts.legacy,2);assert.deepEqual(Array.from(local.imported_api_keys.gemini),keys);assert(!(await msg('saveImportedKeys',{keys:{gemini:keys},expectedCount:7})).success);assert(!(await msg('saveImportedKeys',{keys:{gemini:[...keys,'AQ.bad']}})).success);assert.equal((await msg('listGeminiKeys')).count,6);assert((await msg('vaultEnable',{password:'long synthetic passphrase'})).success);assert((await msg('vaultReplace',{keys:{gemini:keys},expectedCount:6,password:'long synthetic passphrase'})).success);assert.equal((await msg('listGeminiKeys')).count,6);assert((await msg('vaultLock')).success);assert((await msg('vaultUnlock',{password:'long synthetic passphrase'})).success);assert.equal((await msg('listGeminiKeys')).count,6);});

const fakeKeys = Array.from('abcdefghij',c=>'AIza'+c.repeat(35));
const successBody=JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({
  detectedLanguage:'Japanese',translations:[{original_text:'おはよう',translated:'Good morning',text_type:'dialogue',box_2d:[20,20,300,300]}]
})}]}}]});
function tile(w,job={}) {
  return w.callSingleTileAPI('cascade','abc',400,400,false,'English',job);
}
function keyFixture(count){
  const keys=fakeKeys.slice(0,count);
  return {...worker({imported_api_keys:{gemini:keys},selectedGeminiIndex:0,activeProjectV164:'test',
    geminiKeyRecordsV164:{bad:{status:'invalid',project:'test'}},geminiGroupsV164:{test:{hard:true,until:Date.now()+999999}},
    geminiQuotaV154:{hard:true,until:Date.now()+999999},legacyQuotaUntilV164:Date.now()+999999}),keys};
}

test('old settings removed without changing imported keys, all ten generation keys tried despite metadata 429',async()=>{
  const {w,keys,local,session}=keyFixture(9);
  session.customGeminiKey=fakeKeys[9];
  const calls=[];
  w.fetch=async(url,opts)=>{
    if(!url.includes(':generateContent'))return new Response('',{status:429});
    const key=opts.headers['x-goog-api-key'];
    calls.push(key);
    if(key===session.customGeminiKey)return new Response(successBody);
    if(key===keys[3])throw new Error('network unavailable');
    return new Response('daily quota',{status:[401,403,429,503,402,500,429,429,429][keys.indexOf(key)]});
  };
  const result=await tile(w);
  assert.equal(result.translations[0].translated,'Good morning');
  assert.deepEqual([...new Set(calls)],fakeKeys);
  assert.deepEqual(Object.keys(local),['imported_api_keys']);
  assert.deepEqual(local.imported_api_keys.gemini,keys);
});

test('all failures summarized without secrets, immediate retry starts afresh and stops at first success',async()=>{
  const {w,keys,session}=keyFixture(4);
  session.customGeminiKey=keys[0];
  const calls=[];
  let ok=false;
  w.discoverModels=async()=>['gemini-test'];
  w.fetch=async(url,opts)=>{
    const key=opts.headers['x-goog-api-key'];
    calls.push(key);
    return ok&&key===keys[1]?new Response(successBody):new Response(key,{status:429});
  };
  await assert.rejects(tile(w),e=>e.keysFailed&&/access refused for all 4 keys/.test(e.message)&&/4 × HTTP 429/.test(e.message)&&!e.message.includes('AIza'));
  ok=true;
  await tile(w);
  assert.deepEqual(calls,[...keys,keys[0],keys[1]]);
});

test('malformed output fails over, explicit provider block and cancellation stop immediately',async()=>{
  const {w}=keyFixture(4);
  w.discoverModels=async()=>['gemini-test'];
  let calls=0;
  w.fetch=async()=>new Response(++calls===1?'invalid':successBody);
  await tile(w);
  assert.equal(calls,2);
  w.fetch=async()=>{calls++;return new Response('{"promptFeedback":{"blockReason":"SAFETY"}}');};
  await assert.rejects(tile(w),e=>e.isSafetyBlock);
  assert.equal(calls,3);
  const controller=new AbortController();
  w.fetch=async()=>{calls++;controller.abort();throw Error('cancelled');};
  await assert.rejects(tile(w,{signal:controller.signal}),/cancelled/);
  assert.equal(calls,4);
});

test('batched panels retry with the next key after HTTP 429',async()=>{
  const {w,keys}=keyFixture(2);
  const calls=[];
  w.discoverModels=async()=>['gemini-test'];
  w.fetch=async(url,opts)=>{
    calls.push(opts.headers['x-goog-api-key']);
    if(calls.length===1)return new Response('',{status:429});
    const data=JSON.parse(successBody),part=data.candidates[0].content.parts[0];
    part.text=JSON.stringify({panels:['1','2','3'].map(id=>({id,...JSON.parse(part.text)}))});
    return new Response(JSON.stringify(data));
  };
  const results=await Promise.all([1,2,3].map(()=>tile(w,{batch:true,singleTile:true,owner:'same'})));
  assert.deepEqual(calls,keys);
  assert(results.every(r=>r.translations.length===1));
});

function fakePort(name,sender) {
  const messages=[];
  const port={name,sender,messages,postMessage:m=>messages.push(m),disconnect(){port.closed=true;},
    onDisconnect:{addListener:f=>port.dropped=f},onMessage:{addListener:f=>port.receive=f}};
  return port;
}
function liveFixture(count=3) {
  const {w,keys,handlers}=keyFixture(count);
  const sockets=[],tokens=[];
  const ui=fakePort('subtitles:Korean',{id:'test',url:'https://video.test/',frameId:0,tab:{id:2,active:true}});
  w.chrome.runtime.getContexts=async()=>[];
  w.chrome.offscreen={createDocument:async()=>{},closeDocument:async()=>{}};
  w.chrome.tabCapture={getMediaStreamId:async()=> 'tab-id'};
  let audio;
  w.chrome.runtime.sendMessage=async msg=>{
    audio=fakePort('audio:'+msg.id,{id:'test',url:'chrome-extension://test/capture.html'});
    w.subtitlePort(audio);
    return {success:true};
  };
  w.WebSocket=class {
    static OPEN=1;
    constructor(url){this.url=url;this.readyState=1;this.sent=[];sockets.push(this);}
    send(data){this.sent.push(JSON.parse(data));}
    close(){this.closed=true;}
    emit(data){this.onmessage({data:JSON.stringify(data)});}
  };
  w.fetch=async(url,opts)=>{
    tokens.push(opts.headers['x-goog-api-key']);
    return tokens.length===1?new Response('',{status:429}):new Response('{"name":"auth_tokens/fake"}');
  };
  return {w,keys,ui,sockets,tokens,handlers,audio:()=>audio};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
test('live captions use single-use tokens, relay only translated text, discard stale sockets and release capture',async()=>{
  const {w,keys,ui,sockets,tokens,audio,handlers}=liveFixture();
  w.subtitlePort(ui);
  await tick();
  assert.deepEqual(tokens,keys.slice(0,2));
  const socket=sockets[0];
  assert(!socket.url.includes('AIza'));
  socket.onopen();
  assert.equal(socket.sent[0].setup.generationConfig.translationConfig.targetLanguageCode,'ko');
  socket.emit({setupComplete:{}});
  audio().receive('PCM');
  assert.equal(socket.sent[1].realtimeInput.audio.mimeType,'audio/pcm;rate=16000');
  socket.emit({serverContent:{outputTranscription:{text:'안녕'},modelTurn:{parts:[{inlineData:'secret'}]}}});
  assert.equal(ui.messages.at(-1).text,'안녕');
  ui.receive('seek');
  await tick();
  socket.emit({serverContent:{outputTranscription:{text:'stale'}}});
  assert(socket.closed);
  assert(!/stale|secret|AIza|auth_tokens/.test(JSON.stringify(ui.messages)));
  handlers.updated(2,{status:'loading'});
  assert(audio().closed && sockets[1].closed && ui.messages.at(-1).stopped);
});
test('live session tries all keys on connection errors and stops without a reconnect loop',async()=>{
  const {w,keys,ui,sockets,tokens,audio}=liveFixture();
  w.subtitlePort(ui);
  await tick();
  sockets[0].onerror();
  sockets[0].onclose({code:1006});
  await tick();
  sockets[1].onclose({code:1008});
  await tick();
  assert.deepEqual(tokens,keys);
  assert(audio().closed);
  assert.match(ui.messages.at(-1).message,/All 3 Gemini keys failed/);
});
test('an iframe cannot start subtitle capture',async()=>{
  const {w,ui,tokens}=liveFixture();
  ui.sender.frameId=2;
  w.subtitlePort(ui);
  await tick();
  assert(ui.messages[0].stopped);
  assert.equal(tokens.length,0);
});
test('audio worklet downmixes stereo at 48 kHz to a 100ms frame of 16 kHz PCM',()=>{
  let Processor;
  const c=vm.createContext({sampleRate:48000,AudioWorkletProcessor:class{},registerProcessor:(n,p)=>Processor=p});
  vm.runInContext(fs.readFileSync(path.join(root,'dist/pcm.js'),'utf8'),c);
  const processor=new Processor(),frames=[];
  processor.port={postMessage:data=>frames.push(new Int16Array(data))};
  processor.process([[new Float32Array(4800).fill(1),new Float32Array(4800)]]);
  assert.equal(frames.length,1);
  assert.equal(frames[0].length,1600);
  assert(frames[0].every(x=>x===16384));
});

test('six connection failures report a network issue, without disabling the next slice',async()=>{
  const {w,keys}=keyFixture(6);
  const job={},calls=[];
  w.discoverModels=async()=>['gemini-test'];
  w.fetch=async(url,opts)=>{
    calls.push(opts.headers['x-goog-api-key']);
    throw new TypeError('Failed to fetch '+keys[0]);
  };
  await assert.rejects(tile(w,job),e=>!e.isPermanent&&!e.keysFailed&&/6 × network/.test(e.message)&&!e.message.includes(keys[0]));
  assert.deepEqual(calls,keys);
  assert.equal(job.keysError,undefined);
  w.fetch=async()=>new Response(successBody);
  assert.equal((await tile(w,job)).translations[0].translated,'Good morning');
});

test('Gemini 503 retries a distinct Flash model without rotating to another credential',async()=>{
  const {w,keys}=keyFixture(2);
  const calls=[];
  w.fetch=async(url,opts)=>{
    if(!url.includes(':generateContent'))return new Response(JSON.stringify({models:
      ['gemini-3.1-flash-lite','gemini-3-flash-lite','gemini-3-flash'].map(m=>({name:'models/'+m,supportedGenerationMethods:['generateContent']}))}));
    calls.push([url,opts.headers['x-goog-api-key']]);
    return calls.length===1?new Response('',{status:503}):new Response(successBody);
  };
  await tile(w);
  assert.match(calls[0][0],/3.1-flash-lite:/);
  assert.match(calls[1][0],/3-flash:/);
  assert.deepEqual(calls.map(c=>c[1]),[keys[0],keys[0]]);
});

test('a rate-limited fallback cannot turn a primary model outage into an all-keys stop',async()=>{
  const {w}=keyFixture(2);
  w.discoverModels=async()=>['primary','fallback'];
  w.fetch=async url=>new Response('',{status:url.includes('primary:')?503:429});
  await assert.rejects(tile(w),e=>!e.keysFailed && /2 × HTTP 503.*then HTTP 429/.test(e.message));
});

test('a mixed six-key failure on one slice does not strand the rest of a 17-slice strip',async()=>{
  const {w,keys}=keyFixture(6);
  w.loadBitmap=async()=>({width:600,height:17000,close(){}});
  w.annotateSurfaces=x=>x;
  w.MangaCore.checkpointGet=async()=>null;
  const saved=[];
  w.MangaCore.checkpointPut=async k=>saved.push(k);
  w.buildSliceJobs=()=>Array.from({length:17},(_,index)=>({index,sx:0,sy:index*1000,sw:600,sh:1000,relX:0,relY:index*1000}));
  w.bitmapSliceToBase64=async(b,x,y)=>({base64:String(y),sentWidth:600,sentHeight:1000});
  w.discoverModels=async()=>['gemini-test'];
  const attempts=[];
  w.fetch=async(url,opts)=>{
    const data=JSON.parse(opts.body).contents[0].parts[1].inline_data.data;
    if(data!=='1000')return new Response(successBody);
    attempts.push(opts.headers['x-goog-api-key']);
    if(attempts.length<=3)return new Response('',{status:503});
    if(attempts.length<=5)throw new TypeError('Failed to fetch');
    return new Response('invalid');
  };
  const result=await w.processImageWithSafetyNets('','cascade','English',null,null,true,null,false,{cacheKey:'test',reusedSlices:0});
  assert(result.partial&&!result.keysFailed);
  assert.equal(saved.length,16);
  assert.deepEqual(Array.from(result.failedSlices),[2]);
  assert.deepEqual([...attempts].sort(),[...keys].sort());
  assert.match(result.warning,/3 × HTTP 503.*2 × network.*malformed/);
});

test('Japanese source hint guides Korean live output, without echoing target language',async()=>{
  const {w,ui,sockets}=liveFixture();
  ui.name='subtitles:Korean:Japanese:live';
  w.subtitlePort(ui);
  await tick();
  sockets[0].onopen();
  const setup=sockets[0].sent[0].setup;
  assert.match(setup.systemInstruction.parts[0].text,/Japanese dialogue.*Korean/);
  assert.equal(setup.generationConfig.translationConfig.echoTargetLanguage,false);
  ui.dropped();
});

test('timed subtitles accept reordered lines, validate times, suppress stale seek responses and avoid tab capture',async()=>{
  const {w,ui,audio}=liveFixture();
  ui.name='subtitles:English:Korean:track';
  w.discoverModels=async()=>['gemini-test'];
  let resolveOld;
  const response=cues=>({ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({cues})}]}}]})});
  w.fetchTextWithTimeout=async()=>new Promise(r=>{resolveOld=r;});
  w.subtitlePort(ui);
  await tick();
  assert(ui.messages[0].ready&&!audio());
  ui.receive({id:1,lines:['안녕']});
  await tick();
  ui.receive('seek');
  resolveOld(response([{id:0,text:'old'}]));
  await tick();
  assert.equal(ui.messages.length,1);
  w.fetchTextWithTimeout=async()=>response([{id:1,text:'world'},{id:0,text:'Hello'}]);
  ui.receive({id:2,lines:['안녕','세계']});
  await tick();
  assert.deepEqual(Array.from(ui.messages[1].cues,c=>c.text),['Hello','world']);
  assert.throws(()=>w.parseCaptionResponse(response([{startMs:-50,endMs:100,text:'bad'}]),{duration:4}));
  assert.throws(()=>w.parseCaptionResponse(response([{id:1,text:'bad'}]),{lines:['hi']}));
  ui.dropped();
});

test('long manhwa strips take fewer slices while retaining full overlapping coverage',()=>{
  const {w}=worker();
  for(const width of [240,420,600,720,900,1200]){
    const height=22000;
    const old=w.buildSliceJobs(0,0,width,height,true,null,false);
    const fast=w.buildSliceJobs(0,0,width,height,true,null,true);
    assert(fast.length<=old.length);
    if(width===600){assert.equal(old.length,17);assert.equal(fast.length,10);}
    assert.equal(fast[0].sy,0);
    assert.equal(fast.at(-1).sy+fast.at(-1).sh,height);
    for(const [i,tile] of fast.entries()){
      assert(tile.sh<=Math.max(2800,3*width));
      if(i)assert(fast[i-1].sy+fast[i-1].sh>tile.sy);
    }
  }
});

test('standard manhwa run previews complete slices, skips cold checkpoint reads and shares discovery',async()=>{
  const {w}=keyFixture(1);
  let metadata=0,requests=0,reads=0;
  w.loadBitmap=async()=>({width:600,height:22000,close(){}});
  w.annotateSurfaces=x=>x;
  w.bitmapSliceToBase64=async()=>({base64:'abc',sentWidth:600,sentHeight:2600});
  w.MangaCore.checkpointGet=async()=>{reads++;return null;};
  w.MangaCore.checkpointPut=async()=>{};
  w.fetch=async url=>{
    if(!url.includes(':generateContent')){metadata++;return new Response('',{status:503});}
    requests++;
    return new Response(successBody);
  };
  const updates=[];
  const task={cacheKey:'test',hasTiles:false,apiCalls:0,progress:m=>updates.push(m)};
  const result=await w.processImageWithSafetyNets('','cascade','English',null,null,true,null,false,task);
  assert.equal(result.totalSlices,10);
  assert.equal(requests,10);
  assert.equal(reads,0);
  assert.equal(metadata,1);
  assert.equal(updates.find(m=>m.preview)?.done,1);
  assert.deepEqual(Array.from(updates.find(m=>m.preview).preview[0].box_2d),Array.from(result.translations[0].box_2d));
  assert.equal(updates.at(-1).done,10);
  assert.equal(updates.at(-1).calls,10);
});

test('older unfinished strips retain the old slice layout for resume',async()=>{
  const {w}=worker();
  w.loadBitmap=async()=>({width:600,height:22000,close(){}});
  w.annotateSurfaces=x=>x;
  const first={translations:[{box_2d:[50,150,150,550],translated:'First'}]};
  w.MangaCore.checkpointGet=async key=>key.endsWith(':tile:0,0,600,1800')?first:null;
  w.MangaCore.checkpointPut=async()=>{};
  const calls=[];
  w.translateSlice=async(api,b,x,y)=>{calls.push(y);return first;};
  const task={cacheKey:'test',hasTiles:true,reusedSlices:0};
  const result=await w.processImageWithSafetyNets('','cascade','English',null,null,true,null,false,task);
  assert.equal(result.totalSlices,17);
  assert.equal(task.reusedSlices,1);
  assert.equal(calls.length,16);
  assert(!calls.includes(0));
});

test('artwork strips require exactly two independent empty results per slice',async()=>{
  const {w}=worker();
  w.loadBitmap=async()=>({width:600,height:22000,close(){}});
  w.annotateSurfaces=x=>x;
  const attempts=new Map();
  w.translateSlice=async(api,b,x,y)=>{
    const calls=attempts.get(y)||[];
    calls.push(api);attempts.set(y,calls);
    return {model:api,translations:[],emptyEvidence:true};
  };
  const result=await w.processImageWithSafetyNets('','cascade','English',null,null,true,null,false,{});
  assert(result.confirmedEmpty && !result.partial);
  assert.equal(attempts.size,10);
  for(const calls of attempts.values())assert.deepEqual(calls,['gemini-flash-lite','gemini-flash']);
  w.translateSlice=async()=>({model:'one',translations:[],emptyEvidence:true});
  await assert.rejects(w.processImageWithSafetyNets('','cascade','English',null,null,true,null,false,{}),/second model/);
});

test('six independent slices use six keys simultaneously with the original quality settings',async()=>{
  const {w,keys}=keyFixture(6);
  w.loadBitmap=async()=>({width:600,height:22000,close(){}});
  w.annotateSurfaces=x=>x;
  w.bitmapSliceToBase64=async(b,x,y)=>({base64:String(y),sentWidth:600,sentHeight:2600});
  w.discoverModels=async(key,preferred)=>['gemini-'+preferred[0]];
  const active=new Set(),seen=new Set(),payloads=[];
  let peak=0,overlap=false;
  w.fetch=async(url,opts)=>{
    const key=opts.headers['x-goog-api-key'];
    if(active.has(key))overlap=true;
    active.add(key);seen.add(key);
    peak=Math.max(peak,active.size);
    const request=JSON.parse(opts.body);
    payloads.push({url,config:request.generationConfig,parts:request.contents[0].parts});
    await new Promise(resolve=>setTimeout(resolve,8));
    active.delete(key);
    return new Response(successBody);
  };
  const result=await w.processImageWithSafetyNets('','gemini-flash','English',null,null,true,null,true,{context:'The hero is Han.'});
  assert.equal(peak,6);
  assert.equal(overlap,false);
  assert.deepEqual([...seen].sort(),keys);
  assert.equal(payloads.length,17);
  assert.equal(new Set(payloads.map(p=>p.parts[1].inline_data.data)).size,17);
  for(const {url,config,parts} of payloads){
    assert.match(url,/gemini-flash:generateContent/);
    assert.match(parts[0].text,/The hero is Han/);
    assert.equal(config.temperature,0.1);
    assert(config.responseSchema.properties.translations);
  }
  assert(!result.partial);
  assert.equal(vm.runInContext('activeKeyUses.size',w),0);
});

test('a rejected slice waits for a free untried key while five others run',async()=>{
  const {w,keys}=keyFixture(6);
  w.discoverModels=async()=>['gemini-test'];
  const calls=[],busy=new Set(),releases=[];
  let duplicated=false;
  w.fetch=async(url,opts)=>{
    const key=opts.headers['x-goog-api-key'];
    if(busy.has(key))duplicated=true;
    busy.add(key);
    calls.push(key);
    const index=calls.length-1;
    if(index<6)await new Promise(r=>releases[index]=r);
    busy.delete(key);
    return index===0?new Response('',{status:429}):new Response(successBody);
  };
  const group=Promise.all(keys.map(()=>tile(w)));
  await tick();
  assert.deepEqual(calls,keys);
  releases[0]();
  await tick();
  assert.equal(calls.length,6);
  releases[4]();
  await tick();
  assert.equal(calls[6],keys[4]);
  for(const done of releases)done();
  const results=await group;
  assert.equal(duplicated,false);
  assert(results.every(r=>r.translations.length===1));
  assert.equal(vm.runInContext('activeKeyUses.size+keyWaiters.size',w),0);
});

test('stopping a retry waiting for a key releases its listener and cancels promptly',async()=>{
  const {w,keys}=keyFixture(6);
  const controller=new AbortController();
  w.discoverModels=async()=>['gemini-test'];
  let release;
  const blocked=new Promise(r=>release=r);
  let count=0;
  w.fetch=async()=>{
    if(++count===1)return new Response('',{status:503});
    await blocked;
    return new Response(successBody);
  };
  const cancelled=tile(w,{signal:controller.signal});
  const others=Promise.all(keys.slice(1).map(()=>tile(w)));
  await tick();
  assert.equal(vm.runInContext('keyWaiters.size',w),1);
  controller.abort();
  await assert.rejects(cancelled,/cancelled/);
  assert.equal(vm.runInContext('keyWaiters.size',w),0);
  release();
  await others;
  assert.equal(vm.runInContext('activeKeyUses.size',w),0);
});

test('capacity follows imports and saved overrides, and only options can change the request limit',async()=>{
  const {w,handlers,local}=keyFixture(6);
  const msg=(action,extra={},reader=false)=>new Promise(resolve=>handlers.message({action,...extra},{id:'test',
    url:reader?'https://example.com':'chrome-extension://test/options.html',tab:reader?{id:1}:undefined},resolve));
  assert.equal((await msg('getKeyStatus')).apiLimit,6);
  assert.equal((await msg('setConcurrencyLimit',{limit:2},true)).success,false);
  assert.equal((await msg('setConcurrencyLimit',{limit:2})).limit,2);
  assert.equal((await msg('getKeyStatus')).panelLimit,2);
  assert.equal(vm.runInContext('sliceLimiter.getLimit()',w),2);
  assert.equal((await msg('setConcurrencyLimit',{limit:0})).limit,6);
  assert(!Object.hasOwn(local,'concurrency_limit'));
  await msg('setReaderPrefs',{prefs:{workers:6}},true);
  assert.equal((await msg('getReaderPrefs',{},true)).prefs.workers,6);
  await msg('saveImportedKeys',{keys:{gemini:fakeKeys.slice(0,2)}});
  assert.equal((await msg('getKeyStatus')).apiLimit,4);
  assert.equal((await msg('getKeyStatus')).panelLimit,3);
});

test('concurrent provider refusals try each saved key once per tile, then the session fallback',async()=>{
  const {w,keys,session}=keyFixture(6);
  session.customGeminiKey=fakeKeys[6];
  w.discoverModels=async()=>['gemini-test'];
  const attempts=Array.from({length:6},()=>[]);
  w.fetch=async(url,opts)=>{
    const i=Number(JSON.parse(opts.body).contents[0].parts[1].inline_data.data);
    const key=opts.headers['x-goog-api-key'];
    attempts[i].push(key);
    await tick();
    return key===session.customGeminiKey?new Response(successBody):new Response('',{status:429});
  };
  await Promise.all(attempts.map((_,i)=>w.callSingleTileAPI('cascade',String(i),400,400,false,'English',{})));
  for(const calls of attempts){
    assert.equal(calls.at(-1),session.customGeminiKey);
    assert.deepEqual(calls.slice(0,-1).sort(),keys);
  }
  assert.equal(vm.runInContext('activeKeyUses.size+keyWaiters.size',w),0);
});
