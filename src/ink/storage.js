// Ink's cross-version browser runs only on trusted control-center pages.
// Never upgrade an engine database, even if the engine hasn't been opened yet.
const inkStorage=(()=>{
  const engines={'manga-pro-v15':'v16','manga-pro-v17':'v17.1','manga-pro-v18':'v18 + GPU'};
  const archive='manga-pro-ink-archive';
  const categories={
    cache:'Translations',checkpoints:'Slice checkpoints',resume:'Chapter checkpoints',
    captions:'Subtitles',series:'Series memory',library:'Library',glossary:'Glossary',
    offline:'Offline chapters',fingerprints:'Image fingerprints',stats:'Activity',
    preferences:'Preferences',credentials:'API credentials',session:'Session',sealed:'Encrypted archive'
  };
  const settings={
    mpStorage2:'Storage 2.0 preferences',mpStorageAccess:'Archive session key',imported_api_keys:'Imported API keys',credentialVaultV16:'Encrypted API vault',customGeminiKey:'Session API key',
    vaultKeysV16:'Unlocked vault session',concurrency_limit:'Parallel request limit',
    mpInterface:'Retired interface preference',inkExperiment:'Experimentation session',mpInkScene:'Ink scene',mpInkQuiet:'Ambient motion',mpInkExpanded:'HUD layout',mpInkMotion:'Ink motion',mpWelcomePending:'Pending welcome tour',mpInkTheme:'Ink appearance',mpEngine:'Translation engine',mpWorkspace:'Launcher workspace',gpuPrefs18:'GPU settings'
  };
  const preference=/^(?:studioPrefsV1[678]|resumePoliciesV(?:164|17|18)|readerPrefs(?:17|18)?|glossaryEnabledV1[678]|mpInterface|mpInkTheme|mpInkMotion|mpInkScene|mpInkQuiet|mpInkExpanded|mpWelcomePending|mpEngine|mpWorkspace|gpuPrefs18|concurrency_limit)$/;
  const encoder=new TextEncoder();
  const bytes=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':(n/1048576).toFixed(1)+' MB';
  const id=r=>JSON.stringify([r.db,r.store,r.key]);
  const ref=({db,store,key})=>({db,store,key});
  const engine=r=>engines[r.db]||(!preference.test(r.key)?'Shared':
    /18$/.test(r.key)?'v18 + GPU':/17$/.test(r.key)?'v17.1':/16[4]?$|^readerPrefs$/.test(r.key)?'v16':'Shared');
  const sensitive=r=>r.store==='credentials'||r.store==='session'||(r.db==='local'&&!preference.test(r.key));
  const category=r=>categories[r.store]||r.store;
  const request=q=>new Promise((ok,fail)=>{
    q.onsuccess=()=>ok(q.result);q.onerror=()=>fail(q.error);
  });
  async function connect(name,create=false){
    if(!Object.hasOwn(engines,name)&&name!==archive)throw Error('Unknown database.');
    const open=indexedDB.open(name);
    open.onupgradeneeded=()=>{
      if(name===archive&&create)open.result.createObjectStore('sealed');
      else open.transaction.abort();
    };
    const db=await request(open);
    db.onversionchange=()=>db.close();
    return db;
  }
  async function transaction(db,store,write,fn){
    const tx=db.transaction(store,write?'readwrite':'readonly',write?{durability:'strict'}:undefined);
    const done=new Promise((ok,fail)=>{
      tx.oncomplete=ok;tx.onabort=()=>fail(tx.error||Error('Storage transaction interrupted.'));
    });
    try{
      const result=await fn(tx.objectStore(store));
      await done;
      return result;
    }catch(err){
      try{tx.abort();}catch{}
      await done.catch(()=>{});
      throw err;
    }
  }
  async function loadPage(refs){
    const results=new Map();
    for(const group of groups(refs)){
      // One transaction per source, regardless of the number of hits.
      await access(group[0],false,s=>Promise.all(group.map(async r=>{
        const v=await request(s.get(r.key));
        if(v!==undefined){
          const info=describe(r,v);
          if(r.issue)info.hint=r.issue+' · '+info.hint;
          results.set(id(r),info);
        }
      })));
    }
    return refs.map(r=>results.get(id(r))).filter(Boolean);
  }
  async function access(r,write,fn){
    const db=await connect(r.db,r.db===archive&&write);
    try{return await transaction(db,r.store,write,fn);}finally{db.close();}
  }
  async function inventory(){
    const sources=[];
    for(const {name} of await indexedDB.databases()){
      if(!Object.hasOwn(engines,name)&&name!==archive)continue;
      const db=await connect(name);
      try{
        for(const store of db.objectStoreNames){
          const count=await transaction(db,store,false,s=>request(s.count()));
          if(count)sources.push({db:name,store,count});
        }
      }finally{db.close();}
    }
    for(const db of ['local','session']){
      const area=chrome.storage[db];
      const keys=area.getKeys?await area.getKeys():Object.keys(await area.get(null));
      for(const key of keys){
        const store=db==='session'?'session':/^(imported_api_keys|credentialVaultV16)$/.test(key)?'credentials':'preferences';
        sources.push({db,store,key,count:1});
      }
    }
    return sources;
  }
  // Bulk actions gather only primary keys. No chapter, caption or image
  // data is materialized until its own turn in the operation.
  async function collect(sources,signal){
    const result=[];
    for(const source of sources){
      signal.throwIfAborted();
      const keys=await access(source,false,s=>request(s.getAllKeys()));
      for(const key of keys)result.push({...ref(source),key});
    }
    return result;
  }
  async function load(r){
    if(sensitive(r))return null;
    if(r.db==='local')return (await chrome.storage.local.get(r.key))[r.key];
    return access(r,false,s=>request(s.get(r.key)));
  }
  // Bound reads and release transactions between pages. Files remain Blob
  // handles during search. Only the archive operation reads image bytes.
  async function batch(source,after,limit){
    const range=after===undefined?undefined:IDBKeyRange.lowerBound(after,true);
    return access(source,false,async s=>{
      const [keys,values]=await Promise.all([request(s.getAllKeys(range,limit)),request(s.getAll(range,limit))]);
      return keys.map((key,i)=>({db:source.db,store:source.store,key,value:values[i]}));
    });
  }
  const fileInfo=f=>({name:f.name,type:f.type,size:f.size,lastModified:f.lastModified});
  const stringify=(v,indent)=>JSON.stringify(v,(_,x)=>x instanceof Blob?fileInfo(x):x,indent);
  function describe(r,value){
    const v=value||{},first=v.translations?.[0],line=v.rows?.[0];
    const name=settings[r.key]||v.title||v.name||first?.translated||first?.original_text||line?.text||v.original||v.__pageUrl||String(r.key);
    const group=r.store==='sealed'&&v.salt?Array.from(v.salt.slice(0,4),x=>x.toString(16).padStart(2,'0')).join(''):'';
    const label=r.store==='sealed'?'Archive '+group+' · '+String(r.key).slice(0,6):r.store==='offline'?v.pages?.length+' saved pages':name;
    const hint=r.store==='sealed'?bytes((v.data?.size||0)+(v.previous?.data?.size||0)+(v.damaged?.data?.size||0))+(v.recovered?' · recovered':' encrypted'):sensitive(r)?'Contents hidden':
      v.rows?v.rows.length+(v.rows.length===1?' subtitle line':' subtitle lines'):v.translations?v.translations.length+(v.translations.length===1?' region · ':' regions · ')+(v.__pageUrl||'Local page'):
      v.panels?Object.keys(v.panels).length+(Object.keys(v.panels).length===1?' saved panel':' saved panels'):v.url||v.translation||String(r.key);
    return {...ref(r),label:String(label).slice(0,180),hint:String(hint).slice(0,220),at:v.at||v.__lastAccessed};
  }
  const normalize=s=>String(s).normalize('NFKC').toLowerCase();
  async function page(sources,position,query,signal){
    const hits=[],needle=normalize(query.trim());
    let {index,after}=position,next;
    for(;index<sources.length;index++,after=undefined){
      const source=sources[index];
      const single=source.key!==undefined;
      if(single&&after!==undefined)continue;
      while(true){
        signal.throwIfAborted();
        const limit=source.store==='offline'?1:source.store==='captions'?4:32;
        const rows=single?[{...source,value:await load(source)}]:await batch(source,after,limit);
        for(const r of rows){
          signal.throwIfAborted();
          const info=describe(r,r.value);after=r.key;
          if(needle&&!normalize([category(r),engine(r),info.label,info.hint].join(' ')).includes(needle)&&
            (sensitive(r)||r.store==='sealed'||!normalize(stringify(r.value)).includes(needle)))continue;
          if(next)return {hits,next};
          hits.push(info);
          if(hits.length===25)next={index,after};
        }
        if(single||rows.length<limit)break;
        if(needle)await new Promise(resolve=>setTimeout(resolve,0));
      }
    }
    return {hits};
  }
  function groups(rows){
    const result=new Map();
    for(const r of rows){
      const key=JSON.stringify([r.db,r.store]);
      if(!result.has(key))result.set(key,[]);
      result.get(key).push(r);
    }
    return [...result.values()];
  }
  async function remove(rows,all){
    for(const group of groups(rows.filter(r=>r.db!=='local'&&r.db!=='session'))){
      await access(group[0],true,s=>all?request(s.clear()):Promise.all(group.map(r=>request(s.delete(r.key)))));
    }
    const keys=db=>rows.filter(r=>r.db===db).map(r=>r.key);
    const local=keys('local'),session=keys('session');
    if(local.includes('mpStorage2'))session.push('mpStorageAccess');
    if(all||local.length||session.length){
      const response=await chrome.runtime.sendMessage({action:'inkRemoveSettings',local,session,all});
      if(!response?.success)throw Error(response?.error||'Could not reset extension settings.');
    }
  }

  // Each archive entry has an opaque id, authenticated header and fresh
  // random nonce. Manual operations derive a key per batch. Auto-encrypt
  // uses trusted session storage for its temporary key material.
  async function derive(password,salt){
    const key=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:600000,hash:'SHA-256'},key,
      {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const params=(key,v)=>({name:'AES-GCM',iv:v.iv,additionalData:encoder.encode('Manga Pro archive v1 '+key)});
  const sealed=key=>({db:archive,store:'sealed',key});
  function pack(r,value){
    const files=r.store==='offline'?value.pages.map(p=>p.blob):[];
    if(!Array.isArray(files)||files.some(f=>!(f instanceof Blob)))throw Error('Unsupported offline chapter format.');
    const meta=encoder.encode(stringify([ref(r),value]));
    const size=new Uint8Array(4);new DataView(size.buffer).setUint32(0,meta.length);
    return new Blob([size,meta,...files]);
  }
  async function decodeEntry(key,item,secret){
    const plain=await crypto.subtle.decrypt(params(key,item),secret,await item.data.arrayBuffer());
    const block=new Blob([plain]);
    const unpacked=item.raw?block:await new Response(block.stream().pipeThrough(new DecompressionStream('gzip'))).blob();
    const size=new DataView(await unpacked.slice(0,4).arrayBuffer()).getUint32(0);
    const [r,value]=JSON.parse(await unpacked.slice(4,4+size).text());
    if(!Object.hasOwn(engines,r.db))throw Error('Invalid archive source.');
    if(r.store==='offline'){
      let start=4+size;
      value.pages=value.pages.map(page=>{
        const f=page.blob;
        const data=unpacked.slice(start,start+f.size,f.type);start+=f.size;
        return {...page,blob:f.name===undefined?data:new File([data],f.name,f)};
      });
      if(start!==unpacked.size)throw Error('Incomplete chapter.');
    }
    return {r,value};
  }
  async function decrypt(key,item,secret){
    try{return await decodeEntry(key,item,secret);}
    catch(error){
      // Only an authenticated previous generation can be used. Never change
      // the database on a wrong passphrase or clobber a concurrent write.
      if(!item.previous)throw error;
      const prior=await decodeEntry(key,item.previous,secret);
      if(typeof document!=='undefined'||typeof ServiceWorkerGlobalScope!=='undefined'){
        await access(sealed(key),true,async s=>{
          const current=await request(s.get(key));
          if(current&&String(current.iv)===String(item.iv)&&current.at===item.at){
            const {previous,...damaged}=current;
            await request(s.put({...previous,recovered:true,damaged},key));
          }
        });
      }
      return prior;
    }
  }
  async function inspect(entry,password){
    const item=await load(entry);
    return decrypt(entry.key,item,await derive(password,item.salt));
  }
  async function encrypt(r,value,key,secret,salt){
    const item={at:Date.now(),salt,iv:crypto.getRandomValues(new Uint8Array(12))};
    const plain=pack(r,value);
    const compressed=await new Response(plain.stream().pipeThrough(new CompressionStream('gzip'))).blob();
    const raw=compressed.size>=plain.size;
    if(raw)item.raw=true;
    const data=await crypto.subtle.encrypt(params(key,item),secret,await (raw?plain:compressed).arrayBuffer());
    item.data=new Blob([data]);return item;
  }
  async function protect(rows,password,progress,session){
    const salt=session?.salt||crypto.getRandomValues(new Uint8Array(16)),secret=session?.secret||await derive(password,salt);
    let count=0;
    for(const r of rows){
      if(!Object.hasOwn(engines,r.db))throw Error('Only reader records can be archived.');
      const value=await load(r);
      if(value===undefined)throw Error('Record changed. Refresh and try again.');
      if(session&&value.__lastAccessed!==r.at)continue;
      const key=crypto.randomUUID(),target=sealed(key);
      const item=await encrypt(r,value,key,secret,salt);
      await access(target,true,s=>request(s.add(item,key)));
      // Read back and authenticate before deleting anything. If work is
      // interrupted between databases an extra copy is safer than losing one.
      const verified=await decrypt(key,await load(target),secret);
      if(id(verified.r)!==id(r)||stringify(value)!==stringify(verified.value))throw Error('Archive verification failed.');
      await access(r,true,async s=>{
        const current=await request(s.get(r.key));
        if(stringify(current)!==stringify(value))throw Error('Record changed. Both copies have been retained.');
        await request(s.delete(r.key));
      });
      progress(++count);
    }
  }
  async function restore(rows,password,progress){
    let count=0,skipped=0,previous,secret;
    for(const entry of rows){
      const item=await load(entry),salt=String(item.salt);
      if(previous!==salt){secret=await derive(password,item.salt);previous=salt;}
      let decoded;
      try{decoded=await decrypt(entry.key,item,secret);}
      catch{throw Error('Incorrect passphrase or damaged archive. Protected records were kept.');}
      const {r,value}=decoded;
      const exists=await access(r,true,async s=>{
        if(await request(s.count(r.key))||await request(s.count())>=1000)return true;
        await request(s.add(value,r.key));return false;
      });
      if(exists)skipped++;
      progress(++count);
    }
    return skipped;
  }
  return {loadPage,connect,request,transaction,access,describe,derive,encrypt,pack,decrypt,params,sealed,inventory,collect,inspect,category,categories,engine,ref,id,load,page,remove,protect,restore,bytes,stringify,sensitive,
    canProtect:r=>Object.hasOwn(engines,r.db)};
})();
