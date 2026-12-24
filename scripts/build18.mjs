// The v17.1 bundles are immutable inputs. Require every integration point so
// build errors cannot silently route a v18 request to an older database.
import {readFileSync,writeFileSync} from 'node:fs';
const read=f=>readFileSync(f,'utf8');
const src=name=>read('src/v18/'+name+'.js');
function patch(s,a,b){
  if(!s.includes(a))throw Error('Missing v18 integration point: '+a.slice(0,85));
  return s.replace(a,()=>b);
}
function scoped(s){
  return s.replaceAll('mp17','mp18').replaceAll('subtitles17:','subtitles18:')
    .replaceAll('V17','V18').replaceAll('manga-pro-v17','manga-pro-v18')
    .replaceAll('readerPrefs17','readerPrefs18').replaceAll('Manga Pro 17.1','Manga Pro 18.2')
    .replaceAll('options17.','options18.').replaceAll('core17.','core18.').replaceAll('reader17.','reader18.')
    .replaceAll('Version 17 memory','Version 18 memory').replaceAll('memory-options.js','memory-options18.js')
    .replaceAll('v16 and v17. Changes affect both versions.','all three versions. Key changes affect all versions.');
}
for(const file of ['core','options','studio-options','reader']){
  writeFileSync('dist/'+file+'18.js',scoped(read('dist/'+file+'17.js')));
}
for(const file of ['options','reader'])writeFileSync(file+'18.html',scoped(read(file+'17.html')));
writeFileSync('dist/memory-options18.js',read('dist/memory-options.js').replaceAll('v17','v18'));
for(const name of ['tri','inference'])writeFileSync('dist/'+name+(name==='tri'?'':'18')+'.js',src(name));
writeFileSync('dist/gpu-settings.js',src('gpu-settings'));
writeFileSync('options18.html',patch(read('options18.html'),'</header>','<a href="gpu.html" style="margin-left:auto;color:inherit;font-weight:bold">GPU · v18.gpu ↗</a></header>'));
writeFileSync('dist/voices18.mjs',read('src/v18/voices.mjs'));
writeFileSync('dist/gpu18.mjs',read('src/v18/gpu.mjs'));
writeFileSync('dist/ai18.mjs',read('src/v18/ai.mjs'));

// Keep the archived 100 ms worklet intact for previous versions and local speech.
writeFileSync('dist/live18-pcm.js',read('src/pcm.js').replaceAll('new Int16Array(1600)','new Int16Array(320)'));
let worker=read('dist/v17-worker.js');
function w(a,b){worker=patch(worker,a,b);}
for(const name of ['subtitles','caption-worker','vision'])w(read('src/v17/'+name+'.js'),src(name));
w('function smartStrip(bitmap,original){',src('strip')+'\nfunction smartStrip(bitmap,original){');
w('compact?smartStrip(bitmap,originalGrid):originalGrid;', 'compact?balanceStrip(bitmap,smartStrip(bitmap,originalGrid),findCleanHorizontalCutY,task?.boost):originalGrid;');
w('const previous=allSliceJobs===originalGrid?[]:[originalGrid];',
  'const previous=allSliceJobs===originalGrid?[]:[originalGrid];\n        if(task.boost&&!task.gpu)previous.push(balanceStrip(bitmap,smartStrip(bitmap,originalGrid),findCleanHorizontalCutY,false));');
