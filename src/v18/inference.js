// Offscreen extension page. Workers never receive credentials or remote URLs.
const pools=new Map();
function infer18(task,id=crypto.randomUUID()){
  const {kind}=task;
  if(!['detect','paint','speech','gpuSpeech','voice'].includes(kind))return Promise.reject(Error('Unknown inference task'));
  let pool=pools.get(kind);
  if(!pool){
    pool={worker:new Worker('dist/ai18.mjs',{type:'module'}),waiting:new Map()};
    pools.set(kind,pool);
    const release=()=>{
      pool.worker.terminate();
      if(pools.get(kind)===pool)pools.delete(kind);
      clearTimeout(pool.idle);
      for(const cb of pool.waiting.values())cb({error:'Local model unavailable or timed out'});
      pool.waiting.clear();
    };
    pool.release=release;
    pool.worker.onerror=release;
    pool.worker.onmessage=({data})=>{
      const cb=pool.waiting.get(data.id);
      pool.waiting.delete(data.id);
      cb?.(data);
      if(!pool.waiting.size)pool.idle=setTimeout(release,kind==='gpuSpeech'?300000:90000);
    };
  }
  if(pool.waiting.size>=10)return Promise.reject(Error('Local model busy'));
  clearTimeout(pool.idle);
  return new Promise((resolve,reject)=>{
    const timeout=setTimeout(pool.release,kind==='paint'?90000:45000);
    pool.waiting.set(id,msg=>{
      clearTimeout(timeout);
      if(msg.error)reject(Error(msg.error));
      else resolve(msg.value);
    });
    pool.worker.postMessage({id,task});
  });
}
chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || sender.tab)return;
  if(message?.action==='cancelInference18'){
    const pool=pools.get(message.kind);
    const cancel=pool?.waiting.get(message.id);
    if(cancel){
      pool.waiting.delete(message.id);
      cancel({error:'Cancelled'});
      // A running inference is synchronous inside its worker. Stop that worker
      // only when no other tab or task needs it.
      if(!pool.waiting.size)pool.release();
    }
    return;
  }
  if(message?.action!=='infer18')return;
  infer18(message.task,message.id).then(value=>reply({value}),e=>reply({error:e.message}));
  return true;
});

function captionWav(frames) {
  const size=frames.reduce((n,f)=>n+f.byteLength,0);
  const bytes=new Uint8Array(44+size), view=new DataView(bytes.buffer);
  const label=(i,text)=>bytes.set(new TextEncoder().encode(text),i);
  label(0,'RIFF');view.setUint32(4,size+36,true);label(8,'WAVEfmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,16000,true);view.setUint32(28,32000,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);
  label(36,'data');view.setUint32(40,size,true);
  let offset=44,raw='';
  for(const frame of frames){bytes.set(new Uint8Array(frame),offset);offset+=frame.byteLength;}
  if(typeof bytes.toBase64==='function')return bytes.toBase64();
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(raw);
}


chrome.runtime.onMessage.addListener((message,sender,reply)=>{
  if(sender.id!==chrome.runtime.id || sender.tab || message?.action!=='listen18')return;
  capture18(message).then(()=>reply({success:true}),()=>reply({success:false}));
  return true;
});
async function capture18({id,streamId,cloud=false,voices=false}){
  const port=chrome.runtime.connect({name:(cloud?'stream18:':'listen18:')+id});
  let firstFrame=0,media,ctx,closed=false,epoch=0,frames=[],seq=0,quiet=0,matching=false;
  function close(){
    if(closed)return;
    closed=true;
    media?.getTracks().forEach(t=>t.stop());
    void ctx?.close();
    port.disconnect();
  }
  port.onDisconnect.addListener(close);
  port.onMessage.addListener(m=>{epoch=m.epoch;frames=[];quiet=0;firstFrame=0;});
  try{
    media=await navigator.mediaDevices.getUserMedia({
      audio:{mandatory:{chromeMediaSource:'tab',chromeMediaSourceId:streamId}},video:false});
    if(closed){media.getTracks().forEach(t=>t.stop());return;}
    media.getAudioTracks()[0].onended=close;
    ctx=new AudioContext();
    const audio=ctx.createMediaStreamSource(media);
    audio.connect(ctx.destination);
    await ctx.resume();
    await ctx.audioWorklet.addModule(cloud?'dist/live18-pcm.js':'dist/pcm.js');
    if(closed)return;
    const node=new AudioWorkletNode(ctx,'caption-pcm',{numberOfOutputs:0});
    node.onprocessorerror=close;
    node.port.onmessage=({data})=>{
      if(closed)return;
      if(cloud){
        const bytes=new Uint8Array(data);
        const encoded=bytes.toBase64?.()??btoa(String.fromCharCode(...bytes));
        const audible=new Int16Array(data).some(s=>Math.abs(s)>90);
        port.postMessage({epoch,data:encoded,audible});
        if(voices){
          if(audible||frames.length){
            if(!frames.length)firstFrame=Date.now()-20;
            frames.push(data);
          }
          quiet=audible?0:quiet+1;
          if(frames.length>=90||quiet>=12){
            if(frames.length>=60 && !matching){
              const clipEpoch=epoch,started=firstFrame,ended=Date.now()-quiet*20;
              matching=true;
              void infer18({kind:'voice',wav:captionWav(frames)}).then(result=>{
                if(!closed && clipEpoch===epoch && result.rows?.length===1)
                  port.postMessage({epoch,started,ended,voice:result.rows[0].vector});
              }).catch(()=>{}).finally(()=>{matching=false;});
            }
            // Do not discard a whole speech window if the voice worker is busy.
            if(matching && quiet<12 && frames.length>=90){
              frames=frames.slice(-15);
              firstFrame=Date.now()-300;
            }else frames=[];
            quiet=0;
          }
        }
        return;
      }
      frames.push(data);
      quiet=new Int16Array(data).some(s=>Math.abs(s)>90)?0:quiet+1;
      if(frames.length>=50||(frames.length>=24&&quiet>=3)){
        port.postMessage({epoch,id:++seq,duration:frames.length/10,wav:captionWav(frames)});
        frames=[];quiet=0;
      }
    };
    audio.connect(node);
  }catch(e){close();throw e;}
}
