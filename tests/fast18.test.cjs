const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
function context(){
  const c=vm.createContext({AbortController,TextDecoder,setTimeout,clearTimeout,console,
    chrome:{runtime:{id:'id',getURL:x=>x,onConnect:{addListener(){}}}},
    WebSocket:{OPEN:1},modelLists:new Map(),crypto:require('node:crypto').webcrypto});
  const worker=fs.readFileSync('dist/v18-worker.js','utf8');
  vm.runInContext(worker.slice(worker.indexOf('const seriesWrites=new Map();'),worker.indexOf('function validSubtitleRows(')),c);
  for(const file of ['bridge','voice-match','speech','subtitles','caption-worker'])
    vm.runInContext(fs.readFileSync('src/v18/'+file+'.js','utf8'),c);
  return c;
}
const response=cues=>({ok:true,text:JSON.stringify({candidates:[{finishReason:'STOP',
  content:{parts:[{text:JSON.stringify({cues})}]}}]})});
test('live setup retains only recent audio, stops at congestion and ignores late ports',()=>{
  const c=context(),sent=[],notices=[];
  const session=c.liveSession={recent:[],mode:'live',id:'x',ui:{postMessage:m=>notices.push(m)},
    socket:{readyState:1,bufferedAmount:0,send:s=>sent.push(JSON.parse(s).realtimeInput.audio.data.slice(0,3))}};
  let receive;
  c.streamPort18({name:'stream18:x',sender:{id:'id',url:'inference18.html'},
    onMessage:{addListener:fn=>receive=fn},onDisconnect:{addListener(){}}});
  const frame=(n,epoch=0)=>receive({epoch,data:String(n).padStart(3,'0').padEnd(856,'A'),audible:true});
  for(let i=0;i<67;i++)frame(i);
  assert.equal(sent.length,0);
  assert.equal(session.recent.length,60);
  session.ready=true;
  c.drainPCM18(session);
  assert.deepEqual(sent,Array.from({length:60},(_,i)=>String(i+7).padStart(3,'0')));
  session.socket.bufferedAmount=50000;
  frame(37);frame(38);
  assert.equal(sent.length,60);
  session.socket.bufferedAmount=0;
  frame(39);
  assert.deepEqual(sent.slice(-3),['037','038','039']);
  session.epoch=1;frame(40);frame(41,1);
  c.liveSession=null;frame(42,1);
  assert.equal(sent.at(-1),'041');
});
test('seek discards buffered audio before reconnect, old capture epoch cannot leak',()=>{
  const c=context();
  c.subtitleTargets=new Map([['English','en'],['Korean','ko']]);
  let receive;
  c.liveSession=null;
  c.startSubtitles=()=>{};
  c.subtitlePort({name:'subtitles18:English:Korean:live::cloud',sender:{id:'id',tab:{id:1,active:true},frameId:0,url:'https://example.org'},
    onDisconnect:{addListener(){}},onMessage:{addListener:fn=>receive=fn}});
  const session=c.liveSession;
  session.recent=['old'];session.context='pre-seek';
  let epoch;
  session.audio={postMessage:m=>epoch=m.epoch};
  receive('seek');
  assert.equal(session.recent.length,0);
  assert.equal(epoch,1);
  assert.equal(session.context,'');
});
test('one targeted repair recovers a dropped line and a copied line without altering good cues',async()=>{
  const c=context(),s={source:'Korean',language:'English',mode:'track'},input={lines:['안녕하세요','잘 지냈어요?','어서 와']};
  const cues=c.parseCaptionResponse(response([{id:2,text:'Come in'},{id:0,text:'안녕하세요'}]),input,'English',true);
  let calls=0;
  await c.reviewCaption(s,input,cues,async body=>{
    calls++;
    assert(!JSON.parse(body).contents[0].parts[1].text.includes('어서 와'));
    return response([{id:1,text:'How have you been?'},{id:0,text:'Hello'}]);
  });
  assert.equal(calls,1);
  assert.deepEqual(JSON.parse(JSON.stringify(cues)),[{id:0,text:'Hello'},{id:1,text:'How have you been?'},{id:2,text:'Come in'}]);
  await assert.rejects(c.reviewCaption(s,input,[cues[1],cues[2]],async()=>({ok:false})),/Missing/);
});
test('failed first key stays eligible and successful key starts the next clip',async()=>{
  const c=context(),used=[],out=[];
  const s=c.liveSession={keys:['one','two'],language:'English',source:'Japanese',mode:'track',memory:{},ui:{postMessage:m=>out.push(m)}};
  c.discoverModels=async()=>['fake'];
  c.httpError=r=>Object.assign(Error('access'),{status:r.status});
  c.modelFailure=e=>e;
  c.fetchTextWithTimeout=async(url,o)=>{
    used.push(o.headers['x-goog-api-key']);
    return used.length===1||used.length===3?{ok:false,status:429}:response([{id:0,text:'Wait!'}]);
  };
  for(let id=1;id<=2;id++)await c.translateCaptionWindow(s,{id,lines:['待って！']});
  assert.deepEqual(used,['one','two','two','one']);
  assert.equal(out.length,2);
});
test('slow catalog lookup has a 450 ms budget and cannot hold the first translation for 12 seconds',async()=>{
  const c=context();
  c.discoverModels=()=>new Promise(()=>{});
  let timeout;
  c.setTimeout=(fn,ms)=>{timeout=ms;fn();};
  const names=await c.captionModels18('key',{modelChecks:new Map()});
  assert.equal(timeout,450);
  assert.deepEqual(Array.from(names),['gemini-flash-latest','gemini-flash-lite-latest']);
});
test('two empty local windows produce a visible hint without silently switching mode',()=>{
  const c=context(),posted=[];
  const session={mode:'ahead',local:true,ui:{postMessage:m=>posted.push(m)}};
  for(let id=1;id<=2;id++)c.deliver18(session,{id},[]);
  assert.match(posted[1].hint,/Whisper/);
  c.deliver18(session,{id:3},[{start:1,end:2,text:'Hello'}]);
  assert(!posted[2].hint);
  assert(session.local);
});

