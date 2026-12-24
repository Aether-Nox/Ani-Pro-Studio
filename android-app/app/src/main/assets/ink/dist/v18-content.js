(()=>{if(globalThis.__mangaPro15Injected||globalThis.__mp18Injected)return;globalThis.__mp18Injected=true;globalThis.__mangaPro15Injected=true;
const gpuDocument18=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
function parseProfiles(value){
  return value.split(/\r?\n/).filter(row=>row.trim()).map(row=>{
    const split=row.indexOf('=');
    if(split<1||!row.slice(split+1).trim())throw Error('Use one Name = speech style per line.');
    const label=row.slice(0,split).trim();
    const cut=label.indexOf('|');
    const name=cut<0?label:label.slice(0,cut).trim();
    const look=cut<0?'':label.slice(cut+1).trim();
    return {name,voice:row.slice(split+1).trim(),...(look?{look}:{})};
  });
}
// A matching native track already has exact dialogue times. Never silently
// substitute it for a different language explicitly selected by the user.
function matchingTrack18(video,language,source){
  if(!video || (source!=='Auto' && source!==language))return null;
  const code={Japanese:'ja',Korean:'ko',English:'en',Russian:'ru',Chinese:'zh',Spanish:'es',
    German:'de',Portuguese:'pt',French:'fr',Indonesian:'id',Italian:'it',Hindi:'hi'}[language];
  if(!code)return null;
  const matches=[...video.textTracks].filter(t=>['captions','subtitles'].includes(t.kind) &&
    t.language?.toLowerCase().split('-')[0]===code);
  return matches.find(t=>t.mode==='showing') || matches[0] || null;
}
function bind18(hud){
  const details=document.createElement('details');
  details.className='panel-section';
  details.style.cssText='margin:0 0 8px;font-size:12px';
  details.innerHTML='<summary style="font-weight:bold;cursor:pointer">V18 · Local AI and review</summary>'+
    (globalThis.__mpGPU?'':'<label><input type="checkbox" id="mp18-long" checked> Optimize long manhwa strips</label><br>')+
    '<label><input id="mp18-deep" type="checkbox"> Check every slice for missed text</label>'+
    '<p>Standard mode checks empty results. Deep scan runs PaddleOCR locally alongside Gemini. One targeted review per slice or timed text batch can add API usage. Scores flag number, name and length issues.</p>'+
    '<p>Choose Edit bubbles, then Repair to reconstruct the selected text area with LaMa. This can take a minute on CPU. Click Undo to remove it. Export to keep it.</p>';
  hud.querySelector('#mp-live-controls').before(details);
  const speech=document.createElement('label');
  speech.style.cssText='display:block;font-size:12px;margin:6px 0';
  speech.innerHTML='<input type="checkbox" id="mp18-local"> Recognize audio locally · Whisper Base<br><small>Supports Live and 2× Look ahead. Match spoken and target languages for offline captions. Otherwise Gemini translates text. Slower on some devices.</small>';
  const direct=document.createElement('label');
  direct.style.cssText=speech.style.cssText;
  direct.innerHTML='<input type="checkbox" checked id="mp18-native"> Prefer captions already in the target language<br><small>Timed captions with source set to Auto or the target language. No Gemini request for a matching track.</small>';
  hud.querySelector('#mp-live').before(speech,direct);
  const names=document.createElement('details');
  names.style.cssText=speech.style.cssText;
  names.innerHTML='<summary>Subtitle names · local corrections</summary>'+
    '<textarea id="mp18-names" aria-label="Voice numbers and subtitle name corrections" maxlength="1600" rows="3" placeholder="1 = Yuna&#10;2 = Haru&#10;Yu-na = Yuna" style="width:100%;box-sizing:border-box"></textarea>'+
    '<small>Enter a voice number or exact spelling on the left. Applies to display and export in this tab. Check voice numbers each session. For translation guidance use Save terms.</small>';
  speech.after(names);
  const cast=document.createElement('label');
  cast.innerHTML='Character voices · one per line<textarea id="mp18-cast" rows="3" maxlength="8640" placeholder="Minsu = Gentle with friends, formal with elders" style="width:100%;box-sizing:border-box"></textarea><small>Save terms also saves these profiles. Selected profiles go to Gemini with translation requests.</small>';
  hud.querySelector('#mp18-terms').after(cast);
  if(globalThis.__mpGPU)bindGPU18(hud,speech,cast);
  else{
    const speakers=document.createElement('label');
    speakers.style.cssText=speech.style.cssText;
    speakers.innerHTML='<input type="checkbox" id="mp18-voices"> Distinguish speakers · experimental<br><small>Live and Look ahead. Local voice matching adds [Voice 1], [Voice 2] when available. Short or overlapping lines may be unlabeled or incorrect. No voice recordings saved.</small>';
    speech.after(speakers);
  }
}
// Display and export only. Never put user aliases into prompts or the cache.
function captionNames18(text,rules){
  if(!rules||!text)return text;
  const voices=new Map(),spellings=new Map();
  for(const row of rules.slice(0,1600).split(/\r?\n/).slice(0,32)){
    const pair=row.split('=').map(s=>s.trim());
    if(pair.length!==2||pair.some(s=>!s||s.length>48||/[\[\]<>\p{Cc}\p{Cf}]/u.test(s)))continue;
    if(/^[1-8]$/.test(pair[0]))voices.set(pair[0],pair[1]);
    else if(/\p{L}/u.test(pair[0]))spellings.set(pair[0],pair[1]);
  }
  // Match literal complete names once. Do not cascade replacements.
  const words=[...spellings.keys()].sort((a,b)=>b.length-a.length).map(w=>w.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&'));
  const find=words.length?new RegExp('(?<![\\p{L}\\p{N}_])(?:'+words.join('|')+')(?![\\p{L}\\p{N}_])','gu'):null;
  return text.split(/(\[Voice [1-8]\])/g).map((s,i)=>i%2?
    (voices.has(s[7])?'['+voices.get(s[7])+']':s):find?s.replace(find,m=>spellings.get(m)):s).join('');
}
const repairs18=new WeakMap();
function shape18(box){
  return ['ymin','xmin','ymax','xmax'].map(k=>Number(box.dataset[k]));
}
function repairFor(img,coords){
  const entry=repairs18.get(img)?.get(coords.join(','));
  if(!entry||!entry.box.isConnected||entry.source!==getRealImageSrc(img)||entry.box.closest('[data-mp-preview]'))return;
  if(shape18(entry.box).join(',')!==coords.join(','))return;
  return entry;
}
async function patchInput(img,coords,source){
  let element=img;
  function extract(){
    const w=element.naturalWidth||element.width,h=element.naturalHeight||element.height;
    const [t,l,b,r]=coords.map((v,i)=>v*(i%2?w:h)/1000);
    const bw=r-l,bh=b-t;
    if(!(bw>2&&bh>2))throw Error('Text area is too small.');
    const x=Math.max(0,Math.floor(l-bw*.55)),y=Math.max(0,Math.floor(t-bh*.7));
    const width=Math.min(w,Math.ceil(r+bw*.55))-x,height=Math.min(h,Math.ceil(b+bh*.7))-y;
    const c=document.createElement('canvas');c.width=c.height=512;
    c.getContext('2d').drawImage(element,x,y,width,height,0,0,512,512);
    return {image:c.toDataURL('image/png').split(',')[1],mask:[(t-y)/height,(l-x)/width,(b-y)/height,(r-x)/width]};
  }
  if(element instanceof HTMLImageElement || element instanceof HTMLCanvasElement){
    try{return extract();}catch{}
  }
  const response=await send17({action:'fetchImageAsDataUrl',imageUrl:source});
  if(!response.dataUrl)throw Error('Cannot read this image. Check site permissions.');
  element=new Image();element.src=response.dataUrl;await element.decode();
  return extract();
}
function addRepair(toolbar,box,bubble,img){return;
  const button=document.createElement('span');
  button.className='gemini-tb-btn';button.textContent='Repair';button.title='Restore artwork locally';
  toolbar.append(button);
  let pending=false;
  function remove(){
    const previous=box._mp18Repair;
    if(!previous)return;
    repairs18.get(img)?.delete(previous.key);
    previous.canvas.remove();
    delete box._mp18Repair;
    button.textContent='Repair';
  }
  box._mp18Remove=remove;
  button.onclick=async e=>{
    e.stopPropagation();
    if(!e.isTrusted||pending||isTranslating)return;
    const refit=()=>{
      const rect=getRenderedImageRect(img);
      fitBubbleElement(box,bubble,rect.width,rect.height);
    };
    if(box._mp18Repair){remove();refit();return;}
    const coords=shape18(box),key=coords.join(','),source=getRealImageSrc(img),run=generation;
    pending=true;button.textContent='Working…';
    try{
      const input=await patchInput(img,coords,source);
      const result=await send17({action:'paint18',...input});
      if(!result?.png)throw Error(result?.error||'Restoration failed.');
      const image=new Image();image.src='data:image/png;base64,'+result.png;await image.decode();
      if(run!==generation||!box.isConnected||shape18(box).join(',')!==key||source!==getRealImageSrc(img))return;
      const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
      canvas.getContext('2d').drawImage(image,0,0);
      canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;';
      box.style.isolation='isolate';box.prepend(canvas);
      if(!repairs18.has(img))repairs18.set(img,new Map());
      box._mp18Repair={key,canvas,box,source};
      repairs18.get(img).set(key,box._mp18Repair);
      button.textContent='Undo';
      refit();
      logToHUD('Local artwork repair · '+result.backend+' · '+(result.ms/1000).toFixed(1)+' s. Export to keep this change.');
    }catch(err){logToHUD('Artwork unchanged · '+err.message);}
    finally{pending=false;if(!box._mp18Repair)button.textContent='Repair';}
  };
}
function formatReview(result,n){
  if(!result||result.error||result.cacheMiss||result.fromCache)return;
  const tags=[];
  if(result.checkScore!=null)tags.push('checks '+result.checkScore+'/100');
  if(result.scanBackend)tags.push('OCR '+result.scanBackend);
  if(result.corrected)tags.push(result.corrected+' corrected');
  if(result.flagged)tags.push(result.flagged+' to review');
  if(result.scanUnavailable)tags.push('local detector unavailable');
  if(result.reviewFailed)tags.push('check crop manually');
  if(tags.length)logToHUD('Panel '+n+' · '+tags.join(' · '));
}

function bindGPU18(hud,speech,cast){
  const heading=[...hud.querySelectorAll('strong')].find(el=>el.textContent.trim()==='Manga Pro 18.2');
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

let activeSeries=null;
function series17(){
  return activeSeries && activeSeries.language===document.getElementById('target-lang-selector')?.value?activeSeries.name:'';
}
function send17(data){
  return chrome.runtime.sendMessage({action:'mp18',data:{...data,gpu:globalThis.__mpGPU===true,gpuRun:gpuDocument18+'-'+generation,boost:document.getElementById('mp18-long')?.checked,deepScan:data.action==='translateImage'&&!!document.getElementById('mp18-deep')?.checked,series:data.series??series17()}});
}
function report17(result,n){
  formatReview(result,n);if(result?.repeats)logToHUD('Panel '+n+' · '+result.repeats+' exact repeated slices reused.');
  if(!result||result.fromCache)return;
  if(result.savedSlices)logToHUD('Panel '+n+' · '+result.savedSlices+' fewer slices needed at full detail.');
  if(result.skipped)logToHUD('Panel '+n+' · skipped '+result.skipped+' uniform sections locally.');
  if(result?.recovered)logToHUD('Panel '+n+' · recovered '+result.recovered+' individual bubbles.');
  if(result?.memoryError)logToHUD('Series memory could not be updated. The translation is still available.');
}
function parseTermLines(text){
  const list=[],seen=new Set();
  for(const row of text.split(/\r?\n/)){
    if(!row.trim())continue;
    const split=row.indexOf('=');
    const source=row.slice(0,split).trim(),target=row.slice(split+1).trim();
    if(split<=0||!source||!target||source.length>60||target.length>90||seen.has(source)||list.length>=80)
      throw Error('Use up to 80 unique entries, one original = translation per line.');
    list.push({source,target});seen.add(source);
  }
  return list;
}
function bind17(hud){
  const main=hud.querySelector('#mp-live-controls');
  const memory=document.createElement('details');
  memory.className='panel-section';
  memory.style.cssText='margin:0 0 8px;font-size:12px';
  memory.innerHTML='<summary style="font-weight:700;cursor:pointer">Series memory · <span id="mp18-active">Off</span></summary>'+
    '<p>Use the same series name for its chapters and episodes. Terms are local and shared with Gemini during translation. Live mode reads saved terms.</p>'+
    '<input id="mp18-series" maxlength="80" placeholder="Series name" aria-label="Series name" style="width:100%">'+
    '<div style="display:flex;gap:6px;margin:6px 0"><button class="cute-btn btn-blue" id="mp18-load">Use series</button><button class="cute-btn btn-peach" id="mp18-off">Turn off</button></div>'+
    '<textarea id="mp18-terms" placeholder="Original name = Preferred translation" aria-label="Terms for this series" rows="4" style="width:100%;box-sizing:border-box"></textarea>'+
    '<small>Use series reloads all learned terms. Save pins the displayed list and replaces older entries.</small>'+
    '<div style="display:flex;gap:6px;margin:6px 0"><button class="cute-btn btn-green" id="mp18-save">Save terms</button><button class="cute-btn btn-salmon" id="mp18-forget">Forget series</button></div>'+
    '<output id="mp18-series-info" role="status"></output>';
  main.before(memory);
  const q=id=>hud.querySelector('#mp18-'+id);
  const language=()=>hud.querySelector('#target-lang-selector').value;
  function off(){
    activeSeries=null;
    q('cast').value='';q('active').textContent='Off';q('terms').value='';
    q('series-info').textContent='No series selected.';
  }
  function select(action){
    return async e=>{
      if(!e.isTrusted)return;
      try{
        if(liveCaptions || isTranslating)throw Error('Stop the current session before changing series.');
        const name=q('series').value.trim(),lang=language();
        if(!name)throw Error('Enter a series name.');
        if(action==='forget'&&!confirm('Forget saved terms for '+name+' in '+lang+'?'))return;
        const terms=action==='save'?parseTermLines(q('terms').value):[];
        if(action==='save'&&activeSeries?.name!==name)throw Error('Choose Use series before saving changes.');
        const res=await send17({action:action==='load'?'readMemory':'writeMemory',series:name,language:lang,terms,cast:action==='save'?parseProfiles(q('cast').value):[]});
        if(!res?.success)throw Error(res?.error||'Could not open series.');
        if(lang!==language()||q('series').value.trim()!==name)return;
        if(action==='forget')return off();
        activeSeries={name,language:lang};
        q('cast').value=(res.cast||[]).map(v=>v.name+(v.look?' | '+v.look:'')+' = '+v.voice).join('\n');
        q('terms').value=res.terms.map(t=>t.source+' = '+t.target).join('\n');
        q('active').textContent=name+' · '+lang;
        q('series-info').textContent=res.terms.length+' terms. Learning is active for this series.';
      }catch(err){q('series-info').textContent=err.message;}
    };
  }
  for(const action of ['load','save','forget'])q(action).onclick=select(action);
  q('off').onclick=off;
  q('series').oninput=off;
  hud.querySelector('#target-lang-selector').addEventListener('change',off);
  const tools=document.createElement('div');
  tools.innerHTML='<div style="display:flex;flex-wrap:wrap;gap:8px;font-size:11px;margin:6px 0">'+
    '<label><input id="mp18-adaptive" type="checkbox" checked> Adaptive 2×–4×</label>'+
    '<label><input id="mp18-cache" type="checkbox"> Save timed subtitles locally</label></div>'+
    '<div style="display:flex;gap:5px;align-items:center"><select id="mp18-format" aria-label="Subtitle export format" style="max-width:76px"><option value="srt">SRT</option><option value="ass">ASS</option><option value="vtt">VTT</option></select>'+
    '<button id="mp18-export" disabled class="cute-btn btn-peach">Export</button>'+
    '<button id="mp18-clear" class="cute-btn btn-salmon">Clear</button></div>'+
    '<small id="mp18-count" role="status">No translated lines yet</small>';
  main.append(tools);
  q('export').onclick=e=>{if(e.isTrusted)download17(hud);};
  q('clear').onclick=async e=>{
    if(!e.isTrusted)return;
    if(liveCaptions){q('count').textContent='Stop subtitles before clearing.';return;}
    if(!lastTimeline)return;
    if(!confirm('Clear this subtitle timeline and its saved copy, if present?'))return;
    if(lastTimeline.key){
      const res=await send17({action:'forgetCues',key:lastTimeline.key});
      if(!res?.success){q('count').textContent='Could not clear saved subtitles.';return;}
    }
    lastTimeline=null;q('count').textContent='Cleared';q('export').disabled=true;
  };
}
function addBubbleTools(toolbar,box,bubble,img){
  const button=document.createElement('span');
  button.className='gemini-tb-btn';button.title='Retranslate only this bubble';button.textContent='↻';
  toolbar.prepend(button);
  let busy=false;
  button.onclick=async event=>{
    event.stopPropagation();
    if(!event.isTrusted||busy||isTranslating||!consent())return;
    const source=getRealImageSrc(img),run=generation,original=bubble.textContent;
    const targetLang=document.getElementById('target-lang-selector').value;
    const {xmin,ymin,xmax,ymax}=box.dataset;
    const left=Math.max(0,xmin/1000-.006),top=Math.max(0,ymin/1000-.004);
    const cropRect={x:left,y:top,w:Math.min(1,xmax/1000+.006)-left,h:Math.min(1,ymax/1000+.004)-top};
    busy=true;button.textContent='…';
    try{
      const base64Data=await getBase64Image(img);
      if(!box.isConnected||run!==generation||getRealImageSrc(img)!==source)return;
      const result=await send17({action:'translateImage',imageUrl:source,base64Data,cropRect,recoverBubble:true,
        api:document.getElementById('api-selector').value,targetLang});
      if(!box.isConnected||run!==generation||getRealImageSrc(img)!==source||bubble.textContent!==original||
         targetLang!==document.getElementById('target-lang-selector').value)return;
      if(result.error||result.partial||result.truncated||result.translations?.length!==1)
        throw Error(result.error||'No single verified replacement. Original kept.');
      bubble.textContent=result.translations[0].translated;
      const rect=getRenderedImageRect(img);
      fitBubbleElement(box,bubble,rect.width,rect.height);
      const incomplete=img.dataset.mpPartial==='true';
      saveTranslationsState(img);
      if(incomplete)img.removeAttribute('data-translated');
      logToHUD('Recovered one bubble. Other translations preserved.');
    }catch(e){logToHUD('Bubble recovery · '+e.message);}
    finally{busy=false;button.textContent='↻';}
  };
}

;
// Timeline data stays in memory until the user opts into a local timed-video cache.
let lastTimeline=null;
function combineRanges(ranges){
  const out=[];
  for(const [a,b] of [...ranges].sort((l,r)=>l[0]-r[0])){
    if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b<=a)continue;
    const prev=out.at(-1);
    if(prev&&a<=prev[1]+.001)prev[1]=Math.max(prev[1],b);
    else out.push([a,b]);
  }
  return out.slice(-256);
}
function exportSubtitles(rows,format){
  const parts=(time,units)=>{
    const n=Math.max(0,Math.round(time*units));
    return [Math.floor(n/(3600*units)),Math.floor(n/(60*units))%60,Math.floor(n/units)%60,n%units];
  };
  const pad=(n,w=2)=>String(n).padStart(w,'0');
  const stamp=(time,ass=false)=>{
    const [h,m,s,f]=parts(time,ass?100:1000);
    return (ass?h:pad(h))+':'+pad(m)+':'+pad(s)+(ass?'.'+pad(f):(format==='vtt'?'.':',')+pad(f,3));
  };
  let data=format==='vtt'?'WEBVTT\n\n':'';
  if(format==='ass')data='[Script Info]\nScriptType: v4.00+\nPlayResX: 1280\nPlayResY: 720\n\n[V4+ Styles]\nFormat: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding\nStyle: Default,Arial,42,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,1,2,30,30,36,1\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n';
  let i=0;
  for(const c of [...rows].sort((a,b)=>a.start-b.start)){
    if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start<0||c.end<=c.start||!c.text?.trim())continue;
    const text=c.text.trim().replace(/\r/g,'').replace(/\n+/g,'\n');
    if(format==='ass'){
      const safe=text.replace(/[{}\\]/g,ch=>({'{':'｛','}':'｝','\\':'＼'})[ch]).replace(/\n/g,'\\N');
      data+='Dialogue: 0,'+stamp(c.start,true)+','+stamp(Math.max(c.end,c.start+.01),true)+',Default,,0,0,0,,'+safe+'\n';
    }else{
      const safe=text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
      data+=++i+'\n'+stamp(c.start)+' --> '+stamp(Math.max(c.end,c.start+.001))+'\n'+safe+'\n\n';
    }
  }
  return data;
}
function createTimeline(hud,mode,source,language,series,native){
  const local=mode!=='live'&&hud.querySelector('#mp18-cache').checked;
  const line=hud.querySelector('#mp18-count');
  const timeline=lastTimeline={rows:[],ranges:[],key:'',local,mode,language,series,source};
  let failure='';
  const status=()=>{
    if(lastTimeline!==timeline)return;
    line.textContent=timeline.rows.length+' lines'+(failure?' · '+failure:timeline.key?' · local cache':' · this session');
    hud.querySelector('#mp18-export').disabled=!timeline.rows.length;
  };
  status();
  timeline.load=async(video,track)=>{
    if(!local||!Number.isFinite(video.duration)||!video.currentSrc)return;
    try{
      const memory=series?await send17({action:'readMemory',series,language}):{};
      if(memory.error)throw Error();
      // Match the exact source, language, track, series and manual term revision.
      const data=[mode,native,...(globalThis.__mpGPU?['gpu',!!hud.querySelector('#mp18-voices')?.checked]:mode==='ahead'&&hud.querySelector('#mp18-voices')?.checked?['voices']:[]),mode==='ahead'&&hud.querySelector('#mp18-local').checked,language,source,series,memory.revision,video.dataset.inkSource||video.currentSrc,video.duration,
        track?.language,track?.label,track?[...track.cues].map(c=>[c.startTime,c.endTime,c.text]):null];
      timeline.key=await MangaCore.digest(new Blob([JSON.stringify(data)]));
      const res=await send17({action:'readCues',key:timeline.key});
      if(!res?.success)throw Error();
      timeline.rows=res.rows;
      timeline.ranges=combineRanges(res.ranges);
      status();
    }catch{failure='Cache unavailable';timeline.key='';status();}
  };
  timeline.commit=(rows,start,end)=>{
    // Replace overlapping cached windows on replay. A failed API call never commits.
    const keep=timeline.rows.filter(c=>c.end<=start||c.start>=end);
    const merged=new Map();
    for(const c of [...keep,...rows])merged.set(JSON.stringify([c.start,c.end,c.text]),c);
    timeline.rows=[...merged.values()].sort((a,b)=>a.start-b.start);
    timeline.ranges=combineRanges([...timeline.ranges,[start,end]]);
    status();
    if(timeline.key)send17({action:'writeCues',key:timeline.key,rows:timeline.rows,ranges:timeline.ranges})
      .then(r=>{if(!r?.success)throw Error();}).catch(()=>{failure='Cache write failed';status();});
  };
  timeline.live=(text,time,finished)=>{
    if(text){
      const last=timeline.rows.at(-1);
      if(!timeline.open||!last||time>last.end+1){
        if(last&&last.end>time)last.end=Math.max(last.start+.01,time);
        timeline.rows.push({start:time,end:time+2,text});
      }else{last.text+=text;last.end=time+2;}
      timeline.open=true;
      status();
    }
    if(finished)timeline.open=false;
  };
  return timeline;
}
function download17(hud){
  if(!lastTimeline?.rows.length)return;
  const format=hud.querySelector('#mp18-format').value;
  const offset=lastTimeline.mode==='live'?0:Number(hud.querySelector('#mp-shift').value);
  const names=hud.querySelector('#mp18-names').value;
  const rows=lastTimeline.rows.map(c=>({...c,text:captionNames18(c.text,names),start:Math.max(0,c.start+offset),end:c.end+offset}));
  const url=URL.createObjectURL(new Blob([exportSubtitles(rows,format)],{type:'text/plain;charset=utf-8'}));
  const a=document.createElement('a');
  a.href=url;a.download='Manga-Pro-'+lastTimeline.language+'.'+format;
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),3000);
}

