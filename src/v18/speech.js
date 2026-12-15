// The local recognizer always receives PCM. Only caption text may leave
// this machine in this mode, and only for cross-language translation.
function primeSpeech(session){
  if(session.primed)return;
  session.primed=true;
  if(session.voices)void inferLocal({kind:'voice',prime:true},session.signal).catch(()=>{});
  void localRecognizer(session,{prime:true},session.signal).catch(()=>{session.primed=false;});
}
async function localLines(session,window,signal){
  if(!Number.isFinite(window.duration)||window.duration<=0||window.duration>12||
     typeof window.wav!=='string'||window.wav.length>520000||!/^UklGR[A-Za-z0-9+/]+=*$/.test(window.wav))
    throw Error('Invalid local audio');
  const voices=session.voices?inferLocal({kind:'voice',wav:window.wav},signal).catch(()=>null):null;
  const result=await localRecognizer(session,{language:session.source,wav:window.wav},signal);
  if(!Array.isArray(result.cues)||result.cues.length>20||result.cues.some(c=>!Number.isFinite(c.start)||
    !Number.isFinite(c.end)||c.start<0||c.end<=c.start||c.end>window.duration+.01||
    typeof c.text!=='string'||!c.text.trim()||c.text.length>600))throw Error('Local recognition failed');
  if(!voices||!result.cues.length)return result.cues;
  // Speech always wins. Do not add more than 60 ms waiting for labels.
  const labels=await Promise.race([voices,new Promise(resolve=>setTimeout(resolve,60))]);
  if(signal?.aborted||session!==liveSession)return [];
  return labelCues(session,result.cues,labels?.rows);
}
function deliver18(session,window,cues){
  if(session.voices)cues=cues.map(c=>c.voice?{...c,text:'[Voice '+c.voice+'] '+c.text}:c);
  if(session.mode!=='track'){
    session.emptyWindows=cues.length?0:(session.emptyWindows||0)+1;
  }
  const hint=session.emptyWindows>=2?(session.local?
    'No Whisper dialogue · stop and uncheck local speech to try Gemini':
    'No dialogue returned · check spoken language or try Live tab audio'):null;
  if(session.mode==='live'){
    if(hint&&session.emptyWindows===2)session.ui.postMessage({hint});
    if(cues.length&&session.silent)session.ui.postMessage({message:'Listening · local Whisper'});
    session.silent=!!hint;
    const text=cues.map(c=>c.text).join(' ');
    if(text)session.ui.postMessage({text,finished:true});
  }else session.ui.postMessage({id:window.id,cues,...(hint?{hint}:{})});
}
async function liveCapture18(session,cloud=false){
  // Stop releases the capture port. This shared page can also own an
  // unrelated artwork job, so leave the page open for its remaining users.
  await inferencePage();
  if(liveSession!==session)return;
  const streamId=await chrome.tabCapture.getMediaStreamId({targetTabId:session.tabId});
  if(liveSession!==session)return;
  const response=await chrome.runtime.sendMessage({action:'listen18',streamId,id:session.id,cloud,voices:!!session.voices});
  if(liveSession!==session)return;
  if(!response?.success||!session.audio)throw Error('Capture failed');
  if(session.epoch)session.audio.postMessage({epoch:session.epoch});
  if(cloud){
    session.capturing=true;
    if(session.ready)session.ui.postMessage({message:'Listening · Gemini Live · '+session.language});
  }
  if(!cloud)session.ui.postMessage({message:'Listening · local Whisper'});
}
function audioPort18(port){
  if(!port.name.startsWith('listen18:'))return;
  const session=liveSession;
  if(!session?.local||session.mode!=='live'||session.audio||port.name!=='listen18:'+session.id||
     port.sender?.tab||port.sender?.url!==chrome.runtime.getURL('inference18.html'))return port.disconnect();
  session.audio=port;
  port.onDisconnect.addListener(()=>stopSubtitles(session,'Audio capture ended.'));
  port.onMessage.addListener(clip=>{
    if(session!==liveSession || clip.epoch!==(session.epoch||0))return;
    // Never build a stale backlog on slower CPUs.
    if(session.clip){
      session.nextClip=clip;
      return;
    }
    void translateCaptionWindow(session,clip);
  });
}
chrome.runtime.onConnect.addListener(audioPort18);
