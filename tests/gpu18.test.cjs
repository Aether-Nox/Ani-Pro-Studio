const test=require('node:test'),assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
function fixture(){
  const c=vm.createContext({console,structuredClone,Blob,setTimeout,clearTimeout,
    ensureActive(j){if(j.signal?.aborted)throw Error('Aborted');},
    MangaCore:{digest:async b=>crypto.createHash('sha256').update(await b.text()).digest('hex')},
    chrome:{runtime:{onConnect:{addListener(){}}}}});
  for(const file of ['strip','vision','tools','gpu-control','voice-match','speech','bridge'])
    vm.runInContext(fs.readFileSync('src/v18/'+file+'.js','utf8'),c,{filename:file});
  return c;
}
test('GPU release preserves original v18 rollback, pins models and isolates profile',()=>{
  const hash=crypto.createHash('sha256').update(fs.readFileSync('release/history/Manga-Pro-18.0.0.zip')).digest('hex');
  assert.equal(hash,'e74a4e8f4227feb8ace2a7aed4edaecccbf0e2559774a376aaac789d1b1ff01f');
  const models=Object.keys(require('../scripts/gpu18-files.json'));
  assert.equal(models.filter(k=>k.endsWith('.onnx')).length,3);
  assert(!models.some(k=>k.includes('fp16')));
  const source=fs.readFileSync('dist/gpu18.mjs','utf8');
  assert.match(source,/allowRemoteModels=false/);
  assert.match(source,/local_files_only:true/);
  assert.match(source,/device:'webgpu',dtype:'fp32'/);
  assert.match(fs.readFileSync('popup.html','utf8'),/Use v18\.gpu/);
  const bundle=fs.readFileSync('dist/v18-worker.js','utf8');
  assert.match(bundle,/job\.boost=request.boost!==false&&!validReq.highDetail/);
  assert.match(bundle,/gpu18-fast/);
  assert.match(bundle,/function sameTile/);
});
test('GPU strip packing preserves full coverage and overlap, verified gutters still win',()=>{
  const c=fixture(),bitmap={width:600,height:12000};
  const grid=Array.from({length:6},(_,i)=>({index:i,sy:i*2160,sh:Math.min(2520,12000-i*2160)}));
  const fast=c.balanceStrip(bitmap,grid,(_,n)=>n,true);
  assert.equal(fast.length,4);
  assert.equal(fast[0].sy,0);
  assert.equal(fast.at(-1).sy+fast.at(-1).sh,12000);
  fast.forEach((t,i)=>{
    assert(t.sh<=3328);
    if(i)assert.equal(fast[i-1].sy+fast[i-1].sh-t.sy,360);
  });
  const normal=c.balanceStrip(bitmap,grid,(_,n)=>n,false);
  assert.equal(normal.length,5);
  grid[0].sh=2160;
  assert.equal(c.balanceStrip(bitmap,grid,(_,n)=>n,true),grid);
});
test('coalescing does not mix settings, languages, runs, owners or mutable results',async()=>{
  const c=fixture();
  const job={owner:'doc',context:'series',pageUrl:'https://example.test',run:'a'};
  const img={sentWidth:200,sentHeight:100,base64:'image'};
  let calls=0;
  const send=async()=>({translations:[{translated:'Result '+(++calls)}]});
  const run=(j=job,image=img,language='English')=>c.sameTile(j,image,'api',language,send);
  const [a,b]=await Promise.all([run(),run()]);
  assert.equal(calls,1);
  a.translations[0].translated='edited';
  assert.equal(b.translations[0].translated,'Result 1');
  await run({...job,run:'b'});
  await run({...job,owner:'b'});
  await run({...job,context:'other'});
  await run(job,img,'Japanese');
  await run(job,{...img,base64:'other'});
  const series={id:'series',cast:[{name:'Min',look:'red scarf',voice:'kind'}]};
  await run({...job,series});
  await run({...job,series:{...series,cast:[{...series.cast[0],look:'blue scarf'}]}});
  await run({...job,series:{...series,learned:[{source:'민',target:'Min'}]}});
  assert.equal(calls,9);
});
test('empty, rejected or unsafe inputs are never cached as successful translations',async()=>{
  const c=fixture(),job={owner:'fixture',run:'A'},img={base64:'data'};
  let calls=0;
  const run=()=>c.sameTile(job,img,'api','English',async()=>{
    calls++;
    if(calls===1)throw Error('failed');
    return {translations:[]};
  });
  await assert.rejects(run(),/failed/);
  await run();await run();
  assert.equal(calls,3);
});
test('speaker matching rejects uncertainty, never merges overlapping speakers, keeps voices session-local',()=>{
  const c=fixture(),list=[];
  const v=i=>Array.from({length:256},(_,j)=>+(i===j));
  assert.equal(c.voiceNumber(list,v(1)),1);
  assert.equal(c.voiceNumber(list,v(2)),2);
  assert.equal(c.voiceNumber(list,v(1)),1);
  assert.equal(c.voiceNumber(list,v(1).map((x,i)=>Math.SQRT1_2*(x+v(2)[i]))),0);
  assert.equal(c.voiceNumber(list,[NaN]),0);
  const rows=[{start:0,end:2,vector:v(1)},{start:2,end:4,vector:v(2)}];
  const result=c.labelCues({},[{start:0,end:2},{start:1,end:3},{start:2,end:4}],rows);
  assert.equal(result[0].voice,1);
  assert.equal(result[1].voice,undefined);
  assert.equal(result[2].voice,2);
  assert.equal(c.labelCues({},[{start:2,end:4}],rows.slice(1))[0].voice,1);
  assert.equal(JSON.stringify(result).includes('vector'),false);
});
test('GPU failure falls back locally once, abort never starts a CPU job',async()=>{
  const c=fixture(),calls=[];
  const session=c.liveSession={gpu:true,ui:{postMessage(){}}};
  c.inferLocal=async task=>{
    calls.push(task.kind);
    if(task.kind==='gpuSpeech')throw Error('lost adapter');
    return {cues:[]};
  };
  await c.localRecognizer(session,{},undefined);
  await c.localRecognizer(session,{},undefined);
  assert.deepEqual(calls,['gpuSpeech','speech','speech']);
  const ctrl=new AbortController();ctrl.abort();
  session.cpu=false;
  await assert.rejects(c.localRecognizer(session,{},ctrl.signal));
  assert.equal(calls.length,4);
});
test('visual clues are optional and invalid speaker IDs stay unknown',()=>{
  const c=fixture();
  const cast=c.cleanCast(c.parseProfiles('Minsu | red scarf = formal\nJin = casual'));
  const job={gpu:true,series:{cast}};
  assert.equal(cast[0].look,'red scarf');
  assert(c.visualPrompt18(job).includes('0 if uncertain'));
  const raw={translations:[1,2,0,99,'1'].map(p=>({p,t:'hello',speaker:'spoof'}))};
  const result=c.expandReply(raw,job);
  assert.equal(result.translations[0].speaker,'Minsu');
  for(const t of result.translations.slice(1))assert(!t.speaker);
  assert(!c.expandReply(raw,{...job,gpu:false}).translations[0].speaker);
  assert.throws(()=>c.cleanCast([{name:'One',voice:'test',look:'x'.repeat(161)}]));
});