w('isRetry = false, ocrSafeLevel = 0)', 'isRetry = false, ocrSafeLevel = 0, tallLimit = 0)');
w('const MAX_HEIGHT = isTallStrip', 'const MAX_HEIGHT = tallLimit || (isTallStrip');
w('          : 1800;', '          : 1800);');
w('const seriesWrites=new Map();',src('bridge')+'\n'+src('gpu-control')+'\n'+src('voice-match')+'\n'+src('speech')+'\nconst seriesWrites=new Map();');
w('openEngine(sender.tab.id,17,', "openEngine(sender.tab.id,request.gpu?'18.gpu':18,");
w('policies[url]={mode,settings:', 'policies[url]={mode,gpu:request.gpu===true,settings:');
w('return {id,pinned:', 'return {id,cast:cleanCast(stored?.cast||[]),pinned:');
w("return '\\nUse these preferred", "return castPrompt(memory)+'\\nUse these preferred");
w('async function changeMemory(id,terms){','async function changeMemory(id,terms,cast){');
w('pinned:sanitizeTerms(terms),learned:[],revision:', 'cast:cleanCast(cast||[]),pinned:sanitizeTerms(terms),learned:[],revision:');
w('await changeMemory(id,request.terms);','await changeMemory(id,request.terms,request.cast);');
w('terms:sanitizeTerms([...m.pinned,...m.learned]),revision:', 'cast:m.cast,terms:sanitizeTerms([...m.pinned,...m.learned]),revision:');
w("  if(['readCues'", "  if(request.action==='paint18')return paintMessage(request,sender,sendResponse);\n  if(['readCues'");
w('  if(request.action===\'paint18\')', "  if(['gpuProbe','gpuWarm','gpuSettings','gpuPrepare'].includes(request.action)){gpuControl(request.action,sender,request.voices).then(sendResponse,e=>sendResponse({error:e.message}));return true;}\n  if(request.action==='paint18')");
w('job.series=series;', 'job.series=series;job.gpu=request.gpu===true;job.run=typeof request.gpuRun==="string"?request.gpuRun.slice(0,80):"";job.boost=request.boost!==false&&!validReq.highDetail;job.deepScan=request.deepScan===true;job.crop=!!validReq.cropRect;');
w('JSON.stringify([series.id,series.pinned])','JSON.stringify([series.id,series.pinned,series.cast])');
w('const cacheContext=job.context+memoryPrefix;', "const cacheContext=job.context+memoryPrefix+(job.gpu?(job.boost?'|gpu18-fast':'|gpu18'):'')+(job.deepScan?'|scan18':'');");
w('job.pixelEligible=!validReq.cropRect&&!job.context;', 'job.pixelEligible=!validReq.cropRect&&!job.context&&!job.deepScan&&!job.gpu;');
w('result.savedSlices=job.savedSlices||0;', 'reportQuality(result,job);\n          result.savedSlices=job.savedSlices||0;');
w("validate=x=>x,neighborText='')", "validate=x=>x,neighborText='',optional=false)");
w("if(job && error.keysFailed)job.keysError=error;", "if(!optional && job && error.keysFailed)job.keysError=error;");
w('result.savedSlices=job.savedSlices||0;', 'result.repeats=job.repeats||0;result.savedSlices=job.savedSlices||0;');
// A single missing bubble can have no readable neighbors.
w('},nearbyDialogue(box,accepted)+note,!!note));', '},nearbyDialogue(box,accepted)+note||" Translate only the single visible bubble. Preserve its original text.",!!note));');
w('timeout:Math.min(75000,Math.max(45000,42000+', 'timeout:neighborText?7000:lastError&&base64Image.length<600000?14000:Math.min(75000,Math.max(45000,42000+');
w('err.status>=500 || err.isMalformedOutput', 'err.status>=500 || err.isTimeout || err.networkFailure || err.isMalformedOutput');
w('const prompt = buildTranslationPrompt(targetLang)+neighborText+', 'const prompt = shortPrompt(targetLang)+visualPrompt18(job)+neighborText+');
w('if(job?.series?.id)addTermSchema(generationConfig.responseSchema);','compactSchema(generationConfig.responseSchema);castSchema18(generationConfig.responseSchema,job);\n      if(job?.series?.id)addTermSchema(generationConfig.responseSchema);');
w('return validate({...parsed,__model:modelName});','return validate({...expandReply(parsed,job),__model:modelName});');
w('        box_2d: normBox,', '        box_2d: normBox, speaker:item.speaker,');
w('box_2d: x.box_2d, original_text:', 'box_2d: x.box_2d, speaker:typeof x.speaker==="string"?x.speaker.slice(0,60):undefined, original_text:');
writeFileSync('dist/v18-worker.js',scoped(worker));

let ui=read('dist/v17-content.js');
u('w*h>8000000||w>24000', 'w*h>(img instanceof HTMLCanvasElement?32000000:8000000)||w>24000');
u('        const b64Data = await getBase64Image(img);', "        const b64Data = await getBase64Image(img);\n        if(!b64Data && img instanceof HTMLCanvasElement)throw Error('Canvas unreadable or too large. Try Translate visible region.');");

