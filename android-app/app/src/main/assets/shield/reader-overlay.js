// Native code pulls each tile only after a toolbar tap. No JavaScript-to-native bridge.
(() => {
  if (window.__mpReader) return;
  const overlays = new Map(), completed = new WeakMap();
  let jobs = [], raf = 0;
  let capturing=false, dark=matchMedia('(prefers-color-scheme: dark)').matches;
  function setDark(value) {
    dark=!!value;
    for(const wrap of overlays.values()) theme(wrap);
  }
  function theme(wrap){
    wrap.style.setProperty('--mp-paper',dark?'#191e28':'#fff');
    wrap.style.setProperty('--mp-text',dark?'#f4f0ea':'#111');
    wrap.style.setProperty('visibility',capturing?'hidden':'visible','important');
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
  function source(img) { return img.currentSrc || img.src || img; }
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
      if(r.bottom < -innerHeight || r.top > 2*innerHeight){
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
    for(const img of document.querySelectorAll('img,canvas')){
      const r=img.getBoundingClientRect();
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
      const step=Math.max(1,Math.min(Math.floor(2300/scale),Math.floor(innerHeight*.67*h/r.height)));
      let start=seen.through;
      while(start<h&&jobs.length<12){
        const end=Math.min(h,start+step);
        // Keep the next section in the viewport on tall cross-origin strips.
        if(r.top+end*r.height/h>innerHeight+1&&r.top+start*r.height/h>0)break;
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
    const limit=document.documentElement.scrollHeight-innerHeight;
    if(scrollY>=limit-2){
      if(++sweep.bottom<4)return 0;
      return sweep.missed?-2:-1;
    }
    sweep.bottom=0;
    scrollBy({top:Math.max(1,Math.floor(innerHeight*.30)),behavior:'instant'});
    return 0;
  }
  function finish(){
    jobs=[];
    if(sweep)scrollTo({top:sweep.y,left:sweep.x,behavior:'instant'});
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

  window.__mpReader = {setDark,hideOverlays,restoreOverlays,openTrack,nextLines,putLines,closeTrack,begin,tile,render,finish,fullBegin,fullNext};
})();
