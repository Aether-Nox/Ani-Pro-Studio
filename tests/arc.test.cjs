'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const source=name=>fs.readFileSync('src/arc/'+name+'.js','utf8');

async function capture(){
  let listener,message,disconnect,node,stopped=0,clock=0;
  const sockets=[],reports=[];
  class Socket{
    static OPEN=1;
    readyState=1;
    bufferedAmount=0;
    sent=[];
    constructor(url){assert(url.endsWith('access_token=once%2F1'));sockets.push(this);}
    send(data){this.sent.push(JSON.parse(data));}
    close(){this.readyState=3;}
    receive(obj){this.onmessage({data:JSON.stringify(obj)});}
  }
  const port={
    onMessage:{addListener:f=>message=f},onDisconnect:{addListener:f=>disconnect=f},
    postMessage:m=>reports.push(m),disconnect:()=>{}
  };
  const media={getTracks:()=>[{stop(){stopped++;}}],getAudioTracks:()=>[{}]};
  const runtime={id:'extension',onMessage:{addListener:f=>listener=f},connect:()=>port};
  const context={
    chrome:{runtime},WebSocket:Socket,performance:{now:()=>clock},navigator:{mediaDevices:{getUserMedia:async()=>media}},
    AudioContext:class{
      audioWorklet={addModule:async()=>{}};
      createMediaStreamSource(){return {connect(){}};}
      resume(){}close(){}
    },
    AudioWorkletNode:class{constructor(){node=this;this.port={};}disconnect(){}},
    btoa,setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){}
  };
  vm.runInNewContext(source('audio'),context);
  const m={action:'arcListen',id:'session',streamId:'tab'};
  assert.equal(listener(m,{id:runtime.id,tab:{id:1}},()=>assert.fail()),undefined);
  assert.equal(listener(m,{id:'foreign'},()=>assert.fail()),undefined);
  assert((await new Promise(reply=>listener(m,{id:runtime.id},reply))).success);
  const open=(epoch=0,attempt=1)=>{
    message({epoch,attempt,token:'once/1',setup:{model:'mock'}});
    const socket=sockets.at(-1);
    socket.onopen();
    socket.receive({setupComplete:{}});
    return socket;
  };
  const frame=(n=0,len=640)=>node.port.onmessage({data:new Uint8Array(len).fill(n).buffer});
  return {reports,frame,open,message,disconnect,stopped:()=>stopped,advance:t=>clock+=t};
}

test('ARC cloud audio stays off runtime ports, drops stale frames and bounds backpressure',async()=>{
  const c=await capture();
  c.frame(1);
  c.advance(1300);
  const ws=c.open();
  assert.equal(ws.sent.length,1);
  c.frame(7,4);
  assert.equal(ws.sent.length,1);
  ws.bufferedAmount=40000;
  for(let i=0;i<80;i++)c.frame(i);
  ws.bufferedAmount=0;c.frame(80);
  assert.equal(ws.sent.length,61);
  assert.equal(atob(ws.sent[1].realtimeInput.audio.data).charCodeAt(0),21);
  assert.equal(ws.sent.at(-1).realtimeInput.audio.mimeType,'audio/pcm;rate=16000');
  assert.equal(c.reports.length,1);
  assert.equal(c.reports[0].ready,true);
  assert(!JSON.stringify(c.reports).includes('once'));
  c.disconnect();
  assert.equal(c.stopped(),1);
  assert.equal(ws.readyState,3);
});

test('ARC seek invalidates queued sound, stale socket callbacks and duplicate reconnect errors',async()=>{
  const c=await capture(),ws=c.open();
  ws.bufferedAmount=36000;
  c.frame(2);
  c.message({reset:true,epoch:1});
  const next=c.open(1,2);
  assert.equal(next.sent.length,1);
  ws.receive({serverContent:{outputTranscription:{text:'stale'}}});
  ws.onclose();
  next.receive({serverContent:{outputTranscription:{text:'fresh',finished:true}}});
  assert.equal(c.reports.at(-1).text,'fresh');
  assert.equal(c.reports.at(-1).epoch,1);
  next.onerror();next.onclose();
  assert.equal(c.reports.filter(m=>m.failed).length,1);
  assert(!JSON.stringify(c.reports).includes('stale'));
  c.disconnect();
});

test('ARC abort during authorization discards the grant before connecting',async()=>{
  let resolve;
  const s={keys:['fake'],epoch:0,attempt:0,index:0,audio:{postMessage:()=>assert.fail('leaked grant')}};
  const context={chrome:{runtime:{onConnect:{addListener(){}}}},AbortController,base:'',liveSession:s,
    fetchTextWithTimeout:()=>new Promise(done=>resolve=done)};
  vm.runInNewContext(source('captions'),context);
  const result=context.authorize(s);
  s.grant.abort();context.liveSession=null;
  resolve({ok:true,text:JSON.stringify({name:'once/1'})});
  await result;
  assert.equal(s.pending,null);
});

