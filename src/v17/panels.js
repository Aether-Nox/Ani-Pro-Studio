async function processImageWithSafetyNets(
  imageUrl,
  apiChoice,
  targetLang,
  cropRect,
  preLoadedBase64,
  enableSlicing = false, sourceBlob = null, highDetail=false, task
) {
  let cascadeQueue;
  if (apiChoice === "gemini-flash") {
    cascadeQueue = ["gemini-flash", "gemini-flash-lite"];
  } else {
    cascadeQueue = ["gemini-flash-lite", "gemini-flash"];
  }

  const bitmap = await loadBitmap(imageUrl, preLoadedBase64, sourceBlob,task);

  try {
    if(task?.cacheKey&&task.pixelEligible){try{
      const small=new OffscreenCanvas(9,8),ctx=small.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,9,8);const hash=MangaCore.differenceHash(ctx.getImageData(0,0,9,8).data);small.width=small.height=1;
      const list=await MangaCore.studioList('fingerprints'),similar=list.filter(r=>r.key!==task.cacheKey&&MangaCore.hashDistance(hash,r.value.hash)<=4);if(similar.length)void MangaCore.studioMetric({similarCandidates:similar.length}).catch(()=>{});
      let pixelDigest='';if(bitmap.width*bitmap.height<=1000000&&decodedBytes+bitmap.width*bitmap.height*8<=MAX_DECODED_BYTES){let releasePixels;try{releasePixels=await reserveDecoded(bitmap.width*bitmap.height*8,task);const canvas=new OffscreenCanvas(bitmap.width,bitmap.height),c=canvas.getContext('2d',{willReadFrequently:true});try{c.drawImage(bitmap,0,0);const rgba=c.getImageData(0,0,bitmap.width,bitmap.height).data;pixelDigest=await MangaCore.digest(new Blob([rgba]));}finally{canvas.width=canvas.height=1;}}finally{releasePixels?.();}}
      if(pixelDigest){for(const r of similar){const v=r.value;if(v.pixelDigest===pixelDigest&&v.profile===task.pixelProfile&&v.w===bitmap.width&&v.h===bitmap.height){const found=await safeCacheGet(r.key);if(found){void MangaCore.studioMetric({verifiedPixelHits:1}).catch(()=>{});return {...found,verifiedPixelHit:true};}}}}
      if(!task.cacheOnly){if(list.length>=1000&&!list.some(r=>r.key===task.cacheKey)){const oldest=list.reduce((a,b)=>a.value.at<=b.value.at?a:b);await MangaCore.studioDelete('fingerprints',oldest.key);}await MangaCore.studioPut('fingerprints',task.cacheKey,{hash,pixelDigest,profile:task.pixelProfile,w:bitmap.width,h:bitmap.height,at:Date.now()}).catch(()=>{});}
    }catch(e){ensureActive(task);/* optional fingerprint index */}}

    const origWidth = bitmap.width;
    const origHeight = bitmap.height;

    let sx = 0,
      sy = 0,
      sw = origWidth,
      sh = origHeight;

    if (cropRect) {
      const validCrop = validateAndNormalizeCropRect(cropRect);
      sx = Math.round(origWidth * validCrop.x);
      sy = Math.round(origHeight * validCrop.y);
      sw = Math.max(1, Math.round(origWidth * validCrop.w));
      sh = Math.max(1, Math.round(origHeight * validCrop.h));
    }

    const verticalRatio = sh / Math.max(1, sw);
    const horizontalRatio = sw / Math.max(1, sh);
    const needsVerticalSlicing =
      Boolean(enableSlicing) && !cropRect && verticalRatio > 2.2 && sh > 1800;
    const needsHorizontalSlicing =
      Boolean(enableSlicing) &&
      !cropRect &&
      !needsVerticalSlicing &&
      horizontalRatio > 2.2 &&
      sw > 1800;

    const needsGrid=highDetail&&!cropRect&&sw>=1600&&sh>=2100&&!needsVerticalSlicing&&!needsHorizontalSlicing;
    // 1. Standard Single Panel
    if (!needsVerticalSlicing && !needsHorizontalSlicing && !needsGrid) {
      if(task?.cacheOnly)return {cacheMiss:true};
      if(task)task.singleTile=true;
      let lastError = null;


      const emptyModels=new Set();
      for (let i = 0; i < cascadeQueue.length; i++) {
        ensureActive(task);
        const currentApi = cascadeQueue[i];
        const isRetry = i > 0;
        try {
          const result = await translateSlice(
            currentApi,
            bitmap,
            sx,
            sy,
            sw,
            sh,
            isRetry,
            targetLang,
            task
          );

          if(result.localBlank)return {translations:[],detectedLanguage:'None',confirmedEmpty:true,isEmpty:true,partial:false,truncated:false};
          const deduped = deduplicateTranslations(
            result.translations,
            result.detectedLanguage
          );

          const isTruncated =
            Boolean(result.truncated) || Boolean(deduped.truncated);
          const isPartial = Boolean(result.partial) || isTruncated;

          if (deduped.length === 0) {
            if(!isPartial&&result.emptyEvidence&&result.model)emptyModels.add(result.model);
            lastError = new Error(
              `No text detected by ${currentApi}; trying fallback model.`
            );
            if (i < cascadeQueue.length - 1) {
              continue;
            }
            return {
              translations: [],
              detectedLanguage: result.detectedLanguage || "Unknown",
              isEmpty: true,
              unconfirmedEmpty: emptyModels.size<2,
              confirmedEmpty:emptyModels.size>=2,
              partial: false,
              truncated: false,
              warning: null,
              fallback: currentApi
            };
          }

          return {
            translations: annotateSurfaces(deduped,bitmap,sx,sy,sw,sh),
            detectedLanguage: result.detectedLanguage,
            isEmpty: false,

            keysFailed:Boolean(result.keysFailed),
            partial: isPartial,
            truncated: isTruncated,
            warning: isTruncated
              ? `Translation capped at ${MAX_BOXES_PER_IMAGE} bubbles for this panel.`
              : result.partial
                ? "Some bubbles could not be verified in target language. Retry this panel if needed."
                : null,
            fallback: isRetry ? currentApi : null
          };
        } catch (err) {
          lastError = err;
          if (err?.isSafetyBlock || err?.isPermanent || err?.attemptsExhausted)throw err;
          if (err?.isImageError) break;
        }
      }

      throw new Error(
        `All translation engines failed. Final error: ${lastError?.message || "Unknown error"}`
      );
    }

    // 2 & 3. Sliced Tall Webtoon or Wide Double-Page Spread
    const isVertical = needsVerticalSlicing;
    const compact = isVertical && !highDetail;
    const originalGrid = needsGrid ? MangaCore.detailTiles(sx,sy,sw,sh) :
      buildSliceJobs(sx,sy,sw,sh,isVertical,bitmap,compact);
    let allSliceJobs=compact?smartStrip(bitmap,originalGrid):originalGrid;
    const completedSlices = new Map();
    const tileKey=j=>task?.cacheKey?task.cacheKey+':tile:'+[j.sx,j.sy,j.sw,j.sh].join(','):null;
    // On a cold cache avoid opening one read/write transaction for every slice.
    if(task?.cacheKey && task.hasTiles!==false){
      async function restoreTiles(grid){
        if(grid.length>32)return [];
        const records=await Promise.all(grid.map(j=>MangaCore.checkpointGet(tileKey(j))));
        return grid.flatMap((job,i)=>completeTile(records[i])?[{job,tileResult:records[i],engineUsed:'cache'}]:[]);
      }
      let restored=await restoreTiles(allSliceJobs);
      if(compact && restored.length<allSliceJobs.length){
        const previous=allSliceJobs===originalGrid?[]:[originalGrid];
        previous.push(buildSliceJobs(sx,sy,sw,sh,true,bitmap,false));
        for(const grid of previous){
          const older=await restoreTiles(grid);
          // Never combine different layouts. Choose the fewest remaining uploads.
          if(older.length && (!restored.length || grid.length-older.length<allSliceJobs.length-restored.length)){
            restored=older;
            allSliceJobs=grid;
          }
        }
      }
      for(const entry of restored)completedSlices.set(entry.job.index,entry);
      task.reusedSlices+=restored.length;
    }
    if(task && allSliceJobs!==originalGrid && originalGrid.length>allSliceJobs.length){
      task.savedSlices=originalGrid.length-allSliceJobs.length;
    }
    if(allSliceJobs.length>32)throw new Error("Image requires too many tiles. Translate smaller visible regions.");
    if(task)task.modelChecks=new Map();
    let pendingSlices=allSliceJobs.filter(j=>!completedSlices.has(j.index));
    const total=allSliceJobs.length;
    let lastPreview=0;
    function showProgress(){
      if(!task?.progress || task.cacheOnly)return;
      const done=[...completedSlices.values()].filter(e=>completeTile(e.tileResult)).length;
      const update={stage:'Translating',done,total,calls:task.apiCalls};
      if(done && done<total && Date.now()-lastPreview>=350){
        const entries=[...completedSlices.values()].sort((a,b)=>a.job.index-b.job.index);
        const boxes=entries.flatMap(({job,tileResult})=>mapSliceBoxes(job,tileResult,sw,sh));
        if(boxes.length){
          update.preview=deduplicateTranslations(boxes,entries[0].tileResult.detectedLanguage);
          lastPreview=Date.now();
        }
      }
      task.progress(update);
    }
    showProgress();
    let lastSliceError = null;
    let usedFallbackEngine = null;

    for (
      let engineIdx = 0;
      !task?.cacheOnly && engineIdx < cascadeQueue.length && pendingSlices.length > 0;
      engineIdx++
    ) {
      const currentApi = cascadeQueue[engineIdx];
      const isEngineFallback = engineIdx > 0;

      for (let pass = 0; pass < 2 && pendingSlices.length > 0; pass++) {
        const eligibleSlices = pendingSlices.filter(slice=>!slice.exhausted);
        if (eligibleSlices.length === 0) break;

        const isRetry = isEngineFallback || pass > 0;


        const attemptResults = await Promise.allSettled(
          eligibleSlices.map((job) => runSlice(async () => {
            ensureActive(task);
            if(task?.keysError)throw task.keysError;
            const translate=(api,retry)=>translateSlice(api,bitmap,job.sx,job.sy,job.sw,job.sh,retry,targetLang,task);
            let tileResult = await translate(currentApi,isRetry);
            // Check artwork immediately with the other model. A second pass
            // through the same model is not independent evidence.
            if(tileResult?.emptyEvidence && !tileResult.partial && !tileResult.truncated){
              const firstModel=tileResult.model;
              ensureActive(task);
              if(task?.keysError)throw task.keysError;
              tileResult=await translate(cascadeQueue[1-engineIdx],true);
              if(tileResult.emptyEvidence && !tileResult.partial && !tileResult.truncated){
                if(!firstModel || !tileResult.model || firstModel===tileResult.model)
                  throw Object.assign(new Error("No second model to confirm empty slice."),{attemptsExhausted:true});
                tileResult.confirmedEmpty=true;
              }
            }
            if(tileResult.partial && tileResult.translations.length){
              completedSlices.set(job.index,{job,tileResult,engineUsed:currentApi});
              if(task?.keysError)throw task.keysError;
              throw Object.assign(new Error("Some bubbles could not be recovered."),{attemptsExhausted:true});
            }
            if(!completeTile(tileResult))throw new Error(`Incomplete or unconfirmed empty slice #${job.index+1}; available for retry.`);
            const k=tileKey(job);if(k)await MangaCore.checkpointPut(k,{...tileResult,__pageUrl:task.pageUrl}).catch(()=>console.warn('[Manga Pro] Slice checkpoint write failed'));
            completedSlices.set(job.index,{job,tileResult,engineUsed:currentApi});
            showProgress();
          }, job===eligibleSlices[0] && !isRetry))
        );

        const newlySucceeded = new Set();
        for (let rIdx = 0; rIdx < attemptResults.length; rIdx++) {
          const res = attemptResults[rIdx];
          const job = eligibleSlices[rIdx];
          if (res.status === "fulfilled") {
            newlySucceeded.add(job.index);
            if (isEngineFallback) usedFallbackEngine = currentApi;
          } else {
            if(res.reason?.attemptsExhausted)job.exhausted=res.reason;
            lastSliceError = res.reason;
          }
        }

        ensureActive(task);
        const fatal=attemptResults.find(r=>r.status==='rejected'&&(r.reason?.isSafetyBlock||r.reason?.isPermanent))?.reason;
        pendingSlices = pendingSlices.filter((job) => !newlySucceeded.has(job.index));
        if(fatal){lastSliceError=fatal;if(fatal.isSafetyBlock||!completedSlices.size)throw fatal;break;}

        if (pendingSlices.length > 0 && lastSliceError && lastSliceError.isPermanent) {
          break;
        }
      }
      if(lastSliceError?.isPermanent)break;
    }

    if (!lastSliceError?.isPermanent) {
      lastSliceError=pendingSlices.find(slice=>slice.exhausted)?.exhausted || lastSliceError;
    }
    if (completedSlices.size === 0) {
      if(task?.cacheOnly)return {cacheMiss:true};
      if (lastSliceError?.isEmptyResult) {
        return {
          translations: [],
          detectedLanguage: "Unknown",
          isEmpty: true,
          unconfirmedEmpty: true,
          partial: false,
          truncated: false,
          warning:
            "No readable text was confirmed after trying both Gemini models.",
          failedSlices: allSliceJobs.map((job) => job.index + 1),
          totalSlices: allSliceJobs.length
        };
      }
      throw new Error(
        `All translation engines failed across all ${allSliceJobs.length} slices. Final error: ${lastSliceError?.message || "Unknown error"
        }`
      );
    }

    const orderedCompleted = Array.from(completedSlices.values()).sort(
      (a, b) => a.job.index - b.job.index
    );

    let allTranslations = [];
    let detectedLang = "Auto-detected";
    let anySliceTruncated = false;
    let anySlicePartial = false;

    for (const { job, tileResult } of orderedCompleted) {
      if (tileResult.truncated) anySliceTruncated = true;
      if (tileResult.partial) anySlicePartial = true;

      if (
        tileResult.detectedLanguage &&
        tileResult.detectedLanguage !== "None" &&
        tileResult.detectedLanguage !== "Auto-detected" &&
        detectedLang === "Auto-detected"
      ) {
        detectedLang = tileResult.detectedLanguage;
      }

      allTranslations.push(...mapSliceBoxes(job,tileResult,sw,sh));
    }

    const deduped = deduplicateTranslations(allTranslations, detectedLang);
    const isTruncated = anySliceTruncated || Boolean(deduped.truncated);
    const isPartial = pendingSlices.length > 0 || isTruncated || anySlicePartial;

    const failedSliceNumbers = pendingSlices.map((j) => j.index + 1);

    let warningMsg = null;
    if (pendingSlices.length > 0) {
      warningMsg = `Partial translation: ${allSliceJobs.length-pendingSlices.length}/${allSliceJobs.length
        } slices succeeded (failed slice${failedSliceNumbers.length > 1 ? "s" : ""
        }: #${failedSliceNumbers.join(", #")} — ${lastSliceError?.message || (task?.cacheOnly?"not yet translated":"API error")})`;
    } else if (isTruncated) {
      warningMsg = `Translation capped at ${MAX_BOXES_PER_IMAGE} bubbles for this strip.`;
    }

    return {
      translations: annotateSurfaces(deduped,bitmap,sx,sy,sw,sh),
      detectedLanguage: detectedLang,
      isEmpty: !isPartial && deduped.length === 0,
      unconfirmedEmpty: deduped.length===0&&isPartial,
      confirmedEmpty:!isPartial&&deduped.length===0,
      partial: isPartial,
      truncated: isTruncated,
      failedSlices: failedSliceNumbers,
      totalSlices: allSliceJobs.length,
      warning: warningMsg,
      fallback: usedFallbackEngine,
      keysFailed:isPartial&&Boolean(lastSliceError?.keysFailed)
    };
  } finally {
    if (bitmap && typeof bitmap.close === "function") {
      try {
        bitmap.close();
      } catch (e) { }
    }
  }
}

