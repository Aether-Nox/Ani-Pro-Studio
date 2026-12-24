// Trusted dedicated worker. No content from the browsing WebView can access this context.
'use strict';
const root = new URL('../',location.href);
const eventHub=()=>{
  const listeners=new Set();
  return {addListener:f=>listeners.add(f),removeListener:f=>listeners.delete(f),fire(...args){
    let handled=false;
    for(const fn of listeners) if(fn(...args)) handled=true;
    return handled;
  }};
};
const incoming=eventHub(),connections=eventHub(),ports=new Map();
// The Android adapter owns the private-session policy. Never persist media or dialogue.
function disablePrivateWrites(core){
  for(const name of ['cachePut','checkpointPut','studioPut','studioMetric','cacheDelete','studioDelete','checkpointDeletePrefix']){
    core[name]=async()=>undefined;
  }
  for(const name of ['cacheGet','checkpointGet','studioGet','cacheRecoveryLookup'])core[name]=async()=>null;
  core.checkpointHasPrefix=async()=>false;
  core.studioList=async()=>[];
}
let configured=false;
const prefs=Object.create(null);
const store={
  async setAccessLevel(){},
  async get(keys) {
    const names=typeof keys==='string'?[keys]:Array.isArray(keys)?keys:Object.keys(keys||prefs);
    return Object.fromEntries(names.map(k=>[k,prefs[k]??keys?.[k]]));
  },
  async remove(keys){for(const k of [keys].flat())if(k!=='imported_api_keys')delete prefs[k];},
  async set(data){
    for(const [k,v] of Object.entries(data)) {
      if(!/^(studioPrefsV18|readerPrefs18|glossaryEnabledV18|resumePoliciesV18)$/.test(k))continue;
      prefs[k]=v;postMessage({pref:k,value:v});
    }
  }
};
const bridgeId='manga-pro-android';
const currentTab={id:1,active:true,windowId:1};
const api={
  action:{onClicked:eventHub()},storage:{local:store,session:store},permissions:{contains:async({origins})=>origins?.length===1&&origins[0]===root.origin+'/*'},
  runtime:{id:bridgeId,getURL:p=>new URL(p,root).href,onMessage:incoming,onConnect:connections,
    getContexts:async()=>[],sendMessage:async()=>({error:'Requires the desktop extension'}),openOptionsPage:async()=>postMessage({settings:true})},
  tabs:{create:async({url})=>{if(url!==new URL("options18.html",root).href)throw Error("Unavailable");postMessage({settings:true});},get:async()=>currentTab,onUpdated:eventHub(),onRemoved:eventHub(),
    sendMessage:async(_,data)=>postMessage({toReader:data})},
  windows:{get:async()=>({focused:true})},
  scripting:{registerContentScripts:async()=>{},getRegisteredContentScripts:async()=>[],executeScript:async()=>[],unregisterContentScripts:async()=>{}}
};
self.chrome=api;
let wasm={};
const nativeFetch=self.fetch.bind(self);
self.fetch=(input,init)=>{
  const url=new URL(input?.url||input,location.href);
  if(url.origin===location.origin&&wasm[url.pathname])return Promise.resolve(new Response(wasm[url.pathname],{headers:{'Content-Type':'application/wasm'}}));
  if(url.protocol==='data:'||url.protocol==='blob:'||url.origin===location.origin)return nativeFetch(input,init);
  if(url.origin!=='https://generativelanguage.googleapis.com'||!(url.pathname==='/v1beta/models'||url.pathname.startsWith('/v1beta/models/')))
    throw Error('Only Gemini translation requests are permitted.');
  return nativeFetch(input,{...init,credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
};
function sender(url) {
  return {id:bridgeId,frameId:0,documentId:'android-reader',tab:currentTab,url:url||root.href};
}
onmessage=({data:m})=>{
  try{
    if(m.boot) {
      if(configured)return;
      configured=true;
      Object.assign(prefs,m.prefs,{imported_api_keys:{gemini:m.keys},concurrency_limit:m.prefs?.shieldMemory==='eco'?1:2});
      wasm=m.wasm||{};
      loadV18(m.privateSession===true);
      if(!self.mp18Ready)throw Error('v18 worker unavailable');
      postMessage({ready:true});
      return;
    }
    if(m.open){
      const port={name:m.open,sender:sender(m.url),onMessage:eventHub(),onDisconnect:eventHub(),
        postMessage:data=>postMessage({port:m.port,data}),disconnect(){ports.delete(m.port);postMessage({close:m.port});}};
      ports.set(m.port,port); connections.fire(port);return;
    }
    if(m.port){
      const p=ports.get(m.port);
      if(m.close){ports.delete(m.port);p?.onDisconnect.fire(p);}else p?.onMessage.fire(m.data);
      return;
    }
    let sent=false;
    const reply=result=>{if(!sent){sent=true;postMessage({id:m.id,result})}};
    if(!incoming.fire(m.request,sender(m.url),reply)&&!sent)reply({error:'This browser action requires the desktop extension.'});
  }catch(e){
    if(m.boot)postMessage({failed:String(e.message)});
    else postMessage({id:m.id,result:{error:String(e.message)}});
  }
};
