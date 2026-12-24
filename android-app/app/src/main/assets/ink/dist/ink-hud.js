(()=>{if(globalThis.__mpInk)return;
function inkIcon(name){
  const strokes={
    focus:'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4M5 12h14',
    help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2.3c-1.4 1-2 1.5-2 3M12 17h.1',
    play:'M7 4 20 12 7 20Z',
    next:'M4 12h16m-7-7 7 7-7 7',
    motion:'M3 7h9a2 2 0 1 0-2-2M2 12h17a2 2 0 1 0-2-2M4 17h9a2 2 0 1 1-2 2',
    flask:'M9 3h6M10 3v6L4 19q-1 2 2 2h12q3 0 2-2L14 9V3M8 14h8',
    chevron:'m6 9 6 6 6-6',
    globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M2 12h20 M12 2c-6 5-6 15 0 20 6-5 6-15 0-20',
    zoom:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6',
    pulse:'M2 12h5l3-8 4 16 3-8h5',
    check:'m5 12 4 4L19 6',
    panels:'M3 3h18v18H3zM3 10h18M12 10v11',
    data:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0M4 6v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
    light:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
    dark:'M20.8 14a9 9 0 0 1-10.9-11A9.1 9.1 0 1 0 20.8 14Z',
    system:'M4 4h16q2 0 2 2v9q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM12 17v4m-4 0h8',
    book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
    cc:'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM10 10a2.6 2.6 0 1 0 0 4m8-4a2.6 2.6 0 1 0 0 4',
    right:'m9 6 6 6-6 6',out:'M6 18 18 6M6 6h12v12',
    spark:'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9ZM19 2v6m-3-3h6',
    archive:'M3 4h18v4H3zM5 8v12h14V8m-9 5h4',
    layers:'m12 3 10 5-10 5L2 8zM2 12l10 5 10-5M2 16l10 5 10-5',
    chip:'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3m4 4h3m-3 6h3M9 19v3m6-3v3M2 9h3m-3 6h3',
    settings:'M9.5 3h5l.7 2.3 2 .9 2.3-.7 2.3 4-1.7 1.8v2l1.6 1.7-2.4 4-2.3-.8-1.9 1-.6 2h-5l-.7-2-2-1-2.2.8-2.4-4L4 13.3v-2L2.2 9.5l2.3-4 2.3.7 2-.9zM15.4 12a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 1 1 6.8 0',
    tools:'M3 4h7v7H3zM14 4h7v7h-7zM3 15h7v6H3zM14 15h7v6h-7z',
    list:'M9 6h12M9 12h12M9 18h12M3 6h1m-1 6h1m-1 6h1',
    key:'M13 6a5 5 0 1 1 4 7l-2-1-9 9H3v-4l9-9Z M17 7h.1',
    tag:'M5 3h14v18l-7-5-7 5z',clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',
    pen:'m4 16 13-13 4 4-13 13-5 1ZM14 6l4 4',
    color:'M12 2a10 10 0 0 0 0 20c6 0-1-7 5-7 8 0 6-13-5-13ZM7 10h.3M10 6h.3m4 1h.3m3 4h.3',
    stop:'M6 6h12v12H6Z',down:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    minus:'M5 12h14',close:'M5 5l14 14M5 19 19 5',
    lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3m-4 5v2'
  };
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.75,'stroke-linecap':'round','stroke-linejoin':'round',width:18,height:18,'aria-hidden':true}))svg.setAttribute(k,v);
  path.setAttribute('d',strokes[name]||strokes.book);
  svg.append(path);return svg;
}

// Shared by the launcher, extension pages and isolated content script.
// Resolve System per window and only change the Ink surface.
function inkAppearance(root,parent,embedded=false){
  const modes=['system','light','dark'];
  const media=matchMedia('(prefers-color-scheme: dark)');
  const box=document.createElement('div'),trigger=document.createElement('button');
  const menu=document.createElement('div'),events=new AbortController();
  const finish=inkFinish(root,embedded);
  const look=inkLook(root,embedded);
  const label=value=>value[0].toUpperCase()+value.slice(1);
  box.className='ink-appearance';
  trigger.type='button';trigger.className='ink-theme-trigger';
  trigger.setAttribute('aria-haspopup','menu');
  trigger.setAttribute('aria-expanded','false');
  menu.className='ink-theme-menu';menu.popover='auto';
  menu.setAttribute('role','menu');menu.setAttribute('aria-label','Appearance');
  const heading=document.createElement('div');
  heading.textContent='Appearance';heading.className='ink-theme-title';menu.append(heading);
  const choices=modes.map(value=>{
    const item=document.createElement('button');
    item.type='button';item.className='ink-theme-choice';item.dataset.mode=value;
    item.setAttribute('role','menuitemradio');item.tabIndex=-1;
    item.append(inkIcon(value),label(value),inkIcon('check'));
    item.onclick=e=>{if(e.isTrusted){close();save(value);}};
    menu.append(item);
    return item;
  });
  box.append(trigger,menu);parent.prepend(box);
  let mode='system',disposed=false,latest=0,motionChanged=false;
  function motion(still){
    if(!disposed)root.toggleAttribute('data-ink-still',still);
  }
  function render(value){
    if(disposed)return;
    mode=modes.includes(value)?value:'system';
    root.dataset.inkMode=mode;
    root.dataset.inkScheme=mode==='system'?(media.matches?'dark':'light'):mode;
    trigger.title='Ink appearance · '+label(mode);
    trigger.setAttribute('aria-label',trigger.title);
    const title=document.createElement('span');title.textContent=label(mode);
    trigger.replaceChildren(inkIcon(mode),title,inkIcon('chevron'));
    for(const item of choices)item.setAttribute('aria-checked',String(item.dataset.mode===mode));
    finish.sync();
  }
  const open=()=>menu.matches(':popover-open');
  function place(){
    if(!open())return;
    const b=trigger.getBoundingClientRect(),margin=8;
    const left=Math.min(innerWidth-menu.offsetWidth-margin,b.right-menu.offsetWidth);
    const above=b.top-margin,below=innerHeight-b.bottom-margin;
    const flip=below<menu.offsetHeight+6&&above>below;
    const y=flip?b.top-6-menu.offsetHeight:b.bottom+6;
    menu.style.left=Math.max(margin,left)+'px';
    menu.style.top=Math.max(margin,Math.min(y,innerHeight-menu.offsetHeight-margin))+'px';
  }
  function show(index=modes.indexOf(mode)){
    if(!open())menu.showPopover();
    trigger.setAttribute('aria-expanded','true');
    place();choices[index].focus({preventScroll:true});
    const active=choices[index];
    if(active.offsetTop<menu.scrollTop)menu.scrollTop=active.offsetTop;
    if(active.offsetTop+active.offsetHeight>menu.scrollTop+menu.clientHeight)
      menu.scrollTop=active.offsetTop+active.offsetHeight-menu.clientHeight;
  }
  function close(){
    if(open())menu.hidePopover();
    trigger.setAttribute('aria-expanded','false');
    trigger.focus({preventScroll:true});
  }
  menu.onbeforetoggle=e=>trigger.setAttribute('aria-expanded',String(e.newState==='open'));
  trigger.popoverTargetElement=menu;
  trigger.onclick=e=>{e.preventDefault();if(e.isTrusted)open()?close():show();};
  box.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
    e.stopPropagation();
    const i=choices.indexOf(e.target);
    if(e.key==='Escape'&&open())close();
    else if(e.key==='ArrowDown')show(i<0?0:(i+1)%choices.length);
    else if(e.key==='ArrowUp')show(i<0?choices.length-1:(i+choices.length-1)%choices.length);
    else if(e.key==='Home')show(0);
    else if(e.key==='End')show(choices.length-1);
    else{
      if(e.key==='Tab'&&open())close();
      return;
    }
    e.preventDefault();
  });
  window.addEventListener('resize',place,{signal:events.signal});
  document.addEventListener('scroll',place,{capture:true,passive:true,signal:events.signal});
  function changed(changes,area){
    if(area==='local')for(const key of look.keys)if(changes[key])look.set(key,changes[key].newValue);
    if(area==='local'&&changes.mpInkMotion){
      motionChanged=true;motion(changes.mpInkMotion.newValue==='reduced');
    }
    if(area==='local'&&changes.mpInkTheme){
      latest++;
      render(changes.mpInkTheme.newValue);
    }
  }
  function receive(message,sender){
    if(sender.id===chrome.runtime.id&&message?.action==='inkThemeChanged'){
      for(const key of look.keys)if(key in message)look.set(key,message[key]);
      if('still' in message){motionChanged=true;motion(message.still);}
      if('mode' in message){latest++;render(message.mode);}
    }
  }
  function sync(){render(mode);}
  async function save(value){
    if(value===mode)return;
    const old=mode,revision=++latest;
    render(value);
    try{
      if(embedded){
        const saved=await chrome.runtime.sendMessage({action:'saveInkTheme',mode});
        if(!saved?.success)throw Error('Could not save Ink appearance');
      }else await chrome.storage.local.set({mpInkTheme:mode});
    }
    catch{if(revision===latest)render(old);}
  };
  // The HUD header also acts as a drag handle.
  for(const event of ['pointerdown','mousedown','touchstart'])box.addEventListener(event,e=>e.stopPropagation());
  media.addEventListener('change',sync);
  if(embedded)chrome.runtime.onMessage.addListener(receive);
  else chrome.storage.onChanged.addListener(changed);
  sync();
  const initial=embedded?chrome.runtime.sendMessage({action:'readInkTheme'}):chrome.storage.local.get(['mpInkTheme','mpInkMotion',...look.keys]);
  initial.then(s=>{
    for(const key of look.keys)look.set(key,s?.[key],true);
    if(!latest)render(s?.mpInkTheme);
    if(!motionChanged)motion(s?.mpInkMotion==='reduced');
  }).catch(()=>{});
  return ()=>{
    disposed=true;events.abort();finish.destroy();look.destroy();
    media.removeEventListener('change',sync);
    if(embedded)chrome.runtime.onMessage.removeListener(receive);
    else chrome.storage.onChanged.removeListener(changed);
    delete root.dataset.inkScheme;delete root.dataset.inkMode;root.removeAttribute('data-ink-still');
    box.remove();
  };
}

async function inkNeedsPack(){
  if(!chrome.runtime.getManifest().version_name?.includes('Lite'))return false;
  return fetch(chrome.runtime.getURL('vendor/gpu18/whisper-small/config.json')).then(r=>!r.ok,()=>true);
}

