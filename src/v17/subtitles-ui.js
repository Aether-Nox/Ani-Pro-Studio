let liveCaptions=null;

function endLiveCaptions(message='Subtitles stopped.') {
  const state=liveCaptions;
  if (!state) return;
  liveCaptions=null;
  state.port.disconnect();
  state.listeners.abort();
  state.observer?.disconnect();
  clearTimeout(state.expiry);
  state.host.remove();
  state.resetControls();
  state.status.textContent=message;
  if (state.hud.hidden && message!=='Subtitles stopped.') state.hud.hidden=false;
}

function bindSubtitleControls(hud) {
  const button=hud.querySelector('#mp-live');
  const status=hud.querySelector('#mp-live-status');
  if (window!==window.top) {
    hud.querySelector('#mp-live-controls').hidden=true;
    return;
  }
  const sourceList=hud.querySelector('#mp-source');
  const modes=hud.querySelector('#mp-mode');
  const shift=hud.querySelector('#mp-shift');
  for(const {value} of hud.querySelector('#target-lang-selector').options)
    if(![...sourceList.options].some(o=>o.value===value))sourceList.add(new Option(value,value));
  shift.oninput=()=>{hud.querySelector('#mp-shift-value').textContent=Number(shift.value).toFixed(1)+' s';};
  const descriptions={
    live:'Live stream or any tab audio. Captions appear as translation arrives.',
    ahead:'For seekable videos. Briefly pauses to translate ahead. Uses extra bandwidth.',
    track:'Uses the video’s own caption times and sends only caption text.'
  };
  function resetControls(){
    modes.disabled=sourceList.disabled=false;
    hud.querySelector('#mp17-cache').disabled=modes.value==='live';
    hud.querySelector('#mp17-adaptive').disabled=modes.value!=='ahead';
    button.textContent=modes.value==='live'?'Start live subtitles':modes.value==='track'?'Translate timed captions':'Start look-ahead subtitles';
    hud.querySelector('#mp-shift-row').hidden=modes.value==='live';
    status.textContent=descriptions[modes.value];
  }
  modes.onchange=resetControls;
  resetControls();
  button.onclick=event=>{
    if (!event.isTrusted) return;
    if (liveCaptions) return endLiveCaptions();
    const language=hud.querySelector('#target-lang-selector').value;
    const mode=modes.value,source=sourceList.value;
    const video=mode==='live'?null:captionVideo();
    if(mode!=='live' && !video){
      status.textContent='No video in this frame. Try Live tab audio.';
      return;
    }
    const series=series17();
    const adaptive=hud.querySelector('#mp17-adaptive').checked;
    const disclosure=mode==='live'?'Send all tab audio, including other sounds, to Gemini Live':
      mode==='track'?'Briefly pause playback and send this video’s caption text to Gemini':
      'Briefly pause playback, load a second silent audio stream at up to 4× speed and send upcoming audio clips to Gemini';
    if(!confirm(disclosure+' for '+language+' subtitles? API charges may apply. Stop at any time.'+(series?' Shared series terms will be sent to Gemini.':'')+(mode!=='live'&&hud.querySelector('#mp17-cache').checked?' Save timed subtitles locally on this device.':'')))return;
    try {
      const port=chrome.runtime.connect({name:'subtitles17:'+language+':'+source+':'+mode+':'+encodeURIComponent(series)});
      const host=document.createElement('div');
      const listeners=new AbortController();
      const state=liveCaptions={host,port,listeners,button,status,hud,resetControls};
      modes.disabled=sourceList.disabled=true;
      state.timeline=createTimeline(hud,mode,source,language,series);
      state.adaptive=adaptive;
      hud.querySelector('#mp17-cache').disabled=hud.querySelector('#mp17-adaptive').disabled=true;
      const liveStart=performance.now(),liveVideo=mode==='live'?captionVideo():null;
      const shadow=host.attachShadow({mode:'closed'});
      host.style.cssText='all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;background:transparent!important;';
      host.setAttribute('popover','manual');
      const line=document.createElement('div');
      line.dir='auto';
      line.style.cssText='position:absolute;transform:translateX(-50%);color:white;background:#080910df;padding:.2em .6em;border-radius:.3em;font:600 clamp(16px,2vw,36px)/1.32 system-ui,sans-serif;text-align:center;overflow-wrap:anywhere;text-shadow:0 1px 3px black;box-sizing:border-box;';
      const stop=document.createElement('button');
      stop.style.cssText='pointer-events:auto;position:absolute;top:14px;left:14px;color:white;background:#191927eb;border:1px solid #ffffff40;padding:8px 14px;border-radius:24px;cursor:pointer;font:600 13px system-ui,sans-serif';
      stop.textContent='● Live · Stop subtitles';
      stop.onclick=()=>endLiveCaptions();
      shadow.append(line,stop);
      document.documentElement.append(host);
      function showOverlay(){
        if (host.matches(':popover-open')) host.hidePopover();
        host.showPopover();
        position();
      }
      function position(){
        const boxes=video?[]:[...document.querySelectorAll('video')].filter(v=>!v.paused)
          .map(v=>v.getBoundingClientRect()).filter(r=>r.width>120 && r.bottom>0 && r.top<innerHeight)
          .sort((a,b)=>b.width*b.height-a.width*a.height);
        const box=video?.getBoundingClientRect() || boxes[0];
        const left=box?Math.max(0,box.left):0;
        const right=box?Math.min(innerWidth,box.right):innerWidth;
        line.style.left=(left+right)/2+'px';
        line.style.maxWidth=Math.max(140,(right-left)*0.88)+'px';
        line.style.width='max-content';
        line.style.bottom=Math.max(50,Math.min(innerHeight-90,innerHeight-(box?.bottom??innerHeight)+(box?.height??innerHeight)*0.09))+'px';
      }
      let phrase='',finished=false;
      function clear(){
        phrase='';
        line.hidden=true;
        line.textContent='';
      }
      clear();
      showOverlay();
      state.observer=new MutationObserver(()=>{
        if (!host.isConnected && liveCaptions===state) endLiveCaptions();
      });
      state.observer.observe(document.documentElement,{childList:true});
      host.addEventListener('toggle',()=>{
        if (liveCaptions===state && !host.matches(':popover-open')) endLiveCaptions();
      },{signal:listeners.signal});
      const opts={signal:listeners.signal,capture:true,passive:true};
      window.addEventListener('pagehide',()=>endLiveCaptions(),opts);
      document.addEventListener('fullscreenchange',showOverlay,opts);
      window.addEventListener('resize',position,opts);
      let positionFrame=0;
      window.addEventListener('scroll',()=>{
        if(!positionFrame)positionFrame=requestAnimationFrame(()=>{positionFrame=0;if(!opts.signal.aborted)position()});
      },opts);
      if(mode==='live')document.addEventListener('seeking',e=>{
        if(e.target instanceof HTMLVideoElement && e.isTrusted){
          clear();
          state.timeline.open=false;
          port.postMessage('seek');
        }
      },opts);
      function render(text){
        position();
        line.textContent=text;
        line.hidden=!text;
      }
      function notice(message){
        status.textContent=message;
        stop.textContent='● '+message+' · Stop';
      }
      button.textContent='Stop subtitles';
      status.textContent='Starting audio capture…';
      port.onDisconnect.addListener(()=>{
        if (liveCaptions===state) endLiveCaptions('Connection ended. Click the extension icon and retry.');
      });
      port.onMessage.addListener(msg=>{
        if (liveCaptions!==state) return;
        if (msg.stopped) return endLiveCaptions(msg.message);
        if(state.timed){
          if(msg.ready)state.timed.ready();
          else state.timed.accept(msg);
          return;
        }
        if(msg.text||msg.finished){
          const clock=liveVideo?.isConnected && !liveVideo.paused ? liveVideo.currentTime : (performance.now()-liveStart)/1000;
          state.timeline.live(msg.text,clock,msg.finished);
        }
        if (msg.clear) clear();
        if(msg.message)notice(msg.message);
        if (msg.finished) finished=true;
        if (!msg.text) return;
        if (finished) clear();
        finished=false;
        phrase+=msg.text;
        if (phrase.length>112) {
          const rest=phrase.slice(-90);
          const split=rest.search(/[\s。！？、]/u);
          phrase=split>=0 && split<32?rest.slice(split+1):rest;
        }
        render(phrase.trim());
        clearTimeout(state.expiry);
        state.expiry=setTimeout(clear,4200);
      });
      if(mode!=='live')state.timed=startTimedCaptions(state,video,source,mode,render,notice,shift);
    } catch {
      endLiveCaptions();
      status.textContent='Could not start subtitles. Reload the page and try again.';
    }
  };
}
