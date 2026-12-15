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
function addRepair(toolbar,box,bubble,img){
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
