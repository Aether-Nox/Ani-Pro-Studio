const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex');
const plain=x=>JSON.parse(JSON.stringify(x));
const bubble=(original_text,translated,box_2d=[10,10,100,100])=>({original_text,translated,box_2d,text_type:'dialogue'});
function scope(){
  const c=vm.createContext({
    console,AbortController,crypto:crypto.webcrypto,MAX_BOXES_PER_IMAGE:120,
    ensureActive:job=>{if(job.cancelled)throw Error('Cancelled');},
    chrome:{runtime:{onConnect:{addListener(){}}}},
    SUPPORTED_LANGUAGES:new Set(['English','Korean','Japanese'])
  });
  const built=read('dist/v18-worker.js');
  vm.runInContext(built.slice(built.indexOf('const seriesWrites=new Map();'),built.indexOf('function validSubtitleRows(')),c);
  for(const f of ['dist/core18.js','src/v18/bridge.js','src/v18/tools.js','src/v18/strip.js','src/v18/voice-match.js','src/v18/speech.js','src/v18/caption-worker.js'])
    vm.runInContext(read(f),c,{filename:f});
  return c;
}
test('v17.1 archive matches with pinned image access and shared UI changes',()=>{
  assert.equal(hash('release/history/Manga-Pro-17.1.0.zip'),'aece08acccbf5d3cb335470bb298e542d39bf0e2f71038d30456a4b6ca6db36f');
  for(const line of read('release/history/SHA256SUMS-17.1.0.txt').trim().split(/\r?\n/)){
    const [expected,name]=line.split('  ');
    if(/^(?:options|reader)(?:17)?\.html$/.test(name)){
      const source=read(name);
      assert(source.includes('<script defer blocking="render" src="dist/ink-pages.js"></script></head>'));
      assert.equal(crypto.createHash('sha256').update(source.replace('<script defer blocking="render" src="dist/ink-pages.js"></script>','')).digest('hex'),expected,name);
    }else if(!['manifest.json','popup.html','popup.css','popup.js'].includes(name))assert.equal(hash(name),require('../scripts/image-access-hashes.json')[name]??expected,name);
  }
  const m=JSON.parse(read('manifest.json'));
  assert.equal(m.version,'18.2.6');
  assert.match(read('dist/core18.js'),/open\('manga-pro-v18'/);
  assert.match(read('popup.html'),/Use v18/);
  for(const f of ['tri','inference18','v18-content','v18-worker','options18','reader18','studio-options18','memory-options18'])
    new vm.Script(read('dist/'+f+'.js'),{filename:f});
  const worker=read('dist/v18-worker.js');
  assert.match(worker,/resumePoliciesV18/);
  assert.doesNotMatch(worker,/mp17|resumePoliciesV17|manga-pro-v17|reader17\.html|options17\.html/);
});
test('all pinned models and runtimes verify, no remote model loading',()=>{
  const entries=Object.entries(JSON.parse(read('scripts/ai18-files.json')));
  assert.equal(entries.filter(([path])=>path.endsWith('.onnx')).length,4);
  for(const [file,digest] of entries)assert.equal(hash(file),digest,file);
  assert.match(read('src/v18/ai.mjs'),/env.allowRemoteModels=false/);
  assert.match(read('src/v18/ai.mjs'),/local_files_only:true/);
  assert.doesNotMatch(read('src/v18/ai.mjs'),/https?:\/\//);
});
test('compact schema has a smaller payload, keeps OCR, coordinates, type and translation',()=>{
  const c=scope();
  const long=bubble('これは何？','What is this?');
  const compact={s:long.original_text,t:long.translated,box_2d:long.box_2d,k:long.text_type};
  assert(Buffer.byteLength(JSON.stringify(compact))<Buffer.byteLength(JSON.stringify(long)));
  for(const item of [compact,long]){
    const [out]=c.expandReply({translations:[item]}).translations;
    for(const prop in long)assert.deepEqual(plain(out[prop]),long[prop]);
  }
  const schema={properties:{translations:{items:{properties:long}}}};
  c.compactSchema(schema);
  assert.deepEqual(plain(schema.properties.translations.items.required),['box_2d','s','t','k']);
  assert.equal(c.expandReply(null),null);
});
test('series profiles validate length, prevent duplicate names and remain language-scoped',async()=>{
  const c=scope();
  const cast=c.cleanCast(c.parseProfiles('민수 = Polite with teachers\n花 = informal'));
  assert.equal(cast.length,2);
  assert.throws(()=>c.cleanCast([...cast,cast[0]]));
  assert.throws(()=>c.cleanCast([{name:'P',voice:'x\nBad'}]));
  assert.throws(()=>c.parseProfiles('Missing style =  '));
  assert.throws(()=>c.cleanCast(new Array(33)));
  assert.notEqual(c.seriesKey('Series','English'),c.seriesKey('Series','Korean'));
  const db=new Map();
  c.MangaCore.studioGet=async(_,key)=>db.get(key);
  c.MangaCore.studioPut=async(_,key,value)=>db.set(key,value);
  await c.changeMemory(c.seriesKey('Series','English'),[],cast);
  const m=await c.getMemory('Series','English');
  assert.match(c.castPrompt(m),/Polite/);
  assert.equal(c.castPrompt(await c.getMemory('Series','Korean')),'');
});
test('continuous strips keep every original row, resolution, overlap and verified gutters',()=>{
  const c=scope();
  for(let width=480;width<=1000;width+=10){
    const overlap=Math.round(width*.60);
    for(let height=3000;height<=24000;height+=211){
      const step=Math.min(2600,Math.round(width*4.5))-overlap;
      const grid=Array.from({length:Math.ceil((height-overlap)/step)},(_,i)=>({sy:i*step,sh:Math.min(step+overlap,height-i*step)}));
      const out=c.balanceStrip({width,height},grid,(_,n,r)=>n-r);
      assert(out.length<=grid.length);
      assert.equal(out[0].sy,0);
      assert.equal(out.at(-1).sy+out.at(-1).sh,height);
      out.forEach((row,i)=>{
        assert(row.sh>0 && row.sh<=2800);
        if(i)assert.equal(out[i-1].sy+out[i-1].sh-row.sy,overlap);
      });
    }
  }
  const verified=Array.from({length:6},(_,i)=>({sy:i*2000,sh:2000}));
  assert.equal(c.balanceStrip({width:600,height:12000},verified,()=>0),verified);
});
test('review preserves numbers and names and accepts only improved, matching source crops',async()=>{
  const c=scope(),pins=[{source:'민수',target:'Minsu'}];
  assert.equal(c.gradeLine('５分？','5 minutes?').score,100);
  assert.equal(c.gradeLine('1,000枚','1000 copies').score,100);
  assert(c.gradeLine('민수','Mina',pins).score<70);
  assert(c.gradeLine('５分','minutes').score<70);
  const job={series:{pinned:pins}},result={translations:[bubble('あと５分','50 minutes'),bubble('민수','Minsu')]};
  for(const bad of [bubble('あと５分','40 minutes'),bubble('別の５分','5 minutes'),null]){
    await c.reviewTile(result,job,null,async()=>bad);
    assert.equal(result.translations[0].translated,'50 minutes');
  }
  await c.reviewTile(result,job,null,async()=>bubble('あと5分','5 minutes'));
  c.reportQuality(result,job);
  assert.equal(result.corrected,1);
  assert.equal(result.checkScore,100);
  assert.equal(result.translations[1].translated,'Minsu');
  assert.equal(result.translations[0].original_text,'あと５分');
});
test('missed text detector ignores duplicates and weak regions, respects cancellation and safety',async()=>{
  const c=scope(),job={},box=[400,300,480,520],item=bubble('ねこ','Cat',box);
  const scan={backend:'wasm',regions:[{box,confidence:.93}]};
  const result={translations:[],emptyEvidence:true,isEmpty:true};
  const calls=[];
  const retry=async b=>{calls.push(b);return item;};
  await c.reviewTile(result,job,{regions:[{box,confidence:.3}]},retry);
  assert.equal(calls.length,0);
  await c.reviewTile(result,job,scan,retry);
  await c.reviewTile(result,job,scan,retry);
  assert.equal(calls.length,1);
  assert.equal(result.emptyEvidence,false);
  assert.equal(result.isEmpty,false);
  await assert.rejects(c.reviewTile(result,{cancelled:true},scan,retry),/Cancelled/);
  await assert.rejects(c.reviewTile({translations:[]},{},scan,()=>{throw Object.assign(Error('blocked'),{isSafetyBlock:true});}),/blocked/);
  c.inferLocal=async()=>{throw Error('unavailable');};
  assert.equal(await c.scanTile({},job),null);
  assert(job.noScan);
});
function reply(cues){return {ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({cues})}]}}]})};}
test('timed subtitle review has one retry, never changes timing identifiers or good lines',async()=>{
  const c=scope(),s={language:'English',source:'Korean',mode:'track'},input={lines:['5분','괜찮아요']};
  const cues=[{id:0,text:'50 minutes'},{id:1,text:'Okay'}];
  let calls=0;
  await c.reviewCaption(s,input,cues,async()=>{calls++;throw Error('network');});
  assert.equal(cues[0].text,'50 minutes');
  await c.reviewCaption(s,input,cues,async()=>{calls++;return reply([{id:0,text:'5 minutes'}]);});
  await c.reviewCaption(s,input,cues,async()=>{calls++;});
  assert.equal(calls,2);
  assert.deepEqual(cues,[{id:0,text:'5 minutes'},{id:1,text:'Okay'}]);
  assert.throws(()=>c.parseCaptionResponse(reply([{id:0,text:'안녕하세요'}]),{lines:['안녕하세요']},'English'),/Untranslated/);
  assert.throws(()=>c.parseCaptionResponse(reply([{id:1,text:'いらっしゃいませ'}]),{lines:['いらっしゃいませ']},'English'),/Invalid caption id/);
});
test('Whisper never falls through to audio upload, cross-language sends text and preserves timing',async()=>{
  const c=scope(),sent=[],errors=[],bodies=[];
  const session=c.liveSession={local:true,mode:'ahead',keys:['fake'],ui:{postMessage:m=>sent.push(m)},source:'Japanese',language:'Japanese',memory:{}};
  const wav={id:9,duration:4,wav:'UklGRABC'};
  c.stopSubtitles=(_,why)=>errors.push(why);
  c.discoverModels=async()=>['fake'];
  c.fetchTextWithTimeout=async(_,o)=>{bodies.push(o.body);return reply([{id:0,text:'Welcome!'}]);};
  c.inferLocal=async()=>({cues:[{start:1,end:2,text:'いらっしゃいませ'}]});
  await c.translateCaptionWindow(session,wav);
  assert.equal(bodies.length,0);
  assert.equal(sent[0].cues[0].text,'いらっしゃいませ');
  session.language='English';
  await c.translateCaptionWindow(session,wav);
  assert.equal(bodies.length,1);
  assert.doesNotMatch(bodies[0],/inlineData|audio\/wav|UklGRABC/);
  assert.match(bodies[0],/いらっしゃいませ/);
  assert.deepEqual(plain(sent[1]),{id:9,cues:[{start:1,end:2,text:'Welcome!'}]});
  c.inferLocal=async()=>({cues:[{start:4,end:5,text:'bad'}]});
  await c.translateCaptionWindow(session,wav);
  assert.equal(errors.length,1);
  assert.equal(bodies.length,1);
  assert.equal(sent.length,2);
});