test('cloud audio retries a timed-out model and requests a transcript without forwarding old dialogue',async()=>{
  const c=context(),sent=[],calls=[];
  const s=c.liveSession={keys:['k'],source:'Korean',language:'English',mode:'ahead',memory:{},context:'Previous speech',ui:{postMessage:m=>sent.push(m)}};
  c.discoverModels=async()=>['fake-one','fake-two'];
  c.modelFailure=e=>e;
  c.fetchTextWithTimeout=async(url,o)=>{
    calls.push(url);
    assert(!o.body.includes('Previous speech'));
    assert(JSON.parse(o.body).generationConfig.responseSchema.properties.cues.items.required.includes('source'));
    if(calls.length===1)throw Object.assign(Error('timeout'),{isTimeout:true});
    return response([{startMs:100,endMs:900,source:'안녕',text:'Hello'}]);
  };
  for(let id=1;id<=2;id++)await c.translateCaptionWindow(s,{id,duration:1,wav:'UklGRABC'});
  assert.equal(calls.length,3);
  assert.match(calls[2],/fake-two/);
  assert.equal(sent[0].cues[0].text,'Hello');
  assert.equal(sent[0].cues[0].source,undefined);
});
test('cloud speaker labels do not invoke Whisper or hold the translation open',async()=>{
  const c=context(),sent=[],jobs=[];
  const s=c.liveSession={keys:['k'],voices:true,mode:'ahead',source:'Japanese',language:'English',memory:{},ui:{postMessage:m=>sent.push(m)}};
  c.inferLocal=task=>{
    jobs.push(task.kind);
    return new Promise(()=>{});
  };
  c.discoverModels=async()=>['fake'];
  c.fetchTextWithTimeout=async()=>response([{startMs:0,endMs:900,text:'Good morning'}]);
  await c.translateCaptionWindow(s,{id:1,duration:1,wav:'UklGRABC'});
  assert.deepEqual(jobs,['voice']);
  assert.equal(sent[0].cues[0].text,'Good morning');
});
test('speaker matching abstains on ambiguous new voices and uses separation for moderate matches',()=>{
  const c=context(),centers=[];
  const unit=(a,b)=>[a,b,Math.sqrt(1-a*a-b*b),...Array(253).fill(0)];
  assert.equal(c.voiceNumber(centers,unit(1,0)),1);
  assert.equal(c.voiceNumber(centers,unit(0,1)),2);
  assert.equal(c.voiceNumber(centers,unit(.45,.1)),1);
  assert.equal(c.voiceNumber(centers,unit(.45,.4)),0);
  assert.equal(c.voiceNumber(centers,unit(.26,.1)),0);
  assert.equal(centers.length,2);
});

