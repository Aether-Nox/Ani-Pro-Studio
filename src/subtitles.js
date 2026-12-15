// One explicitly started session, bound to the initiating top-frame port.
// The audio document and the page never receive Gemini credentials.
const subtitleTargets = new Map(Object.entries({
  English:'en', Russian:'ru', Japanese:'ja', Korean:'ko', Chinese:'zh-Hans',
  French:'fr', Spanish:'es', Portuguese:'pt', Indonesian:'id', German:'de',
  Italian:'it', Hindi:'hi'
}));
let liveSession = null;
let captureCleanup = Promise.resolve();

function stopSubtitles(session, message='Subtitles stopped.') {
  if (!session || session !== liveSession) return;
  liveSession = null;
  session.controller.abort();
  session.clip?.abort();
  clearTimeout(session.handshake);
  session.socket?.close();
  session.audio?.disconnect();
  session.keys = [];
  try { session.ui.postMessage({stopped:true, message}); } catch {}
  if (session.document) {
    captureCleanup = session.document.then(()=>chrome.offscreen.closeDocument()).catch(()=>{});
  }
}

async function createCaptureDocument() {
  const existing = await chrome.runtime.getContexts({contextTypes:['OFFSCREEN_DOCUMENT']});
  if (existing.length) await chrome.offscreen.closeDocument();
  await chrome.offscreen.createDocument({
    url:'capture.html', reasons:['USER_MEDIA'],
    justification:'Relay audio from the selected tab for live subtitles and preserve original playback.'
  });
}

async function startSubtitles(session) {
  try {
    const keys = await translationKeys().catch(()=>null);
    if (!keys) return stopSubtitles(session,'Could not read credentials. Check extension storage.');
    if (session !== liveSession) return;
    if (!keys.length || vaultBusy) return stopSubtitles(session,'Unlock the vault or add a Gemini key in Control Center.');
    session.keys = keys;
    if(session.mode!=='live') {
      session.ui.postMessage({ready:true});
      return;
    }
    await captureCleanup;
    if (session !== liveSession) return;
    session.document = createCaptureDocument();
    await session.document;
    if (session !== liveSession) return;
    const streamId = await chrome.tabCapture.getMediaStreamId({targetTabId:session.tabId});
    if (session !== liveSession) return;
    const result = await chrome.runtime.sendMessage({action:'captureForCaptions',streamId,id:session.id});
    if (session !== liveSession) return;
    if (!result?.success || !session.audio) throw new Error();
    connectInterpreter(session);
  } catch {
    stopSubtitles(session,'Could not capture tab audio. Click the extension icon on the video tab and try again.');
  }
}

function sendPCM(session, data) {
  const socket=session.socket;
  if (!session.ready || socket?.readyState !== WebSocket.OPEN) return;
  // Never accumulate a long playback backlog on a slow connection.
  if (socket.bufferedAmount > 48000) return;
  socket.send(JSON.stringify({realtimeInput:{audio:{data,mimeType:'audio/pcm;rate=16000'}}}));
}

async function connectInterpreter(session) {
  if (liveSession !== session) return;
  session.ready=false;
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
        systemInstruction:{parts:[{text:translationStyle(session)}]},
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
          session.ui.postMessage({message:'Listening · '+session.language});
        }
        const content=msg.serverContent;
        if (!content) return;
        const text=content.outputTranscription?.text;
        if (typeof text==='string' && text) {
          session.failures=[];
          session.ui.postMessage({text:text.slice(-400)});
        }
        if (content.turnComplete || content.outputTranscription?.finished) session.ui.postMessage({finished:true});
      } catch { failed('unreadable response'); }
    };
  } catch(e) { failed(e.isTimeout?'timeout':'connection failed'); }
}

function subtitlePort(port) {
  const sender=port.sender;
  if (sender?.id!==chrome.runtime.id) return;
  if (port.name.startsWith('audio:')) {
    const session=liveSession;
    if (!session || port.name!=='audio:'+session.id || session.audio ||
        sender.url!==chrome.runtime.getURL('capture.html') || sender.tab) return port.disconnect();
    session.audio=port;
    port.onMessage.addListener(data=>{if(liveSession===session)sendPCM(session,data);});
    port.onDisconnect.addListener(()=>stopSubtitles(session,'Tab audio capture ended.'));
    return;
  }
  if (!port.name.startsWith('subtitles:')) return;
  const [,language,source='Auto',mode='live']=port.name.split(':');
  if(!['live','ahead','track'].includes(mode) || (source!=='Auto' && !subtitleTargets.has(source)))return port.disconnect();
  const target=subtitleTargets.get(language);
  if (!target || !sender.tab?.id || !sender.tab.active || sender.frameId!==0 || !/^https?:\/\//.test(sender.url)) {
    return port.postMessage({stopped:true,message:'Open the extension in the active video tab.'});
  }
  if (liveSession) return port.postMessage({stopped:true,message:'Stop subtitles in the other tab first.'});
  const controller=new AbortController();
  const session=liveSession={id:crypto.randomUUID(),ui:port,tabId:sender.tab.id,controller,
    signal:controller.signal,language,source,mode,target,index:0,attempt:0,failures:[]};
  port.onDisconnect.addListener(()=>stopSubtitles(session));
  port.onMessage.addListener(message=>{
    if(session!==liveSession || message==='active')return;
    if(message==='seek') {
      if(session.mode==='live' && session.ready)void connectInterpreter(session);
      session.clip?.abort();
      session.clip=null;
      session.context='';
    } else if(session.mode!=='live' && session.keys?.length && !session.clip) {
      void translateCaptionWindow(session,message);
    }
  });
  void startSubtitles(session);
}
chrome.runtime.onConnect?.addListener(subtitlePort);
