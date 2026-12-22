(()=>{
  const panel=document.getElementById('shield'),toggle=panel.querySelector('button'),pause=panel.querySelector('button+button');
  const message=panel.querySelector('output'),info=panel.querySelector('small');
  let tab,host='',on=false;
  const request=async data=>{
    const response=await chrome.runtime.sendMessage({action:'inkShield',...data});
    if(!response?.state)throw Error(response?.error||'Filtering unavailable.');
    const {state}=response;
    on=state.on;
    const paused=host&&state.paused.some(h=>host===h||host.endsWith('.'+h));
    toggle.setAttribute('aria-pressed',String(on));
    toggle.textContent=on?'On':'Off';
    pause.hidden=!on||!host;
    pause.textContent=paused?'Resume & reload':'Pause & reload';
    info.textContent=on?(paused?'Paused on '+host:state.count.toLocaleString()+' ad domains · EasyList'):'Optional · all websites';
    pause.title=(paused?'Resume':'Pause')+' blocking on '+host+' and its subdomains. Reloads this tab.';
  };
  function busy(v){toggle.disabled=pause.disabled=v;}
  function error(e){message.textContent=e.message;}
  toggle.onclick=async()=>{
    busy(true);
    try{
      if(!on&&!await chrome.permissions.request({origins:['http://*/*','https://*/*']}))throw Error('Website access was not granted.');
      await request({op:'toggle',on:!on});
      message.textContent=on?'Reload open pages for network filtering.':'Filtering off. Website permissions are shared with image access.';
    }catch(e){error(e);}finally{busy(false);}
  };
  pause.onclick=async()=>{
    busy(true);
    try{await request({op:'pause',host,tabId:tab.id});await chrome.tabs.reload(tab.id);window.close();}
    catch(e){error(e);}finally{busy(false);}
  };
  busy(true);
  chrome.tabs.query({active:true,currentWindow:true}).then(([t])=>{
    tab=t;
    if(/^https?:\/\//.test(t?.url||''))host=new URL(t.url).hostname;
    return request({op:'status'});
  }).then(()=>busy(false),error);
})();
