// All Ink surfaces use the same small set of appearance preferences.
const inkScenes={
  forest:['Forest','Evergreen'],classic:['Ink','Vermilion & paper'],seasons:['Four seasons','Follows the calendar'],
  sakura:['Sakura','Cherry blossom'],midnight:['Midnight Tokyo','Indigo & neon'],mono:['Monochrome','Manga in ink']
};
function inkLook(root,embedded){
  const keys=['mpInkScene','mpInkQuiet','mpInkExpanded'],seen=new Set();
  const layers=[];
  function season(){
    const name=root.dataset.inkScene;
    root.dataset.inkSeason=name==='seasons'?['winter','spring','summer','autumn'][Math.floor(((new Date().getMonth()+1)%12)/3)]:
      ({forest:'summer',sakura:'spring',midnight:'city',mono:'ink'})[name]||'autumn';
  }
  function set(key,value,initial){
    if(initial&&seen.has(key))return;
    seen.add(key);
    if(key==='mpInkScene'){
      root.dataset.inkScene=Object.hasOwn(inkScenes,value)?value:'classic';season();
    }else root.toggleAttribute(key==='mpInkQuiet'?'data-ink-quiet':'data-ink-expanded',value===true);
  }
  function visibility(){
    root.toggleAttribute('data-ink-sleep',document.hidden);
    if(!document.hidden)season();
  }
  visibility();
  document.addEventListener('visibilitychange',visibility);
  // These are separate from the large illustrated tour assets.
  let disposed=false;
  queueMicrotask(()=>{
    if(disposed||root.dataset.inkPage==='welcome')return;
    const selector=embedded?'#hud-header':root.classList.contains('ink')?'.ink-banner':'.i-hero,header';
    for(const area of root.querySelectorAll(selector)){
      const air=document.createElement('div');air.className='ink-air';air.setAttribute('aria-hidden','true');
      for(let i=0;i<5;i++)air.append(document.createElement('i'));
      area.append(air);layers.push(air);
    }
  });
  return {keys,set,destroy(){
    disposed=true;document.removeEventListener('visibilitychange',visibility);layers.forEach(el=>el.remove());
    for(const key of ['Scene','Season','Quiet','Expanded','Sleep'])delete root.dataset['ink'+key];
  }};
}
async function inkSet(root,key,value){
  try{
    if(root.hasAttribute('data-ink')){
      const response=await chrome.runtime.sendMessage({action:'saveInkLook',key,value});
      if(!response?.success)throw Error();
    }else await chrome.storage.local.set({[key]:value});
    return true;
  }catch{return false;}
}

