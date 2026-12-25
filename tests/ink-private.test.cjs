const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const read=f=>fs.readFileSync(f,'utf8');
const writes=['cachePut','checkpointPut','studioPut','studioMetric','cacheDelete','studioDelete','checkpointDeletePrefix'];
function store(){
 const core={};
 for(const method of [...writes,'studioGet','studioList','cacheGet','checkpointGet','checkpointHasPrefix','cacheRecoveryLookup'])core[method]=async()=>assert.fail('Persistent call '+method);
 return core;
}
async function exercise(core){
 await core.cachePut('image','translation');
 await core.studioPut('captions','id','private subtitle');
 await core.studioPut('resume','id','private chapter');
 await core.checkpointPut('chapter','slice');
 await core.studioMetric({hits:1});
 await core.checkpointDeletePrefix('test');
 await core.cacheDelete('test');
 await core.studioDelete('resume','test');
}
test('Android private worker storage ignores image, resume, subtitle, checkpoint and stats writes',async()=>{
 const src=read('android-app/app/src/main/assets/ink/dist/android-worker.js');
 assert.match(src,/if\(privateSession\) disablePrivateWrites\(MangaCore\)/);
 const core=store();
 vm.runInNewContext(src.slice(src.indexOf('function disablePrivateWrites'),src.indexOf('let configured=false'))+';disablePrivateWrites(core)',{core});
 await exercise(core);
 assert.equal(await core.cacheGet('image'),null);
 assert.equal(await core.checkpointHasPrefix('chapter'),false);
 assert.equal(await core.studioGet('captions','id'),null);
});
test('Desktop incognito storage suppresses engine writes for each database',async()=>{
 for(const name of ['manga-pro-v15','manga-pro-v17','manga-pro-v18']){
  const core=store();
  vm.runInNewContext(read('src/ink/policy.js')+';inkPolicy.install(core,name)',{
    chrome:{extension:{inIncognitoContext:true},storage:{onChanged:{addListener(){}}}},
    BroadcastChannel:class{},inkStorage:{},core,name
  });
  await exercise(core);
 }
});
test('Font coverage includes bundled type licenses and the lightweight preview cache is bounded',()=>{
 for(const name of ['ibmplexmono','newsreader','inter','comicneue','nunito']){
   for(const suffix of ['.ttf','-license.txt']){
     const file=name+suffix;
     assert.deepEqual(fs.readFileSync('icons/type/'+file),fs.readFileSync('android-app/app/src/main/assets/type/'+file));
   }
 }
 const src=read('android-app/app/src/main/kotlin/com/mangapro/mobile/MainActivity.kt');
 const preview=src.slice(src.indexOf('private fun thumbnail('),src.indexOf('private fun col()'));
 const copy=preview.indexOf('PixelCopy.request');
 assert.ok(copy>0);
 const guard=preview.slice(0,copy);
 assert.match(guard,/if\s*\(privateMode\s*\|\|\s*!t\.previewReady[^{}]+return/);
 assert.match(guard,/if\s*\(!view\.getLocalVisibleRect\(src\)\)\s*return/);
 assert.match(guard,/if\s*\(src\.isEmpty\)\s*return/);
 assert.doesNotMatch(preview,/\.draw\(/);
 assert.match(preview,/id != t\.previewEpoch.*return@launch/);
 assert.match(preview,/\.drop\(10\).+preview\s*=\s*null/);
 assert.match(src,/getGlobalVisibleRect/);
});
