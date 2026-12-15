// Build v17 in a private scope. Never patch the original worker or v16 content bundle.
import {readFileSync,writeFileSync} from 'node:fs';
const read=p=>readFileSync(p,'utf8');
const src=p=>read('src/v17/'+p+'.js');
const out=(p,data)=>writeFileSync('dist/'+p+'.js',data);
const b=read('src/background.js');
function part(a,z,text=b){
  const i=text.indexOf(a),j=text.indexOf(z,i+a.length);
  if(i<0||j<0)throw Error('Missing shared module '+a);
  return text.slice(i,j);
}
function patch(s,a,z){
  if(!s.includes(a))throw Error('Missing v17 integration point '+a);
  return s.replace(a,()=>z);
}
const core=patch(patch(read('dist/core.js'),"'/reader.html'","'/reader17.html'"),"'manga-pro-v15'","'manga-pro-v17'")
  .replace("'glossary', 'resume'","'glossary', 'resume', 'series', 'captions'");
if(!core.includes("'captions'"))throw Error('Missing v17 stores');
out('core17',core);
for(const file of ['auto','dual'])out(file,src(file));
out('v17-pcm',src('pcm'));
out('memory-options',src('memory-options'));
const scoped=s=>s.replaceAll('glossaryEnabledV16','glossaryEnabledV17')
  .replaceAll('studioPrefsV16','studioPrefsV17').replaceAll('resumePoliciesV164','resumePoliciesV17')
  .replaceAll("'mp-resume-'","'mp17-resume-'").replaceAll("'readerPrefs'","'readerPrefs17'")
  .replaceAll('d.readerPrefs||','d.readerPrefs17||').replaceAll('{readerPrefs:prefs}','{readerPrefs17:prefs}')
  .replaceAll('options.html','options17.html').replaceAll('reader.html','reader17.html')
  .replaceAll('Manga Pro 16.8.0','Manga Pro 17.1.0').replaceAll('Manga Pro 16.8','Manga Pro 17.1');
let handler=part('chrome.runtime.onMessage.addListener((request, sender, rawSendResponse)', '// Image Loading, Smart');
handler=handler.slice(0,handler.lastIndexOf('});')+3);
handler=patch(handler,'(request, sender, rawSendResponse) => {',"(envelope, sender, rawSendResponse) => {\n  if(envelope?.action!=='mp17')return false;\n  const request=envelope.data;");
handler=patch(handler,part('  if (request.action === "translateImage")','  if (request.action === "fetchImageAsDataUrl")'),src('translate-message'));
handler=patch(handler,'  const credentialAction =',src('data-message')+'\n  const credentialAction =');
handler=patch(handler,'chrome.runtime.openOptionsPage()',"chrome.tabs.create({url:chrome.runtime.getURL('options.html')})");
handler=patch(handler,"js:['vendor/jszip.min.js','dist/core.js','dist/advanced_renderer.js','dist/content.js']","js:['dist/auto.js']");
handler=patch(handler,part('      for(const frame of frames)', '  if (request.action === "captureRegion")',handler),
  "      for(const frame of frames){if(frame.frameId===0)continue;try{await openEngine(sender.tab.id,17,frame.frameId);n++;}catch{}}\n      sendResponse({success:true,count:n});}catch(e){sendResponse({error:e.message});}})();return true;\n  }\n");
const shared=[
  part('async function geminiRequest(', 'function sanitizeKeyList'),
  part('async function safeCacheGet(', 'const jobs = new Map();'),
  part('const contexts=new Map();','const owner = sender'),
  part('const pendingBatches=new Map();','function cancelCredentialUse()')
].join('\n');
let engine=patch(shared,"      if (!omitThinking) {", "      if(job?.series?.id)addTermSchema(generationConfig.responseSchema);\n      if (!omitThinking) {");
// Optional local dialogue is specific to a recovery crop. It must not leak
// into any concurrent request sharing the same panel job.
engine=patch(engine,'job,validate=x=>x)',"job,validate=x=>x,neighborText='')");
engine=patch(engine,'preferred,targetLang,job,validate);','preferred,targetLang,job,validate,neighborText);');
engine=patch(engine,'candidateModels,targetLang,job,validate) {','candidateModels,targetLang,job,validate,neighborText) {');
engine=patch(engine,'const prompt = buildTranslationPrompt(targetLang)+',
  'const prompt = buildTranslationPrompt(targetLang)+neighborText+');