function u(a,b){ui=patch(ui,a,b);}
u("  const canvas=document.createElement('canvas');\n  try{\n    canvas.width=w;\n    canvas.height=h;\n    canvas.getContext('2d').drawImage(img,0,0,w,h);",
  "  const direct=img instanceof HTMLCanvasElement;\n  const canvas=direct?img:document.createElement('canvas');\n  try{\n    if(!direct){canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(img,0,0,w,h);}");
u('    canvas.width=canvas.height=0;\n    const next=waitingImageEncodes.shift();', '    if(!direct)canvas.width=canvas.height=0;\n    const next=waitingImageEncodes.shift();');
u('  logToHUD("Manga Pro 17.1.0 · Queue controls ready.");', '  logToHUD(globalThis.__mpGPU?"Manga Pro 18.gpu · Queue controls ready.":"Manga Pro 18.2.2 · Queue controls ready.");');
u('        if (msg.stopped) return endLiveCaptions(msg.message);', "        if(msg.gpuStatus && globalThis.__mpGPU){hud.querySelector('#mp18-adapter').textContent=msg.gpuStatus;return;}\n        if (msg.stopped) return endLiveCaptions(msg.message);");
u('let activeSeries=null;', "const gpuDocument18=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');\n"+src('tools')+'\n'+src('gpu-ui')+'\nlet activeSeries=null;');
u('  bind17(hud);','  bind17(hud);\n  bind18(hud);');
u("data:{...data,series:", "data:{...data,gpu:globalThis.__mpGPU===true,gpuRun:gpuDocument18+'-'+generation,boost:document.getElementById('mp18-long')?.checked,deepScan:data.action==='translateImage'&&!!document.getElementById('mp18-deep')?.checked,series:");
u('function report17(result,n){','function report17(result,n){\n  formatReview(result,n);');
u("q('active').textContent='Off';","q('cast').value='';q('active').textContent='Off';");
u('series:name,language:lang,terms});',"series:name,language:lang,terms,cast:action==='save'?parseProfiles(q('cast').value):[]});");
u("q('terms').value=res.terms.map", "q('cast').value=(res.cast||[]).map(v=>v.name+(v.look?' | '+v.look:'')+' = '+v.voice).join('\\n');\n        q('terms').value=res.terms.map");
u('if(!preview)attachBubbleInteractions(boundingBox, textBubble, overlayContainer, imgElement);',
  'if(!preview){boundingBox._mp18Attach=()=>{delete boundingBox._mp18Attach;attachBubbleInteractions(boundingBox,textBubble,overlayContainer,imgElement);};if(editMode)boundingBox._mp18Attach();}');
