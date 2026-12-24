(()=>{
 const root=document.getElementById('shieldCenter'),android=!!window.inkAndroid,policy=ShieldPolicy;
 const $=id=>document.getElementById(id+'31'),out=root.querySelector('output');
 let model,busy=false;
 function visible(show){
   root.hidden=!show;
   for(const el of document.querySelectorAll('#home,#studio'))el.inert=show;
   if(show)root.scrollTop=0;
 }
 const post=m=>inkAndroid.send({action:'shieldCenter',...m});
 function deliver(m){
    const p=m.prefs||model.prefs;
    const pack=m.pack||model.pack;
    post({...m,...policy.lists(p,pack,ShieldRegions[p.region])});
 }
 async function request(op='status',extra={}){
   if(busy)return;
   busy=true;out.textContent='Working…';
   try{
     if(android){
       if(op==='save')deliver({op,...extra,pack:extra.prefs.pin===model.prefs.pin?model.pack:policy.empty()});
       else if(op==='rollback')deliver({op,pack:model.previous});
       else post({op,...extra});
       return
     }
     const result=await chrome.runtime.sendMessage({action:'shieldCenter',op,tabId:Number(new URLSearchParams(location.search).get('tab')),...extra});
     render(result);
   }catch(e){fail(e.message)}
 }
 function fail(msg){busy=false;out.textContent=msg||'Could not apply changes.'}
 function render(d){
   busy=false;
   if(!d||d.error)return fail(d?.error);
   model=d;
   document.documentElement.dataset.shieldProfile=d.prefs.legacy?"performance":d.prefs.memory;
   const p=d.prefs,s=d.stats||{};
   $('summary').textContent=(p.legacy?'3.0 · Fallback':p.classic?'3.1':'3.2 · Adaptive')+'   /   '+d.mode+'   ·   '+(d.health||'Local filtering');
   const scores=root.querySelector('.scores');scores.replaceChildren();
   for(const [label,value] of [['Network',s.matches],['Ad rules',s.ads],['Tracking rules',s.trackers],['Popups',s.popups],['Overlays',s.overlays],['Redirects',s.redirects],['Recovered',s.recovered],['Filters',d.filters]]){
     const div=document.createElement('div'),strong=document.createElement('strong'),small=document.createElement('small');
     strong.textContent=Number.isFinite(value)?value.toLocaleString():'—';small.textContent=label;div.append(strong,small);scores.append(div);
   }
   $('reason').textContent=(android?'Network and redirects this session. ':'Recent tab rule matches where permitted. ')+(s.reasons?.join(' · ')||'Unavailable counters show a dash.');
   let events=root.querySelector('.events32');
   if(!events){events=document.createElement('details');events.className='events32';$('reason').after(events)}
   const heading=document.createElement('summary');heading.textContent='Page activity';
   events.replaceChildren(heading);
   for(const e of (Array.isArray(s.events)?s.events:[]).slice(-16).reverse()){
     if(!Array.isArray(e)||!Number.isFinite(e[0])||!['Overlay','Popup','Frame','Redirect'].includes(e[1]))continue;
     const row=document.createElement('p');row.textContent=new Date(e[0]).toLocaleTimeString()+'   ·   '+e[1]+' blocked';events.append(row);
   }
   if(!events.querySelector('p'))events.append('No recent activity reported on this page.');
   $('health').textContent=d.native+' · '+(d.cache?d.cache.buckets+'/'+d.cache.limit+' filter shards · '+d.cache.hits+' cache hits':d.memory||'');
   $('host').textContent=policy.valid(d.host)?d.host:'Open from a website to edit its settings.';
   $('site').hidden=!policy.valid(d.host);
   $('legacy').value=p.legacy?'1':p.classic?'2':'0';$('memory').value=p.memory;
   if(android)$('native').checked=p.native;
   for(const k of policy.names){
     const box=root.querySelector('#setting-'+k);
     const inherited=Object.keys(p.sites).find(h=>d.host?.endsWith('.'+h)&&p.sites[h].disabled.includes(k));
     box.checked=!inherited&&!p.sites[d.host]?.disabled.includes(k);
     box.dataset.inherited=inherited||'';
     box.title=inherited?'Disabled by '+inherited:'';
   }
   $('temp').textContent=d.temporary?'Resume network filtering':android?'Allow requests and links until navigation':'Allow requests and links in this tab';
   $('pack').textContent=d.version?'Supplement v'+d.version:'Bundled filters only';
   $('history').textContent=(d.history||[]).map(h=>new Date(h.at).toLocaleDateString()+' · '+h.op+' v'+h.version).join(' / ');
   for(const k of ['feed','pin','custom','region'])$(k).value=p[k];
   $('auto').checked=p.auto;
   $('legacy').onchange();syncChoices();
   out.textContent=d.message||'Settings loaded';
   if(d.stats?.heap) $('health').textContent+=' · Page heap ~'+d.stats.heap+' MiB';
 }
 $('legacy').onchange=()=>{
   const off=$('legacy').value==='1';
   for(const el of root.querySelectorAll('input,textarea,select,button'))el.disabled=off&&!['legacy31','save31','close31','report31'].includes(el.id);
   for(const box of root.querySelectorAll('input[data-inherited]'))box.disabled=off||!!box.dataset.inherited;
   $('rollback').disabled=off||!model?.canRollback;
 };
 $('close').onclick=()=>{if(android){visible(false);post({op:'close'})}else if(parent!==window)parent.postMessage('inkShieldClose',location.origin);else window.close()};
 $('save').onclick=()=>{
   if(!model||busy)return;
   try{
     const p=structuredClone(model.prefs);
     p.legacy=$('legacy').value==='1';p.classic=$('legacy').value==='2';
     if(!p.legacy){
       for(const k of ['feed','pin','custom','region','memory'])p[k]=$(k).value.trim();
       if(android)p.native=$('native').checked;
       p.auto=$('auto').checked;
       if(policy.valid(model.host))p.sites[model.host]={disabled:policy.names.filter(k=>{const b=root.querySelector('#setting-'+k);return b.dataset.inherited?model.prefs.sites[model.host]?.disabled.includes(k):!b.checked})};
     }
     request('save',{prefs:policy.normalize(p)});
   }catch(e){fail(e.message)}
 };
 $('temp').onclick=()=>request('temporary',{host:model.host,clear:model.temporary});
 for(const op of ['update','rollback'])$(op).onclick=()=>request(op);
 $('report').onclick=()=>{
   if(!model)return;
   const {mode,stats,version,cache,filters,memory}=model;
   const text=JSON.stringify({shield:model.prefs.legacy?'3.0':model.prefs.classic?'3.1':'3.2',mode,stats,version,cache,filters,memory,profile:model.prefs.memory},null,2);
   if(android){post({op:'report',text});out.textContent='Choose where to save the report.';return}
   const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download='shield-diagnostics.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000);
 };
 const choices=[];
 function syncChoices(){
   for(const [input,buttons] of choices)for(const b of buttons){
     b.disabled=input.disabled;b.setAttribute('aria-pressed',String(input.value===b.value));
   }
 }
 for(const input of root.querySelectorAll('select')){
   const group=document.createElement('span');
   group.className='choices';group.setAttribute('role','group');
   group.setAttribute('aria-label',input.parentElement.firstChild.textContent.trim());
   const buttons=[...input.options].map(option=>{
     const b=document.createElement('button');b.type='button';b.value=option.value;b.textContent=option.text;
     b.onclick=e=>{e.preventDefault();input.value=b.value;input.dispatchEvent(new Event('change',{bubbles:true}));syncChoices()};
     group.append(b);return b;
   });
   choices.push([input,buttons]);input.hidden=true;
   const line=input.parentElement,container=document.createElement('div');container.className='choiceLine';
   line.replaceWith(container);container.append(line,group);
   input.addEventListener('change',syncChoices);
 }
 syncChoices();
 if(android){
   window.addEventListener('inkData',async e=>{
     const m=e.detail;
     if(m.action==='shieldView'){if(root.hidden)visible(true);render(m.data)}
     if(m.action==='shieldError')fail(m.message);
     if(m.action==='shieldDismiss')visible(false);
     if(m.action==='shieldVerified'){
       try{deliver({op:'verified',prefs:m.prefs,pack:await policy.verify(m.raw,m.prefs,m.previous),nonce:m.nonce})}
       catch(err){post({op:'invalid',nonce:m.nonce});fail(err.message)}
     }
   });
   $('launch').onclick=()=>request();
 }else request();
})();