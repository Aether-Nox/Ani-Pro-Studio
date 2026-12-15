function bindGPU18(hud,speech,cast){
  const heading=[...hud.querySelectorAll('strong')].find(el=>el.textContent.trim()==='Manga Pro 18.0');
  if(heading)heading.textContent='Manga Pro 18.gpu';
  const pane=document.createElement('details');
  pane.open=true;
  pane.style.cssText='background:#282341;color:#fff;margin:8px 0;padding:10px 12px;font:12px/1.5 system-ui;border-radius:12px';
  pane.innerHTML='<summary style="font-weight:700;cursor:pointer">GPU · v18.gpu</summary>'+
    '<div id="mp18-adapter" role="status" style="color:#b0f4e4">Checking WebGPU…</div>'+
    '<label style="display:block;color:white"><input type="checkbox" id="mp18-long" checked> Optimize continuous strips</label>'+
    '<label style="display:block;color:white"><input type="checkbox" id="mp18-voices"> Label voices on device</label>'+
    '<button type="button" id="mp18-gpu-options" style="color:#b0f4e4;cursor:pointer;background:transparent;border:none;padding:2px 0;text-decoration:underline">GPU settings and warm-up</button>';
  hud.querySelector('#mp-live-controls').before(pane);
  const q=id=>hud.querySelector('#mp18-'+id);
  const local=q('local'),voices=q('voices'),long=q('long');
  local.checked=true;
  speech.childNodes[1].textContent=' Local speech · Whisper Small GPU';
  speech.querySelector('small').textContent='Live and Look ahead. Falls back to Whisper Base on CPU. Same-language captions stay local. Otherwise Gemini receives text.';
  cast.querySelector('textarea').placeholder='Minsu | round glasses, red scarf = formal with elders';
  cast.querySelector('small').textContent='Use Name | visual clues = speech style. Clues are optional. Save terms sends selected profiles with future translation requests. Hover over a bubble for speaker matches.';
  const status=q('adapter');
  const prefs=globalThis.__mpGPUPrefs||{};
  local.checked=prefs.local!==false;
  voices.checked=prefs.voices===true;
  long.checked=prefs.long!==false;
  local.addEventListener('change',()=>{voices.disabled=!local.checked||hud.querySelector('#mp-mode').value==='track';});
  voices.addEventListener('change',e=>{
    if(e.isTrusted&&voices.checked&&local.checked&&prefs.preload!==false)
      void send17({action:'gpuPrepare',voices:true}).catch(()=>{});
  });
  q('gpu-options').onclick=e=>{if(e.isTrusted)void send17({action:'gpuSettings'});};
  send17({action:'gpuProbe'}).then(info=>{
    if(!status.textContent.startsWith('Checking'))return;
    status.textContent=info?.name?info.name+' · WebGPU'+(info.nvidia?'':' · check GPU settings'):'WebGPU unavailable · CPU fallback';
    if(info?.name && local.checked && prefs.preload!==false && window===window.top && captionVideo()){
      const loading=status.textContent+' · loading Whisper';
      status.textContent=loading;
      void send17({action:'gpuPrepare',voices:voices.checked}).then(ready=>{
        if(status.textContent===loading)status.textContent=ready?.name?ready.name+' · Whisper Small loaded':info.name+' · retry on Start';
      }).catch(()=>{if(status.textContent===loading)status.textContent='Whisper will load on Start';});
    }
  }).catch(()=>{status.textContent='GPU check unavailable';});
}
