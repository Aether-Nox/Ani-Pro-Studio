function inkStorageView(nav){
  const api=inkStorage;
  const tab=document.createElement('button');
  tab.type='button';tab.dataset.tab='ink-storage';
  tab.append(inkIcon('archive'),'Storage');
  nav.querySelector('[data-tab=storage]').after(tab);
  const panel=document.createElement('section');
  panel.className='section';panel.id=tab.dataset.tab;
  document.querySelector('main').append(panel);
  // All record content goes through textContent. The template is static.
  panel.innerHTML='<div class="is-header"><h2>Storage</h2><button data-action="refresh">Refresh</button></div>'+
    '<p class="is-description">Explore saved data across every version. v18 and v18.gpu share a library.</p>'+
    '<div class="is-metrics"></div>'+
    '<div class="panel is-browser"><div class="is-search">'+
    '<input type="search" aria-label="Search stored records" placeholder="Search dialogue, subtitles, titles or URLs…">'+
    '<select aria-label="Filter by version"><option value="">All versions</option></select>'+
    '<select aria-label="Filter by category"><option value="">All categories</option></select></div>'+
    '<div class="is-tools"><label><input type="checkbox" aria-label="Select page"> <span>Select page</span></label>'+
    '<button data-action="matches">Select all matches</button><button data-action="clear">Clear selection</button><button data-action="protect">Archive</button>'+
    '<button data-action="restore">Restore</button><button data-action="remove">Delete selected</button></div>'+
    '<div role="status" class="is-status"></div><div class="is-rows"></div>'+
    '<div class="is-pages"><button data-action="prev">Previous</button><span></span><button data-action="next">Next</button></div></div>'+
    '<div class="panel is-privacy"><h3>Encrypted archive</h3>'+
    '<p>Move saved reader records into a private archive with a separate passphrase. Select a protected record to preview it privately. Restore to search the contents or use them for translation. Auto-encrypt can also protect new work.</p>'+
    '<button data-action="protect-all">Archive all reader data</button> <button data-action="restore-all">Restore archive</button> <button data-action="vault">API key vault</button>'+
    '<p>Settings and session data stay separate. Use the API key vault to encrypt saved keys. Secret values are hidden here.</p></div>'+
    '<div class="panel is-danger"><div><h3>Delete everything</h3><p>Remove all versions’ data, encrypted archives, keys, settings and current sessions. This cannot be undone.</p></div>'+
    '<button data-action="erase">Delete all</button></div><dialog></dialog>';
  const q=sel=>panel.querySelector(sel);
  const btn=name=>q('[data-action="'+name+'"]');
  const make=(parent,tag,cls,text)=>{
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(text!==undefined)node.textContent=text;
    parent.append(node);return node;
  };
  const dialog=q('dialog'),status=q('.is-status'),rows=q('.is-rows'),select=q('input[type=checkbox]');
  const search=q('input[type=search]'),[version,type]=panel.querySelectorAll('select');
  for(const label of ['v16','v17.1','v18 + GPU','Shared'])version.add(new Option(label,label));
  const selected=new Map();
  const engine=storageEngineView(panel,reset);
  let inventory=[],hits=[],history=[],position={index:0},next,read,debounce,working=false,disposed=false;
  function message(text){status.textContent=text;}
  function controls(){
    const n=selected.size;
    const count=hits.filter(r=>selected.has(api.id(r))).length;
    select.indeterminate=count>0&&count<hits.length;
    select.checked=!!hits.length&&count===hits.length;
    select.disabled=working||!hits.length;
    select.nextElementSibling.textContent=n?n+' selected':'Select page';
    btn('clear').hidden=!n;
    btn('matches').hidden=!hits.length||(!next&&!history.length);
    btn('remove').disabled=working||!n;
    btn('protect').hidden=!n||![...selected.values()].every(api.canProtect);
    btn('restore').hidden=!n||![...selected.values()].every(r=>r.store==='sealed');
    btn('prev').disabled=working||!history.length;
    btn('next').disabled=working||!next;
    q('.is-pages span').textContent='Page '+(history.length+1);
    for(const node of rows.querySelectorAll('input'))node.checked=selected.has(node.value);
  }
  function open(title){
    dialog.replaceChildren();
    const heading=make(dialog,'h3','',title);
    heading.id='ink-storage-dialog-title';dialog.setAttribute('aria-labelledby',heading.id);
    dialog.showModal();
  }
  dialog.onclose=()=>dialog.replaceChildren();
  async function preview(r){
    open(r.label);
    const close=make(dialog,'button','is-close','Close');
    close.onclick=()=>dialog.close();close.focus();
    make(dialog,'p','',api.engine(r)+' · '+api.category(r));
    if(r.store==='sealed'){
      make(dialog,'p','','Decrypt a preview in this window. The saved archive stays encrypted.');
      const unlock=make(dialog,'form');
      const password=make(make(unlock,'label','','Archive passphrase'),'input');
      password.type='password';password.autocomplete='off';password.required=true;password.maxLength=1024;
      const button=make(unlock,'button','primary','Preview');
      const info=make(unlock,'p');
      password.focus();
      unlock.onsubmit=async e=>{
        e.preventDefault();
        button.disabled=true;
        try{
          const pending=api.inspect(r,password.value);
          password.value='';
          const decoded=await pending;
          if(!unlock.isConnected||!dialog.open)return;
          unlock.remove();
          info.remove();
          make(dialog,'p','',api.engine(decoded.r)+' · '+api.category(decoded.r));
          showRecord(make(dialog,'div','is-detail'),decoded.r,decoded.value);
        }catch{info.textContent='Incorrect passphrase or damaged record.';}
        finally{button.disabled=false;}
      };
      return;
    }
    if(api.sensitive(r)){
      make(dialog,'p','','Only the setting name is shown. Secret values are excluded from previews and search.');
      return;
    }
    const details=make(dialog,'div','is-detail');
    try{
      const v=await api.load(r);
      if(!details.isConnected)return;
      if(v===undefined){make(details,'p','','Record removed. Refresh storage.');return;}
      showRecord(details,r,v);
    }catch{make(details,'p','','Could not load the record. Refresh and try again.');}
  }
  function showRecord(details,r,v){
      if(v?.panels&&r.store==='resume'){
        const total=Math.min(500,Number(v.total)||0);
        const grid=make(details,'div','resume-grid');
        for(let i=1;i<=total;i++){
          const panel=v.panels[i],state=panel?.state||'pending';
          const cell=make(grid,'span','',i+' '+state+(state==='partial'?' '+panel.saved+'/'+panel.total:''));
          cell.dataset.state=state;
        }
      }
      const pairs=v?.translations||v?.rows;
      if(Array.isArray(pairs)){
        let cursor=0;
        function more(){
          details.querySelector('.is-more')?.remove();
          const end=Math.min(cursor+50,pairs.length);
          for(;cursor<end;cursor++){
            const line=pairs[cursor];
            const pair=make(details,'div','is-pair');
            make(pair,'small','',line.original_text??(line.start!=null?line.start+' – '+line.end:''));
            make(pair,'div','',line.translated??line.text);
          }
          if(cursor<pairs.length)make(details,'button','is-more','More lines').onclick=more;
          const raw=details.querySelector('details');if(raw)details.append(raw);
        }
        more();
      }
      if(Array.isArray(v?.pages)){
        for(const file of v.pages)make(details,'p','',file.name+' · '+api.bytes(file.blob.size));
      }
      const raw=make(details,'details');
      make(raw,'summary','','Record details');
      raw.open=!pairs&&!v?.pages&&!v?.panels;
      raw.ontoggle=()=>{
        if(raw.open&&!raw.querySelector('pre'))make(raw,'pre','',api.stringify({key:r.key,value:v},2));
      };
  }
  function render(){
    rows.replaceChildren();
    if(!hits.length)make(rows,'p','is-empty','No matching records.');
    for(const r of hits){
      const row=make(rows,'div','is-item');
      const checkbox=make(row,'input');
      checkbox.type='checkbox';checkbox.value=api.id(r);
      checkbox.setAttribute('aria-label','Select '+r.label);
      checkbox.onchange=()=>{
        if(checkbox.checked)selected.set(api.id(r),api.ref(r));
        else selected.delete(api.id(r));
        controls();
      };
      const view=make(row,'button','is-view');
      view.onclick=()=>preview(r);
      const text=make(view,'span','is-title');
      make(text,'b','',r.label);
      make(text,'small','',r.hint);
      const badge=make(view,'span','is-meta');
      make(badge,'b','',api.category(r));
      make(badge,'small','',api.engine(r)+(r.at?' · '+new Date(r.at).toLocaleDateString():''));
      view.append(inkIcon('right'));
    }
    controls();
  }
  function cancel(){
    clearTimeout(debounce);
    read?.abort();
  }
  async function list(refresh=false,notice=''){
    cancel();
    read=new AbortController();
    const signal=read.signal;
    hits=[];next=null;rows.replaceChildren();controls();
    message('Reading storage…');
    try{
      if(refresh){
        const [sources,estimate,local,session]=await Promise.all([
          api.inventory(),navigator.storage.estimate(),chrome.storage.local.getBytesInUse(null),chrome.storage.session.getBytesInUse(null)
        ]);
        signal.throwIfAborted();
        inventory=sources;
        const counts=new Map();
        for(const source of sources)counts.set(source.store,(counts.get(source.store)||0)+source.count);
        const chosen=type.value;
        type.length=1;
        for(const [key,name] of Object.entries(api.categories))type.add(new Option(name+' ('+(counts.get(key)||0)+')',key));
        type.value=chosen;
        const metrics=q('.is-metrics');metrics.replaceChildren();
        for(const [label,value] of [
          ['Stored records',sources.reduce((n,s)=>n+s.count,0).toLocaleString()],
          ['Database estimate',api.bytes(estimate.usageDetails?.indexedDB??estimate.usage??0)],
          ['Local settings',api.bytes(local)],['Session memory',api.bytes(session)]
        ]){
          const tile=make(metrics,'div','card');
          make(tile,'small','',label);make(tile,'strong','',value);
        }
        btn('protect-all').disabled=!inventory.some(api.canProtect);
        btn('restore-all').disabled=!counts.get('sealed');
      }
      const sources=filteredSources();
      const result=await engine.page(sources,position,search.value,signal,version.value,type.value);
      signal.throwIfAborted();
      hits=result.hits;next=result.next;
      render();message(notice);
    }catch(error){
      if(!signal.aborted)message('Could not read storage. '+error.message);
    }
  }
  function filteredSources(){
    return inventory.filter(r=>(!type.value||r.store===type.value)&&(!version.value||api.engine(r)===version.value));
  }
  function reset(refresh=false,msg=''){
    if(refresh){engine.drop();engine.sync();}
    selected.clear();position={index:0};history=[];
    return list(refresh,msg);
  }
  function promptAction(action,target){
    const protect=action.startsWith('protect'),restore=action==='restore',all=action==='erase';
    const dangerous=all||target.some(r=>r.store==='credentials'||r.store==='sealed');
    const label=protect?'Archive':restore?'Restore':'Delete';
    open(all?'Delete all extension data?':label+' '+target.length+' selected records?');
    make(dialog,'p','',protect?'This moves reader records out of normal storage after encryption and verification. Save the passphrase somewhere safe. It cannot be recovered.':
      restore?'Restore records using the archive passphrase. Existing records and full stores will be skipped. Encrypted copies will remain.':
      all?'This includes saved API keys, encrypted archives, session keys, preferences, offline chapters and all versions’ reader data, regardless of filters.':
      'This permanently removes the selection.'+(target.some(r=>r.store==='credentials')?' Removing a vault also clears its unlocked session.':''));
    make(dialog,'p','','Stop active jobs and close other reader tabs first. Open pages can write data again. Changes are applied in batches. Interrupting may leave partially completed work.');
    if(!all){
      const counts=new Map();
      for(const r of target){
        const key=api.engine(r)+' · '+api.category(r);
        counts.set(key,(counts.get(key)||0)+1);
      }
      const list=make(dialog,'ul','is-counts');
      for(const [key,count] of counts)make(list,'li','',count+' × '+key);
    }
    const form=make(dialog,'form');
    function input(text,password){
      const field=make(make(form,'label','',text),'input');
      field.type=password?'password':'text';field.required=true;field.autocomplete='off';
      field.maxLength=1024;
      return field;
    }
    const secret=protect||restore?input('Archive passphrase',true):null;
    const repeat=protect?input('Repeat passphrase',true):null;
    const confirm=!secret&&dangerous?input('Type DELETE to confirm',false):null;
    if(protect){secret.minLength=16;secret.placeholder='At least 16 characters';}
    const actions=make(form,'div','is-actions');
    const back=make(actions,'button','','Cancel');back.type='button';back.onclick=()=>dialog.close();
    const submit=make(actions,'button',secret?'primary':'is-delete',all?'Delete all':label);
    form.onsubmit=e=>{
      e.preventDefault();
      if(confirm&&confirm.value!=='DELETE'){
        confirm.setCustomValidity('Type DELETE exactly to continue.');confirm.reportValidity();return;
      }
      if(repeat&&secret.value!==repeat.value){repeat.setCustomValidity('Passphrases do not match.');repeat.reportValidity();return;}
      const password=secret?.value;
      form.reset();dialog.close();
      void execute(action,target,password);
    };
    form.oninput=()=>{repeat?.setCustomValidity('');confirm?.setCustomValidity('');};
    (secret||confirm||back).focus();
  }
  async function execute(action,target,password){
    if(working)return;
    cancel();working=true;panel.inert=true;tab.disabled=true;
    const progress=n=>message('Processed '+n+' of '+target.length+' records…');
    let text;
    try{
      progress(0);
      await navigator.locks.request('ink-storage-write',{ifAvailable:true},async lock=>{
        if(!lock)throw Error('Another control center is updating storage.');
        if(action.startsWith('protect')){
          await api.protect(target,password,progress);
          text='Saved '+target.length+' encrypted records.';
        }else if(action==='restore'){
          const skipped=await api.restore(target,password,progress);
          text='Restored '+(target.length-skipped)+' records. '+skipped+' skipped (already present or full).';
        }else{
          await api.remove(action==='erase'?await api.inventory():target,action==='erase');
          text='Deletion complete. Reopen other control centers and readers to refresh their views.';
        }
      });
    }catch(err){text='Stopped. '+err.message+' Check the refreshed list before retrying.';}
    finally{
      inkPolicy.notify();working=false;panel.inert=false;tab.disabled=false;
      if(!disposed){
        if(action==='erase'){search.value='';type.value='';version.value='';}
        await reset(true,text);
      }
    }
  }
  for(const name of ['protect-all','restore-all'])btn(name).onclick=async()=>{
    cancel();read=new AbortController();
    const signal=read.signal;
    try{
      const restoring=name==='restore-all';
      const sources=(await api.inventory()).filter(restoring?r=>r.store==='sealed':api.canProtect);
      const records=await api.collect(sources,signal);
      signal.throwIfAborted();
      if(records.length)promptAction(restoring?'restore':'protect-all',records);
      else message('No matching records.');
    }catch(err){if(!signal.aborted)message(err.message);}
  };
  btn('vault').onclick=()=>{
    nav.querySelector('[data-tab=credentials]').click();
    document.querySelector('.i-keys button')?.click();
  };
  for(const action of ['protect','restore','remove'])btn(action).onclick=()=>promptAction(action,[...selected.values()]);
  btn('erase').onclick=()=>promptAction('erase',inventory);
  btn('refresh').onclick=()=>reset(true);
  btn('matches').onclick=async()=>{
    cancel();
    read=new AbortController();
    const signal=read.signal,sources=filteredSources(),matches=new Map();
    let start={index:0};
    message('Selecting all matching records…');
    panel.inert=true;
    try{
      while(start){
        const result=await engine.page(sources,start,search.value,signal,version.value,type.value);
        signal.throwIfAborted();
        for(const record of result.hits)matches.set(api.id(record),api.ref(record));
        start=result.next;
      }
      selected.clear();
      for(const [key,r] of matches)selected.set(key,r);
      controls();message('');
    }catch(err){if(!signal.aborted)message(err.message);}
    finally{panel.inert=false;}
  };
  btn('clear').onclick=()=>{selected.clear();controls();};
  select.onchange=()=>{
    for(const r of hits){
      if(select.checked)selected.set(api.id(r),api.ref(r));
      else selected.delete(api.id(r));
    }
    controls();
  };
  btn('next').onclick=()=>{history.push(position);position=next;list();};
  btn('prev').onclick=()=>{position=history.pop();list();};
  search.oninput=()=>{
    cancel();selected.clear();hits=[];next=null;rows.replaceChildren();controls();
    debounce=setTimeout(()=>reset(!inventory.length),180);
  };
  version.onchange=type.onchange=()=>reset(!inventory.length);
  const leave=event=>{
    if(event.target.closest('button')===tab||!panel.classList.contains('active')||working)return;
    engine.drop();cancel();selected.clear();search.value='';hits=[];rows.replaceChildren();
    if(dialog.open)dialog.close();
  };
  nav.addEventListener('click',leave,true);
  tab.onclick=()=>{
    for(const b of nav.querySelectorAll('button'))b.setAttribute('aria-selected',String(b===tab));
    for(const p of document.querySelectorAll('.section'))p.classList.toggle('active',p===panel);
    window.scrollTo(0,0);
    reset(true).then(engine.open);
  };
  return ()=>{
    disposed=true;engine.drop();cancel();nav.removeEventListener('click',leave,true);
    if(dialog.open)dialog.close();
    if(panel.classList.contains('active'))nav.querySelector('[data-tab=dashboard]').click();
    tab.remove();panel.remove();
  };
}
