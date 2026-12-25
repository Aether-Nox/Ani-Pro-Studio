// ISOLATED. A page never gets a persistent stop function.
// Because ink-player-shield is registered dynamically only when Shield is active,
// player-shield starts synchronously at document_start and this bridge binds its
// private stop token and tears it down if the parent tab is paused or temporarily allowed.
(() => {
  if(globalThis.__inkPlayerBridge)return;
  globalThis.__inkPlayerBridge=true;
  const token='ink-p-'+Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  let active=true;
  const enable=()=>{if(active)dispatchEvent(new CustomEvent('ink-player-enable',{detail:token}))};
  addEventListener('ink-player-ready',enable);
  // Immediately bind the secret stop channel to an already-started MAIN-world shield.
  enable();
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