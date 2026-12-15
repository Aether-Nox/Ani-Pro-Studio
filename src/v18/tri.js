// The original worker is loaded as built and continues to handle v16 messages.
importScripts('background.js');
try { importScripts('v17-worker.js'); }
catch(e){ console.error('v17 unavailable',e); }

try { importScripts('v18-worker.js'); }
catch(e){console.error('v18 unavailable',e);}
const launches=new Map();
async function currentVersion(tabId,frameId=0){
  const [state]=await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},
    func:()=>globalThis.__mp18Injected?(globalThis.__mpGPU?'18.gpu':18):globalThis.__mp17Injected?17:globalThis.__mangaPro15Injected?16:0});
  return state?.result||0;
}
async function openEngine(tabId,version,frameId=0,auto=false){
  const current=await currentVersion(tabId,frameId);
  if(current && current!==version)throw Error('Another version is already running. Refresh this page to switch.');
  if(!current){
    const gpu=version==='18.gpu';
    if(gpu){
      const data=await chrome.storage.local.get('gpuPrefs18');
      await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},args:[data.gpuPrefs18||{}],
        func:prefs=>{globalThis.__mpGPUPrefs=prefs;globalThis.__mpGPU=true;}});
    }
    const files=['vendor/jszip.min.js',gpu||version===18?'dist/core18.js':version===17?'dist/core17.js':'dist/core.js','dist/advanced_renderer.js',
      gpu||version===18?'dist/v18-content.js':version===17?'dist/v17-content.js':'dist/content.js'];
    await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},files});
    if(await currentVersion(tabId,frameId)!==version)throw Error('The page changed during launch. Reopen the picker.');
  }
  if(!auto){
    const result=await chrome.tabs.sendMessage(tabId,{action:'initTranslation'},{frameId});
    if(!result?.success)throw Error('Reader unavailable. Refresh this page and retry.');
  }
}
function reloadForSwitch(tabId){
  return new Promise((resolve,reject)=>{
    let started=false;
    const cleanup=()=>{clearTimeout(timer);chrome.tabs.onUpdated.removeListener(updated);};
    function updated(id,change){
      if(id!==tabId)return;
      if(change.status==='loading')started=true;
      if(started && change.status==='complete'){cleanup();resolve();}
    }
    const timer=setTimeout(()=>{cleanup();reject(Error('Still loading. Reopen the picker when the page is ready.'));},25000);
    chrome.tabs.onUpdated.addListener(updated);
    chrome.tabs.reload(tabId).catch(err=>{cleanup();reject(err);});
  });
}
async function launch({tabId,version}){
  if(![0,16,17,18,'18.gpu'].includes(version))throw Error('Unknown version.');
  const tab=await chrome.tabs.get(tabId);
  if(!tab.active || !/^https?:/.test(tab.url||''))throw Error('Open the picker on an active web page.');
  const current=await currentVersion(tabId);
  if(!version)return {success:true,current};
  if(launches.has(tabId))throw Error('A switch is already in progress.');
  if(version===17 && !globalThis.mp17Ready)throw Error('v17 did not load. v16 is still available.');
  if((version===18||version==='18.gpu') && !globalThis.mp18Ready)throw Error('v18 did not load. The earlier versions are still available.');
  launches.set(tabId,version);
  try{
    if(current && current!==version){
      // A previous v16 auto-resume registration must not race this switch.
      const scripts=await chrome.scripting.getRegisteredContentScripts();
      const updates=scripts.filter(s=>s.id.startsWith('mp-resume-') && s.matches?.includes(new URL(tab.url).origin+'/*') && s.js?.includes('dist/content.js'))
        .map(s=>({id:s.id,js:['dist/auto.js']}));
      if(updates.length)await chrome.scripting.updateContentScripts(updates);
      await reloadForSwitch(tabId);
      const now=await chrome.tabs.get(tabId);
      if(!now.active || now.url!==tab.url)throw Error('Page changed. Open the picker on the new page.');
    }
    await openEngine(tabId,version);
    return {success:true};
  }finally{launches.delete(tabId);}
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(m.action==='chooseEngine' && sender.url===chrome.runtime.getURL('popup.html')){
    launch(m).then(reply,e=>reply({error:e.message}));
    return true;
  }
  if(m.action==='autoEngine' && sender.tab?.id && sender.frameId===0){
    (async()=>{
      if(launches.has(sender.tab.id))return;
      const data=await chrome.storage.local.get(['resumePoliciesV164','resumePoliciesV17','resumePoliciesV18']);
      const url=sender.url.slice(0,4096);
      const choice=data.resumePoliciesV18?.[url]?(data.resumePoliciesV18[url].gpu?'18.gpu':18):data.resumePoliciesV17?.[url]?17:data.resumePoliciesV164?.[url]?16:0;
      if(choice && !launches.has(sender.tab.id))await openEngine(sender.tab.id,choice,0,true);
    })().then(()=>reply({}),()=>reply({}));
    return true;
  }
});