test('look-ahead removes a complete shared prefix only inside the overlap',()=>{
  const c=context(),last='The date is January 3rd.';
  const trim=(text,start)=>{const rows=[{text,start}];c.trimOverlap18(last,rows);return rows[0].text;};
  assert.equal(trim('January 3rd. Hakone Ekiden.',0),'Hakone Ekiden.');
  assert.equal(trim('January 3rd. Hakone Ekiden.',1.2),'January 3rd. Hakone Ekiden.');
  assert.equal(trim('January 3rd.',0),'January 3rd.');
  assert.equal(trim('January 2nd. Hakone Ekiden.',0),'January 2nd. Hakone Ekiden.');
});

test('voice windows use the earlier source time and reject conflicting transitions',()=>{
  const c=context(),s={voiceHistory:[
    {number:1,started:1000,ended:2600},{number:2,started:2650,ended:4300}
  ]};
  assert.equal(c.voiceAt18(s,1500),1);
  assert.equal(c.voiceAt18(s,2550),0);
  assert.equal(c.voiceAt18(s,3500),2);
  assert.equal(c.voiceAt18(s,5000),0);
  s.voiceHistory.push({number:0,started:3000,ended:4000});
  assert.equal(c.voiceAt18(s,3500),0);
});
test('local voice aliases and name fixes respect complete words, punctuation and literal replacements',()=>{
  const c=vm.createContext({});
  vm.runInContext(fs.readFileSync('src/v18/tools.js','utf8'),c);
  const rules='1 = 지민\n2 = Hana\nYu-na = Yuna\nYuna = Yu Na\nA.B = Jin\n3 = <bad>';
  assert.equal(c.captionNames18('[Voice 1] Yu-na! [Voice 2] A.B, AxB.',rules),'[지민] Yuna! [Hana] Jin, AxB.');
  assert.equal(c.captionNames18('[Voice 3] Yunae and Yuna.',rules),'[Voice 3] Yunae and Yu Na.');
  assert.equal(c.captionNames18('Ken, Kenji.','Ken = $1'),'$1, Kenji.');
  assert.equal(c.captionNames18('[Voice 2] Hello',''),'[Voice 2] Hello');
});
test('speaker memory is bounded and session-local',()=>{
  const c=context(),a=[],b=[],v=[1,...Array(255).fill(0)];
  for(let i=0;i<15;i++)assert.equal(c.voiceNumber(a,v),1);
  assert.equal(a.voiceBanks[0].length,5);
  assert.equal(b.length,0);
  assert.equal(c.voiceNumber(b,[0,1,...Array(254).fill(0)]),1);
});
test('bubble recovery always uses a bounded crop request, including on otherwise empty pages',()=>{
  const src=fs.readFileSync('dist/v18-worker.js','utf8');
  assert.match(src,/nearbyDialogue\(box,accepted\)\+note\|\|" Translate only the single visible bubble/);
  assert.match(src,/timeout:neighborText\?7000:lastError&&base64Image.length<600000\?14000:/);
});

test('one blended speaker vector cannot label two short replies as the same person',()=>{
  const c=context(),vector=[1,...Array(255).fill(0)];
  const cues=c.labelCues({},[{start:0,end:1.3},{start:1.3,end:2.5}],[{start:0,end:2.8,vector}]);
  assert(cues.every(c=>!c.voice));
});
test('temporary Look ahead outage tries advertised Lite fallback before full Flash and keeps spoken names',async()=>{
  const c=context(),sent=[],calls=[];
  const s=c.liveSession={keys:['k'],voices:true,source:'Korean',language:'English',mode:'ahead',memory:{},ui:{postMessage:m=>sent.push(m)}};
  c.inferLocal=async()=>({rows:[]});
  c.discoverModels=async()=>['gemini-3.5-flash-lite','gemini-3.8-flash'];
  c.modelLists.set('k',['gemini-3.1-flash-lite']);
  c.modelFailure=e=>e;
  c.fetchTextWithTimeout=async(url,o)=>{
    calls.push([url,o.timeout]);
    assert(o.body.includes('Keep spoken names'));
    if(calls.length===1)throw Object.assign(Error('timeout'),{isTimeout:true});
    return response([{startMs:0,endMs:900,source:'유나',text:'Yuna'}]);
  };
  await c.translateCaptionWindow(s,{id:1,duration:1,wav:'UklGRABC'});
  assert.equal(calls.length,2);
  assert.equal(calls[0][1],5500);
  assert.match(calls[1][0],/3\.1-flash-lite/);
  assert.equal(sent[0].cues[0].text,'Yuna');
});
