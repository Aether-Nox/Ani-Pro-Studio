// Native code pulls each tile only after a toolbar tap. No JavaScript-to-native bridge.
(() => {
  if (window.__mpReader) return;
  const overlays = new Map(), completed = new WeakMap();
  let jobs = [], raf = 0;
  let original=false;
  function toggleOriginal(){original=!original;for(const wrap of overlays.values())theme(wrap)}
  let capturing=false, dark=matchMedia('(prefers-color-scheme: dark)').matches;
  function setDark(value) {
    dark=!!value;
    for(const wrap of overlays.values()) theme(wrap);
  }
  function theme(wrap){
    wrap.style.setProperty('--mp-paper',dark?'#191e28':'#fff');
    wrap.style.setProperty('--mp-text',dark?'#f4f0ea':'#111');
    wrap.style.setProperty('visibility',(capturing||original)?'hidden':'visible','important');
  }
  function hideOverlays(){
    capturing=true;
    for(const wrap of overlays.values()) theme(wrap);
    return true;
  }
  function restoreOverlays(){
    capturing=false;
    for(const wrap of overlays.values()) theme(wrap);
  }
  function fit(box){
    if(!box.clientWidth||!box.clientHeight)return;
    let lo=5,hi=22;
    while(lo<hi){
      const mid=(lo+hi+1)>>1;
      box.style.fontSize=mid+'px';
      if(box.scrollHeight>box.clientHeight||box.scrollWidth>box.clientWidth)hi=mid-1;
      else lo=mid;
    }
    box.style.fontSize=lo+'px';
  }
  // Store source pixels, independent of viewport height or mode-specific padding.
  function gaps(img,stamp,start,end){
    const done=completed.get(img), ranges=[];
    if(done?.src===stamp)for(const [a,b] of done.ranges){
      if(a>=end)break;
      if(start<a)ranges.push([start,a]);
      start=Math.max(start,b);
    }
    if(start<end)ranges.push([start,end]);
    return ranges;
  }
  function mark(j){
    const a=Math.max(j.start,Math.round(j.y)), b=Math.min(j.end,Math.round(j.bottom));
    if(b<=a)return;
    let done=completed.get(j.img);
    if(done?.src!==j.stamp)completed.set(j.img,done={src:j.stamp,ranges:[]});
    const merged=[];
    for(const range of [...done.ranges,[a,b]].sort((x,y)=>x[0]-y[0])){
      const last=merged.at(-1);
      if(last&&last[1]>=range[0])last[1]=Math.max(last[1],range[1]);
      else merged.push(range);
    }
    done.ranges=merged;
  }
  function source(img) {
    // Responsive WEBTOON images change resolution when entering the viewport.
    return lazyURL(img) || (img.classList.contains('_checkVisible') && img.src) || img.currentSrc || img.src || img;
  }
  function paint(wrap,pos,translated){
      const box = document.createElement('div');
      box.pos = pos;
      box.style.cssText='position:absolute;background:var(--mp-paper);color:var(--mp-text);display:grid;place-content:center;overflow-wrap:anywhere;white-space:normal;text-align:center;font:600 12px/1.15 system-ui,sans-serif;padding:2px;box-sizing:border-box;overflow:hidden;border-radius:3px';
      ['left','top','width','height'].forEach((key,i)=>box.style[key]=pos[i]+'%');
      box.textContent=translated;
      box.title=translated;
      wrap.appendChild(box);
  }
  function sync() {
    raf = 0;
    for (const [img, wrap] of overlays) {
      if (!img.isConnected || wrap.source !== source(img)) {
        wrap.remove();
        overlays.delete(img);
        completed.delete(img);
        resize.unobserve(img);
        continue;
      }
      const r = img.getBoundingClientRect();
      if(lazyURL(img)||r.bottom < -innerHeight || r.top > 2*innerHeight){
        if(!wrap.parked){wrap.parked=true;wrap.replaceChildren();wrap.remove()}
        continue;
      }
      if(wrap.parked){
        wrap.parked=false;
        wrap.size=wrap.last='';
        for(const row of wrap.rows)paint(wrap,row.pos,row.translated);
        document.documentElement.appendChild(wrap);
      }
      const next = [r.left + scrollX, r.top + scrollY, r.width, r.height].join(',');
      if (next === wrap.last) continue;
      wrap.last = next;
      Object.assign(wrap.style, {left:(r.left + scrollX)+'px',top:(r.top + scrollY)+'px',
        width:r.width+'px',height:r.height+'px'});
      const size=r.width+','+r.height;
      if(wrap.size!==size){wrap.size=size; for(const box of wrap.children)fit(box)}
    }
  }
  function schedule() { if (!document.hidden && overlays.size && !raf) raf = requestAnimationFrame(sync); }
  const resize = new ResizeObserver(schedule);
  resize.observe(document.documentElement);
  const mutations=new MutationObserver(schedule);
  const watch=()=>mutations.observe(document.documentElement, {
    subtree:true, childList:true, attributes:true, attributeFilter:['class','style','src','srcset']
  });
  watch();
  document.addEventListener('visibilitychange',()=>{if(document.hidden)mutations.disconnect();else{watch();schedule()}});
  for (const type of ['resize','scroll','load']) addEventListener(type,schedule,{capture:true,passive:true});


  // Keep the inventory as DOM references only. At most two detached images
  // and two bounded JPEG tiles are active. No URLs cross the native bridge.
  let hybrid;
  function lazyURL(img){
    if(img.tagName!=='IMG'||img.naturalWidth>=120)return '';
    const value=img.dataset.src||img.dataset.lazySrc||img.dataset.original||img.getAttribute('data-url');
    if(!value)return '';
    try{
      const url=new URL(value,document.baseURI);
      if(url.protocol==='https:'&&!url.username&&!url.password)return url.href;
    }catch{}
    return '';
  }
  function scopeForPage(){
    return document.querySelector('.zao-surface .zao-image')?.closest('.zao-surface') ||
      document.querySelector('#_viewer ._checkVisible')?.closest('#_viewer') ||
      document.querySelector('#chapter-reader, #readerarea, .reading-content, .chapter-images') || document;
  }
  function eligible(img){
    if(img.closest('.zao-html-container,[hidden],[aria-hidden="true"],.mp-android-overlay,header,footer,aside,nav'))return false;
    const r=img.getBoundingClientRect();
    if(r.width<180||r.right<=0||r.left>=innerWidth)return false;
    const lazy=lazyURL(img)||img.loading==='lazy'||img.classList.contains('_checkVisible');
    return (r.height>=180||lazy&&r.height<=2) && (lazy||getComputedStyle(img).visibility!=='hidden');
  }
  function scrollParent(img){
    for(let el=img?.parentElement;el&&el!==document.body;el=el.parentElement){
      if(el.clientHeight>100 && /auto|scroll/.test(getComputedStyle(el).overflowY))return el;
    }
    return document.scrollingElement;
  }
  function inventory(h){
    const scope=scopeForPage();
    let count=0;
    for(const img of scope.querySelectorAll('img,canvas')){
      if(!eligible(img))continue;
      const stamp=source(img);
      if(h.seen.get(img)===stamp)continue;
      if(h.queue.length>=500)break;
      h.seen.set(img,stamp);
      h.queue.push({img,stamp});
      count++;
    }
    return count;
  }
  function hybridBegin(){
    finish();
    const h=hybrid={queue:[],seen:new WeakMap(),restricted:new WeakSet(),loading:new Set(),
      blocked:new Set(),failed:0,quiet:0,needsScroll:false,scrolling:false};
    inventory(h);
    h.root=scrollParent(h.queue[0]?.img);
    h.nested=h.root!==document.scrollingElement;
    h.input=()=>{
      if(h.scrolling)h.interrupted=true;
    };
    for(const type of ['touchstart','wheel','pointerdown'])addEventListener(type,h.input,true);
    return h.queue.length;
  }
  function resetHybrid(){
    const h=hybrid;
    if(!h)return;
    hybrid=null;
    for(const type of ['touchstart','wheel','pointerdown'])removeEventListener(type,h.input,true);
    for(const stop of [...h.loading])stop();
    restoreReading(h);
  }
  function restoreReading(h){
    if(h.scrolling&&!h.interrupted)h.root.scrollTo({top:h.origin,behavior:'instant'});
    h.scrolling=false;
  }
  function startScroll(h){
    if(!h.scrolling){
      h.scrolling=true;
      h.origin=h.root.scrollTop;
    }
  }
  function readable(img){
    const c=document.createElement('canvas');
    try{
      c.width=c.height=1;
      const ctx=c.getContext('2d');
      ctx.drawImage(img,0,0,1,1);
      ctx.getImageData(0,0,1,1);
      return true;
    }catch{return false}
    finally{c.width=c.height=0}
  }
  // A transparent pixel with no public image URL needs the site's own loader.
  // Expose that location briefly and return to the reader before inference.
  function placeholder(img){
    return img.tagName==='IMG'&&img.naturalWidth<120&&!lazyURL(img)&&
      (!img.getAttribute('src')||img.complete||img.classList.contains('_checkVisible'))&&
      !(img.loading==='lazy'&&img.src&&!img.complete);
  }
  function probe(h,img){
    const root=h.root;
    startScroll(h);
    h.probe={img,height:root.scrollHeight,ticks:0};
    h.growthTries=0;
    const top=root===document.scrollingElement?0:root.getBoundingClientRect().top;
    const y=img?root.scrollTop+img.getBoundingClientRect().top-top-40:root.scrollHeight;
    root.scrollTo({top:Math.max(0,y),behavior:'instant'});
  }
  function prepare(h,item){
    const {img,stamp}=item;
    if(!img.isConnected||source(img)!==stamp)return;
    const loaded=img.tagName==='CANVAS'||img.complete&&img.naturalWidth>=120;
    if(loaded && !gaps(img,stamp,0,img.naturalHeight??img.height).length){item.done=true;return}
    if(loaded && readable(img)){item.input=img;return}
    // Retry only the page's declared HTTPS image through normal anonymous CORS.
    // A denied host falls back to permission-gated, on-screen crops.
    // Don't request a second copy of a known oversized decoded image.
    if(loaded && img.naturalWidth*img.naturalHeight>10000000)return;
    let url;
    try{url=new URL(lazyURL(img)||img.currentSrc||img.src,document.baseURI)}catch{return}
    if(url.protocol!=='https:'||url.username||url.password||h.blocked.has(url.origin))return;
    const input=new Image();
    input.crossOrigin='anonymous';
    input.decoding='async';
    const done=()=>{
      clearTimeout(timer);
      input.onload=input.onerror=null;
      h.loading.delete(cancel);
    };
    const cancel=()=>{done();input.removeAttribute('src')};
    const timer=setTimeout(cancel,6500);
    h.loading.add(cancel);
    input.onload=()=>{done();if(input.naturalWidth>=120)item.input=input};
    input.onerror=()=>{done();if(loaded)h.blocked.add(url.origin)};
    input.src=url.href;
  }
  function buildTiles(h,item){
    const {img,stamp,input}=item;
    if(!img.isConnected||source(img)!==stamp)return;
    if(item.done)return;
    if(!input){
      h.restricted.add(img);
      h.needsScroll=true;
      return;
    }
    const w=input.naturalWidth??input.width, height=input.naturalHeight??input.height;
    if(w<120||height<1){h.failed++;return}
    const scale=Math.min(1,1100/w),step=Math.floor(2300/scale),pad=Math.ceil(120/scale);
    for(let start=item.offset||0;start<height;start+=step){
      for(const [a,b] of gaps(img,stamp,start,Math.min(height,start+step))){
        if(jobs.length>=12){
          h.queue.unshift({img,stamp,offset:a});
          return;
        }
        jobs.push({img,stamp,input,w,h:height,scale,start:a,end:b,y:Math.max(0,a-pad),bottom:Math.min(height,b+pad),direct:true});
      }
    }
  }
  // 0 preparing, -1 done, -2 gaps, -3 interrupted, -4 unverified HTML tail.
  function pageCount(root){
    if(!root.classList.contains('zao-surface'))return null;
    const label=document.querySelector('[class*="Viewer-module_pageNumber"]');
    const total=Number(label?.textContent.match(/\/\s*(\d+)\s*$/)?.[1]);
    if(!total||total>500)return null;
    return {total,loaded:root.querySelectorAll('.zao-page').length};
  }
  function hybridNext(lanes){
    const h=hybrid;
    if(!h)return -2;
    if(h.interrupted)return -3;
    if(h.fallback)return fullNext();
    if(h.loading.size)return 0;
    if(h.probe){
      const p=h.probe;
      const ready=p.img?!placeholder(p.img):h.root.scrollHeight>p.height;
      if(!ready){
        const count=!p.img&&pageCount(h.root);
        if(count&&count.loaded<count.total){
          // Some readers ignore a jump straight to the end. Approach the last
          // loaded page at different offsets while waiting for its neighbours.
          if(++p.ticks<5)return 0;
          if(++h.growthTries<8){
            const back=[.85,.01,1.35,.04,2,.3,0][h.growthTries-1];
            h.root.scrollTo({top:h.root.scrollHeight-h.root.clientHeight*(1+back),behavior:'instant'});
            p.ticks=0;
            return 0;
          }
        }else if(++p.ticks<12)return 0;
      }
      h.probe=null;
      restoreReading(h);
      if(!p.img)h.lastHeight=p.height;
      h.quiet=0;
    }
    jobs=[];
    if(!h.wave){
      if(!h.queue.length){
        if(inventory(h)){
          h.quiet=0;
          if(!h.seenFirst){
            h.root=scrollParent(h.queue[0].img);
            h.nested=h.root!==document.scrollingElement;
          }
        }
        else if(++h.quiet<(h.nested&&h.lastHeight!==h.root.scrollHeight?2:5))return 0;
        else {
          // Virtual readers grow the surface only when the last page approaches.
          const root=h.root;
          const count=pageCount(root);
          if(h.nested&&(!count||count.loaded<count.total)&&root.isConnected&&root.scrollHeight!==h.lastHeight&&root.scrollHeight-root.clientHeight>3){
            probe(h,null);
            return 0;
          }
          if(count&&count.loaded<count.total){
            // A blocked promotional footer may count towards the site's total.
            // Do not assert that a comic image failed or that the count matched.
            const pages=root.querySelectorAll('.zao-page');
            if(!h.failed&&!h.needsScroll&&pages.length>=3&&
               pages[pages.length-1].querySelector('.zao-html-container')&&
               pages[pages.length-2].querySelector('.zao-html-container')&&
               root.querySelector('.zao-page .zao-image'))return -4;
            h.failed++;
          }
          if(!h.needsScroll&&h.seenFirst)return h.failed?-2:-1;
          startScroll(h);
          h.fallback=true;
          sweep={seen:new WeakMap(),bottom:0,wait:0,missed:h.failed,root};
          root.scrollTo({top:0,behavior:'instant'});
          return 0;
        }
      }
      h.seenFirst=true;
      h.quiet=0;
      const first=h.queue[0];
      if(first.img.isConnected&&placeholder(first.img)&&!first.probed){
        first.probed=true;
        probe(h,first.img);
        return 0;
      }
      const pair=lanes===2&&h.queue.length>1&&!placeholder(h.queue[1].img);
      h.wave=h.queue.splice(0,pair?2:1);
      for(const item of h.wave){
        if(item.img.isConnected&&source(item.img)!==item.stamp&&eligible(item.img)){
          item.stamp=source(item.img);
          item.offset=0;
          h.seen.set(item.img,item.stamp);
        }
      }
      for(const item of h.wave)prepare(h,item);
      if(h.loading.size)return 0;
    }
    for(const item of h.wave)buildTiles(h,item);
    h.wave=null;
    return jobs.length;
  }
  function hybridTile(index){
    const j=jobs[index];
    if(!hybrid||!j||hybrid.interrupted||!j.img.isConnected||source(j.img)!==j.stamp)return null;
    if(!j.direct)return tile(index);
    if(j.encoding)return 'wait';
    if('result' in j){
      const value=j.result;
      j.result=null;
      return value;
    }
    const c=document.createElement('canvas');
    j.encoding=true;
    const settle=value=>{
      if(jobs[index]===j){j.result=value;j.encoding=false}
    };
    try{
      c.width=Math.round(j.w*j.scale);
      c.height=Math.round((j.bottom-j.y)*j.scale);
      const ctx=c.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height);
      ctx.drawImage(j.input,0,j.y,j.w,j.bottom-j.y,0,0,c.width,c.height);
      c.toBlob(blob=>{
        if(jobs[index]!==j)return;
        if(!blob||blob.size>3145728){settle(null);return}
        const file=new FileReader();
        file.onload=()=>settle(file.result.split(',')[1]);
        file.onerror=()=>settle(null);
        file.readAsDataURL(blob);
      },'image/jpeg',0.88);
    }catch{settle(null)}
    finally{c.width=c.height=0}
    return 'wait';
  }

  // A sweep keeps only a viewport of jobs. Scroll through lazy placeholders
  // and re-check the actual painted rectangle before accepting a screen crop.
  let sweep;
  function fullBegin(){
    finish();
    sweep={x:scrollX,y:scrollY,seen:new WeakMap(),bottom:0,wait:0,missed:0};
    scrollTo({top:0,behavior:'instant'});
    return true;
  }
  function fullNext(){
    if(!sweep)return -1;
    jobs=[];
    let loading=false;
    const root=sweep.root||document.scrollingElement;
    if(!root.isConnected)return -2;
    const area=root===document.scrollingElement?{top:0,bottom:innerHeight}:root.getBoundingClientRect();
    const edge=Math.min(innerHeight,area.bottom);
    for(const img of (hybrid?scopeForPage():document).querySelectorAll('img,canvas')){
      if(hybrid&&img.closest('.zao-html-container'))continue;
      if(hybrid&&hybrid.seen.has(img)&&!hybrid.restricted.has(img)&&hybrid.seen.get(img)===source(img))continue;
      const r=img.getBoundingClientRect();
      if(r.bottom<=area.top||r.top>=edge)continue;
      if(r.width<180||r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth||
         img.closest('[hidden],[aria-hidden="true"],.mp-android-overlay,header,footer,aside,nav'))continue;
      const w=img.naturalWidth??img.width,h=img.naturalHeight??img.height;
      if(!w||!h||img.complete===false||w<120){
        if(r.height>=180||img.loading==='lazy')loading=true;
        continue;
      }
      if(r.height<180||getComputedStyle(img).visibility==='hidden')continue;
      const stamp=source(img);
      let seen=sweep.seen.get(img);
      if(!seen||seen.stamp!==stamp){seen={stamp,through:0};sweep.seen.set(img,seen)}
      const scale=Math.min(1,1100/w);
      const step=Math.max(1,Math.min(Math.floor(2300/scale),Math.floor(Math.min(innerHeight,root.clientHeight)*.67*h/r.height)));
      let start=seen.through;
      while(start<h&&jobs.length<12){
        const end=Math.min(h,start+step);
        // Keep the next section in the viewport on tall cross-origin strips.
        if(r.top+end*r.height/h>edge+1&&r.top+start*r.height/h>Math.max(0,area.top))break;
        for(const [a,b] of gaps(img,stamp,start,end)){
          if(jobs.length>=12)return jobs.length;
          const pad=Math.ceil(72/scale);
          jobs.push({img,stamp,w,h,scale,start:a,end:b,y:Math.max(0,a-pad),bottom:Math.min(h,b+pad),full:true});
        }
        seen.through=start=end;
      }
    }
    if(jobs.length){sweep.wait=0;sweep.bottom=0;return jobs.length}
    if(loading&&sweep.wait++<10)return 0;
    if(loading)sweep.missed++;
    sweep.wait=0;
    const limit=root.scrollHeight-root.clientHeight;
    if(root.scrollTop>=limit-2){
      if(++sweep.bottom<4)return 0;
      return sweep.missed?-2:-1;
    }
    sweep.bottom=0;
    root.scrollBy({top:Math.max(1,Math.floor(Math.min(root.clientHeight,innerHeight)*.30)),behavior:'instant'});
    return 0;
  }
  function finish(){
    jobs=[];
    resetHybrid();
    if(sweep&&!sweep.root)scrollTo({top:sweep.y,left:sweep.x,behavior:'instant'});
    sweep=null;
  }

  function begin(chapter=false) {
    const limit=chapter?100:12;
    sync();
    jobs = [];
    for (const img of document.querySelectorAll('img,canvas')) {
      const r = img.getBoundingClientRect();
      if (r.width < 180 || r.height < 180 || !chapter && (r.bottom <= 0 || r.top >= innerHeight) ||
          r.right <= 0 || r.left >= innerWidth || img.closest('[hidden],[aria-hidden="true"]')) continue;
      const w = img.naturalWidth ?? img.width, h = img.naturalHeight ?? img.height;
      if (!w || !h) continue;
      const scale = Math.min(1,1100 / w);
      const step = Math.max(1,Math.floor(2300 / scale));
      const stamp = source(img);
      for (let start = chapter ? 0 : Math.floor(Math.max(0,-r.top)*h/r.height/step)*step;
           start < h && (chapter || r.top + start*r.height/h < innerHeight) && jobs.length < limit; start += step) {
        const end=Math.min(h,start+step);
        const pad = chapter ? 0 : Math.ceil(120 / scale);
        for(const [a,b] of chapter?[[start,end]]:gaps(img,stamp,start,end)){
          if(jobs.length>=limit)break;
          if(!chapter && (r.top+b*r.height/h<=0||r.top+a*r.height/h>=innerHeight))continue;
          jobs.push({img,stamp,w,h,scale,start:a,end:b,y:Math.max(0,a-pad),bottom:Math.min(h,b+pad)});
        }
      }
      if (jobs.length >= limit) break;
    }
    return jobs.length;
  }
  function tile(index) {
    const j = jobs[index];
    if (!j || !j.img.isConnected || source(j.img) !== j.stamp) return null;
    const c = document.createElement('canvas');
    try {
      c.width = Math.round(j.w*j.scale);
      c.height = Math.round((j.bottom-j.y)*j.scale);
      const ctx=c.getContext('2d');
      ctx.fillStyle='white'; ctx.fillRect(0,0,c.width,c.height);
      ctx.drawImage(j.img,0,j.y,j.w,j.bottom-j.y,0,0,c.width,c.height);
      return c.toDataURL('image/jpeg',0.88).split(',')[1];
    } catch {
      // Only the visible panel rectangle, never a native URL fetch.
      const r = j.img.getBoundingClientRect();
      const top = Math.max(0,r.top+j.start*r.height/j.h);
      const bottom = Math.min(innerHeight,r.top+j.end*r.height/j.h);
      if (j.full && (r.top+j.start*r.height/j.h < -1 || r.top+j.end*r.height/j.h > innerHeight+1)) return null;
      if (bottom <= top || r.left < -1 || r.right > innerWidth+1) return null;
      j.visibleOnly = true;
      j.y = (top-r.top)*j.h/r.height; j.bottom = (bottom-r.top)*j.h/r.height;
      return [Math.max(0,r.left/innerWidth),top/innerHeight,Math.min(1,r.right/innerWidth),bottom/innerHeight];
    } finally { c.width = c.height = 0; }
  }
  function cropMatches(index,rect){
    const j=jobs[index];
    if(!j?.visibleOnly||hybrid?.interrupted||!j.img.isConnected||source(j.img)!==j.stamp)return false;
    const r=j.img.getBoundingClientRect();
    return [r.left,r.top+j.y*r.height/j.h,r.right,r.top+j.bottom*r.height/j.h]
      .every((v,i)=>Math.abs(v-rect[i]*(i%2?innerHeight:innerWidth))<=1.5);
  }
  function render(index,rows,complete=true) {
    const j = jobs[index];
    if (!j || !j.img.isConnected || source(j.img)!==j.stamp) return false;
    const img = j.img;
    if(complete)mark(j);
    if (!rows.length) return true;
    let wrap = overlays.get(img);
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'mp-android-overlay';
      wrap.source = j.stamp;
      wrap.rows=[];
      wrap.style.cssText='position:absolute;pointer-events:none;z-index:2147483640;overflow:hidden;contain:layout paint;content-visibility:auto;';
      theme(wrap);
      document.documentElement.appendChild(wrap);
      overlays.set(img,wrap); resize.observe(img);
    }
    for (const {box_2d:[y1,x1,y2,x2],translated} of rows) {
      const top = j.y + y1*(j.bottom-j.y)/1000, bottom = j.y + y2*(j.bottom-j.y)/1000;
      const mid = (top+bottom)/2;
      if (mid < j.start || mid >= j.end) continue;
      const pos = [x1/10,top*100/j.h,(x2-x1)/10,(bottom-top)*100/j.h];
      if (wrap.rows.some(el=>Math.abs(el.pos[1]-pos[1])<pos[3]*.4 && Math.abs(el.pos[0]-pos[0])<pos[2]*.4)) continue;
      wrap.rows.push({pos,translated});
      if(!wrap.parked)paint(wrap,pos,translated);
      wrap.size=wrap.last='';
    }
    sync();
    return true;
  }

  let session;
  const generated = new WeakMap();
  function closeTrack(){
    const s=session;
    if(!s)return;
    session=null;
    s.output.mode='disabled';
    if(s.track.mode==='hidden')s.track.mode=s.was;
    for(const cue of [...(s.output.cues||[])])s.output.removeCue(cue);
  }
  function openTrack(){
    closeTrack();
    const video=[...document.querySelectorAll('video')].filter(v=>!v.ended&&v.textTracks.length)
      .sort((a,b)=>Number(a.paused)-Number(b.paused)||b.clientWidth-a.clientWidth)[0];
    if(!video)return false;
    let output=generated.get(video);
    const tracks=[...video.textTracks].filter(t=>t!==output&&['captions','subtitles'].includes(t.kind));
    const track=tracks.find(t=>t.mode==='showing')||tracks[0];
    if(!track)return false;
    if(!output){output=video.addTextTrack('subtitles','Manga Pro');generated.set(video,output)}
    session={video,track,output,was:track.mode,source:video.currentSrc,through:0,last:0,lines:[]};
    track.mode='hidden';
    return true;
  }
  function nextLines(){
    const s=session;
    if(!s||!s.video.isConnected||s.video.ended||s.video.currentSrc!==s.source)return null;
    const now=s.video.currentTime;
    if(now<s.last-1||now>s.last+45){
      for(const cue of [...(s.output.cues||[])])s.output.removeCue(cue);
      s.through=now;
    }
    s.last=now;
    if(s.through>now+12||!s.track.cues)return [];
    s.lines=[];
    for(const cue of s.track.cues){
      if(cue.endTime<=now||cue.endTime<=s.through)continue;
      if(cue.startTime>now+40)break;
      const text=(cue.getCueAsHTML?.().textContent||cue.text||'').trim().slice(0,600);
      if(text)s.lines.push({start:cue.startTime,end:cue.endTime,text});
      if(s.lines.length===16)break;
    }
    return s.lines.map(l=>l.text);
  }
  function putLines(cues){
    const s=session;
    if(!s||!s.video.isConnected||s.video.currentSrc!==s.source)return false;
    for(const cue of [...(s.output.cues||[])])if(cue.endTime<s.last-20)s.output.removeCue(cue);
    for(const cue of cues){
      const line=s.lines[cue.id];
      if(!line||typeof cue.text!=='string')continue;
      const text=cue.text.replaceAll('&','&amp;').replaceAll('<','&lt;');
      s.output.addCue(new VTTCue(line.start,line.end,text));
    }
    s.through=Math.max(...s.lines.map(l=>l.end));
    s.output.mode='showing';
    return true;
  }

  window.__mpReader = {toggleOriginal,setDark,hideOverlays,restoreOverlays,openTrack,nextLines,putLines,closeTrack,begin,tile,render,finish,fullBegin,fullNext,hybridBegin,hybridNext,hybridTile,cropMatches};
})();