;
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
    full=lines.length>=(opening?4:16)||end>now+(opening?10:40);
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
  let speed=state.adaptive&&!state.local?4:2, cacheReady=false, reading=false;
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
    notice(msg.hint || (isTrack?'Timed captions ready':'Look ahead · '+speed+'× · '+Math.max(0,Math.round(through-video.currentTime))+'s ready'));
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
    frames=frames.slice(-10);pause=openingPause();
    first=false;
    if(!final){
      const next=state.local?2:lookAheadRate(state.adaptive,through-video.currentTime,speed);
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
    state.port.postMessage(state.local?'warmSpeech':'warmCloud');
    if(!original.startsWith("blob:"+location.origin+"/")||video.mediaKeys||video.srcObject||!Number.isFinite(video.duration)||!video.seekable.length)
      return fail(unsupported);
    try{context=new AudioContext({sampleRate:state.adaptive&&!state.local?64000:32000});}
    catch{speed=2;state.adaptive=false;context=new AudioContext({sampleRate:32000});}
    if(context.sampleRate<64000&&!state.local){speed=2;state.adaptive=false;}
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
      const quick=state.adaptive && pause(data) && (first?frames.length>=(state.local?36:22):!state.local && through-video.currentTime<8 && frames.length>=60);
      if(quick || frames.length>=(first?(state.adaptive&&!state.local?68:60):110))flush();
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
    track=state.native||tracks.find(t=>code && t.language?.split('-')[0]===code) ||
      tracks.find(t=>t.mode==='showing') || tracks[0];
    if(state.native && !tracks.includes(state.native))return fail("The caption track changed. Restart subtitles.");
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

;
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
    live:'For the fastest start, pause the video, start Live and press Play when Listening appears.',
    ahead:'Gemini Look ahead reads a second audio stream and briefly pauses playback.',
    track:'Uses the video’s own caption times and sends only caption text.'
  };
  function resetControls(){
    hud.querySelector('#mp18-voices').disabled=modes.value==='track';
    hud.querySelector('#mp18-local').disabled=modes.value==='track';
    hud.querySelector('#mp18-native').parentElement.style.display=modes.value==='track'?'block':'none';
    hud.querySelector('#mp18-local').parentElement.style.display=modes.value==='track'?'none':'block';
    modes.disabled=sourceList.disabled=false;
    hud.querySelector('#mp18-cache').disabled=modes.value==='live';
    hud.querySelector('#mp18-adaptive').disabled=modes.value!=='ahead';
    button.textContent=modes.value==='live'?'Start live subtitles':modes.value==='track'?'Translate timed captions':'Start look-ahead subtitles';
    hud.querySelector('#mp-shift-row').hidden=modes.value==='live';
    status.textContent=modes.value!=='track'&&hud.querySelector('#mp18-local').checked?'Local Whisper · uncheck local recognition to use Gemini audio.':descriptions[modes.value];
  }
  hud.querySelector('#mp18-local').addEventListener('change',resetControls);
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
    const adaptive=hud.querySelector('#mp18-adaptive').checked;
    const local=mode!=='track'&&hud.querySelector('#mp18-local').checked;
    const native=mode==='track'&&hud.querySelector('#mp18-native').checked&&matchingTrack18(video,language,source);
    const offline=!!native||local&&language===source;
    const disclosure=native?'Use the existing timed captions on this device':local?((mode==='live'?'Process all tab sounds':'Briefly pause and read a second copy of the upcoming audio')+' on this device with Whisper'+(offline?'':' and send recognized text to Gemini')):mode==='live'?'Send all tab audio, including other sounds, to Gemini Live':
      mode==='track'?'Briefly pause playback and send this video’s caption text to Gemini':
      'Briefly pause playback, load a second silent audio stream at up to 4× speed and send upcoming audio clips to Gemini';
    if(!confirm(disclosure+' for '+language+' subtitles? '+(offline?'No Gemini request. ':'API charges may apply. ')+'Stop at any time.'+(series&&!offline?' Selected terms and voice profiles will go to Gemini.':'')+(mode!=='live'&&hud.querySelector('#mp18-cache').checked?' Save timed subtitles locally on this device.':'')))return;
    try {
      const port=chrome.runtime.connect({name:'subtitles18:'+language+':'+source+':'+mode+':'+encodeURIComponent(series)+(native?':native':local?(globalThis.__mpGPU?(hud.querySelector('#mp18-voices').checked?':voices':':gpu'):(hud.querySelector('#mp18-voices').checked?':localVoices':':local')):(mode!=='track'&&hud.querySelector('#mp18-voices').checked?':cloudVoices':':cloud'))});
      const host=document.createElement('div');
      const listeners=new AbortController();
      const state=liveCaptions={host,port,listeners,button,status,hud,resetControls};
      modes.disabled=sourceList.disabled=true;
      state.timeline=createTimeline(hud,mode,source,language,series,!!native);
      hud.querySelector('#mp18-voices').disabled=true;
      state.native=native;state.local=local;state.adaptive=adaptive;
      hud.querySelector('#mp18-native').disabled=true;
      hud.querySelector('#mp18-local').disabled=true;
      hud.querySelector('#mp18-cache').disabled=hud.querySelector('#mp18-adaptive').disabled=true;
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
      let positionedAt=-Infinity;
      function render(text){
        if(performance.now()-positionedAt>250){position();positionedAt=performance.now();}
        text=captionNames18(text,hud.querySelector('#mp18-names').value);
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
        if(msg.gpuStatus && globalThis.__mpGPU){hud.querySelector('#mp18-adapter').textContent=msg.gpuStatus;return;}
        if(msg.hint&&!msg.cues){notice(msg.hint);return;}
        if (msg.stopped) return endLiveCaptions(msg.message);
        if(state.timed){
          if(msg.ready)state.timed.ready();
          else state.timed.accept(msg);
          return;
        }
        if(msg.lateVoice){
          const last=state.timeline.rows.at(-1);
          if(!finished && phrase && state.timeline.open && last && !last.text.startsWith('[Voice ')){
            const label='[Voice '+msg.lateVoice+'] ';
            last.text=label+last.text;
            phrase=label+phrase;
            render(phrase.trim());
          }
          return;
        }
        if(msg.text||msg.finished){
          const clock=liveVideo?.isConnected && !liveVideo.paused ? liveVideo.currentTime : (performance.now()-liveStart)/1000;
          state.timeline.live(msg.text,clock,msg.finished);
        }
        if (msg.clear){clear();state.timeline.open=false;}
        if(msg.message)notice(msg.message);
        if (msg.finished) finished=true;
        if (!msg.text) return;
        if (finished) clear();
        finished=false;
        phrase+=msg.text;
        if (phrase.length>112) {
          const tag=phrase.match(/^\[Voice [1-8]\] /)?.[0]||'';
          const rest=phrase.slice(-90);
          const split=rest.search(/[\s。！？、]/u);
          phrase=tag+(split>=0 && split<32?rest.slice(split+1):rest);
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

;
// content.js
// Only accept progress for this exact request and this document.
const panelProgress = new Map();
function startPanelProgress(img,src,panelNo,live){
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
  const started=Date.now();
  const row=document.createElement('div');
  document.getElementById('mp-panel-progress')?.appendChild(row);
  let sequence=0,stage='Reading image',done=0,total=0,calls=0,preview=null;
  const current=()=>live() && img.isConnected && getRealImageSrc(img)===src;
  function draw(){
    const details=total?done+'/'+total+' slices':stage;
    const attempts=calls?' · '+calls+' API '+(calls===1?'call':'calls'):'';
    row.textContent='Panel '+panelNo+' · '+details+attempts+' · '+Math.floor((Date.now()-started)/1000)+'s';
  }
  function removePreview(){
    if(!preview)return;
    preview.remove();
    if(img._linkedOverlay===preview){
      delete img._linkedOverlay;
      mountedOverlays.delete(img);
      overlayResize.unobserve(img);
    }
    preview=null;
  }
  function receive(msg){
    if(!current() || msg.sequence<=sequence)return;
    sequence=msg.sequence;
    stage=msg.stage??stage;
    total=msg.total??total;
    done=msg.done??done;
    calls=msg.calls??calls;
    draw();
    // A preview cannot replace manual edits, be exported or mark a panel complete.
    if(!msg.preview?.length || (img._linkedOverlay && img._linkedOverlay!==preview))return;
    mountTranslations(img,msg.preview,null,true);
    preview=img._linkedOverlay;
    preview.inert=true;
    preview.dataset.mpPreview='true';
  }
  draw();
  const clock=setInterval(()=>{
    if(!current())finish();
    else draw();
  },1000);
  function finish(){
    clearInterval(clock);
    panelProgress.delete(id);
    row.remove();
    removePreview();
  }
  const progress={id,receive,finish};
  panelProgress.set(id,progress);
  return progress;
}

// Only denied origins, never chapter URLs. This set disappears with the document.
const missingImageHosts=new Set();
chrome.runtime.onMessage.addListener((request, sender, respond) => {
  if(request.action==='readerImageHosts'&&sender.id===chrome.runtime.id&&
     sender.url?.startsWith(chrome.runtime.getURL(''))){
    respond([...missingImageHosts]);return;
  }
  if(request.action==='panelProgress' && sender.id===chrome.runtime.id){
    panelProgress.get(request.progressId)?.receive(request);
    return;
  }
  if (request.action === "initTranslation" && sender.id === chrome.runtime.id) { const hud=document.getElementById("gemini-manga-hud"); if(request.toggle&&hud&&!hud.hidden){hideReaderHUD();}else initHUD(); respond({success:true}); }
});

let studioPrefs=MangaCore.studioPrefs({});
const mpIcons={tools:'M4 20 16 8M12 4l1.5 3.5L17 9l-3.5 1.5L12 14l-1.5-3.5L7 9l3.5-1.5L12 4ZM19 3v4m-2-2h4M4 5v4M2 7h4',settings:'M4 7h16M4 12h16M4 17h16M8 5v4m8 1v4m-5 1v4',minimize:'M5 12h14',close:'M6 6l12 12M18 6 6 18'};
function updateToolbar(){const hud=document.getElementById('gemini-manga-hud');if(!hud)return;const labels={tools:'Translation tools',settings:'Appearance & settings',minimize:'Hide dashboard',close:'Stop and hide'};const pack=studioPrefs.icons;const styles=[{w:1.7},{w:1.8,dec:'M12 1.5l1 2 2 .5-1.5 1.5.3 2L12 6l-1.8 1 .3-2L9 4l2-.5Z'},{w:1.4,dec:'M20 3a3 3 0 1 0 1 5'},{w:2.1,dec:'M3 18v3h3M18 3h3v3'},{w:2.6,dec:'M2 22h7'},{w:1.25,dec:'M2 4h20v16H2Z'},{w:1.6,dec:'M3 21c5-1 8-4 9-8'},{w:2.5,dec:'M2 2h3v3H2Z'},{w:1.65,dec:'M3 3h18v18H3Z'},{w:2,dec:'M3 4l3-2 3 2M15 4l3-2 3 2'},{w:1.5,dec:'M19 2v5m-2.5-2.5h5'},{w:1.1}];const v=styles[pack]||styles[0];for(const [name,d] of Object.entries(mpIcons)){const btn=document.getElementById('hud-'+name+'-btn');if(!btn)continue;btn.setAttribute('aria-label',labels[name]);btn.title=labels[name];const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width',String(v.w));svg.setAttribute('stroke-linecap',pack===7?'square':'round');svg.setAttribute('stroke-linejoin',pack===7?'miter':'round');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',d);svg.append(path);if(v.dec&&['tools','settings'].includes(name)){const accent=document.createElementNS(svg.namespaceURI,'path');accent.setAttribute('d',v.dec);accent.setAttribute('opacity','.45');svg.append(accent);}btn.replaceChildren(svg);}}
let chapterSnapshot=null,checkpointSave=Promise.resolve(),resumePolicyLoaded=false,autoBooted=false,checkpointWarned=false,readingTimer=null;
function panelSnapshot(chapter,numbering){const panels={};for(const img of chapter.slice(0,500)){const i=numbering.get(img);if(!i||i>500)continue;panels[i]={state:['true','empty'].includes(img.dataset.translated)?'complete':img.dataset.mpPartial==='true'?'partial':img.dataset.mpFailed==='true'?'failed':'pending',saved:Number(img.dataset.mpSaved)||0,total:Number(img.dataset.mpTotal)||0};}return {title:document.title,total:Math.min(chapter.length,500),panels,scroll:window.scrollY};}
function showCheckpoints(state){const target=document.getElementById('mp-checkpoint-list');if(!target||!state)return;const p=state.panels||{},counts={complete:0,partial:0,failed:0,pending:0};for(let i=1;i<=state.total;i++)counts[p[i]?.state||'pending']++;document.getElementById('mp-checkpoint-summary').textContent=`${counts.complete} complete · ${counts.partial} partial · ${counts.failed} failed · ${counts.pending} pending`;if(!document.getElementById('mp-checkpoint-details')?.open)return;const frag=document.createDocumentFragment();for(let i=1;i<=Math.min(state.total,500);i++){const r=p[i]||{state:'pending'},b=document.createElement('button');b.type='button';b.className='mp-checkpoint-card';b.dataset.state=r.state;b.textContent=`${i}${r.state==='partial'?' · '+r.saved+'/'+r.total:''}`;b.title=`Panel ${i}: ${r.state}`;b.onclick=e=>{if(e.isTrusted&&!isTranslating&&!clearingChapterCache){document.getElementById('mp-resume-from').value=String(i);logToHUD(`Resume starting at panel ${i}. Press Start to proceed.`);}};frag.append(b);}target.replaceChildren(frag);}
function persistChapterSnapshot(snapshot){checkpointSave=checkpointSave.catch(()=>{}).then(async()=>{const r=await send17({action:'saveResumeState',state:snapshot});if(!r?.success)throw new Error(r?.error||'Checkpoint metadata not saved');}).catch(()=>{if(!checkpointWarned){checkpointWarned=true;logToHUD('Could not save chapter progress metadata. Image cache is separate.','#fdcb6e');}});}
function saveChapterProgress(chapter,numbering,cacheOnly=false){const next=panelSnapshot(chapter,numbering);next.settings=cacheOnly?(chapterSnapshot?.settings||currentTranslationSettings()):currentTranslationSettings();if(cacheOnly&&chapterSnapshot?.total===next.total){for(const [i,r] of Object.entries(chapterSnapshot.panels||{})){if(['complete','partial'].includes(r.state)&&['pending','failed'].includes(next.panels[i]?.state))next.panels[i]=r;}}chapterSnapshot=next;showCheckpoints(chapterSnapshot);persistChapterSnapshot(chapterSnapshot);}
function bindReadingProgress(){window.addEventListener('scroll',()=>{if(!chapterSnapshot)return;clearTimeout(readingTimer);readingTimer=setTimeout(()=>{if(!chapterSnapshot)return;chapterSnapshot={...chapterSnapshot,scroll:window.scrollY,at:Date.now()};persistChapterSnapshot(chapterSnapshot);},1250);},{passive:true});}
function currentTranslationSettings(){return {lang:document.getElementById('target-lang-selector').value,api:document.getElementById('api-selector').value,slicing:document.getElementById('slice-panels-cb').checked,detail:document.getElementById('detail-cb').checked,context:document.getElementById('context-cb').checked};}

        addEventListener('inkChapterChanged',()=>{
          closeReaderHUD();
          clearTimeout(readingTimer);
          chapterSnapshot=null;activeSeries=null;lastTimeline=null;
          const list=document.getElementById('mp-checkpoint-list');
          if(document.getElementById('mp-resume-from'))document.getElementById('mp-resume-from').value=1;
          if(list)list.replaceChildren();
          for(const node of document.querySelectorAll('.gemini-translation-overlay'))node.remove();
        });
        async function loadChapterControls(){try{const r=await send17({action:'resumeState'});if(r?.state&&!chapterSnapshot){chapterSnapshot=r.state;showCheckpoints(r.state);if(!isTranslating&&r.state.settings){const q=r.state.settings;for(const [id,v] of Object.entries({'target-lang-selector':q.lang,'api-selector':q.api,'slice-panels-cb':q.slicing,'detail-cb':q.detail,'context-cb':q.context})){const e=document.getElementById(id);if(e&&v!==undefined){if(e.type==='checkbox')e.checked=Boolean(v);else if([...e.options].some(o=>o.value===v))e.value=v;}}}}const policy=await send17({action:'getResumePolicy'});if(policy?.success){document.getElementById('mp-auto-resume').value=policy.mode;resumePolicyLoaded=true;}}catch{}}
async function autoResumeBoot(){if(autoBooted)return;autoBooted=true;const bootGeneration=generation;try{const p=await send17({action:'getResumePolicy'});if(generation!==bootGeneration||isTranslating||clearingChapterCache||!p?.success||!['cache','resume'].includes(p.mode))return;initHUD();const v=p.settings||{};for(const [id,value] of Object.entries({'target-lang-selector':v.lang,'api-selector':v.api,'slice-panels-cb':v.slicing,'detail-cb':v.detail,'context-cb':false})){const e=document.getElementById(id);if(e&&value!==undefined){if(e.type==='checkbox')e.checked=Boolean(value);else e.value=String(value);}}const restored=await startTranslation(true,true,'refresh policy');if(p.mode==='resume'&&restored===true&&generation===bootGeneration+2&&!isTranslating&&!clearingChapterCache){uploadConsent=true;await startTranslation(true,false,'refresh policy');}}catch(e){console.warn('[Manga Pro] Resume unavailable:',e.message);}}
function applyStudio(){const hud=document.getElementById('gemini-manga-hud');if(!hud)return;MangaCore.applyTheme(hud,studioPrefs);const mascot=hud.querySelector('#studio-symbol');if(mascot)mascot.textContent=MangaCore.themes[studioPrefs.theme][5];for(const [id,v] of Object.entries({'studio-theme':studioPrefs.theme,'studio-layout':studioPrefs.layout,'studio-batch':studioPrefs.batch,'studio-priority':studioPrefs.priority,'studio-mask':studioPrefs.mask,'studio-motion':studioPrefs.reducedMotion,'studio-icons':studioPrefs.icons,'studio-toolbar':studioPrefs.toolbar,'studio-fontpack':studioPrefs.fontPack,'studio-sfxscale':studioPrefs.sfxScale,'studio-boundary':studioPrefs.boundary})){const e=document.getElementById(id);if(e){if(e.type==='checkbox')e.checked=v;else e.value=String(v);}}updateToolbar();refreshReader();}
function changeStudio(){studioPrefs=MangaCore.studioPrefs({...studioPrefs,icons:Number(document.getElementById('studio-icons').value),toolbar:Number(document.getElementById('studio-toolbar').value),fontPack:Number(document.getElementById('studio-fontpack').value),sfxScale:Number(document.getElementById('studio-sfxscale').value),boundary:document.getElementById('studio-boundary').checked,theme:Number(document.getElementById('studio-theme').value),layout:Number(document.getElementById('studio-layout').value),batch:document.getElementById('studio-batch').checked,priority:document.getElementById('studio-priority').checked,mask:document.getElementById('studio-mask').checked,reducedMotion:document.getElementById('studio-motion').checked});applyStudio();send17({action:'setStudioPrefs',prefs:studioPrefs}).catch(()=>{});}
const readerPrefs={mode:'smart',sfx:'outline',font:.75,opacity:1,padding:0,dark:false,workers:0};
let showOriginal=false,editMode=false,prefsRevision=0;
function hideReaderHUD(){const hud=document.getElementById('gemini-manga-hud');if(hud)hud.hidden=true;editMode=false;refreshReader();}
function closeReaderHUD(){endLiveCaptions();stopTranslation();disableAutoScrollWatcher();hideReaderHUD();const auto=document.getElementById('auto-translate-cb');if(auto)auto.checked=false;editMode=false;refreshReader();}
function refreshReader(){for(const [img,state] of mountedOverlays){const el=state.overlayContainer;if(editMode)for(const box of el.querySelectorAll('.gemini-bounding-box'))box._mp18Attach?.();el.classList.toggle('manga-show-original',showOriginal);el.classList.toggle('manga-edit-mode',editMode&&!showOriginal);const r=getRenderedImageRect(img);if(!showOriginal)refitAllBubblesInOverlay(el,r.width,r.height);}const btn=document.getElementById('reader-original-btn');if(btn)btn.textContent=showOriginal?'Show translation':'Show original';const edit=document.getElementById('reader-edit-btn');if(edit)edit.textContent=editMode?'Finish editing':'Edit bubbles';}
function regionStyle(box){const kind=box.dataset.textType||'dialogue',override=box.dataset.renderMode;return MangaCore.styleRegion(kind,Number(box.dataset.surface),override||readerPrefs.mode,override?(['smart','soft','topcaption','fulloutline'].includes(override)?'outline':override):readerPrefs.sfx,readerPrefs.dark);}
function readReaderControls(){return {mode:document.getElementById('reader-mode').value,sfx:document.getElementById('reader-sfx').value,font:Number(document.getElementById('reader-font').value),opacity:Number(document.getElementById('opacity-slider').value),padding:Number(document.getElementById('reader-padding').value),dark:document.getElementById('dark-theme-cb').checked,workers:Number(document.getElementById('panel-workers').value)};}
function syncReaderControls(){for(const [id,v] of Object.entries({'reader-mode':readerPrefs.mode,'reader-sfx':readerPrefs.sfx,'reader-font':readerPrefs.font,'opacity-slider':readerPrefs.opacity,'reader-padding':readerPrefs.padding,'panel-workers':readerPrefs.workers})){const el=document.getElementById(id);if(el)el.value=String(v);}const dark=document.getElementById('dark-theme-cb');if(dark)dark.checked=readerPrefs.dark;refreshReader();}
function changeReaderPrefs(){prefsRevision++;Object.assign(readerPrefs,readReaderControls());refreshReader();send17({action:'setReaderPrefs',prefs:{...readerPrefs}}).catch(()=>{});}
let isTranslating = false;
let isPaused = false;
let shouldStop = false;
let currentChapterQueue = [];
let queueIndex = 0;
let generation = 0;
let clearingChapterCache=false;
function lockQueueControls(busy){for(const id of ["ctrl-restore-btn","ctrl-viewport-btn","ctrl-restart-btn","ctrl-clear-cache","mp-resume-from","mp-auto-resume","target-lang-selector","api-selector","slice-panels-cb","detail-cb","context-cb","panel-workers","studio-priority","studio-batch"]){const el=document.getElementById(id);if(el)el.disabled=busy;}}
let uploadConsent=false;
function consent(){if(uploadConsent)return true;uploadConsent=confirm("Translate selected artwork using Gemini? Image pixels and optional prior dialogue will be sent to Google. Failed requests may be retried with other configured Gemini keys. Charges may apply. You can stop at any time.");return uploadConsent;}
let autoObserver = null;
let autoScrollListener = null;
let debounceTimer = null;
let isLassoActive = false;
let hudGlobalListenersBound = false;

// Dragging state for HUD window
let hudDragState = {
  isDragging: false,
  initialX: 0,
  initialY: 0,
  xOffset: 0,
  yOffset: 0
};

// Centralized registry of mounted overlays (prevents RAF memory leaks)
const mountedOverlays = new Map(); // imgElement -> { overlayContainer, lastW, lastH, lastTop, lastLeft }
let globalSyncLoopId = null;

function injectOverlayStyles() {
  if (document.getElementById("gemini-manga-overlay-styles")) return;
  const style = document.createElement("style");
  style.id = "gemini-manga-overlay-styles";
  style.textContent = `
    #gemini-manga-hud[hidden] { display:none !important; }
    .gemini-translation-overlay.manga-show-original { display:none !important; }
    .gemini-translation-overlay:not(.manga-edit-mode) .gemini-bounding-box { pointer-events:none !important; }
    .gemini-translation-overlay:not(.manga-edit-mode) .gemini-bubble-toolbar,
    .gemini-translation-overlay:not(.manga-edit-mode) .gemini-resize-handle { display:none !important; }
    .gemini-translation-overlay:not(.manga-edit-mode) .gemini-text-bubble { outline:none !important; }
    .gemini-translation-overlay:not(.manga-edit-mode) .gemini-bounding-box[data-render-hidden="true"] { visibility:hidden !important; }
    .gemini-bounding-box {
      position: absolute;
      transform: translate(-50%, -50%);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: max-content;
      height: max-content;
      pointer-events: auto;
      z-index: 10;
      user-select: none;
      transition: box-shadow 0.15s ease;
    }
    .gemini-bounding-box:hover,
    .gemini-bounding-box.is-interacting {
      z-index: 99999 !important;
    }
    .gemini-bounding-box:hover .gemini-text-bubble,
    .gemini-bounding-box.is-interacting .gemini-text-bubble {
      outline: 2px dashed #ff8b94;
      outline-offset: 1px;
    }
    .gemini-bubble-toolbar {
      position: absolute;
      bottom: calc(100% + 2px);
      left: 50%;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 3px;
      background: rgba(45, 52, 54, 0.94);
      color: #fff;
      padding: 3px 6px;
      border-radius: 8px;
      box-shadow: 0 2px 8px rgba(0,0,0,0.25);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s ease;
      white-space: nowrap;
      z-index: 100000;
      font-family: 'Quicksand', sans-serif;
      font-size: 11px;
      font-weight: 700;
    }
    .gemini-bubble-toolbar::after {
      content: "";
      position: absolute;
      left: -10px;
      right: -10px;
      top: 100%;
      height: 14px;
      background: transparent;
    }
    .gemini-bounding-box:hover .gemini-bubble-toolbar,
    .gemini-bounding-box.is-interacting .gemini-bubble-toolbar {
      opacity: 1;
      pointer-events: auto;
    }
    .gemini-tb-btn {
      cursor: pointer;
      padding: 1px 4px;
      border-radius: 4px;
      line-height: 1.2;
      user-select: none;
      transition: background 0.12s;
    }
    .gemini-tb-btn:hover {
      background: rgba(255, 183, 178, 0.35);
    }
    .gemini-tb-drag {
      cursor: grab;
      color: #ffb7b2;
      font-size: 12px;
      padding: 1px 5px;
    }
    .gemini-tb-drag:active {
      cursor: grabbing;
    }
    .gemini-resize-handle {
      position: absolute;
      right: -6px;
      bottom: -6px;
      width: 14px;
      height: 14px;
      background: #ff9aa2;
      border: 2px solid #fff;
      border-radius: 50%;
      cursor: nwse-resize;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.15s ease, transform 0.15s ease;
      z-index: 100001;
      box-shadow: 0 1px 4px rgba(0,0,0,0.3);
    }
    .gemini-bounding-box:hover .gemini-resize-handle,
    .gemini-bounding-box.is-interacting .gemini-resize-handle {
      opacity: 1;
      pointer-events: auto;
    }
    .gemini-resize-handle:hover {
      transform: scale(1.2);
    }
    .gemini-bounding-box.is-peeking .gemini-text-bubble {
      opacity: 0 !important;
    }
  `;
  document.head.appendChild(style);
}

window.addEventListener("gemini-font-loaded", () => {
  for (const [, state] of mountedOverlays.entries()) {
    if (state.lastW > 0 && state.lastH > 0) {
      refitAllBubblesInOverlay(state.overlayContainer, state.lastW, state.lastH);
    }
  }
});

let overlayHooks=false;
const overlayResize=new ResizeObserver(()=>startGlobalOverlaySync());
function startGlobalOverlaySync() {
  if(!overlayHooks){overlayHooks=true;window.addEventListener("scroll",startGlobalOverlaySync,{passive:true,capture:true});window.addEventListener("resize",startGlobalOverlaySync,{passive:true});document.addEventListener("load",startGlobalOverlaySync,true);new MutationObserver(m=>{if(m.some(x=>!(x.target instanceof Element)||!x.target.closest(".gemini-translation-overlay,#gemini-manga-hud")))startGlobalOverlaySync();}).observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["src","srcset","style","class"]});}
  if (globalSyncLoopId) return;

  function tick() {
    if (mountedOverlays.size === 0) {
      globalSyncLoopId = null;
      return;
    }

    const docRect = document.documentElement.getBoundingClientRect();

    for (const [imgElement, state] of mountedOverlays.entries()) {
      const { overlayContainer } = state;
      if (!imgElement.isConnected || !overlayContainer.isConnected) {
        overlayContainer.remove();
        mountedOverlays.delete(imgElement);overlayResize.unobserve(imgElement);
        continue;
      }

      if(imgElement.dataset.translatedSrc&&imgElement.dataset.translatedSrc!==getRealImageSrc(imgElement)){overlayContainer.remove();mountedOverlays.delete(imgElement);overlayResize.unobserve(imgElement);delete imgElement._linkedOverlay;delete imgElement.dataset.translated;delete imgElement.dataset.translationMap;continue;}
      const rect = getRenderedImageRect(imgElement);
      if (rect.width < 10 || rect.height < 10 || rect.bottom < -300 || rect.top > innerHeight+300) {
        overlayContainer.style.visibility = "hidden";
        continue;
      }

      overlayContainer.style.visibility = "visible";

      const docTop = Math.round(rect.top - docRect.top);
      const docLeft = Math.round(rect.left - docRect.left);
      const w = Math.round(rect.width);
      const h = Math.round(rect.height);

      if (
        state.lastTop !== docTop ||
        state.lastLeft !== docLeft ||
        state.lastW !== w ||
        state.lastH !== h
      ) {
        overlayContainer.style.top = `${docTop}px`;
        overlayContainer.style.left = `${docLeft}px`;
        overlayContainer.style.width = `${w}px`;
        overlayContainer.style.height = `${h}px`;

        const sizeChanged = Math.abs(state.lastW - w) > 2 || Math.abs(state.lastH - h) > 2;
        state.lastTop = docTop;
        state.lastLeft = docLeft;
        state.lastW = w;
        state.lastH = h;

        if (sizeChanged) {
          refitAllBubblesInOverlay(overlayContainer, w, h);
        }
      }
    }

    globalSyncLoopId = null;
  }

  globalSyncLoopId = requestAnimationFrame(tick);
}

