'use strict';
const byId=id=>document.getElementById(id);
async function request(action){
  const res=await chrome.runtime.sendMessage({action:'mp18',data:{action}});
  if(!res||res.error)throw Error(res?.error||'Unable to start the GPU worker.');
  return res;
}
async function configure(){
  const {gpuPrefs18:p={}}=await chrome.storage.local.get('gpuPrefs18');
  byId('preload').checked=p.preload!==false;
  byId('voices').checked=p.voices===true;
  byId('local').checked=p.local!==false;
  byId('long').checked=p.long!==false;
  for(const key of ['voices','local','long','preload'])byId(key).onchange=async()=>{
    const gpuPrefs18={preload:byId('preload').checked,local:byId('local').checked,voices:byId('voices').checked,long:byId('long').checked};
    try{
      await chrome.storage.local.set({gpuPrefs18});
      byId('saved').textContent='Saved. Refresh the comic or video tab and reopen v18.gpu.';
    }catch{byId('saved').textContent='Unable to save preferences.';}
  };
  try{
    const info=await request('gpuProbe');
    byId('adapter').textContent=info.name+' · WebGPU';
    byId('hint').textContent=info.nvidia?'NVIDIA hardware selected by this browser. The first run also compiles the GPU shaders.':'This browser selected another adapter. In Windows Settings → System → Display → Graphics, set this browser to High performance, restart it and check again.';
    byId('warm').disabled=false;
  }catch(e){byId('adapter').textContent='GPU check unavailable';byId('hint').textContent=e.message+' Check browser graphics acceleration and close any live capture before testing.';}
}
byId('warm').onclick=async()=>{
  byId('warm').disabled=true;
  byId('result').textContent='Loading the local model and running two passes…';
  try{
    const {first,next,text,speaker,ok}=await request('gpuWarm');
    byId('result').textContent=(ok?'Speech recognized':'Check recognition quality')+' · first '+first+' ms · warm '+next+' ms · “'+text+'”'+(speaker?' · Voice model ready':' · Voice model unavailable');
  }catch(e){byId('result').textContent='Test failed. '+e.message;}
  finally{byId('warm').disabled=false;}
};
void configure();
