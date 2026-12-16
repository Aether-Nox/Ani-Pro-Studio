// Match only against this session's short-lived speaker clusters. No
// voiceprint, name or recording is written to storage or sent to Gemini.
function voiceNumber(centers,vector){
  if(!Array.isArray(vector)||vector.length!==256||!vector.every(Number.isFinite)||
     Math.abs(Math.hypot(...vector)-1)>.02)return 0;
  const dot=v=>v.reduce((n,x,j)=>n+x*vector[j],0);
  // The first reference can be a short greeting. Keep several independent
  // samples, without letting a lone borderline match change the centroid.
  const banks=centers.voiceBanks??=[];
  const ranked=centers.map((v,i)=>{
    const anchor=dot(v);
    const history=banks[i]||[];
    const support=Math.max(-1,...history.map(dot));
    return {i,anchor,support,sim:Math.max(anchor,support*.92)};
  }).sort((a,b)=>b.sim-a.sim);
  const best=ranked[0];
  if(!best||best.sim<.20){
    if(centers.length>=8)return 0;
    centers.push(vector.slice());
    return centers.length;
  }
  const margin=best.sim-(ranked[1]?.sim??-1);
  const rival=Math.max(-1,...ranked.slice(1).map(r=>r.anchor));
  if(margin<.10 || rival>=.32 && best.anchor-rival<.10)return 0;
  const separated=ranked.length>1 && best.sim>=.39 && margin>=.19;
  const corroborated=best.support>=.54 && best.anchor>=.21 && margin>=.15;
  const confident=best.anchor>=.54 || separated || corroborated;
  if(best.anchor>=.37 && margin>=.17 && (best.anchor>=.50 || ranked.length===1 || corroborated)){
    const history=banks[best.i]??=[];
    history.push(vector.slice());
    if(history.length>5)history.shift();
  }
  if(!confident)return 0;
  if(best.anchor>.48 || corroborated){
    const next=centers[best.i].map((x,i)=>x*.75+vector[i]*.25);
    const norm=Math.hypot(...next);
    centers[best.i]=next.map(x=>x/norm);
  }
  return best.i+1;
}
function voiceAt18(session,at){
  const near=(session.voiceHistory||[]).filter(r=>r.started<=at+280 && r.ended>=at-180);
  const labels=new Set(near.map(r=>r.number));
  return labels.size===1?[...labels][0]:0;
}
function labelCues(session,cues,windows){
  if(!windows?.length||!cues.length)return cues;
  const centers=session.centers??=[];
  const segments=windows.map(w=>({...w,n:voiceNumber(centers,w.vector)}));
  return cues.map(c=>{
    // A single embedding cannot resolve two replies inside one window.
    // Require a majority of a window as evidence for the speaking cue.
    const overlaps=w=>Math.min(c.end,w.end)-Math.max(c.start,w.start);
    const candidates=segments.filter(w=>overlaps(w)>.25);
    if(!candidates.some(w=>overlaps(w)>(w.end-w.start)*.55))return c;
    const voices=new Set(candidates.map(w=>w.n));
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
