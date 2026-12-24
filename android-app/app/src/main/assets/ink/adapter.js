// Chromium extension interfaces for the private Ink document only.
(() => {
  const appOrigin = location.origin;
  const channel=()=>{
    const fns=new Set();
    return {addListener:fn=>fns.add(fn),removeListener:fn=>fns.delete(fn),fire(...args){for(const fn of fns)fn(...args)}};
  };
  const changed=channel(),incoming=channel(),id='manga-pro-android';
  const prefs=JSON.parse(localStorage.getItem('ink-preferences')||'{}');
  const local={
    async get(keys){
      const names=typeof keys==='string'?[keys]:Array.isArray(keys)?keys:Object.keys(keys||prefs);
      return Object.fromEntries(names.map(k=>[k,prefs[k]??keys?.[k]]));
    },
    async set(values) {
      const updates={};
      for(const [k,v] of Object.entries(values)){
        if(/(vault|credential|api_keys|password)/i.test(k))continue;
        updates[k]={oldValue:prefs[k],newValue:v};prefs[k]=v;
      }
      localStorage.setItem('ink-preferences',JSON.stringify(prefs));
      changed.fire(updates,'local');
    }
  };
  let privateSession=false;
  let worker,serial=0,connection,ready,booted=false,chapter=location.href;
  const pending=new Map(),ports=new Map();
  const send=data=>connection?.postMessage(JSON.stringify(data));
  const report=message=>{ const el=document.querySelector('#notice');if(el)el.textContent=message; };
  function stop(){
    worker?.terminate();
    for(const close of ports.values())close.onDisconnect.fire();
    ports.clear();
    for(const complete of pending.values())complete({error:'Engine restarted'});
    pending.clear();
  }
  function boot(keys,defer=false){
    stop();
    if(defer){
      worker=null;booted=true;
      send({action:'ready'});report('Add a Gemini key in Settings to translate.');
      return;
    }
    worker=new Worker('dist/android-worker.js');
    ready=new Promise((resolve,reject)=>{
      worker.onerror=()=>reject(Error('Could not start v18'));
      worker.onmessage=({data:m})=>{
        if(m.ready){resolve();return}
        if(m.failed){reject(Error(m.failed));return}
        if(m.pref){void local.set({[m.pref]:m.value});return}
        if(m.toReader){incoming.fire(m.toReader,{id},()=>{});return}
        if(m.close){ports.get(m.close)?.onDisconnect.fire();ports.delete(m.close);return}
        if(m.port){ports.get(m.port)?.onMessage.fire(m.data);return}
        if(m.settings){send({action:'settings'});return}
        pending.get(m.id)?.(m.result);
      };
      const instance=worker;
      Promise.all(['manga_core','strip_scan'].map(async name=>{
        const path='/dist/'+name+'.wasm';
        return [path,await (await fetch(path)).arrayBuffer()];
      })).then(parts=>{if(instance===worker)instance.postMessage({boot:true,keys,prefs,privateSession,wasm:Object.fromEntries(parts)},parts.map(p=>p[1]))},reject);
    });
    ready.then(()=>{booted=true;send({action:'ready'});report(keys.length?'v18 ready · '+keys.length+' saved keys':'Add a Gemini key in Settings to translate.')},e=>{
      send({action:'failed'});report(e.message);
    });
  }
  async function request(request,url=chapter){
    if(!worker&&booted)boot([]);
    if(!worker)return {error:'Open the v18 workspace first.'};
    await ready;
    if(request?.action!=='mp18')return {error:'Unavailable in this workspace'};
    if(request.data?.action==='translateImage'){
      const arc=prefs.inkArc!==false;
      request={action:arc?'mpArc':'mp18',data:{...request.data,arc,arc3:arc,deepScan:false}};
    }
    if(request.data?.action==='captureRegion'){
      const {viewport:v,rect:r}=request.data;
      return new Promise(resolve=>{
        const id=++serial;
        const timer=setTimeout(()=>pending.get(id)?.({error:'Capture timed out'}),12000);
        pending.set(id,data=>{clearTimeout(timer);pending.delete(id);resolve(data)});
        send({action:'region',id,rect:[r.x/v.w,r.y/v.h,(r.x+r.w)/v.w,(r.y+r.h)/v.h].map(n=>Math.min(1,n))});
      });
    }
    if(request.data?.action==='translateImage'&&!request.data.base64Data)return {error:'Panel unavailable. Reload the image.'};
    return new Promise(resolve=>{
      const key=++serial;
      const timer=setTimeout(()=>pending.get(key)?.({error:'Request timed out'}),180000);
      pending.set(key,data=>{clearTimeout(timer);pending.delete(key);resolve(data)});
      worker.postMessage({id:key,request,url});
    });
  }
  const runtime={id,getManifest:()=>({version:'18.2.6'}),getURL:p=>new URL(p,appOrigin+'/').href,
    onMessage:incoming,sendMessage:request,connect({name}){
      if(!worker&&booted)boot([]);
      const active=worker;
      const afterReady=m=>ready?.then(()=>{if(active===worker)active.postMessage(m)},()=>{});
      const token=++serial;
      const port={onMessage:channel(),onDisconnect:channel(),postMessage:data=>afterReady({port:token,data}),
        disconnect(){ports.delete(token);afterReady({port:token,close:true})}};
      ports.set(token,port);
      afterReady({open:name,url:chapter,port:token});
      return port;
    }};
  Object.assign(window.chrome ||= {},{runtime,storage:{local,onChanged:changed}});

  let timed;
  function stopTrack(){
    const t=timed;
    timed=null;
    if(t?.pending)send({action:'result',id:t.pending,result:{error:'Stopped'}});
    t?.port.disconnect();
  }
  function translateTrack(m){
    if(!timed){
      const port=runtime.connect({name:'subtitles18:'+m.language+':Auto:track::cloud'});
      const t=timed={port,pending:m.id};
      port.onMessage.addListener(r=>{
        if(t!==timed)return;
        if(r.ready){port.postMessage({id:m.id,lines:m.lines});return}
        if(r.stopped){stopTrack();return}
        if(r.id===t.pending&&r.cues){
          send({action:'result',id:r.id,result:{cues:r.cues}});
          t.pending=null;
        }
      });
      port.onDisconnect.addListener(()=>{if(t===timed)stopTrack()});
    }else{
      timed.pending=m.id;
      timed.port.postMessage({id:m.id,lines:m.lines});
    }
  }

  function hud(mode='comics'){
    incoming.fire({action:'initTranslation'},{id},()=>{});
    globalThis.__mpInk?.select('ink',mode);
  }
  window.inkAndroid={request,send,hud,report,get idle(){return booted&&!timed&&!pending.size&&!ports.size},setChapter:value=>{chapter=value},get ready(){return booted}};
  window.addEventListener('message',e=>{
    if(connection||e.data!=='ink-private' || !e.ports[0])return;
    connection=e.ports[0];
    connection.onmessage=async ({data})=>{
      let m;
      try{
        m=JSON.parse(data);
        if(m.action==='boot'){
          privateSession=m.privateSession===true;
          booted=false;
          window.shieldClassic=!!m.classic;window.shieldLegacy=!!m.legacy;
          prefs.shieldMemory=m.memory||'balanced';
          document.documentElement.dataset.shieldProfile=prefs.shieldMemory;
          boot(m.keys||[],!m.legacy&&!m.keys?.length&&prefs.shieldMemory!=='performance');
          window.dispatchEvent(new CustomEvent('inkSettings',{detail:{language:m.language,mode:m.mode,readerDark:m.readerDark}}));
        }else if(m.action==='track'){
          translateTrack(m);
        }else if(m.action==='stopTrack'){
          stopTrack();
        }else if(m.action==='regionResult'){
          pending.get(m.id)?.(m.image?{base64Data:m.image}:{error:m.error});
        }else if(m.action==='panel'){
          const data={action:'translateImage',imageUrl:'',base64Data:m.image,targetLang:m.language,api:'cascade',
            series:m.series,enableSlicing:true,boost:true,highDetail:!!prefs.inkDetail,deepScan:false};
          const result=await request({action:'mp18',data},m.url);
          send({action:'result',id:m.id,result:{translations:result?.translations||[],error:result?.error||'',partial:!!result?.partial,rateLimited:!!result?.rateLimited,waitMs:result?.waitMs||0,daily:!!result?.daily,keysFailed:!!result?.keysFailed}});
        }else if(m.action==='cancel'){
          await request({action:'mp18',data:{action:'cancelJobs'}});
        }else window.dispatchEvent(new CustomEvent('inkData',{detail:m}));
      }catch{if(m?.id)send({action:'result',id:m.id,result:{error:'v18 could not read the panel.'}})}
    };
    send({action:'connected'});
  });
})();
