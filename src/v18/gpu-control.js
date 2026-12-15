async function gpuControl(action,sender,voices=false){
  if(action==='gpuSettings'){
    if(!sender.tab?.id)throw Error('Open a reader first.');
    await chrome.tabs.create({url:chrome.runtime.getURL('gpu.html')});
    return {success:true};
  }
  if(action==='gpuPrepare'&&sender.tab?.id&&!liveSession){
    if(voices===true)void inferLocal({kind:'voice',prime:true}).catch(()=>{});
    return inferLocal({kind:'gpuSpeech',prime:true});
  }
  if(action==='gpuProbe' && (sender.tab?.id||sender.url===chrome.runtime.getURL('gpu.html'))){
    return inferLocal({kind:'gpuSpeech',probe:true});
  }
  if(sender.url!==chrome.runtime.getURL('gpu.html'))throw Error('Use GPU settings.');
  if(liveSession)throw Error('Stop subtitles before testing.');
  const blob=await (await fetch(chrome.runtime.getURL('vendor/gpu18/sample.wav'))).blob();
  const wav=await blobBase64(blob);
  // Run both workers with bundled audio so first-time WASM initialization
  // cannot cost the first label when starting Look ahead after this test.
  const speaker=inferLocal({kind:'voice',wav}).then(r=>Boolean(r.rows?.length),()=>false);
  const pass=()=>inferLocal({kind:'gpuSpeech',wav,language:'English'});
  const a=await pass(),b=await pass();
  const text=b.cues.map(c=>c.text).join(' ').slice(0,250);
  return {first:a.ms,next:b.ms,text,speaker:await speaker,ok:/train.+station/i.test(text)};
}

function castSchema18(schema,job){
  if(!job?.gpu || !job.series?.cast?.some(c=>c.look))return;
  const item=schema.properties.translations.items;
  item.properties.p={type:'INTEGER'};
  item.required.push('p');
}

function visualPrompt18(job){
  if(!job?.gpu || !job.series?.cast?.some(c=>c.look))return '';
  return '\nFor each dialogue return integer p. Select a speaker only when the balloon tail, panel context and the visible character description agree. Use the 1-based index of that profile in the ordered character list. Use 0 if uncertain, for narration, for SFX, or if the speaker is off panel. Do not name the speaker in the translated line.';
}
