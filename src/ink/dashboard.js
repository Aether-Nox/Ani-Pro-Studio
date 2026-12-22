// Only the current version's existing library is read. Keep a bounded
// shortlist and never copy reading history into extension preferences.
function inkDashboard(host,nav,code){
  const db='manga-pro-v'+(code==='16'?'15':code);
  const panel=document.createElement('div');
  panel.className='i-reading';panel.hidden=true;
  host.after(panel);
  const events=new AbortController(),signal=events.signal;
  let revision=0,idle;
  const listen=(node,name,fn)=>node.addEventListener(name,fn,{signal});
  function el(tag,owner,text,cls){
    const e=document.createElement(tag);
    if(cls)e.className=cls;
    if(text)e.textContent=text;
    owner.append(e);return e;
  }
  function draw(rows){
    panel.replaceChildren();panel.hidden=!rows.length;
    if(!rows.length)return;
    const top=el('div',panel,null,'i-reading-top');
    el('h3',top,'Continue reading');
    const more=el('button',top,'View library');
    more.type='button';more.append(inkIcon('right'));
    more.onclick=()=>nav.querySelector('[data-tab=library]').click();
    const grid=el('div',panel,null,'i-books');
    for(const {title,url,progress,at,bookmarked} of rows){
      const link=el('a',grid);
      link.href=url.href;link.rel='noopener noreferrer';link.target='_blank';
      const meta=el('div',link,null,'i-book-meta');
      meta.append(inkIcon(bookmarked===false?'clock':'tag'));
      el('span',meta,url.hostname);
      if(at)el('time',meta,new Date(at).toLocaleDateString(undefined,{day:'numeric',month:'short'}));
      const heading=el('strong',link,title);heading.dir='auto';heading.title=title;
      const meter=el('progress',link);meter.max=1;meter.value=progress;
      meter.setAttribute('aria-label','Chapter translated');
      const label=el('div',link,Math.floor(progress*100)+'% translated','i-book-progress');
      label.append(inkIcon('out'));
    }
  }
  function clear(){
    revision++;cancelIdleCallback(idle);panel.hidden=true;panel.replaceChildren();
  }
  const visible=()=>!signal.aborted&&!document.hidden&&host.closest('.section')?.classList.contains('active');
  async function read(id){
    const valid=()=>revision===id&&visible();
    const {mpStorage2}=await chrome.storage.local.get('mpStorage2');
    if(!valid()||!['compatible','optimized'].includes(mpStorage2?.mode||'compatible'))return;
    if(!(await indexedDB.databases()).some(d=>d.name===db)||!valid())return;
    const rows=[];
    let after;
    async function batch(){
      if(!valid())return;
      const [keys,values]=await inkStorage.access({db,store:'library'},false,s=>{
        const range=after===undefined?null:IDBKeyRange.lowerBound(after,true);
        return Promise.all([inkStorage.request(s.getAllKeys(range,128)),inkStorage.request(s.getAll(range,128))]);
      });
      if(!valid())return;
      for(const item of values){
        if(typeof item?.url!=='string'||item.url.length>4096)continue;
        let url;
        try{url=new URL(item.url);}catch{continue;}
        if(!['https:','http:'].includes(url.protocol)||url.username||url.password)continue;
        const at=Number.isFinite(item.at)&&item.at>0&&item.at<=Date.now()+60000?item.at:0;
        if(rows.length===3&&at<=rows[2].at)continue;
        const title=typeof item.title==='string'&&item.title.trim()?item.title.trim().slice(0,200):url.hostname;
        rows.push({url,at,title,progress:Math.max(0,Math.min(1,Number(item.progress)||0)),bookmarked:item.bookmarked});
        rows.sort((a,b)=>b.at-a.at);rows.length=Math.min(3,rows.length);
      }
      if(values.length<128)return draw(rows);
      after=keys.at(-1);
      idle=requestIdleCallback(()=>batch().catch(()=>{}));
    }
    await batch();
  }
  function refresh(){
    clear();
    const id=revision;
    if(visible())idle=requestIdleCallback(()=>read(id).catch(()=>{}),{timeout:600});
  }
  const selection=new MutationObserver(refresh);
  selection.observe(host.closest('.section'),{attributes:true,attributeFilter:['class']});
  const changed=(changes,area)=>{if(area==='local'&&changes.mpStorage2)refresh();};
  chrome.storage.onChanged.addListener(changed);
  listen(document,'visibilitychange',refresh);
  listen(window,'pageshow',refresh);
  listen(window,'pagehide',clear);
  const channel=new BroadcastChannel('mp-storage-invalidation');
  channel.onmessage=()=>{if(!panel.hidden)refresh();};
  refresh();
  return ()=>{events.abort();clear();channel.close();selection.disconnect();panel.remove();chrome.storage.onChanged.removeListener(changed);};
}

function inkSceneSettings(root,anchor){
  const panel=document.createElement('div');
  panel.className='i-scenes';anchor.after(panel);
  const title=document.createElement('h3');title.textContent='Ink scenes';
  const hint=document.createElement('p');hint.textContent='Choose a palette for the launcher, controls and reader. Your light or dark setting stays in place.';
  const grid=document.createElement('div');grid.className='i-scene-grid';
  panel.append(title,hint,grid);
  for(const [value,[name,detail]] of Object.entries(inkScenes)){
    const card=document.createElement('button');
    card.type='button';card.dataset.scene=value;
    const swatch=document.createElement('span');swatch.append(inkIcon('check'));
    const text=document.createElement('b');text.textContent=name;
    const sub=document.createElement('small');sub.textContent=detail;
    card.append(swatch,text,sub);grid.append(card);
    card.onclick=async()=>{if(!await inkSet(root,'mpInkScene',value))hint.textContent='Could not save the scene. Try again.';};
  }
  const toggles=[];
  for(const [key,label,attr] of [['mpInkQuiet','Animate backgrounds','data-ink-quiet'],['mpInkExpanded','Simplify the HUD while translating or playing subtitles','data-ink-expanded']]){
    const row=document.createElement('label'),box=document.createElement('input');
    box.type='checkbox';row.append(box,label);panel.append(row);toggles.push([box,attr]);
    box.onchange=async()=>{if(!await inkSet(root,key,!box.checked))sync();};
  }
  function sync(){
    for(const card of grid.children)card.setAttribute('aria-pressed',String(card.dataset.scene===root.dataset.inkScene));
    for(const [box,attr] of toggles)box.checked=!root.hasAttribute(attr);
  }
  const observer=new MutationObserver(sync);
  observer.observe(root,{attributes:true,attributeFilter:['data-ink-scene','data-ink-quiet','data-ink-expanded']});
  sync();
  return ()=>{observer.disconnect();panel.remove();};
}