u("el.classList.toggle('manga-show-original',showOriginal);","if(editMode)for(const box of el.querySelectorAll('.gemini-bounding-box'))box._mp18Attach?.();el.classList.toggle('manga-show-original',showOriginal);");
u('addBubbleTools(toolbar,boundingBox,textBubble,imgElement);','addBubbleTools(toolbar,boundingBox,textBubble,imgElement);\n  addRepair(toolbar,boundingBox,textBubble,imgElement);');
u('const visual=regionStyle(boundingBox);', "if(boundingBox._mp18Repair && boundingBox._mp18Repair.key!==box.join(','))boundingBox._mp18Remove();\n  const visual=boundingBox._mp18Repair?{...regionStyle(boundingBox),mode:'restored',background:'transparent',stroke:true,color:'#fff'}:regionStyle(boundingBox);");
u("    boundingBox.remove();", "    boundingBox._mp18Remove?.();\n    boundingBox.remove();");
u('const visual=MangaCore.styleRegion(item.text_type', "const patch=repairFor(img,item.box_2d);\n        if(patch)ctx.drawImage(patch.canvas,origX,origY,origW,origH);\n        const visual=patch?{mode:'restored',stroke:true,color:'#fff'}:MangaCore.styleRegion(item.text_type");
u('    modes.disabled=sourceList.disabled=false;', "    hud.querySelector('#mp18-voices').disabled=modes.value==='track';\n    hud.querySelector('#mp18-local').disabled=modes.value==='track';\n    hud.querySelector('#mp18-native').parentElement.style.display=modes.value==='track'?'block':'none';\n    hud.querySelector('#mp18-local').parentElement.style.display=modes.value==='track'?'none':'block';\n    modes.disabled=sourceList.disabled=false;");
u("    const disclosure=mode==='live'?", "    const local=mode!=='track'&&hud.querySelector('#mp18-local').checked;\n    const native=mode==='track'&&hud.querySelector('#mp18-native').checked&&matchingTrack18(video,language,source);\n    const offline=!!native||local&&language===source;\n    const disclosure=native?'Use the existing timed captions on this device':local?((mode==='live'?'Process all tab sounds':'Briefly pause and read a second copy of the upcoming audio')+' on this device with Whisper'+(offline?'':' and send recognized text to Gemini')):mode==='live'?");
u("+' subtitles? API charges may apply. Stop at any time.'+(series?", "+' subtitles? '+(offline?'No Gemini request. ':'API charges may apply. ')+'Stop at any time.'+(series&&!offline?");
u("encodeURIComponent(series)});","encodeURIComponent(series)+(native?':native':local?(globalThis.__mpGPU?(hud.querySelector('#mp18-voices').checked?':voices':':gpu'):(hud.querySelector('#mp18-voices').checked?':localVoices':':local')):(mode!=='track'&&hud.querySelector('#mp18-voices').checked?':cloudVoices':':cloud'))});");
u('      state.adaptive=adaptive;', "      hud.querySelector('#mp18-voices').disabled=true;\n      state.native=native;state.local=local;state.adaptive=adaptive;\n      hud.querySelector('#mp18-native').disabled=true;\n      hud.querySelector('#mp18-local').disabled=true;");
u('    track=tracks.find(t=>code', '    track=state.native||tracks.find(t=>code');
u('    if(!track)return fail(', '    if(state.native && !tracks.includes(state.native))return fail("The caption track changed. Restart subtitles.");\n    if(!track)return fail(');
u('state.timeline=createTimeline(hud,mode,source,language,series);', 'state.timeline=createTimeline(hud,mode,source,language,series,!!native);');
u('function createTimeline(hud,mode,source,language,series)', 'function createTimeline(hud,mode,source,language,series,native)');
u('const data=[mode,language,source,series,',"const data=[mode,native,...(globalThis.__mpGPU?['gpu',!!hud.querySelector('#mp18-voices')?.checked]:mode==='ahead'&&hud.querySelector('#mp18-voices')?.checked?['voices']:[]),mode==='ahead'&&hud.querySelector('#mp18-local').checked,language,source,series,");
u('  async function prepareAudio(){', "  async function prepareAudio(){\n    state.port.postMessage(state.local?'warmSpeech':'warmCloud');");
u('let speed=state.adaptive?4:2', 'let speed=state.adaptive&&!state.local?4:2');
u('const next=lookAheadRate(', 'const next=state.local?2:lookAheadRate(');
u('sampleRate:state.adaptive?64000:32000','sampleRate:state.adaptive&&!state.local?64000:32000');
u('if(context.sampleRate<64000){','if(context.sampleRate<64000&&!state.local){');
u("+(series&&!offline?' Shared series terms will be sent to Gemini.':'')", "+(series&&!offline?' Selected terms and voice profiles will go to Gemini.':'')");
u('        if (msg.stopped) return endLiveCaptions(msg.message);', "        if(msg.hint&&!msg.cues){notice(msg.hint);return;}\n        if (msg.stopped) return endLiveCaptions(msg.message);");
// Use real speech pauses to cut a shorter opening and refill a low buffer.
// A full second of context remains on both sides of the request boundary.
u('const quick=first && state.adaptive && pause(data) && frames.length>=36;',
  'const quick=state.adaptive && pause(data) && (first?frames.length>=(state.local?36:22):!state.local && through-video.currentTime<8 && frames.length>=60);');
u('frames.length>=(first?60:110)', 'frames.length>=(first?(state.adaptive&&!state.local?68:60):110)');
u('    frames=frames.slice(-10);', '    frames=frames.slice(-10);pause=openingPause();');
u("    notice(isTrack?'Timed captions ready':", "    notice(msg.hint || (isTrack?'Timed captions ready':");
u("+'s ready');", "+'s ready'));");
u('        line.textContent=text;', "        text=captionNames18(text,hud.querySelector('#mp18-names').value);\n        line.textContent=text;");
u('const rows=lastTimeline.rows.map(c=>({...c,start:',"const names=hud.querySelector('#mp18-names').value;\n  const rows=lastTimeline.rows.map(c=>({...c,text:captionNames18(c.text,names),start:");
u('        if(msg.text||msg.finished){',`        if(msg.lateVoice){
          const last=state.timeline.rows.at(-1);
          if(!finished && phrase && state.timeline.open && last && !last.text.startsWith('[Voice ')){
            const label='[Voice '+msg.lateVoice+'] ';
            last.text=label+last.text;
            phrase=label+phrase;
            render(phrase.trim());
          }
          return;
        }
        if(msg.text||msg.finished){`);