// Window capture cannot see clicks delivered to a different document.
// Recognize empty interstitial links and injected, full-viewport blank frames
// only above artwork. Never examine cross-origin documents or dismiss dialogs.
function watchPanelShields(hud){
  if(window!==window.top||!/^https?:$/.test(location.protocol))return;
  const toggle=hud.querySelector('#mp-guard-art'),marked=new Set();
  const style=document.createElement('style');
  style.textContent='[data-mp-panel-shield],[data-mp-panel-shield] *{pointer-events:none!important;visibility:hidden!important}';
  let timer;
  const enabled=()=>hud.isConnected&&!hud.hidden&&toggle.checked&&
    (!hud.dataset.ink||hud.dataset.ink==='comics');
  const protectedUI='dialog,[role=dialog],[aria-modal=true],#onetrust-consent-sdk,[id^="onetrust-"],form,button,input,video,audio';
  function shield(el){
    if(!el?.isConnected||el.closest(protectedUI)||el.closest('#gemini-manga-hud'))return;
    const frame=el.tagName==='IFRAME';
    const layer=frame&&getComputedStyle(el).position!=='fixed'?el.parentElement:el;
    if(!layer||layer===document.body||layer===document.documentElement)return;
    const css=getComputedStyle(layer);
    if(css.position!=='fixed'||!(Number(css.zIndex)>=100000)||css.backgroundImage!=='none'||
       css.backgroundColor!=='rgba(0, 0, 0, 0)'||layer.querySelector(protectedUI))return;
    const r=el.getBoundingClientRect();
    if(r.left>4||r.top>4||r.right<innerWidth-24||r.bottom<innerHeight-24)return;
    if(frame){
      if((el.getAttribute('src')||'about:blank')!=='about:blank'||el.hasAttribute('srcdoc')||
         !/^(?:offer|ad|advertisement)?$/i.test(el.title.trim())||el.hasAttribute('aria-label')||
         (layer!==el&&layer.childElementCount!==1))return;
      const doc=el.contentDocument;
      if(!doc?.body||doc.URL!=='about:blank'||doc.querySelector(protectedUI+',textarea,select,canvas,iframe')||
         doc.body.innerText.length>160||/consent|privacy|cookies|sign in|verify|age gate/i.test(doc.body.innerText))return;
    }else if(el.tagName!=='A'||el.textContent.trim()||el.children.length||!el.href)return;
    return layer;
  }
  function scan(){
    timer=0;
    for(const el of marked)if(!el.isConnected)marked.delete(el);
    if(!enabled())return;
    for(const fx of [.35,.55]){
      const stack=document.elementsFromPoint(innerWidth*fx,innerHeight*.5);
      const art=stack.findIndex(el=>el.matches('img,canvas')&&el.width>=200&&el.height>=150);
      if(art<=0)continue;
      for(const el of stack.slice(0,art)){
        if(!el.matches('a,iframe'))continue;
        const layer=shield(el);
        if(!layer||marked.size>=12)continue;
        layer.setAttribute('data-mp-panel-shield','');
        marked.add(layer);
      }
    }
  }
  function schedule(){if(!timer)timer=setTimeout(scan,120);}
  const changes=new MutationObserver(records=>{
    if(!hud.isConnected)return sync();
    if(records.some(r=>!hud.contains(r.target)&&r.addedNodes.length))schedule();
  });
  function sync(){
    changes.disconnect();
    clearTimeout(timer);timer=0;
    for(const el of marked)el.removeAttribute('data-mp-panel-shield');
    marked.clear();style.remove();
    window.removeEventListener('scroll',schedule,true);
    document.removeEventListener('load',schedule,true);
    if(!enabled())return;
    (document.head||document.documentElement).append(style);
    changes.observe(document.body,{childList:true,subtree:true});
    window.addEventListener('scroll',schedule,{capture:true,passive:true});
    document.addEventListener('load',schedule,true);
    scan();
  }
  toggle.addEventListener('change',sync);
  new MutationObserver(sync).observe(hud,{attributes:true,attributeFilter:['hidden','data-ink']});
  sync();
}

// Keep page click handlers and linked ad overlays off comic-sized artwork.
// Leave controls, bubble editing, selection, modified clicks and scrolling alone.
function guardPanelClick(event){
  if(!event.isTrusted||event.button!==0||event.ctrlKey||event.shiftKey||event.altKey||event.metaKey||
     isLassoActive||editMode||hudDragState.isDragging)return;
  const hud=document.getElementById('gemini-manga-hud');
  if(!hud||hud.hidden||(hud.dataset.ink&&hud.dataset.ink!=='comics')||!hud.querySelector('#mp-guard-art')?.checked)return;
  const target=event.target;
  if(!target?.closest||target.closest('#gemini-manga-hud,.gemini-translation-overlay,button,input,textarea,select,[contenteditable],video,audio,dialog,[role=dialog],[aria-modal=true],#onetrust-consent-sdk'))return;
  const art=document.elementsFromPoint(event.clientX,event.clientY).find(el=>{
    if(!el.matches('img,canvas,[data-translated-src]'))return false;
    const r=el.getBoundingClientRect();
    return r.width>=150&&r.height>=150&&(r.width>=200||r.height>=300);
  });
  if(!art)return;
  event.stopImmediatePropagation();
  if(event.cancelable)event.preventDefault();
}
function bindGlobalHUDListenersOnce() {
  if (hudGlobalListenersBound) return;
  hudGlobalListenersBound = true;
  if(/^https?:$/.test(location.protocol)){
    for(const type of ['pointerdown','mousedown','pointerup','mouseup','click','dblclick'])
      window.addEventListener(type,guardPanelClick,true);
  }
  document.addEventListener('keydown',e=>{if(e.repeat||e.ctrlKey||e.metaKey||!e.altKey||!e.shiftKey||e.target?.closest?.('input,textarea,select,[contenteditable]'))return;if(e.code==='KeyT'){e.preventDefault();showOriginal=!showOriginal;refreshReader();}else if(e.code==='KeyM'){e.preventDefault();const hud=document.getElementById('gemini-manga-hud');if(hud&&!hud.hidden)hideReaderHUD();else initHUD();}});

  document.addEventListener("mousemove", (e) => {
    if (!hudDragState.isDragging) return;
    const hud = document.getElementById("gemini-manga-hud");
    if (!hud) {
      hudDragState.isDragging = false;
      return;
    }
    e.preventDefault();
    const currentX = e.clientX - hudDragState.initialX;
    const currentY = e.clientY - hudDragState.initialY;
    hudDragState.xOffset = currentX;
    hudDragState.yOffset = currentY;
    hud.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
  });

  document.addEventListener("mouseup", () => {
    if (!hudDragState.isDragging) return;
    hudDragState.isDragging = false;
    const hud = document.getElementById("gemini-manga-hud");
    if (hud) hud.style.cursor = "auto";
  });

}

function disableAutoScrollWatcher() {
  if (autoObserver) {
    autoObserver.disconnect();
    autoObserver = null;
  }
  if (autoScrollListener) {
    window.removeEventListener("scroll", autoScrollListener);
    autoScrollListener = null;
  }
  clearTimeout(debounceTimer);
}

function enableAutoScrollWatcher() {
  disableAutoScrollWatcher();

  const scheduleViewportScan = () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (uploadConsent&&!isTranslating&&!clearingChapterCache && !isPaused) startTranslation(false,false,"auto-scroll");
    }, 900);
  };

  autoObserver = new MutationObserver((mutations) => {
    // Ignore mutations originating inside our own HUD or translation overlays
    const hasExternalMutation = mutations.some((m) => {
      const target = m.target;
      if (!target || !(target instanceof Element)) return false;
      if (
        target.closest("#gemini-manga-hud") ||
        target.closest(".gemini-translation-overlay")
      ) {
        return false;
      }
      return true;
    });
    if (hasExternalMutation) {
      scheduleViewportScan();
    }
  });

  autoObserver.observe(document.body, { childList: true, subtree: true });
  autoScrollListener = () => scheduleViewportScan();
  window.addEventListener("scroll", autoScrollListener, { passive: true });
}

function mobileReader(hud){
  const mode=hud.querySelector('#mp-mode');
  if(mode){
    mode.querySelector('[value=live]')?.remove();
    mode.value='track';mode.dispatchEvent(new Event('change'));
    for(const id of ['mp18-local','mp18-voices','mp18-deep']){
      const el=hud.querySelector('#'+id);
      if(el){el.checked=false;el.disabled=true;el.closest('label').hidden=true;}
    }
    const review=hud.querySelector('#mp18-deep')?.closest('details');
    if(review){
      review.querySelector('summary').textContent='Image processing';
      review.querySelectorAll('p').forEach(p=>p.remove());
    }
  }
  const workers=hud.querySelector('#panel-workers');
  if(workers)for(const o of workers.options)if(Number(o.value)>2)o.disabled=true;
  const header=hud.querySelector('#hud-header');
  let y=null;
  header.addEventListener('pointerdown',e=>{
    if(e.target.closest('button,input,select,a,[role=button]')||!e.isPrimary)return;
    y=e.clientY;header.setPointerCapture(e.pointerId);
  });
  header.addEventListener('pointercancel',()=>y=null);
  header.addEventListener('pointerup',e=>{
    if(y===null)return;
    const dy=e.clientY-y;y=null;
    if(dy<-28)hud.dataset.tall='1';
    if(dy>28){
      if(hud.dataset.tall)delete hud.dataset.tall;
      else hideReaderHUD();
    }
  });
  const dock=document.createElement('button');
  dock.id='mp-touch-dock';dock.textContent='MP';dock.type='button';dock.hidden=true;
  dock.setAttribute('aria-label','Open Manga Pro');
  dock.onclick=e=>{if(e.isTrusted){hud.hidden=false;dock.hidden=true;}};
  document.body.append(dock);
  const show=()=>{dock.hidden=!hud.hidden||hud.dataset.dismissed==='yes';};
  new MutationObserver(show).observe(hud,{attributes:true,attributeFilter:['hidden']});
  hud.querySelector('#hud-close-btn').addEventListener('click',()=>hud.dataset.dismissed='yes',true);
  hud.querySelector('#hud-minimize-btn').addEventListener('click',()=>delete hud.dataset.dismissed,true);
}

