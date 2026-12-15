async function startSubtitles(session) {
  try {
    // Open the local recognizer while the player gathers the first samples.
    // Never load it just to replay a cached movie.
    if(session.local && session.mode==='live')primeSpeech(session);
    if(session.native || (session.local && session.source===session.language)){
      session.keys=[];
      session.memory={};
      if(session!==liveSession)return;
      if(session.mode==='live')return await liveCapture18(session);
      session.ui.postMessage({ready:true});
      return;
    }
    const keys = await translationKeys().catch(()=>null);
    if (!keys) return stopSubtitles(session,'Could not read credentials. Check extension storage.');
    if (session !== liveSession) return;
    if (!keys.length || vaultBusy) return stopSubtitles(session,'Unlock the vault or add a Gemini key in Control Center.');
    // Overlap loading the offscreen document with the series lookup.
    if(session.mode==='live' && !session.local)void inferencePage().catch(()=>{});
    session.memory=await getMemory(session.series,session.language).catch(()=>({}));
    if(session!==liveSession)return;
    if(session.voices&&!session.local)void inferLocal({kind:'voice',prime:true},session.signal).catch(()=>{});
    session.keys = keys;
    session.modelChecks=new Map();
    if(session.mode!=='live') {
      session.ui.postMessage({ready:true});
      return;
    }
    await captureCleanup;
    if (session !== liveSession) return;
    if(session.local)return await liveCapture18(session);
    // Capture and authorize in parallel after the user confirms Gemini audio.
    // This uses the v18 offscreen document, leaving artwork jobs intact.
    session.recent=[];
    void connectInterpreter(session);
    await liveCapture18(session,true);
  } catch {
    stopSubtitles(session,'Could not capture tab audio. Click the extension icon on the video tab and try again.');
  }
}

// The offscreen port is private to this session. Keep at most 1.2 seconds
// of recent PCM across setup and reconnection. Never replay pre-seek audio.
function streamPort18(port){
  if(!port.name.startsWith('stream18:'))return;
  const session=liveSession;
  if(!session || session.local || session.mode!=='live' || session.audio ||
     port.name!=='stream18:'+session.id || port.sender?.id!==chrome.runtime.id ||
     port.sender.tab || port.sender.url!==chrome.runtime.getURL('inference18.html'))return port.disconnect();
  session.audio=port;
  port.onDisconnect.addListener(()=>stopSubtitles(session,'Tab audio capture ended.'));
  port.onMessage.addListener(frame=>{
    if(liveSession!==session || frame.epoch!==(session.epoch||0))return;
    if(session.voices && frame.voice){
      const number=voiceNumber(session.centers??=[],frame.voice);
      const {started,ended}=frame;
      if(!Number.isFinite(started)||!Number.isFinite(ended)||ended<=started)return;
      const history=session.voiceHistory??=[];
      history.push({number,started,ended});
      if(history.length>8)history.shift();
      if(session.inPhrase && !session.labeled && session.phraseTime){
        const late=voiceAt18(session,session.phraseTime);
        if(late){
          session.labeled=true;
          session.ui.postMessage({lateVoice:late});
        }
      }
      return;
    }
    if(typeof frame.data!=='string' || frame.data.length!==856)return;
    if(frame.audible){
      if(!session.firstSound)session.firstSound=Date.now();
      session.silentFrames=0;
      session.soundFrames=(session.soundFrames||0)+1;
    }else session.silentFrames=(session.silentFrames||0)+1;
    if(session.ready && !session.warning && (session.silentFrames>=400 || session.soundFrames>=500)){
      session.warning=true;
      session.ui.postMessage({message:session.silentFrames>=400?
        'No audible tab sound · check playback and volume':
        'Audio received · no Gemini text yet. Check spoken language or try Timed captions.'});
    }
    session.recent.push(frame.data);
    if(session.recent.length>60)session.recent.shift();
    drainPCM18(session);
  });
}
chrome.runtime.onConnect.addListener(streamPort18);
function drainPCM18(session){
  const socket=session.socket;
  if(!session.ready||socket?.readyState!==WebSocket.OPEN)return;
  // Leave unsent frames in the bounded queue during network congestion.
  while(session.recent.length && socket.bufferedAmount<24000){
    try{
      socket.send(JSON.stringify({realtimeInput:{audio:{data:session.recent[0],mimeType:'audio/pcm;rate=16000'}}}));
      session.recent.shift();
    }catch{return;}
  }
}

