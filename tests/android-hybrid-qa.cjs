// Build fixture generator. Run from the repo root, then assembleDebug in the
// isolated directory. No production assets, keys or release tasks are edited.
const fs=require('node:fs'),path=require('node:path');
const dest='node_modules/hybrid-android-qa';
for(const name of ['build.gradle.kts','gradle.properties','settings.gradle.kts','app/src/main','app/build.gradle.kts','app/proguard-rules.pro'])fs.cpSync('android-app/'+name,dest+'/'+name,{recursive:true});
function change(file,x,y){const p=path.join(dest,file);const s=fs.readFileSync(p,'utf8');if(!s.includes(x))throw Error('QA input mismatch');fs.writeFileSync(p,s.replace(x,()=>y))}
change('app/build.gradle.kts','applicationId = "com.mangapro.mobile"','applicationId = "com.mangapro.mobile.hybridqa"');
const activity='app/src/main/kotlin/com/mangapro/mobile/MainActivity.kt';
change(activity,'if (count !in 0..12) {',`if (count !in 0..12) {
                            val info=js("Array.from(['.zao-page','.zao-image','.zao-html-container','#_viewer ._checkVisible'],s=>document.querySelectorAll(s).length)")
                            android.util.Log.i("MPHybrid","DOM counts=$info result=$count")`);
change(activity,'keyCount = keys.size','keyCount = 2');
change(activity,'else toast(if (total == 0)', 'else android.util.Log.i("MPHybrid","RESULT success=$success total=$total steps=$steps failure=$failure lanes=$parallelism") //');
change(activity,'val detected = if (full)','android.util.Log.i("MPHybrid","START")\n                val detected = if (full)');
change('app/src/main/assets/ink/adapter.js',"else if(m.action==='panel'){",`else if(m.action==='panel'){
          await new Promise(ok=>setTimeout(ok,100));
          send({action:'result',id:m.id,result:{translations:[{translated:'Test',box_2d:[100,50,200,250]}]}});
          return;`);