function initHUD() {
  injectOverlayStyles();
  bindGlobalHUDListenersOnce();
  const existing=document.getElementById("gemini-manga-hud");if(existing){existing.hidden=false;send17({action:'getStudioPrefs'}).then(r=>{if(r?.prefs){studioPrefs=MangaCore.studioPrefs(r.prefs);applyStudio();}}).catch(()=>{});return;}

  hudDragState = {
    isDragging: false,
    initialX: 0,
    initialY: 0,
    xOffset: 0,
    yOffset: 0
  };

  const hud = document.createElement("div");
  hud.id = "gemini-manga-hud";
  hud.style.cssText = `
    position: fixed; top: 16px; right: 16px; width: 320px; min-width: 280px; min-height: 200px; max-height: 90vh;
    display: flex; flex-direction: column; 
    background: rgba(255, 255, 255, 0.92); backdrop-filter: blur(10px);
    border: 3px solid #ffb7b2; border-radius: 20px; padding: 12px; z-index: 2147483647;
    font-family: 'Quicksand', 'Nunito', sans-serif; font-size: 13px;
    box-shadow: 0 10px 30px rgba(255, 183, 178, 0.4), inset 0 0 20px rgba(255, 228, 225, 0.5); 
    color: #5d4037; transition: opacity 0.2s ease-out;
    resize: both; overflow: hidden;
  `;

  hud.innerHTML = `
    <style>
      
      #gemini-manga-hud * { box-sizing: border-box; }
      
      #gemini-manga-hud .fade-in { animation: hudFadeIn 0.2s ease-out forwards; }
      @keyframes hudFadeIn { from { opacity: 0; transform: translateY(-5px); } to { opacity: 1; transform: translateY(0); } }

      #gemini-manga-hud select { 
        outline: none; appearance: none; padding: 6px 24px 6px 12px; 
        background-color: #fff; color: #5d4037; 
        border: 2px solid #ffb7b2; border-radius: 12px; 
        cursor: pointer; font-size: 12px; font-weight: bold; width: 100%;
        background-image: url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23ffb7b2%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E"); 
        background-repeat: no-repeat; background-position: right 8px center; background-size: 10px;
        box-shadow: 0 2px 6px rgba(255,183,178,0.2); transition: all 0.2s;
      }
      #gemini-manga-hud select:hover { border-color: #ff9aa2; box-shadow: 0 4px 8px rgba(255,183,178,0.4); }
      
      #gemini-manga-hud .cute-btn {
        outline: none; transition: all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275); 
        border-radius: 14px; border: 2px solid #fff; font-family: inherit; font-weight: 900;
        cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 8px;
        color: #5d4037;
      }
      #gemini-manga-hud .cute-btn:hover:not(:disabled) { transform: translateY(-2px) scale(1.02); filter: brightness(1.05); box-shadow: 0 5px 12px rgba(0,0,0,0.1); }
      #gemini-manga-hud .cute-btn:active:not(:disabled) { transform: translateY(1px) scale(0.98); }
      #gemini-manga-hud .cute-btn:disabled { opacity: 0.6; cursor: not-allowed; filter: grayscale(0.5); }
      
      #gemini-manga-hud .btn-green { background: #a8e6cf; box-shadow: 0 3px 6px rgba(168,230,207,0.5); }
      #gemini-manga-hud .btn-peach { background: #ffd3b6; box-shadow: 0 3px 6px rgba(255,211,182,0.5); }
      #gemini-manga-hud .btn-salmon { background: #ffaaa5; box-shadow: 0 3px 6px rgba(255,170,165,0.5); color: #fff;}
      #gemini-manga-hud .btn-blue { background: #a2cffe; box-shadow: 0 3px 6px rgba(162,207,254,0.5); }
      #gemini-manga-hud .btn-lavender { background: #dcd3ff; box-shadow: 0 3px 6px rgba(220,211,255,0.5); }
      
      #gemini-manga-hud ::-webkit-scrollbar { width: 6px; }
      #gemini-manga-hud ::-webkit-scrollbar-track { background: rgba(255, 183, 178, 0.2); border-radius: 10px; }
      #gemini-manga-hud ::-webkit-scrollbar-thumb { background: #ffb7b2; border-radius: 10px; }
      
      #gemini-manga-hud .preferences-options {
        display: grid !important;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        align-items: center;
        gap: 10px 12px !important;
        margin-bottom: 12px !important;
      }

      #gemini-manga-hud .preferences-options label {
        display: inline-flex !important;
        align-items: center !important;
        gap: 7px !important;
        min-width: 0;
        white-space: nowrap;
        cursor: pointer;
        user-select: none;
      }

      #gemini-manga-hud .preferences-options input[type="checkbox"] {
        appearance: none !important;
        -webkit-appearance: none !important;
        display: inline-grid !important;
        place-content: center !important;
        flex: 0 0 16px !important;
        width: 16px !important;
        height: 16px !important;
        margin: 0 !important;
        padding: 0 !important;
        border: 2px solid #e89a9d !important;
        border-radius: 5px !important;
        background: #fff !important;
        opacity: 1 !important;
        visibility: visible !important;
        cursor: pointer !important;
        pointer-events: auto !important;
      }

      #gemini-manga-hud .preferences-options input[type="checkbox"]::before {
        content: "";
        width: 8px;
        height: 4px;
        border: solid #fff;
        border-width: 0 0 2px 2px;
        transform: rotate(-45deg) scale(0);
      }

      #gemini-manga-hud .preferences-options input[type="checkbox"]:checked {
        background: #ff9aa2 !important;
        border-color: #ff9aa2 !important;
      }

      #gemini-manga-hud .preferences-options input[type="checkbox"]:checked::before {
        transform: rotate(-45deg) scale(1);
      }

      #gemini-manga-hud .preferences-options input[type="checkbox"]:focus-visible {
        outline: 2px solid rgba(255,154,162,0.45) !important;
        outline-offset: 2px !important;
      }

      #gemini-manga-hud input[type=range] { -webkit-appearance: none; background: transparent; width: 100%; }
      #gemini-manga-hud input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; height: 16px; width: 16px; border-radius: 50%; background: #ff9aa2; cursor: pointer; margin-top: -5px; box-shadow: 0 2px 5px rgba(0,0,0,0.2); }
      #gemini-manga-hud input[type=range]::-webkit-slider-runnable-track { width: 100%; height: 6px; cursor: pointer; background: #ffe4e1; border-radius: 3px; border: 1px solid #ffb7b2; }
      
      .panel-section { background: rgba(255, 255, 255, 0.6); padding: 10px; border-radius: 16px; border: 2px solid #fff; margin-bottom: 10px; box-shadow: 0 4px 10px rgba(0,0,0,0.03); }
      .icon-btn { cursor:pointer; font-size:18px; filter: drop-shadow(1px 1px 0px #fff); transition: transform 0.2s; user-select: none; }
      .icon-btn:hover { transform: scale(1.15) rotate(5deg); }
      .icon-btn.active { transform: scale(0.9) rotate(-10deg); filter: brightness(0.8) drop-shadow(1px 1px 0px #fff); }

      #hud-logs {
        user-select: text !important;
        -webkit-user-select: text !important;
        cursor: text;
      }
    </style>

    <style>
    #gemini-manga-hud { background:var(--mp-bg) !important;color:var(--mp-ink) !important;border-color:var(--mp-accent) !important;border-radius:var(--mp-radius) !important;font-family:var(--mp-font) !important;box-shadow:0 12px 36px #0004 !important; }
    #gemini-manga-hud strong,#gemini-manga-hud label,#gemini-manga-hud #hud-header,#gemini-manga-hud #active-api-display,#gemini-manga-hud #hud-key-indicator,#gemini-manga-hud #chapter-progress-label {color:var(--mp-ink) !important;}
    #gemini-manga-hud .panel-section,#gemini-manga-hud #hud-logs {background:var(--mp-panel) !important;border-color:var(--mp-accent) !important;border-radius:var(--mp-radius) !important;color:var(--mp-ink) !important;}
    #gemini-manga-hud input:not([type=checkbox]):not([type=range]),#gemini-manga-hud select,#gemini-manga-hud button {background:var(--mp-panel) !important;color:var(--mp-ink) !important;border:1px solid var(--mp-accent) !important;border-radius:var(--mp-radius) !important;font-family:inherit !important;}
    #gemini-manga-hud #ctrl-start-btn,#gemini-manga-hud #hud-progress-bar {background:var(--mp-accent) !important;color:var(--mp-bg) !important;}
    #gemini-manga-hud #hud-header {border-color:var(--mp-accent) !important;}
    #gemini-manga-hud #hud-logs span {color:var(--mp-ink) !important;}
    #gemini-manga-hud[data-studio-layout="1"] {width:min(480px,95vw) !important;min-height:0 !important;top:8px!important;right:8px!important;}
    #gemini-manga-hud[data-studio-layout="1"] #hud-logs,#gemini-manga-hud[data-studio-layout="5"] #hud-logs {display:none!important;}
    #gemini-manga-hud[data-studio-layout="2"] {top:0!important;right:0!important;height:100vh!important;max-height:100vh!important;border-radius:0!important;width:min(360px,95vw)!important;transform:none!important;}
    #gemini-manga-hud[data-studio-layout="3"] {top:12vh!important;left:50%!important;right:auto!important;transform:translateX(-50%)!important;width:min(540px,92vw)!important;}
    #gemini-manga-hud[data-studio-layout="3"] #studio-search {display:block!important;}
    #gemini-manga-hud[data-studio-layout="4"] {top:auto!important;bottom:8px!important;right:8px!important;width:min(700px,95vw)!important;max-height:55vh!important;}
    #gemini-manga-hud[data-studio-layout="4"] #hud-logs {min-height:150px!important;font-family:monospace!important;}
    #gemini-manga-hud[data-studio-layout="5"] {width:290px!important;min-height:0!important;max-height:40vh!important;}
    #gemini-manga-hud[data-studio-theme="4"] {background:color-mix(in srgb,var(--mp-bg) 85%,transparent)!important;backdrop-filter:blur(14px)!important;}
    #gemini-manga-hud:not([data-studio-theme="4"]) {backdrop-filter:none!important;}
    #gemini-manga-hud[data-studio-reduced="true"] * {transition:none!important;animation:none!important;}
    #gemini-manga-hud #studio-search{display:none;width:100%;box-sizing:border-box;margin-bottom:5px;}
    #gemini-manga-hud #studio-theme,#gemini-manga-hud #studio-layout {width:100%;}
    #gemini-manga-hud #hud-header {border-bottom:1px solid color-mix(in srgb,var(--mp-accent) 35%,transparent)!important;gap:6px;flex-wrap:wrap;}
    #gemini-manga-hud .mp-icon{width:30px;height:30px;display:inline-grid;place-items:center;padding:4px;border:1px solid color-mix(in srgb,var(--mp-accent) 35%,transparent)!important;color:var(--mp-accent)!important;background:var(--mp-panel)!important;border-radius:10px!important;cursor:pointer;flex:none;}
    #gemini-manga-hud .mp-icon svg{width:19px;height:19px;pointer-events:none;}
    #gemini-manga-hud .mp-icon:hover,#gemini-manga-hud .mp-icon.active{background:var(--mp-accent)!important;color:var(--mp-bg)!important;transform:none;}
    #gemini-manga-hud[data-toolbar-mode="1"] .mp-icon{width:24px;height:24px;padding:3px;}
    #gemini-manga-hud[data-toolbar-mode="2"] .mp-icon{border-radius:5px!important;box-shadow:2px 2px 0 var(--mp-accent);}
    #gemini-manga-hud[data-toolbar-mode="3"] .mp-icon{border-radius:50%!important;width:32px;height:32px;}
    #gemini-manga-hud[data-toolbar-mode="4"] #hud-header{border-radius:var(--mp-radius);background:var(--mp-panel);padding:5px;}
    #gemini-manga-hud[data-toolbar-mode="5"] #studio-symbol{display:none;}
    #gemini-manga-hud[data-toolbar-mode="5"] .mp-icon{border-color:transparent!important;background:transparent!important;width:25px;height:25px;}
    #gemini-manga-hud #hud-settings-panel .panel-section>strong{display:block;margin-bottom:8px;}
    #gemini-manga-hud #hud-settings-panel .panel-section>label{display:block;margin:6px 0;line-height:1.35;}
    #gemini-manga-hud #hud-settings-panel .panel-section>label select{display:block;margin-top:4px;}
    #gemini-manga-hud #hud-settings-panel .preferences-options{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:7px!important;}
    #gemini-manga-hud #hud-settings-panel .preferences-options label{white-space:normal!important;}
    #gemini-manga-hud input[type=range]{accent-color:var(--mp-accent);}
    #gemini-manga-hud input[type=range]::-webkit-slider-thumb{background:var(--mp-accent)!important;border-color:var(--mp-panel)!important;}
    #gemini-manga-hud input[type=range]::-webkit-slider-runnable-track{background:color-mix(in srgb,var(--mp-accent) 30%,var(--mp-panel))!important;border-color:var(--mp-accent)!important;}
    #gemini-manga-hud #hud-lang-badge{background:var(--mp-panel)!important;border-color:var(--mp-accent)!important;color:var(--mp-ink)!important;box-shadow:none!important;}
    #gemini-manga-hud #hud-key-indicator{line-height:1.4;font-size:10px;white-space:normal;}
    #gemini-manga-hud #hud-header strong{white-space:nowrap;}
    #gemini-manga-hud #mp-checkpoint-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(46px,1fr));gap:4px;max-height:140px;overflow:auto;}
    #gemini-manga-hud .mp-checkpoint-card{font-size:10px;padding:4px!important;}#gemini-manga-hud .mp-checkpoint-card[data-state="complete"]{border-color:#198754!important;color:#198754!important;}#gemini-manga-hud .mp-checkpoint-card[data-state="partial"]{border-color:#c28122!important;color:#c28122!important;}#gemini-manga-hud .mp-checkpoint-card[data-state="failed"]{border-color:#d95c62!important;color:#d95c62!important;}
    </style>
    <!-- Header -->
    <div id="hud-header" style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px dashed #ffb7b2; padding-bottom:8px; margin-bottom:10px; user-select:none;">
      <div style="display:flex; align-items:center; gap:6px;">
        <span id="studio-symbol" style="font-size:20px;">✿</span>
        <strong style="font-size:15px; font-weight:900; letter-spacing:0.5px; color:#5d4037;">Manga Pro 18.2</strong>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <span id="hud-lang-badge" style="background:#fff; border:2px solid #ffb7b2; padding:2px 6px; border-radius:10px; font-weight:bold; font-size:10px; box-shadow: 0 2px 4px rgba(255,183,178,0.3);">AUTO</span>
        <button type="button" class="icon-btn mp-icon" id="hud-tools-btn" aria-label="tools"></button>
        <button type="button" class="icon-btn mp-icon" id="hud-settings-btn" aria-label="settings"></button>
        <button type="button" class="icon-btn mp-icon" id="hud-minimize-btn" aria-label="minimize"></button>
        <button type="button" class="icon-btn mp-icon" id="hud-close-btn" aria-label="close"></button>
      </div>
    </div>
    
    <div style="display:flex;gap:5px;margin-bottom:7px"><button id="reader-original-btn" class="cute-btn btn-blue" style="flex:1">Show original</button><button id="reader-edit-btn" class="cute-btn btn-peach" style="flex:1">Edit bubbles</button></div>
    <input id="studio-search" placeholder="Search commands: start, stop, cache, original, bookmark" aria-label="Command palette">
    <!-- 1. MAIN PANEL -->
    <div id="hud-main-panel" class="fade-in" style="flex:1; display:flex; flex-direction:column; min-height:0; overflow-y:auto; overflow-x:hidden; padding-right:4px;">
      <div class="panel-section">
        <div style="display:flex; gap:8px; margin-bottom:8px;">
          <div style="flex:1;">
            <strong style="font-size:11px; margin-bottom:2px; display:block;">🌍 Target Lang</strong>
            <select id="target-lang-selector">
              <option value="English">English</option>
              <option value="Spanish">Spanish</option>
              <option value="French">French</option>
              <option value="Portuguese">Portuguese</option>
              <option value="Indonesian">Indonesian</option>
              <option value="German">German</option>
              <option value="Italian">Italian</option>
              <option value="Hindi">Hindi</option>
              <option value="Korean">Korean</option>
              <option value="Chinese">Chinese</option>
              <option value="Japanese">Japanese</option>
              <option value="Russian">Russian</option>
            </select>
          </div>
          <div style="flex:1;">
            <strong style="font-size:11px; margin-bottom:2px; display:block;">🤖 AI Engine</strong>
            <select id="api-selector">
              <optgroup label="Google Gemini">
                <option value="cascade">Gemini Smart Fallback</option>
                <option value="gemini-flash-lite">Gemini Auto Lite</option>
                <option value="gemini-flash">Gemini Auto Flash</option>
              </optgroup>
            </select>
          </div>
        </div>

        <div style="display:flex; gap:6px;">
          <button id="ctrl-start-btn" class="cute-btn btn-green" style="flex:2;">▶ Start Translation</button>
          <button id="ctrl-pause-btn" class="cute-btn btn-peach" style="flex:1;" disabled>⏸ Pause</button>
          <button id="ctrl-stop-btn" class="cute-btn btn-salmon" style="flex:1;" disabled>⏹ Stop</button>
        </div>
      </div>

      <div id="mp-live-controls" class="panel-section" style="margin-bottom:8px">
        <div style="display:flex;gap:8px;margin-bottom:6px">
          <label style="flex:1;min-width:0">Spoken language<select id="mp-source"><option>Auto</option><option>Japanese</option><option>Korean</option></select></label>
          <label style="flex:1.4;min-width:0">Subtitle mode<select id="mp-mode">
            <option value="live">Live · tab audio</option>
            <option value="ahead">Look ahead</option>
            <option value="track">Timed captions</option>
          </select></label>
        </div>
        <label id="mp-shift-row" hidden>Timing <output id="mp-shift-value">0.0 s</output>
          <input type="range" id="mp-shift" min="-3" max="3" value="0" step=".1" style="width:100%" aria-label="Subtitle delay in seconds">
          <small>Negative shows lines earlier.</small>
        </label>
        <button type="button" id="mp-live" class="cute-btn btn-blue" style="width:100%">Start live subtitles</button>
        <div id="mp-live-status" role="status" style="font-size:11px;line-height:1.45;margin-top:5px">Translate tab audio into the selected language.</div>
      </div>
      <details class="panel-section" id="mp-checkpoint-details"><summary>Chapter checkpoints</summary><p id="mp-checkpoint-summary" style="font-size:11px">No checkpoint loaded</p><div id="mp-checkpoint-list"></div><label>Resume from panel <input id="mp-resume-from" type="number" min="1" max="500" value="1" style="width:70px"></label><button id="mp-jump" type="button">Jump to saved reading position</button><label>On refresh (this chapter)<select id="mp-auto-resume"><option value="off">Off</option><option value="cache">Restore cache only</option><option value="resume">Restore and resume translation</option></select></label></details><button id="studio-bookmark" class="cute-btn" style="margin-bottom:6px">Bookmark chapter</button><button id="studio-center" class="cute-btn" style="margin-bottom:6px">Open Control Center</button><button id="ctrl-restore-btn" class="cute-btn btn-blue" style="margin-bottom:6px">Restore cached panels (no API)</button>
      <!-- Status & Progress -->
      <div style="margin-bottom:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; font-size:10px; font-weight:bold; color:#8d6e63; background:#fff; padding:4px 8px; border-radius:10px; border:1px solid #ffb7b2;">
          <span id="active-api-display">⚙️ Idle</span>
          <span id="hud-key-indicator" title="Configured Gemini keys">Keys: --</span><span id="chapter-progress-label">0/0 complete</span>
        </div>
        <div style="width:100%; height:8px; background:rgba(255,255,255,0.8); border:2px solid #fff; border-radius:10px; overflow:hidden; box-shadow:inset 0 2px 4px rgba(0,0,0,0.05);">
          <div id="hud-progress-bar" style="width:0%; height:100%; background:linear-gradient(90deg, #ffb7b2 0%, #ff9aa2 100%); transition:width 0.3s ease; border-radius:10px;"></div>
        </div>
      </div>

      <div id="mp-panel-progress" style="font-size:11px;font-variant-numeric:tabular-nums;line-height:1.55;flex-shrink:0"></div>
      <!-- Copyable Logs -->
      <div id="hud-logs" style="flex:1; min-height:80px; flex-shrink:0; display:flex; flex-direction:column; gap:4px; overflow-y:auto; padding:8px; background:rgba(255,255,255,0.7); border-radius:12px; border:2px dashed #ffb7b2; font-family:'Comic Sans MS', monospace; font-size:10px; font-weight:bold;"></div>
    </div>

    <!-- 2. ADVANCED TOOLS PANEL -->
    <div id="hud-tools-panel" style="display:none; flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; padding-right:4px;" class="fade-in">
      <div class="panel-section">
        <strong style="display:block; font-size:12px; margin-bottom:8px;">🛠️ Workspace Tools</strong>
        <div style="display:flex; gap:6px; margin-bottom:6px;">
          <button id="ctrl-viewport-btn" class="cute-btn btn-blue" style="flex:1;">👀 Viewport Only</button>
          <button id="ctrl-lasso-btn" class="cute-btn btn-peach" style="flex:1; background:#fdfd96;">✂️ Crop Area</button>
        </div>
        <button id="ctrl-screenshot-btn" class="cute-btn btn-blue" style="width:100%;margin-bottom:4px">Translate visible region (any rendering)</button>
        <button id="ctrl-frames-btn" class="cute-btn btn-blue" style="width:100%;margin-bottom:4px">Open embedded reader frames</button>
        <button id="ctrl-restart-btn" class="cute-btn btn-lavender" style="width:100%;">🔄 Reset Rendered Canvas</button>
      </div>

      <div class="panel-section">
        <strong style="display:block; font-size:12px; margin-bottom:8px;">📦 Export Chapter</strong>
        <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:6px; margin-bottom:6px;">
          <button id="ctrl-export-cbz" class="cute-btn" style="background:#ffb7b2; font-size:11px;">CBZ</button>
          <button id="ctrl-export-pdf" class="cute-btn" style="background:#ffdac1; font-size:11px;">PDF</button>
          <button id="ctrl-export-zip" class="cute-btn" style="background:#b2fba5; font-size:11px;">ZIP</button>
          <button id="ctrl-export-json" class="cute-btn" style="background:#e0e0e0; font-size:11px;">JSON</button>
        </div>
        <button id="ctrl-clear-cache" class="cute-btn btn-salmon" style="width:100%;">🗑️ Clear Cache for this Chapter</button>
      </div>
    </div>

    <!-- 3. SETTINGS PANEL -->
    <div id="hud-settings-panel" style="display:none; flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; padding-right:4px;" class="fade-in">
      <div class="panel-section">
        <strong style="display:block; font-size:12px; margin-bottom:8px;">✨ Preferences</strong>
        <div class="preferences-options" style="font-size:12px; font-weight:bold;">
          <label for="mp-guard-art" title="Block ordinary clicks on comic images while this HUD is open. Turn off for click-to-advance readers.">
            <input type="checkbox" id="mp-guard-art" checked>
            <span>Block panel clicks</span>
          </label>
          <label for="auto-translate-cb">
            <input type="checkbox" id="auto-translate-cb">
            <span>Auto-Scroll</span>
          </label>

          <label for="dark-theme-cb">
            <input type="checkbox" id="dark-theme-cb">
            <span>Dark Bubbles</span>
          </label>

          <label for="slice-panels-cb">
            <input type="checkbox" id="slice-panels-cb" checked>
            <span>Slice Tall Panels</span>
          </label>
          <label><input type="checkbox" id="context-cb"><span>Context</span></label>
          <label><input type="checkbox" id="detail-cb"><span>High detail</span></label>
        </div><div style="margin:6px 0 10px"><label for="panel-workers">Parallel panels (Context uses 1)</label><select id="panel-workers"><option value="0" selected>Auto · up to 6 panels</option><option value="1">1 — Low RAM</option><option value="2">2 — Balanced</option><option value="3">3 panels</option><option value="4">4 panels</option><option value="5">5 panels</option><option value="6">6 panels</option></select></div>
        <div style="display:grid;gap:6px;margin-bottom:8px"><label>Dialogue appearance<select id="reader-mode"><option value="smart">Smart · sample original background</option><option value="cover">Opaque · white/dark</option><option value="outline">Transparent · outlined text</option><option value="caption">Compact caption</option><option value="topcaption">Compact caption · top</option><option value="fulloutline">Full-region outline · no cover</option><option value="soft">Soft sampled cover</option><option value="original">Original only</option></select></label><label>Sound effects<select id="reader-sfx"><option value="outline">Outlined · preserve artwork</option><option value="caption">Compact caption</option><option value="original">Keep original sound effects</option><option value="cover">Opaque cover (manual choice)</option></select></label><label>Text size <input type="range" id="reader-font" min="0.4" max="1" step="0.05" value="0.75"></label><label>Cover padding <input type="range" id="reader-padding" min="0" max="0.08" step="0.01" value="0"></label></div>
        <div style="display:flex; align-items:center; gap:8px;">
          <span style="font-weight:900; font-size:11px;">Cover opacity:</span>
          <input type="range" id="opacity-slider" min="0" max="1" step="0.05" value="1">
        </div>
      </div>

      <div class="panel-section">
        <strong>Studio appearance &amp; performance</strong><label>Theme<select id="studio-theme"></select></label><label>Layout<select id="studio-layout"></select></label><label>Icon pack<select id="studio-icons"></select></label><label>Toolbar style<select id="studio-toolbar"></select></label><label>Dialogue font<select id="studio-fontpack"></select></label><label>SFX scale<input id="studio-sfxscale" type="range" min="0.35" max="1" step="0.05"></label><label><input type="checkbox" id="studio-boundary"> Clip sampled covers to estimated bubble boundary</label><label><input type="checkbox" id="studio-batch"> Batch 2–3 small panels (experimental)</label><label><input type="checkbox" id="studio-priority"> Prioritize visible panels (Viewport Only / Auto-Scroll)</label><label><input type="checkbox" id="studio-mask"> Glyph-only cover (experimental)</label><label><input type="checkbox" id="studio-motion"> Reduce motion</label></div><div class="panel-section"><strong style="display:block; margin-bottom:4px; font-size:12px;">🗝️ Custom Keys</strong>
        <button id="manage-keys-btn" class="cute-btn btn-green" style="width:100%;">Manage API keys securely</button>
      </div>

      <div class="panel-section" style="margin-bottom:0;">
        <strong style="display:block; margin-bottom:4px; font-size:12px;">🎀 Custom Font</strong>
        <input type="text" id="custom-font-input" placeholder="https://.../AnimeFont.ttf" style="width:100%; padding:8px; border:2px solid #ffb7b2; border-radius:10px; margin-bottom:6px; font-family:inherit; outline:none; font-size:11px;">
        <button id="load-font-btn" class="cute-btn btn-blue" style="width:100%;">Apply Font</button>
      </div>
    </div>
  `;

  document.body.appendChild(hud);
  watchPanelShields(hud);
  {const mobileStyle=document.createElement("style");mobileStyle.textContent="#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud{\n position:fixed!important;left:50%!important;top:auto!important;right:auto!important;bottom:0!important;\n transform:translateX(-50%)!important;width:min(100vw,560px)!important;max-width:100vw!important;\n border-radius:22px 22px 0 0!important;resize:none!important;min-height:min(250px,75dvh)!important;\n height:min(65dvh,630px)!important;max-height:96dvh!important;\n padding-bottom:env(safe-area-inset-bottom)!important;box-shadow:0 -8px 32px #15172025!important\n}\n#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud[data-tall]{height:93dvh!important}\n#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud #hud-header{touch-action:none;min-height:58px!important;position:relative}\n#gemini-manga-hud #hud-header:before{content:\"\";background:currentColor;opacity:.24;position:absolute;width:45px;height:4px;border-radius:8px;top:4px;left:calc(50% - 22px)}\n#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud :is(button,select,summary){min-height:38px!important;touch-action:manipulation}\n#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud .mp-icon{min-width:36px!important}\n#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud .ink-air{display:none!important}\n#mp-touch-dock{all:initial;position:fixed!important;bottom:calc(18px + env(safe-area-inset-bottom));right:14px;z-index:2147483647;\n font:700 16px system-ui;text-align:center;color:white;background:#b83421;border-radius:50%;width:52px;height:52px;box-shadow:0 4px 20px #12131540}\n#mp-touch-dock[hidden]{display:none!important}\n.manga-edit-mode .gemini-tb-btn,.manga-edit-mode .gemini-resize-handle{touch-action:none!important;min-width:28px!important;min-height:28px!important}\n@media(max-height:480px){#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud{height:95dvh!important}}\n";document.documentElement.append(mobileStyle);}
  MangaCore.themes.forEach((t,i)=>document.getElementById('studio-theme').add(new Option(t[0],String(i))));MangaCore.layouts.forEach((t,i)=>document.getElementById('studio-layout').add(new Option(t,String(i))));
  for(const [id,items] of [['studio-icons',MangaCore.iconPacks],['studio-toolbar',MangaCore.toolbarModes],['studio-fontpack',MangaCore.fontPacks.map(x=>x[0])]])items.forEach((t,i)=>document.getElementById(id).add(new Option(t,String(i))));
  for(const id of ['studio-theme','studio-layout','studio-batch','studio-priority','studio-mask','studio-motion','studio-icons','studio-toolbar','studio-fontpack','studio-sfxscale','studio-boundary'])document.getElementById(id).addEventListener('change',changeStudio);
  bind17(hud);
  bind18(hud);
  bindSubtitleControls(hud);
  mobileReader(hud);
  bindReadingProgress();void loadChapterControls();document.getElementById('mp-checkpoint-details').addEventListener('toggle',()=>showCheckpoints(chapterSnapshot));document.getElementById('mp-jump').onclick=e=>{if(e.isTrusted&&chapterSnapshot)window.scrollTo({top:chapterSnapshot.scroll||0,behavior:'auto'});};document.getElementById('mp-auto-resume').onchange=async e=>{if(!e.isTrusted)return;const mode=e.target.value;if(mode==='resume'&&!confirm('Automatically send untranslated artwork from this exact chapter to Gemini after reload? This uses your quota. You can disable it here.')){void loadChapterControls();return;}try{const r=await send17({action:'setResumePolicy',mode,settings:currentTranslationSettings()});if(!r?.success)throw new Error(r?.error||'Could not save resume policy');logToHUD('Refresh policy: '+mode);}catch(err){void loadChapterControls();logToHUD(err.message,'#ffaaa5');}};
  document.getElementById('studio-center').onclick=()=>send17({action:'openOptions'});
  document.getElementById('studio-bookmark').onclick=async()=>{const els=MangaCore.sourceElements().filter(e=>e.getBoundingClientRect().height>=150),done=els.filter(e=>['true','empty'].includes(e.dataset.translated)).length;const r=await send17({action:'studioBookmark',title:document.title,progress:els.length?done/els.length:0,scroll:window.scrollY});logToHUD(r?.success?'Chapter bookmarked.':r?.error||'Bookmark failed.');};
  document.getElementById('studio-search').addEventListener('keydown',e=>{if(e.key!=='Enter'||!e.isTrusted)return;const command=e.target.value.trim().toLowerCase();if(command==='start'){if(consent())startTranslation(true,false);e.target.value='';return;}if(command==='cache'){startTranslation(true,true);e.target.value='';return;}const commands={stop:'ctrl-stop-btn',pause:'ctrl-pause-btn',original:'reader-original-btn',bookmark:'studio-bookmark',settings:'hud-settings-btn',center:'studio-center'};const id=commands[e.target.value.trim().toLowerCase()];if(id)document.getElementById(id)?.click();e.target.value='';});
  applyStudio();send17({action:'getStudioPrefs'}).then(r=>{if(r?.prefs){studioPrefs=MangaCore.studioPrefs(r.prefs);applyStudio();}}).catch(()=>{});
  syncReaderControls();const rev=prefsRevision;send17({action:'getReaderPrefs'}).then(r=>{if(rev===prefsRevision&&r?.prefs){Object.assign(readerPrefs,r.prefs);syncReaderControls();}}).catch(()=>{});
  document.getElementById('reader-original-btn').onclick=()=>{showOriginal=!showOriginal;refreshReader();};
  document.getElementById('reader-edit-btn').onclick=()=>{editMode=!editMode;if(editMode)showOriginal=false;refreshReader();};
  for(const id of ['reader-mode','reader-sfx','reader-font','reader-padding','panel-workers','dark-theme-cb','opacity-slider'])document.getElementById(id).addEventListener('change',changeReaderPrefs);
  updateKeyDisplay();
  logToHUD(globalThis.__mpGPU?"Manga Pro 18.gpu · Queue controls ready.":"Manga Pro 18.2.2 · Queue controls ready.");
  logToHUD("💡 Tip: Enable Edit bubbles to drag, resize, style or edit. Alt+Shift+T toggles original artwork.", "#8d6e63");

  const pMain = document.getElementById("hud-main-panel");
  const pTools = document.getElementById("hud-tools-panel");
  const pSettings = document.getElementById("hud-settings-panel");
  const btnTools = document.getElementById("hud-tools-btn");
  const btnSettings = document.getElementById("hud-settings-btn");

  let currentPanel = "main";

  function switchPanel(target, forceExact = false) {
    if (!forceExact && currentPanel === target) target = "main";
    currentPanel = target;
    btnTools.classList.toggle("active", currentPanel === "tools");
    btnSettings.classList.toggle("active", currentPanel === "settings");

    pMain.style.display = currentPanel === "main" ? "flex" : "none";
    pTools.style.display = currentPanel === "tools" ? "block" : "none";
    pSettings.style.display = currentPanel === "settings" ? "block" : "none";
  }

  document.getElementById("ctrl-screenshot-btn").onclick=e=>{if(e.isTrusted)enableLassoTool(true);};
  document.getElementById("ctrl-frames-btn").onclick=async e=>{if(!e.isTrusted)return;try{const r=await send17({action:"initFrames"});logToHUD(r.error||`Opened ${r.count} accessible frame(s).`);}catch(err){logToHUD(err.message,"#ffaaa5");}};
  btnTools.onclick = () => switchPanel("tools");
  btnSettings.onclick = () => switchPanel("settings");

  document.getElementById("manage-keys-btn").onclick = () => send17({action: "openOptions"}).catch(() => logToHUD("Could not open extension options.", "#ffaaa5"));

  document.getElementById("ctrl-clear-cache").onclick=async e=>{if(!e.isTrusted)return;if(isTranslating||clearingChapterCache){logToHUD('Stop translation before clearing cache.','#fdcb6e');return;}if(!confirm('Permanently delete the cached translations and partial slices for this chapter? This will require new API calls to translate them again.'))return;const btn=e.currentTarget;clearingChapterCache=true;disableAutoScrollWatcher();const auto=document.getElementById('auto-translate-cb');if(auto)auto.checked=false;lockQueueControls(true);document.getElementById('ctrl-start-btn').disabled=true;btn.disabled=true;try{clearTimeout(readingTimer);await checkpointSave;const r=await send17({action:'clearChapterCache'});if(!r?.success)throw new Error(r?.error||'Cache clear failed');restartTranslation();logToHUD('Cleared chapter translations and slice checkpoints.','#ffaaa5');}catch(err){logToHUD(err.message,'#ffaaa5');}finally{clearingChapterCache=false;lockQueueControls(false);document.getElementById('ctrl-start-btn').disabled=false;btn.disabled=false;}};

  // Page-wide bubble handlers must not treat our controls as ad clicks.
  for(const type of ['pointerdown','mousedown','click','dblclick'])
    hud.addEventListener(type,e=>e.stopPropagation());
  hud.addEventListener("mousedown", (e) => {
    return;
    if (e.target.closest("button, input, select, .icon-btn, #hud-logs, .panel-section")) return;
    const rect = hud.getBoundingClientRect();
    if (e.clientX > rect.right - 20 && e.clientY > rect.bottom - 20) return;

    hudDragState.initialX = e.clientX - hudDragState.xOffset;
    hudDragState.initialY = e.clientY - hudDragState.yOffset;
    hudDragState.isDragging = true;
    hud.style.cursor = "grabbing";
  });

  document.getElementById("hud-close-btn").onclick = closeReaderHUD;
  document.getElementById("hud-minimize-btn").onclick = hideReaderHUD;
  document.getElementById("ctrl-restore-btn").onclick=e=>{if(e.isTrusted)startTranslation(true,true);};
  document.getElementById("ctrl-start-btn").onclick = e => {if(e.isTrusted&&consent())startTranslation(true,false);};
  document.getElementById("ctrl-viewport-btn").onclick = e => {
    if(!e.isTrusted||!consent())return;
    switchPanel("main", true);
    startTranslation(false,false);
  };
  document.getElementById("ctrl-pause-btn").onclick = togglePause;
  document.getElementById("ctrl-stop-btn").onclick = ()=>{logToHUD("Stopped by user; completed translations retained.","#fdcb6e");stopTranslation(true);};
  document.getElementById("ctrl-restart-btn").onclick = restartTranslation;
  document.getElementById("ctrl-lasso-btn").onclick = e => {
    if(!e.isTrusted||!consent())return;
    switchPanel("main", true);
    enableLassoTool();
  };

  document.getElementById("ctrl-export-json").onclick = exportCacheJSON;
  document.getElementById("ctrl-export-cbz").onclick = () => bakeAndSaveImages("cbz");
  document.getElementById("ctrl-export-zip").onclick = () => bakeAndSaveImages("zip");
  document.getElementById("ctrl-export-pdf").onclick = () => bakeAndSaveImages("pdf");

  document.getElementById("slice-panels-cb").addEventListener("change", (e) => {
    logToHUD(
      e.target.checked
        ? "✂️ Tall-panel slicing enabled."
        : "🖼️ Tall-panel slicing disabled.",
      e.target.checked ? "#00b894" : "#ffaaa5"
    );
  });

  document.getElementById("load-font-btn").onclick = () => {
    const url = document.getElementById("custom-font-input").value.trim();
    if (url && /^https:\/\//i.test(url) && confirm("Load an external font? This contacts the font host.")) {
      window.MangaRenderer.loadCustomFont("CustomMangaFont", url);
      logToHUD("🅰️ Custom Font applied!", "#0984e3");
      const fontStack = "'CustomMangaFont', 'Comic Sans MS', 'Quicksand', sans-serif";
      document.body.style.setProperty("--manga-font", fontStack);
      document
        .querySelectorAll(".gemini-text-bubble")
        .forEach((b) => (b.style.fontFamily = fontStack));
    }
  };

  document.getElementById("auto-translate-cb").addEventListener("change", (e) => {
    if(!e.isTrusted|| (e.target.checked&&!consent())){e.target.checked=false;return;}
    if (e.target.checked) {
      logToHUD("👀 Auto-Scroll Active.", "#00b894");
      enableAutoScrollWatcher();
    } else {
      disableAutoScrollWatcher();
      logToHUD("⏸️ Auto-Scroll Disabled.", "#ffaaa5");
    }
  });

}

