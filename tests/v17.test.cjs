const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
function fixture(files,props={}){
  const w=vm.createContext({console,Blob,crypto:crypto.webcrypto,Uint8Array,Uint32Array,Int16Array,AbortController,...props});
  for(const file of files)vm.runInContext(read('src/v17/'+file+'.js'),w);
  return w;
}
const plain=x=>JSON.parse(JSON.stringify(x));
test('v16.8 rollback and runtime match with pinned image access and shared UI changes',()=>{
  const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,f))).digest('hex');
  assert.equal(hash('release/history/Manga-Pro-16.8.0.zip'),'64153eb244cff3453db66c7b575ce436fadbdda5ee87188e8054fccdec610d9a');
  const rows=read('release/history/SHA256SUMS-16.8.0.txt').trim().split(/\r?\n/);
  assert.equal(rows.length,23);
  for(const row of rows){
    const [sha,file]=row.split('  ');
    if(['options.html','reader.html'].includes(file)){
      const source=read(file);
      assert(source.includes('<script defer blocking="render" src="dist/ink-pages.js"></script></head>'));
      assert.equal(crypto.createHash('sha256').update(source.replace('<script defer blocking="render" src="dist/ink-pages.js"></script>','')).digest('hex'),sha,file);
    }else if(file!=='manifest.json')assert.equal(hash(file),require('../scripts/image-access-hashes.json')[file]??sha,file);
  }
  const m=JSON.parse(read('manifest.json'));
  assert.equal(m.action.default_popup,'popup.html');
  assert.equal(m.background.service_worker,'dist/tri.js');
  assert.match(read('dist/core17.js'),/open\('manga-pro-v17'/);
  assert.match(read('dist/core17.js'),/reader17\.html/);
  assert.doesNotMatch(read('dist/core17.js'),/open\('manga-pro-v15'/);
});
function pixels(){
  class Canvas{
    getContext(){return {
      clearRect(){},
      drawImage(bitmap,x,y,w,h){this.buffer=bitmap.slice(y*w,(y+h)*w);},
      getImageData(){return {data:this.buffer};}
    };}
  }
  return fixture(['scan','vision'],{OffscreenCanvas:Canvas});
}
test('solid tiles skip OCR, a single tiny contrast change in any block is preserved',()=>{
  const w=pixels(),width=100,height=576;
  const input=new Uint32Array(width*height).fill(0xffffffff);
  const bounds=()=>w.uniformBounds(input,0,0,width,height);
  assert.equal(bounds().blank,true);
  for(const y of [0,1,95,96,97,191,222,287,380,480,575]){
    input[y*width+99]=0xfffffffe;
    const range=bounds();
    assert(!range?.blank);
    if(range)assert(range.top<=y&&range.top+range.height>y);
    input[y*width+99]=0xffffffff;
  }
  input.fill(0xffff0000,23000,29600);
  assert.deepEqual(plain(bounds()),{top:174,height:178});
});
test('ambiguous boundaries and unavailable readback fall back to ordinary OCR',()=>{
  const w=pixels(),input=new Uint32Array(100*250);
  input.fill(0xff334455,0,12500);
  assert.equal(w.uniformBounds(input,0,0,100,250),null);
  w.OffscreenCanvas=class{constructor(){throw Error('unavailable');}};
  assert.equal(w.uniformBounds(input,0,0,100,250),null);
  w.OffscreenCanvas=class{getContext(){throw Error('lost context');}};
  assert.equal(w.uniformBounds(input,0,0,100,250),null);
});
test('bubble crop rectangles stay within native image bounds even at corners',()=>{
  const w=pixels();
  for(const box of [[0,0,50,50],[850,950,1000,1000],[100,20,980,900]]){
    const {sx,sy,sw,sh}=w.bubbleCrop(box,731,2211);
    assert(sx>=0&&sy>=0&&sx+sw<=731&&sy+sh<=2211&&sw>0&&sh>0);
  }
});
test('a failed bubble retry preserves valid dialogue, leaves the panel incomplete and releases the API slot',async()=>{
  let held=false,requests=0;
  const w=pixels();
  Object.assign(w,{ensureActive(){},bitmapSliceToBase64:async()=>({base64:'image',sentWidth:100,sentHeight:100}),
    apiLimiter:{async run(fn){assert(!held);held=true;try{return await fn();}finally{held=false;}}},
    callGeminiAPI:async()=>{
      if(++requests===1)return {translations:[{translated:'Keep me'}],missing:[[50,150,400,600]]};
      throw Error('No answer');
    }});
  w.uniformBounds=()=>null;
  const result=await w.translateSlice('cascade',{},0,0,100,100,false,'English',{});
  assert.equal(requests,2);
  assert.equal(result.partial,true);
  assert.equal(result.translations[0].translated,'Keep me');
  assert.equal(held,false);
  requests=0;
  w.callGeminiAPI=async()=>{if(!requests++)return {translations:[{}],missing:[[50,150,400,600]]};throw Object.assign(Error('Blocked'),{isSafetyBlock:true});};
  await assert.rejects(w.translateSlice('cascade',{},0,0,100,100,false,'English',{}),/Blocked/);
});
test('adaptive playback uses hysteresis, retains a fixed 2× option and preserves exact PCM frame lengths',()=>{
  let P;
  const w=fixture(['timed-captions','pcm'],{sampleRate:64000,AudioWorkletProcessor:class{constructor(){this.port={};}},registerProcessor:(n,p)=>P=p});
  assert.equal(w.lookAheadRate(true,2,2),4);
  assert.equal(w.lookAheadRate(true,12,4),4);
  assert.equal(w.lookAheadRate(true,22,4),2);
  assert.equal(w.lookAheadRate(true,12,2),2);
  assert.equal(w.lookAheadRate(false,0,4),2);
  const recorder=new P({processorOptions:{speed:4}});
  let frames=0;
  recorder.port.postMessage=buffer=>{assert.equal(buffer.byteLength,3200);frames++;};
  recorder.process([[new Float32Array(1600)]]);
  assert.equal(frames,1);
  recorder.port.onmessage({data:{speed:2}});
  recorder.process([[new Float32Array(3200)]]);
  assert.equal(frames,2);
  recorder.process([[new Float32Array(100)]]);
  recorder.port.onmessage({data:{speed:4,reset:true}});
  assert.equal(recorder.index,0);
});
test('cache ranges join adjacent clips and preserve untranslated gaps',()=>{
  const w=fixture(['library']);
  assert.deepEqual(plain(w.combineRanges([[20,23],[2,5],[5,8],[0,3],[7,7],[-1,0]])),[[0,8],[20,23]]);
  const t=w.createTimeline({querySelector:()=>({checked:false})},'ahead','Auto','English','');
  const a={start:1,end:2,text:'A'},b={start:3,end:4,text:'B'};
  t.commit([a,b],0,5);
  t.commit([a,b],0,5);
  assert.equal(t.rows.length,2);
  t.commit([{...b,text:'corrected'}],3,5);
  assert.equal(t.rows[1].text,'corrected');
  assert.equal(t.rows.length,2);
});
test('SRT, VTT and ASS exports preserve Unicode, escape markup and round time across hours',()=>{
  const w=fixture(['library']);
  const data=[{start:3599.9999,end:3602,text:'愛\n사랑 <tag> {x}'},{start:2,end:2,text:'drop'}];
  assert.match(w.exportSubtitles(data,'srt'),/01:00:00,000 --> 01:00:02,000\n愛\n사랑 &lt;tag&gt;/);
  assert.match(w.exportSubtitles(data,'vtt'),/^WEBVTT\n\n1\n01:00:00.000/);
  assert.match(w.exportSubtitles(data,'ass'),/Dialogue: 0,1:00:00.00,1:00:02.00,.*愛\\N사랑 <tag> ｛x｝/);
  assert.doesNotMatch(w.exportSubtitles(data,'ass'),/drop/);
});
function memory(){
  const db=new Map();
  const MangaCore={studioGet:async(s,k)=>db.get(s+k),studioPut:async(s,k,v)=>db.set(s+k,v),
    studioDelete:async(s,k)=>db.delete(s+k),digest:async b=>crypto.createHash('sha256').update(await b.text()).digest('hex')};
  return fixture(['memory','caption-worker'],{MangaCore,SUPPORTED_LANGUAGES:new Set(['English','Korean'])});
}
test('concurrent series learning is isolated by name and target and cannot overwrite corrections',async()=>{
  const w=memory();
  const a=await w.getMemory('Test','English'),b=await w.getMemory('test','English');
  await Promise.all([w.rememberTerms(a,[{source:'花',target:'Hana'}]),w.rememberTerms(b,[{source:'春',target:'Haru'}])]);
  const saved=await w.getMemory('TEST','English');
  assert.equal(saved.learned.length,2);
  assert.equal((await w.getMemory('Test','Korean')).learned.length,0);
  assert.equal((await w.getMemory('Other','English')).learned.length,0);
  await w.changeMemory(a.id,[{source:'花',target:'Flower'}]);
  await w.rememberTerms(a,[{source:'花',target:'Hana'}]);
  const corrected=await w.getMemory('test','English');
  assert.equal(corrected.learned.length,0);
  assert.match(w.memoryPrompt(corrected),/Flower/);
  await w.changeMemory(a.id,[]);
  assert.doesNotMatch(w.memoryPrompt(await w.getMemory('Test','English')),/Flower/);
});
test('subtitle requests use saved terms, with evidence required for new terms',async()=>{
  const w=memory(),m=await w.getMemory('Test','English');
  m.pinned=[{source:'アキ',target:'Aki'}];
  const body=JSON.parse(w.captionRequest({mode:'track',language:'English',source:'Japanese',memory:m},{lines:['アキ']}));
  assert.match(body.contents[0].parts[0].text,/Aki/);
  assert(body.generationConfig.responseSchema.properties.terms);
  assert.equal(w.supportedTerms([{source:'アキ',target:'Bill'}],'アキ','Aki').length,0);
  assert.equal(w.supportedTerms([{source:'アキ',target:'Aki'}],'アキ','Aki').length,1);
});
test('caption data is scoped to a URL, validates time ranges, and can be cleared',async()=>{
  const w=memory(),a={url:'https://example.com/1',frameId:0,tab:{id:7}};
  const write={action:'writeCues',key:'a'.repeat(64),rows:[{start:0,end:1,text:'A'}],ranges:[[0,2]]};
  await w.captionStorage(write,a);
  const get=()=>w.captionStorage({...write,action:'readCues'},a);
  assert.equal((await get()).rows.length,1);
  assert.equal((await w.captionStorage({...write,action:'readCues'},{...a,url:'https://example.com/2'})).rows.length,0);
  await assert.rejects(w.captionStorage({...write,ranges:[[3,1]]},a),/Invalid/);
  await assert.rejects(w.captionStorage(write,{...a,frameId:1}),/Invalid/);
  await w.captionStorage({...write,action:'forgetCues'},a);
  assert.equal((await get()).rows.length,0);
});