// Static SVG cursors keep native hit testing, including browser zoom and dragging.
function inkCursors(dark){
  const rim=dark?'#111622':'#fff',fill=dark?'#fff4e8':'#181e2b';
  const tip=dark?'#ff946c':'#dc4826';
  const nib='M3 2 22 14 13.4 15.2 7.2 22Z';
  function cursor(path,accent,keyword){
    const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="26" height="27" viewBox="0 0 26 27">
      <path d="${path}" transform="translate(.3 1)" stroke="#121522" stroke-width="2.6" opacity=".35" stroke-linejoin="round"/>
      <path d="${path}" fill="${accent?tip:fill}" stroke="${rim}" stroke-width="1.7" stroke-linejoin="round"/>
      <path d="m5.8 5.3 5.2 6.1" stroke="${accent?'white':tip}" stroke-width="1.5"/>
      <circle cx="11.4" cy="11.9" r="1.95" fill="${accent?'white':tip}"/>
      ${accent?'<path d="m10.8 22.3 4.2-4.7 6.2-.9" fill="none" stroke="'+fill+'" stroke-linecap="round" stroke-width="2"/>':''}
    </svg>`;
    return 'url("data:image/svg+xml,'+encodeURIComponent(svg)+'") 3 2, '+keyword;
  }
  return {arrow:cursor(nib,false,'default'),action:cursor(nib,true,'pointer')};
}

// The subtitle line deliberately lets clicks pass through to the player.
// Only mark the element beneath it while the pointer is inside the caption.
function inkCaptionPointer(hud){
  const fine=matchMedia('(any-pointer:fine) and (forced-colors:none)');
  let stop,line,original,hover,watch,action,last,frame;
  function clear(){
    hover?.removeAttribute('data-mp-ink-caption-hover');
    hover=null;
  }
  function paint(){
    frame=0;
    if(!line?.isConnected||!last||line.hidden||!line.textContent||!line.getRootNode().host.matches(':popover-open'))return clear();
    const r=line.getBoundingClientRect(),{x,y,target}=last;
    if(x<r.left||x>=r.right||y<r.top||y>=r.bottom||target===stop.getRootNode().host||hud.contains(target))return clear();
    if(target!==hover){
      clear();hover=target;
      hover.setAttribute('data-mp-ink-caption-hover','');
    }
  }
  function update(){if(!frame)frame=requestAnimationFrame(paint);}
  function move(e){
    if(!e.isTrusted||e.pointerType==='touch'||!(e.target instanceof Element))return;
    last={x:e.clientX,y:e.clientY,target:e.target};
    update();
  }
  function leave(){last=null;clear();}
  function detach(){
    if(stop)stop.style.cursor=original;
    watch?.disconnect();watch=stop=line=null;
    window.removeEventListener('pointermove',move,true);
    window.removeEventListener('pointerout',leave,true);
    window.removeEventListener('blur',leave);
    cancelAnimationFrame(frame);frame=0;leave();
  }
  function scan(){
    if(!hud.isConnected||!fine.matches)return detach();
    if(stop?.isConnected)return;
    detach();
    for(const host of document.documentElement.children){
      if(!host.matches('div[popover=manual]')||host.style.zIndex!=='2147483647'||host.style.pointerEvents!=='none')continue;
      const shadow=chrome.dom?.openOrClosedShadowRoot(host);
      if(shadow?.firstElementChild?.dir!=='auto')continue;
      const button=shadow.querySelector('button');
      if(!button||!/^● .* · Stop(?: subtitles)?$/.test(button.textContent))continue;
      line=shadow.firstElementChild;stop=button;original=stop.style.cursor;
      stop.style.cursor=action;
      watch=new MutationObserver(update);
      watch.observe(line,{childList:true,attributes:true,characterData:true,subtree:true});
      window.addEventListener('pointermove',move,{capture:true,passive:true});
      window.addEventListener('pointerout',leave,true);
      window.addEventListener('blur',leave);
      break;
    }
  }
  const observer=new MutationObserver(scan);
  observer.observe(document.documentElement,{childList:true});
  fine.addEventListener('change',scan);
  return {
    sync(cursors){action=cursors.action;if(stop)stop.style.cursor=action;else scan();},
    destroy(){observer.disconnect();fine.removeEventListener('change',scan);detach();}
  };
}

function inkFinish(root,embedded){
  const sheet=document.createElement('style');
  const scope=embedded?'#gemini-manga-hud#gemini-manga-hud#gemini-manga-hud[data-ink]':
    root.classList.contains('ink')?'body.ink[data-ink-scheme]':'body[data-ink-page][data-ink-scheme]';
  const captions=embedded?inkCaptionPointer(root):null;
  const css=inkFinishCSS.replaceAll('@surface',scope);
  let scheme;
  (embedded?root:document.head).append(sheet);
  return {
    sync(){
      if(scheme===root.dataset.inkScheme)return;
      scheme=root.dataset.inkScheme;
      const cursors=inkCursors(scheme==='dark');
      sheet.textContent=css+`
        @media (any-pointer:fine) and (forced-colors:none){
          ${scope}{--mp-nib:${cursors.arrow};--mp-pen:${cursors.action};cursor:var(--mp-nib)!important}
          ${embedded?`
          :is(img,canvas)[data-translated=true],.gemini-translation-overlay:not(.manga-edit-mode),[data-mp-ink-caption-hover]{cursor:${cursors.arrow}!important}
          .gemini-bubble-toolbar button:not(:disabled){cursor:${cursors.action}!important}
          `:''}
        }`;
      captions?.sync(cursors);
    },
    destroy(){sheet.remove();captions?.destroy();}
  };
}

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

const inkFinishCSS="/* Shared controls. @surface resolves to the active extension surface only. */\n@surface{\n  --im-bg:#fff;--im-line:#dce0e7;--im-hover:#f2f4f7;--im-wash:#fff0e9;\n  --im-text:#191f2d;--im-hint:#60697a;--im-active:#b43518;\n  --im-shadow:0 12px 36px #121b3021,0 2px 5px #1115200c;\n}\n@surface[data-ink-scheme=dark]{\n  --im-bg:#202631;--im-line:#404959;--im-hover:#2b3341;--im-wash:#432e29;\n  --im-text:#f7f8fc;--im-hint:#b5bfd1;--im-active:#ffa083;\n  --im-shadow:0 16px 44px #04060d66,0 2px 6px #03071636;\n}\n@surface .ink-appearance button:is(.ink-theme-trigger,.ink-theme-choice){\n  display:flex!important;align-items:center!important;justify-content:center!important;gap:9px!important;\n  padding:8px 11px!important;width:auto!important;min-height:36px!important;\n  margin:0!important;border:1px solid var(--im-line)!important;border-radius:10px!important;\n  background:var(--im-bg)!important;color:var(--im-text)!important;box-shadow:0 1px 2px #15182a08!important;\n  font:600 13px/1.35 'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif!important;\n  letter-spacing:0!important;white-space:nowrap!important;box-sizing:border-box!important;\n}\n@surface .ink-appearance button svg{width:17px!important;height:17px!important;flex:none;pointer-events:none}\n@surface .ink-appearance button.ink-theme-trigger svg:last-child{width:14px!important;transition:transform .16s ease}\n@surface .ink-appearance button.ink-theme-trigger[aria-expanded=true] svg:last-child{transform:rotate(180deg)}\n@surface .ink-appearance button.ink-theme-trigger span{text-align:left;min-width:45px}\n@surface .ink-appearance button.ink-theme-trigger:is(:hover,[aria-expanded=true]){\n  border-color:var(--im-hint)!important;background:var(--im-hover)!important;\n}\n@surface .ink-appearance button:is(.ink-theme-trigger,.ink-theme-choice):focus-visible{\n  outline:2px solid var(--im-active)!important;outline-offset:2px!important;\n}\n@surface .ink-theme-menu{\n  position:fixed!important;inset:auto;margin:0!important;padding:6px!important;\n  width:min(202px,calc(100vw - 16px))!important;max-width:none!important;\n  height:auto!important;max-height:calc(100dvh - 16px)!important;overflow:auto!important;\n  border:1px solid var(--im-line)!important;border-radius:15px!important;\n  background:var(--im-bg)!important;box-shadow:var(--im-shadow)!important;\n  color:var(--im-text)!important;box-sizing:border-box!important;overscroll-behavior:contain;\n  text-align:left!important;direction:ltr!important;scrollbar-width:thin;\n}\n@surface .ink-theme-menu:not(:popover-open){display:none!important}\n@surface .ink-theme-menu:popover-open{display:grid!important;gap:2px!important}\n@surface .ink-theme-menu .ink-theme-title{\n  font:600 12px/1.4 'Segoe UI',system-ui,sans-serif!important;\n  padding:5px 10px 6px!important;color:var(--im-hint)!important;\n}\n@surface .ink-appearance .ink-theme-menu button.ink-theme-choice{\n  justify-content:flex-start!important;width:100%!important;gap:11px!important;\n  min-height:39px!important;border:0!important;border-radius:9px!important;\n  box-shadow:none!important;background:transparent!important;\n}\n@surface .ink-theme-menu .ink-theme-choice svg:last-child{margin-left:auto!important;visibility:hidden;stroke-width:2.4}\n@surface .ink-appearance .ink-theme-menu button.ink-theme-choice:is(:hover,:focus-visible){background:var(--im-hover)!important;outline-offset:-2px!important}\n@surface .ink-appearance .ink-theme-menu button.ink-theme-choice[aria-checked=true]{\n  background:var(--im-wash)!important;color:var(--im-active)!important;\n}\n@surface .ink-theme-menu .ink-theme-choice[aria-checked=true] svg:last-child{visibility:visible}\n@surface .mast .ink-appearance button.ink-theme-trigger{\n  background:#121b2bcd!important;border-color:#ffffff42!important;color:white!important;\n  gap:5px!important;min-height:32px!important;padding:6px 9px!important;border-radius:18px!important;\n}\n@surface .mast .ink-appearance button.ink-theme-trigger:hover{background:#151c28!important}\n@surface :is(.mast,#hud-header) button.ink-theme-trigger span,\n@surface #hud-header button.ink-theme-trigger svg:last-child{display:none!important}\n@surface #hud-header .ink-appearance button.ink-theme-trigger{\n  width:29px!important;height:29px!important;min-height:0!important;padding:5px!important;\n  border:none!important;box-shadow:none!important;background:transparent!important;color:var(--muted)!important;\n}\n@media(max-width:760px){\n  @surface .i-links .ink-appearance button.ink-theme-trigger span{display:none!important}\n  @surface .i-links .ink-appearance button.ink-theme-trigger{gap:4px!important;padding:8px!important}\n}\n@media(pointer:coarse){\n  @surface .ink-theme-menu button.ink-theme-choice{min-height:45px!important}\n}\n@media(prefers-reduced-motion:reduce){\n  @surface .ink-appearance *{transition:none!important}\n}\n/* Preserve native change events, typeahead and accessibility for engine selects. */\n@supports (appearance:base-select){\n  @surface select:not([multiple],[size],#theme-preview *),\n  @surface select:not([multiple],[size],#theme-preview *)::picker(select){appearance:base-select!important}\n  @surface select:not([multiple],[size],#theme-preview *){\n    justify-content:space-between!important;min-width:0!important;max-width:100%!important;align-items:center!important;gap:4px!important;\n    white-space:nowrap!important;text-overflow:ellipsis!important;overflow:hidden!important;\n  }\n  @surface select:not([multiple],[size],[hidden],#theme-preview *){display:inline-flex}\n  @surface[data-ink] select:not([multiple],[size],[hidden],[style*=\"display: none\"]){display:flex!important}\n  @surface select:not([multiple],[size],#theme-preview *)::picker-icon{\n    content:'';width:6px;height:6px;border:solid currentColor;border-width:0 1.6px 1.6px 0;\n    flex:none;transform:translateY(-2px) rotate(45deg);margin-inline:6px 4px;opacity:.8;\n  }\n  @surface select:not([multiple],[size],#theme-preview *)::picker(select){\n    background:var(--im-bg)!important;color:var(--im-text)!important;border:1px solid var(--im-line)!important;\n    border-radius:13px!important;padding:5px!important;box-shadow:var(--im-shadow)!important;\n    margin-block:5px;max-height:min(336px,70dvh);max-width:calc(100vw - 16px);min-width:min(170px,95vw);\n    overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;\n  }\n  @surface select:not([multiple],[size],#theme-preview *) option{\n    padding:9px 11px!important;min-height:36px!important;border-radius:8px!important;\n    font:500 13px/1.4 'Segoe UI',system-ui,sans-serif!important;text-align:start!important;\n    background:transparent!important;color:var(--im-text)!important;white-space:normal!important;\n    overflow-wrap:anywhere!important;gap:8px!important;align-items:center!important;\n  }\n  @surface select:not([multiple],[size],#theme-preview *) option::checkmark{order:2;margin-inline-start:auto}\n  @surface select:not([multiple],[size],#theme-preview *) option:is(:hover,:focus-visible){background:var(--im-hover)!important}\n  @surface select:not([multiple],[size],#theme-preview *) option:checked{background:var(--im-wash)!important;color:var(--im-active)!important;font-weight:650!important}\n  @surface select:not([multiple],[size],#theme-preview *) option:disabled{opacity:.6!important}\n}\n@media (any-pointer:fine) and (forced-colors:none){\n  @surface :is(button,a[href],summary,select,option,[role=button],input:is([type=checkbox],[type=radio],[type=range],[type=color],[type=file]),label:has(input[type=checkbox])):not(:disabled,[aria-disabled=true]),\n  @surface input::file-selector-button{cursor:var(--mp-pen)!important}\n  @surface :is(button,select,option,input):disabled{cursor:not-allowed!important}\n  @surface :is(textarea,input:is([type=text],[type=search],[type=password],[type=number]),[contenteditable=true]):not(:disabled){cursor:text!important}\n}\n\n@media(prefers-reduced-motion:no-preference){\n  @surface:not([data-ink-still]) .ink-theme-menu:popover-open{\n    transform-origin:top right;transition:opacity .14s,scale .16s cubic-bezier(.2,.85,.3,1);\n    @starting-style{opacity:0;scale:.97}\n  }\n  @surface:not([data-ink-still]) .ink-nav button svg{transition:translate .15s ease}\n  @surface:not([data-ink-still]) .ink-nav button:hover svg{translate:0 -2px}\n}\n@surface[data-ink-still] :is(button,svg,a,summary,span,.engine,.ink-theme-menu),\n@surface[data-ink-still] summary:after{transition:none!important}\n@media(prefers-reduced-motion:reduce){\n  @surface :is(button,svg,a,summary,span),@surface summary:after{transition:none!important}\n}\n\n/* Scene tokens affect Ink chrome only. Keep semantic progress/error colors. */\n@surface[data-ink-season=spring]{--wash:#e05089;--pigment:#ab285a;--night:#ff9dc5;--flare:#fb8fb7;--night-text:#3e0920}\n@surface[data-ink-season=summer]{--wash:#0c957b;--pigment:#00705d;--night:#6be0cf;--flare:#48cdb9;--night-text:#062824}\n@surface[data-ink-season=autumn]{--wash:#e04b21;--pigment:#b83916;--night:#ff9b65;--flare:#fa8251;--night-text:#371509}\n@surface[data-ink-season=winter]{--wash:#4584ce;--pigment:#285b9e;--night:#98ceff;--flare:#90bffd;--night-text:#092143}\n@surface[data-ink-season=city]{--wash:#7564da;--pigment:#5743bb;--night:#bcb0ff;--flare:#ac9bff;--night-text:#1f1551}\n@surface[data-ink-season=ink]{--wash:#657183;--pigment:#303743;--night:#e6e9ee;--flare:#c3ccd6;--night-text:#1d2025}\n@surface[data-ink-scene]:not([data-ink-scene=classic]){\n  --red:var(--pigment);--hot:var(--red);--on-red:white;--red-hover:color-mix(in srgb,var(--red),black 20%);\n  --paper:color-mix(in srgb,var(--wash) 5%,#fafbfc);--foot:color-mix(in srgb,var(--wash) 5%,white);\n  --tint:color-mix(in srgb,var(--wash) 12%,white);--accent-wash:var(--tint);\n  --hover:color-mix(in srgb,var(--wash) 8%,#f6f7fa);--im-active:var(--red);--im-wash:var(--tint);\n  --bg:var(--paper);--selected:var(--red);--selected-text:var(--on-red);--soft:var(--hover)\n}\n@surface[data-ink-scheme=dark][data-ink-scene]:not([data-ink-scene=classic]){\n  --red:var(--night);--on-red:var(--night-text);\n  --paper:color-mix(in srgb,var(--wash) 6%,#10131a);--foot:color-mix(in srgb,var(--wash) 8%,#171b24);\n  --card:var(--foot);--surface:var(--foot);--pane:var(--foot);\n  --hover:color-mix(in srgb,var(--wash) 15%,#202431);--tint:color-mix(in srgb,var(--wash) 22%,#1b1d25)\n}\n@surface[data-ink-scene]:not([data-ink-scene=classic]) :is(#ctrl-start-btn,#mp-live,#arc-start,.ink-mark){\n  background:linear-gradient(120deg,var(--red),color-mix(in srgb,var(--red) 89%,var(--flare)))!important;color:var(--on-red)!important\n}\n@surface[data-ink-scene]:not([data-ink-scene=classic]) .ink-banner .cover{filter:grayscale(1)}\n@surface[data-ink-scene]:not([data-ink-scene=classic]) .ink-banner:before{\n  background:linear-gradient(90deg,#121621fa 0%,#121621ce 28%,color-mix(in srgb,var(--wash) 57%,transparent))!important\n}\n@surface[data-ink-scene]:not([data-ink-scene=classic]) .i-hero{\n  background-image:linear-gradient(95deg,#131927 9%,#171d2ae8 38%,color-mix(in srgb,var(--wash) 55%,transparent)),url('../icons/skyline.jpg')!important\n}\n@surface[data-ink-scene]:not([data-ink-scene=classic]) .i-hero :is(span,svg){color:var(--flare)!important}\n@surface[data-ink-scene]:not([data-ink-scene=classic]) .i-hero span:before{background:var(--flare)}\n@surface[data-ink-scene=mono] :is(.i-hero,.ink-banner,.i-identity img){filter:grayscale(1)}\n@surface :is(.i-hero,#hud-header,header){position:relative!important;isolation:isolate}\n@surface .ink-air{position:absolute!important;inset:0!important;overflow:hidden!important;pointer-events:none!important;border-radius:inherit;z-index:-1}\n@surface header .ink-air,@surface #hud-header .ink-air{background:linear-gradient(112deg,transparent 20%,color-mix(in srgb,var(--wash) 8%,transparent))}\n@surface .ink-air i{position:absolute!important;top:-12px!important;left:57%;width:11px;height:8px;background:var(--flare);border-radius:90% 10% 85% 15%;opacity:0;pointer-events:none!important}\n@surface .ink-air i:nth-child(2){left:68%;--ia-delay:-6s;--ia-time:14s}\n@surface .ink-air i:nth-child(3){left:77%;--ia-delay:-9s;--ia-time:16s}\n@surface .ink-air i:nth-child(4){left:85%;--ia-delay:-2s;--ia-time:11s}\n@surface .ink-air i:nth-child(5){left:96%;--ia-delay:-13s;--ia-time:18s}\n@surface[data-ink-season=spring] .ink-air i{border-radius:70% 15% 65% 58%;background:#ffc0d6}\n@surface:is([data-ink-season=winter],[data-ink-season=city]) .ink-air i{width:4px;height:4px;border-radius:50%;background:var(--night);box-shadow:0 0 6px var(--flare)}\n@surface[data-ink-season=ink] .ink-air i{height:1px;width:30px}\n@surface header .ink-air i,@surface #hud-header .ink-air i{--ia-height:84px;--ia-opacity:.32;width:7px;height:5px;background:var(--red)}\n@keyframes mpInkAir{0%{opacity:0;transform:translate(2px,0) rotate(0deg)}26%{opacity:var(--ia-opacity,.72)}50%{transform:translate(-36px,calc(var(--ia-height,220px)*.45)) rotate(135deg)}70%{opacity:var(--ia-opacity,.72)}100%{opacity:0;transform:translate(-66px,var(--ia-height,220px)) rotate(285deg)}}\n@media(prefers-reduced-motion:no-preference){\n @surface:not([data-ink-still],[data-ink-quiet],[hidden]) .ink-air i{\n   animation:mpInkAir var(--ia-time,12s) linear var(--ia-delay,-4s) infinite!important\n }\n @surface[data-ink-sleep] .ink-air i{animation-play-state:paused!important}\n}\n@surface[data-ink-page] header .ink-air{display:block!important;left:12%;right:35%;background:none}\n@surface[data-ink-page] header .ink-air i{--ia-opacity:.27}\n@surface .ink-palette:not([open]),@surface .ink-palette [hidden],@surface .ink-assist[hidden]{display:none!important}\n@surface .ink-palette[open]{\n  position:fixed!important;inset:0!important;margin:auto!important;padding:0!important;width:min(460px,calc(100vw - 28px))!important;\n  height:fit-content!important;max-height:84dvh!important;overflow:hidden!important;background:var(--im-bg)!important;\n  display:flex!important;flex-direction:column!important;color:var(--im-text)!important;border:1px solid var(--im-line)!important;\n  box-shadow:0 20px 80px #0307174d!important;border-radius:17px!important;text-align:left!important\n}\n@surface .ink-palette::backdrop{background:#0b112058;backdrop-filter:none}\n@surface .ink-palette .i-find-bar{display:flex!important;align-items:center!important;gap:10px!important;flex:none!important;padding:13px 15px!important;border-bottom:1px solid var(--im-line)!important}\n@surface .ink-palette .i-find-bar input[type=search]{\n  padding:6px!important;margin:0!important;border:0!important;outline:none!important;box-shadow:none!important;flex:1!important;min-width:0!important;\n  background:none!important;font:500 15px/1.4 'Segoe UI',sans-serif!important;color:var(--im-text)!important\n}\n@surface .ink-palette .i-find-bar button{padding:5px 8px!important;border-radius:7px!important;background:var(--im-hover)!important;color:var(--im-text)!important}\n@surface .ink-palette .i-find-list{display:grid!important;gap:2px!important;overflow:auto!important;max-height:60dvh!important;padding:7px!important;overscroll-behavior:contain;scrollbar-width:thin}\n@surface .ink-palette .i-find-list button.i-result:not([hidden]){\n  display:flex!important;align-items:center!important;justify-content:start!important;gap:11px!important;min-height:40px!important;\n  width:100%!important;padding:10px 12px!important;margin:0!important;border:none!important;background:none!important;box-shadow:none!important;\n  border-radius:10px!important;color:var(--im-text)!important;text-align:left!important;white-space:normal!important;font:550 14px/1.45 'Segoe UI',sans-serif!important\n}\n@surface .ink-palette .i-find-list button.i-result:not([hidden]):is(:focus,:hover){color:var(--im-active)!important;background:var(--im-wash)!important;outline:none!important}\n@surface .ink-palette .i-result svg:last-child{margin-left:auto!important;width:14px!important}\n@surface .ink-palette .i-empty{padding:12px 18px!important}\n@surface .ink-assist:not([hidden]){display:flex!important;gap:8px!important;align-items:flex-start!important;padding:12px!important;background:var(--im-wash)!important;color:var(--im-active)!important;border-radius:12px!important;margin-top:8px!important}\n@surface .ink-assist span{color:var(--im-text)!important;font:500 13px/1.55 'Segoe UI',sans-serif!important}\n@surface .ink-assist button{background:transparent!important;border:0!important;padding:1px!important;flex:none!important;margin-left:auto!important;box-shadow:none!important}\n@surface .ink-assist svg{flex:none}\n@surface .mast .ink-find{position:absolute;right:80px;top:16px;width:34px;height:34px;border:1px solid #ffffff42;background:#121b2bcd;color:white;border-radius:100%}\n@surface .mast .ink-find:hover{background:#151c28}\n\n@surface .ink-palette .ink-command-guide{\n flex:none!important;border-top:1px solid var(--im-line)!important;\n font:500 12px/1.4 'Segoe UI',system-ui,sans-serif!important;color:var(--im-hint)!important;\n text-align:center!important;white-space:pre-wrap!important;padding:10px 6px!important;background:var(--im-hover)!important\n}\n@media(max-height:440px){@surface .ink-palette .ink-command-guide{display:none!important}}\n@media(forced-colors:active){@surface .ink-air{display:none!important}}\n\n@surface[data-ink-scene=midnight][data-ink-scheme=dark]{--paper:#000;--bg:#000;--pane:#101114;--surface:#101114}\n@media(prefers-reduced-motion:no-preference){@surface:not([data-ink-still]) button:active{scale:.975;transition:scale 90ms ease-out}}\n";

const inkCSS="/* Selectors are scoped by the build to the injected reader alone. */\n#gemini-manga-hud#gemini-manga-hud[data-ink]{\n  --ink:#21211e;--paper:#fcfaf6;--line:#dedad2;--red:#cd3517;--muted:#69675f;\n  --card:#fff;--hover:#f0ece6;--foot:#f5f2ed;--on-red:white;--danger:#aa301b;\n  --complete:#146442;--partial:#854e00;--failed:#af2333;--pending:#605f68;\n  background:var(--paper)!important;color:var(--ink)!important;backdrop-filter:none!important;\n  border:1px solid var(--line)!important;border-radius:17px!important;box-shadow:0 18px 56px #1f19142b,0 3px 12px #17141216!important;\n  padding:0!important;width:min(362px,calc(100vw - 24px));max-width:calc(100vw - 24px)!important;\n  min-width:min(314px,calc(100vw - 24px))!important;min-height:min(255px,90vh)!important;\n  max-height:calc(100dvh - 34px)!important;resize:both!important;box-sizing:border-box!important;\n  text-align:left!important;direction:ltr!important;color-scheme:light!important;isolation:isolate;\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink]:not([hidden]){display:flex!important;flex-direction:column!important;gap:0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink][hidden],#gemini-manga-hud#gemini-manga-hud[data-ink] [hidden],#gemini-manga-hud#gemini-manga-hud[data-ink]>#hud-main-panel,#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header>div:first-child,#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-tools-btn,#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-settings-btn,#gemini-manga-hud#gemini-manga-hud[data-ink] #studio-symbol,#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-lang-badge{display:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink], #gemini-manga-hud#gemini-manga-hud[data-ink] *:not(svg,path){\n  font:normal 13px/1.45 'Segoe UI',system-ui,sans-serif!important;\n  box-sizing:border-box!important;letter-spacing:normal!important;text-shadow:none!important;text-transform:none!important;\n  color:var(--ink)!important;animation:none!important;\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(svg,path){flex:none;fill:none;stroke:currentColor;pointer-events:none}\n#gemini-manga-hud#gemini-manga-hud[data-ink] button,#gemini-manga-hud#gemini-manga-hud[data-ink] input,#gemini-manga-hud#gemini-manga-hud[data-ink] textarea,#gemini-manga-hud#gemini-manga-hud[data-ink] select{margin:0!important;min-width:0!important;max-width:100%!important;height:auto!important;outline-offset:2px!important;box-shadow:none!important;transform:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] button{display:inline-flex!important;align-items:center!important;justify-content:center!important;gap:5px!important;padding:8px 10px!important;background:var(--card)!important;font-weight:600!important;font-size:12.5px!important;border:1px solid var(--line)!important;border-radius:8px!important;cursor:pointer!important;line-height:1.35!important;transition:background .14s,color .14s!important;white-space:normal!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] button:disabled{opacity:.48!important;cursor:default!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(button,summary):hover:not(:disabled){background:var(--hover)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :focus-visible{outline:2px solid var(--red)!important;outline-offset:1px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(label,summary){cursor:pointer!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(label,strong,b){font-weight:600!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(p,small,output,.ink-latest,#mp-live-status,#hud-key-indicator,#mp18-count,#mp17-count){color:var(--muted)!important;font-size:12px!important;line-height:1.5!important;overflow-wrap:anywhere}\n#gemini-manga-hud#gemini-manga-hud[data-ink] small{display:block!important;margin:3px 0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(textarea,select,input:not([type=checkbox],[type=range])){background:var(--card)!important;padding:9px!important;border:1px solid var(--line)!important;border-radius:8px!important;width:100%!important;min-height:37px!important;display:block!important;font-weight:500!important;margin:4px 0 0!important;text-align:left!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] select{appearance:auto!important;cursor:pointer!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] input[type=checkbox]{appearance:auto!important;accent-color:var(--red)!important;width:15px!important;height:15px!important;vertical-align:-2px!important;margin-right:5px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] input[type=range]{accent-color:var(--red)!important;vertical-align:middle}\n#gemini-manga-hud#gemini-manga-hud[data-ink] textarea{resize:vertical!important;min-height:67px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header{order:-1;cursor:grab!important;min-height:58px;flex:none!important;background:transparent!important;margin:0!important;padding:12px 15px!important;border:0!important;gap:8px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header>div:nth-child(2){margin-left:auto;gap:4px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header .mp-icon{width:29px!important;height:29px!important;padding:5px!important;border:0!important;background:transparent!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header .mp-icon:hover{background:var(--hover)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand{display:flex;gap:8px;align-items:center;order:-1}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand b{font-size:17px!important;font-weight:750!important;letter-spacing:-.6px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-mark{display:grid!important;place-items:center!important;background:var(--red);width:27px;height:27px;border-radius:7px;color:var(--on-red)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-version{padding:2px 6px;border-radius:5px;font-size:11px!important;font-weight:650!important;color:var(--muted)!important;background:var(--hover)}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-root{display:flex;flex-direction:column;min-height:0;flex:1}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav{display:flex;align-items:stretch;flex:none;border-bottom:1px solid var(--line);padding:0 10px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button{min-height:55px;flex:1;flex-direction:column;gap:4px!important;border-radius:0!important;border:0!important;border-bottom:2px solid transparent!important;background:none!important;color:var(--muted)!important;font-size:11.5px!important;padding:6px 3px 9px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button[aria-pressed=true]{color:var(--red)!important;border-bottom-color:var(--red)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body{min-height:0;flex:auto;overflow:auto!important;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:color-mix(in srgb,var(--muted) 50%,transparent) transparent;padding:16px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(.ink-pane,.ink-stack,#hud-tools-panel,#hud-settings-panel){display:flex!important;flex-direction:column!important;gap:10px;overflow:visible!important;padding:0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields{display:grid;grid-template-columns:1fr 1.55fr;gap:9px;margin-bottom:14px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields label{min-width:0}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink=subtitles] .ink-fields{grid-template-columns:1fr}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink=subtitles] .ink-fields label+label{display:none}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-actions{display:grid;grid-template-columns:1fr auto auto;gap:6px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-actions button{min-height:42px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(#ctrl-start-btn,#mp-live){background:var(--red)!important;border-color:var(--red)!important;color:var(--on-red)!important;font-size:13px!important;min-height:42px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(#ctrl-start-btn,#mp-live):hover:not(:disabled){background:color-mix(in srgb,var(--red) 87%,var(--ink))!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #ctrl-stop-btn:not(:disabled),#gemini-manga-hud#gemini-manga-hud[data-ink] #ctrl-clear-cache{color:var(--danger)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-edit{display:flex;gap:8px;margin-bottom:4px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-edit button{flex:1}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress>div:first-child{margin:0 0 2px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress>div:first-child>div:has(>#active-api-display){border:0!important;background:none!important;padding:0!important;gap:4px;flex-wrap:wrap}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress span{font-size:12px!important;color:var(--muted)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress>div:first-child>div:has(>#hud-progress-bar){border:none!important;background:var(--line)!important;box-shadow:none!important;height:5px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-progress-bar{background:var(--red)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(.panel-section,details){background:var(--card)!important;border:1px solid var(--line)!important;border-radius:10px!important;box-shadow:none!important;padding:12px!important;margin:0!important;overflow-wrap:anywhere}\n#gemini-manga-hud#gemini-manga-hud[data-ink] details>summary{display:list-item!important;list-style:revert!important;padding:10px 11px!important;margin:-12px!important;font-weight:600!important;border-radius:9px;background:var(--card)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] summary::marker{color:var(--red)!important;font-size:11px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] details[open]>summary{margin-bottom:10px!important;border-bottom:1px solid var(--line);border-radius:9px 9px 0 0}\n#gemini-manga-hud#gemini-manga-hud[data-ink] details[open]>:not(summary){margin-top:9px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-logs{max-height:215px!important;height:155px;min-height:100px;padding:7px!important;background:var(--foot)!important;border:0!important;border-radius:7px!important;overflow:auto!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-logs *{font:11.5px/1.5 Consolas,monospace!important;white-space:pre-wrap;overflow-wrap:anywhere}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-footer{border-top:1px solid var(--line);display:flex;align-items:center;justify-content:space-between;gap:10px;flex:none;background:var(--foot);padding:8px 14px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #studio-center{background:none!important;border:none!important;padding:5px 2px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #studio-center svg{width:14px!important;height:14px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-key-indicator{max-width:54%;text-align:right}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-controls{padding:0!important;border:none!important;background:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-controls>label{margin:10px 0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live{width:100%!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-status{margin:8px 0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-controls small{font-weight:400!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(#hud-tools-panel,#hud-settings-panel) .panel-section{display:flex!important;flex-direction:column!important;gap:8px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(#hud-tools-panel,#hud-settings-panel) .panel-section>div{margin:0!important;flex-wrap:wrap}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-settings-panel .panel-section>label{margin:1px 0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-settings-panel .preferences-options{display:grid!important;grid-template-columns:1fr 1fr!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink]#gemini-manga-hud .ink-pane[hidden],#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields[hidden],#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-root [hidden]{display:none!important}\n@media(prefers-reduced-motion:reduce){#gemini-manga-hud#gemini-manga-hud[data-ink] *{transition:none!important}}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #studio-search{display:block!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button[aria-pressed=true]:hover{background:var(--hover)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-stack #hud-logs{display:block!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-root :is(.ink-latest,.ink-fields,.ink-pane)[hidden]{display:none!important}\n\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-keys{display:flex;align-items:center;gap:6px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-keys svg{width:14px;opacity:.6}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-keys #hud-key-indicator{max-width:134px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-latest:not([hidden]){padding:7px 0 1px;max-height:80px;overflow:auto}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-settings-panel input[type=range]::-webkit-slider-thumb{background:var(--red)!important;border-color:var(--paper)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-settings-panel input[type=range]::-webkit-slider-runnable-track{background:var(--line)!important;border:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-scheme=dark]{\n  color-scheme:dark!important;\n  --paper:#19191d;--ink:#f6f3ee;--line:#3b3b43;--red:#ff906f;--muted:#b6b4be;\n  --card:#232329;--hover:#303039;--foot:#202025;--on-red:#30160f;--danger:#ff958a;\n  --complete:#70dbac;--partial:#f8c365;--failed:#ff919c;--pending:#bebdca;\n  box-shadow:0 20px 60px #09081055,0 3px 10px #08070b33!important;\n}\n/* Keep custom Studio colors on matching surfaces. A palette chosen for\n   the other brightness still tints the accent without losing contrast. */\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-studio-theme]:not([data-studio-theme=\"0\"]){\n  --red:color-mix(in srgb,var(--mp-accent) 35%,var(--ink));\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-scheme=dark]:is([data-studio-theme=\"1\"],[data-studio-theme=\"2\"],[data-studio-theme=\"5\"],[data-studio-theme=\"8\"],[data-studio-theme=\"9\"],[data-studio-theme=\"10\"],[data-studio-theme=\"11\"],[data-studio-theme=\"14\"]),\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-scheme=light]:is([data-studio-theme=\"3\"],[data-studio-theme=\"4\"],[data-studio-theme=\"6\"],[data-studio-theme=\"7\"],[data-studio-theme=\"12\"],[data-studio-theme=\"13\"],[data-studio-theme=\"15\"]){\n --paper:var(--mp-bg);--ink:var(--mp-ink);--card:var(--mp-panel);--red:var(--mp-accent);--on-red:var(--mp-bg);\n --line:color-mix(in srgb,var(--mp-ink) 21%,var(--mp-panel));\n --hover:color-mix(in srgb,var(--mp-accent) 13%,var(--mp-panel));\n --foot:var(--mp-panel);--muted:color-mix(in srgb,var(--mp-ink) 83%,var(--mp-panel));\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-version{white-space:nowrap}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body select{padding:9px 6px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields+div{min-width:0}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-pane .ink-fold[open]>.ink-stack{display:flex!important}\n\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header .ink-appearance{position:relative;display:grid;place-items:center;width:29px;height:29px;border-radius:8px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header .ink-appearance:hover{background:var(--hover)}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress{min-width:0;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #chapter-progress-label{font-weight:650!important;color:var(--ink)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-panel-progress:not(:empty){\n  display:grid!important;grid-template-columns:minmax(0,1fr);grid-auto-rows:auto;\n  margin:10px 0 0!important;padding:0 10px!important;background:var(--card)!important;\n  border:1px solid var(--line)!important;border-radius:10px!important;\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-panel-progress>div{\n  position:relative!important;height:auto!important;min-height:30px!important;min-width:0;\n  padding:6px 0 6px 14px!important;margin:0!important;white-space:normal!important;\n  font-size:12px!important;font-variant-numeric:tabular-nums!important;line-height:1.5!important;\n  overflow-wrap:anywhere!important;text-align:left!important;\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-panel-progress>div+div{border-top:1px solid var(--line)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-panel-progress>div:before{\n  content:'';position:absolute;top:13px;left:0;width:5px;height:5px;border-radius:50%;background:var(--red)\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details #mp-checkpoint-list{\n  grid-template-columns:repeat(auto-fill,minmax(min(49px,100%),1fr));gap:5px;\n  padding:3px;max-height:201px;scrollbar-width:thin;\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details #mp-checkpoint-summary{margin:0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details:has(.ink-filters:not([hidden])) #mp-checkpoint-summary{display:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details .ink-filters:not([hidden]){display:grid;grid-template-columns:1fr 1fr;gap:6px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details .ink-filters button[data-state]{justify-content:flex-start!important;padding:7px 10px!important;gap:7px!important;font-size:12px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details button[data-state]:focus-visible{outline:2px solid var(--ink)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details [data-state=complete]{--tone:var(--complete);--symbol:'✓'}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details [data-state=partial]{--tone:var(--partial);--symbol:'◐'}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details [data-state=failed]{--tone:var(--failed);--symbol:'!'}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details [data-state=pending]{--tone:var(--pending);--symbol:'○'}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details button[data-state]{\n  color:var(--tone)!important;border:1px solid color-mix(in srgb,var(--tone) 35%,var(--card))!important;\n  background:color-mix(in srgb,var(--tone) 10%,var(--card))!important;\n  font-variant-numeric:tabular-nums!important;min-height:34px;gap:4px!important;\n  padding:2px 1px!important;font-size:12px!important;overflow-wrap:anywhere\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details button[data-state]::before{content:var(--symbol);text-align:center!important;min-width:10px;font:700 13px/1 'Segoe UI Symbol',sans-serif!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details #mp-checkpoint-list button{min-height:45px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-list button:has(>.ink-saved){flex-wrap:wrap!important;align-content:center!important;row-gap:0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-list .ink-saved{flex-basis:100%;font-size:11px!important;line-height:1.2!important;text-align:center!important;color:var(--tone)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details .ink-clear-filter:not([hidden]){width:100%;padding:5px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details button[data-state=pending]{border-style:dashed!important;background:var(--paper)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details button[data-state]:is(:hover:not(:disabled),[aria-pressed=true]){\n  border:1px solid var(--tone)!important;background:color-mix(in srgb,var(--tone) 19%,var(--card))!important\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details button[data-state]:is([aria-current=true],[aria-pressed=true]){\n  box-shadow:inset 0 0 0 1px var(--tone)!important;border:1px solid var(--tone)!important\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-list[data-ink-filter=complete] button:not([data-state=complete]),\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-list[data-ink-filter=partial] button:not([data-state=partial]),\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-list[data-ink-filter=failed] button:not([data-state=failed]),\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-list[data-ink-filter=pending] button:not([data-state=pending]){display:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details label{display:block!important;margin:12px 0 0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details #mp-jump{width:100%!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body :is(input,textarea)::placeholder{opacity:1;color:var(--muted)}\n@media(max-width:350px){\n  #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-version{display:none}\n  #gemini-manga-hud#gemini-manga-hud[data-ink] #mp-checkpoint-details .ink-filters button[data-state]{padding:6px!important;gap:3px!important}\n  #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body{padding:10px}\n  #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-footer{padding:6px 10px}\n}\n\n/* Ink reader surfaces */\n#gemini-manga-hud#gemini-manga-hud[data-ink]:not([data-studio-theme]),#gemini-manga-hud#gemini-manga-hud[data-ink][data-studio-theme=\"0\"]{\n --ink:#1b202c;--muted:#576073;--paper:#f6f7fa;--hover:#eaeef5;--card:#fff;--foot:#fff;\n --red:#bc3518;--line:#dbe0e9;--on-red:white\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-scheme=dark]:is(:not([data-studio-theme]),[data-studio-theme=\"0\"]){\n --ink:#f6f7fb;--muted:#b6bfd0;--paper:#13161e;--card:#1d212b;--hover:#2a3140;--foot:#191d26;\n --red:#ff9775;--on-red:#34180d;--line:#353c4b\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink]{\n --accent-wash:color-mix(in srgb,var(--red) 11%,var(--card));\n --lift:0 1px 2px #0f162008,0 3px 8px #0f162003;\n border-radius:20px!important;box-shadow:0 22px 70px #0e142538,0 4px 16px #0e142518!important\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header{min-height:60px;background:var(--foot)!important;padding:12px 16px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand{gap:9px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand b{font-family:'Segoe UI Variable Display','Segoe UI',sans-serif!important;font-size:18px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-version{border-radius:6px;padding:3px 7px;background:var(--hover);font-variant-numeric:tabular-nums}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-mark{background:linear-gradient(135deg,#fd5929,#c92e0b);color:white!important;box-shadow:0 2px 5px #b631171c,inset 0 1px #fff3;border-radius:9px;width:29px;height:29px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-mark svg{stroke-width:2}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header :is(.mp-icon,.ink-appearance){color:var(--muted)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header #hud-close-btn:hover{color:var(--danger)!important;background:var(--accent-wash)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav{background:var(--foot);gap:4px;padding:0 11px 10px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button{border:1px solid transparent!important;border-radius:11px!important;min-height:50px;gap:3px!important;padding:6px 2px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button[aria-pressed=true],#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button[aria-pressed=true]:hover{background:var(--accent-wash)!important;border-color:color-mix(in srgb,var(--red) 21%,transparent)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button[aria-pressed=true] svg{stroke-width:2}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body{padding:15px;scrollbar-gutter:auto}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields{margin-bottom:12px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields label,#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-controls>div>label{color:var(--muted)!important;font-size:12px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body select,#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body :is(input[type=text],input[type=search]){box-shadow:var(--lift)!important;border-radius:10px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body :is(input,select,textarea):focus-visible{outline:2px solid var(--red)!important;outline-offset:1px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-actions button,#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-edit button,#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live{border-radius:10px!important;box-shadow:var(--lift)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(#ctrl-start-btn,#mp-live){font-size:13.5px!important;font-weight:650!important;background:linear-gradient(113deg,color-mix(in srgb,var(--red) 91%,#ff722f),var(--red))!important;box-shadow:0 2px 6px color-mix(in srgb,var(--red) 14%,transparent),inset 0 1px #ffffff21!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(#ctrl-start-btn,#mp-live):enabled:hover{filter:brightness(1.06)}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-actions :disabled{background:var(--hover)!important;color:var(--muted)!important;border-color:var(--line)!important;opacity:.79!important;box-shadow:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress{padding:4px 2px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress:has(#mp-panel-progress:not(:empty)){padding:12px;background:var(--card);border:1px solid var(--line);border-radius:13px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress #mp-panel-progress:not(:empty){border:0!important;border-radius:0!important;padding:0!important;margin-top:6px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-panel-progress>div:before{box-shadow:0 0 0 3px var(--accent-wash);left:3px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-panel-progress>div{padding-left:16px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-latest:not([hidden]){border-top:1px solid var(--line);margin-top:6px;padding-top:8px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress #hud-progress-bar{border-radius:999px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body details{border-radius:12px!important;box-shadow:var(--lift)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-pane>details>summary{display:flex!important;gap:10px;align-items:center;list-style:none!important;padding:11px 13px!important;border-radius:11px;line-height:1.5!important;font-size:13px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-pane>details[open]>summary{border-radius:11px 11px 0 0;background:var(--foot)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-pane>details>summary:hover{background:var(--hover)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-pane>details>summary:after{content:'';width:6px;height:6px;flex:none;margin:0 4px 3px auto;border-right:1.6px solid var(--muted);border-bottom:1.6px solid var(--muted);transform:rotate(45deg);transition:transform .16s}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-pane>details[open]>summary:after{transform:rotate(225deg);margin-bottom:-3px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-glyph{height:16px!important;width:16px!important;color:var(--muted)}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-pane>details[open]>summary .ink-glyph{color:var(--red)}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-footer{padding:9px 15px}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #studio-center:hover{color:var(--red)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-status{margin:8px 0 10px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-controls>label:not([hidden]){padding:10px 12px!important;border:1px solid var(--line);background:var(--card);border-radius:11px;box-shadow:var(--lift)}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-controls>label:has(input:checked){border-color:color-mix(in srgb,var(--red) 45%,var(--line))}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #mp-live-controls>label small{margin-bottom:0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body button:active:not(:disabled){filter:brightness(.95)}\n@media(max-width:370px){\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body{padding:10px}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand{gap:6px}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand b{font-size:15px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-edit button{padding-inline:4px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav{gap:1px;padding-inline:6px}\n}\n\n@media(max-width:350px){\n #gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header{padding-inline:9px!important;gap:4px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-version{padding-inline:4px}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand{gap:4px}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand b{font-size:14px!important;white-space:nowrap}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-actions button{padding-inline:4px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields{grid-template-columns:minmax(0,1fr) minmax(0,1.6fr);gap:6px}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-footer{padding-inline:9px}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-keys{gap:3px}\n}\n@media(max-width:310px){\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand .ink-mark{display:none!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-fields{grid-template-columns:minmax(0,1fr)}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-footer{flex-wrap:wrap}\n}\n\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header button.ink-find{\n  width:28px!important;height:29px!important;padding:4px!important;background:none!important;border:0!important;order:-1;color:var(--muted)!important\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header button.ink-find:hover{background:var(--hover)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header button.ink-find svg{width:16px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-root .ink-expand:not([hidden]){\n  width:100%!important;margin:0 0 10px!important;color:var(--red)!important;background:var(--accent-wash)!important;border:0!important\n}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-focus] .ink-root :is(.ink-fields,.ink-pane>details,.ink-edit),\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-focus][data-ink=subtitles] #mp-live-controls>:not(#mp-live,#mp-live-status,#mp-shift-row){display:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-focus] .ink-root .ink-body{padding-top:10px!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-focus] .ink-root .ink-keys{min-width:0}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body .ink-assist{order:-1}\n#gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header{container-type:inline-size}\n@container(max-width:302px){\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand{gap:5px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand b{font-size:15px!important;white-space:nowrap}\n #gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header>div:nth-child(2){gap:1px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand .ink-mark{display:none!important}\n}\n@container(max-width:245px){\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand .ink-version{display:none!important}\n}\n@media(max-height:420px){\n #gemini-manga-hud#gemini-manga-hud[data-ink] #hud-header{min-height:43px!important;padding-block:6px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav{padding-block:4px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-footer{padding-block:3px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-body{padding-block:7px!important}\n}\n@media(max-height:310px){\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button svg{display:none!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink] .ink-nav button{min-height:26px!important;padding-block:3px!important}\n #gemini-manga-hud#gemini-manga-hud[data-ink]{min-height:0!important}\n}\n\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-cinema]{display:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-progress{font-variant-numeric:tabular-nums}\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand b{font-family:Georgia,serif!important;font-size:18px!important;letter-spacing:-.45px}\n\n#gemini-manga-hud#gemini-manga-hud[data-ink]:not([data-ink-pill]) .ink-pill{display:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-pill]{width:fit-content!important;height:auto!important;min-height:0!important;border-radius:30px!important;overflow:hidden!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-pill]>:not(.ink-pill){display:none!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink][data-ink-pill] .ink-pill{display:block!important;min-height:42px!important;border:0!important;padding:8px 20px!important;font-variant-numeric:tabular-nums!important;color:var(--ink)!important;background:var(--paper)!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(.ink-progress,.ink-latest,#mp-checkpoint-list){font-variant-numeric:tabular-nums!important;line-height:1.45!important}\n@media(prefers-reduced-motion:no-preference){#gemini-manga-hud#gemini-manga-hud[data-ink]:not([data-ink-still]) button:active{transform:scale(.97)}}\n\n#gemini-manga-hud#gemini-manga-hud[data-ink] .ink-brand b{font-family:\"Comic Sans MS\",\"Chalkboard SE\",cursive!important;font-size:19px!important;letter-spacing:0!important}\n#gemini-manga-hud#gemini-manga-hud[data-ink] :is(button,summary,label){font-family:\"Segoe UI Variable\",\"Trebuchet MS\",sans-serif!important;line-height:1.4!important}\n";
// A reversible layout. Move the existing controls so callbacks, trusted
// clicks and in-progress state survive an interface switch.
function inkReader(hud){
  const find=id=>hud.querySelector('#'+id);
  const header=find('hud-header'),main=find('hud-main-panel'),live=find('mp-live-controls');
  const advanced=find('hud-tools-panel'),prefs=find('hud-settings-panel');
  const history=[],life=new AbortController();
  function nextPaint(fn){
    let queued=false;
    return ()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;if(!life.signal.aborted)fn()})}};
  }
  const on=(el,event,fn)=>el.addEventListener(event,fn,{signal:life.signal});
  const create=(tag,cls,parent,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    parent.append(el);
    return el;
  };
  function put(el,container){
    if(!el)return;
    const marker=document.createComment('Manga Pro');
    el.before(marker);container.append(el);
    history.push(()=>marker.replaceWith(el));
    return el;
  }
  function title(el,text){
    const node=[...el.childNodes].find(c=>c.nodeType===3&&c.data.trim());
    if(!node)return;
    const old=node.data;node.data=text;
    history.push(()=>{if(node.data===text)node.data=old;});
  }
  function fold(parent,text,open=false){
    const el=create('details','ink-fold',parent);el.open=open;
    create('summary','',el,text);
    return create('div','ink-stack',el);
  }
  function setupCheckpoints(details){
    if(!details)return;
    const list=find('mp-checkpoint-list'),resume=find('mp-resume-from');
    const filters=create('div','ink-filters',details);
    filters.setAttribute('role','group');
    filters.setAttribute('aria-label','Filter panels by status. Select again to show all.');
    const clear=create('button','ink-clear-filter',details,'Show all panels');
    clear.type='button';
    list.before(filters,clear);
    on(clear,'click',()=>applyFilter(''));
    const buttons=new Map();
    let filter='',current;
    function selectPanel(){
      current?.removeAttribute('aria-current');
      current=list.children[resume.valueAsNumber-1];
      current?.setAttribute('aria-current','true');
    }
    function applyFilter(value){
      if(filter!==value)list.scrollTop=0;
      filter=value;
      list.dataset.inkFilter=filter;
      clear.hidden=!filter;
      for(const [state,btn] of buttons)btn.setAttribute('aria-pressed',String(state===filter));
    }
    for(const state of ['complete','partial','failed','pending']){
      const button=create('button','',filters);
      button.type='button';button.dataset.state=state;
      button.title='Show '+state+' panels only. Select again to show all.';
      buttons.set(state,button);
      on(button,'click',()=>applyFilter(filter===state?'':state));
    }
    function refresh(){
      const counts={complete:0,partial:0,failed:0,pending:0};
      for(const card of list.children){
        const state=card.dataset.state;
        if(buttons.has(state))counts[state]++;
        const partial=state==='partial'&&card.textContent.match(/^(\d+) · (\d+\/\d+)$/);
        if(partial){
          // Keep the panel number and saved slice count on separate lines.
          card.textContent=partial[1];
          create('span','ink-saved',card,partial[2]);
        }
        card.setAttribute('aria-label',card.title+(partial?' · '+partial[2]+' slices':''));
      }
      filters.hidden=!list.childElementCount;
      for(const [state,btn] of buttons){
        btn.textContent=counts[state]+' '+state;
        btn.disabled=!counts[state];
      }
      applyFilter(counts[filter]?filter:'');
      selectPanel();
    }
    // The engines replace the entire list as translation progresses.
    const observer=new MutationObserver(nextPaint(refresh));
    observer.observe(list,{childList:true});
    on(list,'click',selectPanel);
    on(resume,'input',selectPanel);
    on(details,'toggle',()=>{if(!details.open)applyFilter('');});
    history.push(()=>{
      observer.disconnect();
      filters.remove();clear.remove();
      delete list.dataset.inkFilter;
      current?.removeAttribute('aria-current');
      for(const card of list.children){
        card.removeAttribute('aria-label');
        const saved=card.querySelector('.ink-saved');
        if(saved)card.textContent=card.firstChild.textContent+' · '+saved.textContent;
      }
    });
    refresh();
  }
  const oldWidth=hud.style.width;
  if(oldWidth==='320px'){
    hud.style.width='362px';
    history.push(()=>{if(hud.style.width==='362px')hud.style.width=oldWidth;});
  }
  const style=create('style','',hud,inkCSS);
  const brand=create('div','ink-brand',header);
  create('span','ink-mark',brand).append(inkIcon('book'));
  create('b','',brand,'Manga Pro');
  create('span','ink-version',brand,globalThis.__mpArc3Injected?'ARC 3':globalThis.__mpArcInjected?'ARC':globalThis.__mpGPU?'v18.gpu':globalThis.__mp18Injected?'v18':globalThis.__mp17Injected?'v17.1':'v16');
  const root=create('div','ink-root',hud);
  const nav=create('div','ink-nav',root);
  nav.setAttribute('role','group');nav.setAttribute('aria-label','Reader workspaces');
  const body=create('div','ink-body',root);
  const globalFields=create('div','ink-fields',body);
  const section=key=>create('div','ink-pane ink-'+key,body);
  const comic=section('comics'),sub=section('subtitles'),tools=section('tools'),settings=section('settings');
  const footer=create('div','ink-footer',root);
  const controls=new Map();
  function show(key){
    if(!controls.has(key))key='comics';
    hud.dataset.ink=key;
    for(const [name,[button,pane]] of controls){
      button.setAttribute('aria-pressed',key===name);
      pane.hidden=key!==name;
    }
    globalFields.hidden=!['comics','subtitles'].includes(key);
    body.scrollTop=0;
  }
  on(nav,'keydown',event=>{
    const items=[...controls.values()].map(([button])=>button);
    const i=items.indexOf(event.target);
    if(i<0||event.altKey||event.metaKey||event.ctrlKey)return;
    const key=event.key;
    const target={ArrowRight:(i+1)%items.length,ArrowLeft:(i+items.length-1)%items.length,Home:0,End:items.length-1}[key];
    if(typeof target!=='number')return;
    event.preventDefault();event.stopPropagation();
    items[target].focus();items[target].click();
  });
  const destroy=()=>{
    life.abort();
    history.reverse().forEach(undo=>undo());
    delete hud.dataset.ink;
    style.remove();root.remove();brand.remove();
  };
  try{
    history.push(inkAppearance(hud,header.children[1],true));
    for(const [name,label,icon,pane] of [
      ['comics','Comics','book',comic],['subtitles','Subtitles','cc',sub],
      ['tools','Tools','tools',tools],['settings','Settings','settings',settings]
    ]){
      if(name==='subtitles' && live.hidden){sub.hidden=true;continue;}
      const btn=create('button','',nav,label);btn.type='button';btn.prepend(inkIcon(icon));
      controls.set(name,[btn,pane]);on(btn,'click',()=>show(name));
    }
    const field=(text,id)=>{
      const label=create('label','',globalFields,text);
      put(find(id),label);
    };
    field('Translate to','target-lang-selector');field('Model','api-selector');
    const run=create('div','ink-actions',comic);
    for(const id of ['ctrl-start-btn','ctrl-pause-btn','ctrl-stop-btn'])put(find(id),run);
    const progress=create('div','ink-progress',comic);
    put(find('active-api-display').parentElement.parentElement,progress);
    put(find('mp-panel-progress'),progress);
    const label=find('chapter-progress-label'),bar=find('hud-progress-bar');
    if(label&&bar){
      const attrs=['role','aria-label','aria-valuenow','aria-valuetext'];
      const saved=attrs.map(k=>bar.getAttribute(k));
      const syncProgress=()=>{
        const text=label.textContent.trim(),match=/^(\d+)\s*\/\s*(\d+)/.exec(text);
        if(!match||!Number(match[2])){
          bar.removeAttribute('aria-valuenow');bar.removeAttribute('aria-valuetext');
          bar.removeAttribute('role');bar.removeAttribute('aria-label');return;
        }
        bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Chapter translation');
        bar.setAttribute('aria-valuenow',String(Math.min(100,Math.round(100*match[1]/match[2]))));
        bar.setAttribute('aria-valuetext',text);
      };
      const monitor=new MutationObserver(nextPaint(syncProgress));
      monitor.observe(label,{childList:true,characterData:true,subtree:true});syncProgress();
      history.push(()=>{monitor.disconnect();attrs.forEach((k,i)=>saved[i]===null?bar.removeAttribute(k):bar.setAttribute(k,saved[i]));});
    }
    const glass=fold(settings,'Reading comfort');
    const opacity=create('input','',glass);
    opacity.type='range';opacity.min='65';opacity.max='100';opacity.value='100';opacity.setAttribute('aria-label','HUD opacity');
    const priorOpacity=hud.style.opacity;
    on(opacity,'input',()=>hud.style.opacity=opacity.value/100);
    const dock=create('button','',glass,'Dock to nearest edge');
    on(dock,'click',()=>{
      const r=hud.getBoundingClientRect();
      hud.style.left=(r.left+r.width/2<innerWidth/2?10:Math.max(0,innerWidth-r.width-10))+'px';hud.style.right='auto';
    });
    const pill=create('button','ink-pill',hud,'Reading progress');
    pill.type='button';pill.title='Expand Manga Pro';
    const shrink=create('button','',glass,'Collapse to progress pill');
    const mini=create('button','',sub,'Minimal subtitles');
    function compact(value){
      hud.toggleAttribute('data-ink-pill',value);
      pill.textContent=hud.dataset.ink==='subtitles'?'CC · Subtitles':(label?.textContent.trim()||'Open reader');
      if(value)pill.focus({preventScroll:true});
    }
    on(mini,'click',()=>compact(true));on(shrink,'click',()=>compact(true));on(pill,'click',()=>compact(false));
    on(pill,'pointerenter',e=>{if(e.pointerType==='mouse')compact(false)});
    const updatePill=new MutationObserver(nextPaint(()=>{if(hud.dataset.ink==='comics')pill.textContent=label.textContent.trim()||'Reading progress'}));
    if(label)updatePill.observe(label,{subtree:true,childList:true,characterData:true});
    let dragging=false,placed=false;
    function place(edge,y,remember){
      if(!['left','right'].includes(edge)||life.signal.aborted)return;
      const width=hud.offsetWidth||362;
      hud.style.left=(edge==='left'?10:Math.max(0,innerWidth-width-10))+'px';
      hud.style.right='auto';hud.style.bottom='auto';
      hud.style.top=Math.max(0,Math.min(innerHeight-68,Math.round(innerHeight*y)))+'px';
      if(remember)chrome.runtime.sendMessage({action:'inkDock',edge,y}).catch(()=>{});
    }
    function magnet(){
      placed=true;
      const r=hud.getBoundingClientRect();
      place(r.left+r.width/2<innerWidth/2?'left':'right',r.top/Math.max(1,innerHeight),true);
    }
    on(dock,'click',magnet);
    on(header,'pointerdown',e=>{dragging=!e.target.closest('button,input,select,a')});
    on(window,'pointerup',()=>{if(dragging){dragging=false;magnet()}});
    on(window,'pointercancel',()=>{dragging=false});
    chrome.runtime.sendMessage({action:'inkDock'}).then(v=>{if(v&&!placed&&!dragging)place(v.edge,v.y,false)}).catch(()=>{});
    history.push(()=>{updatePill.disconnect();mini.remove();pill.remove();delete hud.dataset.inkPill});
    const cinema=create('button','',glass,'Hide HUD during fullscreen');
    on(cinema,'click',()=>cinema.setAttribute('aria-pressed',String(cinema.getAttribute('aria-pressed')!=='true')));
    on(document,'fullscreenchange',()=>hud.toggleAttribute('data-ink-cinema',!!document.fullscreenElement&&cinema.getAttribute('aria-pressed')==='true'));
    history.push(()=>{hud.style.opacity=priorOpacity;hud.removeAttribute('data-ink-cinema')});
    const editing=create('div','ink-edit',comic);
    for(const id of ['reader-original-btn','reader-edit-btn'])put(find(id),editing);
    const files=fold(comic,'Chapter & bookmarks');
    put(find('studio-bookmark'),files);
    put(find('ctrl-restore-btn'),files);
    const checkpoints=put(find('mp-checkpoint-details'),comic);
    setupCheckpoints(checkpoints);
    const series=find('mp18-series')||find('mp17-series');
    if(series)put(series.closest('details'),comic);
    // Keep the latest status visible even when the activity drawer is closed.
    const log=find('hud-logs');
    const activity=fold(comic,'Activity log');
    put(log,activity);
    const latest=create('div','ink-latest',comic);
    progress.append(latest);
    latest.setAttribute('role','status');
    const update=()=>{
      const text=log.lastElementChild?.innerText||log.lastElementChild?.textContent||'';
      latest.textContent=text.replace(/^\[[\d:]+\]\s*/,'').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,'');
      const steps=/Processing Panel (\d+)\s*\/\s*(\d+)/i.exec(text);
      if(steps&&+steps[2])latest.textContent='Translating chapter · '+steps[1]+' of '+steps[2]+' panels';
      latest.hidden=!text || /Tip:|Queue controls ready/.test(text);
    };
    const changes=new MutationObserver(nextPaint(update));changes.observe(log,{childList:true});
    history.push(()=>changes.disconnect());update();
    const gpu=find('mp18-adapter')?.closest('details');
    if(gpu)put(gpu,sub);
    put(live,sub);
    const start=find('mp-live'),liveStatus=find('mp-live-status');
    const extra=[...live.children].filter(el=>el!==start && el!==liveStatus &&
      el!==find('mp-shift-row') && !el.contains(find('mp-source')) && !el.contains(find('mp-mode')));
    // Frequency and export controls remain below the primary action.
    if(extra.length){
      const options=fold(sub,'Audio & subtitle options');
      for(const el of extra){
        if(el.querySelector('[id$="-export"]')){
          const exports=fold(sub,'Transcript & export');
          put(el.firstElementChild,options);
          put(el,exports);
        }
        else if(el.contains(find('mp18-voices'))||el.contains(find('mp18-local')))put(el,live);
        else put(el,options);
      }
    }
    for(const el of [...main.children]){
      if(el.tagName==='DETAILS')put(el,settings);
    }
    const search=put(find('studio-search'),tools);
    const commandHint=search.placeholder;
    search.placeholder='Search commands…';
    search.title=commandHint;
    history.push(()=>{search.placeholder=commandHint;search.removeAttribute('title');});
    for(const id of ['ctrl-viewport-btn','ctrl-lasso-btn','ctrl-screenshot-btn']){
      on(find(id),'click',()=>show('comics'));
    }
    put(advanced,tools);put(prefs,settings);
    for(const panel of [advanced,prefs]){
      for(const heading of panel.querySelectorAll('strong'))
        title(heading,heading.textContent.replace(/^[^\p{L}]+/u,''));
    }
    for(const [id,label] of Object.entries({
      'ctrl-viewport-btn':'Viewport only','ctrl-lasso-btn':'Crop area','ctrl-restart-btn':'Reset rendered canvas',
      'ctrl-clear-cache':'Clear chapter cache','studio-center':'Control center','ctrl-screenshot-btn':'Translate visible region'
    }))if(find(id))title(find(id),label);
    const adorn=(el,name)=>{
      if(!el)return;
      const mark=inkIcon(name);
      mark.classList.add('ink-glyph');el.prepend(mark);history.push(()=>mark.remove());
    };
    for(const pane of [comic,sub]){
      const symbols=pane===comic?['tag','panels',...(series?['layers']:[]),'pulse']:['settings','down'];
      const drawers=[...pane.children].filter(e=>e.tagName==='DETAILS');
      drawers.forEach((el,i)=>adorn(el.querySelector('summary'),symbols[i]||'list'));
    }
    // Engine refreshes replace these button labels with textContent.
    // Keep the decoration in sync without modifying their callbacks.
    for(const [id,name] of [['reader-original-btn','book'],['reader-edit-btn','pen']]){
      const el=find(id);
      if(!el)continue;
      const glyph=inkIcon(name);glyph.classList.add('ink-glyph');
      el.prepend(glyph);
      const watcher=new MutationObserver(()=>{if(glyph.parentNode!==el)el.prepend(glyph);});
      watcher.observe(el,{childList:true});
      history.push(()=>{watcher.disconnect();glyph.remove();});
    }
    const center=put(find('studio-center'),footer);
    const controlsLabel=[['reader-original-btn','Compare with the original · Alt+Shift+T'],['hud-minimize-btn','Hide panel · Alt+Shift+M'],['hud-close-btn','Stop and close']];
    for(const [id,label] of controlsLabel){
      const el=find(id),old=el.getAttribute('title');
      el.title=label;
      history.push(()=>{if(old===null)el.removeAttribute('title');else el.title=old;});
    }
    const keyStatus=put(find('hud-key-indicator'),footer);
    const statusText=document.createElement('span');
    statusText.className='ink-keys';
    statusText.append(inkIcon('key'));
    footer.append(statusText);
    statusText.append(keyStatus);
    const icon=inkIcon('out');center.append(icon);history.push(()=>icon.remove());
    on(find('hud-tools-btn'),'click',()=>show('tools'));
    on(find('hud-settings-btn'),'click',()=>show('settings'));
    on(body,'mousedown',e=>e.stopPropagation());
    history.push(inkAssist(comic,latest),inkAssist(sub,liveStatus));
    const stop=find('ctrl-stop-btn');
    const focusButton=create('button','ink-expand',body);
    focusButton.type='button';body.prepend(focusButton);
    let override=null,previous='';
    const adapt=()=>{
      const panel=hud.dataset.ink;
      const active=panel==='comics'&&!stop.disabled||panel==='subtitles'&&/^Stop/i.test(start.textContent.trim());
      const state=active?panel:'';
      if(state!==previous){
        override=active&&body.contains(document.activeElement)&&!document.activeElement.closest('.ink-actions,#mp-live')?false:null;
        previous=state;
      }
      const focus=active&&(override??!hud.hasAttribute('data-ink-expanded'));
      if(focus!==hud.hasAttribute('data-ink-focus')){
        hud.toggleAttribute('data-ink-focus',focus);
        if(focus)body.scrollTop=0;
      }
      focusButton.hidden=!active;
      focusButton.setAttribute('aria-expanded',String(!focus));
      focusButton.replaceChildren(inkIcon('focus'),focus?'Show all controls':'Focus view');
    };
    on(focusButton,'click',()=>{override=!hud.hasAttribute('data-ink-focus');adapt();});
    const busy=new MutationObserver(records=>{
      if(records.some(r=>r.attributeName==='data-ink-expanded'))override=null;
      adapt();
    });
    busy.observe(hud,{attributes:true,attributeFilter:['data-ink','data-ink-expanded']});
    busy.observe(stop,{attributes:true,attributeFilter:['disabled']});
    busy.observe(start,{childList:true,subtree:true,characterData:true});
    history.push(()=>{busy.disconnect();delete hud.dataset.inkFocus;});
    const reveal=(key,el)=>{
      show(key);override=false;adapt();
      const details=el.closest('details');if(details)details.open=true;
      const field=el.matches('details')?el.querySelector('summary'):el;
      field?.focus({preventScroll:true});
      if(field)body.scrollTop+=field.getBoundingClientRect().top-body.getBoundingClientRect().top-8;
    };
    history.push(inkCommands(hud,header.children[1],()=>[
      ...[...controls].map(([key,[b]])=>[({comics:'book',subtitles:'cc',tools:'tools',settings:'settings'})[key],b.textContent,'workspace',()=>show(key)]),
      ...[['comics','target-lang-selector','Translation language'],['comics','api-selector','Choose model'],
          ['comics','studio-bookmark','Bookmark chapter'],['comics','mp-checkpoint-details','Chapter checkpoints'],
          ['comics','reader-edit-btn','Edit bubbles'],['comics','reader-original-btn','Show original · Alt+Shift+T'],
          ['subtitles','mp-source','Spoken language'],['subtitles','mp-mode','Subtitle mode'],
          ['tools','ctrl-screenshot-btn','Translate visible region']].filter(([key,id])=>controls.has(key)&&find(id)&&!find(id).hidden)
        .map(([key,id,label])=>[key==='subtitles'?'cc':'focus','Go to '+label,'',()=>reveal(key,find(id))]),
      ['settings','Control center','keys',()=>center.click()],
      ['book','Compare artwork','show original Alt+Shift+T',()=>find('reader-original-btn').click()],
      ['pen','Toggle bubble editing','edit',()=>find('reader-edit-btn').click()],
      ['focus',hud.hasAttribute('data-ink-expanded')?'Enable adaptive HUD':'Keep HUD expanded','focus view',()=>inkSet(hud,'mpInkExpanded',!hud.hasAttribute('data-ink-expanded'))]
    ]));
    return {hud,show,destroy};
  }catch(error){
    destroy();throw error;
  }
}
let inkPanel,waiting,lastWorkspace='comics';
chrome.runtime.onMessage.addListener((m,sender)=>{
  if(sender.id===chrome.runtime.id&&m?.action==='inkLayoutChanged'){
    globalThis.__mpInk.select(m.mode,inkPanel?.hud.dataset.ink||lastWorkspace);
  }
});
globalThis.__mpInk={
  select(mode,workspace){
    lastWorkspace=workspace;
    waiting?.disconnect();
    const hud=document.getElementById('gemini-manga-hud');
    if(inkPanel && (mode!=='ink'||inkPanel.hud!==hud)){
      inkPanel.destroy();inkPanel=null;
    }
    if(mode!=='ink')return;
    if(!hud){
      // Auto-resume may attach the controls after the script is loaded.
      waiting=new MutationObserver(()=>{
        if(document.getElementById('gemini-manga-hud'))this.select(mode,workspace);
      });
      if(document.body)waiting.observe(document.body,{childList:true});
      return;
    }
    if(!inkPanel){
      inkPanel=inkReader(hud);
      // Tear down document-level cursor and menu listeners with this HUD.
      waiting=new MutationObserver(()=>{
        if(!hud.isConnected)this.select(mode,lastWorkspace);
      });
    }
    waiting.observe(hud.parentNode,{childList:true});
    inkPanel.show(workspace);
  }
};

})();