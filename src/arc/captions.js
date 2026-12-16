// Only the extension worker can lease permanent credentials. An authenticated
// offscreen port gets one short-lived grant per socket, never a saved key.
async function timed(s,window){
  const clip=s.clip=new AbortController(),job={signal:clip.signal,keys:s.keys,apiCalls:0,modelChecks:new Map()};
  const current=()=>s===liveSession&&s.clip===clip&&!clip.signal.aborted;
  try{
    if(!Number.isSafeInteger(window?.id)||!!window.lines!==(s.mode==='track'))throw Error();
    if(s.native){
      captionRequest(s,window); // same input bounds as a translated track
      return deliver18(s,window,window.lines.map((text,id)=>({id,text})));
    }
    let input=window,recognition,rows;
    if(s.local){
      recognition=await localLines(s,window,clip.signal);
      if(!current())return;
      if(!recognition.length||s.source===s.language)return deliver18(s,window,recognition);
      input={lines:recognition.map(c=>c.text)};
    }
    const body=captionRequest(s.local?{...s,mode:'track'}:s,input);
    if(s.voices&&!s.local&&s.mode==='ahead')
      void inferLocal({kind:'voice',wav:window.wav},clip.signal).then(r=>{rows=r.rows;}).catch(()=>{});
    // Caption traffic has its own single in-flight slot. It cannot queue behind
    // a chapter of long requests or retain a previous seek's lease.
    const cues=await generate(job,body,async res=>{
      const lines=parseCaptionResponse(res,input,s.language,true);
      await reviewCaption(s,input,lines,updated=>generate(job,updated,r=>{
        output(r);
        return r;
      },{flash:true,timeout:4500}));
      return lines;
    },{flash:!!input.lines,timeout:12000});
    if(!current())return;
    if(s.memory.id&&input.terms?.length)void rememberTerms(s.memory,input.terms).catch(()=>{});
    if(input.lines&&cues.length)s.context=cues.map(c=>c.text).join(' ').slice(-450);
    if(s.mode==='ahead'&&!s.local){
      trimOverlap18(s.lastAudioLine,cues);
      s.lastAudioLine=cues.at(-1)?.text;
    }
    deliver18(s,window,s.local?cues.map(c=>({...recognition[c.id],text:c.text})):rows?.length?labelCues(s,cues,rows):cues);
  }catch(e){
    if(current())stopSubtitles(s,e.attemptsExhausted||e.isSafetyBlock?e.message:'Unable to process this subtitle window.');
  }finally{
    if(current())s.clip=null;
  }
}