test('real Rust SIMD and JS agree for sparse, faint and transparent RGBA strips in both directions',async()=>{
  const wasm=fs.readFileSync(path.join(root,'dist/strip_scan.wasm'));
  const w=fixture(['scan'],{fetch:async()=>({ok:true,arrayBuffer:async()=>wasm})});
  const fallback=fixture(['scan'],{fetch:async()=>{throw Error('no WASM');}});
  assert.equal(await fallback.initScan17(''),false);
  assert.equal(await w.initScan17(''),true);
  for(const n of [4096,4101,768*128,262144,262145]){
    const rgba=new Uint32Array(n).fill(0xff112233);
    for(const i of [0,31,32,63,64,768,2501,n-32,n-1]){
      rgba[i]^=i%2?0x01000000:1;
      for(const reverse of [false,true]){
        const expected=reverse?(i===n-1?1:n-i-1):(i===0?1:i);
        assert.equal(w.solidPixels(rgba,reverse),expected);
        assert.equal(fallback.solidPixels(rgba,reverse),expected);
      }
      rgba[i]=0xff112233;
    }
    assert.equal(w.solidPixels(rgba),n);
  }
});
test('a preview never certifies a cut without native RGBA verification',()=>{
  // The preview is completely white, while the native rightmost column has
  // a one-level mark. Ignore it only when it is genuinely absent.
  let marked=true;
  class Canvas{
    constructor(w,h){this.width=w;this.height=h;}
    getContext(){return this;}
    clearRect(){}
    drawImage(){}
    getImageData(){
      const data=new Uint32Array(this.width*this.height).fill(0xffffffff);
      if(this.width===600&&marked)data[data.length-1]^=1;
      return {data};
    }
  }
  const w=fixture(['scan'],{OffscreenCanvas:Canvas});
  const find=w.gutterFinder({},600,12000);
  assert.equal(find(2000,2800),0);
  marked=false;
  assert.equal(find(2000,2800),2800);
});
test('a verified blank seam eliminates overlap without skipping rows or reducing resolution',()=>{
  const w=fixture(['scan']);
  const original=Array.from({length:6},(_,i)=>({sy:i*2240,sh:Math.min(2600,12000-i*2240)}));
  const jobs=w.planStrip(600,12000,original,(lo,hi)=>Math.floor(hi/2400)*2400);
  assert.equal(jobs.length,5);
  let pos=0;
  for(const j of jobs){
    assert.equal(j.sy,pos);
    assert.equal(j.relY,pos);
    assert.equal(j.sh,2400);
    assert.equal(j.sw,600);
    pos+=j.sh;
  }
  assert.equal(pos,12000);
  assert.equal(w.planStrip(600,12000,original,()=>0),original);
  assert.equal(w.smartStrip({width:1800,height:12000},original),original);
  assert.equal(w.smartStrip({width:600,height:12000},original),original);
});
test('mapping from tiny native lettering to a 24k strip retains sub-unit coordinates',()=>{
  const worker=read('dist/v17-worker.js');
  const a=worker.indexOf('function mapSliceBoxes(');
  const code=worker.slice(a,worker.indexOf('\n}',a)+2);
  const map=vm.runInNewContext(code+'\nmapSliceBoxes',{MangaCore:{validBox:b=>b[2]>b[0]&&b[3]>b[1]}});
  const [item]=map({relX:0,relY:12000,sh:2400,sw:600},
    {translations:[{box_2d:[0,40,3,400],translated:'Hi'}]},600,24000);
  assert.deepEqual(plain(item.box_2d),[500,40,500.3,400]);
});
test('image transfer preserves binary data and rejects invalid or excessive input',async()=>{
  const w=fixture(['transfer'],{createSemaphore:()=>({}),MAX_BASE64_LENGTH:300000,fetch,btoa});
  const bytes=crypto.randomBytes(123001);
  const encoded=await w.blobBase64(new Blob([bytes]));
  assert.equal(encoded,bytes.toString('base64'));
  assert.deepEqual(Buffer.from(await (await w.acquireBlob('',encoded)).arrayBuffer()),bytes);
  await assert.rejects(w.acquireBlob('','a!b'),/encoding/);
  await assert.rejects(w.acquireBlob('','X'.repeat(300001)),/encoding/);
});
test('first subtitle batch keeps overlapping lines and includes following context without translating it twice',()=>{
  const w=fixture(['timed-captions','caption-worker','memory']);
  const track={cues:Array.from({length:24},(_,i)=>({startTime:i,endTime:i+1,text:'Line '+i}))};
  track.cues[5].endTime=6.8;
  const first=w.trackWindow(track,0,0,true);
  assert.equal(first.payload.lines.length,7);
  assert.equal(first.end,7);
  assert.deepEqual(plain(first.payload.following),['Line 7','Line 8','Line 9']);
  const parts=JSON.parse(w.captionRequest({mode:'track',source:'Japanese',language:'English'},first.payload)).contents[0].parts;
  assert.match(parts[0].text,/Line 7/);
  assert.doesNotMatch(parts[1].text,/Line 7/);
  assert.equal(w.trackWindow(track,7,1,false).payload.lines[0],'Line 7');
});
test('clear untranslated JP/KO sentences fail caption validation without rejecting names or same-language subtitles',()=>{
  const w=fixture(['caption-worker','memory']);
  for(const [source,line] of [['Japanese','何をしているの？'],['Korean','지금 뭐 하는 거야?']]){
    const res={text:JSON.stringify({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({cues:[{id:0,text:line}]})}]}}]})};
    assert.throws(()=>w.parseCaptionResponse(res,{lines:[line]},'English'),/Untranslated/);
    assert.equal(w.parseCaptionResponse(res,{lines:[line]},source)[0].text,line);
  }
  assert.equal(w.untranslatedLine('민수','민수','English'),false);
  assert.equal(w.untranslatedLine('Minsu','민수','English'),false);
});
test('first audio window needs a sustained pause after sound, never a short hesitation or leading silence',()=>{
  const w=fixture(['timed-captions']);
  const feed=w.openingPause();
  const loud=new Int16Array(1600).fill(1000).buffer;
  const quiet=new Int16Array(1600).buffer;
  for(let i=0;i<40;i++)assert(!feed(quiet));
  for(const f of [loud,quiet,quiet,loud,quiet,quiet])assert(!feed(f));
  assert(feed(quiet));
});
test('subtitle cursor handles late starts, long overlapping cues, seeks and timeline replacement',()=>{
  const w=fixture(['timed-captions']);
  const lines=Array.from({length:10000},(_,i)=>({start:i,end:i+1,text:'Cue '+i}));
  lines[9989].end=9992;
  const show=w.subtitleCursor();
  assert.equal(show(lines,9991.8),'Cue 9989\nCue 9991');
  assert.equal(show(lines,9992),'Cue 9992');
  assert.equal(show(lines,1.7),'Cue 1');
  assert.equal(show(lines,10001),'');
  assert.equal(show([{start:0,end:20000,text:'Replacement'}],10002),'Replacement');
});

