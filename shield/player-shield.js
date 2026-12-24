// MAIN world. The MV3 bridge activates only on granted sites. Android supplies its own policy.
(() => {
  'use strict';
  const vast = '<?xml version="1.0" encoding="UTF-8"?><VAST version="3.0"/>';
  const adHost = /(?:^|\.)(?:proxy\.cdn\.yandex\.net|an\.yandex\.ru|mc\.yandex\.ru|adfox\.(?:ru|net)|imasdk\.googleapis\.com|doubleclick\.net|googlesyndication\.com|popads\.net|adsterra\.com|popcash\.net)$/i;
  const tag = /(?:^|[/?&._=-])(?:vast\d*|vmap|adtag|adfox|preroll|midroll)(?:$|[/?&._=-])/i;
  const adPath = /(?:^|\/)(?:ads?|adfox|adserver|pagead|popunder|adclick|clickunder|adredirect|adsterra|popads)(?:[./_-]|$)/i;
  const parse = value => {try{return new URL(value,document.baseURI)}catch{return null}};
  function classify(u) {
    if(!u || !/^https?:$/.test(u.protocol))return '';
    const path=u.pathname, host=u.hostname.replace(/\.$/,'');
    const known=adHost.test(host)||(/(?:^|\.)(?:yandex\.ru|yastatic\.net)$/i.test(host)&&adPath.test(path));
    if(/\.m3u8$/i.test(path)&&!known)return 'playlist';
    if(!known && !tag.test(path+u.search))return '';
    if(/\.(?:js|mjs)$/i.test(path)||host==='imasdk.googleapis.com')return 'script';
    if(/\.(?:m4s|aac|mp4|ts|webm|m3u8)$/i.test(path))return known?'media':'';
    if(tag.test(path+u.search)||/\.xml$/i.test(path)||/\/(?:gampad\/ads|ads)(?:\/|$)/i.test(path))return 'xml';
    return 'media';
  }
  // Only remove closed, independent media spans. Never guess on encrypted, byte-range,
  // low-latency or master playlists, where dropping lines can corrupt the timeline.
  function clean(text,base){
    if(typeof text!=='string'||text.length>1048576||!text.startsWith('#EXTM3U')||
       !text.includes('#EXTINF:')||!/#EXT-X-(?:CUE-OUT|DISCONTINUITY)/.test(text)||
       /^#EXT-X-(?:KEY|BYTERANGE|MAP|PART|SKIP|STREAM-INF|I-FRAMES-ONLY|DATERANGE|GAP|PRELOAD-HINT)[:\r\n]/m.test(text))return text;
    const lines=text.split(/\r?\n/), out=[];
    let removed=false;
    for(let i=0;i<lines.length;i++){
      const cue=/^#EXT-X-CUE-OUT(?::|$)/.test(lines[i]);
      if(!cue&&lines[i]!=='#EXT-X-DISCONTINUITY'){out.push(lines[i]);continue}
      let j=i+1,count=0,bad=0,metadata=0;
      for(;j<lines.length;j++){
        const line=lines[j].trim();
        if(cue?/^#EXT-X-CUE-IN(?::|$)/.test(line):line==='#EXT-X-DISCONTINUITY')break;
        if(/^#EXT-X-CUE-OUT(?::|$)/.test(line))return text;
        if(/^#EXTINF:/.test(line))metadata++;
        if(!line||line.startsWith('#'))continue;
        count++;
        let url;
        try{url=new URL(line,base)}catch{return text}
        if(adHost.test(url.hostname)||/\/(?:ads|adserver|adfox|preroll|midroll)\//i.test(url.pathname))bad++;
      }
      if(cue&&j===lines.length)return text;
      if(j===lines.length||!count||metadata!==count||(!cue&&bad!==count)){
        out.push(lines[i]);continue;
      }
      if(!cue)out.push(lines[i]);
      i=j;removed=true;
    }
    return removed&&out.some(x=>x.startsWith('#EXTINF:'))?out.join(text.includes('\r\n')?'\r\n':'\n'):text;
  }

  function start(stopKey){
    if(window.__mpPlayerShield===true)return;
    const undo=[], abort=new AbortController();
    const hook=(obj,key,wrap)=>{
      const previous=obj[key];
      if(typeof previous!=='function')return;
      const fn=wrap(previous);
      try{obj[key]=fn;undo.push(()=>{if(obj[key]===fn)obj[key]=previous})}catch{}
    };
    const embedded=window!==window.top;
    const frameHint=/(?:^|[./_-])(?:embed|player|stream|video)(?:[./_?#-]|$)/i;
    const player=()=>embedded&&(frameHint.test(location.hostname+location.pathname)||!!document.querySelector('video'));
    const suspicious=v=>{const u=parse(v);return !!u&&(adHost.test(u.hostname)||adPath.test(u.pathname))};
    const stageSelector='video,iframe[src*="embed" i],iframe[src*="player" i],iframe[allowfullscreen],iframe[allow*="fullscreen" i]';
    const protectedUi='form,input,select,textarea,[contenteditable],#gemini-manga-hud,.gemini-translation-overlay,[role=slider],[role=menu],dialog';
    const adLabel=/(?:^|[\s_-])(?:advertisement|sponsored|ad[-_ ]?(?:overlay|slot|popup|banner|container|layer|click|unit|wrap)|ima[-_]?(?:container|ad)|vast[-_]?overlay|preroll|midroll|clickunder|popunder)(?:$|[\s_-]|\d)/i;
    const controls=/(?:^|[\s_-])(?:controls?|pause|play|seek|caption|subtitle|fullscreen|poster|gesture|volume|settings|skip|login|consent|captcha|cast|quality|episode|chapter)(?:$|[\s_-])/i;
    const label=el=>[el.id,el.getAttribute('class'),el.getAttribute('aria-label'),el.getAttribute('title')].join(' ');
    const adElement=el=>adLabel.test(label(el))||el.hasAttribute('data-ad-slot')||el.hasAttribute('data-ad-client')||
      (el.matches('a[href],iframe[src]')&&suspicious(el.href||el.src));
    let tappedUntil=0;
    function isPlayerGesture(target){
      if(!target?.closest||target.closest(protectedUi))return false;
      if(target.closest('video'))return true;
      const box=target.closest('[class*="player" i],[id*="player" i],.video-js,[data-player]');
      return !!box?.querySelector(stageSelector)&&!target.closest('a[href]');
    }
    const liveTap=()=>performance.now()<tappedUntil;
    const unsafe=a=>a instanceof HTMLAnchorElement&&(
      ((embedded||liveTap())&&suspicious(a.href))||
      ((player()||liveTap())&&!a.hasAttribute('download')&&
        (/^_(blank|top|parent)$/i.test(a.target)||!/^https?:$/i.test(a.protocol)||a.origin!==location.origin)));
    hook(window,'open',original=>function(url,...args){
      if(!abort.signal.aborted&&(player()||(embedded&&suspicious(url))||liveTap()))return null;
      return Reflect.apply(original,this,arguments);
    });
    hook(HTMLElement.prototype,'click',original=>function(){
      if(!abort.signal.aborted&&unsafe(this))return;
      return Reflect.apply(original,this,arguments);
    });
    function guard(event){
      const target=event.target;
      if(!target?.closest)return;
      if(event.isTrusted)tappedUntil=isPlayerGesture(target)?performance.now()+750:0;
      const a=target.closest('a[href]');
      if((unsafe(a)&&(!event.isTrusted||suspicious(a.href)))||hiddenAncestor(target)){
        event.preventDefault();event.stopImmediatePropagation();
      }
    }
    for(const type of ['click','auxclick','pointerdown'])addEventListener(type,guard,{capture:true,signal:abort.signal});

    // Intercept cancelable ad redirects that skip anchors/window.open entirely.
    // History changes and ordinary links outside the player remain native.
    window.navigation?.addEventListener('navigate',e=>{
      if(!e.cancelable||e.destination.sameDocument||e.navigationType==='traverse')return;
      const dest=parse(e.destination.url);
      if(!dest||(!player()&&!liveTap()))return;
      if(suspicious(dest.href)||(/^(?:intent|market):$/.test(dest.protocol))||
         (liveTap()&&!e.userInitiated&&dest.origin!==location.origin&&
          /(?:^|[/_.-])(?:redirect|go2offer|clickout|popads|sponsor)(?:[/_.-]|$)/i.test(dest.pathname)))e.preventDefault();
    },{signal:abort.signal});

    function stub(kind){return kind==='xml'?[vast,'application/xml']:['',kind==='script'?'application/javascript':'text/plain']}
    hook(window,'fetch',original=>async function(input,init){
      const url=parse(input instanceof Request?input.url:input);
      const kind=classify(url);
      if(!kind||abort.signal.aborted)return Reflect.apply(original,this,arguments);
      if(kind!=='playlist'){
        const signal=init?.signal||input?.signal;
        signal?.throwIfAborted();
        const [body,mime]=stub(kind);
        return new Response(body,{headers:{'Content-Type':mime,'Access-Control-Allow-Origin':'*'}});
      }
      const response=await Reflect.apply(original,this,arguments);
      if(response.status!==200||response.bodyUsed||Number(response.headers.get('content-length'))>1048576)return response;
      try{
        const copy=response.clone(),reader=copy.body?.getReader();
        if(!reader)return response;
        let size=0,text='';
        const decoder=new TextDecoder();
        for(;;){
          const {done,value}=await reader.read();
          if(done)break;
          if((size+=value.length)>1048576){reader.cancel().catch(()=>{});return response}
          text+=decoder.decode(value,{stream:true});
        }
        text+=decoder.decode();
        const edited=clean(text,response.url||url.href);
        if(edited===text)return response;
        const headers=new Headers(response.headers);
        for(const h of ['Content-Length','Content-Encoding','ETag'])headers.delete(h);
        const next=new Response(edited,{headers,status:response.status,statusText:response.statusText});
        for(const name of ['url','redirected','type'])Object.defineProperty(next,name,{value:response[name]});
        return next;
      }catch{return response}
    });
    const proto=XMLHttpRequest.prototype, playlists=new WeakMap();
    hook(proto,'open',original=>function(method,raw,...rest){
      const url=parse(raw),kind=classify(url);
      playlists.delete(this);
      if(kind&&!abort.signal.aborted){
        if(kind==='playlist')playlists.set(this,{url:url.href});
        else{
          const [body,mime]=stub(kind);
          return original.call(this,'GET','data:'+mime+','+encodeURIComponent(body),...rest);
        }
      }
      return Reflect.apply(original,this,arguments);
    });
    for(const name of ['response','responseText']){
      const desc=Object.getOwnPropertyDescriptor(proto,name);
      if(!desc?.get||!desc.configurable)continue;
      function get(){
        const data=desc.get.call(this), state=playlists.get(this);
        if(!state||this.readyState!==4||this.status!==200||typeof data!=='string'||abort.signal.aborted)return data;
        return state.value??=clean(data,this.responseURL||state.url);
      }
      Object.defineProperty(proto,name,{...desc,get});
      undo.push(()=>{if(Object.getOwnPropertyDescriptor(proto,name)?.get===get)Object.defineProperty(proto,name,desc)});
    }

    let frame=0;
    const hidden=new Map();
    function hiddenAncestor(el){
      if(!hidden.size)return false;
      for(let i=0;el&&i<8;i++,el=el.parentElement)if(hidden.has(el))return true;
      return false;
    }
    function conceal(el){
      if(hidden.has(el)||hidden.size>=64)return;
      hidden.set(el,[el.style.pointerEvents,el.style.getPropertyPriority('pointer-events'),el.style.display,el.style.getPropertyPriority('display'),label(el),el.getAttribute('href'),el.getAttribute('src')]);
      el.style.setProperty('pointer-events','none','important');
      el.style.setProperty('display','none','important');
    }
    function restore(el,[value,priority,display,displayPriority]){
      if(el.style.display==='none')el.style.setProperty('display',display,displayPriority);
      if(el.style.pointerEvents==='none')el.style.setProperty('pointer-events',value,priority);
    }
    function inspectLayer(el,stage,r){
      if(!el?.matches('a,div,iframe,aside,section,button,img,ins,span')||el.contains(stage)||hidden.has(el)||
         el.closest(protectedUi)||el.querySelector('video,audio,form,input,[role=slider]'))return;
      const css=getComputedStyle(el);
      if(css.display==='none'||css.visibility==='hidden'||!['fixed','absolute','sticky'].includes(css.position))return;
      const b=el.getBoundingClientRect();
      const overlap=Math.max(0,Math.min(b.right,r.right)-Math.max(b.left,r.left))*Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top));
      if(overlap<400||overlap<.35*b.width*b.height)return;
      const area=overlap/(r.width*r.height);
      const identity=label(el);
      const named=adElement(el);
      // Explicit ad containers may include images, close buttons and calls to action.
      // A nested ad link alone must never hide the entire player or its controls.
      if(named){conceal(el);return}
      if(controls.test(identity)||el.matches('[role],[aria-label],[tabindex],button')||el.querySelector('button,[role],input')||
         el.closest('.vjs-control-bar,.jw-controlbar,.plyr__controls,.ytp-chrome-bottom'))return;
      const anchor=el.matches('a[href]')?el:el.querySelector('a[href]');
      if(anchor&&(suspicious(anchor.href)||(anchor.target==='_blank'&&anchor.origin!==location.origin&&area>.45&&anchor.querySelector('img,picture')))&&area>.03){conceal(el);return}
      if(area<.65||css.pointerEvents==='none')return;
      const transparent=+css.opacity<=.05;
      const empty=!el.childElementCount&&!el.textContent.trim();
      if(!transparent&&(!empty||el.tagName==='IFRAME'||css.backgroundImage!=='none'||css.backgroundColor!=='rgba(0, 0, 0, 0)'))return;
      if(!transparent&&!anchor&&!el.hasAttribute('onclick')&&!/click|pop|advert|redirect|ad[-_]|[-_]ad/i.test(identity))return;
      if(el.matches('iframe')&&el.matches(stageSelector)&&!suspicious(el.src))return;
      conceal(el);
    }
    function inspect(){
      frame=0;
      for(const [el,old] of hidden){
        // Restore detached or repurposed nodes before a virtualized player reuses them.
        if(!el.isConnected||label(el)!==old[4]||el.getAttribute('href')!==old[5]||el.getAttribute('src')!==old[6]||el.style.display!=='none'||el.querySelector('video,audio,input')){
          restore(el,old);hidden.delete(el);
        }
      }
      const stages=document.querySelectorAll(stageSelector);
      let visible=0;
      for(const stage of stages){
        const r=stage.getBoundingClientRect();
        if(r.width<150||r.height<100||r.bottom<=0||r.right<=0||r.top>=innerHeight||r.left>=innerWidth)continue;
        if(++visible>6)break;
        const left=Math.max(0,r.left),top=Math.max(0,r.top);
        const width=Math.min(innerWidth,r.right)-left,height=Math.min(innerHeight,r.bottom)-top;
        const checked=new Set();
        const check=el=>{
          if(checked.has(el)||checked.size>=64)return;
          checked.add(el);inspectLayer(el,stage,r);
        };
        // Inspect siblings of video and embeds, including banners away from the center.
        for(let box=stage.parentElement,i=0;box&&i<3&&box!==document.documentElement;i++,box=box.parentElement){
          for(let n=box.lastElementChild,j=0;n&&j<20;n=n.previousElementSibling,j++){
            if(n!==stage&&!n.contains(stage)&&adElement(n))check(n);
          }
          if(box===document.body)break;
        }
        for(const [fx,fy] of [[.5,.5],[.5,.85],[.5,.15],[.15,.5],[.85,.5]]){
          for(const hit of document.elementsFromPoint(left+width*fx,top+height*fy)){
            if(hit===stage||hit.contains(stage))break;
            for(let el=hit,j=0;el&&j<4&&!el.contains(stage);el=el.parentElement,j++)check(el);
          }
        }
      }
    }
    function queue(){if(!frame&&!document.hidden)frame=requestAnimationFrame(inspect)}
    const observer=new MutationObserver(records=>{
      if(frame||document.hidden)return;
      if(!hidden.size&&!document.getElementsByTagName('video').length&&!document.getElementsByTagName('iframe').length)return;
      for(const rec of records){
        if(rec.type==='attributes'){
          if(hidden.has(rec.target)&&rec.attributeName==='style'&&rec.target.style.display==='none')continue;
          if(rec.attributeName==='style'){
            if(['fixed','absolute'].includes(rec.target.style.position)&&adElement(rec.target))return queue();
            continue;
          }
          if(rec.target.matches(stageSelector)||hidden.has(rec.target)||adElement(rec.target))return queue();
        }else{
          if(hidden.has(rec.target)||hidden.size&&rec.removedNodes.length)return queue();
          for(const n of rec.addedNodes)if(n.nodeType===1&&!n.matches('script,style,link,meta,source,track'))return queue();
        }
      }
    });
    const listen={passive:true,signal:abort.signal};
    function watch(){
      observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class','id','src','href','style']});
      document.addEventListener('loadedmetadata',queue,{...listen,capture:true});
      document.addEventListener('visibilitychange',queue,listen);
      window.addEventListener('resize',queue,listen);
      document.addEventListener('fullscreenchange',queue,listen);
      queue();
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch,{...listen,once:true});
    else watch();
    Object.defineProperty(window,'__mpPlayerShield',{value:true,configurable:true});
    if(stopKey)addEventListener(stopKey,()=>{
      abort.abort();observer.disconnect();cancelAnimationFrame(frame);
      for(const [el,old] of hidden)restore(el,old);
      hidden.clear();for(const f of undo.reverse())f();
      delete window.__mpPlayerShield;
    },{once:true});
  }
  if(typeof inkAndroidPlayer!=='undefined'){if(inkAndroidPlayer)start();return}
  // Registration order can differ between Chromium builds.
  addEventListener('ink-player-enable',e=>{if(typeof e.detail==='string'&&/^ink-p-[0-9a-f]{32}$/.test(e.detail))start(e.detail)});
  dispatchEvent(new Event('ink-player-ready'));
})();
