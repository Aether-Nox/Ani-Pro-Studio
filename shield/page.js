// CSS handles late ad slots. Only hit-test viewport overlays on DOM changes.
(()=>{
  if(globalThis.__inkPageShield)return;
  const style=document.createElement('style');
  style.textContent=[
    'ins.adsbygoogle,[data-ad-slot],[data-ad-client^="ca-pub-"],[data-ad-unit-path],[data-google-query-id]',
    '[id^="div-gpt-ad-"],[id^="google_ads_iframe_"],[id^="ad-container-"],.ad-slot,.ad-banner,.ad-wrapper,.ad-container',
    '.ad-placement,.advertisement,.advertisement-container,.sponsored-ads,.ad-interstitial,.interstitial-ad,.ad-overlay,.popup-ad,.sticky-ad',
    '[aria-label="Advertisement" i],iframe[src*="doubleclick.net/"],iframe[src*="googlesyndication.com/"],iframe[title="Advertisement" i]',
    '[data-ink-screen-ad]'
  ].join(',')+'{display:none!important;pointer-events:none!important}';
  if(/(^|\.)youtube\.com$/.test(location.hostname))style.textContent+=
    'ytd-ad-slot-renderer,ytd-in-feed-ad-layout-renderer,ytd-promoted-sparkles-web-renderer,ytd-display-ad-renderer,'+
    'ytd-companion-slot-renderer,ytd-promoted-video-renderer,ytm-promoted-sparkles-web-renderer,ytm-promoted-video-renderer,'+
    'ytm-ad-slot-renderer,#masthead-ad,#player-ads,.ytp-ad-overlay-container{display:none!important}';
  const hidden=new Set(),abort=new AbortController();
  let timer=0;
  const opts={capture:true,passive:true,signal:abort.signal};
  const protectedUI='dialog,[role=dialog],[aria-modal=true],form,input,textarea,select,button,video,audio,canvas,[contenteditable],#gemini-manga-hud';
  function inspect(el){
    if(!el?.matches('a[href],iframe')||el.closest(protectedUI)||el.hasAttribute('aria-label'))return;
    const frame=el.tagName==='IFRAME';
    const layer=frame&&getComputedStyle(el).position!=='fixed'?el.parentElement:el;
    if(!layer||layer===document.body||layer===document.documentElement)return;
    const r=el.getBoundingClientRect();
    if(r.left>4||r.top>4||r.right<innerWidth-24||r.bottom<innerHeight-24)return;
    const s=getComputedStyle(layer);
    if(s.position!=='fixed'||!(Number(s.zIndex)>=1000)||s.backgroundImage!=='none'||
       s.backgroundColor!=='rgba(0, 0, 0, 0)'||layer.querySelector(protectedUI))return;
    if(frame){
      if(layer!==el&&layer.childElementCount!==1)return;
      if(!/^(?:ad|offer|advertisement|sponsored)$/i.test(el.title.trim()))return;
      const doc=el.contentDocument;
      if(doc?.querySelector(protectedUI)||/consent|verify|privacy|cookie|sign in|age gate/i.test(doc?.body?.innerText||''))return;
    }else if(el.children.length||el.textContent.trim()||el.title||el.hasAttribute('download')||
              el.origin===location.origin||!/^https?:$/.test(el.protocol))return;
    if(hidden.size>=32)return;
    layer.setAttribute('data-ink-screen-ad','');
    hidden.add(layer);
  }
  function scan(){
    timer=0;
    if(document.hidden||abort.signal.aborted)return;
    for(const el of hidden)if(!el.isConnected)hidden.delete(el);
    for(const el of document.elementsFromPoint(innerWidth*.5,innerHeight*.5))inspect(el);
  }
  function schedule(){if(!timer&&!document.hidden)timer=setTimeout(scan,200);}
  const observer=new MutationObserver(records=>{
    if(!style.isConnected&&document.documentElement)document.documentElement.append(style);
    if(!timer&&records.some(r=>r.addedNodes.length))schedule();
  });
  if(document.documentElement)document.documentElement.append(style);
  observer.observe(document,{childList:true,subtree:true});
  document.addEventListener('visibilitychange',schedule,opts);
  window.addEventListener('resize',schedule,opts);
  window.addEventListener('pointerdown',e=>{
    if(e.target instanceof Element)inspect(e.target);
    if(e.target.closest?.('[data-ink-screen-ad]')){e.stopImmediatePropagation();e.preventDefault();}
  },{capture:true,signal:abort.signal});
  function stop(m,sender){
    if(m?.action!=='inkShieldStop'||sender.id!==chrome.runtime.id)return;
    observer.disconnect();clearTimeout(timer);abort.abort();style.remove();
    for(const el of hidden)el.removeAttribute('data-ink-screen-ad');
    chrome.runtime.onMessage.removeListener(stop);
    delete globalThis.__inkPageShield;
  }
  globalThis.__inkPageShield=true;
  chrome.runtime.onMessage.addListener(stop);schedule();
})();
