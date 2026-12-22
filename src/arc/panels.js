// Tile workers pull from one cursor. Geometry is immutable while workers run.
// Never hold a network lease during encoding, review, or a checkpoint transaction.
function layout(bitmap,q,boost){
  const {width:w,height:h}=bitmap,c=q.cropRect;
  const sx=c?Math.min(w-1,Math.round(w*c.x)):0,sy=c?Math.min(h-1,Math.round(h*c.y)):0;
  const sw=c?Math.max(1,Math.min(w-sx,Math.round(w*c.w))):w;
  const sh=c?Math.max(1,Math.min(h-sy,Math.round(h*c.h))):h;
  let tiles=[{sx,sy,sw,sh,relX:0,relY:0}];
  if(!c){
    const vertical=sh>1800&&sh>sw*2.2,wide=sw>1800&&sw>sh*2.2;
    if(q.enableSlicing&&(vertical||wide)){
      const compact=vertical&&!q.highDetail;
      const grid=buildSliceJobs(sx,sy,sw,sh,vertical,bitmap,compact);
      tiles=compact?balanceStrip(bitmap,smartStrip(bitmap,grid),findCleanHorizontalCutY,boost):grid;
    }else if(q.highDetail&&sw>=1600&&sh>=2100)tiles=MangaCore.detailTiles(sx,sy,sw,sh);
  }
  if(!tiles.length||tiles.length>32)throw Error('Try a smaller region. ARC supports up to 32 slices per panel.');
  return {sx,sy,sw,sh,tiles};
}
async function tileWork(job,b,t,saved){
  const {sx,sy,sw,sh}=t,lang=job.q.targetLang;
  if(!job.q.cropRect&&uniformBounds(b,sx,sy,sw,sh)?.blank){
    job.skipped++;
    return {translations:[],confirmedEmpty:true,detectedLanguage:'None'};
  }
  const img=await bitmapSliceToBase64(b,sx,sy,sw,sh,!!job.q.cropRect,0,job.boost&&sw<=1000&&sh<=3328&&sh>2800?3328:0);
  ensureActive(job);
  const scan=job.deepScan&&!job.q.cropRect?scanTile(img,job):null;
  const resume=job.v3&&saved?.retry3&&!job.q.cropRect?await resumeCrop3(job,img,saved):null;
  const result=resume||(job.run&&!job.q.cropRect?await sameTile(job,img,(job.v3?'arc3-':'arc1-')+job.q.api,lang,()=>readComic(job,img)):await readComic(job,img));
  const remaining=job.v3&&!job.q.cropRect&&!result.partial&&!result.truncated&&result.missing?.length
    ?new Set(result.missing):null;
  async function repair(box,note=''){
    ensureActive(job);
    const r=bubbleCrop(box,sw,sh);
    const crop=await bitmapSliceToBase64(b,sx+r.sx,sy+r.sy,r.sw,r.sh,true,0);
    const fixed=await readComic(job,crop,'Read only this single bubble. '+note+nearbyDialogue(box,result.translations),'',note?'review':'repair');
    if(!note)remaining?.delete(box);
    return {...fixed,box_2d:box};
  }
  if(job.v3&&result.missing?.length>1){
    await parallelRepairs(job,result,repair);
  }else for(const box of result.missing||[]){
    try{result.translations.push(await repair(box));job.recovered++;}
    catch(e){
      ensureActive(job);
      if(e.isSafetyBlock)throw e;
      result.partial=true;
      if(e.keysFailed||e.rateLimited){job.keysError=e;break;}
    }
  }
  if(!result.partial&&!result.truncated&&!job.q.cropRect)
    await reviewTile(result,job,scan||(!result.translations.length?scanTile(img,job):null),repair,lang);
  if(!result.translations.length&&result.emptyEvidence){
    const second=await readComic(job,img,'',result.model,'emptyCheck');
    if(second.emptyEvidence&&second.model!==result.model)result.confirmedEmpty=true;
    else if(second.translations.length&&!second.missing?.length)Object.assign(result,second);
    else throw Error('Could not verify an empty image.');
  }
  if(result.terms&&job.series.id){
    const lines=result.translations;
    job.learned.push(...supportedTerms(result.terms,lines.map(t=>t.original_text).join('\n'),lines.map(t=>t.translated).join('\n')));
  }
  if(remaining?.size&&result.partial&&result.translations.length){
    // Only persist validated text and geometry. Verify the exact current prompt
    // and encoded image again on resume, including memory and visual guidance.
    result.retry3={boxes:[...remaining],hash:await cropDigest3(job,img,result.translations,[...remaining])};
  }
  delete result.missing;
  delete result.terms;
  return result;
}

