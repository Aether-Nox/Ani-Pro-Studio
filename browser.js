'use strict';
var InkLibrary=(()=>{
  async function database(){
    return new Promise((ok,fail)=>{
      const r=indexedDB.open('ink-browser-2',1);
      r.onupgradeneeded=()=>{
        const store=r.result.createObjectStore('visits',{keyPath:'id',autoIncrement:true});
        store.createIndex('time','time');
        r.result.createObjectStore('keys');
      };
      r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error);
    });
  }
  function tx(db,name,fn){
    return new Promise((ok,fail)=>{
      const t=db.transaction(name,'readwrite'),q=fn(t.objectStore(name));
      t.oncomplete=()=>ok(q?.result);
      t.onabort=()=>fail(t.error);
    });
  }
  async function secret(db){
    const key=await tx(db,'keys',s=>s.get('local'));
    if(key)return key;
    const value=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
    await tx(db,'keys',s=>s.add(value,'local'));
    return value;
  }
  const privateWindow=chrome.extension?.inIncognitoContext===true;
  async function removeWhere(db,range,match){
    const key=await secret(db);
    let after;
    for(;;){
      const rows=[];
      await tx(db,'visits',s=>{
        const req=s.openCursor(after?IDBKeyRange.lowerBound(after,true):null);
        req.onsuccess=()=>{const c=req.result;if(c){rows.push(c.value);if(rows.length<48)c.continue()}};
      });
      const remove=[];
      for(const v of rows){
        after=v.id;if(!range.includes(v.time))continue;
        try{
          const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},key,v.data);
          const host=new URL(JSON.parse(new TextDecoder().decode(raw)).url).hostname;
          if(match(host))remove.push(v.id);
        }catch{/* Keep unreadable records when applying host-specific filters. */}
      }
      if(remove.length)await tx(db,'visits',s=>{for(const id of remove)s.delete(id)});
      if(rows.length<48)break;
    }
  }
  async function run(task,exit=false){
    if(privateWindow)return;
    return navigator.locks.request('ink-browser',async()=>{
      const db=await database();
      try{
        const {inkDays=30,inkProtected=''}=await chrome.storage.local.get(['inkDays','inkProtected']);
        const keep=inkProtected.toLowerCase().split(/[\s,]+/).filter(Boolean);
        const limit=Date.now()-(exit?0:inkDays*86400000);
        if(keep.length)await removeWhere(db,IDBKeyRange.upperBound(limit),h=>!keep.some(k=>h===k||h.endsWith('.'+k)));
        else
        await tx(db,'visits',s=>{const r=s.index('time').openCursor(IDBKeyRange.upperBound(limit));r.onsuccess=()=>{const c=r.result;if(c){c.delete();c.continue()}}});
        return await task(db);
      }finally{db.close()}
    });
  }
  async function remember(tab){
    if(privateWindow||tab.incognito)return;
    const {inkRecord,inkExclude=''}=await chrome.storage.local.get(['inkRecord','inkExclude']);
    if(!inkRecord)return;
    const u=new URL(tab.url);
    if(!/^https?:$/.test(u.protocol)||u.username||u.password||[...u.searchParams.keys()].some(k=>/token|pass|auth|code|signature|session|secret/i.test(k)))return;
    if(inkExclude.toLowerCase().split(/[\s,]+/).some(h=>h&&(u.hostname===h||u.hostname.endsWith('.'+h))))return;
    u.hash='';
    let scroll=0;
    try{scroll=(await chrome.scripting.executeScript({target:{tabId:tab.id},func:()=>Math.round(scrollY)}))[0].result}catch{}
    await run(async db=>{
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},await secret(db),new TextEncoder().encode(JSON.stringify({url:u.href,title:tab.title||u.hostname,scroll})));
      await tx(db,'visits',s=>s.add({time:Date.now(),iv,data}));
    });
  }
  if(typeof document==='undefined'){
    chrome.runtime.onStartup.addListener(()=>chrome.storage.local.get('inkExit').then(p=>p.inkExit&&run(()=>{},true)).catch(()=>{}));
    return {};
  }
  if(!document.querySelector('.room'))return {remember};
  const $=id=>document.getElementById(id),msg=t=>$('notice').textContent=t;
  // Keep the short-lived index local to the library page, keyed only by visit ID.
  const indexed=new Set(),terms=new Map();
  const salt=crypto.getRandomValues(new Uint32Array(1))[0];
  function grams(text){
    const out=new Set();
    for(let i=0;i+2<text.length;i++){
      let h=salt;
      for(let n=i;n<i+3;n++)h=Math.imul(h^text.charCodeAt(n),16777619);
      out.add((h>>>16)^(h&65535));
    }
    return out;
  }
  function index(id,s){
    if(indexed.has(id)||indexed.size>=512||s.length>130)return;
    indexed.add(id);
    for(const g of grams(s)){
      if(!terms.has(g))terms.set(g,new Set());
      terms.get(g).add(id);
    }
  }
  function release(){indexed.clear();terms.clear()}
  window.addEventListener('pagehide',release);
  let page=0,rev=0;
  const selected=new Map();
  async function draw(){
    const id=++rev,query=$('search').value.trim().toLowerCase();
    const required=[...grams(query.slice(0,130))];
    const list=$('entries');list.replaceChildren();$('next').disabled=$('prev').disabled=true;
    if(privateWindow){msg('Your regular library is hidden in private windows.');return}
    await run(async db=>{
      const key=await secret(db);
      let end,day='',hits=0;
      while(id===rev){
        const batch=[];
        await tx(db,'visits',s=>{const r=s.openCursor(end?IDBKeyRange.upperBound(end,true):null,'prev');r.onsuccess=()=>{const c=r.result;if(c){batch.push(c.value);if(batch.length<40)c.continue()}}});
        if(!batch.length)break;
        for(const v of batch){
          end=v.id;
          if(indexed.has(v.id)&&required.some(g=>!terms.get(g)?.has(v.id)))continue;
          let item;
          try {
            item=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:v.iv},key,v.data)));
            if(!/^https?:$/.test(new URL(item.url).protocol))throw Error();
          } catch { msg('Some unreadable visits were skipped.'); continue; }
          if(id!==rev)return;
          const haystack=(item.title+' '+item.url).toLowerCase();
          index(v.id,haystack);
          if(!haystack.includes(query)||hits++<page*25)continue;
          if(hits>page*25+25)break;
          const date=new Date(v.time).toLocaleDateString(undefined,{dateStyle:'medium'});
          if(day!==date){day=date;const h=document.createElement('h2');h.textContent=day;list.append(h)}
          const row=document.createElement('label'),mark=document.createElement('input'),a=document.createElement('a');
          mark.type='checkbox';mark.checked=selected.has(v.id);mark.onchange=()=>mark.checked?selected.set(v.id,new URL(item.url).hostname):selected.delete(v.id);
          a.href=item.url;if(item.scroll>0)a.dataset.y=item.scroll;a.target='_blank';a.rel='noopener noreferrer';a.textContent=item.title+' · '+new URL(item.url).host;
          row.append(mark,a);list.append(row);
        }
        if(hits>page*25+25||batch.length<40)break;
      }
      $('prev').disabled=!page;$('next').disabled=hits<=(page+1)*25;
      if(!list.children.length)list.textContent='No visits here yet. Manage recording under Privacy & data.';
    }).catch(()=>msg('Reading history could not be opened.'));
  }
  $('prev').onclick=()=>{page=Math.max(0,page-1);draw()};$('next').onclick=()=>{page++;draw()};
  let timeout;
  $('search').oninput=()=>{clearTimeout(timeout);page=0;timeout=setTimeout(draw,150)};
  $('entries').addEventListener('click',async e=>{
    const a=e.target.closest('a[data-y]');
    if(!a||e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;
    e.preventDefault();
    // Restore only on the saved URL and only with existing host access.
    const tab=await chrome.tabs.create({url:a.href});
    const y=Number(a.dataset.y);
    const done=()=>{clearTimeout(timer);chrome.tabs.onUpdated.removeListener(check)};
    const check=(id,info,t)=>{
      if(id!==tab.id||info.status!=='complete')return;
      done();
      if(t.url===a.href)chrome.scripting.executeScript({target:{tabId:id},args:[y,a.href],func:(top,url)=>{
        if(!scrollY&&location.href===url)scrollTo(0,top);
      }}).catch(()=>{});
    };
    const timer=setTimeout(done,20000);
    chrome.tabs.onUpdated.addListener(check);
  });
  $('removeSites').onclick=async()=>{
    const hosts=new Set(selected.values());
    if(!hosts.size||!confirm('Delete all saved visits to '+[...hosts].join(', ')+'?'))return;
    await run(db=>removeWhere(db,IDBKeyRange.lowerBound(0),h=>hosts.has(h)));
    selected.clear();release();page=0;draw();
  };
  $('clearReader').onclick=async()=>{
    const names=[];
    for(const [id,list] of Object.entries({panels:['cache'],subs:['captions'],points:['checkpoints','resume'],library:['library']})){
      if($(id).checked)names.push(...list);
    }
    if(!names.length||!confirm('Permanently clear '+names.join(', ')+' across all versions?'))return;
    try{
      for(const {name} of await indexedDB.databases()){
        if(!['manga-pro-v15','manga-pro-v17','manga-pro-v18'].includes(name))continue;
        const db=await new Promise((ok,bad)=>{const q=indexedDB.open(name);q.onupgradeneeded=()=>q.transaction.abort();q.onsuccess=()=>ok(q.result);q.onerror=()=>bad(q.error)});
        try{
          const stores=names.filter(n=>db.objectStoreNames.contains(n));
          if(stores.length)await new Promise((ok,bad)=>{
            const t=db.transaction(stores,'readwrite');t.oncomplete=ok;t.onabort=()=>bad(t.error);
            for(const n of stores)t.objectStore(n).clear();
          });
        }finally{db.close()}
      }
      const channel=new BroadcastChannel('mp-storage-invalidation');channel.postMessage('changed');channel.close();
      msg('Selected reader data cleared. Encrypted archives remain in Storage.');
    }catch{msg('Some stores could not be cleared. Close other readers and retry.')}
  };
  $('remove').onclick=async()=>{
    if(!selected.size||!confirm('Delete '+selected.size+' selected visits?'))return;
    await run(db=>tx(db,'visits',s=>{for(const id of selected.keys())s.delete(id)}));selected.clear();release();page=0;draw();
  };
  for(const [i,name] of ['recent','privacy','design'].entries())$(name).onclick=()=>{
    for(const [j,pane] of ['historyPane','dataPane','appearancePane'].entries())$(pane).hidden=i!==j;
    for(const n of ['recent','privacy','design'])$(n).setAttribute('aria-pressed',String(n===name));
    msg('');if(!i)draw();else{rev++;release()}
  };
  $('private').onclick=()=>chrome.windows.create({incognito:true}).catch(()=>msg('Private browsing is unavailable.'));
  $('clear').onclick=async()=>{
    const data={cookies:$('cookies').checked,cache:$('cache').checked};
    const hours=Number($('time').value),since=hours?Date.now()-hours*3600000:0,opts={since};
    const host=$('origin').value.trim();
    if(host){
      if(!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(host))return msg('Enter a hostname without paths.');
      opts.origins=['https://'+host,'http://'+host];
    }
    const from=$('from').value,until=$('until').value;
    if((from||until)&&(!from||!until||from>until))return msg('Choose a valid start and end date.');
    const range=from?IDBKeyRange.bound(new Date(from+'T00:00:00').getTime(),new Date(until+'T23:59:59.999').getTime()):IDBKeyRange.lowerBound(since);
    if($('siteStore').checked)Object.assign(data,{indexedDB:true,localStorage:true,serviceWorkers:true,cacheStorage:true});
    const browser=data.cookies||data.cache||data.indexedDB;
    if(!browser&&!$('visits').checked)return msg('Select data to remove.');
    const target=browser?('Browser '+[data.cookies?'cookies':'',data.cache?'cache':'',data.indexedDB?'site storage':''].filter(Boolean).join(' and ')+' for '+(host||'ALL sites')+'. '):'';
    if(!confirm(target+($('visits').checked?'Manga Pro history across all sites '+(from?from+' to '+until:'')+'. ':'')+$('time').selectedOptions[0].text+'. Continue?'))return;
    try{
      if(browser){
        if(!await chrome.permissions.request({permissions:['browsingData']}))return msg('Permission was declined.');
        await chrome.browsingData.remove(opts,data);
      }
      if($('visits').checked)await run(db=>tx(db,'visits',s=>{const r=s.index('time').openCursor(range);r.onsuccess=()=>{const c=r.result;if(c){c.delete();c.continue()}}}));
      selected.clear();release();page=0;msg('Clear request completed.');
    }catch{msg('Some items could not be cleared. Check permissions.')}
  };
  for(const [id,key] of Object.entries({protected:'inkProtected',forgetExit:'inkExit',record:'inkRecord',exclude:'inkExclude',days:'inkDays',motion:'mpInkMotion',quiet:'mpInkQuiet'})){
    const el=$(id),check=el.type==='checkbox';
    chrome.storage.local.get(key).then(o=>{if(check)el.checked=id==='motion'?o[key]==='reduced':!!o[key];else if(o[key]!=null)el.value=o[key]});
    if(id==='motion'){const apply=()=>document.body.toggleAttribute('data-reduced',el.checked);chrome.storage.local.get(key).then(apply);el.addEventListener('change',apply)}
    el.onchange=()=>chrome.storage.local.set({[key]:id==='motion'?(el.checked?'reduced':'system'):check?el.checked:el.value});
  }
  const themes=[['Paper','classic','light'],['Obsidian','classic','dark'],['Midnight','midnight','dark'],['Sakura','sakura','light'],['Forest','forest','light'],['Monochrome','mono','system'],['Seasons','seasons','system']];
  for(const [title,scene,mode] of themes){
    const b=document.createElement('button');b.textContent=title;b.dataset.color=scene;
    b.onclick=()=>chrome.storage.local.set({mpInkScene:scene,mpInkTheme:mode});$('themes').append(b);
  }
  function paint(){chrome.storage.local.get(['mpInkScene','mpInkTheme']).then(({mpInkScene,mpInkTheme})=>{
    document.body.dataset.inkScene=mpInkScene||'classic';
    document.body.dataset.inkScheme=mpInkTheme==='system'||!mpInkTheme?(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light'):mpInkTheme;
    [...$('themes').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(themes[i][1]===mpInkScene&&themes[i][2]===mpInkTheme)));
  })}
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==='local'&&(changes.mpInkTheme||changes.mpInkScene))paint();
  });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change',paint);
  paint();
  if(privateWindow)for(const el of $('dataPane').querySelectorAll('button,input,select'))el.disabled=true;
  $(({privacy:'privacy',appearance:'design'})[location.hash.slice(1)]||'recent').click();
  return {remember};
})();