function retry(s){
  if(s!==liveSession)return;
  if(++s.failures>=s.keys.length)return stopSubtitles(s,'ARC could not connect with any saved key. Check Gemini Live access.');
  s.index=(s.index+1)%s.keys.length;
  void authorize(s);
}
async function authorize(s){
  const attempt=++s.attempt,epoch=s.epoch;
  const current=()=>s===liveSession&&s.attempt===attempt;
  s.grant?.abort();
  const grant=s.grant=new AbortController();
  s.pending=null;
  s.inPhrase=false;s.ended=false;s.voiceHistory=[];s.phraseTime=0;
  try{
    const res=await fetchTextWithTimeout(base+'auth_tokens',{method:'POST',timeout:12000,
      headers:{'Content-Type':'application/json','x-goog-api-key':s.keys[s.index]},
      body:JSON.stringify({uses:1})},{signal:grant.signal});
    if(!current())return;
    if(!res.ok)throw Error();
    const token=JSON.parse(res.text).name;
    if(typeof token!=='string'||!token||token.length>8192)throw Error();
    const setup={model:'models/gemini-4-live-translate',outputAudioTranscription:{},
      systemInstruction:{parts:[{text:translationStyle(s)+memoryPrompt(s.memory,false)}]},
      generationConfig:{responseModalities:['AUDIO'],translationConfig:{targetLanguageCode:s.target,
        echoTargetLanguage:s.source==='Auto'||s.source===s.language}}};
    const message={attempt,epoch,token,setup};
    if(s.audio)s.audio.postMessage(message);
    else s.pending=message;
  }catch{if(current())retry(s);}
}
// Once two voices exist, a single noisy or mixed segment is insufficient
// evidence of a new person. Require independent supporting audio.
function matchLiveVoice(s,m){
  const centers=s.centers??=[];
  if(centers.length<2)return voiceNumber(centers,m.voice);
  const before=centers.length;
  const n=voiceNumber(centers,m.voice);
  if(n<=before)return n;
  centers.pop();
  const candidates=s.candidates??=[];
  const match=candidates.find(v=>m.started>=v.ended&&m.started-v.ended<30000&&
    v.voice.reduce((a,x,i)=>a+x*m.voice[i],0)>=.52);
  if(match){
    candidates.splice(candidates.indexOf(match),1);
    centers.push(m.voice.slice());
    return n;
  }
  candidates.push({voice:m.voice,ended:m.ended});
  if(candidates.length>5)candidates.shift();
  return 0;
}
function relay(s,m){
  if(s!==liveSession||s.epoch!==m.epoch||s.attempt!==m.attempt)return;
  if(m.renew){
    const now=Date.now();
    if(now-(s.renewed||0)<15000)return retry(s);
    s.renewed=now;
    return void authorize(s);
  }
  if(m.failed)return retry(s);
  if(m.ready)return s.ui.postMessage({message:'Listening · ARC Live · '+s.language});
  if(m.voice&&s.voices){
    const number=matchLiveVoice(s,m);
    if(!number)return;
    s.voiceHistory.push({number,started:m.started,ended:m.ended});
    if(s.voiceHistory.length>10)s.voiceHistory.shift();
    if(s.inPhrase&&!s.labeled){
      const v=voiceAt18(s,s.phraseTime);
      if(v){s.ui.postMessage({lateVoice:v});s.labeled=true;}
    }
    return;
  }
  if(m.text&&(m.text.trim()||s.inPhrase)){
    s.failures=0;
    if(s.ended&&/^(?:\s+\S|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Hangul}])/u.test(m.text)){
      s.ui.postMessage({finished:true});s.inPhrase=false;
    }
    let label='';
    if(!s.inPhrase&&s.voices){
      s.phraseTime=m.phraseTime;
      const n=voiceAt18(s,s.phraseTime);
      s.labeled=!!n;
      if(n)label='[Voice '+n+'] ';
    }
    if(s.v3&&Number.isFinite(m.firstDelay))
      s.ui.postMessage({message:'Listening · first sound to text ≈ '+(m.firstDelay/1000).toFixed(2)+' s'});
    s.ui.postMessage({text:label+(s.inPhrase?m.text:m.text.trimStart())});
    s.inPhrase=true;
    if(m.text.trim())s.ended=/[.!?。！？][”’」]*\s*$/u.test(m.text)&&!/(?:Mr|Dr|Ms|Mrs|St)\.$/i.test(m.text.trim());
  }
  if(m.finished&&s.inPhrase){s.ui.postMessage({finished:true});s.inPhrase=false;s.ended=false;}
}
async function start(s){
  try{
    const cloud=!s.native&&!(s.local&&s.source===s.language);
    const live=s.mode==='live';
    // Open the worker page during vault reads. No capture starts before authorization.
    const opening=s.v3&&live&&!s.local?inferencePage().then(()=>true,()=>false):null;
    if(s.v3&&s.voices&&!s.local)void inferLocal({kind:'voice',prime:true},s.signal).catch(()=>{});
    const [keys,memory]=await Promise.all([cloud?translationKeys():[],cloud?getMemory(s.series,s.language):{}]);
    if(s!==liveSession)return;
    if(cloud&&(!keys.length||vaultBusy))return stopSubtitles(s,'Unlock the vault or add a Gemini key.');
    s.keys=keys;s.memory=memory;
    if(!live)return s.ui.postMessage({ready:true});
    await captureCleanup;
    if(s!==liveSession)return;
    // The existing offline Whisper adapter remains opt-in.
    if(s.local){primeSpeech(s);return await liveCapture18(s);}
    s.ui.postMessage({message:'Connecting to ARC Live…',clear:true});
    void authorize(s);
    const [streamId]=await Promise.all([chrome.tabCapture.getMediaStreamId({targetTabId:s.tabId}),opening?opening.then(ok=>ok||inferencePage()):inferencePage()]);
    if(s!==liveSession)return;
    const result=await chrome.runtime.sendMessage({action:'arcListen',id:s.id,streamId,voices:s.voices,v3:s.v3});
    if(s===liveSession&&(!result?.success||!s.audio))throw Error();
  }catch{stopSubtitles(s,'ARC could not start. Reopen the extension on the playing tab and retry.');}
}
chrome.runtime.onConnect.addListener(port=>{
  const from=port.sender;
  if(port.name.startsWith('arcStream:')){
    const s=liveSession;
    if(!s?.arc||s.mode!=='live'||s.local||s.audio||port.name!=='arcStream:'+s.id||from?.id!==chrome.runtime.id||
       from.tab||from.url!==chrome.runtime.getURL('inference18.html'))return port.disconnect();
    s.audio=port;
    port.onDisconnect.addListener(()=>stopSubtitles(s,'ARC audio ended.'));
    port.onMessage.addListener(m=>relay(s,m));
    if(s.epoch)port.postMessage({epoch:s.epoch,reset:true});
    if(s.pending){port.postMessage(s.pending);s.pending=null;}
    return;
  }
  const v3=port.name.startsWith('subtitlesARC3:');
  if(!v3&&!port.name.startsWith('subtitlesARC:'))return;
  const [,language,source,mode,encoded,engine]=port.name.split(':');
  let series;
  try{series=decodeURIComponent(encoded);}catch{return port.disconnect();}
  const target=subtitleTargets.get(language);
  if(from?.id!==chrome.runtime.id||!from.tab?.active||from.frameId!==0||!/^https?:\/\//.test(from.url)||
    !target||!(source==='Auto'||subtitleTargets.has(source))||!['live','ahead','track'].includes(mode)||
    !(mode==='track'?['native','cloud']:['cloud','cloudVoices','local','localVoices']).includes(engine))
    return port.postMessage({stopped:true,message:'Open ARC on an active video tab.'});
  if(liveSession)return port.postMessage({stopped:true,message:'Stop the other subtitle session first.'});
  const controller=new AbortController();
  const s=liveSession={arc:true,v3,id:crypto.randomUUID(),ui:port,tabId:from.tab.id,controller,signal:controller.signal,
    language,source,mode,series,target,local:engine.startsWith('local'),voices:engine.endsWith('Voices'),native:engine==='native',
    attempt:0,epoch:0,failures:0,index:0,emptyWindows:0};
  controller.signal.addEventListener('abort',()=>{s.pending=null;s.grant?.abort();if(v3)cancelPrefetch(s);},{once:true});
  port.onDisconnect.addListener(()=>stopSubtitles(s));
  port.onMessage.addListener(m=>{
    if(s!==liveSession||m==='active'||m==='warmCloud')return;
    if(m==='warmSpeech'){if(s.local)primeSpeech(s);return;}
    if(m==='seek'){
      if(v3)cancelPrefetch(s);
      s.candidates=[];s.epoch++;s.clip?.abort();s.clip=null;s.nextClip=null;s.context='';s.lastAudioLine='';s.emptyWindows=0;
      if(s.mode==='live'){
        s.audio?.postMessage({reset:true,epoch:s.epoch});
        if(!s.local&&s.attempt)void authorize(s);
      }
    }else if(typeof m?.resumeText==='string')s.context=m.resumeText.slice(-450);
    else if(v3&&s.mode==='ahead'&&!s.local&&s.keys)void prefetch(s,m);
    else if(s.mode!=='live'&&s.keys&&!s.clip)void timed(s,m);
  });
  void start(s);
});
