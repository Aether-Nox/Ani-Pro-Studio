// Use the browser's own release inputs. Never read .env or include any model files.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname} from 'node:path';
import {transform} from './mobile.mjs';
const dir='android-app/app/src/main/assets/ink/';
for(const f of ['policy.js','regional.js','center.js','center.css'])emit(f,readFileSync('shield/'+f));
const parts={};
const paths=['vendor/jszip.min.js','vendor/JSZip-LICENSE.md','icons/ink-day.webp','icons/ink-night.webp','icons/ink-spring.webp','icons/ink-winter.webp','icons/ink128.png',
  ...['core','core18','advanced_renderer','ink-hud','background','storage18','v18-content','wasm-config','v17-pcm','live18-pcm'].map(x=>'dist/'+x+'.js'),
  'dist/strip_scan.wasm','dist/manga_core.wasm'];
for(const path of paths) {
  let bytes=readFileSync(path);
  if(path.endsWith('.js'))bytes=Buffer.from(transform(path,bytes.toString('utf8')));
  if(['dist/core.js','dist/background.js','dist/storage18.js','dist/wasm-config.js'].includes(path)){
    parts[path]=bytes.toString('utf8').replace('MAX_DECODED_BYTES = 64','MAX_DECODED_BYTES = ({eco:16,balanced:32}[prefs.shieldMemory]||48)');continue;
  }
  if(path==='dist/v18-content.js'){
    const reader=bytes.toString()
      .replace('return activeSeries?.language===','return activeSeries && activeSeries.language===')
      .replace('if(!/^https?:/.test(original)||video.mediaKeys', 'if(!original.startsWith("blob:"+location.origin+"/")||video.mediaKeys')
      .replace('memory.revision,video.currentSrc,video.duration','memory.revision,video.dataset.inkSource||video.currentSrc,video.duration')
      .replace('void autoResumeBoot();', "addEventListener('inkChapterReady',()=>{autoBooted=false;void loadChapterControls();void autoResumeBoot();});")
      .replace('async function loadChapterControls(){',`
        addEventListener('inkChapterChanged',()=>{
          closeReaderHUD();
          clearTimeout(readingTimer);
          chapterSnapshot=null;activeSeries=null;lastTimeline=null;
          const list=document.getElementById('mp-checkpoint-list');
          if(document.getElementById('mp-resume-from'))document.getElementById('mp-resume-from').value=1;
          if(list)list.replaceChildren();
          for(const node of document.querySelectorAll('.gemini-translation-overlay'))node.remove();
        });
        async function loadChapterControls(){`);
    if(!reader.includes('inkChapterChanged')||!reader.includes('original.startsWith("blob:"'))throw Error('Android reader hooks changed');
    bytes=Buffer.from(reader);
  }
  emit(path,bytes);
}
// Android WebView can lose the asset interceptor on nested importScripts calls.
// Build one static worker. No dynamic code evaluation or remote code.
const entry=readFileSync('scripts/android-worker.js','utf8');
const worker=entry+'\nfunction loadV18(privateSession){\n'+[
  parts['dist/core.js'],parts['dist/wasm-config.js'],
  parts['dist/background.js'].replace(/^importScripts\([^\n]+\n/,''),
  // The APK uses v18's native IndexedDB paths and Keystore, without desktop storage hooks.
  parts['dist/storage18.js'].replace("inkPolicy.install(MangaCore,'manga-pro-v18');","if(privateSession) disablePrivateWrites(MangaCore);")
].join('\n;\n')+'\n}\n';
emit('dist/android-worker.js',Buffer.from(worker));
function emit(path,bytes){
  const dest=dir+path;
  if(process.argv.includes('--check')){
    if(!bytes.equals(readFileSync(dest)))throw Error('Stale Android v18 input '+path);
  }else{
    mkdirSync(dirname(dest),{recursive:true});
    writeFileSync(dest,bytes);
  }
}
console.log('Android Ink · '+paths.length+' verified mobile runtime inputs');