u('        const rest=phrase.slice(-90);', "        const tag=phrase.match(/^\\[Voice [1-8]\\] /)?.[0]||'';\n          const rest=phrase.slice(-90);");
u('phrase=split>=0 && split<32?rest.slice(split+1):rest;', 'phrase=tag+(split>=0 && split<32?rest.slice(split+1):rest);');
u('        if (msg.clear) clear();', '        if (msg.clear){clear();state.timeline.open=false;}');
u('      function render(text){\n        position();', '      let positionedAt=-Infinity;\n      function render(text){\n        if(performance.now()-positionedAt>250){position();positionedAt=performance.now();}');

u('opening?6:16','opening?4:16');
u('opening?14:40','opening?10:40');
u('    boundingBox.dataset.originalText =', '    if(item.speaker)boundingBox.dataset.speaker=item.speaker;\n    boundingBox.dataset.originalText =');
u('    textBubble.innerText = item.translated;', '    if(item.speaker)textBubble.title="Likely speaker · "+item.speaker+"\\n"+textBubble.title;\n    textBubble.innerText = item.translated;');
u('      original_text: box.dataset.originalText', '      speaker:box.dataset.speaker, original_text: box.dataset.originalText');
u('  formatReview(result,n);', "  formatReview(result,n);if(result?.repeats)logToHUD('Panel '+n+' · '+result.repeats+' exact repeated slices reused.');");
u('Live stream or any tab audio. Captions appear as translation arrives.', 'For the fastest start, pause the video, start Live and press Play when Listening appears.');
u('For seekable videos. Briefly pauses to translate ahead. Uses extra bandwidth.', 'Gemini Look ahead reads a second audio stream and briefly pauses playback.');
u('    status.textContent=descriptions[modes.value];', "    status.textContent=modes.value!=='track'&&hud.querySelector('#mp18-local').checked?'Local Whisper · uncheck local recognition to use Gemini audio.':descriptions[modes.value];");
u('  modes.onchange=resetControls;', "  hud.querySelector('#mp18-local').addEventListener('change',resetControls);\n  modes.onchange=resetControls;");
writeFileSync('dist/v18-content.js',scoped(ui));
// Reuse the editor, capture controls and export formats. Route inference independently.
let arcUI=patch(scoped(ui),'globalThis.__mp18Injected=true;', 'globalThis.__mpArcInjected=true;globalThis.__mp18Injected=true;');
arcUI=patch(arcUI,"{action:'mp18',data:{...data,gpu:", "{action:data.action==='translateImage'?'mpArc':'mp18',data:{...data,gpu:");
arcUI=patch(arcUI,"name:'subtitles18:'+language","name:'subtitlesARC:'+language");
arcUI=patch(arcUI,'Manga Pro 18.2.2 · Queue controls ready.', 'Manga Pro ARC · Queue controls ready.');
arcUI=patch(arcUI,'const data=[mode,native,', "const data=['ARC1',mode,native,");
arcUI=patch(arcUI,'...data,gpu:globalThis.__mpGPU===true','...data,arc:true,gpu:globalThis.__mpGPU===true');
arcUI=patch(arcUI,'<label><input type="checkbox" id="studio-batch"> Batch 2–3 small panels (experimental)</label>', '<input type="checkbox" hidden id="studio-batch"><small>ARC schedules panels individually.</small>');
arcUI=patch(arcUI,'Manga Pro ARC · Queue','Manga Pro ARC 2.0 · Queue');
arcUI=patch(arcUI,"  if(!cacheOnly && studioPrefs.batch && !useContext)\n    logToHUD('Batching is on. Small panels can share a request and key.');",'');
arcUI=patch(arcUI,'async function worker() {\n    while (nextIndex < images.length && live() && !keysFailed) {',
  read('src/arc/queue.js')+'\n  async function worker(lane,retry=null) {\n    let once=true;\n    while ((retry?once:nextIndex < images.length) && live() && !keysFailed) {\n      once=false;');
