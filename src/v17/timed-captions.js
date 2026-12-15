function captionVideo(){
  const area=v=>v.clientWidth*v.clientHeight;
  return [...document.querySelectorAll('video')].filter(v=>area(v)>0)
    .sort((a,b)=>Number(a.paused)-Number(b.paused)||area(b)-area(a))[0];
}

// Set the audio rate and the worklet ratio together only at clip boundaries.
function lookAheadRate(adaptive,buffer,current){
  if(!adaptive)return 2;
  if(buffer<8)return 4;
  if(buffer>18)return 2;
  return current;
}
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
  if(typeof bytes.toBase64==='function')return bytes.toBase64();
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return btoa(raw);
}

// A voiced opening followed by a real pause can be sent earlier. Never
// discard quiet audio. The next clip still carries a full second of overlap.
function openingPause(){
  let voiced=false,quiet=0;
  return buffer=>{
    const samples=new Int16Array(buffer);
    let peak=0;
    for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));
    if(peak>=512)voiced=true;
    quiet=peak<64?quiet+1:0;
    return voiced && quiet>=3;
  };
}

// Advance an index as the video plays, even for a whole cached movie. Rewind
// on a seek, slider change or when a new set of translated cues arrives.
function subtitleCursor(){
  let list,first=0,last=-Infinity;
  return (rows,now)=>{
    if(list!==rows || now<last)first=0;
    list=rows;last=now;
    while(first<rows.length && rows[first].end<=now)first++;
    const visible=[];
    for(let i=first;i<rows.length && rows[i].start<=now;i++){
      if(now<rows[i].end)visible.push(rows[i].text);
    }
    return visible.join('\n');
  };
}