async function pipeline(job,bitmap,restore){
  const {tiles,sx,sy,sw,sh}=layout(bitmap,job.q,job.boost),total=tiles.length;
  const results=new Array(total),errors=[],writes=new Set();
  const slots=job.v3?pipelineSlots3():sliceLimiter;
  let cursor=0,done=0,halt;
  let last=-Infinity;
  const report=()=>{
    if(job.cacheOnly)return;
    const update={stage:'Translating',done,total,calls:job.apiCalls};
    if(done&&done<total&&performance.now()-last>=250){
      const boxes=results.flatMap((r,i)=>mapSliceBoxes(tiles[i],r,sw,sh));
      if(boxes.length){
        update.preview=deduplicateTranslations(boxes,results.find(Boolean).detectedLanguage);
        last=performance.now();
      }
    }
    job.progress(update);
  };
  report();
  async function pull(){
    while(cursor<total&&!halt&&(!job.pressure||job.cacheOnly)){
      ensureActive(job);
      const idx=cursor++,tile=tiles[idx];
      const id=job.key+':tile:'+[tile.sx,tile.sy,tile.sw,tile.sh].join(',');
      try{
        const saved=restore?await MangaCore.checkpointGet(id):null;
        if(completeTile(saved)){
          results[idx]=saved;job.reusedSlices++;
        }else if(!job.cacheOnly){
          const r=await slots.run(()=>{
            ensureActive(job);
            if(halt)throw halt;
            if(job.v3&&job.pressure)throw job.pressure;
            return tileWork(job,bitmap,tile,saved);
          },job.v3&&idx===0);
          ensureActive(job);
          results[idx]=r;
          if((total>1&&completeTile(r))||(job.v3&&r.retry3)){
            // Let the next slice start while IndexedDB commits this one.
            const write=MangaCore.checkpointPut(id,{...r,__pageUrl:job.pageUrl})
              .catch(()=>{job.storageWarning=true;}).finally(()=>writes.delete(write));
            writes.add(write);
          }
        }
        if(completeTile(results[idx]))done++;
        report();
      }catch(e){
        errors.push(e);
        if(e.isSafetyBlock||(!halt&&(e.keysFailed||e.rateLimited||job.signal.aborted)))halt=e;
      }
    }
  }
  await Promise.allSettled(Array.from({length:Math.min(total,job.v3?slots.getLimit():apiLimiter.getLimit())},pull));
  await Promise.allSettled(writes);
  ensureActive(job);
  if(halt?.isSafetyBlock)throw halt;
  halt??=job.keysError||job.pressure;
  if(!results.some(Boolean)){
    if(job.cacheOnly)return {cacheMiss:true};
    throw halt||errors[0]||Error('No slices returned.');
  }
  const failedSlices=[],boxes=[];
  let detectedLanguage='Unknown',truncated=false;
  for(let i=0;i<total;i++){
    const r=results[i];
    if(!completeTile(r))failedSlices.push(i+1);
    if(!r)continue;
    if(r.translations.length)detectedLanguage=r.detectedLanguage;
    boxes.push(...mapSliceBoxes(tiles[i],r,sw,sh));
    truncated||=!!r.truncated;
  }
  const merged=deduplicateTranslations(boxes,detectedLanguage);
  truncated||=!!merged.truncated||merged.length>MAX_BOXES_PER_IMAGE;
  const translations=annotateSurfaces(merged.slice(0,MAX_BOXES_PER_IMAGE),bitmap,sx,sy,sw,sh);
  const empty=!translations.length,confirmedEmpty=empty&&results.filter(r=>r?.confirmedEmpty).length===total;
  const partial=!!failedSlices.length||truncated||(empty&&!confirmedEmpty);
  return {translations,detectedLanguage,partial,truncated,totalSlices:total,failedSlices,keysFailed:!!halt?.keysFailed,
    isEmpty:empty,confirmedEmpty,unconfirmedEmpty:empty&&!confirmedEmpty,
    warning:partial?'Retry incomplete slices '+failedSlices.join(', ')+(truncated?' · output limit reached':''):job.storageWarning?'Some checkpoints could not be saved.':null};
}
async function processPanel(job,request,sender){
  const q=job.q=validateTranslationRequest(request);
  if(request.recoverBubble&&!q.cropRect)throw Error('Missing bubble crop.');
  if(!q.base64Data)await authorizeImage(q.imageUrl,sender);
  await ensureKeysLoaded();
  return imageLimiter.run(async()=>{
    ensureActive(job);
    job.progress({stage:'Loading image'});
    const [blob,series,prefs]=await Promise.all([acquireBlob(q.imageUrl,q.base64Data,job,sender),getMemory(request.series,q.targetLang),
      chrome.storage.local.get('glossaryEnabledV18'),wasmReady]);
    ensureActive(job);
    const [digest,terms]=await Promise.all([MangaCore.digest(blob),prefs.glossaryEnabledV18?MangaCore.studioList('glossary',80):[]]);
    job.series=series;
    const contextId=(job.v3?'arc3:':'arc:')+series.id+':'+job.owner+':'+q.targetLang;
    const contextual=request.useContext&&!q.cropRect;
    job.context=contextual?contexts.get(contextId)||'':'';
    if(terms.length)job.context+='\nPreferred terms '+JSON.stringify(terms.map(({value:v})=>[v.original,v.translation])).slice(0,8000);
    job.boost=request.boost!==false&&!q.highDetail;
    const profile=JSON.stringify([job.v3?'ARC3':'ARC1',job.context,series.id,series.pinned,series.cast,job.deepScan,job.boost]);
    if(series.id)job.context+=memoryPrompt(series);
    const key=job.key=await panelCacheKey(digest,q,job.pageUrl,profile);
    const hit=request.recoverBubble?null:await safeCacheGet(key,true);
    ensureActive(job);
    if(hit){
      if(contextual)updateContext(contextId,hit);
      void MangaCore.studioMetric({cacheHits:1}).catch(()=>{});
      return {...hit,cacheKey:key,apiCalls:0};
    }
    const translate=async()=>{
      const restore=await MangaCore.checkpointHasPrefix(key+':tile:');
      if(job.cacheOnly){
        const partial=await MangaCore.checkpointGet(key+':partial');
        if(job.v3&&restore&&partial&&partial.totalSlices===1)return {...partial,cacheKey:key,fromCache:true,apiCalls:0};
        if(!restore)return partial?{...partial,cacheKey:key,fromCache:true,apiCalls:0}:{cacheMiss:true,apiCalls:0};
      }else{
        job.keys=await translationKeys();
        job.cacheLookupMiss=true;
        void MangaCore.studioMetric({cacheMisses:1}).catch(()=>{});
      }
      const dim=await probeBlobDimensions(blob);
      if(!dim||dim.width>MAX_IMAGE_DIMENSION||dim.height>MAX_IMAGE_DIMENSION||dim.width*dim.height>MAX_IMAGE_PIXELS)
        throw Error('Image dimensions unsupported or exceed safety limits.');
      const release=await reserveDecoded(dim.width*dim.height*4,job);
      let bitmap,result;
      try{
        ensureActive(job);
        bitmap=await loadBitmap(q.imageUrl,null,blob,job);
        result=await pipeline(job,bitmap,restore);
      }finally{bitmap?.close();release();}
      ensureActive(job);
      if(result.cacheMiss)return {cacheMiss:true,apiCalls:0};
      reportQuality(result,job);
      if(!job.cacheOnly){
        if(completeTile(result)){
          if(job.learned.length)await rememberTerms(series,job.learned).catch(()=>{result.memoryError=true;});
          if(await safeCacheSet(key,result,job.pageUrl))await MangaCore.checkpointDeletePrefix(key+':').catch(()=>{});
          else result.warning='Translation ready. The cache could not be saved.';
        }else if(result.translations.length)await MangaCore.checkpointPut(key+':partial',{...result,__pageUrl:job.pageUrl})
          .catch(()=>{result.warning+=' Checkpoint write failed.';});
        void MangaCore.studioMetric({panels:result.partial?0:1,partialPanels:+result.partial,reusedSlices:job.reusedSlices,
          elapsedMs:Date.now()-job.start,processed:1}).catch(()=>{});
      }
      if(contextual)updateContext(contextId,result);
      return {...result,cacheKey:key,apiCalls:job.apiCalls,reusedSlices:job.reusedSlices,repeats:job.repeats||0,
        skipped:job.skipped,recovered:job.recovered,fromCache:job.cacheOnly,cacheLookupMiss:job.cacheLookupMiss};
    };
    return job.v3?singlePanel3(job,translate):translate();
  });
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
  if(msg?.action!=='mpArc'||msg.data?.action!=='translateImage')return;
  const id=crypto.randomUUID(),who=owner(sender),r=msg.data;
  if(sender.id!==chrome.runtime.id||!sender.tab?.id||(!/^https?:\/\//.test(sender.url)&&sender.url!==chrome.runtime.getURL('reader18.html'))||jobs.size>=16||
    [...jobs.values()].filter(j=>j.owner===who&&!j.controller.signal.aborted).length>=MAX_PARALLEL_PANELS){
    reply({error:'ARC queue busy or invalid sender.'});return false;
  }
  const controller=new AbortController();
  jobs.set(id,{owner:who,tabId:sender.tab.id,controller});
  let sequence=0;
  const job={v3:r.arc3===true,start:Date.now(),signal:controller.signal,owner:who,pageUrl:sender.url,apiCalls:0,skipped:0,recovered:0,reusedSlices:0,
    cacheOnly:!!r.cacheOnly,deepScan:r.deepScan===true,learned:[],modelChecks:new Map(),run:typeof r.gpuRun==='string'?r.gpuRun.slice(0,80):'',
    progress(update){
      if(!controller.signal.aborted&&sender.documentId&&/^[a-f0-9]{32}$/.test(r.progressId))
        void chrome.tabs.sendMessage(sender.tab.id,{action:'panelProgress',progressId:r.progressId,sequence:++sequence,...update},{documentId:sender.documentId}).catch(()=>{});
    }};
  function finish(result){
    const rate=job.safetyBlocked?null:job.pressure;
    reply({...result,counts:job.counts||{},rateErrors:job.rateErrors||0,
      ...(rate&&!controller.signal.aborted&&(result.error||result.partial)?{
        rateLimited:true,waitMs:rate.waitMs,daily:rate.daily,keysFailed:false,warning:rate.message
      }:{})});
  }
  processPanel(job,r,sender).then(finish,e=>{
    job.safetyBlocked=!!e.isSafetyBlock;
    void MangaCore.studioMetric({failures:1}).catch(()=>{});
    finish({error:controller.signal.aborted?'Translation cancelled.':String(e.message||'ARC translation failed.').slice(0,400),
      keysFailed:!!e.keysFailed&&!controller.signal.aborted,apiCalls:job.apiCalls,reusedSlices:job.reusedSlices,cacheLookupMiss:job.cacheLookupMiss});
  }).finally(()=>{
    jobs.delete(id);
    if(job.apiCalls)void MangaCore.studioMetric({apiCalls:job.apiCalls,apiObserved:job.apiCalls,apiLatencyMs:job.latency||0,
      apiResponses:job.responses||0,apiHttpSuccess:job.success||0,quotaErrors:job.rateErrors||0,
      apiNetworkErrors:controller.signal.aborted?0:job.apiCalls-(job.responses||0)}).catch(()=>{});
  });
  return true;
});