arcUI=patch(arcUI,'if (!live() || keysFailed || nextIndex >= images.length) break;',
  'if (!live() || keysFailed || arcBlocked || lane>=arcLimit || (!retry&&nextIndex>=images.length)) break;');
arcUI=patch(arcUI,'if(prioritizeViewport&&!useContext)','if(!retry&&prioritizeViewport&&!useContext)');
arcUI=patch(arcUI,'const currentIdx = nextIndex++;\n      const img = images[currentIdx];',
  'const currentIdx=retry?images.indexOf(retry):nextIndex++;\n      const img=retry||images[currentIdx];\n      if(retry&&(!img.isConnected||(arcRetries.has(img)&&arcRetries.get(img)!==getRealImageSrc(img)))){img.removeAttribute("data-translated");return;}');
arcUI=patch(arcUI,'report17(response,panelNo);','if(observeArc(response,img,originalSrc))continue;\n        report17(response,panelNo);');
arcUI=patch(arcUI,'completedCount++;\n      updateChapter();\n    }\n  }\n\n  const workers = Array.from({ length: CONCURRENT_PANELS }, () => worker());\n  await Promise.all(workers);',
  'completedCount++;\n      updateChapter();\n      if(retry)return;\n    }\n  }\n\n  await runArc();');
arcUI=patch(arcUI,"keysFailed?'Gemini access refused':'Batch finished'","arcPaused?'Rate limited':keysFailed?'Gemini access refused':'Batch finished'");
writeFileSync('dist/arc-content.js',arcUI);
const {buildArc3}=await import('./arc3.mjs');
writeFileSync('dist/arc3-content.js',buildArc3(arcUI,patch,read));
writeFileSync('dist/arc-audio.js',read('src/arc/audio.js'));
const arcWorker=';(()=>{\n'+['requests','panels','captions','v3'].map(n=>read('src/arc/'+n+'.js')).join('\n')+'\n})();\n';

const storageBase=['storage','codec'].map(n=>read('src/ink/'+n+'.js')).join('\n');
writeFileSync('dist/storage-worker.js',storageBase+'\n'+read('src/ink/index-worker.js'));
const policy=storageBase+'\n'+read('src/ink/policy.js');
writeFileSync('dist/storage-policy.js',policy);
for(const v of [17,18]){
  // Use the immutable worker with one binding for its closure-local core.
  let body=read('dist/v'+v+'-worker.js');
  if(v===18)body=patch(body,'policies[url]={mode,gpu:', 'policies[url]={mode,...(request.arc===true?{arc:request.arc3===true?3:true}:{}),gpu:');
  if(v===18)body=patch(body,"request.gpu?'18.gpu':18,frame.frameId","request.arc3?'arc3':request.arc?'arc':request.gpu?'18.gpu':18,frame.frameId");
  const marker='const wasmReady';
  writeFileSync('dist/storage'+v+'.js',patch(body,marker,"inkPolicy.install(MangaCore,'manga-pro-v"+v+"');\n"+(v===18?arcWorker:'')+marker));
}
// The shared interface ships outside the versioned engine bundles.
const inkControls=read('src/ink/icons.js')+'\n'+read('src/ink/finish.js')+'\n'+read('src/ink/extras.js')+
  '\nconst inkFinishCSS='+JSON.stringify(read('src/ink/finish.css')+'\n'+read('src/ink/extras.css'))+';\n';
writeFileSync('dist/ink-icons.js',inkControls);
writeFileSync('dist/ink-pages.js',inkControls+'\n'+policy+'\n'+read('src/ink/portable.js')+'\n'+read('src/ink/engine-view.js')+'\n'+read('src/ink/storage-view.js')+'\n'+read('src/ink/dashboard.js')+'\n'+read('src/ink/pages.js'));
writeFileSync('dist/ink-pages.css',read('src/ink/pages.css')+'\n'+read('src/ink/storage.css')+'\n'+read('ink2.css'));
const panelStyle=read('src/ink/hud.css').replaceAll('@HUD','#gemini-manga-hud#gemini-manga-hud[data-ink]');
writeFileSync('dist/ink-hud.js','(()=>{if(globalThis.__mpInk)return;\n'+inkControls+
  '\nconst inkCSS='+JSON.stringify(panelStyle)+';\n'+read('src/ink/hud.js')+'\n})();');
