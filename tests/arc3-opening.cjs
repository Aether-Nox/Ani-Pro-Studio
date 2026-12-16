// Offline comparison. Replay actual 100 ms PCM frames into the built detector.
// Media seconds / 4 is ideal audio collection time, excluding any network work.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const ui=fs.readFileSync('dist/arc3-content.js','utf8');
const detector=vm.runInNewContext('('+ui.slice(ui.indexOf('function openingPause('),ui.indexOf('// Advance an index')).trim()+')');
const quickTest=ui.match(/const quick=(state.adaptive && pause\(data[^\n]+);/)[1];
const quick=vm.runInNewContext('(state,pause,data,frames,first=true)=>'+quickTest);
function cut(pcm,early){
  const state={sync:true,adaptive:true,local:false,quick:early},pause=detector(true);
  for(let i=0;i<68;i++){
    const data=pcm.subarray(1600*i,1600*(i+1));
    if(quick(state,pause,data,{length:i+1}))return i+1;
  }
  return 68;
}
for(const lang of ['ja','ko']){
  const wav=fs.readFileSync('node_modules/mp18runtime/real/'+lang+'talk.wav');
  assert.equal(wav.readUInt32LE(24),16000);
  assert.equal(wav.readUInt16LE(22),1);assert.equal(wav.readUInt16LE(34),16);
  const start=wav.indexOf('data')+8;assert(start>=44);
  const pcm=new Int16Array(wav.buffer,wav.byteOffset+start,68*1600);
  const normal=cut(pcm,false),early=cut(pcm,true);
  assert(early<=normal&&early>=16);
  console.log(lang,{normalFrames:normal,earlyFrames:early,normalCollectionMs:normal*25,earlyCollectionMs:early*25});
}
for(const volume of [0,1200]){
  assert.equal(cut(new Int16Array(68*1600).fill(volume),true),68);
}