// Commands only expose explicitly registered destinations. Sensitive fields,
// logs and library titles are never searched or copied into the palette.
function inkCommands(root,parent,commands){
  const embedded=root.hasAttribute('data-ink')||root.id==='gemini-manga-hud';
  const launcher=root.classList.contains('ink');
  const create=(tag,owner,cls,label)=>{
    const e=document.createElement(tag);e.className=cls;
    if(label)e.textContent=label;
    if(tag==='button')e.type='button';
    owner.append(e);return e;
  };
  const go=create('button',parent,'i-find ink-find');
  go.title='Commands · '+(embedded?'Alt+Shift+K':'Ctrl+K');
  go.setAttribute('aria-label','Open commands');go.setAttribute('aria-haspopup','dialog');
  go.setAttribute('aria-keyshortcuts',embedded?'Alt+Shift+k':'Control+k Meta+k');
  go.append(inkIcon('zoom'));
  if(!embedded&&!launcher){
    go.append('Commands');create('kbd',go,'',navigator.platform.includes('Mac')?'⌘ K':'Ctrl K');parent.prepend(go);
  }
  const dialog=create('dialog',root,'i-finder ink-palette');
  dialog.setAttribute('aria-label','Ink commands');
  const bar=create('div',dialog,'i-find-bar');bar.append(inkIcon('zoom'));
  const query=create('input',bar,'');query.type='search';query.placeholder='Search commands…';query.autocomplete='off';
  query.setAttribute('aria-label','Search commands');
  const close=create('button',bar,'','Esc');close.onclick=()=>dialog.close();
  const list=create('div',dialog,'i-find-list');
  const empty=create('p',dialog,'i-empty','No matching command. Try “theme”.');
  const guide=create('div',dialog,'ink-command-guide','↑ ↓  Navigate     ·     Enter  Choose     ·     Esc  Close');
  guide.setAttribute('aria-hidden','true');
  let entries=[];
  function filter(){
    const words=query.value.trim().toLowerCase().split(/\s+/);
    for(const {item,index} of entries)item.hidden=!words.every(word=>index.includes(word));
    empty.hidden=entries.some(e=>!e.item.hidden);
    list.scrollTop=0;
  }
  function open(){
    if(dialog.open){dialog.close();return;}
    if(document.querySelector('dialog:modal'))return;
    list.replaceChildren();query.value='';
    const rows=commands();
    for(const [value,[label]] of Object.entries(inkScenes)){
      rows.push(['color','Theme · '+label,'scene appearance '+value,()=>inkSet(root,'mpInkScene',value)]);
    }
    rows.push(['motion',root.hasAttribute('data-ink-quiet')?'Enable ambient motion':'Disable ambient motion','background animation leaves',()=>inkSet(root,'mpInkQuiet',!root.hasAttribute('data-ink-quiet'))]);
    entries=rows.map(([glyph,label,hints,run])=>{
      const item=create('button',list,'i-result',label);
      item.prepend(inkIcon(glyph));item.append(inkIcon('right'));
      const invoke=()=>{dialog.close();run();};
      item.onclick=e=>{if(e.isTrusted)invoke();};
      return {item,index:(label+' '+hints).toLowerCase(),invoke};
    });
    filter();dialog.showModal();query.focus();
  }
  go.onclick=e=>{if(e.isTrusted)open();};
  dialog.onclick=e=>{if(e.target===dialog)dialog.close();};
  dialog.onkeydown=e=>{
    e.stopPropagation();
    if(!e.isTrusted||e.isComposing)return;
    if(e.key==='Escape'){e.preventDefault();dialog.close();return;}
    const visible=entries.filter(r=>!r.item.hidden);
    if(!visible.length)return;
    const i=visible.findIndex(r=>r.item===document.activeElement);
    if(e.key==='Enter'&&document.activeElement===query){e.preventDefault();visible[0].invoke();}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault();
      const n=e.key==='ArrowDown'?i+1:i<0?visible.length-1:i-1;
      (visible[n]?.item||query).focus();
    }
  };
  query.oninput=filter;
  const key=e=>{
    if(!e.isTrusted||e.isComposing||e.repeat||e.defaultPrevented||e.key?.toLowerCase()!=='k')return;
    const local=(e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey;
    if(embedded){
      if(root.hidden||!root.isConnected||!root.getClientRects().length)return;
      if(!(e.altKey&&e.shiftKey&&!e.ctrlKey&&!e.metaKey)&&!(local&&root.contains(e.target)))return;
    }else if(!local)return;
    e.preventDefault();e.stopPropagation();open();
  };
  document.addEventListener('keydown',key,true);
  const stop=e=>e.stopPropagation();
  for(const event of ['mousedown','pointerdown','touchstart'])go.addEventListener(event,stop);
  return ()=>{document.removeEventListener('keydown',key,true);dialog.close();go.remove();dialog.remove();};
}

// Local, dismissible help. Never send status text off the page.
function inkAssist(parent,source){
  const box=document.createElement('aside'),copy=document.createElement('span'),close=document.createElement('button');
  box.className='ink-assist';box.hidden=true;box.setAttribute('role','note');
  close.type='button';close.title='Dismiss this tip';close.setAttribute('aria-label',close.title);
  close.append(inkIcon('close'));box.append(inkIcon('help'),copy,close);parent.append(box);
  const rules=[
    [/429|rate limit|too many requests/i,'Gemini is limiting requests. Keep your checkpoints and resume after traffic eases.'],
    [/503|overloaded|temporarily unavailable/i,'The service is busy. Retry later or select another available model.'],
    [/vault.*lock|unlock.*vault|no (?:saved |available |gemini |api )*keys?|add.*api key|invalid api key/i,'Check API keys in Control center. Unlock the vault if you use one.'],
    [/no (?:eligible |visible |translatable )*(?:images|panels|pages)|no chapter found/i,'Scroll to load the chapter, then try Viewport only under Tools.'],
    [/no (?:playing |active )?video|start playback|no audio|silent audio/i,'Play the video in this tab and check its audio before starting subtitles.'],
    [/no (?:native |timed )?(?:track|captions|subtitles)|track unavailable/i,'Turn on the player’s captions or use Live with tab audio.'],
    [/permission denied|access to (?:the )?site|cannot access contents/i,'Check site access for this tab in your browser’s extension settings.'],
    [/unsupported (?:file|format)|invalid (?:cbz|archive)|select (?:a )?file/i,'Open a supported image or a CBZ containing image pages in Local reader.']
  ];
  const dismissed=new Set();
  let current;
  const update=()=>{
    const text=source.textContent.slice(-480);
    current=rules.find(([test])=>test.test(text));
    if(current&&!dismissed.has(current)){
      copy.textContent=current[1];box.hidden=false;
    }else box.hidden=true;
  };
  close.onclick=()=>{dismissed.add(current);box.hidden=true;};
  const observer=new MutationObserver(update);
  observer.observe(source,{subtree:true,childList:true,characterData:true});update();
  return ()=>{observer.disconnect();box.remove();};
}
