import * as ort from '../vendor/ai18/ort.webgpu.min.mjs';
const base=new URL('../vendor/ai18/',import.meta.url).href;
ort.env.wasm.wasmPaths=base;
ort.env.wasm.numThreads=1;
ort.env.wasm.proxy=false;
ort.env.logLevel='error';
let session,backend,whisper;
async function vision(kind,tensor,cpu=false){
  if(!session){
    const adapter=!cpu&&await self.navigator.gpu?.requestAdapter({powerPreference:'high-performance'}).catch(()=>null);
    backend=adapter&&!adapter.isFallbackAdapter&&!adapter.info?.isFallbackAdapter?'webgpu':'wasm';
    if(backend==='webgpu')ort.env.webgpu.adapter=adapter;
  }
  try{
    if(!session)session=await ort.InferenceSession.create(base+kind+'.onnx',{
      executionProviders:backend==='webgpu'?['webgpu','wasm']:['wasm'],graphOptimizationLevel:'all'
    });
    const out=await session.run({[session.inputNames[0]]:tensor});
    return out[session.outputNames[0]];
  }catch(e){
    if(backend!=='webgpu')throw e;
    await session?.release().catch(()=>{});
    session=null;
    return vision(kind,tensor,true);
  }
}
function bytesOf(data){
  if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(data);
  return Uint8Array.from(atob(data),c=>c.charCodeAt(0));
}
async function decode(encoded,paint){
  const bitmap=await createImageBitmap(new Blob([bytesOf(encoded)]));
  try{
    const ratio=Math.min(1,960/Math.max(bitmap.width,bitmap.height));
    const side=n=>paint?512:Math.max(32,Math.round(n*ratio/32)*32);
    const w=side(bitmap.width),h=side(bitmap.height);
    const ctx=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0,w,h);
    return {w,h,ctx,pixels:ctx.getImageData(0,0,w,h)};
  }finally{bitmap.close();}
}

// DBNet probability map -> connected text regions in image coordinates.
function textRegions(prob,w,h){
  const seen=new Uint8Array(w*h),fifo=new Int32Array(w*h),regions=[];
  function push(i,tail){
    if(!seen[i] && prob[i]>.3){seen[i]=1;fifo[tail++]=i;}
    return tail;
  }
  for(let i=0;i<seen.length;i++){
    if(!push(i,0))continue;
    let count=1,loX=w,loY=h,hiX=0,hiY=0,sum=0;
    for(let j=0;j<count;j++){
      const p=fifo[j],x=p%w,y=Math.floor(p/w);
      sum+=prob[p];
      loX=Math.min(loX,x);hiX=Math.max(hiX,x);
      loY=Math.min(loY,y);hiY=Math.max(hiY,y);
      if(x>0)count=push(p-1,count);
      if(x<w-1)count=push(p+1,count);
      if(y>0)count=push(p-w,count);
      if(y<h-1)count=push(p+w,count);
    }
    const confidence=sum/count;
    if(confidence<.60||count<18||hiX-loX<3||hiY-loY<3)continue;
    const pad=Math.max(2,Math.round(.62*Math.min(hiX-loX,hiY-loY)));
    const rel=(v,n)=>Math.round(1000*Math.max(0,Math.min(n,v))/n);
    regions.push({confidence,box:[rel(loY-pad,h),rel(loX-pad,w),rel(hiY+1+pad,h),rel(hiX+1+pad,w)]});
  }
  return regions.sort((a,b)=>b.confidence-a.confidence).slice(0,120);
}
async function detect(task){
  const {pixels,w,h}=await decode(task.image,false),n=w*h;
  const data=new Float32Array(n*3);
  for(let c=0;c<3;c++){
    const mean=[.485,.456,.406][c],scale=[.229,.224,.225][c];
    for(let i=0;i<n;i++)data[c*n+i]=(pixels.data[4*i+c]/255-mean)/scale;
  }
  const out=await vision('detect',new ort.Tensor('float32',data,[1,3,h,w]),task.cpu);
  if(out.data.length!==w*h)throw Error('Unexpected text probability map');
  return {regions:textRegions(out.data,w,h),backend};
}
async function paint(task){
  const {pixels,ctx,w,h}=await decode(task.image,true),n=w*h;
  const [top,left,bottom,right]=task.mask.map(v=>Math.round(v*w));
  if(!(top>=0&&left>=0&&bottom<=h&&right<=w&&bottom>top&&right>left))throw Error('Invalid mask');
  const data=new Float32Array(n*4);
  for(let i=0;i<n;i++){
    const x=i%w,y=Math.floor(i/w);
    if(x>=left&&x<right&&y>=top&&y<bottom)data[3*n+i]=1;
    else for(let c=0;c<3;c++)data[c*n+i]=pixels.data[i*4+c]/255;
  }
  const out=await vision('paint',new ort.Tensor('float32',data,[1,4,h,w]),task.cpu);
  if(out.data.length!==3*n)throw Error('Unexpected restoration output');
  for(let y=top;y<bottom;y++)for(let x=left;x<right;x++){
    const i=y*w+x;
    for(let c=0;c<3;c++){
      const v=out.data[c*n+i];
      if(!Number.isFinite(v))throw Error('Invalid restoration pixels');
      pixels.data[i*4+c]=Math.round(255*v);
    }
  }
  ctx.putImageData(pixels,0,0);
  const tile=new OffscreenCanvas(right-left,bottom-top);
  tile.getContext('2d').drawImage(ctx.canvas,-left,-top);
  const bytes=new Uint8Array(await (await tile.convertToBlob({type:'image/png'})).arrayBuffer());
  let raw='';
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return {png:btoa(raw),backend};
}