async function connectInterpreter(session) {
  if (liveSession !== session) return;
  session.ready=false;
  session.inPhrase=false;session.sentenceEnd=false;session.voiceHistory=[];session.firstSound=0;session.lag=0;session.phraseTime=0;
  clearTimeout(session.handshake);
  const previous=session.socket;
  session.socket=null;
  previous?.close();
  const attempt=++session.attempt;
  const current=()=>liveSession===session && session.attempt===attempt;
  function failed(reason) {
    if (!current()) return;
    session.failures.push(reason);
    session.index=(session.index+1)%session.keys.length;
    if (session.failures.length>=session.keys.length) {
      stopSubtitles(session,'All '+session.keys.length+' Gemini keys failed for Live Translate ('+
        failureSummary(session.failures)+'). Check Live API access.');
    } else {
      void connectInterpreter(session);
    }
  }
  try {
    session.ui.postMessage({message:'Connecting to Gemini Live…',clear:true});
    const result=await fetchTextWithTimeout('https://generativelanguage.googleapis.com/v1beta/auth_tokens',{
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':session.keys[session.index]},
      body:JSON.stringify({uses:1}),timeout:12000
    },session);
    if (!current()) return;
    if (!result.ok) return failed('HTTP '+result.status);
    const token=JSON.parse(result.text).name;
    if (!token || typeof token!=='string') return failed('missing token');
    const url='wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';
    const socket=session.socket=new WebSocket(url+encodeURIComponent(token));
    socket.binaryType='arraybuffer';
    session.handshake=setTimeout(()=>failed('connection timeout'),15000);
    socket.onopen=()=>{
      if (!current()) return;
      socket.send(JSON.stringify({setup:{
        model:'models/gemini-4-live-translate',outputAudioTranscription:{},
        systemInstruction:{parts:[{text:translationStyle(session)+memoryPrompt(session.memory,false)}]},
        generationConfig:{responseModalities:['AUDIO'],translationConfig:{
          targetLanguageCode:session.target,echoTargetLanguage:session.source==="Auto"||session.source===session.language
        }}
      }}));
    };
    socket.onclose=e=>failed('connection closed '+e.code);
    socket.onerror=()=>failed('connection error');
    socket.onmessage=({data})=>{
      if (!current()) return;
      try {
        const msg=JSON.parse(typeof data==='string'?data:new TextDecoder().decode(data));
        if (msg.error) return failed('Live API error '+(Number(msg.error.code)||''));
        if (msg.goAway) return void connectInterpreter(session);
        if (msg.setupComplete) {
          clearTimeout(session.handshake);
          session.ready=true;
          session.warning=false;
          if(session.capturing)session.ui.postMessage({message:'Listening · Gemini Live · '+session.language});
          drainPCM18(session);
        }
        const content=msg.serverContent;
        if (!content) return;
        const text=content.outputTranscription?.text;
        if (typeof text==='string' && text && (text.trim()||session.inPhrase)) {
          session.failures=[];
          session.soundFrames=session.silentFrames=0;
          if(session.warning)session.ui.postMessage({message:'Listening · Gemini Live · '+session.language});
          session.warning=false;
          // Live Translate can send many sentences without a turnComplete.
          // Split on an actual sentence boundary, never on an arbitrary delta.
          if(session.sentenceEnd && /^(?:\s+\S|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}])/u.test(text)){
            session.ui.postMessage({finished:true});
            session.inPhrase=false;
          }
          let label='';
          if(session.voices&&!session.inPhrase){
            const now=Date.now();
            // The most recent speaker may already be answering the line
            // Gemini is returning. Prefer the window covering the source turn.
            if(!session.lag)session.lag=Math.max(900,Math.min(3500,now-(session.firstSound||now-1800)));
            session.phraseTime=now-session.lag;
            const voice=voiceAt18(session,session.phraseTime);
            session.labeled=!!voice;
            if(voice)label='[Voice '+voice+'] ';
          }
          session.ui.postMessage({text:label+(session.inPhrase?text:text.trimStart()).slice(-400)});
          session.inPhrase=true;
          if(text.trim())session.sentenceEnd=/[.!?。！？][”’」]*\s*$/u.test(text)&&!/(?:Mr|Dr|Ms|Mrs|St)\.$/i.test(text.trim());
        }
        if (content.turnComplete || content.outputTranscription?.finished){
          session.inPhrase=false;
          session.sentenceEnd=false;
          session.ui.postMessage({finished:true});
        }
      } catch { failed('unreadable response'); }
    };
  } catch(e) { failed(e.isTimeout?'timeout':'connection failed'); }
}