test('native track matching respects explicit language, subtitle kind, selected track and exact cue text',async()=>{
  const c=scope(),english={kind:'subtitles',language:'en-US'},korean={kind:'captions',language:'ko',mode:'showing'};
  const next={kind:'captions',language:'en',mode:'showing'};
  const media={textTracks:[{kind:'metadata',language:'en'},english,korean,next]};
  assert.equal(c.matchingTrack18(media,'English','Auto'),next);
  assert.equal(c.matchingTrack18(media,'English','Korean'),null);
  assert.equal(c.matchingTrack18(media,'Korean','Korean'),korean);
  assert.equal(c.matchingTrack18(media,'Japanese','Auto'),null);
  const sent=[],errors=[];
  const session=c.liveSession={native:true,mode:'track',ui:{postMessage:m=>sent.push(m)}};
  c.stopSubtitles=(_,why)=>errors.push(why);
  const lines=['답변','あまりに早い'];
  await c.translateCaptionWindow(session,{id:0,lines});
  assert.deepEqual(plain(sent[0]),{id:0,cues:lines.map((text,id)=>({id,text}))});
  await c.translateCaptionWindow(session,{id:1,lines:['x'.repeat(601)]});
  assert.equal(errors.length,1);
  assert.equal(sent.length,1);
});

