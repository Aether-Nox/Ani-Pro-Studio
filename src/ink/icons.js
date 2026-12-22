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
