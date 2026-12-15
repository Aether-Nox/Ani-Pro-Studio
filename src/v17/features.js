let activeSeries=null;
function series17(){
  return activeSeries?.language===document.getElementById('target-lang-selector')?.value?activeSeries.name:'';
}
function send17(data){
  return chrome.runtime.sendMessage({action:'mp17',data:{...data,series:data.series??series17()}});
}
function report17(result,n){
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
  memory.innerHTML='<summary style="font-weight:700;cursor:pointer">Series memory · <span id="mp17-active">Off</span></summary>'+
    '<p>Use the same series name for its chapters and episodes. Terms are local and shared with Gemini during translation. Live mode reads saved terms.</p>'+
    '<input id="mp17-series" maxlength="80" placeholder="Series name" aria-label="Series name" style="width:100%">'+
    '<div style="display:flex;gap:6px;margin:6px 0"><button class="cute-btn btn-blue" id="mp17-load">Use series</button><button class="cute-btn btn-peach" id="mp17-off">Turn off</button></div>'+
    '<textarea id="mp17-terms" placeholder="Original name = Preferred translation" aria-label="Terms for this series" rows="4" style="width:100%;box-sizing:border-box"></textarea>'+
    '<small>Use series reloads all learned terms. Save pins the displayed list and replaces older entries.</small>'+
    '<div style="display:flex;gap:6px;margin:6px 0"><button class="cute-btn btn-green" id="mp17-save">Save terms</button><button class="cute-btn btn-salmon" id="mp17-forget">Forget series</button></div>'+
    '<output id="mp17-series-info" role="status"></output>';
  main.before(memory);
  const q=id=>hud.querySelector('#mp17-'+id);
  const language=()=>hud.querySelector('#target-lang-selector').value;
  function off(){
    activeSeries=null;
    q('active').textContent='Off';q('terms').value='';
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
        const res=await send17({action:action==='load'?'readMemory':'writeMemory',series:name,language:lang,terms});
        if(!res?.success)throw Error(res?.error||'Could not open series.');
        if(lang!==language()||q('series').value.trim()!==name)return;
        if(action==='forget')return off();
        activeSeries={name,language:lang};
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
    '<label><input id="mp17-adaptive" type="checkbox" checked> Adaptive 2×–4×</label>'+
    '<label><input id="mp17-cache" type="checkbox"> Save timed subtitles locally</label></div>'+
    '<div style="display:flex;gap:5px;align-items:center"><select id="mp17-format" aria-label="Subtitle export format" style="max-width:76px"><option value="srt">SRT</option><option value="ass">ASS</option><option value="vtt">VTT</option></select>'+
    '<button id="mp17-export" disabled class="cute-btn btn-peach">Export</button>'+
    '<button id="mp17-clear" class="cute-btn btn-salmon">Clear</button></div>'+
    '<small id="mp17-count" role="status">No translated lines yet</small>';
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