async function updateKeyDisplay(){
  try {
    const res=await send17({action:'getKeyStatus'});
    const indicator=document.getElementById('hud-key-indicator');
    if(indicator&&res){
      indicator.textContent=(res.vaultLocked?'Vault locked':(res.totalKeys??0)+' saved')+(res.sessionActive?' + session key':'');
      indicator.title='Independent panels and slices use idle saved keys. Failed work tries the remaining keys.';
    }
    return res;
  } catch {return null;}
}
function logToHUD(message, color = "#5d4037") {
  const logs = document.getElementById("hud-logs");
  if (!logs) return;
  const time = new Date().toLocaleTimeString([], {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  const entry = document.createElement("div");
  const stamp = document.createElement("span"); stamp.style.color = "#b2bec3"; stamp.textContent = `[${time}] `;
  const msg = document.createElement("span"); msg.style.color = color; msg.textContent = String(message);
  entry.append(stamp, msg);
  logs.appendChild(entry);
  while (logs.children.length > 200) {
    logs.removeChild(logs.firstChild);
  }
  logs.scrollTop = logs.scrollHeight;
}

function updateProgress(current, total) {
  const bar = document.getElementById("hud-progress-bar");
  if (bar && total > 0) bar.style.width = `${(current / total) * 100}%`;const label=document.getElementById("chapter-progress-label");if(label)label.textContent=`${current}/${total} complete`;
}

const elementIds=new WeakMap();
function getRealImageSrc(img) {
  if(img instanceof HTMLCanvasElement || img.classList.contains('manga-capture-anchor')){if(!elementIds.has(img))elementIds.set(img,(crypto.randomUUID?.()||String(Math.random()).slice(2)));return `blob:${location.origin}/${elementIds.get(img)}`;}
  if(!(img instanceof HTMLImageElement))return MangaCore.backgroundURL(img);
  const raw=img.complete&&img.naturalWidth>32&&img.currentSrc?img.currentSrc:img.getAttribute('data-src')||img.getAttribute('data-original')||img.getAttribute('data-lazy-src')||img.getAttribute('data-url')||img.currentSrc||img.src;
  try{return raw?new URL(raw,location.href).href:'';}catch{return '';}
}
// Keep the old three-canvas peak even when six independent API calls run.
let activeImageEncodes=0;
const waitingImageEncodes=[];
async function getBase64Image(img) {
  if(img.classList.contains('manga-capture-anchor'))return img._captureData||null;
  if(!(img instanceof HTMLImageElement||img instanceof HTMLCanvasElement))return null;
  if(img instanceof HTMLImageElement&&!img.complete){await new Promise(resolve=>{const done=()=>{clearTimeout(timer);img.removeEventListener('load',done);img.removeEventListener('error',done);resolve();};const timer=setTimeout(done,3000);img.addEventListener('load',done,{once:true});img.addEventListener('error',done,{once:true});});}
  // Do not encode a lazy loader's tiny placeholder as the real panel.
  if(img instanceof HTMLImageElement&&(!img.naturalWidth||img.currentSrc!==getRealImageSrc(img)))return null;
  const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;if(!w||!h||w*h>(img instanceof HTMLCanvasElement?32000000:8000000)||w>24000||h>24000)return null;
  if(activeImageEncodes>=1)await new Promise(resolve=>waitingImageEncodes.push(resolve));
  else activeImageEncodes++;
  const direct=img instanceof HTMLCanvasElement;
  const canvas=direct?img:document.createElement('canvas');
  try{
    if(!direct){canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(img,0,0,w,h);}
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob||blob.size>16*1024*1024)return null;
    return await new Promise(resolve=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(String(reader.result).split(',')[1]);
      reader.onerror=()=>resolve(null);
      reader.readAsDataURL(blob);
    });
  }catch{return null;}
  finally{
    if(!direct)canvas.width=canvas.height=0;
    const next=waitingImageEncodes.shift();
    if(next)next();
    else activeImageEncodes--;
  }
}

