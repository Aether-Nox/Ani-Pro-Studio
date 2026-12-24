// The original worker is loaded as built and continues to handle v16 messages.
importScripts('background.js','storage-policy.js');
inkPolicy.install(MangaCore,'manga-pro-v15');
importScripts('../shield/worker.js','../browser.js');
try { importScripts('storage17.js'); }
catch(e){ console.error('v17 unavailable',e); }

try { importScripts('storage18.js'); }
catch(e){console.error('v18 unavailable',e);}
const launches=new Map();
async function currentVersion(tabId,frameId=0){
  const [state]=await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},
    func:()=>globalThis.__mpArc3Injected?"arc3":globalThis.__mpArcInjected?"arc":globalThis.__mp18Injected?(globalThis.__mpGPU?'18.gpu':18):globalThis.__mp17Injected?17:globalThis.__mangaPro15Injected?16:0});
  return state?.result||0;
}
// Presentation is independent of the translation engine and its storage.
async function showInterface(tabId,frameId=0){
  const target={tabId,frameIds:[frameId]};
  const [{mpWorkspace='comics'},session]=await Promise.all([
    chrome.storage.local.get('mpWorkspace').catch(()=>({})),chrome.storage.session.get('inkExperiment').catch(()=>({}))
  ]);
  const layout=session.inkExperiment===true?'original':'ink';
  await chrome.scripting.executeScript({target,files:['dist/ink-hud.js']});
  await chrome.scripting.executeScript({target,args:[layout,mpWorkspace],
    func:(ui,work)=>globalThis.__mpInk?.select(ui,work)});
}
// The first unpacked install also emits 'install'. Updates and developer
// reloads must never reopen the tour, even after clearing preferences.
chrome.runtime.onInstalled.addListener(({reason})=>{
  if(reason!=='install')return;
  chrome.tabs.create({url:chrome.runtime.getURL('welcome.html')}).catch(()=>
    chrome.storage.local.set({mpWelcomePending:true}).catch(()=>{})
  );
});
function toolbarIcon(style){
  const prefix=style==='ink'?'ink':'icon';
  return chrome.action.setIcon({path:Object.fromEntries([16,32,48,128].map(n=>[n,'icons/'+prefix+n+'.png']))});
}
const inkLookKeys=['mpInkScene','mpInkQuiet','mpInkExpanded'];
chrome.storage.onChanged.addListener((data,area)=>{
  if(area==='local'&&(data.mpInkTheme||data.mpInkMotion||inkLookKeys.some(k=>data[k]))){
    const message={action:'inkThemeChanged'};
    for(const k of inkLookKeys)if(data[k])message[k]=data[k].newValue??null;
    if(data.mpInkTheme)message.mode=data.mpInkTheme.newValue||'system';
    if(data.mpInkMotion)message.still=data.mpInkMotion.newValue==='reduced';
    void chrome.tabs.query({}).then(tabs=>Promise.allSettled(tabs.filter(t=>t.id!=null).map(t=>
      chrome.tabs.sendMessage(t.id,message)
    )));
  }
  if(area==='session'&&data.inkExperiment){
    const mode=data.inkExperiment.newValue===true?'original':'ink';
    void toolbarIcon(mode);
    void chrome.tabs.query({}).then(tabs=>Promise.allSettled(tabs.filter(t=>t.id!=null).map(t=>
      chrome.tabs.sendMessage(t.id,{action:'inkLayoutChanged',mode})
    )));
  }
});
chrome.runtime.onStartup.addListener(()=>toolbarIcon('ink'));
async function openEngine(tabId,version,frameId=0,auto=false){
  const current=await currentVersion(tabId,frameId);
  if(current && current!==version)throw Error('Another version is already running. Refresh this page to switch.');
  if(!current){
    await showInterface(tabId,frameId);
    const gpu=version==='18.gpu';
    if(gpu&&chrome.runtime.getManifest().version_name?.includes('Lite')){
      const available=await fetch(chrome.runtime.getURL('vendor/gpu18/whisper-small/config.json')).then(r=>r.ok,()=>false);
      if(!available)throw Error('Install the Whisper Small pack in the extension folder and reload, or choose v18.');
    }
    if(gpu){
      const data=await chrome.storage.local.get('gpuPrefs18');
      await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},args:[data.gpuPrefs18||{}],
        func:prefs=>{globalThis.__mpGPUPrefs=prefs;globalThis.__mpGPU=true;}});
    }
    const files=['vendor/jszip.min.js',gpu||version==='arc3'||version==='arc'||version===18?'dist/core18.js':version===17?'dist/core17.js':'dist/core.js','dist/advanced_renderer.js',
      version==='arc3'?'dist/arc3-content.js':version==='arc'?'dist/arc-content.js':gpu||version===18?'dist/v18-content.js':version===17?'dist/v17-content.js':'dist/content.js'];
    await chrome.scripting.executeScript({target:{tabId,frameIds:[frameId]},files});
    if(await currentVersion(tabId,frameId)!==version)throw Error('The page changed during launch. Reopen the picker.');
  }
  if(!auto){
    const result=await chrome.tabs.sendMessage(tabId,{action:'initTranslation'},{frameId});
    if(!result?.success)throw Error('Reader unavailable. Refresh this page and retry.');
  }
  await showInterface(tabId,frameId);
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
  if(![0,16,17,18,'18.gpu','arc','arc3'].includes(version))throw Error('Unknown version.');
  const tab=await chrome.tabs.get(tabId);
  if(!tab.active || !/^https?:/.test(tab.url||''))throw Error('Open the picker on an active web page.');
  const current=await currentVersion(tabId);
  if(!version)return {success:true,current};
  if(launches.has(tabId))throw Error('A switch is already in progress.');
  if(version===17 && !globalThis.mp17Ready)throw Error('v17 did not load. v16 is still available.');
  if((version==='arc3'||version==='arc'||version===18||version==='18.gpu') && !globalThis.mp18Ready)throw Error('v18 did not load. The earlier versions are still available.');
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
// Remove settings only from an explicit Control Center request. Reconcile
// background state as well as persistent storage, including auto-resume.
async function inkRemoveSettings({local,session,all}){
  if(![local,session].every(list=>Array.isArray(list)&&list.every(k=>typeof k==='string')))throw Error('Invalid selection.');
  await ensureKeysLoaded();
  if(vaultBusy)throw Error('A key operation is in progress. Try again.');
  vaultBusy=true;
  try{
    if(local.includes('credentialVaultV16'))session.push('vaultKeysV16');
    const reset=all||local.some(key=>['credentialVaultV16','imported_api_keys','concurrency_limit'].includes(key))||
      session.some(key=>['customGeminiKey','vaultKeysV16'].includes(key));
    if(reset)cancelCredentialUse();
    const prefixes=[['resumePoliciesV164','mp-resume-'],['resumePoliciesV17','mp17-resume-'],['resumePoliciesV18','mp18-resume-']]
      .filter(([key])=>all||local.includes(key)).map(([,prefix])=>prefix);
    if(prefixes.length){
      const scripts=await chrome.scripting.getRegisteredContentScripts();
      const ids=scripts.map(s=>s.id).filter(id=>prefixes.some(prefix=>id.startsWith(prefix)));
      if(ids.length)await chrome.scripting.unregisterContentScripts({ids});
    }
    try{
      if(all||session.length)await (all?chrome.storage.session.clear():chrome.storage.session.remove(session));
      if(all||local.length)await (all?chrome.storage.local.clear():chrome.storage.local.remove(local));
    }finally{
      if(reset){
        dynamicKeys={gemini:[],nvidia:[],openrouter:[]};
        keysLoadedPromise=null;
        await ensureKeysLoaded();
      }
    }
  }finally{vaultBusy=false;}
}
chrome.runtime.onMessage.addListener((m,sender,reply)=>{
  if(sender.id!==chrome.runtime.id)return;
  if(m.action==='inkRemoveSettings'){
    if(!['options.html','options17.html','options18.html'].some(page=>sender.url===chrome.runtime.getURL(page)))return;
    inkRemoveSettings(m).then(()=>reply({success:true}),e=>reply({error:e.message}));
    return true;
  }
  // Content scripts have no direct access to local storage.
  if(m.action==='inkDock'&&sender.tab){
    if(sender.tab.incognito||!/^https?:/.test(sender.url||'')){reply({});return}
    (async()=>{
      const host=new URL(sender.url).hostname;
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(host));
      const key='dock-'+Array.from(new Uint8Array(bytes).slice(0,16)).join('.');
      const {inkDocks={}}=await chrome.storage.local.get('inkDocks');
      if(['left','right'].includes(m.edge)&&Number.isFinite(m.y)){
        delete inkDocks[key];inkDocks[key]={edge:m.edge,y:Math.max(0,Math.min(1,m.y))};
        await chrome.storage.local.set({inkDocks:Object.fromEntries(Object.entries(inkDocks).slice(-100))});
      }
      return inkDocks[key]||{};
    })().then(reply,()=>reply({}));return true;
  }
  if(m.action==='readInkTheme'&&sender.tab){
    chrome.storage.local.get(['mpInkTheme','mpInkMotion',...inkLookKeys]).then(reply,()=>reply({}));
    return true;
  }
  if(m.action==='saveInkLook'&&sender.tab&&inkLookKeys.includes(m.key)&&
      (m.key==='mpInkScene'?['classic','seasons','sakura','midnight','mono','forest'].includes(m.value):typeof m.value==='boolean')){
    chrome.storage.local.set({[m.key]:m.value}).then(()=>reply({success:true}),()=>reply({success:false}));
    return true;
  }
  if(m.action==='saveInkTheme'&&sender.tab&&['light','dark','system'].includes(m.mode)){
    chrome.storage.local.set({mpInkTheme:m.mode}).then(()=>reply({success:true}),()=>reply({success:false}));
    return true;
  }
  // Older embedded reader launchers run independently of the picker.
  const request=m.action==='mp17'||m.action==='mp18'?m.data:m;
  if(request?.action==='getStudioPrefs' && sender.frameId>0 && sender.tab?.id){
    void showInterface(sender.tab.id,sender.frameId).catch(()=>{});
  }
  if(m.action==='chooseEngine' && sender.url===chrome.runtime.getURL('popup.html')){
    launch(m).then(reply,e=>reply({error:e.message}));
    return true;
  }
  if(m.action==='autoEngine' && sender.tab?.id && sender.frameId===0){
    (async()=>{
      if(launches.has(sender.tab.id))return;
      const data=await chrome.storage.local.get(['resumePoliciesV164','resumePoliciesV17','resumePoliciesV18']);
      const url=sender.url.slice(0,4096);
      const choice=data.resumePoliciesV18?.[url]?(data.resumePoliciesV18[url].gpu?'18.gpu':data.resumePoliciesV18[url].arc===3?'arc3':data.resumePoliciesV18[url].arc?'arc':18):data.resumePoliciesV17?.[url]?17:data.resumePoliciesV164?.[url]?16:0;
      if(choice && !launches.has(sender.tab.id))await openEngine(sender.tab.id,choice,0,true);
    })().then(()=>reply({}),()=>reply({}));
    return true;
  }
});
