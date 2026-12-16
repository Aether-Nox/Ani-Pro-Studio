// Each page keeps its original controller and local data. Reversible only
// presentation changes, so switching interfaces does not reset forms.
(()=>{
  if(!globalThis.chrome?.storage?.local)return;
  if(document.querySelector('#page-wrap')&&typeof MangaCore!=='undefined'){
    const version=location.pathname.match(/(17|18)\.html$/)?.[1]||'15';
    inkPolicy.install(MangaCore,'manga-pro-v'+version);
    // Bind this local reader once. Opening a second picker never changes
    // the engine midway through a chapter in an existing reader.
    if(version==='18'&&typeof globalThis.send17==='function'){
      const original=globalThis.send17;
      const engine=chrome.storage.local.get('mpEngine').then(({mpEngine})=>{
        if(mpEngine==='arc3')document.querySelector('#translate').textContent='Translate with ARC 3.0';
        if(mpEngine==='arc')document.querySelector('#translate').textContent='Translate with ARC';
        return mpEngine;
      }).catch(()=>'mana');
      globalThis.send17=async data=>data?.action==='translateImage'&&['arc','arc3'].includes(await engine)
        ?chrome.runtime.sendMessage({action:'mpArc',data:{...data,arc3:(await engine)==='arc3'}}):original(data);
    }
  }
  let undo;
  function mount(){
    const q=sel=>document.querySelector(sel),body=document.body;
    const type=q('#studio-tabs')?'options':q('#page-wrap')?'reader':'gpu';
    const code=type==='gpu'?'18.gpu':location.pathname.match(/(17|18)\.html$/)?.[1]||'16';
    const pageSuffix=code==='16'?'':type==='gpu'?'18':code;
    const added=[],moves=[],events=new AbortController();
    const add=(tag,parent,cls,text)=>{
      const item=document.createElement(tag);
      if(cls)item.className=cls;
      if(text)item.textContent=text;
      parent.append(item);added.push(item);return item;
    };
    const move=(item,parent)=>{
      const marker=document.createComment('Ink');
      item.before(marker);parent.append(item);moves.push(()=>marker.replaceWith(item));
    };
    const icon=(el,name)=>{
      const svg=inkIcon(name);el.prepend(svg);added.push(svg);
    };
    const link=add('link',document.head);
    link.rel='stylesheet';link.href='dist/ink-pages.css';
    body.dataset.inkPage=type;
    const head=q('header'),logo=add('div',head,'i-identity');
    const mark=add('img',logo);mark.src='icons/ink48.png';mark.alt='';mark.width=32;mark.height=32;
    add('b',logo,'','Manga Pro');add('span',logo,'','v'+code);
    head.prepend(logo);
    const controls=add('div',head,'i-links');
    moves.push(inkAppearance(body,controls));
    if(type!=='gpu'){
      const open=add('a',controls,'',type==='options'?'Local reader':'Control center');
      open.href=(type==='options'?'reader':'options')+pageSuffix+'.html';
      open.target='_blank';open.rel='noopener';
      icon(open,type==='options'?'book':'settings');
    }
    const change=add('button',controls,'i-revert','Original UI');
    change.title='Switch to the original interface';
    change.onclick=()=>chrome.storage.local.set({mpInterface:'original'});
    function hero(parent,overline,title){
      const div=add('div',parent,'i-hero');
      add('span',div,'',overline);add('h1',div,'',title);
      parent.prepend(div);
    }
    if(type==='options'){
      const nav=q('#studio-tabs');
      const labels={dashboard:['list','Overview'],appearance:['color','Appearance'],credentials:['key','API keys'],library:['book','Library'],resume:['tag','Checkpoints'],history:['clock','Translation history'],vocabulary:['layers','Glossary'],storage:['lock','Data & privacy']};
      for(const btn of nav.querySelectorAll('button')){
        const [glyph,label]=labels[btn.dataset.tab]||['book',btn.textContent];
        const original=btn.textContent;
        btn.textContent=label;icon(btn,glyph);
        moves.push(()=>{btn.textContent=original;});
        btn.addEventListener('click',()=>window.scrollTo(0,0),{signal:events.signal});
      }
      const label=add('span',nav,'i-label','Control center');nav.prepend(label);
      moves.push(inkStorageView(nav));
      if(code==='18'){
        const gpu=add('a',nav,'i-gpu','GPU settings');gpu.href='gpu.html';icon(gpu,'chip');
      }
      hero(q('#dashboard'),'Overview','Translation activity');
      const a=q('#analytics');
      const full=add('button',q('#dashboard'),'i-full','View all metrics');
      a.after(full);
      full.setAttribute('aria-expanded','false');
      full.onclick=()=>{
        const expanded=a.classList.toggle('i-expanded');
        full.textContent=expanded?'Show fewer metrics':'View all metrics';
        full.setAttribute('aria-expanded',String(expanded));
      };
      moves.push(()=>a.classList.remove('i-expanded'));
      const tabs=add('div',q('#credentials'),'i-keys');
      const sections=[...q('#credentials').querySelectorAll('section.panel')];
      for(const [n,panel] of sections.entries()){
        const text=panel.querySelector('h3')?.textContent||(['Vault','Session key','Import keys'][n]||'Keys');
        const btn=add('button',tabs,'',text);
        btn.onclick=()=>{
          tabs.querySelectorAll('button').forEach(t=>t.setAttribute('aria-pressed',String(t===btn)));
          sections.forEach(e=>e.classList.toggle('i-inactive',e!==panel));
        };
        moves.push(()=>panel.classList.remove('i-inactive'));
      }
      if(sections.length){
        sections[0].before(tabs);tabs.firstChild.click();
      }
    }else if(type==='reader'){
      const box=q('main>.panel'),file=add('details',box,'i-library');
      const summary=add('summary',file,'','Chapter files');icon(summary,'book');
      file.open=true;
      const rows=box.querySelectorAll('.row');
      for(const node of [...box.children]){
        if(node===rows[1])break;
        if(node!==file)move(node,file);
      }
      box.prepend(file);
      hero(q('main'),'Local library','Comic reader');
      const watch=new MutationObserver(()=>{if(q('#page').getAttribute('src'))file.open=false;});
      watch.observe(q('#page'),{attributes:true,attributeFilter:['src']});
      moves.push(()=>watch.disconnect());
    }else{
      const title=add('div',q('main'),'i-hero');
      add('span',title,'','Hardware');add('h1',title,'','GPU settings');
      head.after(title);
      inkNeedsPack().then(missing=>{
        if(missing&&title.isConnected){
          const help=add('p',q('main'),'','Extract Manga-Pro-Whisper-Small.zip into this extension folder and reload to enable local Whisper Small.');
          title.after(help);
        }
      });
    }
    return ()=>{
      events.abort();moves.forEach(fn=>fn());added.forEach(el=>el.remove());
      delete body.dataset.inkPage;
    };
  }
  function set(style){
    if(style==='ink'){undo??=mount();}
    else if(undo){undo();undo=null;}
  }
  chrome.storage.onChanged.addListener((values,area)=>{if(area==='local'&&values.mpInterface)set(values.mpInterface.newValue??(undo?'ink':'original'));});
  chrome.storage.local.get('mpInterface').then(s=>set(s.mpInterface));
})();
