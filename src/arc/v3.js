// ARC 3. Cloud look-ahead only. The two requests cover different audio.
// Finalize in playback order so accents, repeated words, and saved timestamps
// are independent of HTTP response order.
function cancelPrefetch(s){
  for(const entry of s.ahead||[])entry.controller.abort();
  s.ahead=[];
}
async function prefetch(s,window){
  const queue=s.ahead??=[];
  if(queue.length>=2||!Number.isSafeInteger(window?.id)||window.lines||
     queue.some(entry=>entry.window.id===window.id)){
    return stopSubtitles(s,'Restart subtitles to reset the audio queue.');
  }
  const controller=new AbortController(),entry={window,controller};
  queue.push(entry);
  const signal=controller.signal,job={signal,keys:s.keys,modelChecks:new Map(),apiCalls:0};
  const current=()=>s===liveSession&&!signal.aborted&&queue===s.ahead;
  try{
    const body=JSON.parse(captionRequest(s,window));
    body.contents[0].parts[0].text+=' For short replies and cut-off speech use the surrounding dialogue. Leave unclear fragments out. Do not interpret fillers or acknowledgements as names. Acknowledgements can be very brief. Retain speaker turns. Listen for the first spoken sound after any initial silence.';
    const payload=JSON.stringify(body);
    if(s.voices)void inferLocal({kind:'voice',wav:window.wav},signal)
      .then(r=>{if(current())entry.rows=r.rows;}).catch(()=>{});
    entry.cues=await generate(job,payload,response=>parseCaptionResponse(response,window,s.language,true),{timeout:24000});
  }catch(e){
    if(!current())return;
    entry.error=e.attemptsExhausted||e.isSafetyBlock?e.message:'Cannot prepare this audio window. Try Live.';
    if(e.isSafetyBlock)return stopSubtitles(s,entry.error);
  }
  if(!current())return;
  try{
    while(current()&&(queue[0]?.cues||queue[0]?.error)){
      if(queue[0].error)return stopSubtitles(s,queue[0].error);
      const next=queue.shift(),lines=next.cues;
      trimOverlap18(s.lastAudioLine,lines);
      if(lines.length)s.lastAudioLine=lines.at(-1).text;
      else s.lastAudioLine='';
      if(s.memory?.id&&next.window.terms?.length)void rememberTerms(s.memory,next.window.terms).catch(()=>{});
      const labeled=next.rows?.length?labelCues(s,lines,next.rows):lines;
      deliver18(s,next.window,labeled);
    }
  }catch(e){
    if(current())stopSubtitles(s,e.attemptsExhausted||e.isSafetyBlock?e.message:'Cannot prepare this audio window. Try Live.');
  }
}

// Pair only independent missing boxes. Use the same validation and retry
// budget as ARC 2. All readers must finish before the bitmap is released.
async function parallelRepairs(job,result,repair){
  const missing=result.missing;
  for(let i=0;i<missing.length;i+=2){
    ensureActive(job);
    const pair=await Promise.allSettled(missing.slice(i,i+2).map(box=>repair(box)));
    ensureActive(job);
    for(const row of pair){
      if(row.status==='fulfilled'){
        result.translations.push(row.value);
        job.recovered++;
      }else{
        const e=row.reason;
        if(e?.isSafetyBlock)throw e;
        result.partial=true;
        if(e?.keysFailed||e?.rateLimited)job.keysError=e;
      }
    }
    if(job.keysError||job.pressure)break;
  }
}

// Merge only simultaneous, byte-identical panel requests in one document
// and one chapter run. No retained image data or cross-tab sharing.
const activePanels3=new Map();
async function singlePanel3(job,task){
  if(!job.run||job.cacheOnly||job.q.cropRect)return task();
  const key=JSON.stringify([job.owner,job.run,job.key,job.series?.revision,job.context]);
  const pending=activePanels3.get(key);
  if(pending){
    let output;
    try{output=await pending.request;}
    finally{
      ensureActive(job);
      if(pending.job.pressure)job.pressure=pending.job.pressure;
    }
    ensureActive(job);
    if(completeTile(output))return {...structuredClone(output),apiCalls:0,repeats:1,reusedSlices:0,cacheLookupMiss:false};
    if(job.pressure||output.rateLimited||output.keysFailed)return {...structuredClone(output),apiCalls:0};
  }
  const request=task();
  activePanels3.set(key,{request,job});
  try{return await request;}
  finally{if(activePanels3.get(key)?.request===request)activePanels3.delete(key);}
}

// Allow up to two slices to encode while earlier uploads are in flight.
// The actual encoder, network and decoded-pixel limits remain unchanged.
let sliceSlots3;
function pipelineSlots3(){
  const limit=Math.min(8,apiLimiter.getLimit()+2);
  if(!sliceSlots3)sliceSlots3=createSemaphore(limit);
  else if(sliceSlots3.getLimit()!==limit)sliceSlots3.setLimit(limit);
  return sliceSlots3;
}

async function cropDigest3(job,img,translations,boxes){
  return MangaCore.digest(new Blob([comicBody(job,img,''),JSON.stringify([translations,boxes])]));
}
async function resumeCrop3(job,img,saved){
  const {translations,partial,truncated,retry3}=saved,boxes=retry3?.boxes;
  if(!partial||truncated||!Array.isArray(translations)||!translations.length||
     !Array.isArray(boxes)||!boxes.length||boxes.length>4||
     !boxes.every(b=>Array.isArray(b)&&b.length===4&&b.every(n=>Number.isFinite(n)&&n>=0&&n<=1000)&&
       b[0]<b[2]&&b[1]<b[3]))return null;
  if(await cropDigest3(job,img,translations,boxes)!==retry3.hash)return null;
  ensureActive(job);
  job.progress({stage:'Repairing missing bubbles',calls:job.apiCalls});
  return {translations:structuredClone(translations),detectedLanguage:saved.detectedLanguage,
    model:saved.model,missing:boxes};
}
