// Adapter for the extension worker and local reader. The three original
// engine databases retain their version, schema and original record format.
const inkPolicy=(()=>{
  const defaults={mode:'compatible',memory:64,days:0,budget:0};
  let active,epoch=0;
  const hot=new Map(),maxHot=8388608;
  let used=0;
  function invalidate(){
    epoch++;active=undefined;hot.clear();used=0;
  }
  chrome.storage.onChanged.addListener(change=>{
    if(change.mpStorage2||change.mpStorageAccess||change.mpInterface)invalidate();
  });
  const channel=new BroadcastChannel('mp-storage-invalidation');
  channel.onmessage=event=>{
    if(event.data==='changed'){invalidate();return;}
    const entry=hot.get(event.data);
    if(entry){used-=entry.size;hot.delete(event.data);}
  };
  async function state(){
    if(!active)active=(async()=>{
      const {mpInterface,mpStorage2}=await chrome.storage.local.get(['mpInterface','mpStorage2']);
      const config={...defaults,...mpStorage2};
      if(mpInterface==='original')config.mode='compatible';
      if(config.mode==='encrypted'){
        const {mpStorageAccess:a}=await chrome.storage.session.get('mpStorageAccess');
        if(!a||a.group!==config.group)return {...config,locked:true,mode:'private'};
        const raw=new Uint8Array(a.raw);
        config.salt=new Uint8Array(a.salt);
        config.secret=await crypto.subtle.importKey('raw',raw.slice(0,32),'AES-GCM',false,['encrypt','decrypt']);
        config.mask=await crypto.subtle.importKey('raw',raw.slice(32),{name:'HMAC',hash:'SHA-256'},false,['sign']);
        raw.fill(0);
      }
      return config;
    })();
    return active;
  }
  async function set(config,password){
    if(config.mode==='encrypted'){
      if(!password||password.length<16)throw Error('Use at least 16 characters.');
      const salt=crypto.getRandomValues(new Uint8Array(16));
      const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
      const raw=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},material,512));
      config.group=crypto.randomUUID();
      await chrome.storage.session.set({mpStorageAccess:{group:config.group,salt:[...salt],raw:[...raw]}});
      raw.fill(0);
    }
    await chrome.storage.local.set({mpStorage2:config});
    if(config.mode!=='encrypted')await chrome.storage.session.remove('mpStorageAccess');
    invalidate();
  }
  async function keyFor(c,r){
    const tag=await crypto.subtle.sign('HMAC',c.mask,new TextEncoder().encode(inkStorage.id(r)));
    return 'auto-'+Array.from(new Uint8Array(tag),b=>b.toString(16).padStart(2,'0')).join('');
  }
  const locks=(id,run)=>navigator.locks.request('ink-write-'+id,run);
  async function write(c,r,value){
    const key=await keyFor(c,r);
    return locks(key,async()=>{
      const item=await inkStorage.encrypt(r,value,key,c.secret,c.salt);
      await inkStorage.access(inkStorage.sealed(key),true,async s=>{
        const old=await inkStorage.request(s.get(key));
        // Keep just one encrypted generation of frequently updated records.
        if(old&&old.data.size<=4194304){
          const {previous,damaged,...prior}=old;
          item.previous=prior;
        }
        await inkStorage.request(s.put(item,key));
      });
      channel.postMessage(key);
      remember(key,value);
    });
  }
  function remember(key,value){
    if(value.pages)return;
    const size=inkStorage.stringify(value).length*2+256;
    used-=hot.get(key)?.size||0;hot.delete(key);
    if(size>maxHot)return;
    while(used+size>maxHot){
      const first=hot.keys().next().value;
      used-=hot.get(first).size;hot.delete(first);
    }
    hot.set(key,{value:structuredClone(value),size});used+=size;
  }
  async function encrypted(c,r){
    const key=await keyFor(c,r);
    if(hot.has(key)){
      const old=hot.get(key);hot.delete(key);hot.set(key,old);return structuredClone(old.value);
    }
    if(!(await indexedDB.databases()).some(x=>x.name==='manga-pro-ink-archive'))return;
    const item=await inkStorage.load(inkStorage.sealed(key));
    if(item){
      const result=await inkStorage.decrypt(key,item,c.secret);
      if(inkStorage.id(result.r)!==inkStorage.id(r))throw Error('Archive identity mismatch.');
      remember(key,result.value);return result.value;
    }
  }
  const api=inkStorage;
  function install(core,db){
    const wrap=(name,run)=>{
      const original=core[name];
      core[name]=async(...args)=>{
        const c=await state();
        if(c.mode==='compatible')return original(...args);
        return run(c,()=>original(...args),...args);
      };
    };
    const originalGet=core.studioGet;
    for(const [name,store] of [['cacheGet','cache'],['checkpointGet','checkpoints']]){
      wrap(name,async(c,original,key)=>{
        const r={db,store,key};
        if(c.secret){
          const value=await encrypted(c,r);
          if(value!==undefined)return value;
        }
        const value=await originalGet(store,key);
        if(!value)return null;
        // Coalesce recency writes. Re-read inside the transaction so a
        // concurrent edit or deletion cannot be replaced by a stale object.
        if(c.mode==='optimized'&&Date.now()-(value.__lastAccessed||0)>300000){
          const prev=value.__lastAccessed;
          await api.access(r,true,async s=>{
            const current=await api.request(s.get(key));
            if(current&&current.__lastAccessed===prev)await api.request(s.put({...current,__lastAccessed:Date.now()},key));
          });
        }
        return value;
      });
    }
    wrap('studioGet',async(c,original,store,key)=>{
      if(c.secret){
        const value=await encrypted(c,{db,store,key});
        if(value!==undefined)return value;
      }
      return original();
    });
    for(const [name,store] of [['cachePut','cache'],['checkpointPut','checkpoints'],['studioPut',null]]){
      wrap(name,async(c,original,...args)=>{
        if(c.mode==='optimized')return original();
        const [type,key,value]=store?[store,...args]:args;
        if(c.secret)return write(c,{db,store:type,key},value);
        if(type==='offline')throw Error('Private mode is active. Turn off Keep original images.');
        // Private sessions never create or replace reader records.
      });
    }
    for(const name of ['checkpointDeletePrefix','studioDelete','cacheDelete']){
      wrap(name,(c,original)=>c.mode==='optimized'?original():undefined);
    }
    // Batch metrics within a short window. A request only resolves once
    // the original transactional write has completed.
    let pending;
    const metric=core.studioMetric;
    wrap('studioMetric',(c,original,values)=>{
      if(c.mode!=='optimized')return;
      if(!pending||pending.epoch!==epoch){
        const batch=pending={values:{},epoch};
        batch.promise=new Promise((ok,fail)=>setTimeout(()=>{
          if(pending===batch)pending=null;
          if(epoch!==batch.epoch){ok();return;}
          metric(batch.values).then(ok,fail);
        },60));
      }
      for(const [k,v] of Object.entries(values))if(Number.isFinite(v)&&v>=0)pending.values[k]=(pending.values[k]||0)+v;
      return pending.promise;
    });
  }
  return {install,state,set,invalidate,notify(){invalidate();channel.postMessage('changed');}};
})();
