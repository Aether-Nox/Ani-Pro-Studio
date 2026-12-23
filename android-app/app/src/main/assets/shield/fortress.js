// Shared top-level navigation guard. No credentials, history or remote policy.
(() => {
  if (window.__inkFortress) return;
  const events = new AbortController(), opts = {capture:true, signal:events.signal};
  const baseOpen = window.open;
  const stats = {popups:0, redirects:0, recovered:0};
  const self = location.origin;
  const url = raw => {try {return new URL(raw,location.href)} catch {return null}};
  const trap = u => /(?:^|[./_-])(?:popunder|popads?|adclick|clickunder|adserver|adredirect|adsterra|doubleclick|go2offer)(?:[./_-]|$)/i.test(u.hostname+u.pathname);
  const same = (a,b) => a && b && a.origin===b.origin && a.pathname===b.pathname && a.search===b.search;
  const safeFlow = u => /(?:^|[./_-])(?:oauth2?|authorize|checkout|pay|paypal|signin|login|auth|sso|accounts|payment|logout)(?:[./_-]|$)/i.test(u.hostname+u.pathname);
  let click=null,opened=null;
  function track(e){
    if(!e.isTrusted || e.defaultPrevented)return;
    const element=e.composedPath().find(n=>n?.matches?.('a[href],button,[role=button],input[type=submit]'));
    const anchor=element?.matches('a[href]')?element:null;
    const dest=anchor?url(anchor.href):null;
    const flow=!!(element && (element.closest('form') || /\b(log ?in|sign ?in|checkout|pay|purchase|share|authorize|download|export|support|print|connect|continue with)\b/i.test([element.textContent,element.value,element.title,element.getAttribute('aria-label')].join(' '))));
    const now=performance.now();
    if(e.type==='click' && click && click.element===element && now-click.at<650)return;
    click={at:now,element,dest,flow,used:false,modified:e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button===1};
    opened=null;
    if(dest && trap(dest) && !flow && !click.modified){
      e.preventDefault();e.stopImmediatePropagation();stats.redirects++;
    }
  }
  for(const name of ['pointerdown','click','auxclick'])addEventListener(name,track,opts);
  const blocked = () => {stats.popups++;return {closed:true,close(){},focus(){},blur(){},document:{write(){},close(){}}}};
  function guarded(raw,target,features){
    const dest=url(raw||'about:blank'), t=performance.now();
    const fresh=click && t-click.at<750 && !click.used;
    if(!dest || trap(dest) || !fresh)return blocked();
    const blank=dest.href==='about:blank';
    if(!blank && !/^https?:$/.test(dest.protocol))return blocked();
    if(!click.flow && !click.modified){
      if(blank||!click.element)return blocked();
      if(click.dest && !same(dest,click.dest))return blocked();
      if(!click.dest && dest.origin!==self)return blocked();
      // A script opening the exact same reader link steals the native click.
      if(click.dest && same(dest,click.dest) && dest.origin===self &&
          !click.element.target && !click.element.hasAttribute('download') &&
          (!target||target==='_blank')){
        opened={dest,t,blocked:true};
        return blocked();
      }
    }
    click.used=true;
    if(!click.modified&&!click.flow)opened={dest,t,blocked:false};
    return baseOpen.apply(this,arguments);
  }
  window.open=guarded;
  function guardNavigation(e){
    if(!e.isTrusted || !e.cancelable || e.hashChange || e.formData ||
        e.downloadRequest!=null || ['reload','traverse'].includes(e.navigationType))return;
    const dest=url(e.destination.url);
    if(!dest||!/^https?:$/.test(dest.protocol))return;
    const t=performance.now(), fresh=click&&t-click.at<5000;
    if(fresh && (click.modified||click.flow||same(click.dest,dest)&&!trap(dest)))return;
    const swap=opened && t-opened.t<5000 && !same(opened.dest,dest);
    const mismatch=fresh&&click.dest&&click.dest.origin!==dest.origin;
    const outside=dest.origin!==self && !e.userInitiated && !safeFlow(dest) && !safeFlow(location);
    if(!trap(dest)&&!swap&&!mismatch&&!outside)return;
    e.preventDefault();stats.redirects++;
    if(swap && opened.blocked && fresh && click.dest?.origin===self && !trap(click.dest)){
      const intended=click.dest.href;
      opened=null;
      queueMicrotask(()=>{if(location.href!==intended){stats.recovered++;location.assign(intended)}});
    }
  }
  window.navigation?.addEventListener('navigate',guardNavigation,opts);
  window.__inkFortress={stats,stop(){
    events.abort();
    if(window.open===guarded)window.open=baseOpen;
    delete window.__inkFortress;
  }};
})();
