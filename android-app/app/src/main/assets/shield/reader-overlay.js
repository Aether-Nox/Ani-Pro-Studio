// Native code pulls each tile only after a toolbar tap. No JavaScript-to-native bridge.
(() => {
  if (window.__mpReader) return;
  const overlays = new Map(), completed = new WeakMap();
  let jobs = [], raf = 0;
  function source(img) { return img.currentSrc || img.src || img; }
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
      const next = [r.left + scrollX, r.top + scrollY, r.width, r.height].join(',');
      if (next === wrap.last) continue;
      wrap.last = next;
      Object.assign(wrap.style, {left:(r.left + scrollX)+'px',top:(r.top + scrollY)+'px',
        width:r.width+'px',height:r.height+'px'});
    }
  }
  function schedule() { if (overlays.size && !raf) raf = requestAnimationFrame(sync); }
  const resize = new ResizeObserver(schedule);
  resize.observe(document.documentElement);
  new MutationObserver(schedule).observe(document.documentElement, {
    subtree:true, childList:true, attributes:true, attributeFilter:['class','style','src','srcset']
  });
  for (const type of ['resize','scroll','load']) addEventListener(type,schedule,{capture:true,passive:true});

  function begin() {
    sync();
    jobs = [];
    for (const img of document.querySelectorAll('img,canvas')) {
      const r = img.getBoundingClientRect();
      if (r.width < 180 || r.height < 180 || r.bottom <= 0 || r.top >= innerHeight ||
          r.right <= 0 || r.left >= innerWidth || img.closest('[hidden],[aria-hidden="true"]')) continue;
      const w = img.naturalWidth ?? img.width, h = img.naturalHeight ?? img.height;
      if (!w || !h) continue;
      const scale = Math.min(1,1100 / w);
      const step = Math.max(1,Math.floor(2300 / scale));
      const stamp = source(img);
      const done = completed.get(img);
      for (let start = Math.floor(Math.max(0,-r.top)*h/r.height/step)*step;
           start < h && r.top + start*r.height/h < innerHeight && jobs.length < 12; start += step) {
        if (done?.src === stamp && done.tiles.has(start)) continue;
        const pad = Math.ceil(120 / scale);
        jobs.push({img,stamp,w,h,scale,start,end:Math.min(h,start+step),
          y:Math.max(0,start-pad), bottom:Math.min(h,start+step+pad)});
      }
      if (jobs.length >= 12) break;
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
      if (bottom <= top || r.left < -1 || r.right > innerWidth+1) return null;
      j.visibleOnly = true;
      j.y = (top-r.top)*j.h/r.height; j.bottom = (bottom-r.top)*j.h/r.height;
      return [Math.max(0,r.left/innerWidth),top/innerHeight,Math.min(1,r.right/innerWidth),bottom/innerHeight];
    } finally { c.width = c.height = 0; }
  }
  function render(index,rows) {
    const j = jobs[index];
    if (!j || !j.img.isConnected || source(j.img)!==j.stamp) return false;
    const img = j.img;
    let done = completed.get(img);
    if (!done || done.src !== j.stamp) completed.set(img,done={src:j.stamp,tiles:new Set()});
    if (!j.visibleOnly) done.tiles.add(j.start);
    if (!rows.length) return true;
    let wrap = overlays.get(img);
    if (!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'mp-android-overlay';
      wrap.source = j.stamp;
      wrap.style.cssText='position:absolute;pointer-events:none;z-index:2147483640;overflow:hidden;';
      document.documentElement.appendChild(wrap);
      overlays.set(img,wrap); resize.observe(img);
    }
    for (const {box_2d:[y1,x1,y2,x2],translated} of rows) {
      const top = j.y + y1*(j.bottom-j.y)/1000, bottom = j.y + y2*(j.bottom-j.y)/1000;
      const mid = (top+bottom)/2;
      if (mid < j.start || mid >= j.end) continue;
      const pos = [x1/10,top*100/j.h,(x2-x1)/10,(bottom-top)*100/j.h];
      if ([...wrap.children].some(el=>Math.abs(el.pos[1]-pos[1])<pos[3]*.4 && Math.abs(el.pos[0]-pos[0])<pos[2]*.4)) continue;
      const box = document.createElement('div');
      box.pos = pos;
      box.style.cssText='position:absolute;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;text-align:center;font:600 clamp(10px,2.4vw,16px)/1.15 system-ui,sans-serif;padding:2px;box-sizing:border-box;overflow:hidden;border-radius:3px';
      ['left','top','width','height'].forEach((key,i)=>box.style[key]=pos[i]+'%');
      box.textContent=translated;
      wrap.appendChild(box);
    }
    sync();
    return true;
  }
  window.__mpReader = {begin,tile,render,finish(){ jobs=[]; }};
})();
