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
    .replaceAll('readerPrefs17','readerPrefs18').replaceAll('Manga Pro 17.1','Manga Pro 18.0')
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
writeFileSync('dist/live18-pcm.js',patch(read('src/pcm.js'),'new Int16Array(1600)','new Int16Array(640)').replace('new Int16Array(1600)','new Int16Array(640)'));
let worker=read('dist/v17-worker.js');
function w(a,b){worker=patch(worker,a,b);}
for(const name of ['subtitles','caption-worker','vision'])w(read('src/v17/'+name+'.js'),src(name));
w('function smartStrip(bitmap,original){',src('strip')+'\nfunction smartStrip(bitmap,original){');
w('compact?smartStrip(bitmap,originalGrid):originalGrid;', 'compact?balanceStrip(bitmap,smartStrip(bitmap,originalGrid),findCleanHorizontalCutY,task?.boost):originalGrid;');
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
w('job.series=series;', 'job.series=series;job.gpu=request.gpu===true;job.run=typeof request.gpuRun==="string"?request.gpuRun.slice(0,80):"";job.boost=job.gpu&&request.boost!==false&&!validReq.highDetail;job.deepScan=request.deepScan===true;job.crop=!!validReq.cropRect;');
w('JSON.stringify([series.id,series.pinned])','JSON.stringify([series.id,series.pinned,series.cast])');
w('const cacheContext=job.context+memoryPrefix;', "const cacheContext=job.context+memoryPrefix+(job.gpu?(job.boost?'|gpu18-fast':'|gpu18'):'')+(job.deepScan?'|scan18':'');");
w('job.pixelEligible=!validReq.cropRect&&!job.context;', 'job.pixelEligible=!validReq.cropRect&&!job.context&&!job.deepScan&&!job.gpu;');
w('result.savedSlices=job.savedSlices||0;', 'reportQuality(result,job);\n          result.savedSlices=job.savedSlices||0;');
w("validate=x=>x,neighborText='')", "validate=x=>x,neighborText='',optional=false)");
w("if(job && error.keysFailed)job.keysError=error;", "if(!optional && job && error.keysFailed)job.keysError=error;");
w('result.savedSlices=job.savedSlices||0;', 'result.repeats=job.repeats||0;result.savedSlices=job.savedSlices||0;');
w('const prompt = buildTranslationPrompt(targetLang)+neighborText+', 'const prompt = shortPrompt(targetLang)+visualPrompt18(job)+neighborText+');
w('if(job?.series?.id)addTermSchema(generationConfig.responseSchema);','compactSchema(generationConfig.responseSchema);castSchema18(generationConfig.responseSchema,job);\n      if(job?.series?.id)addTermSchema(generationConfig.responseSchema);');
w('return validate({...parsed,__model:modelName});','return validate({...expandReply(parsed,job),__model:modelName});');
w('        box_2d: normBox,', '        box_2d: normBox, speaker:item.speaker,');
w('box_2d: x.box_2d, original_text:', 'box_2d: x.box_2d, speaker:typeof x.speaker==="string"?x.speaker.slice(0,60):undefined, original_text:');
writeFileSync('dist/v18-worker.js',scoped(worker));

let ui=read('dist/v17-content.js');
function u(a,b){ui=patch(ui,a,b);}
u("  const canvas=document.createElement('canvas');\n  try{\n    canvas.width=w;\n    canvas.height=h;\n    canvas.getContext('2d').drawImage(img,0,0,w,h);",
  "  const direct=img instanceof HTMLCanvasElement;\n  const canvas=direct?img:document.createElement('canvas');\n  try{\n    if(!direct){canvas.width=w;canvas.height=h;canvas.getContext('2d').drawImage(img,0,0,w,h);}");