// A short opening request brings the first lines on screen sooner. Supply
// following source lines for context, especially sentence endings in JA/KO.
function trackWindow(track,through,now,opening){
  const lines=[],times=[],following=[];
  let end=through,full=false;
  for(const cue of track.cues){
    if(cue.endTime<=through || cue.endTime<=now)continue;
    const text=cue.getCueAsHTML?.().textContent?.trim()||cue.text?.trim();
    if(!text)continue;
    if(full && cue.startTime>=end){
      following.push(text.slice(0,200));
      if(following.length>=3)break;
      continue;
    }
    if(lines.length===20)break;
    lines.push(text.slice(0,600));
    times.push({start:cue.startTime,end:cue.endTime});
    end=Math.max(end,cue.endTime);
    full=lines.length>=(opening?6:16)||end>now+(opening?14:40);
  }
  return {times,end,payload:{lines,following}};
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
  const timeline=state.timeline;
  let speed=state.adaptive?4:2, cacheReady=false, reading=false;
  let generation=0,pause=openingPause();
  const currentText=subtitleCursor();
  function reuse(){
    const current=video.currentTime;
    const range=timeline.ranges.find(([a,b])=>a<=current+.001 && b>current);
    if(!range)return false;
    through=blockStart=range[1];
    if(isTrack)first=false;
    cues=timeline.rows.filter(c=>c.end>=current-3 && c.start<through);
    clearTimeout(watchdog);
    if(cues.length)state.port.postMessage({resumeText:cues.slice(-10).map(c=>c.text).join(' ').slice(-450)});
    if(!isTrack && through>=video.duration-.2)done=true;
    notice('Reusing timed subtitles');
    release();
    return true;
  }
  async function loadCache(){
    if(reading||cacheReady||!ready||!valid()||(isTrack&&!track.cues?.length))return;
    reading=true;
    await timeline.load(video,track);
    if(!valid())return;
    cacheReady=true;
    reuse();
    if(!isTrack&&!done)prepareAudio().catch(()=>fail(unsupported));
    pump();
  }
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
    const text=currentText(cues,t);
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
    if(!valid()||!pending||msg.id!==pending.id||!Array.isArray(msg.cues))return;
    const {times,start,end}=pending;
    const from=through;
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
    timeline.commit(cues.filter(c=>c.end>from && c.start<end),from,end);
    cues=cues.filter(c=>c.end>video.currentTime-5).sort((a,b)=>a.start-b.start);
    through=end;
    notice(isTrack?'Timed captions ready':'Look ahead · '+speed+'× · '+Math.max(0,Math.round(through-video.currentTime))+'s ready');
    release();
    dispatch();
    pump();
  }
  function trackBatch(){
    if(!track.cues?.length)return;
    clearTimeout(watchdog);
    if(pending||through>video.currentTime+18)return;
    const batch=trackWindow(track,through,video.currentTime,first);
    if(!batch.payload.lines.length){
      release();
      if(through<=video.currentTime)notice('Waiting for the next caption…');
      return;
    }
    first=false;
    queue.push(batch);
    dispatch();
  }
  function pump(){
    if(!ready || !valid())return;
    if(!cacheReady){void loadCache();return;}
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
    if(!final){
      const next=lookAheadRate(state.adaptive,through-video.currentTime,speed);
      if(next!==speed){
        speed=next;
        player.playbackRate=speed;
        sampler.port.postMessage({speed});
      }
    }
    dispatch();
    pump();
  }
  function reset(){
    if(!active())return;
    if(!valid())return fail('Video source changed. Restart subtitles.');
    if(cacheReady && timeline.ranges.some(([a,b])=>video.currentTime>=a && video.currentTime<Math.min(through,b) && b===through)){
      cues=timeline.rows.filter(c=>c.start<through);
      notice('Reusing timed subtitles');
      pump();
      return;
    }
    hold();
    generation++;
    pause=openingPause();
    loading=false;
    state.port.postMessage('seek');
    pending=null;queue=[];cues=[];frames=[];first=true;done=false;
    through=blockStart=video.currentTime;
    previous='';render('');
    const cached=cacheReady&&reuse();
    if(player){
      sampler.port.postMessage({speed,reset:true});
      player.pause();
      playing=false;
      if(player.readyState>=1 && !done)player.currentTime=through;
    }
    if(!cached)notice('Preparing subtitles after seek…');
    if(cacheReady&&!isTrack&&!player&&!context&&!done)prepareAudio().catch(()=>fail(unsupported));
    pump();
  }
  async function prepareAudio(){
    if(!/^https?:/.test(original)||video.mediaKeys||video.srcObject||!Number.isFinite(video.duration)||!video.seekable.length)
      return fail(unsupported);
    try{context=new AudioContext({sampleRate:state.adaptive?64000:32000});}
    catch{speed=2;state.adaptive=false;context=new AudioContext({sampleRate:32000});}
    if(context.sampleRate<64000){speed=2;state.adaptive=false;}
    await context.resume();
    if(!active())return;
    await context.audioWorklet.addModule(chrome.runtime.getURL('dist/v17-pcm.js'));
    if(!active())return;
    player=new Audio();
    player.crossOrigin='anonymous';
    player.preload='auto';
    player.preservesPitch=false;
    player.defaultPlaybackRate=player.playbackRate=speed;
    sampler=new AudioWorkletNode(context,'adaptive-pcm',{numberOfOutputs:0,processorOptions:{speed}});
    // No connection to the speakers. The visible video's audio is left alone.
    context.createMediaElementSource(player).connect(sampler);
    sampler.onprocessorerror=()=>fail(unsupported);
    sampler.port.onmessage=({data})=>{
      if(!playing || player.seeking || !valid())return;
      clearTimeout(watchdog);
      frames.push(data);
      const quick=first && state.adaptive && pause(data) && frames.length>=36;
      if(quick || frames.length>=(first?60:110))flush();
    };
    player.addEventListener('loadedmetadata',()=>{
      if(!Number.isFinite(player.duration)||Math.abs(player.duration-video.duration)>1)return fail(unsupported);
      player.playbackRate=speed;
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
  return {accept,ready(){ready=true;pump();}};
}
