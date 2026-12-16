function inkIcon(name){
  const strokes={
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
  const box=document.createElement('div'),select=document.createElement('select');
  box.className='ink-appearance';
  select.setAttribute('aria-label','Ink appearance');
  for(const mode of modes)select.add(new Option(mode[0].toUpperCase()+mode.slice(1),mode));
  box.append(select);
  parent.prepend(box);
  let mode='system',disposed=false,latest=0;
  function render(value){
    if(disposed)return;
    mode=modes.includes(value)?value:'system';
    root.dataset.inkScheme=mode==='system'?(media.matches?'dark':'light'):mode;
    select.value=mode;
    select.title='Ink appearance · '+select.selectedOptions[0].textContent;
    box.querySelector('svg')?.remove();
    box.prepend(inkIcon(mode));
  }
  function changed(changes,area){
    if(area==='local'&&changes.mpInkTheme){
      latest++;
      render(changes.mpInkTheme.newValue);
    }
  }
  function receive(message,sender){
    if(sender.id===chrome.runtime.id&&message?.action==='inkThemeChanged'){
      latest++;
      render(message.mode);
    }
  }
  function sync(){render(mode);}
  select.onchange=async event=>{
    if(!event.isTrusted)return;
    const old=mode,revision=++latest;
    render(select.value);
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
  const initial=embedded?chrome.runtime.sendMessage({action:'readInkTheme'}):chrome.storage.local.get('mpInkTheme');
  initial.then(s=>{if(!latest)render(s?.mpInkTheme);}).catch(()=>{});
  return ()=>{
    disposed=true;
    media.removeEventListener('change',sync);
    if(embedded)chrome.runtime.onMessage.removeListener(receive);
    else chrome.storage.onChanged.removeListener(changed);
    delete root.dataset.inkScheme;
    box.remove();
  };
}

async function inkNeedsPack(){
  if(!chrome.runtime.getManifest().version_name?.includes('Lite'))return false;
  return fetch(chrome.runtime.getURL('vendor/gpu18/whisper-small/config.json')).then(r=>!r.ok,()=>true);
}