test('ARC classifies provider throttling separately and redacts provider account details',()=>{
  const c={exhaustedError:()=>({keysFailed:true})};
  vm.runInNewContext(source('requests'),c);
  const rate=c.rateInfo({headers:new Headers({'Retry-After':'3'}),text:JSON.stringify({error:{
    message:'private project abc requests per minute',details:[{retryDelay:'4.25s'}]}})});
  assert.equal(rate.waitMs,4250);
  const err=c.failure([{status:403},{status:429,rate}]);
  assert.equal(err.keysFailed,false);
  assert.equal(err.rateLimited,true);
  assert.equal(err.daily,false);
  assert.match(err.message,/requests\/min/);
  assert.doesNotMatch(err.message,/abc/);
  assert.equal(c.failure([{status:401},{status:403}]).keysFailed,true);
  assert.equal(c.failure([{status:401},{status:503}]).keysFailed,false);
  assert.equal(c.failure([{status:429,rate:c.rateInfo({text:'{"error":{"message":"requests per day"}}'})}]).daily,true);
  assert.equal(c.rateInfo({text:'<html>'}).waitMs,0);
});

test('ARC 503 rotates to another lease and bounds slow fallback', async()=>{
  const sent=[],released=[];
  const c={
    dynamicKeys:{gemini:['keyA','keyB']},vaultBusy:false,modelLists:new Map(),ensureActive(){},
    acquireMangaKey:(keys,n,tried)=>{const k=keys.find(x=>!tried.has(x));tried.add(k);return k;},
    releaseMangaKey:k=>released.push(k),isThinkingConfigError:()=>false,httpError:r=>r,
    fetchTextWithTimeout:async(url,opt)=>{
      sent.push([opt.headers['x-goog-api-key'],opt.timeout]);
      return sent.length===1?{ok:false,status:503}:{ok:true,status:200};
    }
  };
  vm.runInNewContext(source('requests'),c);
  const job={apiCalls:0,q:{},keys:c.dynamicKeys.gemini};
  assert.equal(await c.generate(job,'{}',()=>17,{timeout:45000}),17);
  assert.deepEqual(sent,[['keyA',45000],['keyB',15000]]);
  assert.deepEqual(released,job.keys);
  assert.equal(job.counts.fallback,1);
});

test('ARC does not immediately retry a daily limit or a long provider wait',async()=>{
  for(const limit of [{daily:true},{waitMs:180000}]){
    const img={dataset:{translated:'queued'},removeAttribute(){delete this.dataset.translated;}};
    const c={images:[img],nextIndex:0,CONCURRENT_PANELS:1,live:()=>true,keysFailed:false,
      logToHUD(){},cacheOnly:false,numbering:new Map([[img,1]]),apiCalls:6,updateChapter(){},
      disableAutoScrollWatcher(){},document:{getElementById(){return null;}}};
    vm.runInNewContext(source('queue'),c);
    let attempts=0;
    c.worker=async()=>{assert.equal(++attempts,1);c.observeArc({rateLimited:true,rateErrors:6,...limit},img,'src');};
    await c.runArc();
    assert.equal(vm.runInNewContext('arcPaused',c),true);
    assert.equal(img.dataset.translated,undefined);
  }
});

test('ARC requires matching evidence before assigning an extra speaker',()=>{
  const c={chrome:{runtime:{onConnect:{addListener(){}}}},
    voiceNumber(centers,v){centers.push(v);return centers.length;}};
  vm.runInNewContext(source('captions'),c);
  const s={centers:[[1,0,0],[0,1,0]]},voice=[0,0,1];
  assert.equal(c.matchLiveVoice(s,{voice,started:0,ended:1800}),0);
  assert.equal(c.matchLiveVoice(s,{voice,started:1500,ended:3200}),0);
  assert.equal(c.matchLiveVoice(s,{voice,started:3300,ended:4600}),3);
  assert.equal(s.centers.length,3);
});

test('ARC honors a minute-long Retry-After once and Stop cancels the wait',async()=>{
  for(const cancel of [false,true]){
    let now=0,active=true,sends=0;
    const img={dataset:{},isConnected:true,removeAttribute(){}};
    const c={images:[img],nextIndex:0,CONCURRENT_PANELS:1,live:()=>active,keysFailed:false,
      Date:{now:()=>now},setTimeout:(f,ms)=>{now+=ms;if(cancel)active=false;f();},isPaused:false,
      logToHUD(){},cacheOnly:false,numbering:new Map([[img,1]]),apiCalls:6,updateChapter(){},getRealImageSrc:()=>'src'};
    vm.runInNewContext(source('queue'),c);
    c.worker=async(lane,retry)=>{
      sends++;
      if(!retry){
        c.nextIndex++;
        c.observeArc({rateLimited:true,rateErrors:6,waitMs:57000},img,'src');
      }else{
        assert(now>=57000);
        c.observeArc({apiCalls:1},img,'src');
      }
    };
    await c.runArc();
    assert.equal(sends,cancel?1:2);
  }
});