const wasm="const wasmReady=globalThis.MANGA_WASM_ENABLED?MangaCore.initWasm(chrome.runtime.getURL('dist/manga_core.wasm')):Promise.resolve(false);";
// Bind just the shared routines that need version-specific codecs or coordinates
// in this closure. V16 keeps its original functions, WASM binary and limits.
const processing=[
  part('async function bitmapSliceToBase64(', '/**'),
  patch(part('function validateTile(', 'async function translateSlice('),
    'const cleanedText = cleanAndValidateTranslation(', 'const cleanedText = mixedDialogue(rawText,targetLang)?null:cleanAndValidateTranslation('),
  patch(part('function deduplicateTranslations(', '// Network & Timeout Utilities'),
    'const avgH = Math.max(25,', 'const avgH = Math.max(1,'),
  patch(part('function mapSliceBoxes(', 'function completeTile('),'Math.round(v)','Math.round(v*1000)/1000')
].join('\n');
const scanReady="void initScan17(chrome.runtime.getURL('dist/strip_scan.wasm'));";
const worker=[core,wasm,src('scan'),scanReady,src('transfer'),processing,engine,src('memory'),src('vision'),src('panels'),scoped(handler),src('subtitles'),src('caption-worker')].join('\n;\n');
out('v17-worker',"(()=>{\n"+worker+"\nglobalThis.mp17Ready=true;\n})();");
const send="function send17(data){return chrome.runtime.sendMessage({action:'mp17',data});}\n";
for(const file of ['options','studio-options','reader']){
  out(file+'17',(file==='studio-options'?'':send)+scoped(read(file+'.js')).replaceAll('chrome.runtime.sendMessage(','send17('));
}
for(const file of ['options','reader']){
  let html=scoped(read(file+'.html')).replace('dist/core.js','dist/core17.js')
    .replace('src="options.js"','src="dist/options17.js"').replace('src="studio-options.js"','src="dist/studio-options17.js"')
    .replace('src="reader.js"','src="dist/reader17.js"');
  if(file==='options')html=patch(html,'<h2>API credential management</h2>','<h2>Shared API credentials</h2><p>The same keys and vault are used by v16 and v17. Changes affect both versions.</p>');
  if(file==='options')html=patch(html,'<h3>Cache backup</h3>',
    '<h3>Version 17 memory</h3><p>Saved subtitles and character terms are kept locally, outside panel backups. Stop active sessions before clearing these records.</p><div class="row"><button id="clear-captions">Delete all saved subtitles</button><button id="clear-series">Delete all series terms</button></div></section><section class="panel"><h3>Cache backup</h3>');
  if(file==='options')html=html.replace('</body>','<script src="dist/memory-options.js"></script></body>');
  writeFileSync(file+'17.html',html);
}
let ui=scoped(read('src/content.js')).replaceAll('chrome.runtime.sendMessage(','send17(');
// Do not round a tiny bubble out of a 24,000px strip when a neighbor is edited.
for(const edge of ['ymin','xmin','ymax','xmax']){
  ui=patch(ui,'Math.round(parseFloat(box.dataset.'+edge+') || 0)','parseFloat(box.dataset.'+edge+') || 0');
}
ui=patch(ui,'function fitBubbleElement(boundingBox, textBubble, imgW, imgH) {',
  'function fitBubbleElement(boundingBox, textBubble, imgW, imgH, batch) {');
ui=patch(ui,part('  const fits=size=>','function openInlineBubbleEditor(',ui),
  '  const item={span,textBubble,pad,lo,hi};\n  if(batch)batch.push(item);\n  else fitGroup([item]);\n}\n'+src('fit')+'\n');
ui=patch(ui,'  translations.forEach((item) => {','  const batch=[];\n  translations.forEach((item) => {');
ui=patch(ui,'    fitBubbleElement(boundingBox, textBubble, imgW, imgH);\n  });',
  '    fitBubbleElement(boundingBox, textBubble, imgW, imgH,batch);\n  });\n  fitGroup(batch);');
ui=patch(ui,'    lastW: 0,\n    lastH: 0,','    lastW: Math.round(imgW),\n    lastH: Math.round(imgH),');
ui=patch(ui,'if (xmax - xmin < 2 || ymax - ymin < 2) return;',
  'if (!MangaCore.validBox([ymin,xmin,ymax,xmax])) return;');
ui=patch(ui,'w*h>8000000||w>12000||h>12000','w*h>8000000||w>24000||h>24000');
ui=patch(ui,'Look ahead · 2× audio','Look ahead');
ui=patch(ui,'  bindSubtitleControls(hud);','  bind17(hud);\n  bindSubtitleControls(hud);');
ui=patch(ui,'  const resizeHandle = document.createElement("div");','  addBubbleTools(toolbar,boundingBox,textBubble,imgElement);\n  const resizeHandle = document.createElement("div");');
ui=patch(ui,'        if(response?.keysFailed', "        report17(response,panelNo);\n        if(response?.keysFailed");
const content=[src('features'),src('library'),src('timed-captions'),src('subtitles-ui'),ui].join('\n;\n');
out('v17-content',"(()=>{if(globalThis.__mangaPro15Injected||globalThis.__mp17Injected)return;globalThis.__mp17Injected=true;globalThis.__mangaPro15Injected=true;\n"+content+"\n})();");

