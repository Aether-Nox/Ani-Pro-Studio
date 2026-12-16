// Inserted in processQueue for ARC only. All scheduling state belongs to this
// run. Never persist credential cooldowns or infer project membership.
const maxRecoveryWait=120000;
const arcRetries=new Map(),arcDeferred=[],arcCounts={};
let arcBlocked=false,arcUntil=0,arcDaily=false,arcPaused=false,arcRecovered=0;
let arcLimit=CONCURRENT_PANELS,arcClear=0,arcHits=0,arcPressure=false;
function observeArc(response,img,originalSrc){
  for(const [kind,count] of Object.entries(response?.counts||{}))
    arcCounts[kind]=(arcCounts[kind]||0)+count;
  arcHits+=response?.rateErrors||0;
  if(cacheOnly||!response)return false;
  if(response.rateErrors||response.rateLimited){
    if(!arcPressure){
      arcLimit=Math.max(1,Math.floor(arcLimit/2));
      arcPressure=true;
      logToHUD('ARC · Gemini rate limit. Reducing parallel panels to '+arcLimit+'.','#fdcb6e');
    }
    arcClear=0;
  }else if(!response.error&&!response.partial&&response.apiCalls){
    if(arcRetries.has(img))arcRecovered++;
    if(!arcBlocked&&++arcClear>=4){arcClear=0;arcPressure=false;if(arcLimit<CONCURRENT_PANELS){arcLimit++;arcBlocked=true;}}
  }
  if(!response.rateLimited)return false;
  arcBlocked=true;
  arcUntil=Math.max(arcUntil,Date.now()+(response.waitMs||1500));
  arcDaily||=!!response.daily;
  if(arcRetries.has(img)){
    // Allow one independent panel to prove capacity after a repeat failure.
    arcPaused=true;return false;
  }
  arcRetries.set(img,originalSrc);
  arcDeferred.push(img);
  logToHUD('Panel '+numbering.get(img)+' · '+(response.warning||response.error)+' Deferred.','#fdcb6e');
  // Keep any partial result visible if it becomes the last result of this run.
  if(response.translations?.length){
    img.dataset.translationMap=JSON.stringify(response.translations);
    img.dataset.translatedSrc=originalSrc;
    img.dataset.cacheKey=response.cacheKey;
    img.dataset.mpPartial='true';
    img.dataset.mpTotal=String(response.totalSlices||0);
    img.dataset.mpSaved=String(Math.max(0,(response.totalSlices||0)-(response.failedSlices?.length||0)));
    mountTranslations(img,response.translations,null);
  }
  img.removeAttribute('data-translated');
  updateChapter();
  return true;
}
async function runArc(){
  while(live()&&!keysFailed){
    arcBlocked=false;
    // Drain any running requests before a single recovery probe. New work
    // resumes only once a deferred panel has been attempted.
    if(arcDeferred.length){
      if(arcDaily||arcPaused||arcUntil-Date.now()>maxRecoveryWait){arcPaused=true;break;}
      if(arcUntil>Date.now())logToHUD('ARC · retrying deferred work in '+Math.ceil((arcUntil-Date.now())/1000)+' s. Stop cancels recovery.','#fdcb6e');
      while(live()&&(isPaused||Date.now()<arcUntil))
        await new Promise(r=>setTimeout(r,isPaused?150:Math.max(20,Math.min(150,arcUntil-Date.now()))));
      if(!live())break;
      const img=arcDeferred.shift();
      if(!img.isConnected||getRealImageSrc(img)!==arcRetries.get(img))continue;
      img.dataset.translated='queued';
      await worker(0,img);
      if(arcPaused){
        if(arcDaily||useContext||nextIndex>=images.length||arcUntil-Date.now()>maxRecoveryWait)break;
        while(live()&&(isPaused||Date.now()<arcUntil))await new Promise(r=>setTimeout(r,150));
        if(!live())break;
        arcBlocked=false;
        const probe=images[nextIndex++];
        await worker(0,probe);
        if(!['true','empty'].includes(probe.dataset.translated))break;
        arcPaused=false;
      }
      arcPressure=false;
    }else{
      if(nextIndex>=images.length)break;
      await Promise.all(Array.from({length:arcLimit},(_,i)=>worker(i)));
    }
  }
  if(!live())return;
  if(arcPaused||keysFailed){
    for(const img of images)if(img.dataset.translated==='queued')img.removeAttribute('data-translated');
    disableAutoScrollWatcher();
    const auto=document.getElementById('auto-translate-cb');
    if(auto)auto.checked=false;
    if(arcPaused)logToHUD('Gemini rate limit persists. Saved completed work. Resume with Start'+
      (arcUntil>Date.now()?' after at least '+Math.ceil((arcUntil-Date.now())/1000)+' s':' when capacity returns')+'.','#fdcb6e');
    updateChapter();
  }
  if(apiCalls)logToHUD('ARC 2.0 · '+Object.entries(arcCounts).map(([k,v])=>k+' '+v).join(' · ')+
    ' · HTTP 429 '+arcHits+' · panels recovered '+arcRecovered);
}
