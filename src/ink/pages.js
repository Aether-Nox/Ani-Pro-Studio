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
    link.onload=link.onerror=()=>{if(link.isConnected)document.documentElement.style.removeProperty('visibility');};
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
      open.target='_blank';open.rel='noopener';open.title=open.textContent;open.setAttribute('aria-label',open.title);
      icon(open,type==='options'?'book':'settings');
    }
    function hero(parent,overline,title){
      const div=add('div',parent,'i-hero');
      add('span',div,'',overline);add('h1',div,'',title);
      parent.prepend(div);
    }
    if(type==='options'){
      const nav=q('#studio-tabs');
      const labels={dashboard:['list','Overview'],appearance:['color','Appearance'],credentials:['key','API keys'],library:['book','Library'],resume:['tag','Checkpoints'],history:['clock','Translation history'],vocabulary:['layers','Glossary'],storage:['settings','Advanced']};
      for(const btn of nav.querySelectorAll('button')){
        const [glyph,label]=labels[btn.dataset.tab]||['book',btn.textContent];
        const original=btn.textContent;
        btn.textContent=label;icon(btn,glyph);
        moves.push(()=>{btn.textContent=original;});
        btn.addEventListener('click',()=>window.scrollTo(0,0),{signal:events.signal});
      }
      const label=add('span',nav,'i-label','Control center');nav.prepend(label);
      moves.push(inkStorageView(nav));
      // The launcher owns its preferences. Keep engine and vault settings in their existing tabs.
      for(const [workspace,title,glyph,description,links] of [
        ['comics','Translation','book','Choose the language for the chapter and visible area shortcuts. Confirm in the reader before sending artwork to Gemini.',[['resume','Chapter checkpoints'],['vocabulary','Names and glossary'],['history','Translation history']]],
        ['subtitles','Subtitles','pulse','Open Manga Pro on the video tab to choose a caption track or live input. Use Sync for recorded video on ARC 3.0. Audio capture requires your permission.',[['ink-storage','Manage saved captions'],['credentials','API keys']]]
      ]){
        const tab=add('button',nav,'',title);
        tab.type='button';tab.dataset.tab='ink-'+workspace;icon(tab,glyph);
        nav.querySelector('[data-tab=appearance]').before(tab);
        const view=add('section',q('main'),'section i-workspace');
        view.id=tab.dataset.tab;
        hero(view,'Launcher',title);
        const group=add('div',view,'panel');
        add('h2',group,'',workspace==='comics'?'Chapter shortcuts':'Video captions');
        add('p',group,'',description);
        let language;
        if(workspace==='comics'){
          const label=add('label',group,'','Target language');
          language=add('select',label);
          language.add(new Option('Reader language',''));
          for(const name of 'English Spanish French Portuguese Indonesian German Italian Hindi Korean Chinese Japanese'.split(' '))language.add(new Option(name,name));
        }
        const choose=add('button',group,'primary',workspace==='comics'?'Use Comics in launcher':'Use Subtitles in launcher');
        const status=add('span',group);status.setAttribute('role','status');
        const actions=add('div',view,'i-work-links');
        for(const [key,title] of links){
          const target=nav.querySelector('[data-tab="'+key+'"]');
          if(target)add('button',actions,'',title).onclick=()=>target.click();
        }
        choose.onclick=async()=>{
          choose.disabled=true;
          try{
            await chrome.storage.local.set({mpWorkspace:workspace,...(language?{inkTarget:language.value}:{})});
            status.textContent='Saved for the next time you open Manga Pro.';
          }catch{status.textContent='Unable to save launcher preferences.'}
          finally{choose.disabled=false;}
        };
        tab.onclick=async()=>{
          for(const b of nav.querySelectorAll('button[data-tab]'))b.setAttribute('aria-selected',String(b===tab));
          for(const p of document.querySelectorAll('main .section'))p.classList.toggle('active',p===view);
          window.scrollTo(0,0);
          choose.disabled=true;if(language)language.disabled=true;
          try{
            const prefs=await chrome.storage.local.get(['mpWorkspace','inkTarget']);
            if(language)language.value=prefs.inkTarget||'';
            status.textContent=(prefs.mpWorkspace||'comics')===workspace?'Current launcher workspace':'';
            choose.disabled=false;if(language)language.disabled=false;
          }catch{status.textContent='Unable to read launcher preferences.'}
        };
      }
      const section=add('span',nav,'i-label i-reader-group','Reading tools');
      const room=add('a',nav,'i-gpu','Local reader');
      room.href='reader'+pageSuffix+'.html';icon(room,'book');
      const privacy=add('a',nav,'i-gpu','Privacy');
      privacy.href='browser.html#privacy';icon(privacy,'lock');
      const appearance=add('a',nav,'i-gpu','Color themes');appearance.href='browser.html#appearance';icon(appearance,'color');
      const historyLink=add('a',nav,'i-gpu','Reading history');historyLink.href='browser.html#history';icon(historyLink,'clock');
      moves.push(()=>{section.remove();room.remove();privacy.remove();historyLink.remove();appearance.remove()});
      const grant=q('#grant');
      if(grant){
        // Query only running reader scripts. The user reviews exact hosts before
        // Chrome is asked for any optional permission. No URL history is stored.
        const review=add('div',grant.parentNode,'i-host-review');
        grant.before(review);
        const scan=add('button',review,'','Review blocked hosts');
        scan.type='button';
        const choices=add('div',review,'i-host-choices');
        const approve=add('button',review,'','Allow selected hosts');
        approve.type='button';approve.hidden=true;approve.disabled=true;
        const message=add('output',review);
        message.setAttribute('role','status');
        const selected=()=>[...choices.querySelectorAll('input:checked')].map(c=>c.value);
        choices.onchange=()=>{approve.disabled=!selected().length;};
        scan.onclick=async e=>{
          if(!e.isTrusted||scan.disabled)return;
          scan.disabled=true;approve.hidden=true;approve.disabled=true;
          choices.replaceChildren();
          try{
            const tabs=await chrome.tabs.query({currentWindow:true});
            const found=await Promise.all(tabs.map(t=>chrome.tabs.sendMessage(t.id,{action:'readerImageHosts'},{frameId:0}).catch(()=>[])));
            const origins=new Set();
            for(const raw of found.flat()){
              if(typeof raw!=='string'||!/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(raw))continue;
              const site=new URL(raw);
              origins.add(site.protocol+'//'+site.hostname);
            }
            for(const origin of origins){
              if(await chrome.permissions.contains({origins:[origin+'/*']}))continue;
              const label=document.createElement('label'),input=document.createElement('input');
              input.type='checkbox';input.value=origin+'/*';
              label.append(input,document.createTextNode(origin));choices.append(label);
            }
            approve.hidden=!choices.childElementCount;
            message.textContent=approve.hidden?'No pending image permissions in open readers in this window.':
              'Only select hosts you trust. Access applies to all paths and ports on the selected hosts.';
          }catch{message.textContent='Could not read open readers. You can still enter one image host below.';}
          finally{scan.disabled=false;}
        };
        approve.onclick=async e=>{
          const origins=selected();
          if(!e.isTrusted||!origins.length||approve.disabled)return;
          scan.disabled=true;approve.disabled=true;
          try{
            const ok=await chrome.permissions.request({origins});
            if(ok){
              for(const input of choices.querySelectorAll('input'))if(origins.includes(input.value))input.parentElement.remove();
              approve.hidden=!choices.childElementCount;
            }
            message.textContent=ok?'Access granted. Press Start in the reader to retry.':'Access was not granted.';
          }catch{message.textContent='Check the browser’s site permissions and try again.';}
          finally{scan.disabled=false;choices.onchange();}
        };
        const form=add('form',grant.parentNode,'i-host-access');
        grant.before(form);
        const label=add('label',form,'','Allow one image host');
        const field=add('input',label);
        field.required=true;field.type='url';field.placeholder='https://images.example.org';
        field.autocomplete='off';field.spellcheck=false;
        const allow=add('button',form,'','Allow host');
        allow.type='submit';
        const result=add('output',form);
        result.setAttribute('role','status');
        form.onsubmit=async e=>{
          e.preventDefault();
          if(!e.isTrusted||allow.disabled)return;
          let site;
          try{
            if(!/^https?:\/\/[a-z0-9.-]+(?::\d+)?\/?$/i.test(field.value))throw Error();
            site=new URL(field.value);
            if(!/^https?:$/.test(site.protocol)||site.username||site.password||site.hostname.includes('*')||
               site.pathname!=='/'||site.search||site.hash)throw Error();
          }catch{
            result.textContent='Enter just the image origin shown in the reader, including https:// or http://.';
            return;
          }
          const host=site.protocol+'//'+site.hostname;
          allow.disabled=true;
          try{
            const ok=await chrome.permissions.request({origins:[host+'/*']});
            result.textContent=ok?'Access granted for '+host+'. Press Start in the reader to retry.':'Access was not granted.';
          }catch{result.textContent='Could not request access. Check the browser’s site permissions.';}
          finally{allow.disabled=false;}
        };
      }
      if(code==='18'){
        const gpu=add('a',nav,'i-gpu','GPU settings');gpu.href='gpu.html';icon(gpu,'chip');
      }
      if(code==='18'){
        const shieldTab=add('button',nav,'','Shield');
        shieldTab.type='button';shieldTab.dataset.tab='ink-shield';icon(shieldTab,'shield');
        const pane=add('section',q('main'),'section');
        pane.id='ink-shield';
        const frame=add('iframe',pane,'');
        frame.title='Shield protection and diagnostics';
        frame.style.cssText='display:block;border:none;width:100%;max-width:100%;height:max(245px,calc(100dvh - 168px));border-radius:16px';
        shieldTab.onclick=()=>{
          for(const b of nav.querySelectorAll('button[data-tab]'))b.setAttribute('aria-selected',String(b===shieldTab));
          for(const p of document.querySelectorAll('main .section'))p.classList.toggle('active',p===pane);
          if(!frame.hasAttribute('src'))frame.src=chrome.runtime.getURL('shield/control.html')+'?tab='+sourceTab;
          window.scrollTo(0,0);
        };
        addEventListener('message',e=>{
          if(e.source===frame.contentWindow&&e.origin===location.origin&&e.data==='inkShieldClose')nav.querySelector('[data-tab=dashboard]').click();
        },{signal:events.signal});
        // Keep the selected section visible when the sidebar becomes a scrolling tab row.
        const positionTab=()=>{
          if(shieldTab.getAttribute('aria-selected')!=='true'||nav.scrollWidth<=nav.clientWidth)return;
          const parent=nav.getBoundingClientRect(),button=shieldTab.getBoundingClientRect();
          nav.scrollLeft+=button.left+button.width/2-parent.left-parent.width/2;
        };
        const navSize=new ResizeObserver(positionTab);
        navSize.observe(nav);
        moves.push(()=>navSize.disconnect());
        let sourceTab=0;
        const syncShield=()=>{
          const doc=frame.contentDocument,root=doc?.querySelector('#shieldCenter');
          if(!root)return;
          const ink=getComputedStyle(body),dark=body.dataset.inkScheme==='dark';
          for(const [name,value] of Object.entries({paper:'paper',card:'surface',edge:'line',text:'ink',muted:'muted',accent:'red',wash:'hover',ok:'complete'})){
            root.style.setProperty('--'+name,ink.getPropertyValue('--'+value));
          }
          root.style.colorScheme=dark?'dark':'light';
          const css=doc.getElementById('ink-layout')||doc.createElement('style');
          css.id='ink-layout';
          css.textContent='#shieldCenter .scores{grid-template-columns:repeat(4,minmax(0,1fr))}@media(max-width:580px){#shieldCenter .scores{grid-template-columns:repeat(2,minmax(0,1fr))}}#shieldCenter .shell{padding-top:8px}#shieldCenter{font-family:system-ui,sans-serif}';
          if(!css.isConnected)doc.head.append(css);
        };
        const appearance=new MutationObserver(syncShield);
        appearance.observe(body,{attributes:true,attributeFilter:['data-ink-scheme','data-ink-scene']});
        frame.addEventListener('load',syncShield,{signal:events.signal});
        moves.push(()=>appearance.disconnect());
        chrome.tabs.getCurrent().then(async t=>{
          if(!t?.id)return;
          const key='openShield:'+t.id;
          const link=(await chrome.storage.session.get(key))[key];
          if(!link)return;
          await chrome.storage.session.remove(key);
          if(!events.signal.aborted && Date.now()-link.at<30000){
            sourceTab=Number(link.source)||0;
            shieldTab.click();
          }
        }).catch(()=>{});

        moves.push(()=>{pane.remove();shieldTab.remove()});
      }
      // The experiment flag is never read from an imported local preference.
      const trial=add('button',nav,'','Experimentation');
      trial.type='button';trial.dataset.tab='ink-trial';icon(trial,'flask');
      const panel=add('section',q('main'),'section');
      panel.id='ink-trial';
      add('h2',panel,'','Experimentation');
      const card=add('form',panel,'panel i-trial-card');
      add('h3',card,'','Try the original interface');
      add('p',card,'','Switch all open Manga Pro panels and pages for this browser session. Your engine, saved translations and storage settings stay the same. Return to Ink from the launcher at any time.');
      const promptLabel=add('label',card,'','Type REVERT to continue');
      const codeInput=add('input',promptLabel);
      codeInput.type='text';codeInput.autocomplete='off';codeInput.spellcheck=false;
      codeInput.setAttribute('autocapitalize','off');
      const apply=add('button',card,'primary','Switch interface');
      apply.type='submit';apply.disabled=true;
      const feedback=add('p',card);feedback.setAttribute('role','status');
      const reset=()=>{codeInput.value='';apply.disabled=true;feedback.textContent='';};
      codeInput.oninput=()=>{apply.disabled=codeInput.value!=='REVERT';};
      trial.onclick=()=>{
        for(const b of nav.querySelectorAll('button[data-tab]'))b.setAttribute('aria-selected',String(b===trial));
        for(const p of document.querySelectorAll('main .section'))p.classList.toggle('active',p===panel);
        reset();window.scrollTo(0,0);
      };
      nav.addEventListener('click',event=>{
        reset();
        const item=event.target.closest('[data-tab]');
        if(item&&nav.scrollWidth>nav.clientWidth){
          const box=nav.getBoundingClientRect(),tab=item.getBoundingClientRect();
          nav.scrollLeft+=tab.left+tab.width/2-box.left-box.width/2;
        }
      },{signal:events.signal});
      card.onsubmit=async event=>{
        event.preventDefault();
        if(!event.isTrusted||!panel.classList.contains('active')||codeInput.value!=='REVERT'||apply.disabled)return;
        reset();
        try{await chrome.storage.session.set({inkExperiment:true});}
        catch{feedback.textContent='Could not switch the interface. Please try again.';}
      };
      moves.push(()=>{if(panel.classList.contains('active'))nav.querySelector('[data-tab=dashboard]').click();});
      // Search only the navigation labels and public synonyms. The finder
      // never reads keys, private records, file names or browsing history.
      const hints={dashboard:'overview analytics metrics activity usage statistics',
        appearance:'font theme settings colors',credentials:'api vault unlock password session keys',
        library:'bookmark chapter series',resume:'progress resume chapter',history:'panels translations recent',
        vocabulary:'dictionary names terms',storage:'privacy data cleanup delete',
        'ink-comics':'language chapter shortcuts','ink-subtitles':'video captions live sync','ink-shield':'ad blocker filtering protection diagnostics','ink-trial':'experimentation','ink-storage':'records database backups delete export encrypted captions subtitle storage'};
      moves.push(inkCommands(body,controls,()=>[
        ...[...nav.querySelectorAll('button[data-tab],a.i-gpu')].map(target=>{
          const key=target.dataset.tab;
          return [labels[key]?.[0]||(key==='ink-trial'?'flask':key?'data':'chip'),target.textContent.trim(),hints[key]||'',()=>{
            target.click();if(key)target.focus({preventScroll:true});
          }];
        }),
        ['book','Open local reader','comic chapter',()=>controls.querySelector('a').click()],
        ['play','Replay tour','welcome help demo',()=>q('.i-replay').click()],
        ['motion',body.hasAttribute('data-ink-still')?'Use system motion':'Reduce motion','animations',()=>q('.i-comfort input').click()]
      ]));
      hero(q('#dashboard'),'Overview','Translation activity');
      moves.push(inkDashboard(q('#dashboard .i-hero'),nav,code));
      const replay=add('a',q('#dashboard .i-hero'),'i-replay','Replay tour');
      replay.href='welcome.html';replay.target='_blank';replay.rel='noopener';icon(replay,'play');
      const preferences=add('div',q('#appearance'),'i-comfort');
      q('#appearance h2')?.after(preferences);
      const reduce=add('label',preferences,'','Reduce Ink motion');
      const checkbox=add('input',reduce);
      checkbox.type='checkbox';reduce.prepend(checkbox);
      const follow=new MutationObserver(()=>{checkbox.checked=body.hasAttribute('data-ink-still');});
      follow.observe(body,{attributes:true,attributeFilter:['data-ink-still']});
      moves.push(()=>follow.disconnect());
      checkbox.checked=body.hasAttribute('data-ink-still');
      checkbox.onchange=async()=>{
        try{await chrome.storage.local.set({mpInkMotion:checkbox.checked?'reduced':'system'});}
        catch{checkbox.checked=body.hasAttribute('data-ink-still');}
      };
      add('small',preferences,'','Ink also follows your device’s reduced motion setting.');
      moves.push(inkSceneSettings(body,preferences));
      if(location.hash==='#credentials')nav.querySelector('[data-tab=credentials]').click();
      const a=q('#analytics');
      const decorate=()=>{
        const symbols=['panels','check','layers','pulse'];
        [...a.children].slice(0,4).forEach((card,i)=>{
          if(card.querySelector('.i-metric-icon'))return;
          const glyph=inkIcon(symbols[i]);glyph.classList.add('i-metric-icon');card.prepend(glyph);
        });
      };
      const watchMetrics=new MutationObserver(decorate);
      watchMetrics.observe(a,{childList:true});decorate();
      moves.push(()=>{watchMetrics.disconnect();a.querySelectorAll('.i-metric-icon').forEach(e=>e.remove());});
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
      // Keep the native file input under the entire visible drop target.
      // Selection never starts a translation or opens a chapter.
      const input=q('#files'),drop=input?.closest('label');
      if(drop){
        const original=[...drop.childNodes].filter(node=>node.nodeType===3).map(node=>[node,node.data]);
        for(const [node] of original)node.data='';
        drop.classList.add('i-drop');
        const symbol=add('span',drop,'i-drop-mark');icon(symbol,'layers');
        const caption=add('strong',drop);
        const meta=add('small',drop);meta.setAttribute('role','status');
        const update=()=>{
          const count=input.files.length;
          caption.textContent=count===1?input.files[0].name:count?count+' files selected':'Drop chapter files here';
          meta.textContent=count?'Choose Open chapter to read locally':'PNG, JPG, WebP, GIF or one CBZ / ZIP';
          drop.classList.toggle('i-picked',count>0);
        };
        add('span',drop,'i-browse','Choose files');
        input.addEventListener('change',update,{signal:events.signal});
        for(const event of ['dragenter','dragleave','drop']){
          input.addEventListener(event,()=>drop.classList.toggle('i-drag',event==='dragenter'),{signal:events.signal});
        }
        update();
        moves.push(()=>{
          drop.classList.remove('i-drop','i-picked','i-drag');
          for(const [node,value] of original)node.data=value;
        });
      }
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
    if(type!=='options'){
      const actions=type==='reader'?[['files','Choose chapter files'],['lang','Translation language'],['load','Open chapter'],['translate','Translate page'],['original','Compare original'],['transcript','Transcript']]:
        [['adapter','GPU adapter'],['local','Local speech'],['preload','Preload models'],['voices','Speaker labels'],['long','Long strips'],['warm','Warm up']];
      moves.push(inkCommands(body,controls,()=>[
        ...actions.filter(([id])=>q('#'+id)).map(([id,text])=>[type==='reader'?'book':'chip','Go to '+text,'',()=>{
          const field=q('#'+id);
          const fold=field.closest('details');if(fold)fold.open=true;
          field.scrollIntoView({block:'center'});field.focus({preventScroll:true});
        }]),
        ['settings','Control center','keys preferences',()=>{location.href='options'+pageSuffix+'.html';}],
        ['play','Replay tour','welcome',()=>window.open('welcome.html','_blank','noopener')]
      ]));
    }
    const status=q(type==='reader'?'#reader-status':type==='gpu'?'#result':'#status');
    if(status?.parentElement)moves.push(inkAssist(status.parentElement,status));
    return ()=>{
      events.abort();moves.forEach(fn=>fn());added.forEach(el=>el.remove());
      delete body.dataset.inkPage;
    };
  }
  let restored,changed=false;
  function set(reverted){
    if(reverted!==true){
      restored?.remove();restored=null;
      if(!undo){
        document.documentElement.style.visibility='hidden';
        undo=mount();
      }
    }else{
      if(undo){undo();undo=null;}
      document.documentElement.style.removeProperty('visibility');
      if(!restored){
        restored=document.createElement('button');restored.type='button';
        restored.textContent='Return to Ink';
        restored.onclick=()=>chrome.storage.session.remove('inkExperiment');
        document.querySelector('header').append(restored);
      }
    }
  }
  document.documentElement.style.visibility='hidden';
  const setProfile=p=>{document.documentElement.dataset.shieldProfile=p?.legacy?'performance':p?.memory||'balanced'};
  chrome.storage.local.get('inkShield').then(s=>setProfile(s.inkShield?.prefs)).catch(()=>{});
  chrome.storage.onChanged.addListener((values,area)=>{
    if(area==="local"&&values.inkShield)setProfile(values.inkShield.newValue?.prefs);
    if(area==='session'&&values.inkExperiment){
      changed=true;set(values.inkExperiment.newValue);
    }
  });
  chrome.storage.session.get('inkExperiment').catch(()=>({})).then(data=>{if(!changed)set(data.inkExperiment);});
})();
