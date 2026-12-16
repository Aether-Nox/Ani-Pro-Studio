// Derive a separate entry point. The ARC 2 bundle keeps its original controls.
export function buildArc3(ui,patch){
  const swap=(from,to)=>{ui=patch(ui,from,to);};
  swap('globalThis.__mpArcInjected=true;', 'globalThis.__mpArc3Injected=true;globalThis.__mpArcInjected=true;');
  swap('...data,arc:true','...data,arc:true,arc3:true');
  swap("name:'subtitlesARC:'","name:'subtitlesARC3:'");
  swap("const data=['ARC1',","const data=['ARC3',");
  ui=ui.replaceAll('ARC 2.0','ARC 3.0');
  swap('<option value="live">Live · tab audio</option>',
    '<option value="sync">Sync · prepare before playback</option><option value="live">Live · tab audio</option>');
  swap("const descriptions={","const descriptions={\n    sync:'Sync prefers timed captions, then Look ahead. Playback may briefly pause to keep words aligned.',");
  swap("button.textContent=modes.value==='live'?", "button.textContent=modes.value==='sync'?'Start synchronized subtitles':modes.value==='live'?");
  swap("hud.querySelector('#mp18-native').parentElement.style.display=modes.value==='track'?",
    "hud.querySelector('#mp18-native').parentElement.style.display=['sync','track'].includes(modes.value)?");
  swap("hud.querySelector('#mp18-adaptive').disabled=modes.value!=='ahead';",
    "hud.querySelector('#mp18-adaptive').disabled=!['sync','ahead'].includes(modes.value);");
  swap("const mode=modes.value,source=sourceList.value;", "const sync=modes.value==='sync',source=sourceList.value;let mode=modes.value;");
  swap("const series=series17();\n    const adaptive=",`
    if(sync){
      // No implicit microphone/tab fallback. Select before disclosure and
      // lock the selected kind for the entire session.
      const own=hud.querySelector('#mp18-native').checked&&matchingTrack18(video,language,source);
      const input=source==='Auto'?[...video.textTracks].some(t=>['subtitles','captions'].includes(t.kind)):matchingTrack18(video,source,source);
      mode=own||(!hud.querySelector('#mp18-local').checked&&input)?'track':'ahead';
      if(mode==='ahead'&&(!/^https?:/.test(video.currentSrc)||video.mediaKeys||video.srcObject||!Number.isFinite(video.duration)||!video.seekable.length)){
        status.textContent='Sync needs a caption track or a seekable file. Select Live for this stream.';
        return;
      }
    }
    const series=series17();
    const adaptive=`);
  swap("if(!confirm(disclosure+' for '","if(!confirm((sync?'Sync may pause playback while preparing the next lines. ':'')+disclosure+' for '");
  swap("state.native=native;state.local=local;", "state.sync=sync;state.native=native;state.local=local;");
  swap("modes.disabled=sourceList.disabled=false;", "modes.disabled=sourceList.disabled=hud.querySelector('#mp18-native').disabled=false;");
  // Replace a completed request with the next ordered slot before pump()
  // runs. No second request for text, local or native modes.
  swap('let pending=null,queue=[]','let nextClip=null,pending=null,queue=[]');
  swap(`    if(!ready||pending||!queue.length||!active())return;
    pending=queue.shift();
    pending.id=++requestId;
    state.port.postMessage({id:pending.id,...pending.payload});`,`    if(!ready||!active())return;
    while(queue.length&&(!pending||(!isTrack&&!state.local&&!nextClip))){
      const clip=queue.shift();
      clip.id=++requestId;
      if(!pending)pending=clip;
      else nextClip=clip;
      state.port.postMessage({id:clip.id,...clip.payload});
    }`);
  swap('    pending=null;\n    for(const cue', '    pending=nextClip;nextClip=null;\n    for(const cue');
  swap('pending=null;queue=[];cues=[];', 'pending=null;nextClip=null;queue=[];cues=[];');
  swap('const full=queue.length>=2 || player.currentTime-video.currentTime>28;',
    'const full=queue.length+(nextClip?1:0)>=2 || player.currentTime-video.currentTime>28;');
  // Stop playback at the end of verified coverage, never indefinitely.
  // The real-time mode never enters this code path.
  swap('  function hold() {',`  let stallTimer;
  signal.addEventListener('abort',()=>clearTimeout(stallTimer),{once:true});
  function syncBoundary(){
    if(!state.sync||!valid()||video.paused||video.ended||video.seeking)return;
    if(through>=video.duration-.15||through>video.currentTime+.04)return;
    if((isTrack&&!pending)||(!isTrack&&done&&!pending&&!queue.length))return;
    hold();
    notice('Sync · preparing the next lines…');
  }
  function hold() {
    if(state.sync&&!video.paused&&!video.ended){
      clearTimeout(stallTimer);
      stallTimer=setTimeout(()=>{if(held)fail('Sync timed out. Try Live or restart subtitles.');},45000);
    }`);
  swap('    held=false;\n    if(video.isConnected','    held=false;clearTimeout(stallTimer);\n    if(video.isConnected');
  swap('    const t=video.currentTime-Number(shift.value);','    syncBoundary();\n    const t=video.currentTime-Number(shift.value);');
  swap("  video.addEventListener('timeupdate',pump,events);","  video.addEventListener('timeupdate',()=>{pump();syncBoundary();},events);");
  swap("    if(pending||through>video.currentTime+18)return;","    if(pending||through>video.currentTime+(state.sync?30:18))return;");
  swap("    const batch=trackWindow(track,through,video.currentTime,first);","    const batch=trackWindow(track,through,video.currentTime,first&&!state.native);");
  // A boundary clip can finish before the last media sample. Avoid holding
  // the user at the end when no final request was queued.
  swap("playing=false;done=true;flush(true);","playing=false;done=true;flush(true);if(!pending&&!queue.length&&!first)release();");
  // A low ambient noise floor often keeps every frame above the
  // original absolute silence threshold. Require three quiet frames.
  swap('function openingPause(){','function openingPause(ambient=false){');
  swap('let peak=0;\n    for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));',`let peak=0,energy=0;
    for(const x of samples){peak=Math.max(peak,Math.abs(x));energy+=x*x;}`);
  swap('quiet=peak<64?quiet+1:0;', 'quiet=peak<64||(ambient&&peak<1024&&energy<samples.length*110*110)?quiet+1:0;');
  ui=ui.replaceAll('pause=openingPause();','pause=openingPause(state.sync&&!state.local);');
  swap('state.local?36:22','state.local?36:state.sync?28:22');
  // Only adjust the very first cue when the opening has a clear quiet
  // lead-in. Keep cue ends, short utterances and subsequent overlaps intact.
  swap('  function flush(final=false){',`  function openingSound(){
    let run=0;
    for(let i=0;i<Math.min(10,frames.length);i++){
      const data=new Int16Array(frames[i]);
      for(let j=0;j<5;j++){
        let energy=0;
        for(let k=j*320;k<(j+1)*320;k++)energy+=data[k]*data[k];
        if(i===0&&energy>320*140*140)return 0;
        run=energy>320*260*260?run+1:0;
        if(run===3)return Math.max(0,(i*5+j-2)*.02-.08);
      }
    }
    return 0;
  }
  function flush(final=false){`);
  swap('queue.push({start:blockStart,end,payload:', 'queue.push({start:blockStart,end,onset:state.sync&&first&&!state.local?openingSound():0,payload:');
  swap('const {times,start,end}=pending;', 'const {times,start,end,onset}=pending;');
  swap('      if(!timing)continue;',`      if(!timing)continue;
      if(onset&&cue===msg.cues[0]&&cue.start<.12&&cue.end-onset>.35)
        timing.start=Math.max(timing.start,start+onset);`);
  // Never upload or pause for a rolling target-language text track.
  swap('<option value="live">Live · tab audio</option>',
    '<option value="live">Live · tab audio</option><option value="rolling">Live · existing captions</option>');
  swap('const descriptions={',`const descriptions={
    rolling:'Follow captions in the target language as the player receives them. No recording, translation or playback pause.',`);
  swap('  function resetControls(){',`  function resetControls(){
    const rolling=modes.value==='rolling';`);
  swap("  }\n  hud.querySelector('#mp18-local').addEventListener",`    if(rolling){
      sourceList.disabled=true;
      for(const id of ['mp18-local','mp18-cache','mp18-voices'])hud.querySelector('#'+id).disabled=true;
      hud.querySelector('#mp-shift-row').hidden=true;
      status.textContent=descriptions.rolling;
      button.textContent='Follow live captions';
    }
  }
  hud.querySelector('#mp18-local').addEventListener`);
  swap('    const series=series17();\n    const adaptive=',`    const rolling=mode==='rolling';
    const existing=rolling&&matchingTrack18(video,language,'Auto');
    if(rolling&&!existing){
      status.textContent='No '+language+' track on this video. Use Live · tab audio for translation.';
      return;
    }
    if(rolling)mode='track';
    const series=rolling?'':series17();
    const adaptive=`);
  swap("const native=mode==='track'", "const native=existing||mode==='track'");
  swap("const disclosure=native?", "const disclosure=rolling?'Follow the player’s live caption track on this device':native?");
  swap("+(mode!=='live'&&hud.querySelector('#mp18-cache').checked?", "+(!rolling&&mode!=='live'&&hud.querySelector('#mp18-cache').checked?");
  swap('state.timeline=createTimeline(hud,mode,',"state.timeline=createTimeline(hud,rolling?'live':mode,");
  swap("      if(mode!=='live')state.timed=startTimedCaptions",`      if(rolling){
        state.timed={accept(){},ready(){
          const original=video.currentSrc,was=native.mode,events={signal:listeners.signal};
          const seen=new WeakMap();
          const update=()=>{
            if(events.signal.aborted)return;
            if(!video.isConnected||video.currentSrc!==original||![...video.textTracks].includes(native))
              return endLiveCaptions('Video or track changed. Restart captions.');
            const text=[];
            for(const cue of native.activeCues||[]){
              const value=(cue.getCueAsHTML?.().textContent||cue.text||'').trim();
              if(!value)continue;
              text.push(value);
              state.timeline.follow(cue,value,seen,video.currentTime);
            }
            render(text.join('\\n'));
          };
          events.signal.addEventListener('abort',()=>{
            if(native.mode==='hidden')native.mode=was;
          },{once:true});
          native.mode='hidden';
          native.addEventListener('cuechange',update,events);
          video.textTracks.addEventListener('removetrack',update,events);
          video.addEventListener('emptied',()=>endLiveCaptions('Video changed.'),events);
          video.addEventListener('ended',()=>endLiveCaptions(),events);
          video.addEventListener('seeked',update,events);
          const watch=setInterval(()=>{if(!video.isConnected||video.currentSrc!==original)update();},1000);
          events.signal.addEventListener('abort',()=>clearInterval(watch),{once:true});
          notice('Following live captions · '+language);
          update();
        }};
      }else if(mode!=='live')state.timed=startTimedCaptions`);
  swap('  timeline.live=(text,time,finished)=>{',`  timeline.follow=(cue,text,seen,time)=>{
    const start=cue.startTime,end=Number.isFinite(cue.endTime)?cue.endTime:time+2;
    if(!Number.isFinite(start)||start<0||!Number.isFinite(end)||end<=start)return;
    const prior=seen.get(cue);
    if(prior&&prior.start===start){prior.text=text;prior.end=end;return;}
    const row={start,end,text};
    seen.set(cue,row);
    timeline.rows.push(row);
    if(timeline.rows.at(-2)?.start>start)timeline.rows.sort((a,b)=>a.start-b.start);
    status();
  };
  timeline.live=(text,time,finished)=>{`);

  // Permit a short opening only at a pause following sustained audio.
  swap('let voiced=false,quiet=0;', 'let voiced=false,quiet=0,strong=0;');
  swap('if(peak>=512)voiced=true;', 'if(energy>=samples.length*260*260)strong++;if(peak>=512)voiced=true;');
  swap("  return buffer=>{\n    const samples=new Int16Array(buffer);", "  return (buffer,early=false)=>{\n    const samples=new Int16Array(buffer);");
  swap('return voiced && quiet>=3;', 'return voiced && quiet>=3 && (!early || strong>=5);');
  swap('state.adaptive && pause(data)', 'state.adaptive && pause(data,first&&state.quick&&frames.length<28)');
  swap('<label><input id="mp18-adaptive"', '<label title="Use the first clear pause. Shorter clips can reduce context."><input id="arc3-early" type="checkbox"> Early Sync at speech pauses</label><label><input id="mp18-adaptive"');
  swap('    const rolling=modes.value',`    const quick=hud.querySelector('#arc3-early');
    quick.parentElement.hidden=modes.value!=='sync';
    quick.disabled=!hud.querySelector('#mp18-adaptive').checked||hud.querySelector('#mp18-local').checked;
    const rolling=modes.value`);
  swap('  modes.onchange=resetControls;', "  hud.querySelector('#mp18-adaptive').addEventListener('change',resetControls);\n  modes.onchange=resetControls;");
  swap('state.sync=sync;state.native=native;',`state.sync=sync;
      state.quick=sync&&adaptive&&!local&&mode==='ahead'&&hud.querySelector('#arc3-early').checked;
      hud.querySelector('#arc3-early').disabled=true;
      state.native=native;`);
  swap('state.local?36:state.sync?28:22','state.local?36:state.quick?16:state.sync?28:22');
  return ui;
}