// ----------------------------------------------------
// Core Translation Queue
// ----------------------------------------------------
async function startTranslation(isFullChapter = true, cacheOnly=false, source='manual') {
  if (isTranslating||clearingChapterCache) {logToHUD('Another operation is active. Stop it before starting a different mode.','#fdcb6e');return;}
  const runMode=cacheOnly?'CACHE ONLY':isFullChapter?'FULL CHAPTER':'VIEWPORT';
  logToHUD(`Operation: ${runMode} · ${source}.`);
  lockQueueControls(true);

  isTranslating = true;
  isPaused = false;
  shouldStop = false;
  const startBtn = document.getElementById("ctrl-start-btn");
  const pauseBtn = document.getElementById("ctrl-pause-btn");
  const stopBtn = document.getElementById("ctrl-stop-btn");
  if (startBtn) startBtn.disabled = true;
  if (pauseBtn) pauseBtn.disabled = false;
  if (stopBtn) stopBtn.disabled = false;

  let capacity;
  const operationId=++generation;
  const stillActive=()=>generation===operationId&&!shouldStop&&isTranslating;
  if(!cacheOnly){
    const status=await updateKeyDisplay();
    capacity=status;
    if(!stillActive())return;
    if(!status?.success){
      logToHUD(status?.error||'Could not read credentials. Reload the extension and page.','#ffaaa5');
      stopTranslation();
      return;
    }
    if(!status.eligible){
      const reason=status.vaultLocked?'Unlock the vault or add a session key.':'No Gemini keys configured. Add a key in Control Center.';
      logToHUD(reason+' No panel generation requests made. To restore existing translations, use Restore cached panels (no API).','#fdcb6e');
      disableAutoScrollWatcher();const auto=document.getElementById('auto-translate-cb');if(auto)auto.checked=false;
      stopTranslation();
      const display=document.getElementById('active-api-display');if(display)display.textContent='Credentials unavailable';
      return;
    }
  }
  if(cacheOnly){
    try{
      const stats=await send17({action:'chapterCacheStats'});
      if(!stillActive())return;
      if(stats?.success){
        logToHUD(`Stored: ${stats.chapter.panels} complete records, ${stats.chapter.checkpoints} checkpoints for this URL; ${stats.all.panels} complete / ${stats.all.checkpoints} checkpoints across library.`);
        if(stats.all.panels===0&&stats.all.checkpoints===0){
          logToHUD('Cache is empty. Nothing to restore; no panels scanned and no generation requests made. Use Start Translation to translate these panels.','#fdcb6e');
          stopTranslation();void updateKeyDisplay();return true;
        }
        if(!stats.chapter.panels&&!stats.chapter.checkpoints)logToHUD('No records indexed under this exact chapter URL. Check original URL, extension ID and backups.','#fdcb6e');
      }else logToHUD('Cache diagnostics: '+(stats?.error||'unavailable'),'#fdcb6e');
    }catch(e){if(!stillActive())return;logToHUD('Cache diagnostics: '+e.message,'#fdcb6e');}
    if(!stillActive())return;
  }
  const chapter = MangaCore.sourceElements().filter((img) => {
    if (img.dataset.translatedSrc && img.dataset.translatedSrc !== getRealImageSrc(img)) {
      img._linkedOverlay?.remove(); mountedOverlays.delete(img); delete img._linkedOverlay;
      for (const k of ["translated", "translationMap", "translatedSrc", "cacheKey","mpPartial","mpFailed","mpSaved","mpTotal","mpHint"]) delete img.dataset[k];
    }
    if (img.closest("#gemini-manga-hud,.gemini-translation-overlay,.manga-capture-anchor,#onetrust-consent-sdk,[id^='onetrust-'],[data-mp-panel-shield]")) return false;
    const rect = img.getBoundingClientRect();
    const src = getRealImageSrc(img);
    if(!(img instanceof HTMLImageElement||img instanceof HTMLCanvasElement)){const style=getComputedStyle(img);if(style.backgroundRepeat!=="no-repeat"||!/^100% 100%$/.test(style.backgroundSize))return false;}

    const hasSize = rect.width>=150 && rect.height>=150 && (rect.width>=200||rect.height>=300);
    const isValidSrc =
      src && (src.startsWith("http") || src.startsWith("blob:") || src.startsWith("data:image/"));
    const status = img.getAttribute("data-translated");
    return hasSize && isValidSrc;
  });

  const numbering=new Map(chapter.map((img,i)=>[img,i+1]));
  const from=cacheOnly?1:Math.max(1,Math.floor(Number(document.getElementById('mp-resume-from')?.value)||1));const useContext=Boolean(document.getElementById('context-cb')?.checked);const pending=chapter.filter(img=>numbering.get(img)>=from&&!img.dataset.translated&&(cacheOnly||isFullChapter||(img.getBoundingClientRect().top<window.innerHeight+2500&&img.getBoundingClientRect().bottom>-2500)));const isPartial=img=>img.dataset.mpPartial==='true'||chapterSnapshot?.panels?.[numbering.get(img)]?.state==='partial';for(const img of pending)if(!img.dataset.mpPartial&&isPartial(img))img.dataset.mpHint='partial';const prioritizeViewport=!isFullChapter&&!cacheOnly&&!useContext&&studioPrefs.priority;const images=prioritizeViewport?MangaCore.resumeOrder(pending,isPartial,img=>0,false):pending;
  const done=()=>chapter.filter(img=>['true','empty'].includes(img.dataset.translated)).length;
  updateProgress(done(),chapter.length);
  if (images.length === 0) {
    logToHUD("No new eligible panels found. Try visible-region capture for unusual readers.", "#00b894");
    stopTranslation();
    return true;
  }

  images.forEach((img) => img.setAttribute("data-translated", "queued"));

  currentChapterQueue = images;
  queueIndex = 0;
  logToHUD(`${cacheOnly?"Cache restore":"Resume"}: ${done()}/${chapter.length} complete; ${images.length} ${cacheOnly?"to check":"pending"}.`, "#a2cffe");
  logToHUD(`Queue order: ${prioritizeViewport?"viewport / partial first":"chapter order"}; first eligible panel ${numbering.get(images[0])}.`);
  return processQueue(operationId, images,chapter,numbering,cacheOnly,prioritizeViewport,capacity);
}

async function processQueue(runId, images,chapter=images,numbering=new Map(images.map((im,i)=>[im,i+1])),cacheOnly=false,prioritizeViewport=false,capacity={}) {
  let completedCount = 0;
  let nextIndex = 0;
  const deniedHosts=new Map();
  let skippedImages=0;
  let keysFailed=false,failedCount=0,cacheHits=0,apiCalls=0,reusedSlices=0,cacheMisses=0,partialCount=0;
  const updateChapter=()=>{updateProgress(chapter.filter(img=>["true","empty"].includes(img.dataset.translated)).length,chapter.length);saveChapterProgress(chapter,numbering,cacheOnly);};
  const live = () => runId === generation && !shouldStop;
  const useContext=Boolean(document.getElementById("context-cb")?.checked);
  const selectedWorkers=Number(document.getElementById("panel-workers")?.value);
  const available=Math.min(6,capacity.panelLimit||3);
  const CONCURRENT_PANELS=useContext?1:Math.max(1,Math.min(images.length,available,selectedWorkers||available));
  const mode=useContext?'1 panel · ordered context':CONCURRENT_PANELS+' parallel panel(s)';
  const pool=cacheOnly?'': ' · '+(capacity.count||0)+' saved keys · up to '+(capacity.apiLimit||4)+' simultaneous requests';
  logToHUD('Mode: '+mode+pool+'.',"#a2cffe");
  if(!cacheOnly && studioPrefs.batch && !useContext)
    logToHUD('Batching is on. Small panels can share a request and key.');

  async function worker() {
    while (nextIndex < images.length && live() && !keysFailed) {
      while (isPaused && live()) await new Promise((r) => setTimeout(r, 300));
      if (!live() || keysFailed || nextIndex >= images.length) break;

      if(prioritizeViewport&&!useContext){let best=nextIndex,d=Infinity;for(let i=nextIndex;i<images.length;i++){const r=images[i].getBoundingClientRect();const distance=Math.max(0,r.top-window.innerHeight,-r.bottom);const score=distance+(images[i].dataset.mpPartial==='true'||images[i].dataset.mpHint==='partial'?0:1e12);if(score<d){d=score;best=i;if(!score)break;}}[images[nextIndex],images[best]]=[images[best],images[nextIndex]];}
      const currentIdx = nextIndex++;
      const img = images[currentIdx];const panelNo=numbering.get(img)||currentIdx+1;

      const apiSelector = document.getElementById("api-selector");
      const apiChoice = apiSelector ? apiSelector.value : "cascade";
      const activeEngineName = apiSelector
        ? apiSelector.options[apiSelector.selectedIndex].text
        : "Gemini Smart Fallback";
      const targetLang =
        document.getElementById("target-lang-selector")?.value || "English";
      const activeDisplay = document.getElementById("active-api-display");
      if (activeDisplay) activeDisplay.innerText = `⚙️ ${activeEngineName}`;



      const originalSrc = getRealImageSrc(img);
      const imageHost=/^https?:/.test(originalSrc)?new URL(originalSrc).host:'';
      const denied=imageHost&&deniedHosts.get(imageHost)>=3;
      if(!denied)logToHUD(`${cacheOnly?"🔎 Checking cache for":"⏳ Processing"} Panel ${panelNo}/${chapter.length}...`);
      const progress=cacheOnly||denied?null:startPanelProgress(img,originalSrc,panelNo,live);
      try {
        const b64Data = await getBase64Image(img);
        if(!b64Data && img instanceof HTMLCanvasElement)throw Error('Canvas unreadable or too large. Try Translate visible region.');

        if (!live()) return;
        if (originalSrc !== getRealImageSrc(img) || !img.isConnected) { img.removeAttribute("data-translated"); completedCount++;updateChapter();continue; }
        const host=b64Data?'':imageHost;
        if(host&&deniedHosts.get(host)>=3){
          img.removeAttribute('data-translated');
          skippedImages++;
          completedCount++;
          continue;
        }
        const response = await send17({
          action: "translateImage",
          progressId: progress?.id,
          imageUrl: originalSrc,
          base64Data: b64Data,
          api: apiChoice,
          targetLang: targetLang,
          pageUrl: window.location.href,
          useContext,cacheOnly,batch:studioPrefs.batch,
          highDetail: Boolean(document.getElementById("detail-cb")?.checked),
          enableSlicing: Boolean(
            document.getElementById("slice-panels-cb")?.checked
          )
        });

        if (!live()) return;
        if (originalSrc !== getRealImageSrc(img) || !img.isConnected) { img.removeAttribute("data-translated"); completedCount++;updateChapter();continue; }
        if(host){
          const origin=new URL(originalSrc).origin;
          if(response?.error?.startsWith('CDN permission required')){
            if(missingImageHosts.size<40)missingImageHosts.add(origin);
          }else missingImageHosts.delete(origin);
          if(/^(CDN permission required|Image Fetch HTTP (401|403)\b)/.test(response?.error||'')){
            const n=(deniedHosts.get(host)||0)+1;
            deniedHosts.set(host,n);
            if(n===3){
              disableAutoScrollWatcher();
              const auto=document.getElementById('auto-translate-cb');
              if(auto)auto.checked=false;
              const tip=response.error.startsWith('CDN')?'Use Control Center → Data & privacy to allow the image host.':
                'Reload the chapter to refresh image links, or use Tools → Translate visible region.';
              logToHUD('Image access denied by '+host+'. Skipping further downloads there for this run. '+tip,'#fdcb6e');
            }
          }else if(!(deniedHosts.get(host)>=3))deniedHosts.delete(host);
        }
        apiCalls+=Number(response?.apiCalls)||0;reusedSlices+=Number(response?.reusedSlices)||0;
        if(response?.fromCache)cacheHits++;if(response?.restoredAlternateProfile)logToHUD(`Panel ${panelNo}: restored exact image using previous processing settings.`,"#a2cffe");if(response?.cacheLookupMiss&&!response.cacheMiss)cacheMisses++;
        if(response?.cacheMiss){cacheMisses++;img.removeAttribute('data-translated');completedCount++;updateChapter();continue;}
        report17(response,panelNo);
        if(response?.keysFailed&&!cacheOnly&&!keysFailed){
          keysFailed=true;
          disableAutoScrollWatcher();
          const auto=document.getElementById('auto-translate-cb');
          if(auto)auto.checked=false;
          logToHUD(response.warning||'Access refused for the available keys. Completed work retained.','#fdcb6e');
        }
        if (response?.cacheKey) {
          img.dataset.cacheKey = response.cacheKey;
        }
        img.dataset.translatedSrc = originalSrc;

        if (response?.error) {
          img.removeAttribute("data-translated");
          failedCount++;img.dataset.mpFailed='true';
          logToHUD(`❌ Panel ${panelNo} Error: ${response.error}`, "#ffaaa5");
        } else if (
          response &&
          Array.isArray(response.translations) &&
          response.translations.length > 0
        ) {
          const langBadge = document.getElementById("hud-lang-badge");
          if (langBadge && response.detectedLanguage && !response.fromCache) {
            langBadge.innerText = response.detectedLanguage
              .substring(0, 3)
              .toUpperCase();
          }

          updateKeyDisplay();
          img.setAttribute(
            "data-translation-map",
            JSON.stringify(response.translations)
          );
          mountTranslations(img, response.translations, null);

          if (response.partial || response.truncated) {
            partialCount++;img.removeAttribute("data-translated");img.dataset.mpPartial="true";delete img.dataset.mpHint;delete img.dataset.mpFailed;img.dataset.mpTotal=String(response.totalSlices||0);img.dataset.mpSaved=String(Math.max(0,(response.totalSlices||0)-(response.failedSlices?.length||0)));
            logToHUD(
              `⚠️ Panel ${panelNo}: ${
                response.warning || "Partial translation. Retry this panel."
              }`,
              "#fdcb6e"
            );
          } else {
            img.setAttribute("data-translated", "true");delete img.dataset.mpPartial;delete img.dataset.mpHint;delete img.dataset.mpFailed;
            logToHUD(
              response.fromCache
                ? `🗂️ Panel ${panelNo}: Cached!`
                : `✅ Panel ${panelNo}: Mapped (${response.translations.length} bubbles).`,
              "#00b894"
            );
          }
        } else if (response && response.isEmpty && !response.unconfirmedEmpty && !response.partial && !response.truncated) {
          // Mark verified silent/artwork panels as "empty" so Auto-Scroll doesn't infinite-loop
          img.setAttribute("data-translated", "empty");delete img.dataset.mpPartial;delete img.dataset.mpHint;delete img.dataset.mpFailed;
          logToHUD(
            `⚪ Panel ${panelNo}: No dialogue detected (artwork panel).`,
            "#b2bec3"
          );
        } else {
          img.removeAttribute("data-translated");
          if(response?.partial){
            partialCount++;
            img.dataset.mpPartial='true';
            img.dataset.mpTotal=String(response.totalSlices||0);
            img.dataset.mpSaved=String(Math.max(0,(response.totalSlices||0)-(response.failedSlices?.length||0)));
          }
          logToHUD(
            `⚠️ Panel ${panelNo}: ${response?.warning||"No confirmed dialogue result. Available for retry."}`,
            "#fdcb6e"
          );
        }
      } catch (err) {
        if (!live()) return;
        img.removeAttribute("data-translated");
        failedCount++;img.dataset.mpFailed='true';logToHUD(`❌ Panel ${panelNo} Failed: ${err.message}`, "#ffaaa5");
      } finally {
        progress?.finish();
      }

      completedCount++;
      updateChapter();
    }
  }

  const workers = Array.from({ length: CONCURRENT_PANELS }, () => worker());
  await Promise.all(workers);

  // Clean up any remaining "queued" attributes if stopped mid-way
  if (runId !== generation) return;
  if (shouldStop) {
    currentChapterQueue.forEach((img) => {
      if (img.getAttribute("data-translated") === "queued") {
        img.removeAttribute("data-translated");
      }
    });
  } else {
    if(missingImageHosts.size)logToHUD('Image hosts need permission. Open Control center → Data & privacy → Review blocked hosts, then retry.','#fdcb6e');
    if(skippedImages)logToHUD(skippedImages+' blocked downloads left pending. Press Start to retry. Completed work retained.','#fdcb6e');
    const totalDone=chapter.filter(img=>['true','empty'].includes(img.dataset.translated)).length;
    logToHUD(`${cacheOnly?'Cache restore':keysFailed?'Gemini access refused':'Batch finished'}: ${totalDone}/${chapter.length} complete; ${chapter.length-totalDone} remaining. Cache hits ${cacheHits}; misses ${cacheMisses}; reused slices ${reusedSlices}; API generation calls ${apiCalls}${failedCount?'; failed '+failedCount:''}${partialCount?'; partial '+partialCount:''}.`,keysFailed||failedCount||partialCount?'#fdcb6e':'#00b894');
    if(cacheOnly&&!cacheHits&&totalDone===0)logToHUD('No matching translations. Check stored record counts above; use the original chapter URL, target language and Context setting, or import your backup. No generation requests made.','#fdcb6e');
    const activeDisplay = document.getElementById("active-api-display");
    if (activeDisplay) activeDisplay.innerText = `⚙️ Status: Idle`;
  }
  saveChapterProgress(chapter,numbering,cacheOnly);send17({action:'studioBookmark',recent:true,title:document.title,progress:chapter.length?chapter.filter(i=>['true','empty'].includes(i.dataset.translated)).length/chapter.length:0,scroll:window.scrollY}).catch(()=>{});stopTranslation();void updateKeyDisplay();return true;
}

function togglePause() {
  if (!isTranslating) return;
  isPaused = !isPaused;
  const pb = document.getElementById("ctrl-pause-btn");
  if (pb) {
    pb.innerText = isPaused ? "▶ Resume" : "⏸ Pause";
    pb.style.background = isPaused ? "#a8e6cf" : "#ffd3b6";
  }

  const activeDisplay = document.getElementById("active-api-display");
  if (isPaused) {
    if (activeDisplay) activeDisplay.innerText = `⚙️ Status: Paused`;
    logToHUD("⏸️ Queue paused.", "#ffaaa5");
  } else {
    const apiSelector = document.getElementById("api-selector");
    if (activeDisplay && apiSelector) {
      activeDisplay.innerText = `⚙️ ${
        apiSelector.options[apiSelector.selectedIndex].text
      }`;
    }
    logToHUD("▶ Resuming queue...", "#a8e6cf");
  }
}

function stopTranslation(manual=false) {
  for(const progress of panelProgress.values())progress.finish();
  if(manual){disableAutoScrollWatcher();const auto=document.getElementById("auto-translate-cb");if(auto)auto.checked=false;}
  generation++;
  send17({action:"cancelJobs"}).catch(()=>{});
  for (const img of currentChapterQueue) if (img.dataset.translated === "queued") delete img.dataset.translated;
  currentChapterQueue = [];
  shouldStop = true;
  isTranslating = false;
  isPaused = false;
  const startBtn = document.getElementById("ctrl-start-btn");
  const pb = document.getElementById("ctrl-pause-btn");
  const stopBtn = document.getElementById("ctrl-stop-btn");
  const activeDisplay = document.getElementById("active-api-display");

  lockQueueControls(clearingChapterCache);
  if (startBtn) startBtn.disabled = clearingChapterCache;
  if (pb) {
    pb.disabled = true;
    pb.innerText = "⏸ Pause";
    pb.style.background = "#ffd3b6";
  }
  if (stopBtn) stopBtn.disabled = true;
  if (activeDisplay) activeDisplay.innerText = `⚙️ Status: Idle`;
}

function restartTranslation() {
  stopTranslation(true);
  if (globalSyncLoopId) {
    cancelAnimationFrame(globalSyncLoopId);
    globalSyncLoopId = null;
  }
  for(const [el] of mountedOverlays)overlayResize.unobserve(el);
  mountedOverlays.clear();
  document.querySelectorAll(".gemini-translation-overlay,.manga-capture-anchor").forEach((el) => el.remove());
  MangaCore.sourceElements().forEach((img) => {
    img.removeAttribute("data-translated");
    img.removeAttribute("data-translation-map");for(const k of ["mpPartial","mpFailed","mpSaved","mpTotal","mpHint"])delete img.dataset[k];
    delete img._linkedOverlay;
  });
  chapterSnapshot=null;const cards=document.getElementById("mp-checkpoint-list");if(cards)cards.replaceChildren();const summary=document.getElementById("mp-checkpoint-summary");if(summary)summary.textContent="Checkpoint reset";const bar = document.getElementById("hud-progress-bar");
  if (bar) bar.style.width = "0%";
  logToHUD("🔄 Canvas reset.", "#dcd3ff");
}

