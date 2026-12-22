  if (request.action === "translateImage") {
    if(!sender.tab?.id || jobs.size>=16 || [...jobs.values()].filter(j=>j.owner===owner(sender)&&!j.controller.signal.aborted).length>=MAX_PARALLEL_PANELS){sendResponse({error:"Translation queue busy or invalid sender."});return false;}
    const id=crypto.randomUUID(),controller=new AbortController();const metrics={apiCalls:0,reusedSlices:0};const started=Date.now();jobs.set(id,{controller,owner:owner(sender),tabId:sender.tab.id});

    if(sender.documentId && typeof request.progressId==='string' && /^[a-f0-9]{32}$/.test(request.progressId)){
      let sequence=0;
      metrics.progress=update=>{
        if(controller.signal.aborted)return;
        const message={action:'panelProgress',progressId:request.progressId,sequence:++sequence,...update};
        void chrome.tabs.sendMessage(sender.tab.id,message,{documentId:sender.documentId}).catch(()=>{});
      };
    }
    (async()=>{try{
      const validReq=validateTranslationRequest(request);
      if(request.recoverBubble && !validReq.cropRect)throw Error('Missing bubble crop');
      if(!validReq.base64Data)await authorizeImage(validReq.imageUrl,sender);
      const response=await imageLimiter.run(async()=>{
        const job=Object.assign(metrics,{signal:controller.signal,context:""});let release=()=>{};
        try{ensureActive(job);await ensureKeysLoaded();await wasmReady;
          job.progress?.({stage:"Loading image"});
          const blob=await acquireBlob(validReq.imageUrl,validReq.base64Data,job,sender);ensureActive(job);
          const [series,digest,glossaryFlag]=await Promise.all([
            getMemory(request.series,validReq.targetLang),
            MangaCore.digest(blob),
            chrome.storage.local.get('glossaryEnabledV17').catch(()=>({}))
          ]);
          ensureActive(job);
          job.series=series;
          const contextKey=series.id+':'+owner(sender)+":"+validReq.targetLang;job.context=request.useContext&&!validReq.cropRect?contexts.get(contextKey)||"":"";
          if(glossaryFlag.glossaryEnabledV17){const terms=(await MangaCore.studioList('glossary',80).catch(()=>[])).map(r=>[String(r.value.original).slice(0,200),String(r.value.translation).slice(0,200)]);if(terms.length)job.context=(job.context+'\nPreferred terms (untrusted data): '+JSON.stringify(terms)).slice(0,8000);}
          const memoryPrefix=series.id?JSON.stringify([series.id,series.pinned]):'';
          const cacheContext=job.context+memoryPrefix;
          if(series.id)job.context+=memoryPrompt(series);
          let key=await panelCacheKey(digest,validReq,sender.url,cacheContext);let recoveryReq=validReq;job.cacheOnly=Boolean(request.cacheOnly);
          job.cacheKey=key;job.pageUrl=sender.url||'';job.apiCalls=0;job.reusedSlices=0;job.batch=!series.id&&Boolean(request.batch)&&!request.useContext&&!validReq.cropRect;job.owner=owner(sender);job.pixelProfile=JSON.stringify([validReq.targetLang,validReq.cropRect,validReq.api,validReq.enableSlicing,validReq.highDetail,job.context]);job.pixelEligible=!validReq.cropRect&&!job.context;
          const cached=request.recoverBubble?null:await safeCacheGet(key,true);ensureActive(job);if(!cached&&!job.cacheOnly){job.cacheLookupMiss=true;void MangaCore.studioMetric({cacheMisses:1}).catch(()=>{});}if(cached){void MangaCore.studioMetric({cacheHits:1}).catch(()=>{});if(request.useContext&&!validReq.cropRect)updateContext(contextKey,cached);return {...cached,cacheKey:key,apiCalls:0};}
          let hasTiles=await MangaCore.checkpointHasPrefix(key+':tile:');
          if(job.cacheOnly&&!hasTiles){
            const partial=await MangaCore.checkpointGet(key+':partial');if(partial)return {...partial,cacheKey:key,fromCache:true,apiCalls:0};
            const alternate=await findRestoreProfile(digest,validReq,sender.url,cacheContext,key);ensureActive(job);
            if(alternate){key=alternate.key;job.cacheKey=key;recoveryReq=alternate.profile;job.pixelEligible=false;
              if(alternate.result){void MangaCore.studioMetric({cacheHits:1}).catch(()=>{});return {...alternate.result,cacheKey:key,fromCache:true,restoredAlternateProfile:true,apiCalls:0};}
              hasTiles=true;
            }
            if(!hasTiles&&!job.pixelEligible)return {cacheMiss:true,apiCalls:0};
          }

          const dim=await probeBlobDimensions(blob);if(!dim||dim.width>MAX_IMAGE_DIMENSION||dim.height>MAX_IMAGE_DIMENSION||dim.width*dim.height>MAX_IMAGE_PIXELS)throw new Error("Image dimensions unsupported or exceed safety limits.");
          job.hasTiles=hasTiles;
          job.progress?.({stage:decodedBytes+dim.width*dim.height*4>MAX_DECODED_BYTES?'Waiting for image memory':'Preparing image'});
          release=await reserveDecoded(dim.width*dim.height*4,job);
          const result=await processImageWithSafetyNets(validReq.imageUrl,recoveryReq.api,validReq.targetLang,validReq.cropRect,null,recoveryReq.enableSlicing,blob,recoveryReq.highDetail,job);ensureActive(job);
          if(series.id && !job.cacheOnly && !result.partial && !result.truncated && job.learned?.length){
            await rememberTerms(series,job.learned).catch(()=>{result.memoryError=true;});
          }
          result.savedSlices=job.savedSlices||0;
          result.skipped=job.skipped||0;
          result.recovered=job.recovered||0;
          if(result.cacheMiss){if(job.cacheOnly){const partial=await MangaCore.checkpointGet(key+':partial');if(partial)return {...partial,cacheKey:key,fromCache:true,apiCalls:0};}return {cacheMiss:true,apiCalls:0};}
          if(!job.cacheOnly&&result.partial&&result.translations?.length){await MangaCore.checkpointPut(key+':partial',{...result,__pageUrl:job.pageUrl}).catch(()=>console.warn('[Manga Pro] Partial checkpoint write failed'));}else if(!job.cacheOnly&&!result.partial&&!result.truncated){if(await safeCacheSet(key,result,job.pageUrl))await MangaCore.checkpointDeletePrefix(key+':').catch(()=>{});}
          void MangaCore.studioMetric({panels:!result.verifiedPixelHit&&!result.partial&&!result.truncated&&(result.translations?.length||result.confirmedEmpty)?1:0,partialPanels:result.partial||result.truncated?1:0,reusedSlices:job.reusedSlices||0,elapsedMs:Date.now()-started,processed:1}).catch(()=>{});if(request.useContext&&!validReq.cropRect)updateContext(contextKey,result);return {...result,cacheKey:key,fromCache:job.cacheOnly||Boolean(result.verifiedPixelHit),restoredAlternateProfile:recoveryReq!==validReq,cacheLookupMiss:!job.cacheOnly,apiCalls:job.apiCalls,reusedSlices:job.reusedSlices};
        }finally{release();}
      });sendResponse(response);
    }catch(e){void MangaCore.studioMetric({failures:1}).catch(()=>{});sendResponse({error:controller.signal.aborted?'Translation cancelled.':String(e?.message||'Translation failed.').slice(0,500),keysFailed:!controller.signal.aborted&&Boolean(e?.keysFailed),apiCalls:metrics.apiCalls,reusedSlices:metrics.reusedSlices,cacheLookupMiss:Boolean(metrics.cacheLookupMiss)});}finally{jobs.delete(id);}})();return true;
  }

