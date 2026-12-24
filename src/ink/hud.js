// A reversible layout. Move the existing controls so callbacks, trusted
// clicks and in-progress state survive an interface switch.
function inkReader(hud){
  const find=id=>hud.querySelector('#'+id);
  const header=find('hud-header'),main=find('hud-main-panel'),live=find('mp-live-controls');
  const advanced=find('hud-tools-panel'),prefs=find('hud-settings-panel');
  const history=[],life=new AbortController();
  function nextPaint(fn){
    let queued=false;
    return ()=>{if(!queued){queued=true;requestAnimationFrame(()=>{queued=false;if(!life.signal.aborted)fn()})}};
  }
  const on=(el,event,fn)=>el.addEventListener(event,fn,{signal:life.signal});
  const create=(tag,cls,parent,text)=>{
    const el=document.createElement(tag);
    if(cls)el.className=cls;
    if(text)el.textContent=text;
    parent.append(el);
    return el;
  };
  function put(el,container){
    if(!el)return;
    const marker=document.createComment('Manga Pro');
    el.before(marker);container.append(el);
    history.push(()=>marker.replaceWith(el));
    return el;
  }
  function title(el,text){
    const node=[...el.childNodes].find(c=>c.nodeType===3&&c.data.trim());
    if(!node)return;
    const old=node.data;node.data=text;
    history.push(()=>{if(node.data===text)node.data=old;});
  }
  function fold(parent,text,open=false){
    const el=create('details','ink-fold',parent);el.open=open;
    create('summary','',el,text);
    return create('div','ink-stack',el);
  }
  function setupCheckpoints(details){
    if(!details)return;
    const list=find('mp-checkpoint-list'),resume=find('mp-resume-from');
    const filters=create('div','ink-filters',details);
    filters.setAttribute('role','group');
    filters.setAttribute('aria-label','Filter panels by status. Select again to show all.');
    const clear=create('button','ink-clear-filter',details,'Show all panels');
    clear.type='button';
    list.before(filters,clear);
    on(clear,'click',()=>applyFilter(''));
    const buttons=new Map();
    let filter='',current;
    function selectPanel(){
      current?.removeAttribute('aria-current');
      current=list.children[resume.valueAsNumber-1];
      current?.setAttribute('aria-current','true');
    }
    function applyFilter(value){
      if(filter!==value)list.scrollTop=0;
      filter=value;
      list.dataset.inkFilter=filter;
      clear.hidden=!filter;
      for(const [state,btn] of buttons)btn.setAttribute('aria-pressed',String(state===filter));
    }
    for(const state of ['complete','partial','failed','pending']){
      const button=create('button','',filters);
      button.type='button';button.dataset.state=state;
      button.title='Show '+state+' panels only. Select again to show all.';
      buttons.set(state,button);
      on(button,'click',()=>applyFilter(filter===state?'':state));
    }
    function refresh(){
      const counts={complete:0,partial:0,failed:0,pending:0};
      for(const card of list.children){
        const state=card.dataset.state;
        if(buttons.has(state))counts[state]++;
        const partial=state==='partial'&&card.textContent.match(/^(\d+) · (\d+\/\d+)$/);
        if(partial){
          // Keep the panel number and saved slice count on separate lines.
          card.textContent=partial[1];
          create('span','ink-saved',card,partial[2]);
        }
        card.setAttribute('aria-label',card.title+(partial?' · '+partial[2]+' slices':''));
      }
      filters.hidden=!list.childElementCount;
      for(const [state,btn] of buttons){
        btn.textContent=counts[state]+' '+state;
        btn.disabled=!counts[state];
      }
      applyFilter(counts[filter]?filter:'');
      selectPanel();
    }
    // The engines replace the entire list as translation progresses.
    const observer=new MutationObserver(nextPaint(refresh));
    observer.observe(list,{childList:true});
    on(list,'click',selectPanel);
    on(resume,'input',selectPanel);
    on(details,'toggle',()=>{if(!details.open)applyFilter('');});
    history.push(()=>{
      observer.disconnect();
      filters.remove();clear.remove();
      delete list.dataset.inkFilter;
      current?.removeAttribute('aria-current');
      for(const card of list.children){
        card.removeAttribute('aria-label');
        const saved=card.querySelector('.ink-saved');
        if(saved)card.textContent=card.firstChild.textContent+' · '+saved.textContent;
      }
    });
    refresh();
  }
  const oldWidth=hud.style.width;
  if(oldWidth==='320px'){
    hud.style.width='362px';
    history.push(()=>{if(hud.style.width==='362px')hud.style.width=oldWidth;});
  }
  const style=create('style','',hud,inkCSS);
  const brand=create('div','ink-brand',header);
  create('span','ink-mark',brand).append(inkIcon('book'));
  create('b','',brand,'Manga Pro');
  create('span','ink-version',brand,globalThis.__mpArc3Injected?'ARC 3':globalThis.__mpArcInjected?'ARC':globalThis.__mpGPU?'v18.gpu':globalThis.__mp18Injected?'v18':globalThis.__mp17Injected?'v17.1':'v16');
  const root=create('div','ink-root',hud);
  const nav=create('div','ink-nav',root);
  nav.setAttribute('role','group');nav.setAttribute('aria-label','Reader workspaces');
  const body=create('div','ink-body',root);
  const globalFields=create('div','ink-fields',body);
  const section=key=>create('div','ink-pane ink-'+key,body);
  const comic=section('comics'),sub=section('subtitles'),tools=section('tools'),settings=section('settings');
  const footer=create('div','ink-footer',root);
  const controls=new Map();
  function show(key){
    if(!controls.has(key))key='comics';
    hud.dataset.ink=key;
    for(const [name,[button,pane]] of controls){
      button.setAttribute('aria-pressed',key===name);
      pane.hidden=key!==name;
    }
    globalFields.hidden=!['comics','subtitles'].includes(key);
    body.scrollTop=0;
  }
  on(nav,'keydown',event=>{
    const items=[...controls.values()].map(([button])=>button);
    const i=items.indexOf(event.target);
    if(i<0||event.altKey||event.metaKey||event.ctrlKey)return;
    const key=event.key;
    const target={ArrowRight:(i+1)%items.length,ArrowLeft:(i+items.length-1)%items.length,Home:0,End:items.length-1}[key];
    if(typeof target!=='number')return;
    event.preventDefault();event.stopPropagation();
    items[target].focus();items[target].click();
  });
  const destroy=()=>{
    life.abort();
    history.reverse().forEach(undo=>undo());
    delete hud.dataset.ink;
    style.remove();root.remove();brand.remove();
  };
  try{
    history.push(inkAppearance(hud,header.children[1],true));
    for(const [name,label,icon,pane] of [
      ['comics','Comics','book',comic],['subtitles','Subtitles','cc',sub],
      ['tools','Tools','tools',tools],['settings','Settings','settings',settings]
    ]){
      if(name==='subtitles' && live.hidden){sub.hidden=true;continue;}
      const btn=create('button','',nav,label);btn.type='button';btn.prepend(inkIcon(icon));
      controls.set(name,[btn,pane]);on(btn,'click',()=>show(name));
    }
    const field=(text,id)=>{
      const label=create('label','',globalFields,text);
      put(find(id),label);
    };
    field('Translate to','target-lang-selector');field('Model','api-selector');
    const run=create('div','ink-actions',comic);
    for(const id of ['ctrl-start-btn','ctrl-pause-btn','ctrl-stop-btn'])put(find(id),run);
    const progress=create('div','ink-progress',comic);
    put(find('active-api-display').parentElement.parentElement,progress);
    put(find('mp-panel-progress'),progress);
    const label=find('chapter-progress-label'),bar=find('hud-progress-bar');
    if(label&&bar){
      const attrs=['role','aria-label','aria-valuenow','aria-valuetext'];
      const saved=attrs.map(k=>bar.getAttribute(k));
      const syncProgress=()=>{
        const text=label.textContent.trim(),match=/^(\d+)\s*\/\s*(\d+)/.exec(text);
        if(!match||!Number(match[2])){
          bar.removeAttribute('aria-valuenow');bar.removeAttribute('aria-valuetext');
          bar.removeAttribute('role');bar.removeAttribute('aria-label');return;
        }
        bar.setAttribute('role','progressbar');bar.setAttribute('aria-label','Chapter translation');
        bar.setAttribute('aria-valuenow',String(Math.min(100,Math.round(100*match[1]/match[2]))));
        bar.setAttribute('aria-valuetext',text);
      };
      const monitor=new MutationObserver(nextPaint(syncProgress));
      monitor.observe(label,{childList:true,characterData:true,subtree:true});syncProgress();
      history.push(()=>{monitor.disconnect();attrs.forEach((k,i)=>saved[i]===null?bar.removeAttribute(k):bar.setAttribute(k,saved[i]));});
    }
    const glass=fold(settings,'Reading comfort');
    const opacity=create('input','',glass);
    opacity.type='range';opacity.min='65';opacity.max='100';opacity.value='100';opacity.setAttribute('aria-label','HUD opacity');
    const priorOpacity=hud.style.opacity;
    on(opacity,'input',()=>hud.style.opacity=opacity.value/100);
    const dock=create('button','',glass,'Dock to nearest edge');
    on(dock,'click',()=>{
      const r=hud.getBoundingClientRect();
      hud.style.left=(r.left+r.width/2<innerWidth/2?10:Math.max(0,innerWidth-r.width-10))+'px';hud.style.right='auto';
    });
    const pill=create('button','ink-pill',hud,'Reading progress');
    pill.type='button';pill.title='Expand Manga Pro';
    const shrink=create('button','',glass,'Collapse to progress pill');
    const mini=create('button','',sub,'Minimal subtitles');
    function compact(value){
      hud.toggleAttribute('data-ink-pill',value);
      pill.textContent=hud.dataset.ink==='subtitles'?'CC · Subtitles':(label?.textContent.trim()||'Open reader');
      if(value)pill.focus({preventScroll:true});
    }
    on(mini,'click',()=>compact(true));on(shrink,'click',()=>compact(true));on(pill,'click',()=>compact(false));
    on(pill,'pointerenter',e=>{if(e.pointerType==='mouse')compact(false)});
    const updatePill=new MutationObserver(nextPaint(()=>{if(hud.dataset.ink==='comics')pill.textContent=label.textContent.trim()||'Reading progress'}));
    if(label)updatePill.observe(label,{subtree:true,childList:true,characterData:true});
    let dragging=false,placed=false;
    function place(edge,y,remember){
      if(!['left','right'].includes(edge)||life.signal.aborted)return;
      const width=hud.offsetWidth||362;
      hud.style.left=(edge==='left'?10:Math.max(0,innerWidth-width-10))+'px';
      hud.style.right='auto';hud.style.bottom='auto';
      hud.style.top=Math.max(0,Math.min(innerHeight-68,Math.round(innerHeight*y)))+'px';
      if(remember)chrome.runtime.sendMessage({action:'inkDock',edge,y}).catch(()=>{});
    }
    function magnet(){
      placed=true;
      const r=hud.getBoundingClientRect();
      place(r.left+r.width/2<innerWidth/2?'left':'right',r.top/Math.max(1,innerHeight),true);
    }
    on(dock,'click',magnet);
    on(header,'pointerdown',e=>{dragging=!e.target.closest('button,input,select,a')});
    on(window,'pointerup',()=>{if(dragging){dragging=false;magnet()}});
    on(window,'pointercancel',()=>{dragging=false});
    chrome.runtime.sendMessage({action:'inkDock'}).then(v=>{if(v&&!placed&&!dragging)place(v.edge,v.y,false)}).catch(()=>{});
    history.push(()=>{updatePill.disconnect();mini.remove();pill.remove();delete hud.dataset.inkPill});
    const cinema=create('button','',glass,'Hide HUD during fullscreen');
    on(cinema,'click',()=>cinema.setAttribute('aria-pressed',String(cinema.getAttribute('aria-pressed')!=='true')));
    on(document,'fullscreenchange',()=>hud.toggleAttribute('data-ink-cinema',!!document.fullscreenElement&&cinema.getAttribute('aria-pressed')==='true'));
    history.push(()=>{hud.style.opacity=priorOpacity;hud.removeAttribute('data-ink-cinema')});
    const editing=create('div','ink-edit',comic);
    for(const id of ['reader-original-btn','reader-edit-btn'])put(find(id),editing);
    const files=fold(comic,'Chapter & bookmarks');
    put(find('studio-bookmark'),files);
    put(find('ctrl-restore-btn'),files);
    const checkpoints=put(find('mp-checkpoint-details'),comic);
    setupCheckpoints(checkpoints);
    const series=find('mp18-series')||find('mp17-series');
    if(series)put(series.closest('details'),comic);
    // Keep the latest status visible even when the activity drawer is closed.
    const log=find('hud-logs');
    const activity=fold(comic,'Activity log');
    put(log,activity);
    const latest=create('div','ink-latest',comic);
    progress.append(latest);
    latest.setAttribute('role','status');
    const update=()=>{
      const text=log.lastElementChild?.innerText||log.lastElementChild?.textContent||'';
      latest.textContent=text.replace(/^\[[\d:]+\]\s*/,'').replace(/^\p{Extended_Pictographic}\uFE0F?\s*/u,'');
      const steps=/Processing Panel (\d+)\s*\/\s*(\d+)/i.exec(text);
      if(steps&&+steps[2])latest.textContent='Translating chapter · '+steps[1]+' of '+steps[2]+' panels';
      latest.hidden=!text || /Tip:|Queue controls ready/.test(text);
    };
    const changes=new MutationObserver(nextPaint(update));changes.observe(log,{childList:true});
    history.push(()=>changes.disconnect());update();
    const gpu=find('mp18-adapter')?.closest('details');
    if(gpu)put(gpu,sub);
    put(live,sub);
    const start=find('mp-live'),liveStatus=find('mp-live-status');
    const extra=[...live.children].filter(el=>el!==start && el!==liveStatus &&
      el!==find('mp-shift-row') && !el.contains(find('mp-source')) && !el.contains(find('mp-mode')));
    // Frequency and export controls remain below the primary action.
    if(extra.length){
      const options=fold(sub,'Audio & subtitle options');
      for(const el of extra){
        if(el.querySelector('[id$="-export"]')){
          const exports=fold(sub,'Transcript & export');
          put(el.firstElementChild,options);
          put(el,exports);
        }
        else if(el.contains(find('mp18-voices'))||el.contains(find('mp18-local')))put(el,live);
        else put(el,options);
      }
    }
    for(const el of [...main.children]){
      if(el.tagName==='DETAILS')put(el,settings);
    }
    const search=put(find('studio-search'),tools);
    const commandHint=search.placeholder;
    search.placeholder='Search commands…';
    search.title=commandHint;
    history.push(()=>{search.placeholder=commandHint;search.removeAttribute('title');});
    for(const id of ['ctrl-viewport-btn','ctrl-lasso-btn','ctrl-screenshot-btn']){
      on(find(id),'click',()=>show('comics'));
    }
    put(advanced,tools);put(prefs,settings);
    for(const panel of [advanced,prefs]){
      for(const heading of panel.querySelectorAll('strong'))
        title(heading,heading.textContent.replace(/^[^\p{L}]+/u,''));
    }
    for(const [id,label] of Object.entries({
      'ctrl-viewport-btn':'Viewport only','ctrl-lasso-btn':'Crop area','ctrl-restart-btn':'Reset rendered canvas',
      'ctrl-clear-cache':'Clear chapter cache','studio-center':'Control center','ctrl-screenshot-btn':'Translate visible region'
    }))if(find(id))title(find(id),label);
    const adorn=(el,name)=>{
      if(!el)return;
      const mark=inkIcon(name);
      mark.classList.add('ink-glyph');el.prepend(mark);history.push(()=>mark.remove());
    };
    for(const pane of [comic,sub]){
      const symbols=pane===comic?['tag','panels',...(series?['layers']:[]),'pulse']:['settings','down'];
      const drawers=[...pane.children].filter(e=>e.tagName==='DETAILS');
      drawers.forEach((el,i)=>adorn(el.querySelector('summary'),symbols[i]||'list'));
    }
    // Engine refreshes replace these button labels with textContent.
    // Keep the decoration in sync without modifying their callbacks.
    for(const [id,name] of [['reader-original-btn','book'],['reader-edit-btn','pen']]){
      const el=find(id);
      if(!el)continue;
      const glyph=inkIcon(name);glyph.classList.add('ink-glyph');
      el.prepend(glyph);
      const watcher=new MutationObserver(()=>{if(glyph.parentNode!==el)el.prepend(glyph);});
      watcher.observe(el,{childList:true});
      history.push(()=>{watcher.disconnect();glyph.remove();});
    }
    const center=put(find('studio-center'),footer);
    const controlsLabel=[['reader-original-btn','Compare with the original · Alt+Shift+T'],['hud-minimize-btn','Hide panel · Alt+Shift+M'],['hud-close-btn','Stop and close']];
    for(const [id,label] of controlsLabel){
      const el=find(id),old=el.getAttribute('title');
      el.title=label;
      history.push(()=>{if(old===null)el.removeAttribute('title');else el.title=old;});
    }
    const keyStatus=put(find('hud-key-indicator'),footer);
    const statusText=document.createElement('span');
    statusText.className='ink-keys';
    statusText.append(inkIcon('key'));
    footer.append(statusText);
    statusText.append(keyStatus);
    const icon=inkIcon('out');center.append(icon);history.push(()=>icon.remove());
    on(find('hud-tools-btn'),'click',()=>show('tools'));
    on(find('hud-settings-btn'),'click',()=>show('settings'));
    on(body,'mousedown',e=>e.stopPropagation());
    history.push(inkAssist(comic,latest),inkAssist(sub,liveStatus));
    const stop=find('ctrl-stop-btn');
    const focusButton=create('button','ink-expand',body);
    focusButton.type='button';body.prepend(focusButton);
    let override=null,previous='';
    const adapt=()=>{
      const panel=hud.dataset.ink;
      const active=panel==='comics'&&!stop.disabled||panel==='subtitles'&&/^Stop/i.test(start.textContent.trim());
      const state=active?panel:'';
      if(state!==previous){
        override=active&&body.contains(document.activeElement)&&!document.activeElement.closest('.ink-actions,#mp-live')?false:null;
        previous=state;
      }
      const focus=active&&(override??!hud.hasAttribute('data-ink-expanded'));
      if(focus!==hud.hasAttribute('data-ink-focus')){
        hud.toggleAttribute('data-ink-focus',focus);
        if(focus)body.scrollTop=0;
      }
      focusButton.hidden=!active;
      focusButton.setAttribute('aria-expanded',String(!focus));
      focusButton.replaceChildren(inkIcon('focus'),focus?'Show all controls':'Focus view');
    };
    on(focusButton,'click',()=>{override=!hud.hasAttribute('data-ink-focus');adapt();});
    const busy=new MutationObserver(records=>{
      if(records.some(r=>r.attributeName==='data-ink-expanded'))override=null;
      adapt();
    });
    busy.observe(hud,{attributes:true,attributeFilter:['data-ink','data-ink-expanded']});
    busy.observe(stop,{attributes:true,attributeFilter:['disabled']});
    busy.observe(start,{childList:true,subtree:true,characterData:true});
    history.push(()=>{busy.disconnect();delete hud.dataset.inkFocus;});
    const reveal=(key,el)=>{
      show(key);override=false;adapt();
      const details=el.closest('details');if(details)details.open=true;
      const field=el.matches('details')?el.querySelector('summary'):el;
      field?.focus({preventScroll:true});
      if(field)body.scrollTop+=field.getBoundingClientRect().top-body.getBoundingClientRect().top-8;
    };
    history.push(inkCommands(hud,header.children[1],()=>[
      ...[...controls].map(([key,[b]])=>[({comics:'book',subtitles:'cc',tools:'tools',settings:'settings'})[key],b.textContent,'workspace',()=>show(key)]),
      ...[['comics','target-lang-selector','Translation language'],['comics','api-selector','Choose model'],
          ['comics','studio-bookmark','Bookmark chapter'],['comics','mp-checkpoint-details','Chapter checkpoints'],
          ['comics','reader-edit-btn','Edit bubbles'],['comics','reader-original-btn','Show original · Alt+Shift+T'],
          ['subtitles','mp-source','Spoken language'],['subtitles','mp-mode','Subtitle mode'],
          ['tools','ctrl-screenshot-btn','Translate visible region']].filter(([key,id])=>controls.has(key)&&find(id)&&!find(id).hidden)
        .map(([key,id,label])=>[key==='subtitles'?'cc':'focus','Go to '+label,'',()=>reveal(key,find(id))]),
      ['settings','Control center','keys',()=>center.click()],
      ['book','Compare artwork','show original Alt+Shift+T',()=>find('reader-original-btn').click()],
      ['pen','Toggle bubble editing','edit',()=>find('reader-edit-btn').click()],
      ['focus',hud.hasAttribute('data-ink-expanded')?'Enable adaptive HUD':'Keep HUD expanded','focus view',()=>inkSet(hud,'mpInkExpanded',!hud.hasAttribute('data-ink-expanded'))]
    ]));
    return {hud,show,destroy};
  }catch(error){
    destroy();throw error;
  }
}
let inkPanel,waiting,lastWorkspace='comics';
chrome.runtime.onMessage.addListener((m,sender)=>{
  if(sender.id===chrome.runtime.id&&m?.action==='inkLayoutChanged'){
    globalThis.__mpInk.select(m.mode,inkPanel?.hud.dataset.ink||lastWorkspace);
  }
});
globalThis.__mpInk={
  select(mode,workspace){
    lastWorkspace=workspace;
    waiting?.disconnect();
    const hud=document.getElementById('gemini-manga-hud');
    if(inkPanel && (mode!=='ink'||inkPanel.hud!==hud)){
      inkPanel.destroy();inkPanel=null;
    }
    if(mode!=='ink')return;
    if(!hud){
      // Auto-resume may attach the controls after the script is loaded.
      waiting=new MutationObserver(()=>{
        if(document.getElementById('gemini-manga-hud'))this.select(mode,workspace);
      });
      if(document.body)waiting.observe(document.body,{childList:true});
      return;
    }
    if(!inkPanel){
      inkPanel=inkReader(hud);
      // Tear down document-level cursor and menu listeners with this HUD.
      waiting=new MutationObserver(()=>{
        if(!hud.isConnected)this.select(mode,lastWorkspace);
      });
    }
    waiting.observe(hud.parentNode,{childList:true});
    inkPanel.show(workspace);
  }
};