// ----------------------------------------------------
// State Persistence (Syncs Manual Edits to DOM & Versioned Cache)
// ----------------------------------------------------
function saveTranslationsState(imgElement) {
  const overlayContainer = imgElement._linkedOverlay;
  if (!overlayContainer) return;

  const updatedTranslations = [];
  const boxes = overlayContainer.querySelectorAll(".gemini-bounding-box");

  boxes.forEach((box) => {
    const bubble = box.querySelector(".gemini-text-bubble");
    if (!bubble) return;
    const ymin = parseFloat(box.dataset.ymin) || 0;
    const xmin = parseFloat(box.dataset.xmin) || 0;
    const ymax = parseFloat(box.dataset.ymax) || 0;
    const xmax = parseFloat(box.dataset.xmax) || 0;

    const textarea = bubble.querySelector("textarea");
    const currentText = textarea ? textarea.value.trim() : bubble.innerText.trim();

    const entry = {
      box_2d: [ymin, xmin, ymax, xmax],
      speaker:box.dataset.speaker, original_text: box.dataset.originalText || "",
      translated: currentText,
      text_type: box.dataset.textType || "dialogue",
      manualBox: box.dataset.manualBox === "true",
      surface:MangaCore.validSurface(Number(box.dataset.surface))?Number(box.dataset.surface):undefined,
      renderMode:box.dataset.renderMode||undefined,glyphMask:box.dataset.manualBox!=="true"?JSON.parse(box.dataset.glyphMask||"[]"):undefined,boundaryMask:box.dataset.manualBox!=="true"?JSON.parse(box.dataset.boundaryMask||"[]"):undefined
    };
    if (box.dataset.customFontSize) {
      entry.customFontSize = parseFloat(box.dataset.customFontSize);
    }
    updatedTranslations.push(entry);
  });

  if (updatedTranslations.length > 0) {
    imgElement.setAttribute("data-translation-map", JSON.stringify(updatedTranslations));
    imgElement.setAttribute("data-translated", "true");
  } else {
    imgElement.removeAttribute("data-translation-map");
    imgElement.removeAttribute("data-translated");
  }

  const targetLang = document.getElementById("target-lang-selector")?.value || "English";
  if(!imgElement.dataset.cacheKey)return;
  send17({
    action: "saveManualTranslations",
    cacheKey: imgElement.dataset.cacheKey || null,
    pageUrl: window.location.href,
    imageUrl: getRealImageSrc(imgElement),
    targetLang,
    translations: updatedTranslations
  }).then(r=>{if(r?.error)logToHUD(r.error,"#ffaaa5");}).catch(()=>{});
}

// ----------------------------------------------------
// Smart Bubble Geometry, Auto-Fit & Interactive Handles
// ----------------------------------------------------
function fitBubbleElement(boundingBox, textBubble, imgW, imgH, batch) {
  const box=["ymin","xmin","ymax","xmax"].map(k=>Number(boundingBox.dataset[k]));
  if(!MangaCore.validBox(box)||!(imgW>0&&imgH>0)||textBubble.querySelector("textarea"))return;
  if(boundingBox._mp18Repair && boundingBox._mp18Repair.key!==box.join(','))boundingBox._mp18Remove();
  const visual=boundingBox._mp18Repair?{...regionStyle(boundingBox),mode:'restored',background:'transparent',stroke:true,color:'#fff'}:regionStyle(boundingBox);const rect=MangaCore.tightRect(box,imgW,imgH,visual.mode==='cover'&&boundingBox.dataset.manualBox!=='true'?readerPrefs.padding:0);
  if(boundingBox.dataset.manualBox!=='true'&&(visual.mode==='caption'||visual.mode==='outline'||visual.mode==='topcaption')){const h=Math.max(1,Math.min(rect.height,Math.max(18,rect.height*.42)));if(visual.mode!=='topcaption')rect.y+=rect.height-h;rect.height=h;}
  boundingBox.dataset.renderHidden=String(visual.mode==='original');
  const bg=visual.mode==='cover'?visual.background.replace(/^rgb\(([^)]+)\)$/,'rgba($1,'+Math.min(readerPrefs.opacity,visual.maxOpacity??1)+')'):visual.background;
  textBubble.style.backgroundColor=visual.mode==='cover'&&!visual.background.startsWith('rgb')? (readerPrefs.dark?'rgba(45,52,54,'+readerPrefs.opacity+')':'rgba(255,255,255,'+readerPrefs.opacity+')'):bg;
  textBubble.style.fontFamily=document.body.style.getPropertyValue("--manga-font")||MangaCore.fontPacks[studioPrefs.fontPack][1];textBubble.style.color=visual.color;textBubble.style.fontWeight=visual.stroke?'600':'400';textBubble.style.textShadow=visual.stroke?'0 1px 2px #000,1px 0 #000,-1px 0 #000,0 -1px #000':'none';textBubble.style.borderRadius=['caption','topcaption'].includes(visual.mode)?'4px':'0';
  const oldMask=boundingBox.querySelector(':scope > .manga-glyph-layer');oldMask?.remove();
  let maskRows=[],boundary=[];try{maskRows=JSON.parse(boundingBox.dataset.glyphMask||'[]');boundary=JSON.parse(boundingBox.dataset.boundaryMask||'[]');}catch{}
  const selectedMode=boundingBox.dataset.renderMode||readerPrefs.mode;const useGlyph=studioPrefs.mask&&selectedMode==='smart'&&MangaCore.validMask(maskRows);const useBoundary=studioPrefs.boundary&&['smart','soft'].includes(selectedMode)&&MangaCore.validBoundary(boundary);if((useGlyph||useBoundary)&&visual.mode==='cover'&&boundingBox.dataset.manualBox!=='true'&&MangaCore.validSurface(Number(boundingBox.dataset.surface))&&readerPrefs.padding===0){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('manga-glyph-layer');svg.setAttribute('viewBox','0 0 1 1');svg.setAttribute('preserveAspectRatio','none');Object.assign(svg.style,{position:'absolute',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'-1'});const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',useGlyph?MangaCore.polygonMask(maskRows):MangaCore.boundaryPath(boundary));path.setAttribute('fill',visual.background);path.setAttribute('opacity',String(Math.min(readerPrefs.opacity,visual.maxOpacity??1)));svg.append(path);boundingBox.prepend(svg);boundingBox.style.isolation='isolate';textBubble.style.backgroundColor='transparent';
  }
  textBubble.style.visibility=visual.mode==='original'&&!editMode?'hidden':'visible';
  boundingBox.style.left=`${(rect.x+rect.width/2)/imgW*100}%`;
  boundingBox.style.top=`${(rect.y+rect.height/2)/imgH*100}%`;
  boundingBox.style.width=`${rect.width}px`;boundingBox.style.height=`${rect.height}px`;
  const pad=Math.max(0,Math.min(6,rect.height*.055,rect.width*.035));
  Object.assign(textBubble.style,{width:"100%",height:"100%",maxWidth:"100%",maxHeight:"100%",minWidth:"0",minHeight:"0",padding:`${pad}px`,overflow:"hidden"});
  let span=textBubble.querySelector(".manga-dialogue-text");
  if(!span){const text=textBubble.textContent;span=document.createElement("span");span.className="manga-dialogue-text";span.textContent=text;textBubble.replaceChildren(span);}
  Object.assign(span.style,{display:"block",width:"100%",minWidth:"0",maxWidth:"100%",flex:"0 1 100%",whiteSpace:"pre-wrap",overflowWrap:"anywhere",wordBreak:"normal",textWrap:"balance",lineHeight:"1.12",textAlign:"center"});
  const custom=Number(boundingBox.dataset.customFontSize);
  let lo=3,hi=Math.max(3,Math.min(52,rect.height*.65,rect.width*.55,imgW*.038)*readerPrefs.font*(boundingBox.dataset.textType==='sfx'?studioPrefs.sfxScale:1));
  if(custom>0)hi=Math.max(3,Math.min(hi,custom));
  const item={span,textBubble,pad,lo,hi};
  if(batch)batch.push(item);
  else fitGroup([item]);
}
// A DOM measurement after every font write forces layout per bubble. Apply a
// candidate size to the whole group, then read all measurements together.
function fitGroup(items){
  function fits({span,textBubble,pad}){
    return span.scrollHeight<=Math.max(0,textBubble.clientHeight-2*pad)+1 &&
      span.scrollWidth<=Math.max(0,textBubble.clientWidth-2*pad)+1;
  }
  const set=(item,size)=>{item.textBubble.style.fontSize=size+'px';};
  for(const b of items)set(b,b.hi);
  const smaller=items.filter(b=>!fits(b));
  for(let i=0;i<9 && smaller.length;i++){
    for(const b of smaller)set(b,(b.lo+b.hi)/2);
    for(const b of smaller){
      if(fits(b))b.lo=(b.hi+b.lo)/2;
      else b.hi=(b.hi+b.lo)/2;
    }
  }
  for(const b of smaller)set(b,b.lo);
  const overflow=new Set(smaller.filter(b=>!fits(b)));
  for(const b of items){
    b.textBubble.style.overflow=overflow.has(b)&&editMode?'auto':'hidden';
    b.textBubble.style.alignItems=overflow.has(b)?'flex-start':'center';
  }
}

function refitAllBubblesInOverlay(overlayContainer,imgW,imgH){
  const batch=[];
  for(const box of overlayContainer.querySelectorAll('.gemini-bounding-box')){
    const bubble=box.querySelector('.gemini-text-bubble');
    if(bubble)fitBubbleElement(box,bubble,imgW,imgH,batch);
  }
  fitGroup(batch);
}

function openInlineBubbleEditor(boundingBox, textBubble, imgElement) {
  if (textBubble.querySelector("textarea")) return;
  const currentText = textBubble.innerText;
  const input = document.createElement("textarea");
  input.value = currentText;
  input.style.cssText = `
    width: 100%; height: 100%; min-width: 90px; min-height: 45px;
    background: transparent; border: none; color: inherit;
    font-family: inherit; font-weight: inherit; font-size: inherit;
    text-align: center; resize: none; outline: none; padding: 0; margin: 0;
  `;
  textBubble.innerText = "";
  textBubble.appendChild(input);
  input.focus();
  input.select();

  let finished = false;
  const finishEdit = () => {
    if (finished) return;
    finished = true;
    const nextVal = input.value.trim() || currentText;
    textBubble.innerText = nextVal;
    const rect = getRenderedImageRect(imgElement);
    fitBubbleElement(
      boundingBox,
      textBubble,
      Math.max(1, rect.width),
      Math.max(1, rect.height)
    );
    saveTranslationsState(imgElement);
  };

  input.onblur = finishEdit;
  input.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      input.blur();
    } else if (e.key === "Escape") {
      input.value = currentText;
      input.blur();
    }
  };
}

function attachBubbleInteractions(boundingBox, textBubble, overlayContainer, imgElement) {
  const toolbar = document.createElement("div");
  toolbar.className = "gemini-bubble-toolbar";
  toolbar.innerHTML = `
    <span class="gemini-tb-btn gemini-tb-drag" title="Drag to move bubble (or Alt+Drag)">✥</span>
    <span class="gemini-tb-btn gemini-tb-style" title="Cycle local background style">◐</span>
    <span class="gemini-tb-btn gemini-tb-font-down" title="Decrease Font Size">A-</span>
    <span class="gemini-tb-btn gemini-tb-font-up" title="Increase Font Size">A+</span>
    <span class="gemini-tb-btn gemini-tb-peek" title="Hold/Hover to peek original text">👁</span>
    <span class="gemini-tb-btn gemini-tb-edit" title="Edit translation text">✎</span>
    <span class="gemini-tb-btn gemini-tb-del" title="Remove bubble" style="color:#ff8b94;">✕</span>
  `;

  addBubbleTools(toolbar,boundingBox,textBubble,imgElement);
  addRepair(toolbar,boundingBox,textBubble,imgElement);
  const resizeHandle = document.createElement("div");
  resizeHandle.className = "gemini-resize-handle";
  resizeHandle.title = "Drag to resize bubble width & height";

  boundingBox.appendChild(toolbar);
  boundingBox.appendChild(resizeHandle);

  const dragBtn = toolbar.querySelector(".gemini-tb-drag");
  const fontDownBtn = toolbar.querySelector(".gemini-tb-font-down");
  const fontUpBtn = toolbar.querySelector(".gemini-tb-font-up");
  const peekBtn = toolbar.querySelector(".gemini-tb-peek");
  const editBtn = toolbar.querySelector(".gemini-tb-edit");
  const delBtn = toolbar.querySelector(".gemini-tb-del");

  peekBtn.addEventListener("mouseenter", () => boundingBox.classList.add("is-peeking"));
  peekBtn.addEventListener("mouseleave", () => boundingBox.classList.remove("is-peeking"));

  toolbar.querySelector('.gemini-tb-style').onclick=e=>{e.stopPropagation();const modes=['cover','outline','caption','topcaption','fulloutline','soft','original','smart'];const current=boundingBox.dataset.renderMode||'smart';boundingBox.dataset.renderMode=modes[(modes.indexOf(current)+1)%modes.length];const r=getRenderedImageRect(imgElement);fitBubbleElement(boundingBox,textBubble,r.width,r.height);saveTranslationsState(imgElement);};
  const adjustFont = (delta) => {
    const currentPx = parseFloat(window.getComputedStyle(textBubble).fontSize) || 14;
    const nextPx = Math.max(8, Math.min(36, Math.round(currentPx + delta)));
    boundingBox.dataset.customFontSize = nextPx;
    const r=getRenderedImageRect(imgElement);fitBubbleElement(boundingBox,textBubble,r.width,r.height);
    saveTranslationsState(imgElement);
  };
  fontDownBtn.onclick = (e) => {
    e.stopPropagation();
    adjustFont(-1);
  };
  fontUpBtn.onclick = (e) => {
    e.stopPropagation();
    adjustFont(1);
  };

  editBtn.onclick = (e) => {
    e.stopPropagation();
    openInlineBubbleEditor(boundingBox, textBubble, imgElement);
  };
  textBubble.ondblclick = (e) => {
    e.stopPropagation();
    openInlineBubbleEditor(boundingBox, textBubble, imgElement);
  };

  delBtn.onclick = (e) => {
    e.stopPropagation();
    boundingBox._mp18Remove?.();
    boundingBox.remove();
    saveTranslationsState(imgElement);
  };

  const startDrag = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const overlayRect = overlayContainer.getBoundingClientRect();
    const boxRect = boundingBox.getBoundingClientRect();
    const imgW = Math.max(1, overlayRect.width);
    const imgH = Math.max(1, overlayRect.height);

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startCenterX = boxRect.left - overlayRect.left + boxRect.width / 2;
    const startCenterY = boxRect.top - overlayRect.top + boxRect.height / 2;
    const currentW = boxRect.width;
    const currentH = boxRect.height;

    boundingBox.classList.add("is-interacting");

    const onMouseMove = (moveEvent) => {
      const dx = moveEvent.clientX - startMouseX;
      const dy = moveEvent.clientY - startMouseY;

      const halfW = currentW / 2;
      const halfH = currentH / 2;
      const newCenterX = Math.max(halfW, Math.min(imgW - halfW, startCenterX + dx));
      const newCenterY = Math.max(halfH, Math.min(imgH - halfH, startCenterY + dy));

      boundingBox.style.left = `${(newCenterX / imgW) * 100}%`;
      boundingBox.style.top = `${(newCenterY / imgH) * 100}%`;

      const normW = (currentW / imgW) * 1000;
      const normH = (currentH / imgH) * 1000;
      const normCX = (newCenterX / imgW) * 1000;
      const normCY = (newCenterY / imgH) * 1000;

      boundingBox.dataset.xmin = Math.max(0, Math.round(normCX - normW / 2));
      boundingBox.dataset.xmax = Math.min(1000, Math.round(normCX + normW / 2));
      boundingBox.dataset.ymin = Math.max(0, Math.round(normCY - normH / 2));
      boundingBox.dataset.ymax = Math.min(1000, Math.round(normCY + normH / 2));
      boundingBox.dataset.manualBox = "true";
    };

    const onMouseUp = () => {
      window.removeEventListener("pointermove", onMouseMove);
      window.removeEventListener("pointerup", onMouseUp);window.removeEventListener("pointercancel",onMouseUp);
      boundingBox.classList.remove("is-interacting");
      saveTranslationsState(imgElement);
    };

    window.addEventListener("pointermove", onMouseMove);
    window.addEventListener("pointerup", onMouseUp);window.addEventListener("pointercancel",onMouseUp);
  };

  dragBtn.addEventListener("pointerdown", startDrag);
  boundingBox.addEventListener("pointerdown", (e) => {
    if (e.altKey) startDrag(e);
  });

  resizeHandle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    const overlayRect = overlayContainer.getBoundingClientRect();
    const boxRect = boundingBox.getBoundingClientRect();
    const imgW = Math.max(1, overlayRect.width);
    const imgH = Math.max(1, overlayRect.height);

    const startMouseX = e.clientX;
    const startMouseY = e.clientY;
    const startW = boxRect.width;
    const startH = boxRect.height;
    const centerX = boxRect.left - overlayRect.left + startW / 2;
    const centerY = boxRect.top - overlayRect.top + startH / 2;

    boundingBox.classList.add("is-interacting");

    const onMouseMove = (moveEvent) => {
      const dx = moveEvent.clientX - startMouseX;
      const dy = moveEvent.clientY - startMouseY;

      const newW = Math.max(40, Math.min(imgW * 0.96, startW + dx * 1.5));
      const newH = Math.max(26, Math.min(imgH * 0.92, startH + dy * 1.5));

      const normW = (newW / imgW) * 1000;
      const normH = (newH / imgH) * 1000;
      const normCX = (centerX / imgW) * 1000;
      const normCY = (centerY / imgH) * 1000;

      boundingBox.dataset.xmin = Math.max(0, Math.round(normCX - normW / 2));
      boundingBox.dataset.xmax = Math.min(1000, Math.round(normCX + normW / 2));
      boundingBox.dataset.ymin = Math.max(0, Math.round(normCY - normH / 2));
      boundingBox.dataset.ymax = Math.min(1000, Math.round(normCY + normH / 2));
      boundingBox.dataset.manualBox = "true";

      fitBubbleElement(boundingBox, textBubble, imgW, imgH);
    };

    const onMouseUp = () => {
      window.removeEventListener("pointermove", onMouseMove);
      window.removeEventListener("pointerup", onMouseUp);window.removeEventListener("pointercancel",onMouseUp);
      boundingBox.classList.remove("is-interacting");
      saveTranslationsState(imgElement);
    };

    window.addEventListener("pointermove", onMouseMove);
    window.addEventListener("pointerup", onMouseUp);window.addEventListener("pointercancel",onMouseUp);
  });
}

function mountTranslations(imgElement, translations, cropOffset = null, preview = false) {
  injectOverlayStyles();

  if (!cropOffset && imgElement._linkedOverlay && imgElement._linkedOverlay.parentNode) {
    imgElement._linkedOverlay.remove();
    mountedOverlays.delete(imgElement);
  }

  let overlayContainer =
    cropOffset && imgElement._linkedOverlay ? imgElement._linkedOverlay : null;

  if (!overlayContainer) {
    overlayContainer = document.createElement("div");
    overlayContainer.className = "gemini-translation-overlay";
    overlayContainer.classList.toggle("manga-show-original",showOriginal);overlayContainer.classList.toggle("manga-edit-mode",editMode&&!showOriginal);
    overlayContainer.style.cssText = `
      position: absolute; 
      pointer-events: none; 
      z-index: 2147483646; 
      overflow: hidden;
    `;
    imgElement._linkedOverlay = overlayContainer;
    document.body.appendChild(overlayContainer);
  }

  const isDark = document.getElementById("dark-theme-cb")?.checked;
  const opacity = document.getElementById("opacity-slider")?.value || "1";
  const bgColor = isDark ? `rgba(45, 52, 54, ${opacity})` : `rgba(255, 255, 255, ${opacity})`;
  const txtColor = isDark ? "#f4f4f5" : "#171717";
  const customFont =
    document.body.style.getPropertyValue("--manga-font") ||
    "Arial, sans-serif";

  const rect = getRenderedImageRect(imgElement);
  const imgW = Math.max(1, rect.width || imgElement.naturalWidth || 800);
  const imgH = Math.max(1, rect.height || imgElement.naturalHeight || 1200);

  const batch=[];
  translations.forEach((item) => {
    if (!item.box_2d || item.box_2d.length !== 4 || !item.translated) return;

    let [ymin, xmin, ymax, xmax] = item.box_2d.map(Number);
    if (isNaN(ymin) || isNaN(xmin)) return;

    if (false) {
      ymin *= 1000;
      xmin *= 1000;
      ymax *= 1000;
      xmax *= 1000;
    }
    if (xmin > xmax) [xmin, xmax] = [xmax, xmin];
    if (ymin > ymax) [ymin, ymax] = [ymax, ymin];
    if (!MangaCore.validBox([ymin,xmin,ymax,xmax])) return;

    if (cropOffset) {
      ymin = cropOffset.y * 1000 + ymin * cropOffset.h;
      xmin = cropOffset.x * 1000 + xmin * cropOffset.w;
      ymax = cropOffset.y * 1000 + ymax * cropOffset.h;
      xmax = cropOffset.x * 1000 + xmax * cropOffset.w;
    }

    const boundingBox = document.createElement("div");
    boundingBox.className = "gemini-bounding-box";
    boundingBox.dataset.ymin = ymin;
    boundingBox.dataset.xmin = xmin;
    boundingBox.dataset.ymax = ymax;
    boundingBox.dataset.xmax = xmax;
    if(item.speaker)boundingBox.dataset.speaker=item.speaker;
    boundingBox.dataset.originalText = item.original_text || "";
    boundingBox.dataset.textType = item.text_type || "dialogue";
    if(MangaCore.validSurface(item.surface))boundingBox.dataset.surface=String(item.surface);
    if(item.renderMode)boundingBox.dataset.renderMode=item.renderMode;
    if(MangaCore.validMask(item.glyphMask))boundingBox.dataset.glyphMask=JSON.stringify(item.glyphMask);if(MangaCore.validBoundary(item.boundaryMask))boundingBox.dataset.boundaryMask=JSON.stringify(item.boundaryMask);
    if (item.manualBox) boundingBox.dataset.manualBox = "true";
    if (item.customFontSize) boundingBox.dataset.customFontSize = item.customFontSize;

    const textBubble = document.createElement("div");
    textBubble.className = "gemini-text-bubble";
    textBubble.style.cssText = `
      background-color: ${bgColor}; 
      color: ${txtColor}; 
      font-family: ${customFont}; 
      font-weight: 600;
      text-align: center;
      padding: 0;
      border-radius: 2px;
      border: 0;
      box-shadow: none;
      min-width: 0;
      white-space: pre-wrap; 
      overflow-wrap: anywhere;
      word-break: normal;
      overflow: hidden;
      display: flex; 
      align-items: center; 
      justify-content: center; 
      box-sizing: border-box;
      line-height: 1.22; 
      transition: opacity 0.15s; 
      cursor: default;
    `;
    textBubble.title = `Original: ${item.original_text || "Unknown"}\n(Hover for tools • Alt+Drag to move • Double-click to edit)`;
    if(item.speaker)textBubble.title="Likely speaker · "+item.speaker+"\n"+textBubble.title;
    textBubble.innerText = item.translated;

    boundingBox.appendChild(textBubble);
    overlayContainer.appendChild(boundingBox);

    if(!preview){boundingBox._mp18Attach=()=>{delete boundingBox._mp18Attach;attachBubbleInteractions(boundingBox,textBubble,overlayContainer,imgElement);};if(editMode)boundingBox._mp18Attach();}
    fitBubbleElement(boundingBox, textBubble, imgW, imgH,batch);
  });
  fitGroup(batch);

  if (cropOffset) {
    saveTranslationsState(imgElement);
  }

  overlayResize.observe(imgElement);
  mountedOverlays.set(imgElement, {
    overlayContainer,
    lastW: Math.round(imgW),
    lastH: Math.round(imgH),
    lastTop: null,
    lastLeft: null
  });
  startGlobalOverlaySync();
}

