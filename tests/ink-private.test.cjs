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
 assert.match(src,/if\(privateMode\|\|v.width<=0/);
 assert.match(src,/\.drop\(10\).+preview=null/);
 assert.match(src,/getGlobalVisibleRect/);
});
