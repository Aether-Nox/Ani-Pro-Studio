// Match only against this session's short-lived speaker clusters. No
// voiceprint, name or recording is written to storage or sent to Gemini.
function voiceNumber(centers,vector){
  if(!Array.isArray(vector)||vector.length!==256||!vector.every(Number.isFinite)||
     Math.abs(Math.hypot(...vector)-1)>.02)return 0;
  const ranked=centers.map((v,i)=>({i,sim:v.reduce((n,x,j)=>n+x*vector[j],0)})).sort((a,b)=>b.sim-a.sim);
  const best=ranked[0];
  if(!best||best.sim<.35){
    if(centers.length>=8)return 0;
    centers.push(vector.slice());
    return centers.length;
  }
  if(best.sim<.54||best.sim-(ranked[1]?.sim??-1)<.08)return 0;
  if(best.sim>.62){
    const next=centers[best.i].map((x,i)=>x*.8+vector[i]*.2);
    const norm=Math.hypot(...next);
    centers[best.i]=next.map(x=>x/norm);
  }
  return best.i+1;
}
function labelCues(session,cues,windows){
  if(!windows?.length||!cues.length)return cues;
  const centers=session.centers??=[];
  const segments=windows.map(w=>({...w,n:voiceNumber(centers,w.vector)}));
  return cues.map(c=>{
    const voices=new Set(segments.filter(w=>Math.min(c.end,w.end)-Math.max(c.start,w.start)>.25).map(w=>w.n));
    return voices.size===1 && !voices.has(0)?{...c,voice:[...voices][0]}:c;
  });
}
function gpuNotice(session,status){
  if(session!==liveSession||session.gpuNote===status)return;
  session.gpuNote=status;
  try{session.ui.postMessage({gpuStatus:status});}catch{}
}
async function localRecognizer(session,task,signal){
  if(session.gpu&&!session.cpu){
    try{
      const result=await inferLocal({...task,kind:'gpuSpeech'},signal);
      if(result.backend==='webgpu')gpuNotice(session,'Whisper Small · '+result.name+(task.prime?' · loaded':' · '+result.ms+' ms'));
      return result;
    }catch(e){
      if(signal?.aborted||liveSession!==session)throw e;
      session.cpu=true;
      gpuNotice(session,'GPU unavailable · Whisper Base on CPU · audio stays local');
    }
  }
  return inferLocal({...task,kind:'speech'},signal);
}
