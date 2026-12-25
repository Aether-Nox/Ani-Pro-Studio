// MAIN world. Registered dynamically on granted sites in MV3 (0ms startup race). Android supplies its own policy.
(() => {
  'use strict';
  const vast = '<?xml version="1.0" encoding="UTF-8"?><VAST version="3.0"/>';
  const adHost = /(?:^|\.)(?:proxy\.cdn\.yandex\.net|an\.yandex\.ru|mc\.yandex\.ru|adfox\.(?:ru|net)|imasdk\.googleapis\.com|doubleclick\.net|googlesyndication\.com|popads\.net|adsterra\.com|popcash\.net|exoclick\.com|exosrv\.com|realsrv\.com|exdynsrv\.com|magsrv\.com|juicyads\.com|trafficjunky\.net|hilltopads\.net|clickadu\.com|propellerads\.com|monetag\.com|acscdn\.com|adsco\.re|adspyglass\.com|tsyndicate\.com|adtng\.com|onclkds\.com|profitablegatecpm\.com|highperformanceformat\.com|effectivegatecpm\.com|springserve\.com|spotxchange\.com|fwmrm\.net|innovid\.com|aniview\.com|vidazoo\.com|vidoomy\.com|connatix\.com|lkqd\.net|2mdn\.net|adsrvr\.org|pubmatic\.com|rubiconproject\.com|openx\.net|smartadserver\.com|mgid\.com)$/i;
  const tag = /(?:^|[/?&._=-])(?:vast\d*|vmap|adtag|adfox|preroll|midroll|postroll|vpaid|adbreak|adpod|adschedule|outstream|gampad|pubads|ima3|ssai|adunit)(?:$|[/?&._=-])/i;
  const adPath = /(?:^|\/)(?:ads?|adfox|adserver|pagead|popunder|adclick|clickunder|adredirect|adsterra|popads|preroll|midroll|postroll|vast|vpaid)(?:[./_-]|$)/i;
  const segAdPath = /\/(?:ads?|adserver|adfox|preroll|midroll|postroll|promo|sponsor|vast|bumper|stitched)\//i;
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

  // Strip closed SSAI ad blocks (CUE-OUT/CUE-IN, SCTE-35/interstitial DATERANGE,
  // and pre-roll/mid-roll/post-roll DISCONTINUITY ad spans) while preserving
  // content #EXT-X-KEY / #EXT-X-MAP headers and avoiding master/LL-HLS/byte-range corruption.
  function clean(text,base){
    if(typeof text!=='string'||text.length>1048576||!text.startsWith('#EXTM3U')||
       !text.includes('#EXTINF:')||
       !/#EXT-X-(?:CUE-OUT|DISCONTINUITY|DATERANGE)/.test(text)||
       /^#EXT-X-(?:BYTERANGE|PART|SKIP|STREAM-INF|I-FRAMES-ONLY|GAP|PRELOAD-HINT)[:\r\n]/m.test(text))return text;
    const nl=text.includes('\r\n')?'\r\n':'\n';
    const lines=text.split(/\r?\n/);

    // Pass 1: Determine majority content host and whether content uses encryption.
    const hostCounts=new Map();
    let encryptedCount=0, totalSegs=0, currentKey='';
    for(const raw of lines){
      const l=raw.trim();
      if(l.startsWith('#EXT-X-KEY:')){currentKey=l;continue}
      if(!l||l.startsWith('#'))continue;
      totalSegs++;
      if(currentKey&&!/METHOD=NONE/i.test(currentKey))encryptedCount++;
      try{
        const h=new URL(l,base).hostname.toLowerCase();
        hostCounts.set(h,(hostCounts.get(h)||0)+1);
      }catch{}
    }
    let mainHost='', maxHostCount=0;
    for(const [h,c] of hostCounts)if(c>maxHostCount){maxHostCount=c;mainHost=h}
    const contentEncrypted=totalSegs>0&&encryptedCount>totalSegs*0.5;

    // Pass 2: Handle explicit #EXT-X-CUE-OUT ... #EXT-X-CUE-IN blocks first.
    const cueOut=[];
    let removed=false, activeKey='', activeMap='', needKeyRestore=false, needMapRestore=false;
    for(let i=0;i<lines.length;i++){
      const raw=lines[i], t=raw.trim();
      if(t.startsWith('#EXT-X-KEY:'))activeKey=raw;
      else if(t.startsWith('#EXT-X-MAP:'))activeMap=raw;
      const cue=/^#EXT-X-CUE-OUT(?::|$)/.test(t);
      const dateAd=/^#EXT-X-DATERANGE:.*(?:SCTE35-OUT|CLASS="com\.apple\.hls\.interstitial"|X-AD-)/i.test(t);
      if(!cue&&!dateAd){
        if(needKeyRestore&&t.startsWith('#EXTINF:')&&activeKey){cueOut.push(activeKey);needKeyRestore=false}
        if(needMapRestore&&t.startsWith('#EXTINF:')&&activeMap){cueOut.push(activeMap);needMapRestore=false}
        cueOut.push(raw);continue;
      }
      const savedKey=activeKey, savedMap=activeMap;
      let j=i+1, count=0, metadata=0, keyChanged=false, mapChanged=false;
      for(;j<lines.length;j++){
        const l=lines[j].trim();
        if(cue?/^#EXT-X-CUE-IN(?::|$)/.test(l):/^#EXT-X-(?:CUE-IN|DISCONTINUITY)(?::|$)/.test(l))break;
        if(/^#EXT-X-CUE-OUT(?::|$)/.test(l))return text;
        if(l.startsWith('#EXT-X-KEY:'))keyChanged=true;
        if(l.startsWith('#EXT-X-MAP:'))mapChanged=true;
        if(l.startsWith('#EXTINF:'))metadata++;
        if(!l||l.startsWith('#'))continue;
        count++;
      }
      if(j===lines.length||!count||metadata!==count){cueOut.push(raw);continue}
      activeKey=savedKey; activeMap=savedMap;
      if(keyChanged)needKeyRestore=true;
      if(mapChanged)needMapRestore=true;
      i=j; removed=true;
    }

    // Pass 3: Split by #EXT-X-DISCONTINUITY to strip pre-roll, mid-roll, and post-roll ad spans.
    const working=removed?cueOut:lines;
    const discIdx=[];
    for(let i=0;i<working.length;i++)if(working[i].trim()==='#EXT-X-DISCONTINUITY')discIdx.push(i);
    if(!discIdx.length)return removed&&working.some(x=>x.startsWith('#EXTINF:'))?working.join(nl):text;

    // Preserve playlist header lines before first #EXTINF / #EXT-X-DISCONTINUITY.
    let firstBody=0;
    while(firstBody<working.length&&!working[firstBody].trim().startsWith('#EXTINF:')&&working[firstBody].trim()!=='#EXT-X-DISCONTINUITY')firstBody++;
    const header=working.slice(0,firstBody);
    const spans=[];
    let startIdx=firstBody;
    for(const idx of discIdx){
      spans.push({lines:working.slice(startIdx,idx), afterDisc:startIdx>firstBody});
      startIdx=idx+1;
    }
    spans.push({lines:working.slice(startIdx), afterDisc:true});

    function analyzeSpan(spanLines){
      let count=0, metadata=0, bad=0, diffHost=0, dur=0, hasNoneKey=false, lastKey='', lastMap='';
      for(const raw of spanLines){
        const l=raw.trim();
        if(l.startsWith('#EXT-X-KEY:')){lastKey=raw;if(/METHOD=NONE/i.test(l))hasNoneKey=true;continue}
        if(l.startsWith('#EXT-X-MAP:')){lastMap=raw;continue}
        if(l.startsWith('#EXTINF:')){
          metadata++;
          const d=parseFloat(l.slice(8));
          if(Number.isFinite(d))dur+=d;
          continue;
        }
        if(!l||l.startsWith('#'))continue;
        count++;
        let u; try{u=new URL(l,base)}catch{return {valid:false}}
        const h=u.hostname.toLowerCase();
        if(mainHost&&h!==mainHost)diffHost++;
        if(adHost.test(h)||segAdPath.test(u.pathname))bad++;
      }
      return {valid:count>0&&metadata===count,count,bad,diffHost,dur,hasNoneKey,lastKey,lastMap};
    }

    const out=[...header];
    let lastContentKey='', lastContentMap='';
    for(const h of header){
      const t=h.trim();
      if(t.startsWith('#EXT-X-KEY:'))lastContentKey=h;
      else if(t.startsWith('#EXT-X-MAP:'))lastContentMap=h;
    }
    let keptSpans=0, droppedPrev=false;
    for(let s=0;s<spans.length;s++){
      const sp=spans[s], info=analyzeSpan(sp.lines);
      const isEdge=s===0||s===spans.length-1;
      const isAdSpan=info.valid&&(
        info.bad===info.count ||
        (!isEdge && info.dur>0 && info.dur<=90 && info.diffHost===info.count && (info.bad>0 || (contentEncrypted&&info.hasNoneKey)))
      );
      if(isAdSpan){removed=true;droppedPrev=true;continue}
      if(keptSpans>0&&sp.afterDisc)out.push('#EXT-X-DISCONTINUITY');
      if(droppedPrev){
        if(lastContentKey&&!sp.lines.some(l=>l.trim().startsWith('#EXT-X-KEY:')))out.push(lastContentKey);
        if(lastContentMap&&!sp.lines.some(l=>l.trim().startsWith('#EXT-X-MAP:')))out.push(lastContentMap);
        droppedPrev=false;
      }
      if(info.lastKey)lastContentKey=info.lastKey;
      if(info.lastMap)lastContentMap=info.lastMap;
      out.push(...sp.lines);
      keptSpans++;
    }
    return removed&&out.some(x=>x.startsWith('#EXTINF:'))?out.join(nl):text;
  }

  let bindStopKey=null;

  function start(stopKey){
    if(window.__mpPlayerShield===true){
      if(stopKey&&bindStopKey)bindStopKey(stopKey);
      return;
    }
    const undo=[], abort=new AbortController();
    const hook=(obj,key,wrap)=>{
      if(!obj)return;
      const previous=obj[key];
      if(typeof previous!=='function')return;
      const fn=wrap(previous);
      try{obj[key]=fn;undo.push(()=>{if(obj[key]===fn)obj[key]=previous})}catch{}
    };
    const embedded=window!==window.top;
    const frameHint=/(?:^|[./_-])(?:embed-?\d*|player|stream|video|play|watch|shell\.php)(?:[./_?#-]|$)|(?:^|\/)(?:e|f|v|d)(?:\/|$)/i;
    const player=()=>embedded&&(frameHint.test(location.hostname+location.pathname)||!!document.querySelector('video'));
    const suspicious=v=>{const u=parse(v);return !!u&&(adHost.test(u.hostname)||adPath.test(u.pathname))};
    const stageSelector='video,iframe[src*="embed" i],iframe[src*="player" i],iframe[allowfullscreen],iframe[allow*="fullscreen" i]';
    const protectedUi='form,input,select,textarea,[contenteditable],#gemini-manga-hud,.gemini-translation-overlay,[role=slider],[role=menu],dialog';
    const controlBars='.vjs-control-bar,.jw-controlbar,.plyr__controls,.art-bottom,.shaka-controls-button-panel,.ytp-chrome-bottom';
    const adLabel=/(?:^|[\s_-])(?:advertisement|sponsored|ad[-_ ]?(?:overlay|slot|popup|banner|container|layer|click|unit|wrap)|ima[-_]?(?:container|ad)|vast[-_]?overlay|preroll|midroll|postroll|clickunder|popunder)(?:$|[\s_-]|\d)/i;
    const controls=/(?:^|[\s_-])(?:controls?|pause|play|seek|caption|subtitle|fullscreen|poster|gesture|volume|settings|skip|login|consent|captcha|cast|quality|episode|chapter)(?:$|[\s_-])/i;
    const label=el=>[el.id,el.getAttribute('class'),el.getAttribute('aria-label'),el.getAttribute('title')].join(' ');
    const adElement=el=>adLabel.test(label(el))||el.hasAttribute('data-ad-slot')||el.hasAttribute('data-ad-client')||
      (el.matches('a[href],iframe[src]')&&suspicious(el.href||el.src));

    function isNearTransparentBg(bg){
      if(!bg||bg==='transparent'||bg==='rgba(0, 0, 0, 0)')return true;
      const m=/^rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*([0-9.]+)\s*\)$/i.exec(bg);
      return !!m&&parseFloat(m[1])<=0.08;
    }

    let tappedUntil=0;
    function isPlayerGesture(target,event){
      if(!target?.closest||target.closest(protectedUi))return false;
      if(target.closest('video'))return true;
      const box=target.closest('[class*="player" i],[id*="player" i],.video-js,.jwplayer,.plyr,.artplayer-app,[data-player]');
      if(box?.querySelector(stageSelector)&&!target.closest('a[href]'))return true;
      // Check underneath transparent overlays positioned over a video stage.
      const pt=event?.touches?.[0]||event?.changedTouches?.[0]||event;
      if(pt&&Number.isFinite(pt.clientX)&&Number.isFinite(pt.clientY)){
        for(const hit of document.elementsFromPoint(pt.clientX,pt.clientY)){
          if(hit.matches?.(stageSelector))return true;
        }
      }
      return false;
    }
    const liveTap=()=>performance.now()<tappedUntil;
    const unsafe=a=>a instanceof HTMLAnchorElement&&(
      ((embedded||liveTap())&&suspicious(a.href))||
      ((player()||liveTap())&&!a.hasAttribute('download')&&
        (/^_(blank|top|parent)$/i.test(a.target)||!/^https?:$/i.test(a.protocol)||a.origin!==location.origin)));

    function isOverlayAnchor(a){
      if(!(a instanceof HTMLAnchorElement))return false;
      if(!a.textContent.trim())return true;
      const css=getComputedStyle(a);
      if(css.position==='fixed'||css.position==='absolute'){
        const b=a.getBoundingClientRect();
        for(const stage of document.querySelectorAll(stageSelector)){
          const r=stage.getBoundingClientRect();
          if(r.width<150||r.height<100)continue;
          const ov=Math.max(0,Math.min(b.right,r.right)-Math.max(b.left,r.left))*Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top));
          if(ov>0.25*r.width*r.height)return true;
        }
      }
      return false;
    }

    hook(window,'open',original=>function(url,...args){
      if(!abort.signal.aborted&&(player()||(embedded&&suspicious(url))||liveTap()))return null;
      return Reflect.apply(original,this,arguments);
    });
    hook(HTMLElement.prototype,'click',original=>function(){
      if(!abort.signal.aborted&&unsafe(this))return;
      return Reflect.apply(original,this,arguments);
    });
    hook(HTMLFormElement.prototype,'submit',original=>function(){
      if(!abort.signal.aborted&&/^_(blank|top|parent)$/i.test(this.target||'')&&
         (player()||liveTap()||(embedded&&suspicious(this.action))))return;
      return Reflect.apply(original,this,arguments);
    });
    hook(EventTarget.prototype,'dispatchEvent',original=>function(event){
      if(!abort.signal.aborted&&event instanceof MouseEvent&&event.type==='click'&&unsafe(this))return false;
      return Reflect.apply(original,this,arguments);
    });

    function guard(event){
      const target=event.target;
      if(!target?.closest)return;
      if(event.isTrusted&&isPlayerGesture(target,event))tappedUntil=performance.now()+900;
      else if(event.isTrusted&&event.type==='click')tappedUntil=0;
      const a=target.closest('a[href]');
      if((unsafe(a)&&(!event.isTrusted||suspicious(a.href)||player()||isOverlayAnchor(a)))||hiddenAncestor(target)){
        event.preventDefault();event.stopImmediatePropagation();
      }
    }
    for(const type of ['pointerdown','pointerup','mousedown','mouseup','touchstart','touchend','click','auxclick']){
      addEventListener(type,guard,{capture:true,signal:abort.signal});
    }

    // Intercept cancelable ad redirects that skip anchors/window.open entirely.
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
      if(abort.signal.aborted)return Reflect.apply(original,this,arguments);
      if(kind&&kind!=='playlist'){
        const signal=init?.signal||input?.signal;
        signal?.throwIfAborted();
        const [body,mime]=stub(kind);
        return new Response(body,{headers:{'Content-Type':mime,'Access-Control-Allow-Origin':'*'}});
      }
      const response=await Reflect.apply(original,this,arguments);
      const ct=(response.headers.get('content-type')||'').toLowerCase();
      const isPlaylist=kind==='playlist'||ct.includes('mpegurl');
      if(!isPlaylist||response.status!==200||response.bodyUsed||Number(response.headers.get('content-length'))>1048576)return response;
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
        const edited=clean(text,response.url||url?.href||document.baseURI);
        if(edited===text)return response;
        const headers=new Headers(response.headers);
        for(const h of ['Content-Length','Content-Encoding','ETag'])headers.delete(h);
        const next=new Response(edited,{headers,status:response.status,statusText:response.statusText});
        for(const name of ['url','redirected','type'])Object.defineProperty(next,name,{value:response[name]});
        return next;
      }catch{return response}
    });

    // CSP-safe XMLHttpRequest interception (avoids data: URIs blocked by strict connect-src CSP).
    const proto=XMLHttpRequest.prototype, playlists=new WeakMap(), stubbed=new WeakMap();
    hook(proto,'open',original=>function(method,raw,...rest){
      const url=parse(raw),kind=classify(url);
      playlists.delete(this);
      stubbed.delete(this);
      if(kind&&!abort.signal.aborted){
        if(kind==='playlist'){
          playlists.set(this,{url:url.href});
        }else{
          const [body,mime]=stub(kind);
          stubbed.set(this,{kind,body,mime,url:url.href,readyState:1,status:0,statusText:'',aborted:false,done:false});
          return;
        }
      }
      return Reflect.apply(original,this,arguments);
    });
    hook(proto,'setRequestHeader',original=>function(){
      if(stubbed.has(this))return;
      return Reflect.apply(original,this,arguments);
    });
    hook(proto,'overrideMimeType',original=>function(){
      if(stubbed.has(this))return;
      return Reflect.apply(original,this,arguments);
    });
    hook(proto,'abort',original=>function(){
      const st=stubbed.get(this);
      if(st){st.aborted=true;st.readyState=0;return}
      return Reflect.apply(original,this,arguments);
    });
    hook(proto,'getResponseHeader',original=>function(name){
      const st=stubbed.get(this);
      if(st)return String(name||'').toLowerCase()==='content-type'?st.mime:null;
      return Reflect.apply(original,this,arguments);
    });
    hook(proto,'getAllResponseHeaders',original=>function(){
      const st=stubbed.get(this);
      if(st)return 'content-type: '+st.mime+'\r\n';
      return Reflect.apply(original,this,arguments);
    });
    hook(proto,'send',original=>function(){
      const st=stubbed.get(this);
      if(!st)return Reflect.apply(original,this,arguments);
      queueMicrotask(()=>{
        if(st.aborted||abort.signal.aborted)return;
        st.readyState=4;st.status=200;st.statusText='OK';st.done=true;
        try{this.dispatchEvent(new Event('readystatechange'))}catch{}
        try{this.dispatchEvent(new ProgressEvent('load',{lengthComputable:true,loaded:st.body.length,total:st.body.length}))}catch{}
        try{this.dispatchEvent(new ProgressEvent('loadend',{lengthComputable:true,loaded:st.body.length,total:st.body.length}))}catch{}
      });
    });

    const overrideGetter=(name,fn)=>{
      const desc=Object.getOwnPropertyDescriptor(proto,name);
      if(!desc?.get||!desc.configurable)return;
      function get(){return fn.call(this,desc.get)}
      Object.defineProperty(proto,name,{...desc,get});
      undo.push(()=>{if(Object.getOwnPropertyDescriptor(proto,name)?.get===get)Object.defineProperty(proto,name,desc)});
    };
    overrideGetter('readyState',function(orig){return stubbed.has(this)?stubbed.get(this).readyState:orig.call(this)});
    overrideGetter('status',function(orig){return stubbed.has(this)?stubbed.get(this).status:orig.call(this)});
    overrideGetter('statusText',function(orig){return stubbed.has(this)?stubbed.get(this).statusText:orig.call(this)});
    overrideGetter('responseURL',function(orig){return stubbed.has(this)?stubbed.get(this).url:orig.call(this)});
    overrideGetter('responseXML',function(orig){
      const st=stubbed.get(this);
      if(!st)return orig.call(this);
      if(!st.done||st.kind!=='xml')return null;
      return st.xml??=(new DOMParser().parseFromString(st.body,'application/xml'));
    });
    for(const name of ['response','responseText']){
      overrideGetter(name,function(orig){
        const st=stubbed.get(this);
        if(st){
          if(!st.done)return '';
          if(name==='response'&&this.responseType==='document'&&st.kind==='xml'){
            return st.xml??=(new DOMParser().parseFromString(st.body,'application/xml'));
          }
          return st.body;
        }
        const data=orig.call(this), state=playlists.get(this);
        if(!state){
          if(this.readyState===4&&this.status===200&&typeof data==='string'&&data.startsWith('#EXTM3U')&&!abort.signal.aborted){
            const edited=clean(data,this.responseURL||document.baseURI);
            if(edited!==data){playlists.set(this,{url:this.responseURL||document.baseURI,value:edited});return edited}
          }
          return data;
        }
        if(this.readyState!==4||this.status!==200||typeof data!=='string'||abort.signal.aborted)return data;
        return state.value??=clean(data,this.responseURL||state.url);
      });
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

    // Safe inline video-ad auto-skipper: only acts when explicit player ad-state markers are set.
    function skipInlineAd(){
      const adPlayer=document.querySelector('.ad-showing,.ad-interrupting,.vjs-ad-playing,.jw-flag-ads');
      if(!adPlayer)return;
      const v=adPlayer.querySelector('video');
      if(v&&!v.paused){
        if(!v.muted)v.muted=true;
        if(Number.isFinite(v.duration)&&v.duration>0&&v.currentTime<v.duration-0.25){
          try{v.currentTime=v.duration}catch{}
        }
      }
      const skipBtn=adPlayer.querySelector('.ytp-skip-ad-button,.ytp-ad-skip-button-modern,.jw-skip,.vjs-ad-skip-button');
      if(skipBtn&&typeof skipBtn.click==='function'){
        try{skipBtn.click()}catch{}
      }
    }

    function inspectLayer(el,stage,r){
      if(!el?.matches('a,div,iframe,aside,section,button,img,ins,span')||el.contains(stage)||hidden.has(el)||
         el.closest(protectedUi)||el.closest(controlBars)||el.querySelector('video,audio,form,input,[role=slider]'))return;
      const css=getComputedStyle(el);
      if(css.display==='none'||css.visibility==='hidden'||!['fixed','absolute','sticky'].includes(css.position))return;
      const b=el.getBoundingClientRect();
      const overlap=Math.max(0,Math.min(b.right,r.right)-Math.max(b.left,r.left))*Math.max(0,Math.min(b.bottom,r.bottom)-Math.max(b.top,r.top));
      if(overlap<400||overlap<.35*b.width*b.height)return;
      const area=overlap/(r.width*r.height);
      const identity=label(el);
      const named=adElement(el);
      if(named){conceal(el);return}
      const z=Number(css.zIndex)||0;
      const anchor=el.matches('a[href]')?el:el.querySelector('a[href]');
      const extIframe=el.matches('iframe[src]')?el:el.querySelector('iframe[src]');
      const extImg=el.querySelector('img[src]');
      const isCrossOrigin=u=>{const p=parse(u);return !!p&&/^https?:$/.test(p.protocol)&&p.origin!==location.origin};

      // High-z-index ad overlays with fake close/skip buttons over the player.
      if(z>=999&&!controls.test(identity)&&!el.querySelector(controlBars)&&(
        (anchor&&(suspicious(anchor.href)||isCrossOrigin(anchor.href)))||
        (extIframe&&!extIframe.matches(stageSelector)&&(suspicious(extIframe.src)||isCrossOrigin(extIframe.src)))||
        (extImg&&area>.15&&anchor&&isCrossOrigin(anchor.href))
      )){conceal(el);return}

      if(controls.test(identity)||el.matches('[role],[aria-label],[tabindex],button')||el.querySelector('button,[role],input'))return;
      if(anchor&&(suspicious(anchor.href)||(anchor.target==='_blank'&&anchor.origin!==location.origin&&area>.45&&anchor.querySelector('img,picture')))&&area>.03){conceal(el);return}
      if(area<.5||css.pointerEvents==='none')return;
      const transparent=+css.opacity<=.05;
      const bgClear=css.backgroundImage==='none'&&isNearTransparentBg(css.backgroundColor);
      const empty=!el.childElementCount&&!el.textContent.trim();
      const singleChildTrap=el.childElementCount===1&&!el.textContent.trim()&&el.firstElementChild?.matches('a,div,span');
      if(el.matches('iframe')&&el.matches(stageSelector)&&!suspicious(el.src))return;
      if(transparent){conceal(el);return}
      if(bgClear&&(empty||singleChildTrap)&&el.tagName!=='IFRAME'&&(css.position==='fixed'||css.position==='absolute')){
        conceal(el);
      }
    }

    function inspect(){
      frame=0;
      skipInlineAd();
      for(const [el,old] of hidden){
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
          if(rec.target.matches(stageSelector)||hidden.has(rec.target)||adElement(rec.target)||
             rec.target.matches?.('.ad-showing,.ad-interrupting,.vjs-ad-playing,.jw-flag-ads'))return queue();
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
      document.addEventListener('play',queue,{...listen,capture:true});
      document.addEventListener('visibilitychange',queue,listen);
      window.addEventListener('resize',queue,listen);
      document.addEventListener('fullscreenchange',queue,listen);
      queue();
    }
    if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch,{...listen,once:true});
    else watch();
    Object.defineProperty(window,'__mpPlayerShield',{value:true,configurable:true});

    let boundKey='';
    function teardown(){
      bindStopKey=null;
      abort.abort();observer.disconnect();cancelAnimationFrame(frame);
      for(const [el,old] of hidden)restore(el,old);
      hidden.clear();for(const f of undo.reverse())f();
      delete window.__mpPlayerShield;
    }
    bindStopKey=key=>{
      if(!key||boundKey===key)return;
      boundKey=key;
      addEventListener(key,teardown,{once:true,signal:abort.signal});
    };
    if(stopKey)bindStopKey(stopKey);
  }

  if(typeof inkAndroidPlayer!=='undefined'){if(inkAndroidPlayer)start();return}
  // Start synchronously at document_start on desktop MV3 (dynamically registered only when Shield is enabled).
  // player-bridge.js binds the private stop token and tears it down if the parent tab is paused/temp-allowed.
  start();
  addEventListener('ink-player-enable',e=>{
    if(typeof e.detail==='string'&&/^ink-p-[0-9a-f]{32}$/.test(e.detail))start(e.detail);
  });
  dispatchEvent(new Event('ink-player-ready'));
})();