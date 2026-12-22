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
