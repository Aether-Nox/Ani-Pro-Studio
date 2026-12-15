function captionVideo(){
  const area=v=>v.clientWidth*v.clientHeight;
  return [...document.querySelectorAll('video')].filter(v=>area(v)>0)
    .sort((a,b)=>Number(a.paused)-Number(b.paused)||area(b)-area(a))[0];
}

// A detached player runs at double speed without pitch correction. Sampling its
// output at 32 kHz and labelling the same samples 16 kHz restores normal speech.
function captionWav(frames) {
  const size=frames.reduce((n,f)=>n+f.byteLength,0);
  const bytes=new Uint8Array(44+size), view=new DataView(bytes.buffer);
  const label=(i,text)=>bytes.set(new TextEncoder().encode(text),i);
  label(0,'RIFF');view.setUint32(4,size+36,true);label(8,'WAVEfmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,16000,true);view.setUint32(28,32000,true);
  view.setUint16(32,2,true);view.setUint16(34,16,true);
  label(36,'data');view.setUint32(40,size,true);
  let offset=44,raw='';
  for(const frame of frames){bytes.set(new Uint8Array(frame),offset);offset+=frame.byteLength;}
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(raw);
}

function startTimedCaptions(state,video,source,mode,render,notice,shift) {
  const {signal}=state.listeners;
  const original=video.currentSrc;
  const isTrack=mode==='track';
  const active=()=>!signal.aborted && state===liveCaptions;
  let track,originalMode,player,context,sampler;
  let ready=false,loading=false,held=false,requestId=0,animation,watchdog;
  let pending=null,queue=[],cues=[],through=video.currentTime,first=true;
  let frames=[],blockStart=through,playing=false,done=false,previous='';
  const valid=()=>active() && video.isConnected && video.currentSrc===original;
  const fail=message=>{if(active())endLiveCaptions(message);};
  const events={signal};
  // Keep the MV3 session alive across long gaps between cue batches and pauses.
  const heartbeat=setInterval(()=>{if(active())state.port.postMessage('active');},20000);
  let generation=0;
  const unsupported='Cannot read separate audio here. Try Timed captions or Live tab audio.';
  function release() {
    if(!held)return;
    held=false;
    if(video.isConnected && video.currentSrc===original && video.paused && !video.ended)
      video.play().catch(()=>{if(active())notice('Subtitles ready · press Play');});
  }
  function hold() {
    if(!video.paused && !video.ended){held=true;video.pause();}
  }
  signal.addEventListener('abort',()=>{
    clearInterval(heartbeat);
    clearTimeout(watchdog);
    cancelAnimationFrame(animation);
    if(track && track.mode==='hidden')track.mode=originalMode;
    if(player){player.pause();player.removeAttribute('src');player.load();}
    if(sampler)sampler.port.onmessage=null;
    if(context)void context.close();
    release();
  },{once:true});
  function draw(){
    if(!active())return;
    if(!valid())return fail('Video changed. Restart subtitles for the new video.');
    const t=video.currentTime-Number(shift.value);
    const text=cues.filter(c=>c.start<=t && t<c.end).map(c=>c.text).join('\n');
    if(text!==previous){render(text);previous=text;}
    animation=requestAnimationFrame(draw);
  }
  function dispatch(){
    if(!ready||pending||!queue.length||!active())return;
    pending=queue.shift();
    pending.id=++requestId;
    state.port.postMessage({id:pending.id,...pending.payload});
  }
  function accept(msg){
    if(!active()||!pending||msg.id!==pending.id||!Array.isArray(msg.cues))return;
    const {times,start,end}=pending;
    pending=null;
    for(const cue of msg.cues){
      const timing=times?times[cue.id]:{start:start+cue.start,end:start+cue.end};
      if(!timing)continue;
      // The second recording includes one second of previous audio for context.
      if(!times && timing.start<through && timing.end<=through)continue;
      const last=cues.at(-1);
      if(!times && last && timing.start<last.end){
        if(last.text===cue.text){last.end=Math.max(last.end,timing.end);continue;}
        timing.start=last.end;
      }
      if(timing.end>timing.start)cues.push({...timing,text:cue.text});
    }
    cues=cues.filter(c=>c.end>video.currentTime-5).slice(-160);
    through=end;
    notice(isTrack?'Timed captions ready':'Look ahead · subtitles ready');
    release();
    dispatch();
    pump();
  }
  function trackBatch(){
    if(!track.cues?.length)return;
    clearTimeout(watchdog);
    if(pending||through>video.currentTime+18)return;
    const lines=[],times=[];
    for(const cue of track.cues){
      if(cue.endTime<=through || cue.endTime<=video.currentTime)continue;
      const text=cue.getCueAsHTML?.().textContent?.trim()||cue.text?.trim();
      if(!text)continue;
      lines.push(text.slice(0,600));
      times.push({start:cue.startTime,end:cue.endTime});
      if(lines.length>=16 || cue.endTime>video.currentTime+40)break;
    }
    if(!lines.length){
      release();
      if(through<=video.currentTime)notice('Waiting for the next caption…');
      return;
    }
    queue.push({times,end:times.at(-1).end,payload:{lines}});
    dispatch();
  }
  function pump(){
    if(!ready || !valid())return;
    if(isTrack)return trackBatch();
    if(!sampler || done || loading || player.seeking || player.readyState<1)return;
    const full=queue.length>=2 || player.currentTime-video.currentTime>28;
    if(full){player.pause();playing=false;return;}
    if(player.paused && !player.ended){
      loading=true;
      const epoch=generation;
      player.play().catch(()=>{
        if(epoch===generation && !player.seeking)fail(unsupported);
      }).finally(()=>{
        if(epoch===generation)loading=false;
      });
    }
  }
  function flush(final=false){
    const duration=frames.length/10;
    // Re-anchor clip boundaries to media time so short stalls, seeks or
    // partial worklet frames cannot accumulate a large offset on long videos.
    const drift=player.currentTime-(blockStart+duration);
    if(Math.abs(drift)>0.15)blockStart=Math.max(0,player.currentTime-duration);
    const end=blockStart+duration;
    if(duration<0.2 || (final && !first && duration<=1))return;
    queue.push({start:blockStart,end,payload:{duration,wav:captionWav(frames)}});
    blockStart=end-1;
    frames=frames.slice(-10);
    first=false;
    dispatch();
    pump();
  }
  function reset(){
    if(!active())return;
    if(!valid())return fail('Video source changed. Restart subtitles.');
    hold();
    generation++;
    loading=false;
    state.port.postMessage('seek');
    pending=null;queue=[];cues=[];frames=[];first=true;done=false;
    through=blockStart=video.currentTime;
    previous='';render('');
    if(player){
      player.pause();
      playing=false;
      if(player.readyState>=1)player.currentTime=through;
    }
    notice('Preparing subtitles after seek…');
    pump();
  }
  async function prepareAudio(){
    if(!/^https?:/.test(original)||video.mediaKeys||video.srcObject||!Number.isFinite(video.duration)||!video.seekable.length)
      return fail(unsupported);
    context=new AudioContext({sampleRate:32000});
    await context.resume();
    if(!active())return;
    await context.audioWorklet.addModule(chrome.runtime.getURL('dist/pcm.js'));
    if(!active())return;
    player=new Audio();
    player.crossOrigin='anonymous';
    player.preload='auto';
    player.preservesPitch=false;
    player.defaultPlaybackRate=player.playbackRate=2;
    sampler=new AudioWorkletNode(context,'caption-pcm',{numberOfOutputs:0,processorOptions:{doubleSpeed:true}});
    // No connection to the speakers. The visible video's audio is left alone.
    context.createMediaElementSource(player).connect(sampler);
    sampler.onprocessorerror=()=>fail(unsupported);
    sampler.port.onmessage=({data})=>{
      if(!playing || player.seeking || !valid())return;
      clearTimeout(watchdog);
      frames.push(data);
      if(frames.length>=(first?60:110))flush();
    };
    player.addEventListener('loadedmetadata',()=>{
      if(!Number.isFinite(player.duration)||Math.abs(player.duration-video.duration)>1)return fail(unsupported);
      player.playbackRate=2;
      if(blockStart>0)player.currentTime=blockStart;
      pump();
    },events);
    player.addEventListener('playing',()=>{playing=true;},events);
    player.addEventListener('waiting',()=>{playing=false;},events);
    player.addEventListener('seeked',pump,events);
    player.addEventListener('error',()=>fail(unsupported),events);
    player.addEventListener('ended',()=>{
      playing=false;done=true;flush(true);
      if(!pending&&!queue.length && first)fail(unsupported);
    },events);
    player.src=original;
  }
  function prepareTrack(){
    const tracks=[...video.textTracks].filter(t=>['subtitles','captions'].includes(t.kind));
    const code={Japanese:'ja',Korean:'ko',English:'en',Russian:'ru',Chinese:'zh',Spanish:'es',
      German:'de',Portuguese:'pt',French:'fr',Indonesian:'id',Italian:'it',Hindi:'hi'}[source];
    track=tracks.find(t=>code && t.language?.split('-')[0]===code) ||
      tracks.find(t=>t.mode==='showing') || tracks[0];
    if(!track)return fail('No readable caption track. Try Look ahead or Live tab audio.');
    originalMode=track.mode;
    track.mode='hidden';
    track.addEventListener('cuechange',pump,events);
    for(const node of video.querySelectorAll('track'))node.addEventListener('load',pump,events);
  }
  video.addEventListener('seeking',reset,events);
  video.addEventListener('timeupdate',pump,events);
  video.addEventListener('play',()=>{if(!video.paused)held=false;pump();},events);
  video.addEventListener('emptied',()=>fail('Video source changed. Restart subtitles.'),events);
  video.addEventListener('ended',()=>{if(!video.loop)endLiveCaptions();},events);
  hold();
  notice('Preparing timed subtitles…');
  draw();
  watchdog=setTimeout(()=>fail(isTrack?'No readable caption cues. Try Live tab audio.':unsupported),12000);
  if(isTrack)prepareTrack();
  else prepareAudio().catch(()=>fail(unsupported));
  return {accept,ready(){ready=true;pump();}};
}
