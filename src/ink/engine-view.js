function storageEngineView(panel,reload){
  const box=document.createElement('div');
  box.className='panel engine2';
  panel.querySelector('.is-browser').before(box);
  box.innerHTML='<div class="e-head"><b>Storage Engine 2.0</b><span class="e-mode"></span><button data-e="build">Analyze & index</button></div>'+
    '<output role="status"></output><div class="e-report"></div>'+
    '<div class="e-index" hidden><label><input type="checkbox" data-e="fuzzy"> Fuzzy search</label><label><input type="checkbox" data-e="issues"> Review findings</label><button data-e="drop">Close index</button></div>'+
    '<details><summary>Saving, privacy & backups</summary>'+
    '<form class="e-config"><div class="e-grid"><label>New reader activity<select name="mode"><option value="compatible">Compatible</option><option value="optimized">Optimized</option><option value="private">Private</option><option value="encrypted">Auto-encrypt</option></select></label>'+
    '<label>Index budget (MiB)<select name="memory"><option>32</option><option>64</option><option>128</option><option>192</option><option>256</option></select></label></div>'+
    '<p class="e-help"></p><div class="e-protection" hidden>'+
    '<div class="e-grid"><label>New archive passphrase<input type="password" name="secret" minlength="16" maxlength="1024" autocomplete="off"></label>'+
    '<label>Repeat passphrase<input type="password" name="repeat" autocomplete="off"></label></div>'+
    '<label><input type="checkbox" name="auto"> Automatically archive older active translations on opening Storage</label>'+
    '<div class="e-grid"><label>Older than (days)<input type="number" min="0" max="3650" value="0" name="days"></label>'+
    '<label>Active cache target (MiB)<input type="number" min="0" max="4096" value="0" name="budget"></label></div>'+
    '<p>Zero disables a rule. Archiving moves matching translations out of the active cache after verification. Restore them to reuse them. Keep your passphrase safe.</p></div>'+
    '<button class="primary">Apply mode</button></form>'+
    '<h3>Portable backup & private search</h3><p>Include reader databases and archives. Settings and API keys stay separate. Import adds missing records and keeps the originals. Encrypted records still need their original passphrase.</p>'+
    '<input type="file" accept=".mps2" aria-label="Backup file"><div class="e-buttons"><button data-e="backup">Export encrypted backup</button><button data-e="import">Import backup</button><button data-e="unlock">Index protected text</button></div></details>';
  const q=k=>box.querySelector(k),action=k=>q('[data-e="'+k+'"]');
  const form=q('form'),fields=form.elements,output=q('output'),report=q('.e-report');
  let worker,seq=0,revision=0,prefetched,ready=false;
  const pending=new Map();
  const descriptions={
    compatible:'Use the original storage behavior. Existing records stay in place.',
    optimized:'Batch usage counters and limit repeated cache timestamp writes to once per five minutes.',
    private:'Skip new translation history, checkpoints, captions and reading activity. Existing data remains readable. Settings, explicit exports and API requests are separate.',
    encrypted:'Save new reader records to the encrypted archive. The session key stays in trusted browser memory. After a restart, Private mode applies until you start another encrypted session. Applying again starts a new batch. Use at least 16 characters.'
  };
  function help(){
    q('.e-help').textContent=descriptions[fields.mode.value];
    q('.e-protection').hidden=fields.mode.value!=='encrypted';
    for(const field of [fields.secret,fields.repeat])field.disabled=q('.e-protection').hidden;
    fields.days.disabled=fields.budget.disabled=!fields.auto.checked;
  }
  fields.mode.onchange=fields.auto.onchange=help;
  function note(text){output.textContent=text;}
  function drop(){
    revision++;ready=false;prefetched=null;
    worker?.terminate();worker=null;
    for(const entry of pending.values())entry.reject(new DOMException('Index closed','AbortError'));
    pending.clear();
    q('.e-index').hidden=true;
    action('fuzzy').checked=action('issues').checked=false;
    report.replaceChildren();note('');
    box.querySelectorAll('input[type=password]').forEach(i=>i.value='');
  }
  async function config(){
    const c=await inkPolicy.state();
    q('.e-mode').textContent=c.locked?'Private · session locked':fields.mode.querySelector('[value="'+c.mode+'"]')?.textContent||'Compatible';
    fields.mode.value=c.locked?'encrypted':c.mode;fields.memory.value=c.memory;
    fields.days.value=c.days||0;fields.budget.value=c.budget||0;
    fields.auto.checked=!!(c.days||c.budget);help();
    return c;
  }
  async function run(fn){
    try{await fn();}catch(err){if(err.name!=='AbortError')note(err.message);}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const password=fields.secret.value;
    if(fields.mode.value==='encrypted'&&(password.length<16||password!==fields.repeat.value)){
      note('Enter the same passphrase of at least 16 characters twice.');return;
    }
    const mode=fields.mode.value,cleanup=mode==='encrypted'&&fields.auto.checked;
    const settings={mode,memory:Number(fields.memory.value),days:cleanup?Number(fields.days.value):0,budget:cleanup?Number(fields.budget.value):0};
    if(cleanup&&!confirm('Move matching cached translations into the encrypted archive when opening Storage?'))return;
    drop();
    run(async()=>{
      await inkPolicy.set(settings,password);
      await config();await reload(true);note('Mode applied across Ink. Stop and restart any active job.');
    });
  };
  function rpc(data){
    return new Promise((resolve,reject)=>{
      const id=++seq;
      pending.set(id,{resolve,reject});worker.postMessage({...data,id});
    });
  }
  const attach=(parent,tag,text)=>{
    const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
  };
  async function index(password){
    drop();
    const rev=revision;
    note('Building a temporary index…');
    const sources=(await inkStorage.inventory()).filter(r=>inkStorage.canProtect(r)||r.store==='sealed');
    if(rev!==revision)return;
    worker=new Worker(chrome.runtime.getURL('dist/storage-worker.js'));
    worker.onmessage=({data})=>{
      const job=pending.get(data.id);pending.delete(data.id);
      if(job)data.error?job.reject(Error(data.error)):job.resolve(data.result);
    };
    worker.onerror=()=>{drop();reload(false);note('Index unavailable. Regular search is active.');};
    let stats;
    try{stats=await rpc({action:'build',sources,budget:Number(fields.memory.value),password});}
    catch(err){if(rev===revision)drop();throw err;}
    if(rev!==revision)return;
    ready=true;
    q('.e-index').hidden=false;
    note(stats.total.toLocaleString()+' records · '+inkStorage.bytes(stats.bytes)+' data · '+inkStorage.bytes(stats.budgetUsed)+' index estimate · '+stats.locked+' locked. Refresh after new work.');
    attach(report,'b',stats.invalid+' format warnings · '+stats.orphaned+' orphan fingerprints · '+stats.duplicates+' duplicate results');
    const details=attach(report,'details','');
    attach(details,'summary','Usage by engine, category and site');
    for(const group of [stats.byEngine,stats.byStore,stats.bySite]){
      const list=attach(details,'div','');
      for(const [label,value] of Object.entries(group).sort((a,b)=>b[1].bytes-a[1].bytes).slice(0,100)){
        const row=attach(list,'div','');row.className='e-meter';
        attach(row,'span',label);
        const meter=attach(row,'progress','');meter.max=Math.max(stats.bytes,1);meter.value=value.bytes;
        attach(row,'small',value.count+' · '+inkStorage.bytes(value.bytes));
      }
    }
    await reload(false);
  }
  async function page(sources,pos,query,signal,version,type){
    const issues=action('issues').checked,fuzzy=action('fuzzy').checked;
    if(!ready||(!issues&&!query.trim())||['credentials','preferences','session'].includes(type)){
      return inkStorage.page(sources,pos,query,signal);
    }
    const args={action:'find',query,version,type,fuzzy,issues,start:pos.offset||0};
    const key=JSON.stringify(args);
    async function fetchPage(params){
      const page=await rpc(params);
      return {hits:await inkStorage.loadPage(page.hits),next:page.next};
    }
    const result=await (prefetched?.key===key?prefetched.promise:fetchPage(args));
    signal.throwIfAborted();
    if(result.next!==undefined&&!fuzzy){
      const next={...args,start:result.next};
      const promise=fetchPage(next);promise.catch(()=>{});
      prefetched={key:JSON.stringify(next),promise};
    }
    return {hits:result.hits,next:result.next===undefined?undefined:{offset:result.next}};
  }
  action('build').onclick=()=>run(()=>index());
  action('drop').onclick=()=>{drop();panel.querySelector('[type=search]').value='';reload(false);};
  action('issues').onchange=action('fuzzy').onchange=()=>reload(false);
  async function portable(name,password){
    if(name==='unlock')return index(password);
    const progress=count=>note(count+' records processed…');
    if(name==='backup'){
      const {file,count,saved}=await inkPortable.backup(password,progress);
      const link=document.createElement('a');
      link.href=URL.createObjectURL(file);link.download='Manga-Pro-'+new Date().toISOString().slice(0,10)+'.mps2';
      link.click();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      note(count+' records · '+inkStorage.bytes(file.size)+' backup · '+inkStorage.bytes(saved)+' duplicates avoided.');
    }else{
      const file=q('input[type=file]').files[0];
      const result=await navigator.locks.request('ink-storage-write',()=>inkPortable.restore(file,password,progress));
      inkPolicy.notify();await reload(true);
      note(result.restored+' imported · '+result.skipped+' skipped.');
    }
  }
  for(const name of ['backup','import','unlock'])action(name).onclick=()=>{
    const dialog=panel.querySelector('dialog');
    const title=attach(dialog,'h3',action(name).textContent);title.id='ink-storage-dialog-title';
    const f=attach(dialog,'form','');
    const inputs=[];
    for(const label of name==='backup'?['Passphrase (16 characters minimum)','Repeat passphrase']:['Passphrase']){
      const input=attach(attach(f,'label',label),'input','');
      input.type='password';input.required=true;input.maxLength=1024;input.autocomplete='off';
      if(name==='backup')input.minLength=16;
      inputs.push(input);
    }
    if(name==='unlock')attach(f,'p','Matching records will be searchable in memory until you close this index or leave Storage.');
    if(name==='import')attach(f,'p','Active records in the backup will be imported as readable reader data. Stop running jobs before importing.');
    const buttons=attach(f,'div','');buttons.className='e-buttons';
    const cancel=attach(buttons,'button','Cancel');cancel.type='button';cancel.onclick=()=>dialog.close();
    attach(buttons,'button','Continue').className='primary';
    f.onsubmit=e=>{
      e.preventDefault();
      const password=inputs[0].value;
      if(inputs[1]&&inputs[1].value!==password){inputs[1].setCustomValidity('Passphrases must match.');inputs[1].reportValidity();return;}
      f.reset();dialog.close();run(()=>portable(name,password));
    };
    f.oninput=()=>inputs[1]?.setCustomValidity('');
    dialog.showModal();
  };
  async function maintain(){
    const c=await config();
    if(!panel.classList.contains('active')||!c.secret||(!c.days&&!c.budget))return;
    await navigator.locks.request('ink-storage-write',{ifAvailable:true},async lock=>{
      if(!lock)return;
      const rows=[];
      let size=0;
      for(const source of (await inkStorage.inventory()).filter(x=>x.store==='cache')){
        const db=await inkStorage.connect(source.db);
        try{
          await inkStorage.transaction(db,'cache',false,s=>new Promise((ok,no)=>{
            const cur=s.openCursor();cur.onerror=()=>no(cur.error);
            cur.onsuccess=()=>{
              const row=cur.result;if(!row){ok();return;}
              const at=row.value?.__lastAccessed;
              if(Number.isFinite(at)){
                const bytes=new Blob([JSON.stringify(row.value)]).size;
                size+=bytes;rows.push({...inkStorage.ref(source),key:row.key,at,bytes});
              }
              row.continue();
            };
          }));
        }finally{db.close();}
      }
      const move=[];
      for(const r of rows.sort((a,b)=>a.at-b.at)){
        if((c.budget&&size>c.budget*1048576)||(c.days&&Date.now()-r.at>c.days*86400000)){
          size-=r.bytes;move.push(r);
        }
      }
      if(move.length){
        await inkStorage.protect(move,null,n=>note(n+' archived…'),c);
        inkPolicy.notify();await reload(true);note(move.length+' older records archived.');
      }
    });
  }
  return {page,drop,open:()=>run(maintain),sync:()=>run(config)};
}
