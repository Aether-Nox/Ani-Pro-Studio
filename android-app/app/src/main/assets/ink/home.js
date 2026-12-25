(() => {
  const $=id=>document.getElementById(id), api=inkAndroid;
  const system=matchMedia('(prefers-color-scheme:dark)');
  function paint(){
    const t=localStorage.inkTheme||'Auto';
    document.documentElement.classList.toggle('dark',t==='Dark'||t==='Auto'&&system.matches);
    $('theme').textContent=t;
    api.send({action:'appearance',dark:document.documentElement.classList.contains('dark')});
  }
  paint();system.addEventListener('change',paint);
  $('theme').onclick=()=>{
    const next=({Auto:'Light',Light:'Dark',Dark:'Auto'})[$('theme').textContent];
    chrome.storage.local.set({mpInkTheme:next==='Auto'?'system':next.toLowerCase()});
  };
  chrome.storage.onChanged.addListener(changes=>{
    if(changes.mpInkTheme){
      localStorage.inkTheme=({dark:'Dark',light:'Light'})[changes.mpInkTheme.newValue]||'Auto';
      paint();
    }
  });
  $('returnSite').onclick=()=>api.send({action:'resumeSite'});
  $('release').onclick=()=>{clear();api.report('Closed. Reopen your files to resume from saved checkpoints.')};
  const sites=JSON.parse(localStorage.inkSites||'null')||['https://www.webtoons.com/en/','https://mangaplus.shueisha.co.jp/'];
  const open=query=>api.send({action:'browse',query});
  function draw(){
    $('sites').replaceChildren();
    for(const link of sites){
      const row=document.createElement('div'),go=document.createElement('button'),remove=document.createElement('button');
      const url=new URL(link);
      go.textContent=url.hostname.replace(/^www\./,'')+(url.pathname==='/'?'':url.pathname);
      go.onclick=()=>open(link);
      remove.textContent='×';remove.ariaLabel='Remove '+go.textContent;
      remove.onclick=()=>{sites.splice(sites.indexOf(link),1);localStorage.inkSites=JSON.stringify(sites);draw()};
      row.append(go,remove);$('sites').append(row);
    }
  }
  function pin(value){
    try{
      const u=new URL(value.includes('://')?value:'https://'+value);
      if(u.protocol!=='https:'||u.username||u.password||!u.hostname.includes('.'))throw Error();
      sites.splice(0,sites.length,...[u.href,...sites.filter(s=>s!==u.href)].slice(0,24));
      localStorage.inkSites=JSON.stringify(sites);draw();$('address').value='';
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)$('sites').firstElementChild?.animate([{transform:'scale(.92)'},{transform:'scale(1.02)'},{transform:'none'}],260);
    }catch{api.report('Enter an HTTPS address to add a shortcut.')}
  }
  draw();
  $('add').onclick=()=>{const s=$('address').value.trim();if(s)pin(s);else{$('address').focus();api.report('Enter a website address above, then tap Add site.')}};
  $('search').onsubmit=e=>{e.preventDefault();open($('address').value.trim())};
  $('shieldState').onclick=()=>api.send({action:'shield'});
  $('settings').onclick=()=>api.send({action:'settings'});
  let language='English';
  addEventListener('inkSettings',e=>{
    if(typeof e.detail.readerDark==='boolean'&&e.detail.readerDark!==document.documentElement.classList.contains('dark')){
      localStorage.inkTheme=e.detail.readerDark?'Dark':'Light';
      chrome.storage.local.set({mpInkTheme:localStorage.inkTheme.toLowerCase()});
    }
    paint();
    language=e.detail.language||'English';
    $('shieldState').textContent='Shield '+(window.shieldLegacy?'3.0':window.shieldClassic?'3.1':'3.2')+' · '+e.detail.mode;
  });
  for(const k of ['inkDetail','inkArc']){
    chrome.storage.local.get(k).then(d=>$(k).checked=k==='inkArc'?d[k]!==false:d[k]===true);
    $(k).onchange=()=>chrome.storage.local.set({[k]:$(k).checked});
  }
  // A reader close must never discard loaded files, draft settings, exports,
  // translation workers with pending calls or a local editing workspace.
  let workspaceTouched=false;
  const urls=new Set();
  window.inkIdleHome=()=>{
    if(workspaceTouched||!api.idle||urls.size||!$('studio').hidden||!$('shieldCenter').hidden||
       $('pages').childElementCount||$('address').value.length>4096)return null;
    return $('address').value;
  };
  document.addEventListener('input',e=>{if(e.target.closest?.('#shieldCenter'))workspaceTouched=true});
  function objectURL(blob){const url=URL.createObjectURL(blob);urls.add(url);return url}
  function clear(){
    dispatchEvent(new Event('inkChapterChanged'));
    document.querySelector('#pages video')?.pause();
    $('pages').replaceChildren();
    for(const url of urls)URL.revokeObjectURL(url);
    urls.clear();$('release').hidden=true;$('workspace').firstChild.textContent='Open v18 workspace ';
  }
  function showStudio(video=false){
    workspaceTouched=true;
    $('release').hidden=false;$('workspace').firstChild.textContent='Continue in v18 ';
    $('home').hidden=true;$('studio').hidden=false;
    $('track').hidden=!video;
    $('status').textContent=video?'Use Captions to attach an SRT or VTT track.':'Open v18 Tools to translate, resume or edit.';
    scrollTo(0,0);
  }
  function tools(){
    api.hud($('track').hidden?'comics':'subtitles');
    const lang=document.querySelector('#target-lang-selector');
    const detail=document.getElementById('detail-cb');if(detail)detail.checked=$('inkDetail').checked;
    if(lang&&[...lang.options].some(x=>x.value===language))lang.value=language;
  }
  function chapterReady(){
    tools();
    dispatchEvent(new Event('inkChapterReady'));
  }
  function home(){
    document.getElementById('hud-close-btn')?.click();
    const dock=document.getElementById('mp-touch-dock');
    if(dock)dock.hidden=true;
    $('studio').hidden=true;$('home').hidden=false;
    document.querySelector('#pages video')?.pause();
    scrollTo(0,0);
  }
  window.inkBack=()=>{
    const sc=$('shieldCenter');
    if(sc&&!sc.hidden){$('close31')?.click();return true;}
    const openDialog=document.querySelector('dialog[open]');
    if(openDialog){openDialog.close();return true;}
    try{
      const pop=document.querySelector('[popover="auto"]:popover-open');
      if(pop){pop.hidePopover?.();return true;}
    }catch{}
    const hud=document.getElementById('gemini-manga-hud');
    if(hud&&!hud.hidden){
      const min=document.getElementById('hud-minimize-btn');
      if(min)min.click(); else hud.hidden=true;
      return true;
    }
    if($('studio').hidden)return false;
    home();return true;
  };
  $('back').onclick=home;
  $('controls').onclick=tools;
  $('workspace').onclick=()=>{showStudio(!!$('pages').querySelector('video'));tools()};
  $('comic').onclick=$('pick').onclick=()=>$('files').click();
  $('movie').onclick=()=>$('media').click();
  $('track').onclick=()=>$('captions').click();
  const MB=1048576;
  async function expand(zipFile){
    if(zipFile.size>48*MB)throw Error('Choose an archive under 48 MiB.');
    const zip=await JSZip.loadAsync(zipFile), entries=Object.values(zip.files);
    if(entries.length>500)throw Error('Too many archive entries.');
    const files=[];
    let size=0;
    for(const entry of entries.filter(e=>!e.dir&&/\.(png|jpe?g|webp|gif)$/i.test(e.name))){
      const expected=entry._data?.uncompressedSize;
      if(!Number.isSafeInteger(expected)||expected<1||expected>12*MB||(size+=expected)>48*MB||files.length>=100)throw Error('Archive exceeds the mobile reader limits.');
      const chunks=[];
      await new Promise((resolve,reject)=>{
        const stream=entry.internalStream('uint8array');let n=0;
        stream.on('data',chunk=>{
          if((n+=chunk.length)>expected){stream.pause();reject(Error('Invalid image size'));return}
          chunks.push(chunk);
        }).on('end',()=>n===expected?resolve():reject(Error('Incomplete archive'))).on('error',reject).resume();
      });
      const ext=entry.name.split('.').pop().toLowerCase().replace('jpg','jpeg');
      files.push(new File(chunks,entry.name,{type:'image/'+ext}));
    }
    return files;
  }
  async function addImage(blob){
    if(!blob.size||blob.size>12*MB)throw Error('Choose panels under 12 MiB.');
    const b64=await new Promise((resolve,reject)=>{
      const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(blob);
    });
    const size=await api.request({action:'mp18',data:{action:'probeLocalImage',base64Data:b64}},chrome.runtime.getURL('reader18.html'));
    if(!size?.width||size.width*size.height>8000000)throw Error('Unsupported panel or over 8 megapixels.');
    const img=document.createElement('img');
    img.width=size.width;img.height=size.height;img.loading='lazy';img.decoding='async';img.src=objectURL(blob);
    $('pages').append(img);
  }
  async function load(input){
    workspaceTouched=true;
    const list=[...input.files];input.value='';
    if(!list.length)return;
    const file=list[0];
    if(input.id==='captions'){
      if(file.size>2*MB)throw Error('Choose captions under 2 MiB.');
      const raw=(await file.text()).replace(/^\uFEFF/,'').replace(/\r/g,'');
      const text=raw.startsWith('WEBVTT')?raw:'WEBVTT\n\n'+raw.replace(/(\d\d:\d\d:\d\d),(\d{3})/g,'$1.$2');
      const video=$('pages').querySelector('video');
      video.querySelectorAll('track').forEach(t=>t.remove());
      const t=document.createElement('track');t.kind='subtitles';t.label=file.name;t.srclang='und';
      t.src=objectURL(new Blob([text],{type:'text/vtt'}));video.append(t);t.track.mode='showing';
      t.onload=()=>{$('status').textContent=t.track.cues.length+' cues loaded · Open v18 Tools → Subtitles.'};
      t.onerror=()=>{$('status').textContent='Could not open caption file.'};return;
    }
    clear();
    const video=input.id==='media';
    showStudio(video);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(list.map(f=>[f.name,f.size,f.lastModified].join(':')).join('|')));
    const identity=location.origin+'/local/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    api.setChapter(identity);
    if(video){
      const el=document.createElement('video');el.dataset.inkSource=identity;el.controls=true;el.playsInline=true;el.src=objectURL(file);
      $('pages').append(el);return;
    }
    const files=/\.(cbz|zip)$/i.test(file.name)?await expand(file):list;
    if(!files.length||files.length>100||files.reduce((n,f)=>n+f.size,0)>48*MB)throw Error('Select 1–100 pages up to 48 MiB total.');
    files.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
    for(const f of files){
      $('status').textContent='Loading '+($('pages').childElementCount+1)+' / '+files.length;
      await addImage(f);
    }
    $('status').textContent=files.length+(files.length===1?' page':' pages')+' · Open v18 Tools to translate.';
    chapterReady();
  }
  for(const key of ['files','captions','media'])$(key).onchange=()=>load($(key)).catch(e=>{
    const msg=e.message||'File unavailable';$('status').textContent=msg;api.report(msg);
  });
  addEventListener('inkData',async e=>{
    const m=e.detail;
    if(m.action==='home'){
      $('returnSite').hidden=!m.host;
      $('returnSite').textContent='Return to '+(m.host||'');
    }
    if(m.mode)$('shieldState').textContent='Shield '+(window.shieldLegacy?'3.0':window.shieldClassic?'3.1':'3.2')+' · '+m.mode;
    if(m.action==='address')$('address').value=m.text;
    if(m.action==='home')home();
    if(m.action==='clearLocal'){
      const categories=new Set(m.categories);
      try{
        if(categories.has('sites')){sites.splice(0);localStorage.inkSites='[]';draw()}
        if((await indexedDB.databases()).some(d=>d.name==='manga-pro-v18')){
          const db=await new Promise((ok,bad)=>{
            const r=indexedDB.open('manga-pro-v18');r.onsuccess=()=>ok(r.result);r.onerror=()=>bad(r.error);
          });
          try{
            if(categories.has('checkpoints'))categories.add('resume');
            const stores=['cache','captions','checkpoints','resume'].filter(k=>categories.has(k)&&db.objectStoreNames.contains(k));
            if(stores.length)await new Promise((ok,bad)=>{
              const t=db.transaction(stores,'readwrite');t.oncomplete=ok;t.onabort=()=>bad(t.error);
              for(const k of stores)t.objectStore(k).clear();
            });
          }finally{db.close()}
        }
        api.send({action:'cleanupResult',ok:true});
      }catch{api.send({action:'cleanupResult',ok:false})}
    }
    if(m.action==='collection'){
      home();requestAnimationFrame(()=>$('sites').scrollIntoView({block:'start'}));
    }
    if(m.action==='readerTheme'){
      const dark=m.dark;
      if(dark!==document.documentElement.classList.contains('dark')){
        localStorage.inkTheme=dark?'Dark':'Light';paint();
        chrome.storage.local.set({mpInkTheme:dark?'dark':'light'});
      }
    }
    if(m.action==='bookmark')pin(m.url);
    if(m.action==='newChapter'){clear();showStudio();api.setChapter(m.url);$('status').textContent='Loading reader pages…';}
    if(m.action==='addPage'){
      try{await addImage(await (await fetch('data:image/jpeg;base64,'+m.image)).blob());api.send({id:m.id,action:'added'})}
      catch{api.send({id:m.id,action:'skipped'})}
    }
    if(m.action==='showTools'){$('status').textContent=m.message;chapterReady()}
  });
})();