// ----------------------------------------------------
// Feature: Lasso / Region Crop (with Escape / Right-Click Cancel)
// ----------------------------------------------------
function enableLassoTool(forceScreenshot=false) {
  if (isLassoActive) return;
  isLassoActive = true;
  logToHUD("✂️ Draw a box over the text to translate (Press Esc to cancel).", "#ffd3b6");

  const overlay = document.createElement("div");
  overlay.style.cssText = `position:fixed; top:0; left:0; width:100vw; height:100vh; background:rgba(0,0,0,0.3); z-index:2147483645; cursor:crosshair; touch-action:none;`;
  document.body.appendChild(overlay);

  let startX = 0,
    startY = 0,
    selectionBox = null;

  const cleanupLasso = () => {
    overlay.remove();
    if (selectionBox) selectionBox.remove();
    window.removeEventListener("keydown", onKeyDown);
    isLassoActive = false;
  };

  const onKeyDown = (e) => {
    if (e.key === "Escape") {
      cleanupLasso();
      logToHUD("✂️ Crop cancelled.", "#b2bec3");
    }
  };
  window.addEventListener("keydown", onKeyDown);

  overlay.oncontextmenu = (e) => {
    e.preventDefault();
    cleanupLasso();
    logToHUD("✂️ Crop cancelled.", "#b2bec3");
  };

  overlay.onpointercancel=cleanupLasso;
  overlay.onpointerdown = (e) => {
    if (!e.isTrusted||e.button !== 0) return;
    startX = e.clientX;
    startY = e.clientY;
    selectionBox = document.createElement("div");
    selectionBox.style.cssText = `position:fixed; border: 2px dashed #ff9aa2; background:rgba(255, 154, 162, 0.2); pointer-events:none; border-radius:8px; z-index:2147483646;`;
    selectionBox.style.left = startX + "px";
    selectionBox.style.top = startY + "px";
    document.body.appendChild(selectionBox);
  };

  overlay.onpointermove = (e) => {
    if (!selectionBox) return;
    const currentX = e.clientX,
      currentY = e.clientY;
    selectionBox.style.left = Math.min(startX, currentX) + "px";
    selectionBox.style.top = Math.min(startY, currentY) + "px";
    selectionBox.style.width = Math.abs(currentX - startX) + "px";
    selectionBox.style.height = Math.abs(currentY - startY) + "px";
  };

  overlay.onpointerup = async (e) => {
    if (!e.isTrusted||e.button !== 0||!selectionBox) return;
    const endX = e.clientX,
      endY = e.clientY;
    cleanupLasso();

    const rectL = Math.min(startX, endX),
      rectT = Math.min(startY, endY),
      rectW = Math.abs(endX - startX),
      rectH = Math.abs(endY - startY);
    if (rectW < 20 || rectH < 20) return logToHUD("⚠️ Crop area too small.", "#ffaaa5");

    const elements = document.elementsFromPoint(rectL + rectW / 2, rectT + rectH / 2);
    const img = elements.find((el) => el instanceof HTMLImageElement && el.width > 150);
    if (forceScreenshot || !img) return translateScreenshotRegion(rectL,rectT,rectW,rectH);

    const imgRect = getRenderedImageRect(img);
    const pctX = Math.max(0, (rectL - imgRect.left) / imgRect.width);
    const pctY = Math.max(0, (rectT - imgRect.top) / imgRect.height);
    const pctW = Math.min(1 - pctX, rectW / imgRect.width);
    const pctH = Math.min(1 - pctY, rectH / imgRect.height);

    logToHUD(`✂️ Analyzing Cropped Region...`, "#a2cffe");
    const apiChoice = document.getElementById("api-selector")?.value || "cascade";
    const targetLang = document.getElementById("target-lang-selector")?.value || "English";

    const runId = generation;
    const originalSrc = getRealImageSrc(img);
    try {
      const b64Data = await getBase64Image(img);
      if (runId !== generation || originalSrc !== getRealImageSrc(img)) return;
      const response = await send17({
        action: "translateImage",
        imageUrl: getRealImageSrc(img),
        base64Data: b64Data,
        api: apiChoice,
        targetLang: targetLang,
        pageUrl: window.location.href,
        cropRect: { x: pctX, y: pctY, w: pctW, h: pctH }
      });
      if (runId !== generation || !img.isConnected || originalSrc !== getRealImageSrc(img)) return;
      if(response?.error) {logToHUD(response.error,"#ffaaa5");return;}
      if (response && response.translations && response.translations.length > 0) {
        logToHUD(`✅ Region Translated!`, "#00b894");
        mountTranslations(img, response.translations, {
          x: pctX,
          y: pctY,
          w: pctW,
          h: pctH
        });
      } else {
        logToHUD(`❌ No text found in selection.`, "#ffaaa5");
      }
    } catch (err) {
      logToHUD(`❌ Crop Failed: ${err.message}`, "#ffaaa5");
    }
  };
}

async function translateScreenshotRegion(x,y,w,h){
  if(window!==window.top)return logToHUD('Use the top-frame HUD for screenshot regions.','#ffaaa5');
  if(!confirm('Translate the selected visible region? Its cropped pixels will be sent to your Gemini API.'))return;
  const run=generation,hud=document.getElementById('gemini-manga-hud'),overlays=[...mountedOverlays.values()].map(v=>v.overlayContainer);const hidden=[hud,...overlays].filter(Boolean).map(el=>[el,el.style.visibility]);
  let capture;try{hidden.forEach(([el])=>el.style.visibility='hidden');await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));capture=await send17({action:'captureRegion',rect:{x,y,w,h},viewport:{w:innerWidth,h:innerHeight}});}catch(e){return logToHUD(e.message,'#ffaaa5');}finally{hidden.forEach(([el,v])=>el.style.visibility=v);}
  if(run!==generation)return;if(!capture?.base64Data)return logToHUD(capture?.error||'Screenshot failed.','#ffaaa5');
  const anchor=document.createElement('div');anchor.className='manga-capture-anchor';anchor.style.cssText=`position:absolute;pointer-events:none;left:${x+scrollX}px;top:${y+scrollY}px;width:${w}px;height:${h}px`;document.body.append(anchor);anchor._captureData=capture.base64Data;
  try{const result=await send17({action:'translateImage',imageUrl:getRealImageSrc(anchor),base64Data:capture.base64Data,api:document.getElementById('api-selector')?.value||'cascade',targetLang:document.getElementById('target-lang-selector')?.value||'English',enableSlicing:true});if(run!==generation||result?.error||!result?.translations?.length){anchor.remove();return logToHUD(result?.error||'No text confirmed.','#ffaaa5');}anchor.dataset.cacheKey=result.cacheKey;anchor.dataset.translationMap=JSON.stringify(result.translations);anchor.dataset.translated='true';mountTranslations(anchor,result.translations);logToHUD('Visible region translated.');}catch(e){anchor.remove();logToHUD(e.message,'#ffaaa5');}
}

// ----------------------------------------------------
// Feature: Export JSON
// ----------------------------------------------------
function exportCacheJSON() {
  const targetLang = document.getElementById("target-lang-selector")?.value || "English";
  const translatedImages = [...new Set([...MangaCore.sourceElements(),...document.querySelectorAll(".manga-capture-anchor")])].filter(el=>el.hasAttribute("data-translation-map"));
  if (translatedImages.length === 0) {
    return logToHUD("⚠️ No translated images to export.", "#ffaaa5");
  }

  const exportPayload = {};
  translatedImages.forEach((img, idx) => {
    const key = `${window.location.href}_${getRealImageSrc(img)}_${targetLang}`;
    try {
      exportPayload[key] = {
        pageIndex: idx + 1,
        imageUrl: getRealImageSrc(img),
        translations: JSON.parse(img.getAttribute("data-translation-map"))
      };
    } catch (e) {}
  });

  const dataStr =
    "data:text/json;charset=utf-8," +
    encodeURIComponent(JSON.stringify(exportPayload, null, 2));
  const dlAnchorElem = document.createElement("a");
  dlAnchorElem.setAttribute("href", dataStr);
  dlAnchorElem.setAttribute("download", `manga_chapter_translations_${targetLang}.json`);
  document.body.appendChild(dlAnchorElem);
  dlAnchorElem.click();
  dlAnchorElem.remove();
  logToHUD("💾 JSON Chapter Exported!", "#00b894");
}

// ----------------------------------------------------
// Helper: Multi-line & CJK-Aware Canvas Text Wrapper
// ----------------------------------------------------
function wrapCanvasTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || "").split(/\r?\n/);
  const lines = [];

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    // Split into words, or individual characters if a token exceeds maxWidth (e.g. CJK or "AAAA...")
    const rawTokens = trimmed.split(/\s+/);
    let currentLine = "";

    for (const token of rawTokens) {
      if (ctx.measureText(token).width > maxWidth) {
        if (currentLine) {
          lines.push(currentLine.trim());
          currentLine = "";
        }
        let charBuf = "";
        for (const ch of Array.from(token)) {
          if (ctx.measureText(charBuf + ch).width > maxWidth && charBuf) {
            lines.push(charBuf);
            charBuf = ch;
          } else {
            charBuf += ch;
          }
        }
        currentLine = charBuf + " ";
      } else {
        const testLine = currentLine + token + " ";
        if (ctx.measureText(testLine).width > maxWidth && currentLine) {
          lines.push(currentLine.trim());
          currentLine = token + " ";
        } else {
          currentLine = testLine;
        }
      }
    }

    if (currentLine.trim()) {
      lines.push(currentLine.trim());
    }
  }

  return lines.length > 0 ? lines : [""];
}

// ----------------------------------------------------
// Feature: Smart Baking (CBZ / PDF / ZIP) — Honors Manual Drag & Resize!
// ----------------------------------------------------
async function bakeAndSaveImages(exportFormat) {
  const translatedImages = [...new Set([...MangaCore.sourceElements(),...document.querySelectorAll(".manga-capture-anchor")])].filter(el=>el.hasAttribute("data-translation-map"));
  if (translatedImages.length === 0) return logToHUD("⚠️ Translate a page first.", "#ffaaa5");

  logToHUD(
    `🖼️ Baking ${translatedImages.length} images to ${exportFormat.toUpperCase()}...`,
    "#dcd3ff"
  );
  const bakedCanvases = [];let exportBytes=0;
  const customFontFamily =
    document.body.style.getPropertyValue("--manga-font") || "Arial, sans-serif";
  const isDark = document.getElementById("dark-theme-cb")?.checked;
  const bgColor = isDark ? "#2d3436" : "#ffffff";
  const txtColor = isDark ? "#f4f4f5" : "#171717";

  for (let i = 0; i < translatedImages.length; i++) {
    const img = translatedImages[i];
    const translations = JSON.parse(img.getAttribute("data-translation-map") || "[]");
    const realSrc = getRealImageSrc(img);

    try {
      let dataUrl;
      const b64 = await getBase64Image(img);
      if (b64) {
        dataUrl = `data:image/png;base64,${b64}`;
      } else {
        const res = await send17({
          action: "fetchImageAsDataUrl",
          imageUrl: realSrc
        });
        if (res && res.dataUrl) dataUrl = res.dataUrl;
        else throw new Error(res?.error || "Network & Canvas extraction failed.");
      }

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      const imageObj = new Image();
      await new Promise((r, rej) => {
        imageObj.onload = r;
        imageObj.onerror = () => rej(new Error("Image decode failed."));
        imageObj.src=dataUrl;
      });
      if(imageObj.width*imageObj.height>32000000)throw new Error("Export page exceeds pixel limit");
      canvas.width = imageObj.width;
      canvas.height = imageObj.height;
      ctx.drawImage(imageObj, 0, 0);

      const renderedRect = getRenderedImageRect(img);
      const scaleFactor =
        renderedRect.width > 0 ? canvas.width / renderedRect.width : 1;

      translations.forEach((item) => {
        if (!item.box_2d || !item.translated) return;
        let [ymin, xmin, ymax, xmax] = item.box_2d.map(Number);
        if (false) {
          ymin *= 1000;
          xmin *= 1000;
          ymax *= 1000;
          xmax *= 1000;
        }

        const origX = (xmin / 1000) * canvas.width;
        const origY = (ymin / 1000) * canvas.height;
        const origW = ((xmax - xmin) / 1000) * canvas.width;
        const origH = ((ymax - ymin) / 1000) * canvas.height;
        const centerX = origX + origW / 2;
        const centerY = origY + origH / 2;

        const patch=repairFor(img,item.box_2d);
        if(patch)ctx.drawImage(patch.canvas,origX,origY,origW,origH);
        const visual=patch?{mode:'restored',stroke:true,color:'#fff'}:MangaCore.styleRegion(item.text_type,item.surface,item.renderMode||readerPrefs.mode,item.renderMode?(['smart','soft','topcaption','fulloutline'].includes(item.renderMode)?'outline':item.renderMode):readerPrefs.sfx,readerPrefs.dark);
        if(visual.mode==='original')return;
        const r=MangaCore.tightRect([ymin,xmin,ymax,xmax],canvas.width,canvas.height,visual.mode==='cover'&&!item.manualBox?readerPrefs.padding:0);
        if(!item.manualBox&&(visual.mode==='caption'||visual.mode==='outline'||visual.mode==='topcaption')){const h=Math.max(1,Math.min(r.height,Math.max(18*scaleFactor,r.height*.42)));if(visual.mode!=='topcaption')r.y+=r.height-h;r.height=h;}
        const pad=Math.max(1,Math.min(6*scaleFactor,r.height*.055,r.width*.035));
        const availableW=Math.max(1,r.width-2*pad),availableH=Math.max(1,r.height-2*pad);
        let lo=1,hi=Math.max(1,Math.min(52*scaleFactor,r.height*.65,r.width*.55,canvas.width*.038,item.customFontSize?item.customFontSize*scaleFactor:Infinity)*readerPrefs.font*(item.text_type==='sfx'?studioPrefs.sfxScale:1));
        function layout(size){ctx.font=`${visual.stroke?600:400} ${size}px ${document.body.style.getPropertyValue("--manga-font")||MangaCore.fontPacks[studioPrefs.fontPack][1]}`;return wrapCanvasTextLines(ctx,item.translated,availableW);}
        for(let j=0;j<12;j++){const m=(lo+hi)/2;const lines=layout(m);if(lines.length*m*1.15<=availableH&&lines.every(l=>ctx.measureText(l).width<=availableW))lo=m;else hi=m;}
        const lines=layout(lo),lineHeight=lo*1.15;
        if(!visual.stroke){ctx.save();ctx.globalAlpha=visual.mode==="cover"?Math.min(readerPrefs.opacity,visual.maxOpacity??1):1;ctx.fillStyle=visual.background;const chosen=item.renderMode||readerPrefs.mode;const mask=studioPrefs.mask&&chosen==='smart'&&MangaCore.validMask(item.glyphMask)?item.glyphMask:studioPrefs.boundary&&['smart','soft'].includes(chosen)&&MangaCore.validBoundary(item.boundaryMask)?item.boundaryMask:null;if(mask&&visual.mode==='cover'&&!item.manualBox&&readerPrefs.padding===0&&MangaCore.validSurface(item.surface)){for(let y=0;y<16;y++)for(let x=0;x<16;x++)if(mask[y]&(1<<x))ctx.fillRect(r.x+x*r.width/16,r.y+y*r.height/16,r.width/16+.2,r.height/16+.2);}else ctx.fillRect(r.x,r.y,r.width,r.height);ctx.restore();}
        ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.width,r.height);ctx.clip();
        ctx.fillStyle=visual.color;ctx.textAlign="center";ctx.textBaseline="middle";
        const startY=r.y+(r.height-lines.length*lineHeight)/2+lineHeight/2;
        lines.forEach((l,j)=>{if(visual.stroke){ctx.strokeStyle="#000";ctx.lineWidth=Math.max(1,lo*.12);ctx.lineJoin="round";ctx.strokeText(l,r.x+r.width/2,startY+j*lineHeight);}ctx.fillText(l,r.x+r.width/2,startY+j*lineHeight);});ctx.restore();
      });

      const payload=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",0.92));
      const page={width:canvas.width,height:canvas.height,blob:payload};canvas.width=canvas.height=0;if(!payload)throw new Error("JPEG encoding failed");
      exportBytes+=payload.size;if(exportBytes>128*1024*1024)throw new Error("Export exceeds 128 MiB; export fewer pages.");
      bakedCanvases.push(page);
      logToHUD(`📦 Rendered page ${i + 1}...`, "#00b894");
    } catch (err) {
      logToHUD(`❌ Render failed on page ${i + 1}: ${err.message}`, "#ffaaa5");
    }
  }

  logToHUD(`🗜️ Compiling ${exportFormat.toUpperCase()} file...`, "#a2cffe");
  try {
    if (exportFormat === "cbz") await window.MangaRenderer.exportCBZ(bakedCanvases);
    else if (exportFormat === "zip") await window.MangaRenderer.exportZIP(bakedCanvases);
    else if (exportFormat === "pdf") await window.MangaRenderer.exportPDF(bakedCanvases);
    logToHUD(`🎉 ${exportFormat.toUpperCase()} Downloaded successfully!`, "#dcd3ff");
  } catch (err) {
    logToHUD(`❌ Export failed: ${err.message}`, "#ffaaa5");
  }
}

// ----------------------------------------------------
// Global Helper Functions
// ----------------------------------------------------
function getRenderedImageRect(img) {
  const rect = img.getBoundingClientRect();
  if (!(img instanceof HTMLImageElement)) return rect;
  if (rect.width === 0 || rect.height === 0) return rect;
  const style = window.getComputedStyle(img);
  const pL = parseFloat(style.paddingLeft) || 0,
    pR = parseFloat(style.paddingRight) || 0;
  const pT = parseFloat(style.paddingTop) || 0,
    pB = parseFloat(style.paddingBottom) || 0;
  const bL = parseFloat(style.borderLeftWidth) || 0,
    bT = parseFloat(style.borderTopWidth) || 0;
  const bR = parseFloat(style.borderRightWidth) || 0,
    bB = parseFloat(style.borderBottomWidth) || 0;

  const contentW = Math.max(0, rect.width - pL - pR - bR - bL);
  const contentH = Math.max(0, rect.height - pT - pB - bB - bT);
  const natW = img.naturalWidth || contentW,
    natH = img.naturalHeight || contentH;

  if (
    style.objectFit === "contain" ||
    style.objectFit === "scale-down" ||
    style.objectFit === "cover"
  ) {
    const natRatio = natW / natH,
      rendRatio = contentW / contentH;
    let rW = contentW,
      rH = contentH,
      offX = 0,
      offY = 0;

    if (style.objectFit === "cover") {
      if (natRatio > rendRatio) {
        rW = contentH * natRatio;
        offX = (contentW - rW) / 2;
      } else {
        rH = contentW / natRatio;
        offY = (contentH - rH) / 2;
      }
    } else {
      if (natRatio > rendRatio) {
        rH = contentW / natRatio;
        offY = (contentH - rH) / 2;
      } else {
        rW = contentH * natRatio;
        offX = (contentW - rW) / 2;
      }
    }
    return {
      top: rect.top + bT + pT + offY,
      left: rect.left + bL + pL + offX,
      width: rW,
      height: rH,
      bottom: rect.top + bT + pT + offY + rH,
      right: rect.left + bL + pL + offX + rW
    };
  }

  return {
    top: rect.top + bT + pT,
    left: rect.left + bL + pL,
    width: contentW,
    height: contentH,
    bottom: rect.top + bT + pT + contentH,
    right: rect.left + bL + pL + contentW
  };
}
// Auto injection is only registered for explicitly opted-in origins; exact chapter policy checked in worker.
addEventListener('inkChapterReady',()=>{autoBooted=false;void loadChapterControls();void autoResumeBoot();});

})();