async function speech(task){
  if(task.kind==='gpuSpeech'&&(task.probe||task.prime))return (await import('./gpu18.mjs')).gpuSpeech(task);
  if(task.kind==='voice'&&task.prime)return (await import('./voices18.mjs')).prepareVoices();
  if(task.prime){await loadWhisper();return {backend:"wasm"};}
  const bytes=bytesOf(task.wav);
  if(bytes.byteLength<48 || bytes.byteLength>384044 || bytes.length%2)throw Error('Invalid PCM window');
  const data=new Int16Array(bytes.buffer,bytes.byteOffset+44,(bytes.byteLength-44)/2);
  const pcm=Float32Array.from(data,s=>s/32768);
  if(!data.some(s=>s!==0))return {cues:[],backend:'silence'};
  if(task.kind==='voice')return (await import('./voices18.mjs')).voiceWindows(pcm);
  if(task.kind==='gpuSpeech')return (await import('./gpu18.mjs')).gpuSpeech(task,pcm,transcribe);
  await loadWhisper();
  return transcribe(pcm,task.language);
}
async function loadWhisper(){
  if(!whisper){
    const {pipeline,env}=await import('../vendor/ai18/transformers.mjs');
    env.allowRemoteModels=false;
    env.allowLocalModels=true;
    env.localModelPath=base;
    env.useBrowserCache=false;
    env.backends.onnx.wasm.wasmPaths=base;
    env.backends.onnx.wasm.numThreads=1;
    whisper=await pipeline('automatic-speech-recognition','whisper',{device:'wasm',dtype:'q8',local_files_only:true});
  }
}
async function transcribe(pcm,language,recognize=whisper){
  const options={language:language==='Auto'?undefined:language.toLowerCase(),task:'transcribe',
    return_timestamps:true,max_new_tokens:140,do_sample:false};
  let result=await recognize(pcm,options);
  // Retry degenerate decoder loops locally. Do not turn a repeated token
  // into either a visible subtitle or a request for cloud translation.
  const loop=text=>/(.{1,8})\1{9,}/u.test(text.replace(/\s+/gu,''));
  if(loop(result.text)){
    result=await recognize(pcm,{...options,return_timestamps:false,no_repeat_ngram_size:5});
    if(loop(result.text))throw Error('Repetitive recognition result');
  }
  const duration=pcm.length/16000;
  const cues=(result.chunks||[]).map(c=>({
    start:Math.max(0,c.timestamp[0]??0),end:Math.min(duration,c.timestamp[1]??duration),text:c.text.trim()
  })).filter(c=>c.text && c.end>c.start);
  if(!cues.length && result.text.trim())cues.push({start:0,end:duration,text:result.text.trim()});
  return {cues,backend:'wasm'};
}

let queue=Promise.resolve();
self.onmessage=({data:{id,task}})=>{
  queue=queue.then(async()=>{
    try{
      const start=performance.now();
      const value=await ({detect,paint,speech,gpuSpeech:speech,voice:speech}[task.kind])(task);
      self.postMessage({id,value:{...value,ms:Math.round(performance.now()-start)}});
    }catch(e){self.postMessage({id,error:String(e.message).slice(0,350)});}
  });
};
