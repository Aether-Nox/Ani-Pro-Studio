// ISOLATED. A page never gets a persistent stop function.
(() => {
  if(globalThis.__inkPlayerBridge)return;
  globalThis.__inkPlayerBridge=true;
  const token='ink-p-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  let active=false;
  const enable=()=>{if(active)dispatchEvent(new CustomEvent('ink-player-enable',{detail:token}))};
  addEventListener('ink-player-ready',enable);
  let version=0;
  function apply(on){
    if(on===active)return;
    active=on;
    if(active)enable();else dispatchEvent(new Event(token));
  }
  function refresh(){
    const mine=++version;
    chrome.runtime.sendMessage({action:'inkPlayerStatus'}).then(on=>{
      if(version===mine)apply(on===true);
    }).catch(()=>{if(version===mine)apply(false)});
  }
  chrome.runtime.onMessage.addListener((msg,sender)=>{
    if(sender.id!==chrome.runtime.id)return;
    if(msg?.action==='inkPlayerRefresh'||msg?.action==='shieldTemporary')refresh();
  });
  refresh();
})();
