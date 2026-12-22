// No content scripts or network rules until the user opts in.
(()=>{
  const matches=['http://*/*','https://*/*'],id='ink-page-shield',base=31000;
  const dnr=chrome.declarativeNetRequest,script=chrome.scripting;
  const owned=r=>r.id>=base&&r.id<base+1000;
  const hasAccess=()=>chrome.permissions.contains({origins:matches});
  const read=async()=>{
    const {inkShield}=await chrome.storage.local.get('inkShield');
    return {on:inkShield?.on===true,paused:inkShield?.paused||[],version:inkShield?.version||'',count:inkShield?.count||0};
  };
  const available=()=>!!(dnr?.updateDynamicRules&&script?.registerContentScripts);
  const hostOf=url=>/^https?:\/\//.test(url||'')?new URL(url).hostname:'';
  const excluded=(host,paused)=>paused.some(h=>h===host||host.endsWith('.'+h));
  async function apply(state,prior){
    const registered=await script.getRegisteredContentScripts({ids:[id]});
    const old=(await dnr.getDynamicRules()).filter(owned);
    const removeRuleIds=old.map(r=>r.id),addRules=[];
    const paused=state.paused;
    if(state.on){
      if(!await hasAccess())throw Error('Allow website access to enable ad blocking.');
      const {version,domains}=await (await fetch(chrome.runtime.getURL('shield/domains.json'))).json();
      state.version=version;state.count=domains.length;
      const types=['script','image','sub_frame','xmlhttprequest','media','ping','other'];
      function block(filter){
        addRules.push({id:base+addRules.length,priority:1,action:{type:'block'},
          condition:{domainType:'thirdParty',resourceTypes:types,...filter}});
      }
      for(let i=0;i<domains.length;i+=500)block({requestDomains:domains.slice(i,i+500)});
      block({requestDomains:['pagead2.googlesyndication.com','securepubads.g.doubleclick.net','googleads.g.doubleclick.net','ad.doubleclick.net','ads.pubmatic.com','ads.adfox.ru','aax.amazon-adsystem.com']});
      if(paused.length)addRules.push({id:base+999,priority:100,action:{type:'allowAllRequests'},
        condition:{requestDomains:paused,resourceTypes:['main_frame']}});
    }
    const spec={id,matches,js:['shield/page.js'],runAt:'document_start',persistAcrossSessions:true,
      excludeMatches:paused.map(h=>'*://*.'+h+'/*')};
    async function register(spec){
      if(spec)await script.registerContentScripts([spec]);
    }
    await dnr.updateDynamicRules({removeRuleIds,addRules});
    try{
      if(registered.length)await script.unregisterContentScripts({ids:[id]});
      if(state.on)await register(spec);
      await chrome.storage.local.set({inkShield:state});
    }catch(e){
      await dnr.updateDynamicRules({removeRuleIds:addRules.map(r=>r.id),addRules:old});
      if((await script.getRegisteredContentScripts({ids:[id]})).length)await script.unregisterContentScripts({ids:[id]});
      if(registered.length)await register(registered[0]);
      throw e;
    }
    // Refresh only the cosmetic layer on existing pages. Never reload
    // unrelated tabs or discard form data.
    for(const t of await chrome.tabs.query({})){
      if(!t.id)continue;
      const host=hostOf(t.url);
      if(!state.on||!host||excluded(host,paused)){
        void chrome.tabs.sendMessage(t.id,{action:'inkShieldStop'}).catch(()=>{});
      }else if(!prior.on||excluded(host,prior.paused)){
        void script.executeScript({target:{tabId:t.id},files:spec.js}).catch(()=>{});
      }
    }
    return state;
  }
  let queue=Promise.resolve();
  function change(task){
    const pending=queue.then(task);
    queue=pending.catch(()=>{});
    return pending;
  }
  chrome.runtime.onMessage.addListener((m,s,reply)=>{
    if(m?.action!=='inkShield'||s.url!==chrome.runtime.getURL('popup.html')||s.id!==chrome.runtime.id)return;
    change(async()=>{
      if(!available())throw Error('This browser lacks extension filtering support.');
      const prior=await read(),state={...prior};
      if(m.op==='status')return {...state,on:state.on&&await hasAccess()};
      if(m.op==='toggle')state.on=m.on===true;
      else if(m.op==='pause'){
        const tab=await chrome.tabs.get(m.tabId);
        const host=hostOf(tab.url);
        if(!host||host!==m.host||!state.on||!tab.active||!/^([a-z0-9-]+\.)+[a-z0-9-]+$/.test(host))throw Error('Open this menu on the website again.');
        state.paused=excluded(host,prior.paused)?prior.paused.filter(h=>!excluded(host,[h])):[...prior.paused,host];
      }else throw Error('Unknown ad setting.');
      return apply(state,prior);
    }).then(state=>reply({state}),e=>reply({error:e.message}));
    return true;
  });
  function reconcile(update=false){
    if(!available())return;
    change(async()=>{
      const prior=await read();
      if(!prior.on)return;
      if(!await hasAccess())await apply({...prior,on:false},prior);
      else if(update||!(await script.getRegisteredContentScripts({ids:[id]})).length)await apply({...prior},prior);
    }).catch(e=>console.warn('Shield settings',e.message));
  }
  chrome.permissions?.onRemoved?.addListener(()=>reconcile());
  chrome.runtime.onInstalled.addListener(()=>reconcile(true));
  chrome.runtime.onStartup?.addListener(()=>reconcile());
})();