test('cancel only the stale model job, keep simultaneous jobs and other model workers alive',async()=>{
  const listeners=[],workers=[];
  class Worker{
    constructor(){workers.push(this);}
    postMessage(){}
    terminate(){this.ended=true;}
  }
  const chrome={runtime:{id:'id',onMessage:{addListener:fn=>listeners.push(fn)}}};
  const c=vm.createContext({chrome,Worker,crypto:crypto.webcrypto,setTimeout,clearTimeout});
  vm.runInContext(read('src/v18/inference.js'),c);
  const start=(kind,id)=>c.infer18({kind},id).catch(e=>e.message);
  const end=(kind,id,tab)=>listeners[0]({action:'cancelInference18',kind,id},{id:'id',tab});
  const speech=start('speech','s'),scan=start('detect','d'),scan2=start('detect','d2'),paint=start('paint','p');
  end('paint','p',{id:1});
  end('speech','s');
  end('detect','d');
  assert.equal(await speech,'Cancelled');
  assert.equal(await scan,'Cancelled');
  assert.equal(workers[0].ended,true);
  assert(!workers[1].ended && !workers[2].ended);
  end('detect','d2');
  end('paint','p');
  assert.equal(await scan2,'Cancelled');
  assert.equal(await paint,'Cancelled');
  assert(workers.every(w=>w.ended));
});
test('late speech after seek is discarded and cannot overwrite the new timeline',async()=>{
  const c=scope(),sent=[];
  const session=c.liveSession={mode:'ahead',local:true,language:'Korean',source:'Korean',ui:{postMessage:m=>sent.push(m)}};
  let finish;
  c.inferLocal=()=>new Promise(r=>{finish=r;});
  const request=c.translateCaptionWindow(session,{id:1,duration:5,wav:'UklGRABC'});
  session.clip.abort();
  session.clip=null;
  finish({cues:[{start:0,end:2,text:'이전'}]});
  await request;
  assert.equal(sent.length,0);
});