test('a crop gets only nearby dialogue and mixed inline names trigger correction',()=>{
  const w=pixels();
  assert(w.mixedDialogue('Meet 민수 tomorrow','English'));
  assert(w.mixedDialogue('Ask 田中 first','English'));
  assert(!w.mixedDialogue('Minsu (민수)','English'));
  assert(!w.mixedDialogue('Minsu と田中','Japanese'));
  const lines=Array.from({length:5},(_,n)=>({box_2d:[n*150,10,n*150+10,20],original_text:'name'+n,translated:'Name '+n}));
  const hint=w.nearbyDialogue([580,10,590,20],lines);
  assert.match(hint,/Name 4/);
  assert.doesNotMatch(hint,/Name 0/);
  assert.equal(lines[0].translated,'Name 0');
});
test('bubble retries run in pairs, preserve order, and join all reads before releasing the bitmap',async()=>{
  let active=0,peak=0,count=0;
  const w=pixels();
  const missing=Array.from({length:4},(_,n)=>[n*200,0,n*200+50,90]);
  Object.assign(w,{ensureActive(){},uniformBounds:()=>null,
    bitmapSliceToBase64:async()=>({base64:'data',sentWidth:100,sentHeight:100}),
    apiLimiter:{run:fn=>fn()},callGeminiAPI:async()=>{
      const n=count++;
      if(!n)return {translations:[{translated:'Original'}],missing};
      peak=Math.max(++active,peak);
      await new Promise(resolve=>setTimeout(resolve,n%2?10:0));
      active--;
      return {translated:'Repair '+n};
    }});
  const job={};
  const result=await w.translateSlice('cascade',{},0,0,100,100,false,'English',job);
  assert.equal(peak,2);
  assert.equal(active,0);
  assert.equal(job.recovered,4);
  assert.deepEqual(plain(result.translations.slice(1).map(r=>r.box_2d)),missing);
});
test('reading order distinguishes short successive lines and respects Japanese right-to-left pairs',()=>{
  const worker=read('dist/v17-worker.js');
  const a=worker.indexOf('function deduplicateTranslations(');
  const order=vm.runInNewContext(worker.slice(a,worker.indexOf('\n}',a)+2)+'\ndeduplicateTranslations',
    {MangaCore:{validBox:()=>true,overlapMin:()=>0},MAX_BOXES_PER_IMAGE:120});
  const boxes=[{box_2d:[7,600,10,800],translated:'later'},{box_2d:[1,100,4,200],translated:'left'},
    {box_2d:[1,600,4,800],translated:'right'}];
  assert.deepEqual(plain(order(boxes,'Japanese').map(t=>t.translated)),['right','left','later']);
  assert.deepEqual(plain(order(boxes,'Korean').map(t=>t.translated)),['left','right','later']);
});