u('    canvas.width=canvas.height=0;\n    const next=waitingImageEncodes.shift();', '    if(!direct)canvas.width=canvas.height=0;\n    const next=waitingImageEncodes.shift();');
u('  logToHUD("Manga Pro 17.1.0 · Queue controls ready.");', '  logToHUD(globalThis.__mpGPU?"Manga Pro 18.gpu · Queue controls ready.":"Manga Pro 18.0.0 · Queue controls ready.");');
u('        if (msg.stopped) return endLiveCaptions(msg.message);', "        if(msg.gpuStatus && globalThis.__mpGPU){hud.querySelector('#mp18-adapter').textContent=msg.gpuStatus;return;}\n        if (msg.stopped) return endLiveCaptions(msg.message);");
u('let activeSeries=null;', "const gpuDocument18=globalThis.__mpGPU?crypto.randomUUID():'';\n"+src('tools')+'\n'+src('gpu-ui')+'\nlet activeSeries=null;');
u('  bind17(hud);','  bind17(hud);\n  bind18(hud);');
u("data:{...data,series:", "data:{...data,gpu:globalThis.__mpGPU===true,gpuRun:globalThis.__mpGPU?gpuDocument18+'-'+generation:0,boost:document.getElementById('mp18-long')?.checked,deepScan:data.action==='translateImage'&&!!document.getElementById('mp18-deep')?.checked,series:");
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
u('    modes.disabled=sourceList.disabled=false;', "    if(globalThis.__mpGPU)hud.querySelector('#mp18-voices').disabled=modes.value==='track'||!hud.querySelector('#mp18-local').checked;\n    hud.querySelector('#mp18-local').disabled=modes.value==='track';\n    hud.querySelector('#mp18-native').parentElement.style.display=modes.value==='track'?'block':'none';\n    hud.querySelector('#mp18-local').parentElement.style.display=modes.value==='track'?'none':'block';\n    modes.disabled=sourceList.disabled=false;");
u("    const disclosure=mode==='live'?", "    const local=mode!=='track'&&hud.querySelector('#mp18-local').checked;\n    const native=mode==='track'&&hud.querySelector('#mp18-native').checked&&matchingTrack18(video,language,source);\n    const offline=!!native||local&&language===source;\n    const disclosure=native?'Use the existing timed captions on this device':local?((mode==='live'?'Process all tab sounds':'Briefly pause and read a second copy of the upcoming audio')+' on this device with Whisper'+(offline?'':' and send recognized text to Gemini')):mode==='live'?");
u("+' subtitles? API charges may apply. Stop at any time.'+(series?", "+' subtitles? '+(offline?'No Gemini request. ':'API charges may apply. ')+'Stop at any time.'+(series&&!offline?");
u("encodeURIComponent(series)});","encodeURIComponent(series)+(native?':native':local?(globalThis.__mpGPU?(hud.querySelector('#mp18-voices').checked?':voices':':gpu'):':local'):':cloud')});");
u('      state.adaptive=adaptive;', "      if(globalThis.__mpGPU)hud.querySelector('#mp18-voices').disabled=true;\n      state.native=native;state.local=local;state.adaptive=adaptive;\n      hud.querySelector('#mp18-native').disabled=true;\n      hud.querySelector('#mp18-local').disabled=true;");
u('    track=tracks.find(t=>code', '    track=state.native||tracks.find(t=>code');
u('    if(!track)return fail(', '    if(state.native && !tracks.includes(state.native))return fail("The caption track changed. Restart subtitles.");\n    if(!track)return fail(');
u('state.timeline=createTimeline(hud,mode,source,language,series);', 'state.timeline=createTimeline(hud,mode,source,language,series,!!native);');
u('function createTimeline(hud,mode,source,language,series)', 'function createTimeline(hud,mode,source,language,series,native)');
u('const data=[mode,language,source,series,',"const data=[mode,native,...(globalThis.__mpGPU?['gpu',!!hud.querySelector('#mp18-voices')?.checked]:[]),mode==='ahead'&&hud.querySelector('#mp18-local').checked,language,source,series,");
u('  async function prepareAudio(){', "  async function prepareAudio(){\n    state.port.postMessage(state.local?'warmSpeech':'warmCloud');");
u('let speed=state.adaptive?4:2', 'let speed=state.adaptive&&!state.local?4:2');
u('const next=lookAheadRate(', 'const next=state.local?2:lookAheadRate(');
u('sampleRate:state.adaptive?64000:32000','sampleRate:state.adaptive&&!state.local?64000:32000');
u('if(context.sampleRate<64000){','if(context.sampleRate<64000&&!state.local){');
u("+(series&&!offline?' Shared series terms will be sent to Gemini.':'')", "+(series&&!offline?' Selected terms and voice profiles will go to Gemini.':'')");
u('frames.length>=36','frames.length>=(state.local?36:26)');
u('opening?6:16','opening?4:16');
u('opening?14:40','opening?10:40');
u('    boundingBox.dataset.originalText =', '    if(item.speaker)boundingBox.dataset.speaker=item.speaker;\n    boundingBox.dataset.originalText =');
u('    textBubble.innerText = item.translated;', '    if(item.speaker)textBubble.title="Likely speaker · "+item.speaker+"\\n"+textBubble.title;\n    textBubble.innerText = item.translated;');
u('      original_text: box.dataset.originalText', '      speaker:box.dataset.speaker, original_text: box.dataset.originalText');
u('  formatReview(result,n);', "  formatReview(result,n);if(result?.repeats)logToHUD('Panel '+n+' · '+result.repeats+' exact repeated slices reused.');");
writeFileSync('dist/v18-content.js',scoped(ui));