function subtitlePort(port) {
  const sender=port.sender;
  if (sender?.id!==chrome.runtime.id) return;
  if (!port.name.startsWith('subtitles18:')) return;
  const [,language,source='Auto',mode='live',encoded='',engine='']=port.name.split(':');
  let series;
  try{series=decodeURIComponent(encoded);}catch{return port.disconnect();}
  if(!['live','ahead','track'].includes(mode) || (source!=='Auto' && !subtitleTargets.has(source)))return port.disconnect();
  const target=subtitleTargets.get(language);
  if (!target || !sender.tab?.id || !sender.tab.active || sender.frameId!==0 || !/^https?:\/\//.test(sender.url)) {
    return port.postMessage({stopped:true,message:'Open the extension in the active video tab.'});
  }
  if (liveSession) return port.postMessage({stopped:true,message:'Stop subtitles in the other tab first.'});
  const controller=new AbortController();
  const session=liveSession={id:crypto.randomUUID(),ui:port,tabId:sender.tab.id,controller,emptyWindows:0,
    native:engine==='native' && mode==='track',local:['local','localVoices','gpu','voices'].includes(engine) && mode!=='track',
    gpu:engine==='gpu'||engine==='voices',voices:mode!=='track'&&['voices','localVoices','cloudVoices'].includes(engine),series,signal:controller.signal,language,source,mode,target,index:0,attempt:0,failures:[]};
  port.onDisconnect.addListener(()=>stopSubtitles(session));
  port.onMessage.addListener(message=>{
    if(session!==liveSession || message==='active')return;
    if(message==='warmCloud' && !session.local && session.mode==='ahead' && session.keys?.length){
      if(!session.warming)session.warming=captionModels18(session.keys[0],session).catch(()=>null);
      return;
    }
    if(message==='warmSpeech' && session.local && session.mode==='ahead'){
      primeSpeech(session);
      return;
    }
    if(session.mode!=='live' && typeof message?.resumeText==='string'){
      session.context=message.resumeText.slice(-450);
      return;
    }
    if(message==='seek') {
      if(session.mode==='live'){
        session.epoch=(session.epoch||0)+1;
        session.nextClip=null;session.voiceHistory=[];session.firstSound=0;session.lag=0;session.phraseTime=0;
        session.audio?.postMessage({epoch:session.epoch});
        if(!session.local){
          session.recent=[];
          session.soundFrames=session.silentFrames=0;
          if(session.ready)void connectInterpreter(session);
        }
      }
      session.clip?.abort();
      session.clip=null;
      session.context='';session.lastAudioLine='';session.emptyWindows=0;
    } else if(session.mode!=='live' && (session.keys?.length||session.local||session.native) && !session.clip) {
      void translateCaptionWindow(session,message);
    }
  });
  void startSubtitles(session);
}
chrome.runtime.onConnect?.addListener(subtitlePort);
